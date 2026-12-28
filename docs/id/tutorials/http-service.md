---
sidebar_position: 4
title: Membangun layanan HTTP terverifikasi
description: Penyingkat URL sederhana dengan tipe penyempurnaan, konkurensi nursery, dan penyimpanan yang diinjeksi.
locale: "id"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/id/docs/tutorials/http-service"
---

# Membangun layanan HTTP terverifikasi {#build-a-verified-http-service}

**Waktu: 60 menit. Prasyarat: [Hello, World](/id/docs/getting-started/hello-world),
[Resep server HTTP](/id/docs/cookbook/http-server), [Pola penyempurnaan](/id/docs/cookbook/refinements).**

:::caution{title="Cakupan backend"}

Flag pengurasan atomik bersama tercakup oleh pemeriksaan *receiver*
interpreter dan natif. Hal ini tidak membuktikan keseluruhan siklus hidup
server. Penanganan permintaan, batas waktu (*timeout*), pembatalan, dan
pembersihan sumber daya perlu diperiksa melalui *backend* yang dipilih;
pembersihan *guard* natif masih belum lengkap. Lihat
[Listener](/id/docs/stdlib/net/weft/listener) dan
[cakupan backend async](/id/docs/stdlib/async).

:::

Kita akan membangun `shortl` — sebuah penyingkat URL. Layanan ini menerima
URL melalui POST, menyimpannya di bawah kode pendek, dan mengarahkan
pengunjung `/s/<code>` ke URL aslinya. Dalam prosesnya kita akan:

- Memodelkan domain dengan tipe penyempurnaan (bukan string biasa).
- Menyuntikkan penyimpanan melalui sistem konteks agar pengujian dapat
  menukarnya dengan *mock*.
- Melayani permintaan secara konkuren dengan konkurensi koneksi terbatas
  dan *graceful shutdown* yang dikelola `nursery`.
- Menambahkan `@verify(formal)` pada generator kode untuk membuktikan
  setiap kode yang dihasilkan memenuhi invarian-invariannya.
- Menulis pengujian di bawah `tests/` yang melatih penyimpanan dan penangan HTTP.

## 1. Kerangka proyek {#1-scaffold}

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
# Semua modul yang digunakan di sini sudah tersedia di `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipe domain — tipe yang membuktikan sesuatu {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Kode pendek: 6–10 karakter [a-z0-9], mengecualikan 0/o/1/l yang ambigu.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// URL yang bersedia kita singkat: http(s), di bawah 2048 byte.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Pemetaan yang disimpan.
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

Dengan penyempurnaan ini, nilai `Code` dan `TargetUrl` membawa invarian
mereka sendiri. `Text.matches` adalah iterator *substring* biasa, sehingga
pemeriksaan *regex* menggunakan `Regex.is_match` (baik melalui `rx#"..."`
atau `Regex.new`). Fungsi yang menerima `&Code` tidak dapat menerima masukan
yang belum diperiksa — validasi terjadi satu kali pada batas masuknya.

## 3. Penyimpanan — protokol, bukan tipe konkret {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Penyimpanan untuk penyingkat URL — abstrak agar kita dapat menukar
/// implementasinya (dalam memori / Postgres / Redis) tanpa menyentuh
/// lapisan layanan.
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

## 4. Generator kode — membuktikan validitas {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // mengecualikan 0/o/1/l

/// Pembuatan kode deterministik dari seed.
/// @verify(formal) membuktikan hasilnya selalu berupa Code yang valid.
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
    out      // kompilator: out adalah Code yang valid sesuai invarian
}
```

Klausa `invariant` memungkinkan *solver* SMT membuktikan pascakondisi.
Masing-masing menangkap fakta yang berlaku pada setiap iterasi loop;
digabungkan dengan kondisi keluar, keduanya menyiratkan `result.len() == length`
serta predikat *regex*-nya.

## 5. Penyimpanan dalam memori (untuk pengujian dan pengembangan lokal) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` bersifat sinkron; pertahankan cakupan kunci
        // tetap singkat dan jangan pernah menahan guard melintasi `.await`.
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

## 6. Lapisan HTTP {#6-the-http-layer}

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

/// Singkat sebuah URL — menerima body JSON `{"target": "..."}`.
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

    // Bangun JSON dinamis dengan `JsonValue` + `stringify` (literal bertag `json#`
    // memancarkan templat verbatim dan tidak melakukan interpolasi `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Penangan pengalihan untuk /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // upaya terbaik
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

