// Учебный mock-бэкенд для КТ 5 «Управление сессией пользователя».
// Реализует /auth/login, /auth/refresh, /auth/logout, /auth/me и защищённый /protected/tasks.
// Запускается командой `npm run dev:server` (или вместе с клиентом через `npm run dev`).

import crypto from 'node:crypto'
import cors from 'cors'
import express from 'express'
import jwt from 'jsonwebtoken'

const PORT = Number(process.env.PORT) || 3001

const ACCESS_SECRET = process.env.ACCESS_SECRET || 'kt5-access-secret-dev-only'
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'kt5-refresh-secret-dev-only'

// Access-токен специально «короткий» (60 секунд), чтобы обновление через
// /auth/refresh можно было легко показать на защите. Поменяйте при необходимости.
const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '60s'
const REFRESH_TOKEN_TTL = process.env.REFRESH_TOKEN_TTL || '7d'

// Учебная база пользователей (в реальном проекте — БД и хеши паролей).
const users = [
  {
    id: 1,
    username: 'student',
    email: 'student@example.com',
    password: 'student123',
    name: 'Иван Студентов',
    role: 'Студент',
    group: '3291.РВП.F',
  },
  {
    id: 2,
    username: 'admin',
    email: 'admin@example.com',
    password: 'admin123',
    name: 'Администратор',
    role: 'Преподаватель',
    group: '—',
  },
]

// Активные refresh-токены (jti). При обновлении старый токен удаляется,
// а новый добавляется — это ротация refresh-токенов.
const activeRefreshTokens = new Set()

const app = express()

app.use(
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173', process.env.FRONTEND_URL].filter(Boolean),
  }),
)
app.use(express.json())

// Простое логирование запросов, чтобы в терминале было видно работу интерцепторов:
// 401 → POST /auth/refresh → повтор исходного запроса → 200.
app.use((req, res, next) => {
  res.on('finish', () => {
    const time = new Date().toLocaleTimeString('ru-RU')
    console.log(`[${time}] ${req.method} ${req.originalUrl} -> ${res.statusCode}`)
  })
  next()
})

function toPublicUser(user) {
  const { password: _password, ...publicUser } = user
  return publicUser
}

function findUserByLogin(login) {
  const normalized = String(login || '').trim().toLowerCase()
  return users.find(
    (user) => user.username.toLowerCase() === normalized || user.email.toLowerCase() === normalized,
  )
}

function createAccessToken(user) {
  return jwt.sign({ sub: String(user.id), username: user.username, type: 'access' }, ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL,
    // Уникальный jti: даже два токена, выпущенные в одну секунду, будут разными.
    jwtid: crypto.randomUUID(),
  })
}

function createRefreshToken(user) {
  const jti = crypto.randomUUID()
  const token = jwt.sign({ sub: String(user.id), username: user.username, type: 'refresh' }, REFRESH_SECRET, {
    expiresIn: REFRESH_TOKEN_TTL,
    jwtid: jti,
  })
  activeRefreshTokens.add(jti)
  return token
}

function issueTokenPair(user) {
  return {
    accessToken: createAccessToken(user),
    refreshToken: createRefreshToken(user),
  }
}

// Middleware проверки access-токена для защищённых эндпоинтов.
function authRequired(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ')
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Требуется access-токен в заголовке Authorization' })
  }

  try {
    const payload = jwt.verify(token, ACCESS_SECRET)
    if (payload.type !== 'access') {
      return res.status(401).json({ message: 'Передан не access-токен', code: 'ACCESS_TOKEN_INVALID' })
    }
    const user = users.find((item) => String(item.id) === String(payload.sub))
    if (!user) {
      return res.status(401).json({ message: 'Пользователь не найден', code: 'ACCESS_TOKEN_INVALID' })
    }
    req.user = user
    return next()
  } catch (error) {
    const expired = error.name === 'TokenExpiredError'
    return res.status(401).json({
      message: expired ? 'Access-токен истёк' : 'Access-токен недействителен',
      code: expired ? 'ACCESS_TOKEN_EXPIRED' : 'ACCESS_TOKEN_INVALID',
    })
  }
}

