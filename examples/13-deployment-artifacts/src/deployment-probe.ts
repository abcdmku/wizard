import { defineWizard } from '@openwizard/core'
import { z } from 'zod'

export const DeploymentRequest = z.object({
  requestId: z.string().min(1),
})

export const deploymentProbe = defineWizard(
  {
    name: 'deployment-probe',
    description: 'Checks that a deployed build can run a wizard by echoing a request ID.',
    context: DeploymentRequest,
  },
  ({ step, steps }) =>
    steps({
      accept: step({
        description: 'Acknowledges the request with its ID.',
        run: ({ context }) => ({ accepted: context.requestId }),
        next: 'done',
      }),
      done: step({
        description: 'Returns the same ID and an accepted status for the caller to verify.',
        run: ({ context }) => ({
          requestId: context.requestId,
          status: 'accepted' as const,
        }),
      }),
    }),
)

export async function runDeploymentProbe(input: unknown) {
  const request = DeploymentRequest.safeParse(input)
  if (!request.success) {
    return {
      ok: false as const,
      issues: request.error.issues.map((issue) => ({
        message: issue.message,
        path: issue.path.map(String),
      })),
    }
  }

  return { ok: true as const, result: await deploymentProbe.run(request.data) }
}
