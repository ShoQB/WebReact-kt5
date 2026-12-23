import { create } from 'zustand'
import { tokenStorage } from '../api/tokenStorage'

// Начальное состояние берём из localStorage, чтобы после перезагрузки страницы
// интерфейс сразу знал о наличии токенов. Их валидность проверит bootstrap в App.jsx
// (запрос /auth/me, при необходимости — автоматический refresh в интерцепторе).
const storedAccessToken = tokenStorage.getAccessToken()
const storedRefreshToken = tokenStorage.getRefreshToken()
const storedUser = tokenStorage.getUser()
const hasStoredSession = Boolean(storedAccessToken || storedRefreshToken)

export const useAuthStore = create((set) => ({
  accessToken: storedAccessToken,
  refreshToken: storedRefreshToken,
  user: hasStoredSession ? storedUser : null,
  isAuthenticated: hasStoredSession,
  // false, пока идёт проверка сохранённой сессии на сервере
  isInitialized: false,

  // Вызывается после успешного POST /auth/login.
  setSession: ({ accessToken, refreshToken, user }) => {
    tokenStorage.saveTokens({ accessToken, refreshToken })
    tokenStorage.saveUser(user)
    set({
      accessToken,
      refreshToken,
      user: user ?? null,
      isAuthenticated: true,
    })
  },

  // Вызывается из response-интерцептора после успешного POST /auth/refresh.
  updateTokens: ({ accessToken, refreshToken, user }) => {
    tokenStorage.saveTokens({ accessToken, refreshToken })
    if (user) {
      tokenStorage.saveUser(user)
    }
    set((state) => ({
      accessToken,
      refreshToken: refreshToken ?? state.refreshToken,
      user: user ?? state.user,
      isAuthenticated: true,
    }))
  },

  // Обновление данных пользователя (например, после /auth/me при F5).
  setUser: (user) => {
    tokenStorage.saveUser(user)
    set({ user })
  },

  // Полный сброс сессии: localStorage + Zustand-хранилище.
  clearSession: () => {
    tokenStorage.clear()
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
      isAuthenticated: false,
    })
  },

  markInitialized: () => set({ isInitialized: true }),
}))
