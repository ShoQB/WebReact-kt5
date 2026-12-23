import axios from 'axios'
import { useAuthStore } from '../store/authStore'
import { useLogStore } from '../store/logStore'

const baseURL = import.meta.env.VITE_API_URL ?? ''

// Основной экземпляр axios для всех запросов приложения.
export const api = axios.create({
  baseURL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

// Отдельный «чистый» экземпляр для запроса /auth/refresh.
// Он не проходит через интерцепторы, поэтому не возникнет бесконечной рекурсии.
const refreshClient = axios.create({
  baseURL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

// ---------------------------------------------------------------------------
// Request-interceptor: автоматически добавляет access-токен в Authorization
// для всех запросов, кроме помеченных skipAuth (например, /auth/login).
// ---------------------------------------------------------------------------
api.interceptors.request.use((config) => {
  const { accessToken } = useAuthStore.getState()

  if (accessToken && !config.skipAuth) {
    if (typeof config.headers?.set === 'function') {
      config.headers.set('Authorization', `Bearer ${accessToken}`)
    } else {
      config.headers = { ...config.headers, Authorization: `Bearer ${accessToken}` }
    }
  }

  return config
})

// Общий промис обновления токена (single-flight):
// если несколько запросов одновременно получили 401, /auth/refresh вызовется один раз,
// а все запросы дождутся результата и повторятся с новым токеном.
let refreshPromise = null

async function refreshTokens() {
  const { refreshToken } = useAuthStore.getState()

  if (!refreshToken) {
    const error = new Error('Refresh-токен отсутствует')
    error.code = 'NO_REFRESH_TOKEN'
    throw error
  }

  const { data } = await refreshClient.post('/auth/refresh', { refreshToken })
  // Сохраняем новую пару токенов в Zustand и localStorage.
  useAuthStore.getState().updateTokens(data)
  return data.accessToken
}

// ---------------------------------------------------------------------------
// Response-interceptor: перехватывает 401, обновляет access-токен через
// /auth/refresh и повторяет исходный запрос. Если обновить не удалось —
// очищает сессию (ProtectedRoute перенаправит пользователя на /login).
// ---------------------------------------------------------------------------
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    const status = response?.status
    const { addEntry } = useLogStore.getState()

    // Обрабатываем только 401 у обычных запросов и только один раз.
    if (!config || status !== 401 || config.skipAuth || config._retry) {
      return Promise.reject(error)
    }

    config._retry = true
    const requestName = `${(config.method || 'get').toUpperCase()} ${config.url}`
    addEntry(`401 на ${requestName} — обновляем access-токен через /auth/refresh`, 'warn')

    try {
      if (!refreshPromise) {
        refreshPromise = refreshTokens().finally(() => {
          refreshPromise = null
        })
      }

      const newAccessToken = await refreshPromise

      if (typeof config.headers?.set === 'function') {
        config.headers.set('Authorization', `Bearer ${newAccessToken}`)
      } else {
        config.headers = { ...config.headers, Authorization: `Bearer ${newAccessToken}` }
      }

      addEntry(`Access-токен обновлён — повторяем ${requestName}`, 'success')
      return api(config)
    } catch (refreshError) {
      addEntry('Обновить токен не удалось — сессия очищена, перенаправление на вход', 'error')
      useAuthStore.getState().clearSession()
      return Promise.reject(refreshError)
    }
  },
)
