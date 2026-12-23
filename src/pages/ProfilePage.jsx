import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api/authApi'
import { tokenStorage } from '../api/tokenStorage'
import { useAuthStore } from '../store/authStore'
import { useLogStore } from '../store/logStore'
import { decodeJwtPayload, formatTimeLeft } from '../utils/jwt'

// Заведомо недействительный access-токен для демонстрации автоматического refresh.
const EXPIRED_DEMO_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwIiwidHlwZSI6ImFjY2VzcyIsImV4cCI6MX0.invalid-signature'

function shortenToken(token) {
  if (!token) {
    return '—'
  }
  if (token.length <= 40) {
    return token
  }
  return `${token.slice(0, 22)}…${token.slice(-10)}`
}

function getInitials(user) {
  const source = (user?.name || user?.username || 'U').trim()
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

export default function ProfilePage() {
  const navigate = useNavigate()

  const user = useAuthStore((state) => state.user)
  const accessToken = useAuthStore((state) => state.accessToken)
  const refreshToken = useAuthStore((state) => state.refreshToken)
  const clearSession = useAuthStore((state) => state.clearSession)

  const logEntries = useLogStore((state) => state.entries)
  const clearLog = useLogStore((state) => state.clearLog)

  const [now, setNow] = useState(() => Date.now())
  const [tasksData, setTasksData] = useState(null)
  const [tasksLoading, setTasksLoading] = useState(false)
  const [tasksError, setTasksError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)

  // Тикающие часы для обратного отсчёта времени жизни access-токена.
  useEffect(() => {
    const timerId = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timerId)
  }, [])

  const accessPayload = useMemo(() => decodeJwtPayload(accessToken), [accessToken])
  const accessSecondsLeft = accessPayload?.exp ? Math.floor(accessPayload.exp - now / 1000) : null
  const isAccessExpired = accessSecondsLeft !== null && accessSecondsLeft <= 0

  const loadProtectedData = useCallback(async () => {
    setTasksLoading(true)
    setTasksError('')
    try {
      const data = await authApi.getProtectedTasks()
      setTasksData(data)
    } catch (err) {
      // Если сессию не удалось восстановить, ProtectedRoute уже перенаправит на /login.
      if (useAuthStore.getState().isAuthenticated) {
        setTasksError(err.response?.data?.message || 'Не удалось загрузить защищённые данные')
      }
    } finally {
      setTasksLoading(false)
    }
  }, [])

  // Загружаем защищённые данные при открытии страницы.
  useEffect(() => {
    let cancelled = false

    const loadInitialData = async () => {
      try {
        const data = await authApi.getProtectedTasks()
        if (!cancelled) {
          setTasksData(data)
        }
      } catch (err) {
        if (!cancelled && useAuthStore.getState().isAuthenticated) {
          setTasksError(err.response?.data?.message || 'Не удалось загрузить защищённые данные')
        }
      }
    }

    loadInitialData()
    return () => {
      cancelled = true
    }
  }, [])

  // Демонстрация критерия «обновление access-токена через refresh-токен»:
  // портим access-токен → защищённый запрос получает 401 → интерцептор
  // вызывает /auth/refresh → повторяет запрос с новым токеном.
  const handleSimulateExpiredToken = async () => {
    setDemoLoading(true)
    tokenStorage.saveTokens({ accessToken: EXPIRED_DEMO_TOKEN })
    useAuthStore.setState({ accessToken: EXPIRED_DEMO_TOKEN })
    useLogStore
      .getState()
      .addEntry('Демо: access-токен заменён на истёкший — отправляем защищённый запрос', 'info')

    await loadProtectedData()
    setDemoLoading(false)
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken)
      }
    } catch {
      // Даже если сервер недоступен, локально сессию всё равно очищаем.
    } finally {
      // Удаляем оба токена и данные пользователя из localStorage и сбрасываем Zustand.
      clearSession()
      clearLog()
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">
          <span className="brand__badge">КТ 5</span>
          <div className="brand__text">
            <strong>Управление сессией</strong>
            <span>React · Axios · Zustand</span>
          </div>
        </div>

        <button type="button" className="btn btn--ghost" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? 'Выходим…' : 'Выйти'}
        </button>
      </header>

      <main className="dashboard__grid">
        {/* 1. Профиль пользователя */}
        <section className="panel">
          <div className="panel__head">
            <h2>Профиль пользователя</h2>
            <span className="badge badge--success">Сессия активна</span>
          </div>

          <div className="user-card">
            <div className="user-card__avatar" aria-hidden="true">
              {getInitials(user)}
            </div>
            <div>
              <div className="user-card__name">{user?.name || user?.username || 'Пользователь'}</div>
              <div className="user-card__meta">
                {user?.role || 'Пользователь'}
                {user?.group && user.group !== '—' ? ` · группа ${user.group}` : ''}
              </div>
            </div>
          </div>

          <dl className="info-list">
            <div>
              <dt>Логин</dt>
              <dd>{user?.username || '—'}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user?.email || '—'}</dd>
            </div>
            <div>
              <dt>ID пользователя</dt>
              <dd>{user?.id ?? '—'}</dd>
            </div>
          </dl>
        </section>

        {/* 2. Защищённый ресурс */}
        <section className="panel">
          <div className="panel__head">
            <h2>Защищённый ресурс</h2>
            <code className="endpoint">GET /protected/tasks</code>
          </div>

          <div className="actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={loadProtectedData}
              disabled={tasksLoading || demoLoading}
            >
              {tasksLoading ? 'Загрузка…' : 'Обновить данные'}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleSimulateExpiredToken}
              disabled={tasksLoading || demoLoading}
              title="Заменит access-токен на истёкший и выполнит защищённый запрос, чтобы показать автоматический refresh"
            >
              {demoLoading ? 'Проверяем…' : 'Симулировать истёкший access-токен'}
            </button>
          </div>

          {tasksError && (
            <p className="alert alert--error" role="alert">
              {tasksError}
            </p>
          )}

          {tasksData && (
            <>
              <p className="alert alert--success">{tasksData.message}</p>
              <ul className="task-list">
                {tasksData.tasks.map((task) => (
                  <li key={task.id} className="task-list__item">
                    <span className={`task-list__check ${task.done ? 'is-done' : ''}`} aria-hidden="true">
                      {task.done ? '✓' : ''}
                    </span>
                    <span>{task.title}</span>
                  </li>
                ))}
              </ul>
              <p className="hint">
                Ответ сервера получен в {new Date(tasksData.serverTime).toLocaleTimeString('ru-RU')}.
                Токен передан автоматически через заголовок <code>Authorization: Bearer …</code>.
              </p>
            </>
          )}
        </section>

        {/* 3. Токены сессии */}
        <section className="panel">
          <div className="panel__head">
            <h2>Токены сессии</h2>
            <span
              className={`badge ${
                accessSecondsLeft === null
                  ? 'badge--neutral'
                  : isAccessExpired
                    ? 'badge--warning'
                    : 'badge--success'
              }`}
            >
              {accessSecondsLeft === null
                ? '—'
                : isAccessExpired
                  ? 'access истёк'
                  : `access ещё ${formatTimeLeft(accessSecondsLeft)}`}
            </span>
          </div>

          <div className="token-block">
            <span className="token-block__label">
              accessToken <em>localStorage</em>
            </span>
            <code className="token-block__value">{shortenToken(accessToken)}</code>
          </div>

          <div className="token-block">
            <span className="token-block__label">
              refreshToken <em>localStorage</em>
            </span>
            <code className="token-block__value">{shortenToken(refreshToken)}</code>
          </div>

          <p className="hint">
            Access-токен живёт 60 секунд. Когда он истечёт, первый же защищённый запрос получит
            401 — интерцептор обновит пару токенов через <code>POST /auth/refresh</code> и
            повторит исходный запрос. Refresh-токен действует 7 дней.
          </p>
        </section>

        {/* 4. Журнал событий */}
        <section className="panel">
          <div className="panel__head">
            <h2>Журнал событий</h2>
            {logEntries.length > 0 && (
              <button type="button" className="link-btn" onClick={clearLog}>
                Очистить
              </button>
            )}
          </div>

          {logEntries.length === 0 ? (
            <p className="hint">
              Событий пока нет. Нажмите «Обновить данные» или «Симулировать истёкший access-токен».
            </p>
          ) : (
            <ul className="log-list">
              {logEntries.map((entry) => (
                <li key={entry.id} className={`log-list__item log-list__item--${entry.type}`}>
                  <span className="log-list__time">{entry.time}</span>
                  <span>{entry.message}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
