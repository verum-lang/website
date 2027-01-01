---
sidebar_position: 1
title: "Weft — doğrulanabilir sunucu çatısı"
description: "Service / Layer / Handler / Router, aktarımlar, iyileştirme türleriyle tanımlı rotalar, gözetmen entegrasyonu, deterministik simülasyon, WASM filtreleri ve SPIFFE kimliği."
status: partial
status_detail: "Şemsiye core-tests/net/weft ve özel alt modül paketleri (adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport) yorumlayıcı altında geçer; uçtan uca yerel dinleyici/kapatma sunumu ve AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/tr/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft Sunucu Çatısı {#core-net-weft-weft-server-framework}

Weft (`core/rings.toml` içinde **Ring 5 — domain**), Verum'un türlendirilmiş HTTP sunucu ve ara katman yazılımı çatısıdır. Birleştirilebilir `Service`/`Layer` ardışık düzenlerini ve radix-ağacı yönlendirmesini; yüklem-denetimli yol doğrulaması (`refined_routes`), saf Verum SPIFFE JWT-SVID ve X.509-SVID kimlik doğrulaması (`spiffe`), ara katman yazılımları üzerinde derleyici tarafından çıkarılan hesaplama özellikleri, OTP tarzı gözetim (`core.runtime.supervisor`) ve yuva kapsamlı (nursery-scoped) istek zaman aşımlarına (`core.net.weft.timeout`) sahip iptal duyarlı bağlantı başına ardışık düzenlerle bir araya getirir.

:::caution{title="Dinleyici ve kapatma kapsamı"}
Odaklanmış yorumlayıcı ve yerel (native) kontroller, saklanan durumu `Shared<AtomicBool>` ve `Shared<AtomicInt>` aracılığıyla korur. Bu atomik denetimler eksiksiz bir dinleyici, iptal veya kapatma yaşam döngüsü sağlamaz.

Yorumlayıcı HTTP kontrolleri ikili (binary) yanıtları, başlık son sürelerini ve okuma öncesi iptali kapsar. Mutex koruyucu (guard) ömrü eksik kalmaya devam etmektedir; yerel iptal yayılımı ve uçtan uca sunum ayrı doğrulama gerektirir. Aşağıdaki API'leri bu sınırlara tabi sözleşmeler olarak değerlendirin; bkz. [eşzamansız arka uç kapsamı](/tr/docs/stdlib/async#backend-coverage) ve [koruyucu ömrü](/tr/docs/language/async-concurrency#mutex-rwlock).
:::

## Bir Weft bileşeni seçme {#choosing-a-weft-component}

| Gereksinim | Alt modül | Temel API |
| --- | --- | --- |
| HTTP yöntemlerini, yol parametrelerini, iç içe ön ekleri ve geri dönüşleri yönlendirme | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| Yol parametrelerini derleme zamanı/çalışma zamanı iyileştirmelerine göre doğrulama | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| Türlendirilmiş işleyiciler, çıkarıcılar ve yanıt yükleri oluşturma | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| Ara katman yazılımı katmanlarını, zaman aşımlarını ve yük atmayı birleştirme | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| İş yüklerini SPIFFE JWT-SVID / X.509-SVID ile doğrulama | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| Canlılık/hazırlık yoklamaları ve telemetri sunma | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| Sunucuları gerçek soketler veya duvar saatleri olmadan deterministik olarak test etme | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## Mimari piramit {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken     |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

Gözetim (`S`) ortogonaldir: L0 (reaktör) ile L6 (uygulama) arasındaki herhangi bir düğüm `fn main()` içinde bildirilen bir OTP ağacının gözetimli bir alt öğesi olabilir.

## Modül haritası {#module-map}

Aşağıdaki tüm alt modüller `core.net.weft` şemsiyesinden yeniden dışa aktarılır (`core.net.http.{Response, StatusCode, Method, Headers, Version}` ile birlikte):

