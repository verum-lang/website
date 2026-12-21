---
locale: "uk"
title: "HTTP/3-клієнт"
description: "Налаштування параметрів HTTP/3-клієнта, запитів і відповідей за допомогою `core.net.h3.client.H3Client` поверх стека QUIC на чистому Verum."
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/uk/docs/cookbook/h3-client"
---

# HTTP/3-клієнт {#http-3-client}

API повідомлень і фреймів HTTP/3 працює з байтами потоків QUIC. `H3Client`
розв'язує адресу співрозмовника й ставить у чергу початкові односпрямовані
потоки керування HTTP/3 та QPACK у `H3Connection` в пам'яті, тоді як гачки
надсилання й отримання мережевого транспорту QUIC ще не під'єднані для обміну
байтами з віддаленим вузлом. Наведені нижче приклади показують налаштування
параметрів клієнта й налаштувань протоколу, побудову запитів та інспектування
відповідей у пам'яті.

## Налаштування ліміту секції полів {#configure-a-field-section-limit}

Оголосіть ліміт у 32 КіБ для нестиснених секцій полів, які надсилає
співрозмовник. `H3Settings.defaults()` опускає це налаштування
(`field_section_limit()` повертає `Maybe.None`). Передавання `0_u64` оголошує
скінченний нульовий ліміт у байтах; значення, більші за `QUIC_VARINT_MAX`
(`2⁶² − 1`), повертають `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте отримані налаштування до `ClientOptions.default().with_settings(settings)`
перед створенням клієнта. `ClientOptions.default()` починає з порожнього
сховища довіри (`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` у
30 секунд, `connect_timeout` у 10 секунд і `verify_hostname: true`; викликайте
`ClientOptions.with_system_trust()`, щоб завантажити системні кореневі
сертифікати довіри за наявності.

## Побудова запиту {#build-a-request}

`H3Request.get(authority, path)` формує HTTPS-запит GET. Використовуйте
`H3Request.post(authority, path, body)` для тіла `List<Byte>` у власності та
додавайте в ланцюжок `with_header(name, value)`, щоб додати `content-type` або
інше поле заголовка. `to_field_list()` видає спочатку чотири псевдозаголовки
запиту (`:method`, `:scheme`, `:authority`, `:path`), а потім звичайні
заголовки в порядку додавання.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

У `H3Client` виклик `send(&req).await` ставить запит у чергу на наступному
двоспрямованому потоці клієнта й прокачує події, доки не надійде відповідь або
не сплине `idle_timeout`. Зручні методи `get(path).await` і
`post(path, content_type, body).await` повторно використовують `authority`,
розібраний з URL з'єднання.

## Читання відповіді {#read-a-response}

Читайте публічні поля `H3Response` напряму: `status` має тип `UInt16`, `body` —
`List<Byte>` у власності, а `headers` і `trailers` — це списки значень
`QpackHeaderField` (текстові поля `name` і `value`). Перебирайте їх у порядку
списку, коли мають значення повторювані імена полів. Порожній список `trailers`
означає відповідь без прикінцевої секції полів.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Під час створення відповіді використовуйте `H3Response.ok(body)` для статусу
`200_u16` або `H3Response.status(code)` для явного коду статусу. Додавайте
заголовки через `with_header(name, value)`. Перед передаванням відповіді до
`H3Connection.send_response` можна задати `body` і `trailers`. Див.
[огляд модуля HTTP/3](/uk/docs/stdlib/net/http3/).

## Транспорт і відновлення сесії {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` розбирає URL зі схемою `https`
(повертаючи `H3ClientError.UnsupportedScheme` для будь-якої іншої схеми),
розв'язує адресу співрозмовника через `core.net.dns.resolve_async` (або
напряму розбирає літерал IPv6 у квадратних дужках) і створює
`H3Connection.new_client(opts.settings)` у пам'яті. Розв'язаний стан можна
перевірити методами `authority()`, `peer_addr()` та `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` спочатку
порівнює `early_data.len()` із `session.early_data_limit()`, повертаючи
`H3ClientError.EarlyDataTooLarge` у разі перевищення перед делегуванням до
`H3Client.connect`. Надсилання запитів, отримання відповідей співрозмовника та
підтвердження прийняття ранніх даних потребують під'єднаного потокового
транспорту QUIC; без нього `send`, `get` і `post` очікують до завершення
`opts.idle_timeout` і повертають `H3ClientError.Timeout`. Ліміт секції полів
керує розміром заголовків HTTP/3 незалежно від ліміту ранніх даних квитка
сесії.

## Помилки {#errors}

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

`H3Layer(_)` обгортає модель помилок RFC 9114 §8.1 — див.
[каталог помилок HTTP/3](/uk/docs/stdlib/net/http3/).

## Див. також {#see-also}

- [Фрейми HTTP/3](/uk/docs/stdlib/net/http3/frames) — дротовий рівень, який
  формує `H3Client`.
- [QPACK](/uk/docs/stdlib/net/http3/qpack) — як стискаються заголовки запитів.
- [`core.net.quic.api.QuicClient`](/uk/docs/cookbook/quic-client) — базовий
  транспорт «під капотом».