/// Arahkan permintaan Weft ke penangan yang sesuai.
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

/// Adaptor `Handler` Weft yang mendelegasikan ke `route`.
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

## 7. Loop server — dengan konkurensi terbatas {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // batas atas koneksi konkuren

/// Penyedia `Clock` produksi yang didukung oleh `Instant`, `SystemTime`, dan `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` bersifat sinkron; gunakan `Time.sleep` alih-alih future
        // `core.async.timer.sleep` yang dievaluasi secara malas.
        Time.sleep(duration);
    }
}

/// Penyedia `Logger` stdout minimal untuk `core.context.standard.Logger`.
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
        // Pantau Ctrl+C dan picu penghentian server.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Jalankan loop accept dan dispatch HTTP/1.1 hingga dibatalkan.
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
        // `provide` multi-konteks: pengikatan yang dipisahkan koma berbagi satu blok.
        // (`in` memperkenalkan cakupan untuk satu pengikatan saja.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tiga hal yang perlu diperhatikan:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** membatasi koneksi
  *in-flight* konkuren melalui `ConnectionLimiter` milik Weft (untuk loop
  sinkron kustom di atas `TcpListener.bind` — yang bersifat sinkron —
  `core.sync.Semaphore.acquire_guard()` menyediakan izin RAII pemblokiran).
- **`nursery`** memastikan tugas pemantau sinyal dan loop server berbagi
  masa hidup yang terbatas sehingga penghentian menguras koneksi dengan rapi
  sebelum `serve()` kembali.
- **`provide A = x, B = y { ... }`** mengikat beberapa konteks untuk satu
  cakupan leksikal; setiap fungsi hilir mendeklarasikan apa yang dibutuhkannya
  melalui `using [...]`.

## 8. Pengujian {#8-tests}

`verum test` menemukan fungsi `@test` dan `@property` tingkat atas di dalam
berkas di bawah `tests/`. Letakkan pengujian di `tests/shortl_test.vr`:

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

Jalankan pengujian dan verifikasi formal:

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

`verum verify` mengirimkan `codegen.generate` ke *solver* SMT dan
membuktikan pascakondisinya **pada waktu kompilasi**. `verum test` kemudian
menjalankan pengujian unit dan properti (bawaan 256 kasus yang dihasilkan per
`@property`).

## 9. Jalankan {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# Di shell lain
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Apa selanjutnya {#10-what-s-next}

- **Penyimpanan persisten**: tulis `PostgresStore` yang mengimplementasikan
  protokol `Store`. Tidak ada perubahan kode lain.
- **TLS**: teruskan `TlsConfig.server()` ke `server.serve_tls(tls)` (lihat
  [net → TLS](/id/docs/stdlib/net/tls/)).
- **Pembatasan laju (*rate limiting*)**: tambahkan konteks `RateLimiter` atau
  batas per-IP melalui `ListenerConfig.with_per_ip_max`.
- **Observabilitas**: bungkus `ShortlHandler` dalam `MetricsLayer` dari
  `core.net.weft.metrics` untuk mencatat jumlah permintaan dan histogram
  latensi.

## Apa yang telah Anda pelajari {#what-you-learned}

- **Tipe penyempurnaan sebagai batas domain.** `Code` dan `TargetUrl`
  menolak nilai tidak valid saat konstruksi; kode hilir tidak pernah
  memeriksa ulang.
- **Protokol konteks untuk DI.** Satu protokol `Store`, satu implementasi
  dalam memori untuk pengujian, tukar untuk produksi — tanpa kerangka *mocking*.
- **`@verify(formal)` dengan invarian loop.** Pascakondisi generator kode
  dibuktikan oleh `verum verify`, bukan sekadar diuji.
- **Konkurensi terstruktur dengan beban terbatas.** `WeftApp` membatasi
  koneksi *in-flight* dan `nursery` membatasi cakupan *graceful shutdown*.

## Lihat juga {#see-also}

- **[Buku resep server HTTP](/id/docs/cookbook/http-server)** — versi lebih ringkas.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — verifikasi SMT lebih mendalam.
- **[Buku resep nursery](/id/docs/cookbook/nursery)** — pola konkurensi terstruktur.
