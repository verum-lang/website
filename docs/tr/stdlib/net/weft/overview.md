---
sidebar_position: 1
title: Weft — doğrulanabilir sunucu çatısı
description: "Service / Layer / Handler / Router, aktarımlar, iyileştirme türleriyle tanımlı rotalar, gözetmen entegrasyonu, deterministik simülasyon, WASM filtreleri, SPIFFE kimliği. Verum sunucu çatısı."
locale: "tr"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/tr/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft (dokumacının *weft* yani atkı ipliğinden — çözgüyü kumaşa dönüştüren çapraz iplik), Verum sunucu çatısıdır. Birleştirilebilir servis katmanlarını ve yönlendirmeyi; iyileştirme türleriyle tanımlı rotalar, ara katman yazılımları (middleware) üzerindeki hesaplama özellikleri denetimleri, bağımlı türlerle modellenmiş protokol durum makineleri, OTP tarzı gözetim (supervision) ve yapısal olarak eşzamanlı bağlantı yuvalarıyla (nursery) bir araya getirir.

:::caution{title="Dinleyici ve kapatma kapsamı"}

Odaklanmış yorumlayıcı ve yerel (native) kontroller, saklanan değerleri `Shared<AtomicBool>` ve `Shared<AtomicInt>` aracılığıyla korur. Bu atomik denetimler eksiksiz bir dinleyici, iptal veya kapatma yaşam döngüsü sağlamaz.

Yorumlayıcı HTTP kontrolleri ikili (binary) yanıtları, başlık son sürelerini (header deadlines) ve okuma öncesi iptali kapsar. Mutex koruyucu (guard) ömrü eksik kalmaya devam etmektedir; yerel iptal yayılımı ve uçtan uca sunum ise ayrı doğrulama gerektirir. Aşağıdaki API'leri bu sınırlamalara tabi sözleşmeler olarak değerlendirin; bkz. [eşzamanlı olmayan (async) arka uç kapsamı](/tr/docs/stdlib/async#backend-coverage) ve [koruyucu ömrü](/tr/docs/language/async-concurrency#mutex-rwlock).
:::

Bu sayfa çatının gezinme referansıdır. Her bölüm, bir özellik alanını onu gerçekleştiren `core/net/weft/*.vr` modülüyle eşler.

## Mimari piramit {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nursery wrapping Transport + FSM      |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

`S` katmanı başka bir tabaka değil, ortogonal bir eksendir: L0'dan (reaktör) L6'ya (iş mantığı) kadar herhangi bir düğüm, bir OTP ağacının gözetimli bir alt öğesi olabilir. Ağaç, kök `fn main()` içinde bildirimli olarak tanımlanır ve derleme zamanında türler tarafından doğrulanır.

## Modül haritası {#module-map}

