---
title: "Server HTTP/3"
description: "Mengikat titik akhir UDP, menyusun router dan middleware Weft, mengalirkan respons secara streaming, mengelola server push, dan mengekspor metrik melalui HTTP/3."
locale: "id"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/id/docs/cookbook/h3-server"
---

# Server HTTP/3 {#http-3-server}

Verum menyediakan lapisan server HTTP/3 pada tiga tingkat abstraksi:

- **`core.net.h3.server.H3Server`** — pendengar (*listener*) HTTP/3 UDP + TLS 1.3 langsung yang menerima callback sinkron (`run`) atau `H3Handler` asinkron (`run_with`).
- **`core.net.weft.h3.WeftH3Server`** (dan **`core.net.weft.http3.Http3WeftServer`**) — mengintegrasikan HTTP/3 dengan `Router`, `Handler`, dan tumpukan middleware `ServiceBuilder` milik Weft.
- **`core.net.http3.server.Http3Server`** — API handle permintaan (`Http3RequestHandle`) untuk pengaliran inkremental header, bingkai DATA, dan trailer di atas `QuicListener`.

Konstanta bingkai kawat (*wire frame*) dan pengidentifikasi `SETTINGS` berada di `core.net.h3.frame`, sedangkan `core.net.http3.error.Http3ErrorCode` adalah ekspor ulang langsung dari `core.net.h3.error.H3ErrorCode`.

## Mulai cepat {#quick-start}

Konstruksikan petunjuk prioritas `H3Priority` RFC 9218 dan `H3Response`,
serialisasikan bidang headernya, lalu lakukan round-trip dengan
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

## Memilih server HTTP/3 {#choosing-an-http3-server}

| API Server | Modul | Bentuk handler | Middleware & perutean | Kontrol pengaliran | Paling cocok untuk |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Sinkron `fn(H3Request) -> H3Response` (`run`) atau asinkron `Heap<dyn H3Handler>` (`run_with`) | Handler langsung (tanpa router) | Penyangga permintaan/respons penuh | Titik akhir HTTP/3 UDP + TLS 1.3 minimal dan tolok ukur |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | `Router` + `Handler` Weft asinkron | Lapisan `ServiceBuilder` lengkap (batas laju, batas waktu, penelusuran, metrik, SPIFFE) | Didelegasikan melalui respons Weft | Layanan produksi yang berbagi router/middleware di HTTP/1.1, HTTP/2, dan HTTP/3 |
| `Http3Server` | `core.net.http3.server` | `Http3RequestHandle` eksplisit di atas `QuicListener` | Manual | Header, potongan DATA, dan trailer inkremental | Unggahan/unduhan streaming, proksi, dan protokol tingkat bingkai kustom |

## Mengikat titik akhir UDP {#bind-a-udp-endpoint}

Berikan rantai sertifikat DER mulai dari daun (`List<List<Byte>>`) dan `Heap<dyn CertSigner>` yang dimiliki ke `ServerOptions.from_cert`. Pembangun opsional mencakup `.with_alpn(alpn)`, `.with_settings(settings)`, dan `.with_idle_timeout(duration)`. Pengikatan membuka soket UDP; meneruskan port `0` meminta sistem operasi menyediakan port efemeral.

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

## Melayani permintaan secara langsung dengan `H3Server` {#serve-requests-directly-with-h3server}

Teruskan callback sinkron `fn(H3Request) -> H3Response` ke `server.run(...)` ketika permintaan dapat dijawab tanpa menunggu I/O. Setiap respons dikembalikan pada aliran permintaannya. `H3Response` menyediakan `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)`, dan `.to_field_list()`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Setelah mengikat, panggil `server.run(echo).await?` pada `H3Server` yang mutabel. Permintaan konkuren dieksekusi pada aliran dua arah (*bidirectional streams*) yang independen.

Untuk pekerjaan asinkron, implementasikan `H3Handler` dan teruskan `Heap<dyn H3Handler>` yang dibungkus ke `server.run_with(...)`. Server membagikan handler tersebut di seluruh tugas nurseri per permintaan dan mengirimkan setiap `H3Response` yang dikembalikan pada aliran asalnya:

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

## Router dan middleware dengan Weft {#router-and-middleware-with-weft}

`H3Server.run` mengharapkan `fn(H3Request) -> H3Response` yang sinkron, sedangkan `Router` milik Weft mengimplementasikan protokol `Handler` asinkron (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`). Untuk melayani `Router` Weft beserta tumpukan middleware melalui HTTP/3, gunakan `WeftH3Config` dan `WeftH3Server` dari `core.net.weft.h3`.

Susun middleware di sekitar `Router` dengan `ServiceBuilder` dan `Layer` (`core.net.weft.service`). Pustaka standar menyediakan lapisan produksi yang mencakup:

- **Tekanan balik (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Konkurensi adaptif (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Batas waktu (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Observabilitas (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Keamanan & gerbang (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Ketahanan proksi (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Jika Anda sudah memegang `Certificate` dan `PrivateKey` terurai (`core.security.x509.credential`) alih-alih `CertSigner` kustom, Anda juga dapat mengikat `core.net.weft.http3.Http3WeftServer` dengan `WeftQuicConfig.server(cert, key)`. Jika Anda menggerakkan `H3Server.run_with` secara langsung, `WeftH3RequestHandler.new(app, max_concurrent, token)` mengadaptasi sembarang `Handler` Weft ke `H3Handler`.

## Respons streaming {#streaming-responses}

`H3Response` ter-buffer membawa seluruh muatannya sebagai `List<Byte>`. Untuk Server-Sent Events, unduhan berukuran besar, atau enkoder potongan (*chunked encoders*) di mana badan lengkapnya tidak diwujudkan sejak awal, Verum menyediakan dua API streaming yang saling melengkapi.

### `H3StreamWriter` dan `H3StreamingResponse` terkendali-aliran {#flow-controlled-h3streamwriter-and-h3streamingresponse}

Implementasikan `core.net.h3.streaming.H3StreamWriter` (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`), bungkus penulis tersebut di dalam `H3StreamingResponse.ok(...)` atau `H3StreamingResponse.status(code, ...)`, dan serahkan ke `core.net.weft.http3.emit_streaming_response` bersama sebuah `Http3RequestHandle`.

