---
locale: "uk"
title: "HTTP/3-клієнт"
description: "Надсилайте HTTP/3-запити поверх QUIC за допомогою core.net.http3.Http3Client і налаштовуйте низькорівневі параметри, фреймування та запити HTTP/3 через core.net.h3."
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/uk/docs/cookbook/h3-client"
---

# HTTP/3-клієнт {#http-3-client}

Verum надає інструментарій клієнта HTTP/3 на двох рівнях:

- **`core.net.http3.client.Http3Client`** — наскрізний клієнт HTTP/3 на чистому Verum поверх `QuicConnection` (RFC 9114 + RFC 9204 QPACK), готовий підключатися до реальних QUIC-серверів і обмінюватися запитами та відповідями HTTP/3.
- **`core.net.h3`** — канонічне мережеве фреймування HTTP/3 (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` та фасад у пам'яті `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` є прямим реекспортом
`core.net.h3.error.H3ErrorCode`, а мережеві константи фреймів і `SETTINGS`
містяться в `core.net.h3.frame`.

## Швидкий старт {#quick-start}

Налаштуйте `H3Settings` за RFC 9114, побудуйте `H3Request`, закодуйте його
в поля заголовків QPACK та розберіть назад за допомогою `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Наскрізні HTTP/3-запити за допомогою `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` встановлює з'єднання QUIC
(автоматично додаючи ALPN `"h3"`, якщо `config.alpn` порожній), відкриває три
односпрямовані потоки за RFC 9114 §6.2 (керування з `SETTINGS`, кодувальник
QPACK і декодувальник QPACK) та повертає придатний до повторного використання
дескриптор клієнта.

Виконуйте запити через `client.request(method, &path, &headers, body_slice).await?`
та коректно закривайте з'єднання за допомогою `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Запит GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Запит POST із корисним навантаженням JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Інспектуйте `Http3Response` безпосередньо через його публічні поля:

| Поле | Тип | Опис |
| --- | --- | --- |
| `status` | `StatusCode` | Декодований статус HTTP (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Заголовки відповіді в мережевому порядку (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Повне тіло відповіді, зібране з фреймів `DATA`. |
| `trailers` | `List<HeaderField>` | Прикінцеві заголовки, надіслані після `DATA`, якщо вони є. |

## Обробка `Http3Error` і мережевих кодів помилок {#handling-http3error-and-wire-error-codes}

Операції `Http3Client` повертають `Result<T, Http3Error>` (`core.net.http3.error`).
Зіставляйте варіанти `Http3Error` і порівнюйте `Http3ErrorCode` з константами
RFC 9114 §8.1 та RFC 9204 §6:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

Варіанти `Http3Error`: `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` та `Closed`.

## Низькорівневі налаштування, запити та фреймування `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Використовуйте `core.net.h3` безпосередньо під час побудови власних скінченних
автоматів HTTP/3, тестування мережевих кодеків QPACK / фреймів або керування
`H3Connection` поверх власного транспорту.

### Налаштування ліміту секції полів {#configure-a-field-section-limit}

Оголосіть ліміт у 32 КіБ для нестиснених секцій полів, які надсилає
співрозмовник. `H3Settings.defaults()` опускає це налаштування
(`field_section_limit()` повертає `Maybe.None`). Передавання `0_u64` оголошує
скінченний нульовий ліміт у байтах; значення, більші за `QUIC_VARINT_MAX`
(`2⁶² − 1`), повертають `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте отримані налаштування до `ClientOptions.default().with_settings(settings)`
під час конфігурування структури параметрів `core.net.h3.client`.
`ClientOptions.default()` починає з порожнього сховища довіри
(`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` у 30 секунд,
`connect_timeout` у 10 секунд і `verify_hostname: true`; викликайте
`ClientOptions.with_system_trust()`, щоб завантажити системні кореневі
сертифікати довіри за наявності.

### Побудова `H3Request` та інспектування `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` формує HTTPS-запит GET. Використовуйте
`H3Request.post(authority, path, body)` для тіла `List<Byte>` у власності та
додавайте в ланцюжок `with_header(name, value)`, щоб додати звичайні
заголовки. `to_field_list()` видає спочатку чотири псевдозаголовки запиту
(`:method`, `:scheme`, `:authority`, `:path`), а потім звичайні заголовки в
порядку додавання.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

У `H3Response` поле `status` має тип `UInt16`, `body` — `List<Byte>`, а
`headers` / `trailers` — `List<QpackHeaderField>`. Конструюйте відповіді через
`H3Response.ok(body)` або `H3Response.status(code)` із додаванням
`.with_header(name, value)`.

### Фасад у пам'яті `H3Client` та перевірки відновлення сесії {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client проти core.net.h3.client.H3Client"}

Використовуйте `core.net.http3.client.Http3Client` (перший розділ вище) для
реальних мережевих запитів поверх QUIC. `core.net.h3.client.H3Client` розв'язує
адресу співрозмовника й готує `H3Connection.new_client(opts.settings)` у пам'яті
(відкриваючи `authority()`, `peer_addr()` та `selected_alpn()`), тоді як його
транспортні гачки надсилання/отримання QUIC не під'єднані для обміну байтами зі
співрозмовником — виклик `send`, `get` або `post` очікує до спливання
`opts.idle_timeout` і повертає `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` перевіряє URL зі схемою `https`
(повертаючи `H3ClientError.UnsupportedScheme` для будь-якої іншої схеми) і
розв'язує адресу співрозмовника через `core.net.dns.resolve_async` (або
безпосередньо розбирає літерал IPv6 у квадратних дужках).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` спочатку
перевіряє `early_data.len()` відносно `session.early_data_limit()`, повертаючи
`H3ClientError.EarlyDataTooLarge` у разі перевищення перед делегуванням до
`connect`.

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

## Дивіться також {#see-also}

- [Огляд модуля HTTP/3](/uk/docs/stdlib/net/http3/) — коди помилок і скінченний автомат з'єднання.
- [Фрейми HTTP/3](/uk/docs/stdlib/net/http3/frames) — кодування мережевих фреймів і константи `SETTINGS`.
- [QPACK](/uk/docs/stdlib/net/http3/qpack) — як стискаються заголовки запитів і відповідей.
- [QUIC-клієнт](/uk/docs/cookbook/quic-client) — базовий транспорт `QuicConnection`.
- [HTTP/3-сервер](/uk/docs/cookbook/h3-server) — серверний аналог.
