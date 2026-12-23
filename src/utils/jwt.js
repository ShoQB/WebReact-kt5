// Декодирование payload JWT (без проверки подписи — она выполняется на сервере).
// Нужно только для отображения времени жизни access-токена в интерфейсе.
export function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1]
    if (!part) {
      return null
    }

    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

export function formatTimeLeft(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds)
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
