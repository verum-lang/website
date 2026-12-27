---
title: HTTP/3-сервер
description: "Привязка UDP-конечной точки, композиция маршрутизаторов и промежуточного ПО Weft, потоковая передача ответов, управление server push и экспорт метрик по HTTP/3."
locale: "ru"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/ru/docs/cookbook/h3-server"
---

# HTTP/3-сервер {#http-3-server}

Verum предоставляет серверные слои HTTP/3 на трёх уровнях абстракции:

- **`core.net.h3.server.H3Server`** — прямой слушатель HTTP/3 поверх UDP + TLS 1.3, принимающий синхронный колбэк (`run`) или асинхронный `H3Handler` (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (и **`core.net.weft.http3.Http3WeftServer`**) — интегрирует HTTP/3 со стеком `Router`, `Handler` и промежуточным ПО `ServiceBuilder` из Weft.
- **`core.net.http3.server.Http3Server`** — API дескриптора запроса (`Http3RequestHandle`) для инкрементальной потоковой передачи заголовков, фреймов `DATA` и трейлеров поверх `QuicListener`.

Константы сетевых фреймов и идентификаторы `SETTINGS` находятся в `core.net.h3.frame`, а `core.net.http3.error.Http3ErrorCode` является прямым реэкспортом `core.net.h3.error.H3ErrorCode`.

## Быстрый старт {#quick-start}

Создайте подсказку приоритета RFC 9218 `H3Priority` и ответ `H3Response`,
сериализуйте его поля заголовков и проверьте обратный цикл разбора через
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

## Выбор HTTP/3-сервера {#choosing-an-http3-server}

| API сервера | Модуль | Форма обработчика | Маршрутизация и middleware | Управление потоковой передачей | Подходит лучше всего для |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Синхронный `fn(H3Request) -> H3Response` (`run`) или асинхронный `Heap<dyn H3Handler>` (`run_with`) | Прямой обработчик (без маршрутизатора) | Полные буферы запроса/ответа | Минималистичных конечных точек HTTP/3 поверх UDP + TLS 1.3 и бенчмарков |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Асинхронный `Router` + `Handler` из Weft | Полный стек слоёв `ServiceBuilder` (ограничение частоты, таймаут, трассировка, метрики, SPIFFE) | Делегируется через ответы Weft | Продакшен-сервисов с общими маршрутизаторами и middleware для HTTP/1.1, HTTP/2 и HTTP/3 |
| `Http3Server` | `core.net.http3.server` | Явный `Http3RequestHandle` поверх `QuicListener` | Ручное | Инкрементальные заголовки, фрагменты `DATA` и трейлеры | Потоковых загрузок/выгрузок, прокси и собственных протоколов на уровне фреймов |

## Привязка UDP-конечной точки {#bind-a-udp-endpoint}

Передайте цепочку DER-сертификатов, начиная с конечного сертификата (`List<List<Byte>>`), и владеющий объект `Heap<dyn CertSigner>` в `ServerOptions.from_cert`. Необязательные методы построителя включают `.with_alpn(alpn)`, `.with_settings(settings)` и `.with_idle_timeout(duration)`. Привязка открывает UDP-сокет; передача порта `0` запрашивает у операционной системы эфемерный порт.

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

## Прямая обработка запросов через `H3Server` {#serve-requests-directly-with-h3server}

Передавайте синхронный колбэк `fn(H3Request) -> H3Response` в `server.run(...)`, когда на запросы можно ответить без ожидания ввода-вывода. Каждый ответ возвращается в поток своего запроса. `H3Response` предоставляет `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` и `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

После привязки вызовите `server.run(echo).await?` на изменяемом `H3Server`. Конкурентные запросы выполняются на независимых двунаправленных потоках.

Для асинхронной работы реализуйте `H3Handler` и передайте упакованный `Heap<dyn H3Handler>` в `server.run_with(...)`. Сервер разделяет обработчик между задачами `nursery` для каждого запроса и отправляет каждый возвращённый `H3Response` в исходный поток:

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

## Маршрутизатор и промежуточное ПО в Weft {#router-and-middleware-with-weft}

`H3Server.run` ожидает синхронный `fn(H3Request) -> H3Response`, тогда как `Router` в Weft реализует асинхронный протокол `Handler` (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Чтобы обслуживать `Router` и стек промежуточного ПО Weft по HTTP/3, используйте `WeftH3Config` и `WeftH3Server` из `core.net.weft.h3`.

Компонуйте промежуточное ПО вокруг `Router` с помощью `ServiceBuilder` и `Layer` (`core.net.weft.service`). Стандартная библиотека поставляет готовые слои для продакшена, включая:

- **Обратное давление (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Адаптивная конкурентность (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Таймауты (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Наблюдаемость (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Безопасность и шлюзы (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Отказоустойчивость прокси (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Если у вас уже есть разобранные `Certificate` и `PrivateKey` (`core.security.x509.credential`) вместо собственного `CertSigner`, вы можете аналогично привязать `core.net.weft.http3.Http3WeftServer` с `WeftQuicConfig.server(cert, key)`. Если вы управляете `H3Server.run_with` напрямую, `WeftH3RequestHandler.new(app, max_concurrent, token)` адаптирует любой `Handler` Weft к `H3Handler`.

## Потоковая передача ответов {#streaming-responses}

Буферизованный `H3Response` переносит всю полезную нагрузку в виде `List<Byte>`. Для Server-Sent Events, крупных загрузок или чанкового кодирования, где полное тело не материализуется заранее, Verum предоставляет два взаимодополняющих потоковых API.

### Управляемые потоком `H3StreamWriter` и `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Реализуйте `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), оберните писатель в `H3StreamingResponse.ok(...)` или `H3StreamingResponse.status(code, ...)` и передайте его в `core.net.weft.http3.emit_streaming_response` вместе с `Http3RequestHandle`.

`H3DataSink` учитывает квоту управления потоком (flow-control credit) и предоставляет `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` и `finish()`. Когда пир отправляет `STOP_SENDING` или срабатывает токен отмены, `write` / `write_text` возвращает `Result.Err(H3Error.StreamCancelled)`. Встроенные адаптеры `BytesWriter.new(bytes)` и `CallbackWriter` покрывают одноразовые буферы и колбэки-генераторы.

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

### Прямые инкрементальные фреймы через `Http3Server` и `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Когда требуется прямой контроль над заголовками, чанками `DATA` и завершающими фреймами `HEADERS` (RFC 9114 §4.4), принимайте запросы от `core.net.http3.server.Http3Server` и записывайте их в `Http3RequestHandle`:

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

Вызов `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` прерывает оба направления потока запроса с кодом ошибки RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Бюджеты server push отслеживаются для каждого соединения через `core.net.h3.push.PushEmitter`. Эмиттер контролирует кумулятивный лимит `MAX_PUSH_ID`, выданный клиентом, регистрирует клиентские фреймы `CANCEL_PUSH` и соблюдает ограничения клиентского `GOAWAY`:

- `PushEmitter.new()` запускается **без разрешения** (`limit_inclusive: Maybe.None`). Согласно RFC 9114 §7.2.7, push отключён, если клиент не отправил `MAX_PUSH_ID`; вызов `reserve(...)` возвращает `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Получение `MAX_PUSH_ID = 0` от клиента **разрешает push ID `0`** (лимит является включительным). Вызывайте `emitter.grant(limit)` всякий раз, когда на управляющем потоке приходит фрейм `MAX_PUSH_ID`.
- Закодируйте обещанные заголовки запроса через `core.net.h3.qpack.encode_field_section`, затем вызовите `emitter.reserve(encoded_headers)` для выделения следующего `push_id` и построения `H3Frame.PushPromiseFrame` (`reservation.id()` и `reservation.into_frame()`).
- Регистрируйте отмены клиента через `emitter.mark_cancelled(push_id)` (проверяется через `emitter.is_cancelled(push_id)`) и границы `GOAWAY` клиента через `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Сетевые байты для фрейма PUSH_PROMISE в исходном потоке запроса.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Префикс типа потока (0x01 + varint push_id) для однонаправленного push-потока.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Проверяйте `!emitter.is_cancelled(push_id)` перед передачей тела ответа push на однонаправленном push-потоке и отправляйте фреймы `PUSH_PROMISE` в исходном потоке запроса до фреймов ответа `DATA`, которые ссылаются на отправляемый по push ресурс.

## Остановка слушателя {#stop-the-listener}

- **Прямой `H3Server`**: Задача может владеть сервером и ожидать `run` или `run_with`. Отмена охватывающего `nursery` завершает задачу и её слушатель, освобождая UDP-порт для другой привязки. Простаивающий владеемый `H3Server` можно закрыть явно через `server.close().await`.
- **`WeftH3Server`**: Вызовите `server.shutdown()` (или отмените токен, возвращённый `server.shutdown_token()`). Последующие запросы получают HTTP `503 Service Unavailable`, а `serve()` ожидает до 30 секунд завершения уже принятых запросов.

## Наблюдаемость {#observability}

Метрики HTTP-слоя и QUIC-транспорта экспортируются раздельно:

- **Счётчики HTTP-запросов и гистограммы задержек** поступают из `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — оберните свой `Router` в `MetricsLayer` и отдавайте `registry.render_prometheus()` на маршруте `/metrics`.
- **Счётчики и датчики QUIC-транспорта** находятся в `core.net.quic.stats.{EndpointStats, QuicStats}` и преобразуются в текстовый формат экспозиции Prometheus через `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Смотрите также {#see-also}

- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — сетевое фреймирование и константы `SETTINGS`.
- [Server push](/ru/docs/stdlib/net/http3/server-push) — жизненный цикл `push_id` и правила RFC 9114.
- [HTTP/3-клиент](/ru/docs/cookbook/h3-client) — отправка запросов HTTP/3 поверх QUIC.
- [QUIC-сервер](/ru/docs/cookbook/quic-server) — нижележащий транспортный слой.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — маршрутизатор, обработчики и стек промежуточного ПО.
