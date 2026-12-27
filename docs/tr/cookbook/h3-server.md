---
title: "HTTP/3 sunucusu"
description: "Bir UDP uç noktasını bağlama, Weft yönlendiricilerini ve ara katman yazılımlarını bileştirme, yanıtları akışla sunma, sunucu itmesini yönetme ve HTTP/3 üzerinden metrikleri dışa aktarma."
locale: "tr"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/tr/docs/cookbook/h3-server"
---

# HTTP/3 sunucusu {#http-3-server}

Verum, HTTP/3 sunucu katmanlarını üç soyutlama düzeyinde sunar:

- **`core.net.h3.server.H3Server`** — eşzamanlı bir geri çağrım (`run`) veya eşzamansız bir `H3Handler` (`run_with`) kabul eden doğrudan UDP + TLS 1.3 HTTP/3 dinleyicisi.
- **`core.net.weft.h3.WeftH3Server`** (ve **`core.net.weft.http3.Http3WeftServer`**) — HTTP/3'ü Weft'in `Router`, `Handler` ve `ServiceBuilder` ara katman yazılımı yığınıyla tümleştirir.
- **`core.net.http3.server.Http3Server`** — `QuicListener` üzerinden üstbilgilerin, `DATA` çerçevelerinin ve altbilgilerin (trailers) artımlı akışı için istek tutamacı API'si (`Http3RequestHandle`).

Kablo çerçeve sabitleri ve `SETTINGS` tanımlayıcıları `core.net.h3.frame` içinde yer alır ve `core.net.http3.error.Http3ErrorCode`, `core.net.h3.error.H3ErrorCode` türünün doğrudan yeniden dışa aktarımıdır.

## Hızlı Başlangıç {#quick-start}

Bir RFC 9218 `H3Priority` ipucu ve bir `H3Response` oluşturun, üstbilgi
alanlarını serileştirin ve `parse_response_from_fields` ile gidiş-dönüş (round-trip) yapın:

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

## HTTP/3 sunucusu seçme {#choosing-an-http3-server}

| Sunucu API'si | Modül | İşleyici biçimi | Ara katman yazılımı ve yönlendirme | Akış denetimi | En uygun kullanım |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | Eşzamanlı `fn(H3Request) -> H3Response` (`run`) veya eşzamansız `Heap<dyn H3Handler>` (`run_with`) | Doğrudan işleyici (yönlendirici yok) | Tam istek/yanıt tamponları | Minimal UDP + TLS 1.3 HTTP/3 uç noktaları ve karşılaştırmalar |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | Eşzamansız Weft `Router` + `Handler` | Tam `ServiceBuilder` katmanları (hız sınırı, zaman aşımı, izleme, metrikler, SPIFFE) | Weft yanıtları üzerinden devredilir | HTTP/1.1, HTTP/2 ve HTTP/3 arasında yönlendiricileri/ara katman yazılımlarını paylaşan üretim hizmetleri |
| `Http3Server` | `core.net.http3.server` | `QuicListener` üzerinden açık `Http3RequestHandle` | El ile | Artımlı üstbilgiler, `DATA` parçaları ve altbilgiler | Akışlı yüklemeler/indirmeler, vekiller ve özel çerçeve düzeyinde protokoller |

## Bir UDP uç noktasını bağlama {#bind-a-udp-endpoint}

`ServerOptions.from_cert` işlevine yaprak-öncelikli bir DER sertifika zinciri (`List<List<Byte>>`) ve sahipli bir `Heap<dyn CertSigner>` sağlayın. İsteğe bağlı oluşturucular `.with_alpn(alpn)`, `.with_settings(settings)` ve `.with_idle_timeout(duration)` içerir. Bağlama işlemi UDP soketini açar; port `0` geçirmek işletim sisteminden geçici bir port ister.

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

## İstekleri doğrudan `H3Server` ile sunma {#serve-requests-directly-with-h3server}

İstekler G/Ç beklemeden yanıtlanabiliyorsa `server.run(...)` yöntemine eşzamanlı bir `fn(H3Request) -> H3Response` geri çağrımı geçirin. Her yanıt kendi istek akışı üzerinden döner. `H3Response`; `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)` ve `.to_field_list()` yöntemlerini sağlar.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

