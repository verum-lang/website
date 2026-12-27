---
title: Сервер HTTP/3
description: Прив'язка UDP-кінцевої точки, компонування маршрутизаторів і проміжного ПЗ Weft, потокове передавання відповідей, керування server push та експорт метрик через HTTP/3.
locale: "uk"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/uk/docs/cookbook/h3-server"
---

# Сервер HTTP/3 {#http-3-server}

Verum надає серверні шари HTTP/3 на трьох рівнях абстракції:

- **`core.net.h3.server.H3Server`** — прямий слухач UDP + TLS 1.3 HTTP/3, що приймає синхронний зворотний виклик (`run`) або асинхронний `H3Handler` (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (і **`core.net.weft.http3.Http3WeftServer`**) — інтегрує HTTP/3 із `Router`, `Handler` та стеком проміжного ПЗ `ServiceBuilder` фреймворку Weft.
- **`core.net.http3.server.Http3Server`** — API на базі дескриптора запиту (`Http3RequestHandle`) для інкрементального потокового передавання заголовків, кадрів DATA та трейлерів поверх `QuicListener`.

Константи мережевих кадрів та ідентифікатори `SETTINGS` містяться в `core.net.h3.frame`, а `core.net.http3.error.Http3ErrorCode` є прямим реекспортом `core.net.h3.error.H3ErrorCode`.

## Швидкий старт {#quick-start}

Створіть підказку пріоритету `H3Priority` за RFC 9218 та відповідь `H3Response`,
серіалізуйте її поля заголовків і виконайте зворотне перетворення за допомогою
`parse_response_from_fields`:

```verum
mount core.net.h3.priority.{H3Priority};
mount core.net.h3.request.{H3Response, parse_response_from_fields};

fn main() {
    let prio = H3Priority.new(3_u8, true);
    assert_eq(prio.urgency(), 3_u8);
    assert(prio.is_incremental());

    let resp = H3Response.status(200_u16)
        .with_header("content-type", "application/json");
    let fields = resp.to_field_list();
    let parsed = parse_response_from_fields(&fields, List.new()).unwrap();
    assert_eq(parsed.status, 200_u16);
    print(f"h3-server ok: status={parsed.status}, urgency={prio.urgency()}");
}
```

## Вибір HTTP/3-сервера {#choosing-an-http3-server}

| Серверний API | Модуль | Форма обробника | Проміжне ПЗ і маршрутизація | Керування потоковим передаванням | Найкраще підходить для |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Синхронна `fn(H3Request) -> H3Response` (`run`) або асинхронна `Heap<dyn H3Handler>` (`run_with`) | Прямий обробник (без маршрутизатора) | Повні буфери запиту/відповіді | Мінімальних UDP + TLS 1.3 кінцевих точок HTTP/3 і бенчмарків |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Асинхронний `Router` + `Handler` Weft | Повні шари `ServiceBuilder` (обмеження частоти, таймаути, трасування, метрики, SPIFFE) | Делегується через відповіді Weft | Продакшн-сервісів зі спільними маршрутизаторами й проміжним ПЗ для HTTP/1.1, HTTP/2 і HTTP/3 |
| `Http3Server` | `core.net.http3.server` | Явний `Http3RequestHandle` поверх `QuicListener` | Ручне | Інкрементальні заголовки, фрагменти DATA і трейлери | Потокових завантажень/вивантажень, проксі та власних протоколів на рівні кадрів |

## Прив'язка UDP-кінцевої точки {#bind-a-udp-endpoint}

Передайте ланцюжок DER-сертифікатів, починаючи з кінцевого сертифіката (`List<List<Byte>>`), і власний `Heap<dyn CertSigner>` до `ServerOptions.from_cert`. Опціональні методи будівника включають `.with_alpn(alpn)`, `.with_settings(settings)` та `.with_idle_timeout(duration)`. Прив'язка відкриває UDP-сокет; передавання порту `0` запитує в операційної системи ефемерний порт.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## Обслуговування запитів безпосередньо через `H3Server` {#serve-requests-directly-with-h3server}

Передавайте синхронний зворотний виклик `fn(H3Request) -> H3Response` у `server.run(...)`, коли на запити можна відповісти без очікування вводу-виводу. Кожна відповідь повертається у своєму потоці запиту. `H3Response` надає `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` і `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Після прив'язки викличте `server.run(echo).await?` на змінюваному `H3Server`. Конкурентні запити виконуються на незалежних двонаправлених потоках.

Для асинхронної роботи реалізуйте `H3Handler` і передайте упакований `Heap<dyn H3Handler>` до `server.run_with(...)`. Сервер поділяє обробник між поодинокими задачами запитів у яслах (nursery) та надсилає кожну повернену `H3Response` у її початковому потоці:

```verum
mount core.net.h3.{H3Request, H3Response};
mount core.net.h3.server.{H3Handler, H3Server, H3ServerError, ServerOptions};

type HealthHandler is {};

implement H3Handler for HealthHandler {
    async fn serve(&self, request: H3Request) -> H3Response {
        let (_, _, _, path, _, _) = request.into_parts();
        if path == "/health" {
            H3Response.ok("ok\n".into_bytes())
                .with_header("content-type", "text/plain; charset=utf-8")
        } else {
            H3Response.status(404_u16)
        }
    }
}

async fn run_async_h3(options: ServerOptions) -> Result<(), H3ServerError> {
    let addr: Text = "0.0.0.0:4433";
    let mut server = H3Server.bind(&addr, options).await?;
    let handler: Heap<dyn H3Handler> = Heap.new(HealthHandler {}) as Heap<dyn H3Handler>;
    server.run_with(handler).await
}
```

## Маршрутизатор і проміжне ПЗ з Weft {#router-and-middleware-with-weft}

`H3Server.run` очікує синхронний `fn(H3Request) -> H3Response`, тоді як `Router` у Weft реалізує асинхронний протокол `Handler` (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Щоб обслуговувати `Router` та стек проміжного ПЗ Weft поверх HTTP/3, використовуйте `WeftH3Config` і `WeftH3Server` із `core.net.weft.h3`.

Компонуйте проміжне ПЗ навколо `Router` за допомогою `ServiceBuilder` і `Layer` (`core.net.weft.service`). Стандартна бібліотека постачає продакшн-шари, зокрема:

- **Зворотний тиск (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Адаптивна конкурентність (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Тайм-аути (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Спостережуваність (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Безпека та шлюзи (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Стійкість проксі (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

```verum
mount core.collections.list.{List};
mount core.time.duration.{Duration};
mount core.net.http.{Response};
mount core.net.tls13.handshake.server_sm.{CertSigner};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.router.{Router};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};

