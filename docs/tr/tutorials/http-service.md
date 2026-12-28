---
sidebar_position: 4
title: Doğrulanmış bir HTTP servisi geliştirme
description: İyileştirme türleri, nursery eşzamanlılığı ve enjekte edilmiş depolama ile küçük bir URL kısaltıcı.
locale: "tr"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/tr/docs/tutorials/http-service"
---

# Doğrulanmış bir HTTP servisi geliştirme {#build-a-verified-http-service}

**Süre: 60 dakika. Önkoşullar: [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
[HTTP sunucu tarifi](/tr/docs/cookbook/http-server), [İyileştirme desenleri](/tr/docs/cookbook/refinements).**

:::caution{title="Arka uç kapsamı"}

Paylaşılan atomik drenaj bayrağı yorumlayıcı ve yerel alıcı denetimleriyle
kapsanmaktadır. Bu, tüm sunucu yaşam döngüsünü güvence altına almaz. İstek
işleme, zaman aşımları, iptal ve kaynak temizliği seçilen arka uç üzerinden
denetlenmelidir; yerel koruyucu (guard) temizliği henüz tamamlanmamıştır. Bkz.
[Dinleyici](/tr/docs/stdlib/net/weft/listener) ve
[eşzamansız arka uç kapsamı](/tr/docs/stdlib/async).

:::

Bir URL kısaltıcı olan `shortl` uygulamasını geliştireceğiz. POST yoluyla bir
URL kabul eder, onu kısa bir kod altında saklar ve `/s/<code>` ziyaretçilerini
özgün adrese yönlendirir. Bu süreçte şunları yapacağız:

- Alanı (ham dizgiler yerine) iyileştirme türleriyle modellemek.
- Testlerin bir taklit (mock) ile değiştirebilmesi için depoyu bağlam sistemi
  aracılığıyla enjekte etmek.
- Sınırlı bağlantı eşzamanlılığı ve `nursery` tarafından yönetilen düzgün
  kapatma ile istekleri eşzamanlı olarak sunmak.
- Üretilen her kodun kendi değişmezlerini sağladığını kanıtlamak için kod
  üreticisine `@verify(formal)` eklemek.
- `tests/` altında depoyu ve HTTP işleyicilerini sınayan testler yazmak.

## 1. İskelet oluşturma {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Burada kullanılan tüm modüller `core` içinde gelir.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Alan türleri — bir şeyler kanıtlayan türler {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Kısa bir kod: belirsizlik yaratan 0/o/1/l hariç [a-z0-9] kümesinden 6–10 karakter.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Kısaltmaya istekli olduğumuz bir URL: http(s), 2048 baytın altında.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Saklanan eşleme.
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

Bu iyileştirmelerle birlikte `Code` ve `TargetUrl` değerleri kendi
değişmezlerini taşır. `Text.matches` düz bir alt dize yineleyicisidir; bu
nedenle düzenli ifade denetimleri `Regex.is_match` kullanır (`rx#"..."` veya
`Regex.new` aracılığıyla). `&Code` kabul eden bir işlev denetlenmemiş girdi
alamaz — doğrulama sınırda bir kez gerçekleşir.

## 3. Depo — somut bir tür değil, bir protokol {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// URL kısaltıcı için depolama — servis katmanına dokunmadan uygulamayı
/// (bellek içi / Postgres / Redis) değiştirebilmemiz için soyut.
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Kod üreteci — geçerliliği kanıtlayın {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 0/o/1/l hariç

/// Tohumdan belirlenimci kod üretimi.
/// @verify(formal) sonucun her zaman geçerli bir Code olduğunu kanıtlar.
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // derleyici: değişmezlere göre out geçerli bir Code değeridir
}
```

`invariant` yan tümceleri, SMT çözücüsünün sonkoşulları kanıtlamasını
sağlayan şeydir. Her biri, her döngü yinelemesinde geçerli olan bir gerçeği
yakalar; çıkış koşuluyla birleştiğinde `result.len() == length` ve düzenli
ifade yüklemini ima ederler.

## 5. Bellek içi bir depo (testler ve yerel geliştirme için) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

```verum
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` eşzamanlıdır (senkron); kilit kapsamını
        // kısa tutun ve bir `.await` boyunca asla bir koruyucu tutmayın.
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. HTTP katmanı {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// Bir URL'yi kısalt — `{"target": "..."}` JSON gövdesini kabul eder.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // Dinamik JSON'u `JsonValue` + `stringify` ile oluşturun (`json#` etiketli
    // değişmezi kelimesi kelimesine bir şablon yayar ve `${...}` ara değerlemesi yapmaz).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// /s/:code için yönlendirme işleyicisi
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // en iyi çaba (best-effort)
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// Bir Weft isteğini eşleşen işleyiciye yönlendir.
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// `route` işlevine devreden Weft `Handler` bağdaştırıcısı.
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. Sunucu döngüsü — sınırlı eşzamanlılıkla {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // eşzamanlı bağlantılar için üst sınır

/// `Instant`, `SystemTime` ve `Time.sleep` ile desteklenen üretim `Clock` sağlayıcısı.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` senkrondur; tembel `core.async.timer.sleep` future'ı
        // yerine `Time.sleep` kullanın.
        Time.sleep(duration);
    }
}

