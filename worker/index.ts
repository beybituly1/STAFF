import handler from 'vinext/server/fetch-handler'
import { runWithConnectorBinding } from '../lib/connector-context'
import type { ConnectorBinding } from '../lib/connector-contract.mjs'

const worker = {
  fetch(
    request: Request,
    env: Cloudflare.Env,
    ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>,
  ) {
    // Identity headers on workers.dev come from untrusted clients.
    const headers = new Headers(request.headers)
    for (const header of Array.from(headers.keys()))
      if (header.startsWith('oai-authenticated-') || header === 'x-forwarded-host')
        headers.delete(header)
    request = new Request(request, { headers })
    let binding = ctx.props?.CONNECTORS
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS
      const expiresAt = Date.now() + 60_000
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: 'request_context_expired' }
          return preview.getContext?.() ?? { status: 'binding_unavailable' }
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return {
              status: 'request_context_expired',
              message: 'This request has expired. Please try again.',
            }
          }
          return preview.invoke(connectorId, actionName, args)
        },
      }
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx))
  },
}

export default worker
