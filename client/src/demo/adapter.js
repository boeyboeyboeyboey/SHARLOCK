import { AxiosError } from 'axios'
import { demoError } from './errors.js'
import { routes as attemptRoutes } from './routes/attempts.js'
import { routes as cliRoutes } from './routes/cli.js'
import { routes as newsRoutes } from './routes/news.js'
import { routes as sessionRoutes } from './routes/session.js'
import { routes as socialRoutes } from './routes/social.js'

export { demoError }

const ROUTES = [...sessionRoutes, ...newsRoutes, ...attemptRoutes, ...cliRoutes, ...socialRoutes]
const DELAY_MS = 30
const UNAVAILABLE = Object.freeze({
  code: 'DEMO_UNAVAILABLE',
  message: 'Not available in this demo',
})

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// config.url is relative to the /api base; a query string may ride on the url or in params
function splitRequest(config) {
  const [rawPath, search = ''] = String(config.url ?? '').split('?')
  const path = rawPath.replace(/^\/api(?=\/)/, '')
  const query = new URLSearchParams(search)
  const params = config.params instanceof URLSearchParams ? config.params : (config.params ?? {})
  const entries = params instanceof URLSearchParams ? [...params] : Object.entries(params)
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null) query.set(key, String(value))
  }
  return { path, query }
}

function parseBody(data) {
  if (data === undefined || data === null || data === '') return undefined
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data)
  } catch {
    return data
  }
}

function findRoute(method, path) {
  for (const route of ROUTES) {
    if (route.method !== method) continue
    const match = route.path.exec(path)
    if (match) return { route, params: match.slice(1) }
  }
  return null
}

function toResponse(config, status, data) {
  return {
    data,
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : '',
    headers: {},
    config,
    request: {},
  }
}

// axios adapter: answers from the demo route table, rejecting non-2xx like the real server
export async function demoAdapter(config) {
  const method = String(config.method ?? 'get').toUpperCase()
  const { path, query } = splitRequest(config)
  const headers =
    typeof config.headers?.toJSON === 'function' ? config.headers.toJSON() : { ...config.headers }
  await delay(DELAY_MS)

  const found = findRoute(method, path)
  let answer = { status: 503, data: { error: UNAVAILABLE } }
  if (found) {
    try {
      const result = await found.route.handler({
        method,
        url: path,
        params: found.params,
        query,
        body: parseBody(config.data),
        headers,
      })
      answer = { status: result?.status ?? 200, data: result?.data }
    } catch (error) {
      if (!error.demo) throw error
      answer = error.demo
    }
  }

  const response = toResponse(config, answer.status, answer.data)
  if (answer.status >= 200 && answer.status < 300) return response
  const code = answer.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST
  throw new AxiosError(
    `Request failed with status code ${answer.status}`,
    code,
    config,
    {},
    response,
  )
}
