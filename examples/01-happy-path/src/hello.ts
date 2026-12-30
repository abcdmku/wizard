import { defineWizard } from '@openwizard/core'
import { z } from 'zod'

export const hello = defineWizard(
  {
    name: 'hello',
    description: 'Greets a person by name.',
    context: z.object({ name: z.string() }),
  },
  ({ step, steps }) =>
    steps({
      // With one sink and no output selector, the wizard returns this step's result.
      greet: step({
        description: 'Returns a greeting such as “Hello, Ada!” as the result of the run.',
        run: ({ context }) => `Hello, ${context.name}!`,
      }),
    }),
)
