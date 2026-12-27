---
title: Server HTTP/3
description: Associa un endpoint UDP, componi router e middleware Weft, trasmetti risposte in streaming, gestisci il server push ed esporta metriche su HTTP/3.
locale: "it"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/it/docs/cookbook/h3-server"
---

# Server HTTP/3 {#http-3-server}

Verum espone i livelli server HTTP/3 a tre livelli di astrazione:

- **`core.net.h3.server.H3Server`** — listener diretto UDP + TLS 1.3 HTTP/3 che accetta una callback sincrona (`run`) oppure un `H3Handler` asincrono (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (e **`core.net.weft.http3.Http3WeftServer`**) — integra HTTP/3 con lo stack di `Router`, `Handler` e middleware `ServiceBuilder` di Weft.
- **`core.net.http3.server.Http3Server`** — API basata su handle di richiesta (`Http3RequestHandle`) per lo streaming incrementale di header, frame DATA e trailer su `QuicListener`.

Le costanti dei frame sul filo e gli identificatori `SETTINGS` risiedono in `core.net.h3.frame`, mentre `core.net.http3.error.Http3ErrorCode` è una riesportazione diretta di `core.net.h3.error.H3ErrorCode`.

## Avvio rapido {#quick-start}

Costruisci un hint `H3Priority` secondo la RFC 9218 e una `H3Response`,
serializza i suoi campi header ed esegui il round-trip con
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

## Scegliere un server HTTP/3 {#choosing-an-http3-server}

| API server | Modulo | Forma dell'handler | Middleware e routing | Controllo dello streaming | Ideale per |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | `fn(H3Request) -> H3Response` sincrono (`run`) oppure `Heap<dyn H3Handler>` asincrono (`run_with`) | Handler diretto (nessun router) | Buffer completi di richiesta/risposta | Endpoint HTTP/3 minimali UDP + TLS 1.3 e benchmark |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | `Router` + `Handler` asincroni di Weft | Layer `ServiceBuilder` completi (rate limit, timeout, tracing, metriche, SPIFFE) | Delegato tramite risposte Weft | Servizi di produzione che condividono router e middleware tra HTTP/1.1, HTTP/2 e HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` esplicito su `QuicListener` | Manuale | Header, chunk DATA e trailer incrementali | Upload/download in streaming, proxy e protocolli personalizzati a livello di frame |

## Associare un endpoint UDP {#bind-a-udp-endpoint}

Fornisci una catena di certificati DER a partire dalla foglia (`List<List<Byte>>`) e un `Heap<dyn CertSigner>` proprietario a `ServerOptions.from_cert`. I builder opzionali includono `.with_alpn(alpn)`, `.with_settings(settings)` e `.with_idle_timeout(duration)`. L'associazione (bind) apre il socket UDP; passare la porta `0` chiede al sistema operativo una porta effimera.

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

## Servire le richieste direttamente con `H3Server` {#serve-requests-directly-with-h3server}

Passa una callback sincrona `fn(H3Request) -> H3Response` a `server.run(...)` quando le richieste possono essere soddisfatte senza attendere I/O. Ogni risposta torna sul proprio stream di richiesta. `H3Response` fornisce `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` e `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Dopo l'associazione, chiama `server.run(echo).await?` sull'`H3Server` mutabile. Le richieste concorrenti vengono eseguite su stream bidirezionali indipendenti.

Per lavoro asincrono, implementa `H3Handler` e passa un `Heap<dyn H3Handler>` a `server.run_with(...)`. Il server condivide l'handler tra i task della nursery per singola richiesta e invia ciascuna `H3Response` restituita sullo stream di origine:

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

## Router e middleware con Weft {#router-and-middleware-with-weft}

`H3Server.run` attende una funzione sincrona `fn(H3Request) -> H3Response`, mentre il `Router` di Weft implementa il protocollo asincrono `Handler` (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Per servire un `Router` Weft e uno stack di middleware su HTTP/3, usa `WeftH3Config` e `WeftH3Server` da `core.net.weft.h3`.

Componi i middleware attorno a `Router` con `ServiceBuilder` e `Layer` (`core.net.weft.service`). La libreria standard fornisce layer di produzione tra cui:

- **Contropressione (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Concorrenza adattiva (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Timeout (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Osservabilità (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Sicurezza e gateway (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Resilienza del proxy (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Se possiedi già un `Certificate` e una `PrivateKey` analizzati (`core.security.x509.credential`) anziché un `CertSigner` personalizzato, puoi in modo equivalente associare `core.net.weft.http3.Http3WeftServer` con `WeftQuicConfig.server(cert, key)`. Se gestisci `H3Server.run_with` direttamente, `WeftH3RequestHandler.new(app, max_concurrent, token)` adatta qualsiasi `Handler` Weft a `H3Handler`.

## Risposte in streaming {#streaming-responses}

Un `H3Response` bufferizzato trasporta il proprio payload completo come `List<Byte>`. Per Server-Sent Events, download di grandi dimensioni o codificatori a chunk in cui l'intero corpo non viene materializzato in anticipo, Verum mette a disposizione due API di streaming complementari.

### `H3StreamWriter` e `H3StreamingResponse` con controllo di flusso {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implementa `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), avvolgi il writer in `H3StreamingResponse.ok(...)` o `H3StreamingResponse.status(code, ...)` e passalo a `core.net.weft.http3.emit_streaming_response` insieme a un `Http3RequestHandle`.

