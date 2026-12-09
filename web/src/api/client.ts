import type { ValidationProblemDetails } from './types'

/** Thrown for every non-2xx response. `problem` holds the parsed 400 body when there is one. */
export class ApiError extends Error {
  readonly status: number
  readonly problem: ValidationProblemDetails | null

  constructor(status: number, problem: ValidationProblemDetails | null, message?: string) {
    super(message ?? problem?.title ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }

  /** Field -> first message, e.g. { Title: 'The Title field is required.' }. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const [field, messages] of Object.entries(this.problem?.errors ?? {})) {
      if (messages.length > 0) out[field] = messages[0]
    }
    return out
  }
}

export const API_BASE = '/api'

/** Builds "?a=1&b=2", skipping undefined/empty values. */
export function queryString(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = init.body !== undefined
  const response = await fetch(`${API_BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
  })

  if (!response.ok) {
    let problem: ValidationProblemDetails | null = null
    try {
      problem = (await response.json()) as ValidationProblemDetails
    } catch {
      // empty or non-JSON body (404, 500)
    }
    throw new ApiError(response.status, problem)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
