---
locale: "ru"
title: "HTTP/3-клиент"
description: "Отправка HTTP/3-запросов поверх QUIC через core.net.http3.Http3Client и настройка низкоуровневых параметров HTTP/3, кадрирования и запросов с помощью core.net.h3."
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/ru/docs/cookbook/h3-client"
---

# HTTP/3-клиент {#http-3-client}

Verum предоставляет инструментарий HTTP/3-клиента на двух уровнях:

- **`core.net.http3.client.Http3Client`** — сквозной HTTP/3-клиент на чистом Verum поверх `QuicConnection` (RFC 9114 + RFC 9204 QPACK), готовый устанавливать соединения с реальными QUIC-серверами и обмениваться HTTP/3-запросами и ответами.
- **`core.net.h3`** — каноническое сетевое кадрирование HTTP/3 (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` и находящийся в памяти фасад `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` является прямым реэкспортом
`core.net.h3.error.H3ErrorCode`, а сетевые константы кадров и `SETTINGS`
находятся в `core.net.h3.frame`.

## Быстрый старт {#quick-start}

Настройте параметры RFC 9114 `H3Settings`, соберите `H3Request`, закодируйте его
в поля заголовков QPACK и выполните обратный разбор с помощью `parse_request_from_fields`:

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

## Сквозные HTTP/3-запросы с помощью `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` устанавливает соединение QUIC
(автоматически добавляя ALPN `"h3"`, если `config.alpn` пуст), открывает три
однонаправленных потока согласно RFC 9114 §6.2 (управляющий поток с `SETTINGS`,
кодировщик QPACK и декодировщик QPACK) и возвращает переиспользуемый дескриптор
клиента.

Отправляйте запросы с помощью `client.request(method, &path, &headers, body_slice).await?`
и корректно закрывайте соединение через `client.close().await?`:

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

    // 1. GET-запрос
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. POST-запрос с полезной нагрузкой JSON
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

Инспектируйте `Http3Response` напрямую через его публичные поля:

| Поле | Тип | Описание |
| --- | --- | --- |
| `status` | `StatusCode` | Декодированный HTTP-статус (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Заголовки ответа в сетевом порядке (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Полная полезная нагрузка ответа, собранная из кадров `DATA`. |
| `trailers` | `List<HeaderField>` | Трейлерные заголовки, отправленные после `DATA`, при наличии. |

## Обработка `Http3Error` и сетевых кодов ошибок {#handling-http3error-and-wire-error-codes}

Операции `Http3Client` возвращают `Result<T, Http3Error>` (`core.net.http3.error`).
Выполняйте сопоставление по вариантам `Http3Error` и сравнивайте `Http3ErrorCode`
с константами RFC 9114 §8.1 и RFC 9204 §6:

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

Варианты `Http3Error`: `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` и `Closed`.

## Низкоуровневые настройки, запросы и кадрирование `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Используйте `core.net.h3` напрямую при создании собственных конечных автоматов
HTTP/3, тестировании сетевых кодеков QPACK / кадров или управлении `H3Connection`
поверх собственного транспорта.

### Настройка ограничения на секцию полей {#configure-a-field-section-limit}

Объявите ограничение в 32 КиБ на размер несжатых секций полей, отправляемых
удалённой стороной. `H3Settings.defaults()` опускает этот параметр
(`field_section_limit()` возвращает `Maybe.None`). Передача `0_u64` объявляет
конечное нулевое ограничение; значения выше `QUIC_VARINT_MAX` (2⁶² − 1)
возвращают `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Передайте возвращённые настройки в `ClientOptions.default().with_settings(settings)`
при конфигурации структуры параметров `core.net.h3.client`. `ClientOptions.default()`
начинает с пустого хранилища доверия (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` в 30 секунд, `connect_timeout` в 10 секунд и
`verify_hostname: true`; вызовите `ClientOptions.with_system_trust()`, чтобы
загрузить системные корневые сертификаты доверия при их наличии.

### Построение `H3Request` и инспекция `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` строит HTTPS-запрос GET. Используйте
`H3Request.post(authority, path, body)` для владеемого тела `List<Byte>` и
добавляйте обычные заголовки цепочкой `with_header(name, value)`.
`to_field_list()` сначала выдаёт четыре псевдозаголовка запроса (`:method`,
`:scheme`, `:authority`, `:path`), а затем обычные заголовки в порядке добавления.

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

У `H3Response` поле `status` имеет тип `UInt16`, `body` — `List<Byte>`, а
`headers` / `trailers` — `List<QpackHeaderField>`. Создавайте ответы с помощью
`H3Response.ok(body)` или `H3Response.status(code)` с добавлением `.with_header(name, value)`.

### Фасад в памяти `H3Client` и проверки возобновления {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client против core.net.h3.client.H3Client"}

Для живых сетевых запросов поверх QUIC используйте `core.net.http3.client.Http3Client`
(первый раздел выше). `core.net.h3.client.H3Client` разрешает адрес удалённого
узла и подготавливает находящийся в памяти `H3Connection.new_client(opts.settings)`
(предоставляя `authority()`, `peer_addr()` и `selected_alpn()`), тогда как его
транспортные хуки отправки и приёма QUIC не подключены к обмену байтами с узлом —
вызовы `send`, `get` и `post` ждут истечения `opts.idle_timeout` и возвращают
`H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` проверяет URL со схемой `https` (возвращая
`H3ClientError.UnsupportedScheme` для любой другой схемы) и разрешает адрес
узла через `core.net.dns.resolve_async` (или напрямую разбирает литерал IPv6
в квадратных скобках). `H3Client.connect_resumed(url_text, opts, session, early_data).await`
сначала сверяет `early_data.len()` с `session.early_data_limit()`, возвращая
`H3ClientError.EarlyDataTooLarge` при переполнении до делегирования в `connect`.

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

## См. также {#see-also}

- [Обзор модуля HTTP/3](/ru/docs/stdlib/net/http3/) — коды ошибок и конечный автомат соединения.
- [Кадры HTTP/3](/ru/docs/stdlib/net/http3/frames) — сетевое кодирование кадров и константы `SETTINGS`.
- [QPACK](/ru/docs/stdlib/net/http3/qpack) — как сжимаются заголовки запросов и ответов.
- [QUIC-клиент](/ru/docs/cookbook/quic-client) — нижележащий транспорт `QuicConnection`.
- [HTTP/3-сервер](/ru/docs/cookbook/h3-server) — серверная сторона.