### Çekirdek istek, yönlendirme ve ardışık düzen modülleri {#core-request-routing-pipeline-modules}

| Alt modül | Özel sayfa | Anahtar türler ve işlevler |
| --- | --- | --- |
| `core.net.weft.service` | [Service ve Layer](./service) | `Service<Req, Resp>`, afin `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [Hata modeli](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [İşleyici ve çıkarıcılar](./handler) | `WeftRequest`, `Handler`, `Middleware`, afin `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [Yönlendirici](./router) | Radix-ağacı `Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [İyileştirilmiş rotalar](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [Aktarım](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, somut `TcpStream` uygulaması |
| `core.net.weft.connection` | [Bağlantı](./connection) | `ConnectionConfig`, `ConnError`, HTTP/1.1 keep-alive / parçalı ardışık düzen (`serve_http1`) |
| `core.net.weft.listener` | [Dinleyici](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [Geri basınç](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [Geri basınç](./backpressure) | `AdaptiveConcurrencyLayer` (Vegas algoritması) |
| `core.net.weft.spiffe` | [SPIFFE kimliği](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [Simülasyon testi](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### Uygulama, protokol, telemetri ve kaynak modülleri {#application-protocol-telemetry-resource-modules}

| Alt modül | Görev | Anahtar genel API |
| --- | --- | --- |
| `core.net.weft.app` | Gözetimli uygulama oluşturucu | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | Yanıt oluşturucuları | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | Türlendirilmiş JSON çıkarma | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | İstek son süreleri | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 sunumu | `core.net.tls` üzerinde `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` |
| `core.net.weft.http2` | HTTP/2 düz metin / çerçeveleme | `Http2Limits` (Rapid-Reset üst sınırları), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (ön bilgili h2c iskelesi; şu anda `501` yanıtı verir) |
| `core.net.weft.http3` / `h3` | HTTP/3 ve QUIC sunumu | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | 0-RTT yeniden oynatma savunması | `ZeroRttGateLayer` (varsayılan olarak `ZeroRttPolicy.SafeMethodsOnly`: güvenli yöntemleri kabul eder, güvenli olmayan erken veri isteklerini HTTP 425 ile reddeder; `RejectAll` tümünü reddeder) |
| `core.net.weft.websocket` | WebSocket sunucusu | RFC 6455 el sıkışması, devam yeniden birleştirme, otomatik PONG, Close yankılama, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | Connect / gRPC uyumlu RPC | HTTP eşlemeli 17 durum kodu, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | Canlılık ve hazırlık yoklamaları | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | Dağıtık izleme | W3C Trace Context yayılımı, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | Metrikler ve OTLP dışa aktarma | Prometheus-metin kayıt defteri, standart RPS / gecikme / bağlantı metrikleri, OTLP/HTTP+JSON gönderim dışa aktarıcısı |
| `core.net.weft.arena_pool` | İstek başına arena kiralamaları | `ArenaPool.acquire()` -> bırakıldığında sıfırlayan ve CBGR neslini ilerleten RAII `ArenaLease` |
| `core.net.weft.bufpool` | Sabit yuvalı bayt arabellekleri | `BufferPool`, afin `BufferHandle`, `build_iovecs()`, isteğe bağlı Linux `io_uring` sabit arabellek kaydı |
| `core.net.weft.io_uring_accept` | Kabul stratejisi seçimi | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly filtre kancası | `WasmFilter.load_from_bytes` başlık uzunluğunu ve Wasm sihirli baytlarını doğrular ve istekleri iletir; modül yürütme ve kaynak sınırları henüz kullanılamaz |

Ters vekil dayanıklılık ilkelleri (`UpstreamPool`, `ActiveHealthChecker`, `LbPool`, `CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`) için bkz. [`core.net.proxy`](/tr/docs/stdlib/proxy).

## Canlılık ve hazırlık (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` canlılık ve hazırlık işleyicilerini döndürür. Canlılık `ok` gövdesiyle HTTP 200 döndürür. Hazırlık, kayıtlı tüm `ReadinessCheck` (`is_ready()`, `name()`) denetimleri geçtiğinde ve bağlı tüm kapatma belirteçleri etkin olduğunda HTTP 200 döndürür; aksi halde kayıt sırasıyla her denetimin adını ve durumunu (kapatma sırasında `draining=true` ön ekiyle) içeren HTTP 503 döndürür.