| Modül | Dosya | Amaç |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` katmanı. |
| `error` | `core/net/weft/error.vr` | `IntoResponse` protokolü, `WeftError` taksonomisi, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | Serbest fonksiyon yanıt oluşturucuları: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, `Handler` protokolü, çıkarıcılar (`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | Beş kapılı (content-type / boyut sınırı / UTF-8 / ayrıştırma / somutlaştırma) `Json<T>` çıkarıcısı ve `JsonDeserialize<T>` protokolü. |
| `router` | `core/net/weft/router.vr` | Radix ağacı yönlendiricisi: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` çift yönlü bayt (byte-duplex) protokolü, `WeftReadError`, `WeftReadFuture<T>`, `read_until` ve genel `TcpStream` uygulaması. |
| `connection` | `core/net/weft/connection.vr` | Bağlantı başına HTTP/1.1 ardışık düzeni (keep-alive, parçalı girdi, son süreler, boşaltma, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` ve kabul döngüsü, `ConnectionRunner` protokolü, `PlainHttp1Runner`, `SO_REUSEPORT`, iki aşamalı kapatma. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` ve gözetmen entegrasyonu için `child_spec()`. |
| `tls` | `core/net/weft/tls.vr` | `core.net.tls` modülünü yeniden kullanan `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits` (Rapid-Reset sıkı varsayılanları), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, kuantum sonrası hibrit TLS varsayılanları. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — `core.net.h3.server` üzerinde HTTP/3 sunucu bağdaştırıcısı. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | Aktarımdan bağımsız HTTP/3 dönüştürme yardımcıları (`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 Genişletilebilir Öncelikler — aciliyet 0..7 + artımlı bayrak (`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer`, erken veri olarak işaretlenen isteklere bir ilke uygular. Reddedilen istekler varsayılan olarak HTTP 425 alır. İletilen istekler iç işleyicinin hata türünü korur. |
| `websocket` | `core/net/weft/websocket.vr` | RFC 6455 tam el sıkışma, CONT yeniden birleştirme, otomatik PONG, Close yankılama, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC (gRPC ile kablo uyumlu) — 17 durum kodu, HTTP eşlemesi ve `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | Bırakıldığında RAII sıfırlamalı istek başına arena kiralaması; CBGR destekli O(1) nesilsel geçersiz kılma. |
| `bufpool` | `core/net/weft/bufpool.vr` | Sabit yuvalı bayt arabellek havuzu (`BufferPool`, doğrusal `BufferHandle`); Linux'ta `register_with_iouring` / `unregister_iouring` desteği ve diğer hedeflerde düz havuz yuvaları. |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` (kalış süresi kabulü), kiracı-adil `WfqLayer`. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Vegas algoritması uyarlaması. |
| `timeout` | `core/net/weft/timeout.vr` | İstek başına son süre yayılımı sağlayan `TimeoutLayer.ms(N)`. |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context yayılımı, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus metin kayıt defteri, standart RPS / gecikme histogramı / bağlantı sayısı metrikleri. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON gönderim dışa aktarıcısı, kuyruk tabanlı örnekleme kancaları, örnek iliştirme (exemplar attach). |
| `health` | `core/net/weft/health.vr` | Canlılık (liveness), kayıtlı hazırlık (readiness) denetimleri ve kapatma belirteçleri. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>`, fabrika oluşturucuları (`int_between`, `text_one_of`, `slug`) ve çıkarıcılar (`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>` (JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | Deterministik Simülasyon Testi temel öğeleri — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` en az başlık uzunluğunu ve Wasm sihirli baytlarını denetler. Katman çağrıları sayar ve her isteği hata türünü koruyarak iç işleyicisine iletir. Modül yürütme ve kaynak sınırı zorunluluğu kullanılamaz. |

**Toplam:** `core/net/weft/mod.vr` tarafından yeniden dışa aktarılan 33 weft alt modülü ve L7 ters vekil (reverse-proxy) kiti `core/net/proxy/` (aşağıya bakınız).

## Canlılık ve hazırlık {#liveness-and-readiness}

`health_handlers(readiness)` bir canlılık işleyicisi ve bir hazırlık işleyicisi oluşturur. Canlılık, `ok` gövdesiyle HTTP 200 döndürür. Hazırlık, kayıtlı tüm denetimler başarılı olduğunda ve bağlı her iptal belirteci etkin olduğunda 200 döndürür. Bir denetim başarısız olduğunda veya kapatma başladığında 503 döndürür.

Bir bağımlılığı `readiness.add(check)` ile kaydedin. Denetim, geçerli durumu için `is_ready()` ve tanılama için `name()` yöntemleriyle `ReadinessCheck` protokolünü uygular. Bir hazırlık yanıtı her denetimi bir kez örnekler. Metin gövdesi, her denetimin adını ve sonucunu kayıt sırasına göre listeler. Yoklama sırasında eklenen bir denetim bir sonraki yoklamaya katılır. Kayıt defteri denetimleri çağırmadan önce mutex kilidini serbest bırakır; böylece askıya alınmış bir uygulama denetimi yeni kayıtlarla bir arada var olabilir.

`clone_handle()` kayıtları ve kapatma durumunu paylaşır. `bind_to_shutdown(&token)`, belirteç zaten iptal edilmiş olsa bile o belirteci hemen gözlemlemeye başlar. Boşaltma (draining) yanıtı `draining=true` ile başlar. Kayıtlı bir uygulama, kaydeden fonksiyon döndükten sonra gereksinim duyacağı verilere sahip olmalıdır.

## `core.net.proxy` — L7 ters vekil kiti {#core-net-proxy-l7-reverse-proxy-kit}

| Dosya | Amaç |
|---|---|
| `core/net/proxy/upstream_pool.vr` | Emekliye ayırma ilkeli bağlantı yeniden kullanım havuzu. |
| `core/net/proxy/health_check.vr` | `HEAD /healthz` üzerinden etkin ve edilgen yoklama. |
| `core/net/proxy/loadbalancer.vr` | Round-robin / Rastgele / Ağırlıklı En Az Bağlantı. |
| `core/net/proxy/circuit_breaker.vr` | Üç durumlu Hystrix tarzı devre kesici. |
| `core/net/proxy/retry.vr` | Bütçeli sınırlı yeniden deneme. |
| `core/net/proxy/rate_limit.vr` | Kiracı duyarlı belirteç kovası (token bucket). |

## 20 satırda Merhaba Dünya {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` ve `resp_text(...)`, `core.net.weft.response_ext` içinde yer alır
    // ve `Response.new(StatusCode.ok())` çağrısını sarmalar.
    resp_ok()
}

