import { join } from 'node:path'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'

const API = '/api/dsh-workbuddy-credits-statusbar'
const CREDITS_CACHE_MS = 45_000

function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

export const name = 'dsh-workbuddy-credits-statusbar'

export function apply(ctx, config = {}) {
  const provider = config.provider === 'workbuddy-global' ? 'workbuddy-global' : 'workbuddy'
  const profileDir = process.env.DSH_PROFILE_DIR || join(homedir(), '.dsh', 'profiles', process.env.DSH_PROFILE || 'desktop')
  const wbRoot = process.env.WORKBUDDY_CONNECTOR_DIR || join(profileDir, 'node_modules', '@sixzjd', 'dsh-workbuddy-connect')
  const wbDataDir = process.env.DSH_WORKBUDDY_DATA_DIR || join(profileDir, '.dsh-workbuddy-connect')
  const imports = pathToFileURL(join(wbRoot, 'lib') + '/').href

  let cached
  let cachedAt = 0
  let inflight

  async function query() {
    const { WorkBuddyCredentialStore } = await import(imports + 'auth.js')
    const { WorkBuddyUpstreamClient } = await import(imports + 'upstream.js')
    const { variantFor } = await import(imports + 'variants.js')
    const client = new WorkBuddyUpstreamClient()
    const store = new WorkBuddyCredentialStore({
      variant: variantFor(provider),
      dataDir: wbDataDir,
      refresh: (credential) => client.refreshToken(credential),
    })
    const credential = await store.resolve()
    const credits = await client.fetchCredits(credential)
    if (!credits || typeof credits.total !== 'number') throw new Error('额度数据格式无法识别')
    return {
      total: credits.total,
      totalSize: credits.totalSize ?? null,
      plan: credits.plan ?? null,
      provider,
    }
  }

  async function snapshot(force = false) {
    const now = Date.now()
    if (!force && cached && now - cachedAt < CREDITS_CACHE_MS) return { ok: true, ...cached }
    if (inflight) return inflight
    inflight = (async () => {
      try {
        const data = await query()
        cached = data
        cachedAt = Date.now()
        return { ok: true, ...data }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      } finally {
        inflight = undefined
      }
    })()
    return inflight
  }

  ctx.inject(['webServer'], (httpCtx) => {
    httpCtx.effect(
      () => httpCtx.webServer.register({
        kind: 'exact',
        path: API,
        handler: (req, res) => {
          let force = false
          try { force = new URL(req.url || API, 'http://local').searchParams.get('force') === '1' } catch {}
          void snapshot(force).then((body) => json(res, 200, body))
        },
      }),
      'dsh-workbuddy-credits-statusbar: local credits endpoint',
    )
  })
}
