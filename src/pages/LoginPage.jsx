import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { authApi } from '../api/authApi'
import Loader from '../components/Loader'
import { useAuthStore } from '../store/authStore'
import { useLogStore } from '../store/logStore'

const DEMO_LOGIN = 'student'
const DEMO_PASSWORD = 'student123'

export default function LoginPage() {
  const location = useLocation()
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const setSession = useAuthStore((state) => state.setSession)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const from =
    typeof location.state?.from === 'string' && location.state.from !== '/login'
      ? location.state.from
      : '/profile'

  // Пока проверяется сохранённая сессия — не показываем форму, чтобы избежать «мигания».
  if (!isInitialized) {
    return (
      <div className="page-loader">
        <Loader text="Проверка сессии…" />
      </div>
    )
  }

  // Если пользователь уже авторизован — на страницу входа ему не нужно.
  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    const trimmedLogin = username.trim()

    if (!trimmedLogin) {
      setError('Введите логин или email')
      return
    }
    if (!password) {
      setError('Введите пароль')
      return
    }
    if (password.length < 5) {
      setError('Пароль должен содержать не менее 5 символов')
      return
    }

    setSubmitting(true)
    try {
      const data = await authApi.login({ username: trimmedLogin, password })
      // Сохраняем оба токена и пользователя в Zustand + localStorage.
      setSession(data)

      const log = useLogStore.getState()
      log.clearLog()
      log.addEntry(`Вход выполнен (${data.user.username}): access- и refresh-токены сохранены`, 'success')
    } catch (err) {
      const status = err.response?.status
      const serverMessage = err.response?.data?.message

      if (status === 401) {
        setError(serverMessage || 'Неверный логин или пароль')
      } else if (serverMessage) {
        setError(serverMessage)
      } else {
        setError('Не удалось выполнить вход. Проверьте, что бэкенд запущен (npm run dev).')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemoCredentials = () => {
    setUsername(DEMO_LOGIN)
    setPassword(DEMO_PASSWORD)
    setError('')
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <aside className="auth-intro">
          <span className="auth-intro__badge">КТ 5 · Тема 5.3</span>
          <h1>Управление сессией пользователя</h1>
          <p>
            Полный жизненный цикл сессии: вход, хранение токенов, автоматическое обновление
            access-токена и корректный выход.
          </p>
          <ul className="auth-features">
            <li>Access- и refresh-токены в localStorage</li>
            <li>Axios-интерцепторы: Authorization и обработка 401</li>
            <li>Zustand-хранилище авторизации</li>
            <li>Восстановление сессии после перезагрузки страницы</li>
          </ul>
          <p className="auth-intro__footer">React · Vite · Axios · Zustand · React Router</p>
        </aside>

        <section className="auth-form">
          <h2>Вход в аккаунт</h2>
          <p className="auth-form__subtitle">Введите данные учётной записи, чтобы продолжить</p>

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="login-username">Логин или email</label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="student"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">Пароль</label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={submitting}
              />
            </div>

            {error && (
              <p className="alert alert--error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
              {submitting ? 'Выполняем вход…' : 'Войти'}
            </button>
          </form>

          <div className="demo-hint">
            <div>
              <strong>Демо-доступ</strong>
              <span>
                логин <code>{DEMO_LOGIN}</code>, пароль <code>{DEMO_PASSWORD}</code>
              </span>
            </div>
            <button type="button" className="link-btn" onClick={fillDemoCredentials} disabled={submitting}>
              Подставить
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
