import { ApiError } from '../api/client'

/** The request got no answer from the API: the network failed, or the proxy in front of it says it is gone. */
export const unreachable = (error: unknown) => (error instanceof ApiError ? [502, 503, 504].includes(error.status) : error instanceof TypeError)
