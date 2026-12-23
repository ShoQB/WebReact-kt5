import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { authApi } from './api/authApi'
import { router } from './router'
import { useAuthStore } from './store/authStore'
import { useLogStore } from './store/logStore'

// Восстановление сессии после перезагрузки страницы (F5).
// Если в localStorage есть токены, проверяем их через защищённый /auth/me:
//  - access-токен действителен → пользователь остаётся авторизован;
//  - access-токен истёк → response-интерцептор сам обновит его через /auth/refresh;
//  - refresh-токен недействителен → clearSession() и редирект на /login.
async function restoreSession() {
  const state = useAuthStore.getState()

  if (!state.accessToken && !state.refreshToken) {
    state.markInitialized()
    return
  }

  try {
    const { user } = await authApi.getMe()
    useAuthStore.getState().setUser(user)
    useLogStore.getState().addEntry('Сессия восстановлена после перезагрузки страницы', 'success')
  } catch {
    // При неудачном refresh интерцептор уже очистил сессию; вызов идемпотентен.
    useAuthStore.getState().clearSession()
  } finally {
    useAuthStore.getState().markInitialized()
  }
}

// Защита от повторного запуска в React StrictMode (двойной вызов эффектов в dev-режиме).
let restorePromise = null

function App() {
  useEffect(() => {
    if (!restorePromise) {
      restorePromise = restoreSession()
    }
  }, [])

  return <RouterProvider router={router} />
}

export default App
