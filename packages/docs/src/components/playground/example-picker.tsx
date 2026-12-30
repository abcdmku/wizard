import { inspect, toFlowMap } from '@openwizard/core/inspect'
import { useRef } from 'react'
import { Rails } from '../map/rails'
import { samples } from './samples'

const maps = new Map(
  samples.map(({ id, wizard }) => [
    id,
    toFlowMap(inspect(wizard), { row: 24, lane: 13, direction: 'across' }),
  ]),
)

/** Opens every example at once, each with its own map. */
export function ExamplePicker({
  current,
  onChoose,
}: {
  readonly current: string
  readonly onChoose: (id: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className="button button-line play-picker-open"
        onClick={() => dialog.current?.showModal()}
      >
        Examples
      </button>
      <dialog ref={dialog} className="play-picker" aria-label="Examples">
        <div className="play-picker-head">
          <h2>Examples</h2>
          <button
            type="button"
            className="button button-line"
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </div>
        <ul>
          {samples.map(({ id, title, about }) => {
            const map = maps.get(id)
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={id === current ? 'true' : undefined}
                  onClick={() => {
                    dialog.current?.close()
                    onChoose(id)
                  }}
                >
                  <span>
                    <strong>{title}</strong>
                    {about}
                  </span>
                  {map && <Rails {...map} radius={3.5} />}
                </button>
              </li>
            )
          })}
        </ul>
      </dialog>
    </>
  )
}
