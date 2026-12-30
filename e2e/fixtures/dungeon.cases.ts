import type { EventType, PayloadInput } from '@openwizard/core'
import { createTestScheduler } from '@openwizard/core/testing'
import type {
  CommandFailureCode,
  PartyPhase,
  PlayerCommand,
} from '../../systems/04-dungeon/server/src/domain'
import { dungeonFlow } from '../../systems/04-dungeon/server/src/flow'
import { createInitialWorld } from '../../systems/04-dungeon/server/src/generate'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const scenarios = ['lobby', 'ready', 'generated', 'exploration', 'victory', 'defeat'] as const

function dungeon(size: number, scenario: (typeof scenarios)[number]): RuntimeCase {
  const rematch = scenario === 'victory' || scenario === 'defeat'
  return {
    wizard: dungeonFlow,
    title: `${size} players, ${rematch ? 'rematch after' : 'reconnect during'} ${scenario}`,
    example: {
      inputs: { Party: `${size} players`, Event: rematch ? 'Rematch' : 'Reconnect', Seed: '42' },
      note: rematch
        ? 'Every player must vote. The new room keeps the seed and clears ready votes.'
        : 'The party returns to the same phase. The key stays bound to its original owner.',
      when: {
        lobby: 'Lobby',
        ready: 'Ready',
        generated: 'Room built',
        exploration: 'Exploring',
        victory: 'Victory',
        defeat: 'Defeat',
      }[scenario],
      outcome: rematch ? 'Fresh lobby' : 'Resumed · key protected',
    },
    async run() {
      const roster = Array.from({ length: size }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` }))
      const scheduler = createTestScheduler()
      let run = dungeonFlow.create(
        { world: createInitialWorld('party', 42, roster) },
        { scheduler },
      )
      const world = () => run.getState().context.world
      const phase = (expected: PartyPhase) => {
        check(world().phase === expected, `Expected ${expected}, got ${world().phase}`)
        check(run.getState().steps[expected].status === 'active', `No active ${expected} wait`)
      }
      const send = async <E extends EventType<typeof dungeonFlow>>(
        event: E,
        payload: PayloadInput<typeof dungeonFlow, E>,
      ) => {
        check((await run.send(event, payload)).ok, `Rejected ${event}`)
        await run.whenIdle()
      }
      let count = 0
      const command = async (
        playerId: string,
        action: PlayerCommand,
        denied?: CommandFailureCode,
      ) => {
        const commandId = `command-${++count}`
        await send('player.command', { playerId, commandId, digest: commandId, command: action })
        const receipt = run.getState().context.lastCommandReceipt
        check(receipt?.digest === commandId, 'Missing command receipt')
        const result = receipt.result
        check(
          denied ? !result.ok && result.code === denied : result.ok,
          `${playerId} ${action.type} returned ${result.ok ? 'success' : result.code}`,
        )
      }
      const reconnect = async (at: PartyPhase) => {
        phase(at)
        if (at !== scenario) return
        await send('player.disconnected', { playerId: 'p0' })
        phase('disconnect')
        await command('p0', { type: 'ready', ready: true }, 'FORBIDDEN')
        await send('player.connected', { playerId: 'p0' })
        phase('reconnect')
        await send('world.tick', {})
        phase(at)
      }
      try {
        check((await run.start()).ok, 'Dungeon did not start')
        for (const { id } of roster) await send('player.connected', { playerId: id })
        await reconnect('lobby')
        for (const { id } of roster) {
          phase('lobby')
          await command(id, { type: 'ready', ready: true })
        }
        await reconnect('ready')
        await send('world.tick', {})
        await reconnect('generated')
        await send('world.tick', {})
        await reconnect('exploration')
        if (!rematch) {
          const pickup = { type: 'pickup', lootId: 'loot:bound-key' } as const
          // Bring both players within range so ownership is the only distinction.
          for (let i = 0; i < 7; i++) {
            if (i >= 4) await command('p1', { type: 'move', direction: 'south' })
            await command('p0', { type: 'move', direction: i < 4 ? 'east' : 'south' })
            await send('world.tick', {})
          }
          await command('p1', pickup, 'KEY_NOT_OWNED')
          await command('p0', pickup)
          check(world().players.p0?.inventory[0]?.boundToPlayerId === 'p0', 'Key owner changed')
          await send('admin.reset', { seed: 84 })
          phase('lobby')
          check(world().seed === 84 && world().runId === 2, 'Reset did not replace the world')
          return `Resumed ${scenario}, blocked a second player from taking the key and reset the room`
        }

        // Resume at the gate with one hit remaining. Still exercise the actual gate,
        // fight, voting and reset handlers without replaying hundreds of movement ticks.
        const snapshot = structuredClone(run.getSnapshot())
        run.dispose()
        const room = snapshot.state.context.world
        const gate = room.fixtures['fixture:boss-gate']
        const boss = room.enemies['enemy:boss']
        check(gate && boss, 'Boss room missing')
        room.objective.sharedDoorOpen = true
        room.objective.collected = room.objective.required
        boss.health = 1
        for (const player of Object.values(room.players)) {
          player.x = gate.x - 100
          player.y = gate.y
          if (scenario === 'defeat') player.health = player.id === 'p0' ? 1 : 0
        }
        if (scenario === 'defeat') boss.y = gate.y
        run = dungeonFlow.resume(snapshot, { scheduler })
        await run.whenIdle()
        await command('p0', { type: 'interact', targetId: gate.id })
        phase('boss')
        if (scenario === 'victory') await command('p0', { type: 'attack', targetId: boss.id })
        else await send('world.tick', {})
        for (const { id } of roster) {
          phase(scenario)
          await command(id, { type: 'rematch' })
        }
        phase('rematch')
        await send('world.tick', {})
        phase('lobby')
        check(world().runId === 2 && world().seed === 42, 'Rematch did not retain the seed')
        check(
          Object.values(world().players).every((p) => !p.ready),
          'Ready votes carried over',
        )
        return `All ${size} players voted after ${scenario} and started a fresh room`
      } finally {
        run.dispose()
      }
    },
  }
}

export default [2, 3, 4].flatMap((size) => scenarios.map((scenario) => dungeon(size, scenario)))
