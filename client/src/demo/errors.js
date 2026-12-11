// thrown by a demo route handler to answer with a non-2xx status
export function demoError(status, code, message) {
  const error = new Error(message)
  error.demo = { status, data: { error: { code, message } } }
  return error
}
