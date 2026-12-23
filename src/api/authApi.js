import { api } from './http'

// skipAuth: true — запрос не получает Authorization и его 401 не запускает refresh.
// Это важно для /auth/login: неверный пароль должен просто показать ошибку в форме.
export const authApi = {
  // POST /auth/login → { user, accessToken, refreshToken }
  async login(credentials) {
    const { data } = await api.post('/auth/login', credentials, { skipAuth: true })
    return data
  },

  // POST /auth/logout — отзывает refresh-токен на сервере (локально чистим в любом случае).
  async logout(refreshToken) {
    await api.post('/auth/logout', { refreshToken }, { skipAuth: true })
  },

  // GET /auth/me — защищённый запрос; при истёкшем access-токене интерцептор
  // сам обновит его через /auth/refresh и повторит запрос.
  async getMe() {
    const { data } = await api.get('/auth/me')
    return data
  },

  // GET /protected/tasks — демонстрационный защищённый ресурс.
  async getProtectedTasks() {
    const { data } = await api.get('/protected/tasks')
    return data
  },
}
