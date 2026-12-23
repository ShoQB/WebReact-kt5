# КТ 5. Управление сессией пользователя

Практическое задание по дисциплине «Разработка веб-приложений (React)» (3291.РВП.F),
раздел 5 «Формы, авторизация и работа с токенами», тема 5.3.

Реализован полный жизненный цикл сессии пользователя:

- вход по логину и паролю (`POST /auth/login`) с сохранением access- и refresh-токенов;
- автоматическое добавление `Authorization: Bearer <accessToken>` к запросам (axios request-interceptor);
- перехват `401`, обновление access-токена через `POST /auth/refresh` и повтор исходного запроса
  (axios response-interceptor + защита от одновременных refresh через single-flight);
- при невалидном/отсутствующем refresh-токене — очистка сессии и перенаправление на `/login`;
- восстановление сессии после перезагрузки страницы (F5) по токенам из `localStorage`;
- выход с удалением обоих токенов и сбросом Zustand-хранилища.

## Стек

- **Frontend:** React 19, Vite 8, React Router 7, Axios, Zustand
- **Mock-бэкенд:** Node.js + Express + JWT (`jsonwebtoken`), нужен только для демонстрации

## Быстрый запуск

Зависимости уже установлены. Если проект переносится на другой компьютер:

```bash
npm install
npm run dev
```

`npm run dev` одной командой запускает:

- **mock API** — http://localhost:3001
- **React-клиент** — http://localhost:5173 (Vite проксирует `/auth/*` и `/protected/*` на API)

Открыть в браузере: **http://localhost:5173**

Запуск по отдельности (например, в двух терминалах):

```bash
npm run dev:server   # только API
npm run dev:client   # только Vite
```

### Демо-пользователи

| Логин     | Пароль       | Роль        |
| --------- | ------------ | ----------- |
| `student` | `student123` | Студент     |
| `admin`   | `admin123`   | Преподаватель |

> Время жизни токенов: **access — 60 секунд**, **refresh — 7 дней**. Короткий access-токен
> сделан намеренно, чтобы автоматическое обновление было легко показать. Изменить можно
> переменными окружения `ACCESS_TOKEN_TTL` и `REFRESH_TOKEN_TTL` при запуске сервера.

## Структура проекта

```
├── server/
│   └── index.js                  # mock API: /auth/login, /auth/refresh, /auth/logout, /auth/me, /protected/tasks
├── src/
│   ├── api/
│   │   ├── http.js               # axios-инстанс + request/response-интерцепторы
│   │   ├── authApi.js            # методы login / logout / getMe / getProtectedTasks
│   │   └── tokenStorage.js       # чтение/запись/очистка токенов в localStorage
│   ├── store/
│   │   ├── authStore.js          # Zustand-хранилище авторизации
│   │   └── logStore.js           # журнал событий сессии (для наглядной демонстрации)
│   ├── components/
│   │   ├── ProtectedRoute.jsx    # защита приватных маршрутов
│   │   └── Loader.jsx
│   ├── pages/
│   │   ├── LoginPage.jsx         # форма входа
│   │   └── ProfilePage.jsx       # личный кабинет: профиль, токены, защищённый ресурс
│   ├── utils/
│   │   └── jwt.js                # декодирование payload JWT (таймер жизни access-токена)
│   ├── App.jsx                   # восстановление сессии при загрузке приложения
│   ├── router.jsx                # маршруты /login, /profile, /
│   ├── main.jsx
│   └── index.css
├── vite.config.js                # прокси /auth и /protected на localhost:3001
└── package.json
```

## Соответствие критериям оценивания

| Критерий | Где реализовано | Баллы |
| --- | --- | --- |
| Форма входа работает, токен сохраняется и прикрепляется к запросам через axios interceptor | `LoginPage.jsx` → `authApi.login` → `authStore.setSession` сохраняет `accessToken`, `refreshToken`, `authUser` в `localStorage`; `http.js` (request-interceptor) добавляет `Authorization: Bearer …` | 3 |
| Выход полностью очищает токены и сбрасывает доступ к защищённым маршрутам | `ProfilePage.handleLogout` → `authStore.clearSession()` (удаляет оба токена и пользователя из `localStorage` + сбрасывает Zustand) → редирект на `/login`; `ProtectedRoute` не пускает на приватные маршруты | 2 |
| Реализован механизм обновления access-токена через refresh-токен | `http.js` (response-interceptor): `401` → `POST /auth/refresh` с `refreshToken` → сохранение новой пары токенов → повтор исходного запроса; при неудаче — `clearSession()` и редирект на `/login` | 3 |
| Сессия корректно восстанавливается после перезагрузки страницы | `App.jsx` (`restoreSession`): при старте вызывается защищённый `GET /auth/me` с токеном из `localStorage`; при истёкшем access-токене интерцептор сам выполняет refresh | 2 |