Bağladıktan sonra değişebilir `H3Server` üzerinde `server.run(echo).await?` çağırın. Eşzamanlı istekler bağımsız çift yönlü akışlarda yürütülür.

Eşzamansız çalışma için `H3Handler` protokolünü gerçekleştirin ve `server.run_with(...)` yöntemine kutulanmış bir `Heap<dyn H3Handler>` geçirin. Sunucu işleyiciyi istek başına nursery görevleri arasında paylaşır ve döndürülen her `H3Response` yanıtını kaynak akışından gönderir:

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

## Weft ile yönlendirici ve ara katman yazılımı {#router-and-middleware-with-weft}

`H3Server.run` eşzamanlı bir `fn(H3Request) -> H3Response` beklerken, Weft'in `Router` türü eşzamansız `Handler` protokolünü (`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`) gerçekleştirir. Bir Weft `Router` ve ara katman yazılımı yığınını HTTP/3 üzerinden sunmak için `core.net.weft.h3` içindeki `WeftH3Config` ve `WeftH3Server` türlerini kullanın.

`ServiceBuilder` ve `Layer` (`core.net.weft.service`) ile `Router` etrafında ara katman yazılımları bileştirin. Standart kütüphane aşağıdakileri içeren üretim katmanları sunar:

- **Geri basınç (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **Uyarlanabilir eşzamanlılık (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **Zaman aşımları (`core.net.weft.timeout`)**: `TimeoutLayer`
- **Gözlemlenebilirlik (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **Güvenlik ve ağ geçitleri (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **Vekil dayanıklılığı (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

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

Özel bir `CertSigner` yerine zaten ayrıştırılmış bir `Certificate` ve `PrivateKey` (`core.security.x509.credential`) tutuyorsanız, eşdeğer olarak `WeftQuicConfig.server(cert, key)` ile `core.net.weft.http3.Http3WeftServer` bağlayabilirsiniz. Doğrudan `H3Server.run_with` kullanıyorsanız `WeftH3RequestHandler.new(app, max_concurrent, token)` herhangi bir Weft `Handler` öğesini `H3Handler` türüne uyarlar.

## Akış yanıtları {#streaming-responses}

Arabelleğe alınmış `H3Response`, tam yükünü bir `List<Byte>` olarak taşır. Tüm gövdenin baştan oluşturulmadığı Server-Sent Events, büyük indirmeler veya parçalı kodlayıcılar için Verum birbirini tamamlayan iki akış API'si sunar.

### Akış denetimli `H3StreamWriter` ve `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

`core.net.h3.streaming.H3StreamWriter` protokolünü (`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`) gerçekleştirin, yazıcıyı `H3StreamingResponse.ok(...)` veya `H3StreamingResponse.status(code, ...)` içine sarın ve bir `Http3RequestHandle` ile birlikte `core.net.weft.http3.emit_streaming_response` işlevine iletin.

`H3DataSink` akış denetimi kredisine uyar ve `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)` ile `finish()` yöntemlerini sunar. Eş `STOP_SENDING` gönderdiğinde veya iptal belirteci tetiklendiğinde `write` / `write_text`, `Result.Err(H3Error.StreamCancelled)` döndürür. Yerleşik bağdaştırıcılar `BytesWriter.new(bytes)` ve `CallbackWriter` tek seferlik arabellekleri ve üreteç tarzı geri çağrımları kapsar.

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

### `Http3Server` ve `Http3RequestHandle` ile doğrudan artımlı çerçeveler {#direct-incremental-frames-with-http3server-and-http3requesthandle}

Üstbilgiler, `DATA` parçaları ve sondaki `HEADERS` çerçeveleri (RFC 9114 §4.4) üzerinde doğrudan denetim istediğinizde, `core.net.http3.server.Http3Server` üzerinden istekleri kabul edin ve `Http3RequestHandle` üzerine yazın:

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

`handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` çağrısı istek akışının her iki yönünü bir RFC 9114 hata koduyla durdurur.

## Sunucu itmesi (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Sunucu itmesi bütçeleri bağlantı başına `core.net.h3.push.PushEmitter` tarafından izlenir. Yayıcı, istemcinin kümülatif `MAX_PUSH_ID` iznini zorunlu kılar, istemci `CANCEL_PUSH` çerçevelerini kaydeder ve istemci `GOAWAY` sınırlarına uyar:

- `PushEmitter.new()` **izin olmadan** (`limit_inclusive: Maybe.None`) başlar. RFC 9114 §7.2.7 uyarınca istemci `MAX_PUSH_ID` göndermediğinde itme devre dışıdır; `reserve(...)` çağırmak `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })` döndürür.
- İstemciden `MAX_PUSH_ID = 0` almak **itme kimliği `0`'a izin verir** (sınır kapsayıcıdır). Denetim akışına bir `MAX_PUSH_ID` çerçevesi her geldiğinde `emitter.grant(limit)` çağırın.
- Vaat edilen istek üstbilgilerini `core.net.h3.qpack.encode_field_section` ile kodlayın, ardından bir sonraki `push_id` değerini ayırmak ve `H3Frame.PushPromiseFrame` (`reservation.id()` ve `reservation.into_frame()`) oluşturmak için `emitter.reserve(encoded_headers)` çağırın.
- İstemci iptallerini `emitter.mark_cancelled(push_id)` ile (`emitter.is_cancelled(push_id)` üzerinden sorgulanabilir) ve istemci `GOAWAY` sınırlarını `emitter.mark_client_goneaway(max_push_id)` ile kaydedin.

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

    // 1. Kaynak istek akışındaki PUSH_PROMISE çerçevesi için kablo baytları.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. Tek yönlü itme akışı için akış türü ön eki (0x01 + push_id varint).
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

Tek yönlü itme akışında itilen yanıt gövdesini iletmeden önce `!emitter.is_cancelled(push_id)` koşulunu denetleyin ve itilen varlığa başvuran yanıt `DATA` çerçevelerinden önce kaynak istek akışında `PUSH_PROMISE` çerçevelerini iletin.

## Dinleyiciyi durdurma {#stop-the-listener}

- **Doğrudan `H3Server`**: Bir görev sunucunun sahipliğini alabilir ve `run` veya `run_with` çağrısını bekleyebilir. Çevreleyen nursery'yi iptal etmek görevi ve dinleyicisini düşürerek UDP portunu başka bir bağlama için serbest bırakır. Boşta ve sahipli bir `H3Server`, `server.close().await` ile açıkça kapatılabilir.
- **`WeftH3Server`**: `server.shutdown()` çağırın (veya `server.shutdown_token()` tarafından döndürülen belirteci iptal edin). Sonraki istekler HTTP `503 Service Unavailable` alırken, `serve()` önceden kabul edilmiş isteklerin boşaltılması için 30 saniyeye kadar bekler.

## Gözlemlenebilirlik {#observability}

HTTP katmanı ve QUIC taşıma metrikleri ayrı olarak dışa aktarılır:

- **HTTP istek sayaçları ve gecikme histogramları** `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` üzerinden gelir — `Router` yapınızı `MetricsLayer` ile sarın ve bir `/metrics` rotasından `registry.render_prometheus()` sunun.
- **QUIC taşıma sayaçları ve göstergeleri** `core.net.quic.stats.{EndpointStats, QuicStats}` içinde yer alır ve `core.net.quic.stats_prometheus.{render_endpoint, render_connection}` aracılığıyla Prometheus metin sunumuna dönüştürülür.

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

## Ayrıca bkz. {#see-also}

- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — kablo çerçevelemesi ve `SETTINGS` sabitleri.
- [Sunucu itmesi](/tr/docs/stdlib/net/http3/server-push) — `push_id` yaşam döngüsü ve RFC 9114 kuralları.
- [HTTP/3 istemcisi](/tr/docs/cookbook/h3-client) — QUIC üzerinden HTTP/3 istekleri gönderme.
- [QUIC sunucusu](/tr/docs/cookbook/quic-server) — alttaki taşıma katmanı.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — yönlendirici, işleyiciler ve ara katman yazılımı yığını.