/// `core.context.standard.Logger` için en küçük stdout `Logger` sağlayıcısı.
public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // Ctrl+C sinyali için izle ve sunucu kapatmasını tetikle.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // İptal edilene kadar HTTP/1.1 kabul ve dağıtım döngüsünü çalıştır.
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Çoklu bağlam `provide`: virgülle ayrılmış bağlamalar tek bir bloğu paylaşır.
        // (`in` yalnızca tek bir bağlama için kapsam açar.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Dikkat edilmesi gereken üç nokta:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`**, Weft'in
  `ConnectionLimiter` bileşeni üzerinden eşzamanlı uçuş hâlindeki
  bağlantıları sınırlar (eşzamanlı olan `TcpListener.bind` üzerindeki özel
  senkron döngüler için `core.sync.Semaphore.acquire_guard()` engelleyici
  bir RAII izni sağlar).
- **`nursery`**, sinyal izleyici görevin ve sunucu döngüsünün sınırlı bir
  yaşam süresini paylaşmasını sağlar; böylece `serve()` dönmeden önce
  kapatma işlemi temiz biçimde drenaj yapar.
- **`provide A = x, B = y { ... }`**, tek bir sözlüksel kapsam için birden
  fazla bağlam bağlar; her aşağı yönlü işlev gereksinimlerini `using [...]`
  ile bildirir.

## 8. Testler {#8-tests}

`verum test`, `tests/` altındaki dosyalarda üst düzey `@test` ve `@property`
işlevlerini keşfeder. Testleri `tests/shortl_test.vr` içine koyun:

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

Testleri ve biçimsel doğrulamayı çalıştırın:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify`, `codegen.generate` işlevini SMT çözücüsüne sevk eder ve
sonkoşullarını **derleme zamanında** kanıtlar. `verum test` ardından birim
ve özellik testlerini çalıştırır (`@property` başına varsayılan 256 üretilmiş
durum).

## 9. Çalıştırma {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# Başka bir kabukta
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Sırada ne var {#10-what-s-next}

- **Kalıcı depo**: `Store` protokolünü uygulayan bir `PostgresStore` yazın.
  Başka hiçbir kod değişmez.
- **TLS**: `server.serve_tls(tls)` işlevine bir `TlsConfig.server()` geçirin
  (bkz. [net → TLS](/tr/docs/stdlib/net/tls/)).
- **Hız sınırlama**: `ListenerConfig.with_per_ip_max` aracılığıyla bir
  `RateLimiter` bağlamı veya IP başına sınırlar ekleyin.
- **Gözlemlenebilirlik**: İstek sayılarını ve gecikme histogramlarını
  kaydetmek için `ShortlHandler` işleyicisini `core.net.weft.metrics`
  modülünden `MetricsLayer` ile sarmalayın.

## Neler öğrendiniz {#what-you-learned}

- **Alan sınırları olarak iyileştirme türleri.** `Code` ve `TargetUrl`
  geçersiz değerleri oluşturma anında reddeder; aşağı yönlü kod asla yeniden
  denetlemez.
- **DI için bağlam protokolleri.** Tek bir `Store` protokolü, testler için
  bellek içi bir uygulama, üretim için değiştirilebilir — taklit çerçevesi
  yoktur.
- **Döngü değişmezleriyle `@verify(formal)`.** Kod üretecinin sonkoşulu
  yalnızca test edilmez, `verum verify` tarafından da kanıtlanır.
- **Sınırlı yük ile yapılandırılmış eşzamanlılık.** `WeftApp` uçuş
  hâlindeki bağlantıları sınırlar ve `nursery` düzgün kapatmanın kapsamını
  belirler.

## Ayrıca bkz. {#see-also}

- **[HTTP sunucu tarif kitabı](/tr/docs/cookbook/http-server)** — daha küçük bir sürüm.
- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)**
  — daha derin SMT doğrulaması.
- **[Nursery tarif kitabı](/tr/docs/cookbook/nursery)** — yapılandırılmış eşzamanlılık desenleri.