`readiness.add(check)` bir bağımlılığı kaydeder (askıya alınmış yoklamaların kayıtları engellememesi için mutex, denetimler yoklanmadan önce serbest bırakılır). `clone_handle()` durumu paylaşır ve `bind_to_shutdown(&token)` hemen `token` belirtecini gözlemlemeye başlar.

## Hızlı başlangıç {#quick-start}

Canlı bir port bağlamadan süreç içinde türlendirilmiş yanıtlar, iyileştirilmiş yol doğrulayıcıları ve ara katman yazılımı katmanları oluşturun:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Merhaba dünya {#hello-world}

```verum
// `verum.toml` içinde `[runtime] async_scheduler = "work_stealing"` yapılandırın.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Weft'te HTTP yanıtları oluşturma"}
`core.net.weft`, `core.net.http.{Response, StatusCode, Method, Headers, Version}` öğelerini yeniden dışa aktarır. Yanıtları `Response.new(status)` artı `.status(...)` / `.body(...)` / `.header(...)` ile ya da `core.net.weft.response_ext` serbest işlevleriyle (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`) oluşturun. `Response` türünün kendi başına `Response.ok(...)` veya `Response.text(...)` statik kurucuları yoktur (`core.net.h3.request.H3Response` ile karıştırmayın).
:::

## DI, doğrulama ve ara katman yazılımlı REST API {#rest-api-with-di-validation-and-middleware}

