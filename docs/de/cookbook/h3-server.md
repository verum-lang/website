---
title: HTTP/3-Server
description: Einen UDP-Endpunkt binden, Weft-Router und -Middleware komponieren, Antworten streamen, Server-Push verwalten und Metriken über HTTP/3 exportieren.
locale: "de"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/de/docs/cookbook/h3-server"
---

# HTTP/3-Server {#http-3-server}

Verum stellt HTTP/3-Server-Schichten auf drei Abstraktionsebenen bereit:

- **`core.net.h3.server.H3Server`** — direkter UDP- + TLS-1.3-HTTP/3-Listener, der einen synchronen Callback (`run`) oder einen asynchronen `H3Handler` (`run_with`) entgegennimmt.
- **`core.net.weft.h3.WeftH3Server`** (und **`core.net.weft.http3.Http3WeftServer`**) — integriert HTTP/3 mit Wefts `Router`, `Handler` und dem `ServiceBuilder`-Middleware-Stack.
- **`core.net.http3.server.Http3Server`** — Request-Handle-API (`Http3RequestHandle`) für das inkrementelle Streaming von Headern, DATA-Frames und Trailern über `QuicListener`.

Wire-Frame-Konstanten und `SETTINGS`-Bezeichner liegen in `core.net.h3.frame`,
und `core.net.http3.error.Http3ErrorCode` ist ein direkter Re-Export von
`core.net.h3.error.H3ErrorCode`.

## Schnellstart {#quick-start}

Erstellen Sie einen RFC-9218-`H3Priority`-Hinweis und eine `H3Response`,
serialisieren Sie deren Header-Felder und führen Sie ein Round-Trip-Parsing mit
`parse_response_from_fields` durch:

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

## Einen HTTP/3-Server wählen {#choosing-an-http3-server}

| Server-API | Modul | Handler-Form | Middleware & Routing | Streaming-Steuerung | Ideal für |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Synchrones `fn(H3Request) -> H3Response` (`run`) oder asynchrones `Heap<dyn H3Handler>` (`run_with`) | Direkter Handler (kein Router) | Vollständige Anfrage-/Antwortpuffer | Minimale UDP- + TLS-1.3-HTTP/3-Endpunkte und Benchmarks |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Asynchroner Weft-`Router` + `Handler` | Vollständige `ServiceBuilder`-Schichten (Rate-Limit, Timeout, Tracing, Metriken, SPIFFE) | Delegiert über Weft-Antworten | Produktionsdienste, die Router/Middleware über HTTP/1.1, HTTP/2 und HTTP/3 hinweg teilen |
| `Http3Server` | `core.net.http3.server` | Explizites `Http3RequestHandle` über `QuicListener` | Manuell | Inkrementelle Header, DATA-Chunks und Trailer | Streaming-Uploads/-Downloads, Proxys und benutzerdefinierte Frame-Protokolle |

## Einen UDP-Endpunkt binden {#bind-a-udp-endpoint}

Übergeben Sie eine DER-Zertifikatskette beginnend mit dem Blattzertifikat
(`List<List<Byte>>`) sowie einen besitzenden `Heap<dyn CertSigner>` an
`ServerOptions.from_cert`. Optionale Builder umfassen `.with_alpn(alpn)`,
`.with_settings(settings)` und `.with_idle_timeout(duration)`. Das Binden
öffnet den UDP-Socket; die Angabe von Port `0` bittet das Betriebssystem um
einen ephemeren Port.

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

## Anfragen direkt mit `H3Server` bedienen {#serve-requests-directly-with-h3server}

Übergeben Sie einen synchronen Callback `fn(H3Request) -> H3Response` an
`server.run(...)`, wenn Anfragen ohne `await` auf E/A beantwortet werden können.
Jede Antwort kehrt auf ihrem jeweiligen Anfrage-Stream zurück. `H3Response`
stellt `H3Response.ok(body)`, `H3Response.status(code)`,
`.with_header(name, value)` und `.to_field_list()` bereit.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Rufen Sie nach dem Binden `server.run(echo).await?` auf dem veränderlichen
`H3Server` auf. Nebenläufige Anfragen laufen auf unabhängigen bidirektionalen
Streams.

