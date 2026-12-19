---
title: HTTP/3-клиент
description: Выполнение HTTP/3-запросов с помощью `core.net.h3.client.H3Client` поверх стека QUIC на чистом Verum.
locale: "ru"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/ru/docs/cookbook/h3-client"
---

# HTTP/3-клиент {#http-3-client}

API сообщений и фреймов HTTP/3 работают с байтами потоков QUIC. Высокоуровневый
клиент в настоящее время разрешает адрес узла и ставит в очередь его управляющие потоки,
но его транспорт не обменивается прикладными байтами. Примеры ниже
охватывают настройку соединения и работу с данными ответа в памяти.

## Настройка лимита секции полей {#configure-a-field-section-limit}

Анонсируйте ограничение в 32 КиБ для несжатых секций полей, отправляемых удалённой стороной.
По умолчанию этот параметр опускается. Значение ноль задаёт конечный предел.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте возвращённые настройки в `ClientOptions.default().with_settings(settings)`
перед созданием клиента.

## Построение запроса {#build-a-request}

`H3Request.get(authority, path)` строит GET-запрос. Используйте
`H3Request.post(authority, path, body)` для владения байтовым телом и добавьте в цепочку
`with_header(name, value)`, чтобы указать тип содержимого или другое поле.
`to_field_list()` сначала выдаёт псевдозаголовки запроса. Обычные заголовки
следуют в том порядке, в котором вы их добавили. Передайте запрос в `client.send(&req)`.
Вспомогательные методы клиента `get(path)` и `post(path, content_type, body)` используют
значение authority из URL соединения.

## Чтение ответа {#read-a-response}

Считывайте поля напрямую. `status` имеет тип `UInt16`, а `body` — это собственный
`List<Byte>`. Списки `headers` и `trailers` содержат значения
`QpackHeaderField` с текстовыми полями `name` и `value`. Итерируйте в порядке списка,
когда важны повторяющиеся имена. Пустой список trailers означает ответ
без завершающей секции полей.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

При конструировании ответа используйте `H3Response.ok(body)` для статуса 200 или
`H3Response.status(code)` для явного выбора статуса. Добавляйте заголовки
с помощью `with_header(name, value)`. Вы можете задать тело и добавить завершающие заголовки (trailers)
перед передачей ответа в `H3Connection.send_response`.
[Пример HTTP/3-ответа](/ru/docs/stdlib/net/http3/)

## Транспорт и возобновление сеанса {#transport-and-resumption}

`H3Client.connect` разбирает HTTPS URL и разрешает адрес удалённой стороны.
`connect_resumed` также проверяет длину ранних данных (early-data) относительно билета
сеанса TLS. Оба конструктора создают HTTP/3-соединение в памяти. Отправка
запросов, получение ответов и подтверждение приёма ранних данных со стороны
пира требуют транспорта потоков QUIC. Лимит секции полей управляет размером
HTTP/3-заголовков независимо от лимита ранних данных в билете.

## Ошибки {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` оборачивает коды ошибок RFC 9114 §8.1 — смотрите
[`h3_error_variants`](/ru/docs/stdlib/net/http3/).

## Смотрите также {#see-also}

- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — сетевой уровень,
  который формирует `H3Client`.
- [QPACK](/ru/docs/stdlib/net/http3/qpack) — как сжимаются заголовки запросов.
- [`core.net.quic.api.QuicClient`](/ru/docs/cookbook/quic-client) — транспорт,
  работающий под капотом.
