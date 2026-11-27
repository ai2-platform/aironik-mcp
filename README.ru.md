# AIRONIK MCP

[English](README.md)

MCP-сервер для компаний, которые создают ботов для своих клиентов. Ассистент может отправить запрос подключения по почте, проверить согласие и получить список ботов ваших клиентов, подключённых через вашу учётную запись интегратора. AIRONIK - продукт AI2.

Использует официальный `@modelcontextprotocol/sdk` и транспорт **stdio**. Нужны **Node.js 18 или новее** и npm. Все настройки передаются только через переменные окружения. Есть ровно три инструмента; доставка сообщений, ответы бота, решения о согласии и платежи в этот сервер не входят.

## Как получить ключ

В кабинете AIRONIK выберите **свою компанию → Настройки → Интегратор** и включите интегратора. Владелец компании может сделать это без одобрения. Сохраните ключ `airi_`: он показывается один раз. Ключ состоит из `airi_` и 64 строчных шестнадцатеричных символов. При замене старый ключ сразу отзывается.

Для доставки сообщений отдельно укажите в тех же настройках AIRONIK HTTPS-адрес своего сервера и необязательный токен приёма. Этот токен и `webhook_secret` каждого запроса отличаются от ключа интегратора.

## Запуск

Прямо из GitHub (сборка при установке):

```sh
npx -y github:ai2-platform/aironik-mcp
```

После публикации пакета в npm:

```sh
export AIRONIK_INTEGRATOR_KEY='airi_REPLACE_WITH_YOUR_64_LOWERCASE_HEX_CHARACTERS'
export AIRONIK_REGION='ru'
npx -y aironik-mcp
```

Замените заглушку своим ключом. Процесс ожидает MCP-ввод на stdin; баннера в stdout нет. Обычно эту команду запускает ваше MCP-приложение. Другой вариант: `npm install -g aironik-mcp`, затем `aironik-mcp`.

| Переменная | Назначение |
| --- | --- |
| `AIRONIK_INTEGRATOR_KEY` | Обязательный ключ: `airi_` + 64 строчных шестнадцатеричных символа. |
| `AIRONIK_REGION` | `ru` (по умолчанию), `kz` или `intl`. Выберите регион регистрации своей компании-интегратора. |
| `AIRONIK_API_BASE` | Необязательный явный базовый адрес API, приоритетнее региона. Включайте `/api`, если он нужен. Завершающий слеш убирается; `/api` автоматически не добавляется. |

Адреса взяты из `config.php` регионального стенда и функции `stand_api_base()`, используемой в `lib.php`:

| Регион | Базовый адрес API | Описание протокола |
| --- | --- | --- |
| `ru` | `https://ai2.ru/api` | [test.aironik.ru](https://test.aironik.ru/index.php?page=protocols) |
| `kz` | `https://ai2dating.kz/api` | [test.aironik.kz](https://test.aironik.kz/index.php?page=protocols) |
| `intl` | `https://ai2.dating/api` | [test.aironik.ai](https://test.aironik.ai/index.php?page=protocols) |

Например, `AIRONIK_API_BASE=https://ai2dating.kz/api` переопределяет `AIRONIK_REGION=ru`. Для явного адреса нужен HTTPS без логина, пароля, query-параметров и фрагмента. HTTP разрешён только на loopback (`localhost`, `127.0.0.1`, `[::1]`) для локальной разработки. Сервер не читает `.env` и не принимает настройки через аргументы командной строки.

## Claude Desktop, Claude Code и Cursor

Используйте этот JSON, заменив заглушку ключа и выбрав регион:

```json
{
  "mcpServers": {
    "aironik": {
      "command": "npx",
      "args": ["-y", "aironik-mcp"],
      "env": {
        "AIRONIK_INTEGRATOR_KEY": "airi_REPLACE_WITH_YOUR_64_LOWERCASE_HEX_CHARACTERS",
        "AIRONIK_REGION": "ru"
      }
    }
  }
}
```

- **Claude Desktop:** добавьте запись `aironik` в `claude_desktop_config.json`. Откройте файл через **Settings → Developer → Edit Config**. Обычные пути: `~/Library/Application Support/Claude/claude_desktop_config.json` в macOS и `%APPDATA%\Claude\claude_desktop_config.json` в Windows. Перезапустите Claude Desktop.
- **Claude Code:** сохраните JSON в `.mcp.json` в корне проекта, откройте проект и проверьте подключение через `/mcp`. Claude Code может запросить доверие к MCP-конфигурации проекта.
- **Cursor:** сохраните JSON в `.cursor/mcp.json` проекта или в `~/.cursor/mcp.json` пользователя. Включите сервер в настройках MCP в Cursor.

Если приложение не находит `npx`, укажите абсолютный путь в `command`. В Windows используйте `npx.cmd`; если приложению нужна командная оболочка, укажите `"command": "cmd"` и `"args": ["/c", "npx", "-y", "aironik-mcp"]`. Необязательный `AIRONIK_API_BASE` также добавляется в `env`. Сервер получает все настройки через окружение процесса.

Не добавляйте конфигурацию с ключом в Git. Этот репозиторий игнорирует `.env`, но для MCP-конфигурации редактора с учётными данными нужно отдельное исключение. Ключ никогда не записывается в журнал и не возвращается инструментами; его копии в ответах и ошибках API скрываются. Успешный ответ может содержать `webhook_secret`: он намеренно доступен вашему MCP-приложению и ассистенту. Храните его конфиденциально.

## Инструменты

| Инструмент | Маршрут относительно базового адреса API | Аргументы |
| --- | --- | --- |
| `aironik_create_connection_request` | `POST /public/aironik/integrator/requests` | `email`, `bot_name`, `external_bot_id`; необязательный `description` |
| `aironik_get_connection_request` | `GET /public/aironik/integrator/requests/{request}` | `request_id`: UUID из поля `id` ответа создания |
| `aironik_list_connected_bots` | `GET /public/aironik/integrator/bots` | Нет |

Поля создания соответствуют API: `email` - корректная почта до 254 байт; `bot_name` - непустое имя до 100 символов; `external_bot_id` - непустой идентификатор до 191 символа; `description` - строка до 4000 символов, по умолчанию пустая на стороне AIRONIK. AIRONIK приводит почту к нижнему регистру и обрезает имя по краям. Пример:

```json
{
  "email": "client@example.com",
  "bot_name": "Поддержка",
  "external_bot_id": "client-bot-001",
  "description": "Бот поддержки ваших клиентов"
}
```

Повтор POST с теми же интегратором, почтой и `external_bot_id` возвращает существующий запрос, не меняя имя и описание. Для `not_registered` повторите POST после регистрации ваших клиентов: запрос перейдёт в `pending`, письмо будет поставлено в очередь. Чтение статуса этот переход не выполняет. Отклонённые и отключённые запросы повторным POST не открываются заново.

Успешный результат - текст с JSON-ответом API (`success`, `message`, `data`). Создание и проверка статуса возвращают `id`, `status`, `external_bot_id`, `bot_name`, `description`, `bot_row_guid`, `created_at`, `decided_at`, `webhook_secret`. При наличии `bot_row_guid` добавляется `reply_url`. Даты - UTC ISO 8601; отсутствующие значения - `null`. Сохраните ID запроса и секрет для собственного обработчика сообщений и событий.

| Статус | Значение |
| --- | --- |
| `not_registered` | Почта ваших клиентов не зарегистрирована в AIRONIK. Для регистрации в Delta Key создание возвращает `id: null`, `webhook_secret: null`, без запроса согласия. |
| `pending` | Ожидается согласие ваших клиентов. |
| `accepted` | Ваши клиенты подтвердили подключение. |
| `rejected` | Ваши клиенты отказались. |
| `disconnected` | Ваши клиенты отозвали подключение; `bot_row_guid` сохраняется в ответе. |

Список ботов находится в `data.items`. Поля: `request_id`, `external_bot_id`, `status`, `created_at`, `decided_at`, `bot_row_guid`, `bot_name`, `company_name`. В него входят записи с существующим ботом, в том числе отключённые. Для действующих подключений проверяйте `status === "accepted"`. Параметров фильтрации и пагинации нет.

## Что видят ваши клиенты

Ваши зарегистрированные клиенты получают письмо с названием вашей компании и бота и видят запрос в кабинете AIRONIK. Они могут отказаться или подтвердить передачу сообщений, выбрав компанию, которой владеют. **Согласие ваших клиентов обязательно всегда.** Бот создаётся в их учётной записи и остаётся у них.

Ваши клиенты оплачивают AIRONIK **из своего кошелька AIRONIK**, по обычному тарифу внешнего бота. Они могут отключить интегратора; бот остаётся у них, прежний секрет доставки отзывается. Этот MCP-сервер не может подтвердить запрос за них или списать деньги из их кошелька.

## Подпись и ошибки

Все три маршрута получают `Authorization: Bearer <airi_key>`, `X-AI2-Timestamp` (Unix-секунды, только цифры) и `X-AI2-Signature`:

```text
canonical = timestamp + "\n" + exact_raw_body
signature = "sha256=" + lowercase_hex(HMAC_SHA256(canonical, complete_airi_key))
```

Ключ используется целиком как строка, без декодирования hex. Метод и путь в подпись не входят. Тело GET пустое. Допустимое расхождение времени - ±300 секунд; предел тела - 64000 байт. Общий лимит API - 60 запросов на интегратора за календарную минуту сервера.

Одинаковые timestamp/signature отклоняются в течение 600 секунд в области конкретного интегратора, текущего ключа, метода и нормализованного пути. Этот процесс ждёт следующей секунды перед повторной отправкой одинакового запроса. Отдельные процессы не координируются; при совпадении повторите вызов в следующую секунду. Автоматических повторов неудачных API-вызовов нет. Тайм-аут каждого fetch - 18 секунд, перенаправления запрещены.

Ошибка API возвращается текстом инструмента с `isError: true`, кодом API и HTTP-статусом. Например:

```text
AIRONIK error [not_found] (HTTP 404): The connection request was not found for this integrator.
```

| HTTP | Коды API |
| --- | --- |
| 401 | `invalid_credentials`, `bad_signature`, `stale`, `replay` |
| 403 | `integrator_unavailable` |
| 404 | `not_found` |
| 409 | `integrator_disabled` |
| 413 | `payload_too_large` |
| 422 | `bad_settings`, `encryption_unavailable`, `email_unavailable`, `protocol_guard_unavailable` |
| 429 | `rate_limited` |
| 503 | `integrator_unavailable` |

Поддерживаются `code` и `error_code`; неизвестные коды API сохраняются. Локальные ошибки: `invalid_input`, `invalid_response`, `network_error`. MCP SDK может отклонить неверные аргументы до обращения к API. Ошибки настроек выводятся в stderr и завершают процесс; stdout используется только для MCP.

## Разработка и запуск до публикации

```sh
npm install
npm run build
npm test
```

Сборка находится в `dist`. С заданным окружением запустите `node dist/index.js` или `npm start`. Для локальной MCP-конфигурации используйте `"command": "node"` и `"args": ["/absolute/path/to/aironik-mcp/dist/index.js"]` с тем же блоком `env`. Это работает до первой публикации в npm.

Тесты используют `node:test` и mock fetch, без сетевых вызовов API и настоящих ключей. Проверяются PHP-эталоны HMAC, сборка запросов, ошибки, скрытие ключа, защита от повторов и официальный MCP-клиент, включая stdio. PHP нужен только для пересоздания эталона; см. [tests/README.md](tests/README.md). `npm pack --dry-run` собирает и показывает состав пакета: публикуются только `dist`, оба README, метаданные пакета и лицензия.

Реализация опирается на PHP-маршруты AIRONIK, `AironikIntegratorRequestsController`, `AironikIntegratorRequests`, `AironikIntegratorGuard`, `AironikProtocolGuard` и описание интегратора на региональном стенде.

MIT © AI2. См. [LICENSE](LICENSE).