// Yol parametreleri `WeftRequest` üzerinden (`path_param`, `path_param_int`,
// `query_param`) veya `core.net.weft.handler` içindeki yardımcı çıkarıcılar
// aracılığıyla (`path_text`, `path_int`) okunur.
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind` `Result<Server<H>, Text>` döndürür — `serve` çağrısından önce açın.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Bir weft işleyicisinin döndürdüğü `Response` türü"}

`core/net/weft/mod.vr`, `core.net.http` modülünü yeniden dışa aktarır:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

Yanıtları ya `core.net.http.Response` oluşturucu yöntemleriyle — `StatusCode.ok()` ile `Response.new(status)`, `.status(code)`, `.body(bytes)`, `.header(name, value)` — ya da `core.net.weft.response_ext` serbest fonksiyonlarıyla (`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`) oluşturun. `Response` türünün kendi başına `Response.ok(...)` veya `Response.text(...)` statik oluşturucuları yoktur; bunu `core.net.h3.request` içinde `List<Byte>` alan ayrı bir HTTP/3 yanıt türü olan `H3Response.ok(body)` ile karıştırmayın.
:::

## DI, doğrulama ve hatalarla REST API {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig`, `SupervisorHandle.root` için parametre türüdür;
// `core.runtime.supervisor` modülünden içeri aktarın.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()` argüman almaz; gövdeyi `resp_with_body_text`
            // aracılığıyla ekleyin.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer`, `Router`'a değil `ServiceBuilder`'a aittir: yönlendirici
    // en içteki servistir ve oluşturucu onu sarmalar.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` somut gözetmen tanıtıcısıdır (ağacın tepesi için `root`,
    // bir alt ağaç için `new`).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## Beş ayırt edici yetenek {#five-distinguishing-capabilities}

Bu beş mimari temel taş tek bir sunucu çatısında bir araya gelir:

### 1. İyileştirme türleriyle tanımlı rotalar {#1-refinement-typed-routes}

`core.net.weft.refined_routes`, URL yakalama çıkarmasını `PathRefinement<T>`, fabrika oluşturucuları (`int_between`, `text_one_of`, `slug`) ve denetimli çıkarıcılarla (`refined_path_int`, `refined_path_text`) Verum'un iyileştirme türlerine bağlar:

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
    // Çıkarıldıktan sonra, `ValidApiVersion` ve `UserId` türlerine dayanan
    // alt akış kodu iyileştirme yüklemlerini statik olarak sağlar.
    serve_user(version, id).await
}
```

### 2. Etki-türlü ara katman yazılımı {#2-effect-typed-middleware}

Hesaplama özellikleri (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`) derleyici tarafından çıkarılır. `TracingLayer`, bileşim mantığında `Pure` olmalıdır — `wrap` içinde sessizce bir veritabanı çağrısı yapmak hesaplama özellikleri kümesine sızar ve derleme zamanında reddedilir.

### 3. İstek arena kiralamaları {#3-request-arena-leases}

`ArenaPool.acquire()` bir `ArenaLease` döndürür. Havuzun klonları aynı serbest liste ve sayaçları paylaşır. Kiralama kendi arenasını sahiplenir ve `arena_mut()` onu o kiralamanın ömrü boyunca ödünç alır.

Bir kiralamayı bırakmak kullanılan alanını sıfırlar ve neslini ilerletir. Serbest listede yer varsa bir sonraki istek o arenayı yeniden kullanabilir. Liste boşken edinme yapmak başka bir arena oluşturur ve `bursts_total()` sayacını artırır. Havuz, kiralamaları döndükçe fazla arenaları yok eder.

#### Sabit arabellek kiralamaları {#fixed-buffer-leases}

`BufferPool`, tek bir sabit, sıfırla ilklendirilmiş bayt tahsisine sahiptir. Yapılandırılmış yuva sayısı pozitif olmalıdır, her yuva en az 4096 bayt tutmalıdır ve toplam boyut `Int` içine sığmalıdır. Tüm yuvalar kiralandığında `acquire()` `Maybe.None` döndürür. Bir tanıtıcıyı bırakmak yuvasını yeniden kullanılabilir hale getirir.