// POST /auth/login — вход по логину (или email) и паролю.
app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {}

  if (!username || !password) {
    return res.status(400).json({ message: 'Укажите логин и пароль' })
  }

  const user = findUserByLogin(username)
  if (!user || user.password !== password) {
    return res.status(401).json({ message: 'Неверный логин или пароль' })
  }

  const tokens = issueTokenPair(user)
  return res.json({
    user: toPublicUser(user),
    ...tokens,
  })
})

// POST /auth/refresh — обновление пары токенов по refresh-токену.
app.post('/auth/refresh', (req, res) => {
  const { refreshToken } = req.body || {}

  if (!refreshToken) {
    return res.status(401).json({ message: 'Refresh-токен отсутствует', code: 'REFRESH_TOKEN_MISSING' })
  }

  let payload
  try {
    payload = jwt.verify(refreshToken, REFRESH_SECRET)
  } catch {
    return res.status(401).json({ message: 'Refresh-токен недействителен или истёк', code: 'REFRESH_TOKEN_INVALID' })
  }

  if (payload.type !== 'refresh' || !payload.jti || !activeRefreshTokens.has(payload.jti)) {
    return res.status(401).json({ message: 'Refresh-токен отозван или недействителен', code: 'REFRESH_TOKEN_INVALID' })
  }

  const user = users.find((item) => String(item.id) === String(payload.sub))
  if (!user) {
    return res.status(401).json({ message: 'Пользователь не найден', code: 'REFRESH_TOKEN_INVALID' })
  }

  // Ротация: старый refresh-токен больше не действителен.
  activeRefreshTokens.delete(payload.jti)

  const tokens = issueTokenPair(user)
  return res.json({
    user: toPublicUser(user),
    ...tokens,
  })
})

// POST /auth/logout — отзыв refresh-токена на сервере.
// Клиент в любом случае очищает токены локально.
app.post('/auth/logout', (req, res) => {
  const { refreshToken } = req.body || {}
  if (refreshToken) {
    try {
      const payload = jwt.verify(refreshToken, REFRESH_SECRET)
      if (payload.jti) {
        activeRefreshTokens.delete(payload.jti)
      }
    } catch {
      // Токен уже недействителен — выходим успешно (идемпотентный logout).
    }
  }
  return res.status(204).end()
})

// GET /auth/me — защищённый эндпоинт: возвращает данные текущего пользователя.
app.get('/auth/me', authRequired, (req, res) => {
  return res.json({ user: toPublicUser(req.user) })
})

// GET /protected/tasks — демонстрационный защищённый ресурс.
app.get('/protected/tasks', authRequired, (req, res) => {
  return res.json({
    message: 'Доступ к защищённому ресурсу разрешён',
    user: toPublicUser(req.user),
    tasks: [
      { id: 1, title: 'Форма входа сохраняет access- и refresh-токены', done: true },
      { id: 2, title: 'Request-interceptor добавляет Authorization: Bearer …', done: true },
      { id: 3, title: 'Response-interceptor обрабатывает 401 и повторяет запрос', done: true },
      { id: 4, title: 'Сессия восстанавливается после перезагрузки страницы', done: true },
      { id: 5, title: 'Выход очищает токены и сбрасывает Zustand-хранилище', done: true },
    ],
    serverTime: new Date().toISOString(),
  })
})

app.use((req, res) => {
  res.status(404).json({ message: `Эндпоинт ${req.method} ${req.originalUrl} не найден` })
})

app.listen(PORT, () => {
  console.log(`Mock API для КТ 5 запущен: http://localhost:${PORT}`)
  console.log(`Access-токен живёт ${ACCESS_TOKEN_TTL}, refresh-токен — ${REFRESH_TOKEN_TTL}`)
  console.log('Демо-пользователи: student / student123, admin / admin123')
})