## Как продемонстрировать работу (сценарий для защиты)

1. **Вход и сохранение токенов.**
   Открыть http://localhost:5173 — неавторизованный пользователь перенаправляется на `/login`.
   Войти под `student / student123`. В DevTools → Application → Local Storage появятся ключи
   `accessToken`, `refreshToken`, `authUser`. Во вкладке Network у `GET /protected/tasks`
   в заголовках запроса виден `Authorization: Bearer <accessToken>`.

2. **Восстановление сессии после F5.**
   Нажать F5 на `/profile` — приложение отправит `GET /auth/me`, пользователь останется
   авторизован. Если access-токен успел истечь, в Network будет цепочка
   `GET /auth/me 401 → POST /auth/refresh 200 → GET /auth/me 200`.

3. **Автоматическое обновление access-токена.**
   - Вариант А: дождаться окончания таймера «access истёк» (60 секунд) и нажать
     «Обновить данные»;
   - Вариант Б: нажать кнопку «Симулировать истёкший access-токен» — она подменяет
     access-токен на заведомо невалидный и выполняет защищённый запрос.

   В обоих случаях в Network видно: `GET /protected/tasks 401` → `POST /auth/refresh 200` →
   повторный `GET /protected/tasks 200`. В журнале событий на странице отображаются шаги,
   а в `localStorage` заменяются оба токена (refresh-токен ротируется).

4. **Невалидный refresh-токен.**
   - Вариант А: перезапустить бэкенд (его in-memory список активных refresh-токенов
     очистится) и нажать «Симулировать истёкший access-токен». Цепочка:
     `GET /protected/tasks 401 → POST /auth/refresh 401` → сессия очищается,
     пользователь перенаправляется на `/login`.
   - Вариант Б: в DevTools → Application → Local Storage заменить значения `accessToken`
     и `refreshToken` на произвольные невалидные строки и нажать F5. При старте:
     `GET /auth/me 401 → POST /auth/refresh 401` → очистка `localStorage` и переход на `/login`.

5. **Выход.**
   Нажать «Выйти». Уходит `POST /auth/logout` (204), из `localStorage` исчезают
   `accessToken`, `refreshToken`, `authUser`, Zustand-состояние сбрасывается, происходит
   переход на `/login`. Попытка открыть `/profile` напрямую снова перенаправляет на `/login`.

## API (mock-бэкенд)

| Метод | Эндпоинт | Доступ | Описание |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | публичный | `{ username, password }` → `{ user, accessToken, refreshToken }`; неверные данные → `401` |
| `POST` | `/auth/refresh` | по refresh-токену | `{ refreshToken }` → новая пара `{ user, accessToken, refreshToken }`; старый refresh-токен отзывается (ротация) |
| `POST` | `/auth/logout` | публичный | `{ refreshToken }` → отзыв refresh-токена на сервере, `204` |
| `GET` | `/auth/me` | `Bearer accessToken` | данные текущего пользователя; `401`, если токен отсутствует/истёк |
| `GET` | `/protected/tasks` | `Bearer accessToken` | демонстрационный защищённый ресурс |

## Переменные окружения

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `PORT` | `3001` | порт mock API |
| `ACCESS_TOKEN_TTL` | `60s` | время жизни access-токена |
| `REFRESH_TOKEN_TTL` | `7d` | время жизни refresh-токена |
| `VITE_API_URL` | `''` (через прокси Vite) | базовый URL API для клиента (если фронт и бэк на разных адресах) |

## Примечания

- Токены хранятся в `localStorage` — это требование задания. В продакшене refresh-токен
  предпочтительно хранить в `HttpOnly` cookie.
- Mock-бэкенд хранит активные refresh-токены и пользователей в памяти: после его перезапуска
  потребуется войти заново.
- Проверка кода: `npm run lint`, production-сборка: `npm run build`.
