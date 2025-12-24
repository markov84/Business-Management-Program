# Технически данни и конфигурация

Документът описва архитектурата, инфраструктурните зависимости и начините за конфигуриране на системата.

## Архитектура
```
┌────────────┐      REST / WebSocket      ┌──────────────┐      Mongo Driver      ┌────────────┐
│  Frontend  │  <──────────────────────>  │   Node/Express│  <──────────────────> │  MongoDB    │
│ (React)    │      HTTPS / WS           │   Services    │      Replica Set       │  Cluster    │
└────────────┘                            └──────────────┘                         └────────────┘
```
- **Frontend** (`client/`): React (CRA/Vite) с Context API, React Router и service слой на Axios (`client/src/services`).
- **Backend** (`server/`): Express.js с modular routes, Mongoose модели и Socket.IO събития (настройка в `socket/socketManager.js`).
- **Фонови задачи**: автоматични бекъпи, audit логове и cron задачи в `server/services`.

## Основни директории
| Път | Описание |
| --- | --- |
| `client/src/pages` | Функционални екрани (Products, Orders, Reports и др.). |
| `client/src/components` | Споделени компоненти – Layout, Notification Center, Mobile FAB. |
| `client/src/context` | `AuthContext`, `ThemeContext` и hook-ове за глобално състояние. |
| `server/routes` | Express роутове групирани по домейн (auth, products, sales, reports). |
| `server/models` | Mongoose схеми за users, stores, products, orders, invoices и др. |
| `server/services` | Token, email, audit лог, автоматичен бекъп, cron tasks. |
| `server/config` | Настройки за база (`database.js`), Swagger, rate limiting. |

## Околни променливи
### Client (`client/.env`)
```
REACT_APP_API_URL=http://127.0.0.1:5000/api/v1
REACT_APP_SOCKET_URL=http://127.0.0.1:5000
REACT_APP_ADMIN_LOGIN=...
REACT_APP_ADMIN_PASSWORD=...
REACT_APP_ADMIN_GUEST_LOGIN=...
REACT_APP_ADMIN_GUEST_PASSWORD=...
REACT_APP_OBSERVER_LOGIN=...
REACT_APP_OBSERVER_PASSWORD=...
REACT_APP_BUILD_VERSION=local
```
### Server (`server/.env`)
```
PORT=5000
MONGO_URI=mongodb://user:pass@host:27017/lighting
JWT_SECRET=...
JWT_EXPIRES_IN=1d
REFRESH_TOKEN_TTL=7d
RATE_LIMIT_WINDOW=60000
RATE_LIMIT_MAX=100
BACKUP_CRON=0 3 * * *
UPLOAD_MAX_SIZE_MB=15
EMAIL_TRANSPORT=smtp://user:pass@mail.local
```
- Променете `REACT_APP_API_URL` и `REACT_APP_SOCKET_URL` при мобилни тестове или production прокси.
- `BACKUP_CRON` използва стандартен cron синтаксис; по подразбиране бекъпите се пазят локално в `backups/automatic/`.

## Сигурност и роли
- Middleware слоеве: `auth.js` (JWT верификация + роля), `rateLimiting.js`, `errorHandler.js`, `upload.js` (валидира MIME типове).
- Поддържани роли: `admin`, `manager`, `observer`, `guest`. Правилата за достъп се прилагат в роутовете и на фронтенд чрез `ProtectedRoute` компонента.
- Логване на действия: `auditLogger.js` записва userId, IP, действие и payload. Логовете се завъртат ежедневно чрез Winston transport в `utils/logger.js`.
- Секрети: съхранявайте `.env` само локално; за production използвайте secrets manager (Azure Key Vault/AWS SSM).

## База данни
- Основни колекции: `users`, `stores`, `products`, `orders`, `invoices`, `customers`, `employees`, `counters`.
- Индекси:
  - `products`: `{ sku: 1 }` (уникален), `{ name: "text" }` за търсене.
  - `stores`: `{ code: 1 }` (уникален).
  - `orders`: `{ customerId: 1, status: 1 }` за бързи филтри.
- Тригери (middleware):
  - `Product` pre-save нормализира `imageUrl` и изчиства празни стойности.
  - `Order` pre-validate проверява лимити на клиент и наличности в инвентара.
- Резервни копия: `automaticBackupService` прави BSON архив и пише метаданни (`size`, `timestamp`) в `backups/automatic/daily-*.json`.

## Интеграции и комуникация
- **REST API** – стандартен JSON формат, версия `v1`. Документация може да се активира през Swagger (`server/config/swagger.js`).
- **WebSocket/Socket.IO** – канал `notifications` за инциденти, бекъп статус и live продажби. Клиентската част се инициализира в `NotificationCenter`.
- **Email** – `emailService.js` използва Nodemailer със SMTP транспорт от `.env`.

## Билд и деплой
1. `client/`: стартирайте `npm run build`; артефактът е в `client/build`.
2. `server/`: `npm ci --only=production`, копирайте `.env` и статичните файлове (ако ще обслужвате frontend през Express).
3. Настройте процес мениджър (PM2/systemd) за `server/server.js`.
4. Поставете reverse proxy (Nginx/Caddy) за SSL, компресия и маршрутизиране `/api` и `/socket.io`.
5. Активирайте лог ротация и наблюдение (Elastic Stack, Grafana Loki или подобно).

## Мониторинг и поддръжка
- Health endpoint: `GET /api/v1/dashboard/health` връща статус за база, sockets и cron задачи.
- Логове: `server/utils/logger.js` -> `/server/logs/*.log`. Следете за `ERROR` и `WARN` записи.
- Backups: проверявайте `backups/automatic/` за свежи файлове и валидирайте размерите спрямо продукционните данни.
- Socket наблюдение: `socketManager` записва connect/disconnect събития; активирайте debug чрез `DEBUG=socket:*`.

## Тестове и QA
- **API smoke**: `POST /api/v1/auth/login`, `GET /api/v1/products`, `POST /api/v1/orders` със sample payload.
- **Контрол на качеството**: manual regression (Login → Dashboard → Products → Orders → Reports). Планирано е добавяне на Cypress suite в `client/cypress`.
- **Load тест**: използвайте k6 или Artillery срещу `/api/v1/orders` и `/api/v1/products/bulk` с JWT токен.

## Пътна карта за подобрения
- Обединяване на build и server чрез Docker multi-stage образ.
- Автоматично качване на бекъпите в cloud storage (Azure Blob/S3).
- Добавяне на SSO (Azure AD) чрез OAuth proxy.

Използвайте този файл като техническа справка при конфигуриране, деплой и incident response.
