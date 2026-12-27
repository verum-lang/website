---
title: "Servidor HTTP/3"
description: "Vincula un punto final UDP, compón enrutadores y middleware de Weft, transmite respuestas en flujo, gestiona server push y exporta métricas sobre HTTP/3."
locale: "es"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/es/docs/cookbook/h3-server"
---

# Servidor HTTP/3 {#http-3-server}

Verum expone capas de servidor HTTP/3 en tres niveles de abstracción:

- **`core.net.h3.server.H3Server`** — oyente directo UDP + TLS 1.3 HTTP/3 que acepta una función de retorno síncrona (`run`) o un `H3Handler` asíncrono (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (y **`core.net.weft.http3.Http3WeftServer`**) — integra HTTP/3 con `Router`, `Handler` y la pila de middleware `ServiceBuilder` de Weft.
- **`core.net.http3.server.Http3Server`** — API basada en manejadores de petición (`Http3RequestHandle`) para el envío incremental en flujo de cabeceras, tramas `DATA` y tráileres sobre `QuicListener`.

Las constantes de tramas de cable y los identificadores `SETTINGS` residen en `core.net.h3.frame`, y `core.net.http3.error.Http3ErrorCode` es una reexportación directa de `core.net.h3.error.H3ErrorCode`.

## Inicio rápido {#quick-start}

Construye una sugerencia `H3Priority` según RFC 9218 y un `H3Response`, serializa
sus campos de cabecera y haz un viaje de ida y vuelta con `parse_response_from_fields`:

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

## Elegir un servidor HTTP/3 {#choosing-an-http3-server}

| API de servidor | Módulo | Forma del manejador | Middleware y enrutamiento | Control de flujo continuo (*streaming*) | Ideal para |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Síncrono `fn(H3Request) -> H3Response` (`run`) o asíncrono `Heap<dyn H3Handler>` (`run_with`) | Manejador directo (sin enrutador) | Búferes completos de petición/respuesta | Puntos finales mínimos UDP + TLS 1.3 HTTP/3 y pruebas de rendimiento |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | `Router` + `Handler` asíncronos de Weft | Capas completas de `ServiceBuilder` (límite de tasa, plazos límite, trazado, métricas, SPIFFE) | Delegado mediante respuestas de Weft | Servicios en producción que comparten enrutadores y middleware entre HTTP/1.1, HTTP/2 y HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` explícito sobre `QuicListener` | Manual | Cabeceras, fragmentos `DATA` y tráileres incrementales | Cargas/descargas en flujo, proxies y protocolos personalizados a nivel de tramas |

## Vincular un punto final UDP {#bind-a-udp-endpoint}

Proporciona una cadena de certificados DER con la hoja primero (`List<List<Byte>>`) y un `Heap<dyn CertSigner>` propietario a `ServerOptions.from_cert`. Los constructores opcionales incluyen `.with_alpn(alpn)`, `.with_settings(settings)` y `.with_idle_timeout(duration)`. La vinculación abre el socket UDP; pasar el puerto `0` solicita al sistema operativo un puerto efímero.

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

## Atender peticiones directamente con `H3Server` {#serve-requests-directly-with-h3server}

Pasa una función de retorno síncrona `fn(H3Request) -> H3Response` a `server.run(...)` cuando las peticiones puedan responderse sin esperar E/S. Cada respuesta retorna por su flujo de petición. `H3Response` ofrece `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` y `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Tras vincular, llama a `server.run(echo).await?` sobre el `H3Server` mutable. Las peticiones concurrentes se ejecutan en flujos bidireccionales independientes.

Para trabajo asíncrono, implementa `H3Handler` y pasa un `Heap<dyn H3Handler>` encapsulado a `server.run_with(...)`. El servidor comparte el manejador entre tareas de vivero (*nursery*) por petición y envía cada `H3Response` devuelta por su flujo de origen:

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

## Enrutador y middleware con Weft {#router-and-middleware-with-weft}

`H3Server.run` espera una función síncrona `fn(H3Request) -> H3Response`, mientras que el `Router` de Weft implementa el protocolo asíncrono `Handler` (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Para servir un `Router` y una pila de middleware de Weft sobre HTTP/3, usa `WeftH3Config` y `WeftH3Server` de `core.net.weft.h3`.

Compón middleware alrededor de `Router` con `ServiceBuilder` y `Layer` (`core.net.weft.service`). La biblioteca estándar incluye capas de producción como:

- **Contrapresión (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Concurrencia adaptativa (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Plazos límite (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Observabilidad (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Seguridad y pasarelas (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Resiliencia de proxy (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Si ya dispones de un `Certificate` y una `PrivateKey` analizados (`core.security.x509.credential`) en lugar de un `CertSigner` personalizado, puedes vincular de forma equivalente `core.net.weft.http3.Http3WeftServer` con `WeftQuicConfig.server(cert, key)`. Si manejas `H3Server.run_with` directamente, `WeftH3RequestHandler.new(app, max_concurrent, token)` adapta cualquier `Handler` de Weft a `H3Handler`.

## Respuestas en flujo continuo {#streaming-responses}

La `H3Response` con búfer transporta su carga útil completa como `List<Byte>`. Para Server-Sent Events, descargas grandes o codificadores por fragmentos donde el cuerpo completo no se materializa por adelantado, Verum proporciona dos API de flujo complementarias.

### `H3StreamWriter` y `H3StreamingResponse` con control de flujo {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implementa `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), envuelve el escritor en `H3StreamingResponse.ok(...)` o `H3StreamingResponse.status(code, ...)` y entrégalo a `core.net.weft.http3.emit_streaming_response` junto con un `Http3RequestHandle`.

`H3DataSink` respeta el crédito de control de flujo del flujo y expone `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` y `finish()`. Cuando el par envía `STOP_SENDING` o se dispara el token de cancelación, `write` / `write_text` devuelve `Result.Err(H3Error.StreamCancelled)`. Los adaptadores integrados `BytesWriter.new(bytes)` y `CallbackWriter` cubren búferes de un solo disparo y funciones de retorno generadoras.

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

### Tramas incrementales directas con `Http3Server` y `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Cuando quieras control directo sobre las cabeceras, los fragmentos `DATA` y las tramas finales `HEADERS` (RFC 9114 §4.4), acepta peticiones desde `core.net.http3.server.Http3Server` y escribe en `Http3RequestHandle`:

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

Llamar a `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` aborta ambas direcciones del flujo de petición con un código de error RFC 9114.

## Envío del servidor / Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Los presupuestos de *server push* se rastrean por conexión mediante `core.net.h3.push.PushEmitter`. El emisor aplica la concesión acumulativa `MAX_PUSH_ID` del cliente, registra las tramas `CANCEL_PUSH` del cliente y respeta los límites `GOAWAY` del cliente:

- `PushEmitter.new()` comienza **sin concesión** (`limit_inclusive: Maybe.None`). Según RFC 9114 §7.2.7, el *push* está deshabilitado cuando el cliente no ha enviado `MAX_PUSH_ID`; llamar a `reserve(...)` devuelve `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Recibir `MAX_PUSH_ID = 0` del cliente **permite el ID de push `0`** (el límite es inclusivo). Llama a `emitter.grant(limit)` cada vez que llegue una trama `MAX_PUSH_ID` en el flujo de control.
- Codifica las cabeceras de la petición prometida con `core.net.h3.qpack.encode_field_section`, luego llama a `emitter.reserve(encoded_headers)` para asignar el siguiente `push_id` y construir `H3Frame.PushPromiseFrame` (`reservation.id()` y `reservation.into_frame()`).
- Registra las cancelaciones del cliente con `emitter.mark_cancelled(push_id)` (consultable mediante `emitter.is_cancelled(push_id)`) y los límites `GOAWAY` del cliente con `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Bytes en el cable para la trama PUSH_PROMISE en el flujo de petición origen.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Prefijo de tipo de flujo (0x01 + varint push_id) para el flujo unidireccional de push.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Comprueba `!emitter.is_cancelled(push_id)` antes de transmitir el cuerpo de respuesta enviado por *push* en el flujo unidireccional de *push*, y transmite las tramas `PUSH_PROMISE` en el flujo de petición origen antes de las tramas `DATA` de respuesta que referencian el recurso enviado.

## Detener el oyente {#stop-the-listener}

- **`H3Server` directo**: Una tarea puede poseer el servidor y esperar `run` o `run_with`. Cancelar el vivero (*nursery*) que la envuelve descarta la tarea y su oyente, liberando el puerto UDP para otra vinculación. Un `H3Server` propio inactivo puede cerrarse explícitamente con `server.close().await`.
- **`WeftH3Server`**: Llama a `server.shutdown()` (o cancela el token devuelto por `server.shutdown_token()`). Las peticiones posteriores reciben HTTP `503 Service Unavailable`, mientras `serve()` espera hasta 30 segundos para drenar las peticiones ya admitidas.

## Observabilidad {#observability}

Las métricas de la capa HTTP y del transporte QUIC se exportan por separado:

- **Los contadores de peticiones HTTP y los histogramas de latencia** provienen de `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — envuelve tu `Router` con `MetricsLayer` y sirve `registry.render_prometheus()` desde una ruta `/metrics`.
- **Los contadores e indicadores del transporte QUIC** residen en `core.net.quic.stats.{EndpointStats, QuicStats}` y se renderizan en formato de texto Prometheus mediante `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Véase también {#see-also}

- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — entramado en el cable y constantes `SETTINGS`.
- [Server push](/es/docs/stdlib/net/http3/server-push) — ciclo de vida de `push_id` y reglas RFC 9114.
- [Cliente HTTP/3](/es/docs/cookbook/h3-client) — envío de peticiones HTTP/3 sobre QUIC.
- [Servidor QUIC](/es/docs/cookbook/quic-server) — la capa de transporte subyacente.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — enrutador, manejadores y pila de middleware.
