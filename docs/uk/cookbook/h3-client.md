---
title: Клієнт HTTP/3
description: Надсилання HTTP/3-запитів через `core.net.h3.client.H3Client` поверх стека QUIC, написаного повністю на Verum.
locale: "uk"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/uk/docs/cookbook/h3-client"
---

# Клієнт HTTP/3 {#http-3-client}

API повідомлень і кадрів HTTP/3 працюють із байтами потоків QUIC. Високорівневий
клієнт наразі розпізнає адресу вузла та ставить у чергу його потоки керування,
проте його транспорт не обмінюється прикладними байтами. Приклади нижче
охоплюють налаштування з'єднання та роботу з даними відповіді в пам'яті.

## Налаштування обмеження секції полів {#configure-a-field-section-limit}

Оголосіть обмеження в 32 КіБ на нестиснуті секції полів, які надсилає інша сторона.
За замовчуванням цей параметр не передається. Нульове значення є скінченним обмеженням.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте отримані налаштування до `ClientOptions.default().with_settings(settings)`
перед створенням клієнта.

## Побудова запиту {#build-a-request}

`H3Request.get(authority, path)` формує GET-запит. Використовуйте
`H3Request.post(authority, path, body)` для власного тіла у вигляді байтів і додавайте
`with_header(name, value)` ланцюжком, щоб указати тип вмісту чи інше поле.
`to_field_list()` видає псевдозаголовки запиту першими. Звичайні заголовки
йдуть далі в тому порядку, у якому ви їх додали. Передайте запит у `client.send(&req)`.
Допоміжні методи клієнта `get(path)` і `post(path, content_type, body)` використовують
`authority` з URL з'єднання.

## Читання відповіді {#read-a-response}

Зчитуйте поля безпосередньо. `status` має тип `UInt16`, а `body` є власним
`List<Byte>`. Списки `headers` і `trailers` містять
значення `QpackHeaderField` із текстовими полями `name` та `value`. Ітеруйте в порядку списку,
коли повторювані імена мають значення. Порожній список `trailers` позначає відповідь
без завершальної секції полів.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Під час створення відповіді використовуйте `H3Response.ok(body)` для статусу 200 або
`H3Response.status(code)`, щоб вибрати статус явно. Додавайте заголовки
через `with_header(name, value)`. Ви можете присвоїти тіло та додати завершальні заголовки (`trailers`)
перед передачею відповіді в `H3Connection.send_response`.
[Приклад відповіді HTTP/3](/uk/docs/stdlib/net/http3/)

## Транспорт і відновлення сесії {#transport-and-resumption}

`H3Client.connect` розбирає HTTPS-URL і розв'язує адресу вузла.
`connect_resumed` також перевіряє довжину ранніх даних (early-data) щодо квитка сесії
TLS. Обидва конструктори створюють HTTP/3-з'єднання в пам'яті. Надсилання
запитів, отримання відповідей і підтвердження прийняття ранніх даних іншою
стороною вимагають потокового транспорту QUIC. Обмеження секції полів керує розміром заголовків HTTP/3
незалежно від обмеження ранніх даних квитка.

## Помилки {#errors}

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

`H3Layer(_)` обгортає коди помилок RFC 9114 §8.1 — дивіться
[`h3_error_variants`](/uk/docs/stdlib/net/http3/).

## Див. також {#see-also}

- [Кадри HTTP/3](/uk/docs/stdlib/net/http3/frames) — мережевий рівень, який
  видає `H3Client`.
- [QPACK](/uk/docs/stdlib/net/http3/qpack) — як стискаються заголовки запитів.
- [`core.net.quic.api.QuicClient`](/uk/docs/cookbook/quic-client) —
  транспорт «під капотом».