`H3DataSink` menghormati kredit kendali-aliran (*flow-control credit*) dan memaparkan `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)`, dan `finish()`. Saat rekan mengirim `STOP_SENDING` atau token pembatalan terpicu, `write` / `write_text` mengembalikan `Result.Err(H3Error.StreamCancelled)`. Adaptor bawaan `BytesWriter.new(bytes)` dan `CallbackWriter` mencakup penyangga sekali-kirim dan callback bergaya generator.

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

### Bingkai inkremental langsung dengan `Http3Server` dan `Http3RequestHandle` {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Ketika Anda menginginkan kendali langsung atas header, potongan `DATA`, dan bingkai `HEADERS` penutup (RFC 9114 §4.4), terima permintaan dari `core.net.http3.server.Http3Server` dan tulislah ke `Http3RequestHandle`:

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

Memanggil `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` membatalkan kedua arah aliran permintaan dengan kode galat RFC 9114.

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Anggaran server push dilacak per koneksi oleh `core.net.h3.push.PushEmitter`. Pemancar ini menegakkan pemberian `MAX_PUSH_ID` kumulatif dari klien, mencatat bingkai `CANCEL_PUSH` klien, dan menghormati batas `GOAWAY` klien:

- `PushEmitter.new()` dimulai **tanpa pemberian** (`limit_inclusive: Maybe.None`). Sesuai RFC 9114 §7.2.7, push dinonaktifkan ketika klien belum mengirim `MAX_PUSH_ID`; memanggil `reserve(...)` mengembalikan `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`.
- Menerima `MAX_PUSH_ID = 0` dari klien **mengizinkan push ID `0`** (batasnya bersifat inklusif). Panggil `emitter.grant(limit)` setiap kali bingkai `MAX_PUSH_ID` tiba di aliran kontrol.
- Enkode header permintaan yang dijanjikan dengan `core.net.h3.qpack.encode_field_section`, lalu panggil `emitter.reserve(encoded_headers)` untuk mengalokasikan `push_id` berikutnya dan mengonstruksi `H3Frame.PushPromiseFrame` (`reservation.id()` dan `reservation.into_frame()`).
- Catat pembatalan klien dengan `emitter.mark_cancelled(push_id)` (dapat dikueri melalui `emitter.is_cancelled(push_id)`) dan batas `GOAWAY` klien dengan `emitter.mark_client_goneaway(max_push_id)`.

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

    // 1. Bita kawat untuk bingkai PUSH_PROMISE pada aliran permintaan asal.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Awalan tipe-aliran (0x01 + varint push_id) untuk aliran push searah.
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Periksa `!emitter.is_cancelled(push_id)` sebelum mentransmisikan isi respons yang didorong pada aliran push searah, dan transmisikan bingkai `PUSH_PROMISE` pada aliran permintaan asal mendahului bingkai `DATA` respons yang merujuk aset yang didorong.

## Menghentikan pendengar {#stop-the-listener}

- **`H3Server` langsung**: Sebuah tugas dapat memiliki server dan melakukan `await` pada `run` atau `run_with`. Membatalkan nurseri yang melingkupinya akan menjatuhkan tugas beserta pendengarnya, membebaskan port UDP untuk pengikatan lain. `H3Server` yang dimiliki dan menganggur dapat ditutup secara eksplisit dengan `server.close().await`.
- **`WeftH3Server`**: Panggil `server.shutdown()` (atau batalkan token yang dikembalikan oleh `server.shutdown_token()`). Permintaan berikutnya menerima HTTP `503 Service Unavailable`, sementara `serve()` menunggu hingga 30 detik agar permintaan yang sudah diterima selesai ditangani (*drain*).

## Observabilitas {#observability}

Metrik lapisan HTTP dan transpor QUIC diekspor secara terpisah:

- **Penghitung permintaan HTTP dan histogram latensi** berasal dari `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — bungkus `Router` Anda dengan `MetricsLayer` dan sajikan `registry.render_prometheus()` dari rute `/metrics`.
- **Penghitung dan gauge transpor QUIC** berada di `core.net.quic.stats.{EndpointStats, QuicStats}` dan dirender ke eksposisi teks Prometheus melalui `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`.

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

## Lihat juga {#see-also}

- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — pembingkaian kawat dan konstanta `SETTINGS`.
- [Server push](/id/docs/stdlib/net/http3/server-push) — siklus hidup `push_id` dan aturan RFC 9114.
- [Klien HTTP/3](/id/docs/cookbook/h3-client) — mengeluarkan permintaan HTTP/3 melalui QUIC.
- [Server QUIC](/id/docs/cookbook/quic-server) — lapisan transpor di bawahnya.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — router, handler, dan tumpukan middleware.
