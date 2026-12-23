import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import Loader from './Loader'

// Защищает приватные маршруты: пока идёт проверка сессии — показываем загрузку,
// если пользователь не авторизован — перенаправляем на /login,
// запоминая адрес, куда он хотел попасть.
export default function ProtectedRoute({ children }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const location = useLocation()

  if (!isInitialized) {
    return (
      <div className="page-loader">
        <Loader text="Проверка сессии…" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return children
}