`H3DataSink` rispetta il credito di controllo del flusso dello stream ed espone `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` e `finish()`. Quando il peer invia `STOP_SENDING` o scatta il token di cancellazione, `write` / `write_text` restituisce `Result.Err(H3Error.StreamCancelled)`. Gli adattatori integrati `BytesWriter.new(bytes)` e `CallbackWriter` coprono rispettivamente i buffer one-shot e le callback in stile generatore.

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

### Frame incrementali diretti con `Http3Server` e `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Quando desideri il controllo diretto su header, chunk `DATA` e frame `HEADERS` finali (RFC 9114 §4.4), accetta le richieste da `core.net.http3.server.Http3Server` e scrivi su `Http3RequestHandle`:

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

Chiamare `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` interrompe entrambe le direzioni dello stream di richiesta con un codice d'errore RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

I budget di server push sono tracciati per connessione da `core.net.h3.push.PushEmitter`. L'emettitore applica la concessione cumulativa `MAX_PUSH_ID` del client, registra i frame `CANCEL_PUSH` del client e rispetta i limiti `GOAWAY` del client:

- `PushEmitter.new()` parte **senza concessione** (`limit_inclusive: Maybe.None`). Secondo la RFC 9114 §7.2.7, il push è disabilitato quando il client non ha inviato `MAX_PUSH_ID`; chiamare `reserve(...)` restituisce `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Ricevere `MAX_PUSH_ID = 0` dal client **consente l'ID push `0`** (il limite è inclusivo). Chiama `emitter.grant(limit)` ogni volta che arriva un frame `MAX_PUSH_ID` sullo stream di controllo.
- Codifica gli header della richiesta promessa con `core.net.h3.qpack.encode_field_section`, poi chiama `emitter.reserve(encoded_headers)` per allocare il successivo `push_id` e costruire `H3Frame.PushPromiseFrame` (`reservation.id()` e `reservation.into_frame()`).
- Registra le cancellazioni del client con `emitter.mark_cancelled(push_id)` (interrogabile tramite `emitter.is_cancelled(push_id)`) e i confini `GOAWAY` del client con `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Byte sul filo per il frame PUSH_PROMISE sullo stream di richiesta originario.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Prefisso del tipo di stream (0x01 + varint push_id) per lo stream push unidirezionale.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Controlla `!emitter.is_cancelled(push_id)` prima di trasmettere il corpo della risposta push sullo stream push unidirezionale, e trasmetti i frame `PUSH_PROMISE` sullo stream di richiesta originario prima dei frame `DATA` di risposta che fanno riferimento alla risorsa inviata in push.

## Arrestare il listener {#stop-the-listener}

- **`H3Server` diretto**: un task può detenere la proprietà del server e attendere `run` o `run_with`. Annullare la nursery che lo racchiude elimina il task e il relativo listener, rilasciando la porta UDP per un altro bind. Un `H3Server` di proprietà inattivo può essere chiuso esplicitamente con `server.close().await`.
- **`WeftH3Server`**: chiama `server.shutdown()` (oppure annulla il token restituito da `server.shutdown_token()`). Le richieste successive ricevono HTTP `503 Service Unavailable`, mentre `serve()` attende fino a 30 secondi lo svuotamento delle richieste già ammesse.

## Osservabilità {#observability}

Le metriche a livello HTTP e di trasporto QUIC vengono esportate separatamente:

- **Contatori delle richieste HTTP e istogrammi di latenza** provengono da `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — avvolgi il tuo `Router` con `MetricsLayer` e servi `registry.render_prometheus()` da una rotta `/metrics`.
- **Contatori e gauge del trasporto QUIC** risiedono in `core.net.quic.stats.{EndpointStats, QuicStats}` e vengono resi nel formato testuale Prometheus tramite `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Vedi anche {#see-also}

- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — framing sul filo e costanti `SETTINGS`.
- [Server push](/it/docs/stdlib/net/http3/server-push) — ciclo di vita di `push_id` e regole RFC 9114.
- [Client HTTP/3](/it/docs/cookbook/h3-client) — invio di richieste HTTP/3 su QUIC.
- [Server QUIC](/it/docs/cookbook/quic-server) — il livello di trasporto sottostante.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — router, handler e stack di middleware.