Für asynchrone Arbeit implementieren Sie `H3Handler` und übergeben ein
geboxtes `Heap<dyn H3Handler>` an `server.run_with(...)`. Der Server teilt den
Handler über anfragebezogene Nursery-Tasks hinweg und sendet jede
zurückgegebene `H3Response` auf ihrem Ursprungs-Stream:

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

## Router und Middleware mit Weft {#router-and-middleware-with-weft}

`H3Server.run` erwartet eine synchrone `fn(H3Request) -> H3Response`, während
Wefts `Router` das asynchrone `Handler`-Protokoll implementiert
(`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`).
Um einen Weft-`Router` samt Middleware-Stack über HTTP/3 bereitzustellen,
verwenden Sie `WeftH3Config` und `WeftH3Server` aus `core.net.weft.h3`.

Komponieren Sie Middleware um den `Router` herum mit `ServiceBuilder` und
`Layer` (`core.net.weft.service`). Die Standardbibliothek liefert produktive
Layer, darunter:

- **Backpressure (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Adaptive Nebenläufigkeit (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Timeouts (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Observability (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Sicherheit & Gateways (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Proxy-Resilienz (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Wenn Sie anstelle eines benutzerdefinierten `CertSigner` bereits ein
geparstes `Certificate` und einen `PrivateKey`
(`core.security.x509.credential`) besitzen, können Sie gleichwertig
`core.net.weft.http3.Http3WeftServer` mit `WeftQuicConfig.server(cert, key)`
binden. Wenn Sie `H3Server.run_with` direkt treiben, adaptiert
`WeftH3RequestHandler.new(app, max_concurrent, token)` jeden Weft-`Handler` zu
einem `H3Handler`.

## Streaming-Antworten {#streaming-responses}

Eine gepufferte `H3Response` trägt ihre vollständige Nutzlast als `List<Byte>`.
Für Server-Sent Events, große Downloads oder Chunked-Encoder, bei denen der
gesamte Body nicht vorab materialisiert wird, stellt Verum zwei komplementäre
Streaming-APIs bereit.

### Flussgesteuertes `H3StreamWriter` und `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implementieren Sie `core.net.h3.streaming.H3StreamWriter`
(`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`),
verpacken Sie den Writer in `H3StreamingResponse.ok(...)` oder
`H3StreamingResponse.status(code, ...)` und übergeben Sie ihn zusammen mit
einem `Http3RequestHandle` an `core.net.weft.http3.emit_streaming_response`.

`H3DataSink` beachtet Stream-Flusskontroll-Credits und bietet `write(&[Byte])`,
`write_chunk(List<Byte>)`, `write_text(&Text)` sowie `finish()`. Wenn die
Gegenseite `STOP_SENDING` sendet oder das Abbruch-Token auslöst, geben
`write` / `write_text` `Result.Err(H3Error.StreamCancelled)` zurück. Die
eingebauten Adapter `BytesWriter.new(bytes)` und `CallbackWriter` decken
einmalige Puffer bzw. generatorartige Callbacks ab.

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

### Direkte inkrementelle Frames mit `Http3Server` und `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Wenn Sie direkte Kontrolle über Header, `DATA`-Chunks und abschließende
`HEADERS`-Frames (RFC 9114 §4.4) wünschen, nehmen Sie Anfragen von
`core.net.http3.server.Http3Server` entgegen und schreiben in
`Http3RequestHandle`:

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

Der Aufruf `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` bricht
beide Richtungen des Anfrage-Streams mit einem Fehlercode gemäß RFC 9114 ab.

## Server-Push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Server-Push-Budgets werden pro Verbindung durch
`core.net.h3.push.PushEmitter` verfolgt. Der Emitter erzwingt die kumulative
`MAX_PUSH_ID`-Zuteilung des Clients, erfasst `CANCEL_PUSH`-Frames des Clients
und berücksichtigt `GOAWAY`-Grenzen des Clients:

- `PushEmitter.new()` startet **ohne Zuteilung**
  (`limit_inclusive: Maybe.None`). Gemäß RFC 9114 §7.2.7 ist Push deaktiviert,
  wenn der Client kein `MAX_PUSH_ID` gesendet hat; ein Aufruf von
  `reserve(...)` liefert
  `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Der Empfang von `MAX_PUSH_ID = 0` vom Client **erlaubt die Push-ID `0`**
  (das Limit ist inklusive). Rufen Sie `emitter.grant(limit)` auf, wann immer
  ein `MAX_PUSH_ID`-Frame auf dem Kontroll-Stream eintrifft.
- Kodieren Sie die zugesagten Anfrage-Header mit
  `core.net.h3.qpack.encode_field_section` und rufen Sie dann
  `emitter.reserve(encoded_headers)` auf, um die nächste `push_id` zu
  allokieren und das `H3Frame.PushPromiseFrame` zu konstruieren
  (`reservation.id()` und `reservation.into_frame()`).
- Erfassen Sie Client-Abbrüche mit `emitter.mark_cancelled(push_id)`
  (abfragbar über `emitter.is_cancelled(push_id)`) und `GOAWAY`-Grenzen des
  Clients mit `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Wire-Bytes für den PUSH_PROMISE-Frame auf dem Ursprungs-Anfrage-Stream.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Stream-Typ-Präfix (0x01 + push_id-Varint) für den unidirektionalen Push-Stream.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Prüfen Sie `!emitter.is_cancelled(push_id)`, bevor Sie den gepushten
Antwort-Body auf dem unidirektionalen Push-Stream übertragen, und senden Sie
`PUSH_PROMISE`-Frames auf dem Ursprungs-Anfrage-Stream vor den `DATA`-Frames
der Antwort, die auf die gepushte Ressource verweisen.

## Den Listener stoppen {#stop-the-listener}

- **Direkter `H3Server`**: Ein Task kann den Server besitzen und `run` oder
  `run_with` mit `await` ausführen. Das Abbrechen der umschließenden Nursery
  verwirft den Task samt seinem Listener und gibt den UDP-Port für ein weiteres
  `bind` frei. Ein inaktiver, besessener `H3Server` kann explizit mit
  `server.close().await` geschlossen werden.
- **`WeftH3Server`**: Rufen Sie `server.shutdown()` auf (oder brechen Sie das
  von `server.shutdown_token()` zurückgegebene Token ab). Nachfolgende Anfragen
  erhalten HTTP `503 Service Unavailable`, während `serve()` bis zu 30 Sekunden
  wartet, bis bereits angenommene Anfragen abgearbeitet sind.

## Observability {#observability}

Metriken der HTTP-Schicht und der QUIC-Transportschicht werden getrennt
exportiert:

- **HTTP-Anfragezähler und Latenzhistogramme** stammen aus
  `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — umschließen Sie
  Ihren `Router` mit `MetricsLayer` und liefern Sie
  `registry.render_prometheus()` über eine `/metrics`-Route aus.
- **QUIC-Transportzähler und -Gauges** liegen in
  `core.net.quic.stats.{EndpointStats, QuicStats}` und werden über
  `core.net.quic.stats_prometheus.{render_endpoint, render_connection}` im
  Prometheus-Textformat ausgegeben.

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

## Siehe auch {#see-also}

- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — Wire-Framing und
  `SETTINGS`-Konstanten.
- [Server-Push](/de/docs/stdlib/net/http3/server-push) — Lebenszyklus von
  `push_id` und Regeln nach RFC 9114.
- [HTTP/3-Client](/de/docs/cookbook/h3-client) — HTTP/3-Anfragen über QUIC
  senden.
- [QUIC-Server](/de/docs/cookbook/quic-server) — die darunterliegende
  Transportschicht.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — Router, Handler und
  Middleware-Stack.