type UserGetHandler is {};

implement Handler for UserGetHandler {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let id = req.path_param(&"id")
            .ok_or(WeftError.BadRequest("missing id"))?;
        Result.Ok(resp_text(f"user {id}\n"))
    }
}

async fn serve_weft_h3(
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("ok\n"))))
        .get("/users/:id", UserGetHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let app = ServiceBuilder.new(router)
        .layer(&TimeoutLayer.secs(10))
        .layer(&ConcurrencyLimitLayer.new(512))
        .layer(&RateLimitLayer.new(2_000, 200))
        .layer(&TracingLayer.named("orders-h3"))
        .layer(&metrics_layer)
        .build();

    let config = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(4_096)
        .with_idle_timeout(Duration.from_secs(30));

    let addr: Text = "0.0.0.0:4433";
    let server = WeftH3Server.bind(&addr, app, config).await?;
    server.serve().await
}
```

Якщо ви вже маєте розібрані `Certificate` і `PrivateKey` (`core.security.x509.credential`), а не власний `CertSigner`, ви можете аналогічно прив'язати `core.net.weft.http3.Http3WeftServer` із `WeftQuicConfig.server(cert, key)`. Якщо ви керуєте `H3Server.run_with` безпосередньо, `WeftH3RequestHandler.new(app, max_concurrent, token)` адаптує будь-який `Handler` Weft до `H3Handler`.

## Потокові відповіді {#streaming-responses}

Буферизована `H3Response` несе повне корисне навантаження як `List<Byte>`. Для Server-Sent Events, великих завантажень або порційних кодувальників, де повне тіло не матеріалізується заздалегідь, Verum надає два взаємодоповнювальні потокові API.

### `H3StreamWriter` із керуванням потоком та `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Реалізуйте `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), загорніть записувач у `H3StreamingResponse.ok(...)` або `H3StreamingResponse.status(code, ...)` і передайте його в `core.net.weft.http3.emit_streaming_response` разом із `Http3RequestHandle`.

`H3DataSink` дотримується кредиту керування потоком (flow-control credit) потоку та надає `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` і `finish()`. Коли співрозмовник надсилає `STOP_SENDING` або спрацьовує токен скасування, `write` / `write_text` повертає `Result.Err(H3Error.StreamCancelled)`. Вбудовані адаптери `BytesWriter.new(bytes)` і `CallbackWriter` покривають одноразові буфери та зворотні виклики у стилі генератора.

```verum
mount core.async.cancellation.{CancellationToken};
mount core.async.timer.{sleep_ms};
mount core.net.h3.error.{H3Error};
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount core.net.http3.error.{Http3Error};
mount core.net.http3.server.{Http3RequestHandle};
mount core.net.weft.http3.{emit_streaming_response};