Havuz, edinilen her yuva için tek bir doğrusal (`affine`) `BufferHandle` verir. Bir tanıtıcıyı başka bir bağlamaya atamak kiralamayı devreder. Yuvayı incelemek veya üzerine yazmak için onu ödünç alın. Sahibi kapsamdan çıktığında yuva yeniden kullanılabilir hale gelir.

`BufferHandle.slot()` tahsis içindeki bayt ofsetini ve uzunluğunu verir. `handle.write_at(data)`, girdi diliminden yuvanın başlangıcına kopyalar ve yuva uzunluğuna kadar kopyalanan bayt sayısını döndürür. Tanıtıcıya paylaşılan bir referans kabul eder. Çağırıcı kopyalamadan sonra girdiyi yeniden kullanabilir veya değiştirebilir. `build_iovecs()` artan ofset sırasıyla yuva başına bir tanımlayıcı döndürür. Bu tanımlayıcıları kullanan G/Ç etkin olduğu sürece havuzu canlı tutun. Linux'ta havuzu serbest bırakmadan önce sabit arabelleklerin kaydını aynı sürücüden silin.

### 4. Kök mimari olarak gözetim ağacı {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor`, tür güvenli bir `ChildSpec` API'si ile eksiksiz OTP stratejileri (OneForOne / OneForAll / RestForOne) sunar. BEAM ekosistemi dışında çoğu sunucu çatısı el ile panik kurtarmaya dayanır (örneğin Rust'ta Tokio'nun `JoinError::Panic` yapısı; Verum'un kendi varyantı `JoinError.Panicked`'dır).

### 5. Yuva kapsamlı bağlantılar {#5-nursery-scoped-connections}

Bir bağlantı bir `core.async.nursery` yapısıdır. İlgili tüm görevler (okuyucu, yazıcı, kalp atışı, akış başına çoğullama) onun alt öğeleridir. İptal ağacı, ayrılmış görevlerin bağlantıdan daha uzun yaşamasını yapısal olarak önler.

## Başarım hedefleri {#performance-targets}

| İş yükü | Hedef |
|---|---|
| Düz metin RPS (1 çekirdek, 1 bağlantı) | >= 180k RPS |
| Düz metin RPS (56 çekirdek, 5000 bağlantı) | >= 20 M RPS |
| Yankı TCP gecikmesi p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 el sıkışması (soğuk) | <= 2.5 ms |
| TLS 1.3 devam ettirme (0-RTT) | <= 500 us |
| HTTP/2 çoğullama (1000 akış) | >= 1.5 M req/s |
| WebSocket dağıtımı (100k abone, 1 ileti/sn) | <= 50 ms p99 uçtan uca |
| Boşta bağlantı başına bellek | <= 8 KB |
| 1M istek/sn altında kesintisiz yeniden başlatma | 0 kayıp |

## Uyumluluk durumu {#conformance-status}

Kapsam, API ve arka uca göre
[ağ doğrulama kılavuzu](/tr/docs/verification/networking) ve
[uyumluluk envanteri](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md) içinde kaydedilir.
Weft, QUIC, TLS ve HTTP protokol paketlerinin farklı açık yolları vardır; tek bir çatı geçiş yüzdesi bu farklılıkları gizlerdi. Bu sayfadaki örnekleri değerlendirirken yukarıdaki dinleyici ve kapatma sınırlamalarını göz önünde bulundurun.

## Katman 0 yorumlayıcı ağ iletişimi {#tier-0-interpreter-networking}

Yorumlayıcı, `__tcp_*_raw` ve `__udp_*_raw` temel öğelerini iş parçacığına yerel sentetik dosya tanımlayıcısı kayıt defterinde saklanan işletim sistemi soketleriyle uygular. Bir betik bu içsel (intrinsic) işlevler aracılığıyla bir kapıya bağlanıp trafik sunabilir:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

Tam Weft yığını — `core/net/tcp.vr` ve io-engine eşzamanlı olmayan katmanı üzerinden — AOT derlemesiyle yürütülür; Katman 0 sistem çağrısı öykünmesi (`syscall_raw` üzerinden `accept4`, `read`, `write`) kullanılamaz.

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Yönlendirici](./router)
- [`stdlib/net/quic/`](/tr/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/tr/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/tr/docs/stdlib/http2)
- [`stdlib/net/http3/`](/tr/docs/stdlib/net/http3/)
