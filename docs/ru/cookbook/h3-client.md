---
locale: "ru"
title: "HTTP/3-клиент"
description: "Настройка параметров HTTP/3-клиента, формирование запросов и чтение ответов с помощью `core.net.h3.client.H3Client` поверх стека QUIC на чистом Verum."
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/ru/docs/cookbook/h3-client"
---

# HTTP/3-клиент {#http-3-client}

Программные интерфейсы сообщений и кадров HTTP/3 работают поверх байтов потоков
QUIC. `H3Client` разрешает адрес удалённого узла и ставит в очередь начальные
однонаправленные управляющий и QPACK-потоки HTTP/3 внутри находящегося в памяти
`H3Connection`, при этом сетевые хуки отправки и приёма QUIC-транспорта ещё не
подключены для обмена байтами с удалённым узлом. Приведённые ниже примеры
показывают настройку параметров клиента и соединений, конструирование запросов и
инспекцию ответов в памяти.

## Настройка ограничения на секцию полей {#configure-a-field-section-limit}

Объявление ограничения в 32 КиБ на размер несжатых секций полей, принимаемых от
удалённой стороны. `H3Settings.defaults()` не включает этот параметр
(`field_section_limit()` возвращает `Maybe.None`). Передача `0_u64` объявляет
конечное нулевое ограничение; значения выше `QUIC_VARINT_MAX` (`2⁶² − 1`)
возвращают `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте полученные настройки в `ClientOptions.default().with_settings(settings)`
перед созданием клиента. `ClientOptions.default()` запускается с пустым
хранилищем доверенных сертификатов (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` равным 30 секундам, `connect_timeout` равным 10 секундам и
`verify_hostname: true`; вызовите `ClientOptions.with_system_trust()`, чтобы
загрузить системные корневые сертификаты при их наличии.

## Построение запроса {#build-a-request}

`H3Request.get(authority, path)` создаёт HTTPS GET-запрос. Используйте
`H3Request.post(authority, path, body)` для тела запроса `List<Byte>` с
передачей владения и добавляйте `content-type` или другие заголовки цепочкой
вызовов `with_header(name, value)`. Метод `to_field_list()` выдаёт сначала
четыре псевдозаголовка запроса (`:method`, `:scheme`, `:authority`, `:path`), а
затем обычные заголовки в порядке их добавления.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

У `H3Client` вызов `send(&req).await` ставит запрос в очередь на следующем
двунаправленном клиентском потоке и продолжает опрос до прихода ответа или
истечения `idle_timeout`. Вспомогательные методы `get(path).await` и
`post(path, content_type, body).await` повторно используют `authority`,
извлечённый из URL соединения.

## Чтение ответа {#read-a-response}

Обращайтесь к публичным полям `H3Response` напрямую: `status` имеет тип
`UInt16`, `body` — собственный буфер `List<Byte>`, а `headers` и `trailers` —
списки значений `QpackHeaderField` (текстовые поля `name` и `value`). Обходите
их в порядке списка, когда важны повторяющиеся имена полей. Пустой список
`trailers` означает ответ без завершающей секции заголовков.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Для создания ответа используйте `H3Response.ok(body)` со статусом `200_u16` или
`H3Response.status(code)` с явным кодом состояния. Заголовки добавляются через
`with_header(name, value)`. Поля `body` и `trailers` можно задать до передачи
ответа в `H3Connection.send_response`. См.
[обзор модуля HTTP/3](/ru/docs/stdlib/net/http3/).

## Транспорт и возобновление сеанса {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` разбирает URL со схемой `https`
(возвращая `H3ClientError.UnsupportedScheme` для любой другой схемы), разрешает
адрес узла через `core.net.dns.resolve_async` (или напрямую разбирает
IPv6-литерал в квадратных скобках) и создаёт в памяти
`H3Connection.new_client(opts.settings)`. Полученное состояние можно проверить
методами `authority()`, `peer_addr()` и `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` сначала
сверяет `early_data.len()` с `session.early_data_limit()`, возвращая
`H3ClientError.EarlyDataTooLarge` при превышении, и затем делегирует вызов в
`H3Client.connect`. Отправка запросов, получение ответов от удалённого узла и
подтверждение приёма ранних данных (early data) требуют подключённого потокового
QUIC-транспорта; без него `send`, `get` и `post` ждут истечения
`opts.idle_timeout` и возвращают `H3ClientError.Timeout`. Ограничение на секцию
полей управляет размером заголовков HTTP/3 независимо от лимита ранних данных
билета сеанса.

## Ошибки {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

Вариант `H3Layer(_)` оборачивает модель ошибок RFC 9114 §8.1 — см.
[каталог ошибок HTTP/3](/ru/docs/stdlib/net/http3/).

## См. также {#see-also}

- [Кадры HTTP/3](/ru/docs/stdlib/net/http3/frames) — сетевой уровень кадров,
  формируемых `H3Client`.
- [QPACK](/ru/docs/stdlib/net/http3/qpack) — сжатие заголовков запросов.
- [`core.net.quic.api.QuicClient`](/ru/docs/cookbook/quic-client) —
  нижележащий транспорт.