type SseTickWriter is {
    ticks: Int,
};

implement H3StreamWriter for SseTickWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        let mut i: Int = 0;
        while i < self.ticks {
            let event = f"data: tick {i}\n\n";
            sink.write_text(&event).await?;
            sleep_ms(1_000).await;
            i = i + 1;
        }
        Result.Ok(())
    }
}

async fn stream_sse(
    handle: Http3RequestHandle,
    cancel: CancellationToken,
) -> Result<(), Http3Error> {
    let writer: Heap<dyn H3StreamWriter> =
        Heap.new(SseTickWriter { ticks: 100 }) as Heap<dyn H3StreamWriter>;
    let response = H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache");
    emit_streaming_response(handle, response, cancel).await
}
```

### Прямі інкрементальні кадри з `Http3Server` і `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Коли потрібен прямий контроль над заголовками, порціями `DATA` і кінцевими кадрами `HEADERS` (RFC 9114 §4.4), приймайте запити з `core.net.http3.server.Http3Server` і записуйте до `Http3RequestHandle`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.http.{StatusCode};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.error.{Http3Error, Http3ErrorCode};
mount core.net.http3.server.{Http3Request, Http3RequestHandle, Http3Server};
mount core.net.quic.{QuicConfig};

async fn serve_streaming_chunks(local: &SocketAddr, config: QuicConfig) -> Result<(), Http3Error> {
    let server = Http3Server.bind(local, config).await?;
    loop {
        let (req, handle) = server.accept().await?;
        if req.path == "/stream" {
            let headers: List<HeaderField> = [
                HeaderField.new("content-type", "text/plain; charset=utf-8"),
            ];
            handle.send_response_headers(StatusCode.ok(), &headers).await?;
            handle.write_body("chunk 1\n".as_bytes()).await?;
            handle.write_body("chunk 2\n".as_bytes()).await?;
            let trailers: List<HeaderField> = [
                HeaderField.new("x-checksum", "ok"),
            ];
            handle.write_trailers(&trailers).await?;
            handle.finish().await?;
        } else {
            let empty: List<HeaderField> = [];
            handle.send_response_headers(StatusCode.not_found(), &empty).await?;
            handle.finish().await?;
        }
    }
}
```

Виклик `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` перериває обидва напрямки потоку запиту з кодом помилки RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Бюджети server push відстежуються на рівні з'єднання через `core.net.h3.push.PushEmitter`. Емітер контролює кумулятивний дозвіл клієнта `MAX_PUSH_ID`, фіксує кадри `CANCEL_PUSH` клієнта та дотримується обмежень клієнтського `GOAWAY`:

- `PushEmitter.new()` починає **без дозволу** (`limit_inclusive: Maybe.None`). Згідно з RFC 9114 §7.2.7, push вимкнено, якщо клієнт не надіслав `MAX_PUSH_ID`; виклик `reserve(...)` повертає `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Отримання `MAX_PUSH_ID = 0` від клієнта **дозволяє ідентифікатор push `0`** (межа є включною). Викликайте `emitter.grant(limit)` щоразу, коли кадр `MAX_PUSH_ID` надходить у керувальний потік.
- Закодуйте обіцяні заголовки запиту за допомогою `core.net.h3.qpack.encode_field_section`, потім викличте `emitter.reserve(encoded_headers)`, щоб виділити наступний `push_id` і сконструювати `H3Frame.PushPromiseFrame` (`reservation.id()` і `reservation.into_frame()`).
- Фіксуйте скасування клієнта через `emitter.mark_cancelled(push_id)` (перевіряється через `emitter.is_cancelled(push_id)`) і межі клієнтського `GOAWAY` через `emitter.mark_client_goneaway(max_push_id)`.

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{encode_frame, encode_stream_type, UniStreamType};
mount core.net.h3.push.{PushEmitter, PushError, PushReservation};
mount core.net.h3.qpack.{QpackHeaderField, encode_field_section};