`Layer` uygulamalarını bir `Router` etrafında `.wrap(...)` ile (veya `.layer` öğesinin `&L`'yi referansla aldığı `ServiceBuilder.new(router).layer(&layer).build()` ile) birleştirin:

```verum
// `verum.toml` içinde `[runtime] async_scheduler = "work_stealing"` yapılandırın.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // Yanıt JSON'ını `resp_json(...)` ile serileştirin (`Json<T>` bir yanıt
        // sarmalayıcısı değil, bir `FromRequest` girdi çıkarıcısıdır).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// `serve_api().await` çağrısını yapmadan önce uygulama kökünde `Config`
// sağlayın (örneğin, `provide Config = ...;`).
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## Beş ayırt edici yetenek {#five-distinguishing-capabilities}

### 1. İyileştirme türleriyle tanımlı yol doğrulaması {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes`, `PathRefinement<T>` kurallarını (`int_between`, `text_one_of`, `slug` veya özel yüklemler) `refined_path_int` ve `refined_path_text` ile eşler:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. Özellik-denetimli ara katman yazılımı {#2-property-checked-middleware}

Hesaplama özellikleri (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) derleyici tarafından çıkarılır. `TracingLayer.wrap` gibi ara katman bileşim mantığı `Pure` kalır — `wrap` içinde gizli G/Ç gerçekleştirmek hesaplama özelliği kümesini genişletir ve derleme zamanında yakalanır.

### 3. İstek arena kiralamaları ve sabit arabellek havuzları {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()`, `arena_mut()` yöntemi kiralama ömrü boyunca arenayı ödünç alan bir `ArenaLease` döndürür. Bir kiralamayı bırakmak kullanılan baytları sıfırlar, CBGR neslini ilerletir ve arenayı serbest listeye geri döndürür (veya kapasite üzerindeki ani artış arenalarını serbest bırakır).
- **`BufferPool`**: sabit, sıfırla ilklendirilmiş bir bayt dilimi blokuna sahip olur (pozitif yuva sayısı, her yuva ≥ 4096 bayt) ve afin `BufferHandle` kiralamaları dağıtır (`acquire()` tükendiğinde `Maybe.None` döndürür; bırakmak yuvayı geri verir). `handle.slot()` bayt ofsetini ve uzunluğunu bildirir, `handle.write_at(data)` yuvaya kopyalar ve `build_iovecs()` sabit arabellek G/Ç için artan ofset sırasıyla tanımlayıcılar döndürür.

### 4. Kök mimari olarak gözetim ağacı {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor`, işçi döngüleri etrafında geçici panik kurtarmaya (`JoinError.Panicked`) gerek kalmadan türlendirilmiş `ChildSpec` tanımlarıyla OTP stratejileri (`OneForOne`, `OneForAll`, `RestForOne`) sağlar.

### 5. İptalle sınırlı bağlantılar ve yuva kapsamlı zaman aşımları {#5-nursery-scoped-connections}

Kabul edilen bağlantılar, her okuma son süresi boyunca dinleyicinin `CancellationToken` belirtecini ve boşaltma bayrağını paylaşan başlatılmış bağlantı başına görevlerde çalışırken, istek başına `TimeoutLayer` (`core.net.weft.timeout`) istek son sürelerinin alt görevleri temiz biçimde kesebilmesi için işleyicileri bir `core.async.nursery` kapsamı içinde yürütür.

## Başarım hedefleri {#performance-targets}

| İş yükü | Hedef |
| --- | --- |
| Düz metin RPS (1 çekirdek, 1 bağlantı) | >= 180k RPS |
| Düz metin RPS (56 çekirdek, 5000 bağlantı) | >= 20 M RPS |
| Yankı TCP gecikmesi p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 el sıkışması (soğuk) | <= 2.5 ms |
| TLS 1.3 devam ettirme (0-RTT) | <= 500 µs |
| HTTP/2 çoğullama (1000 akış) | >= 1.5 M req/s |
| WebSocket dağıtımı (100k abone, 1 ileti/sn) | <= 50 ms p99 uçtan uca |
| Boşta bağlantı başına bellek | <= 8 KB |
| 1M istek/sn altında kesintisiz yeniden başlatma | 0 kayıp |

## Uyumluluk durumu {#conformance-status}

Weft şemsiye paketi ve 11 alt modül paketi [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft) altında izlenir (**partial** — yorumlayıcı uyumluluğu şemsiye ve alt modül paketlerinde geçer; uçtan uca yerel sunum ve AOT denkliği ayrı doğrulama gerektirir). Arka uç başına ve protokol başına sınırlar için [ağ doğrulama kılavuzuna](/tr/docs/verification/networking) bakın.

## Katman 0 yorumlayıcı ağ iletişimi notu {#tier-0-interpreter-networking-note}

Yorumlayıcı, basit Katman 0 betikleri için sentetik-fd kayıt defterinde işletim sistemi soketleriyle desteklenen `__tcp_*_raw` ve `__udp_*_raw` yerleşik işlevlerini sunar. `core.net.tcp` ve eşzamansız G/Ç motoru üzerinden tam Weft yığını AOT derlemesini hedefler; Katman 0 sistem çağrısı öykünmesi (`syscall_raw` üzerinden `accept4`/`read`/`write`) kullanılamaz.

## Ayrıca bkz. {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Yönlendirici](./router)
- [Yol parametrelerini doğrulama](./refined_routes)
- [Geri basınç ve yük atma](./backpressure)
- [`core.net.proxy`](/tr/docs/stdlib/proxy)
- [`core.net.quic`](/tr/docs/stdlib/net/quic/), [`core.net.tls13`](/tr/docs/stdlib/net/tls/), [`core.net.http2`](/tr/docs/stdlib/http2), [`core.net.http3`](/tr/docs/stdlib/net/http3/)