fn reserve_stylesheet_push(
    emitter: &mut PushEmitter,
    authority: Text,
) -> Result<(UInt64, List<Byte>, List<Byte>), PushError> {
    let promised_fields: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method",    value: "GET" },
        QpackHeaderField { name: ":scheme",    value: "https" },
        QpackHeaderField { name: ":authority", value: authority },
        QpackHeaderField { name: ":path",      value: "/style.css" },
    ];
    let encoded_headers = encode_field_section(&promised_fields);
    let reservation: PushReservation = emitter.reserve(encoded_headers)?;
    let push_id = reservation.id();

    // 1. Мережеві байти для кадру PUSH_PROMISE у початковому потоці запиту.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Префікс типу потоку (0x01 + varint push_id) для односпрямованого push-потоку.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Перевіряйте `!emitter.is_cancelled(push_id)` перед передаванням тіла push-відповіді в односпрямованому push-потоці та надсилайте кадри `PUSH_PROMISE` у початковому потоці запиту перед кадрами `DATA` відповіді, що посилаються на надісланий ресурс.

## Зупинка слухача {#stop-the-listener}

- **Прямий `H3Server`**: Задача може володіти сервером і очікувати `run` або `run_with`. Скасування охоплювального блоку `nursery` знищує задачу та її слухач, звільняючи UDP-порт для іншої прив'язки. Неактивний сервер у володінні можна закрити явно за допомогою `server.close().await`.
- **`WeftH3Server`**: Викличте `server.shutdown()` (або скасуйте токен, повернутий через `server.shutdown_token()`). Подальші запити отримують HTTP `503 Service Unavailable`, тоді як `serve()` чекає до 30 секунд на завершення вже прийнятих запитів.

## Спостережуваність {#observability}

Метрики рівня HTTP і транспорту QUIC експортуються окремо:

- **Лічильники запитів HTTP і гістограми затримок** надходять із `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — обгорніть ваш `Router` шаром `MetricsLayer` і віддавайте `registry.render_prometheus()` з маршруту `/metrics`.
- **Лічильники та вимірники (gauges) транспорту QUIC** містяться в `core.net.quic.stats.{EndpointStats, QuicStats}` і рендеряться у текстовий формат Prometheus через `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};
mount core.net.weft.metrics.{WeftMetricsRegistry};

fn render_all_metrics(http_reg: &WeftMetricsRegistry, quic: &EndpointStats) -> Text {
    let http_prom = http_reg.render_prometheus();
    let quic_prom = render_endpoint(quic);
    f"{http_prom}\n{quic_prom}"
}
```

## Див. також {#see-also}

- [Кадри HTTP/3](/uk/docs/stdlib/net/http3/frames) — мережеве фреймування та константи `SETTINGS`.
- [Server push](/uk/docs/stdlib/net/http3/server-push) — життєвий цикл `push_id` і правила RFC 9114.
- [Клієнт HTTP/3](/uk/docs/cookbook/h3-client) — надсилання запитів HTTP/3 поверх QUIC.
- [Сервер QUIC](/uk/docs/cookbook/quic-server) — транспортний рівень нижче.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — маршрутизатор, обробники та стек проміжного ПЗ.
