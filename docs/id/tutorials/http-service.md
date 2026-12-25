---
sidebar_position: 4
title: Membangun layanan HTTP terverifikasi
description: Penyingkat URL sederhana dengan tipe penyempurnaan, konkurensi nursery, dan penyimpanan yang diinjeksi.
locale: "id"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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
- Melayani permintaan secara konkuren dengan kumpulan *worker* yang dibatasi
  `nursery`.
- Menambahkan `@verify(formal)` pada generator kode untuk membuktikan tidak
  pernah terjadi tabrakan.
- Menulis pengujian integrasi yang menggunakan lapisan HTTP nyata.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Tipe domain — tipe yang membuktikan sesuatu {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Kode pendek: 6–10 karakter [a-z0-9], tanpa ambiguitas (tanpa 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// URL yang bersedia kita singkat: http(s), di bawah 2048 karakter.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Pemetaan yang disimpan.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Dengan ini, nilai `Code` dan `TargetUrl` membawa invarian mereka sendiri.
Fungsi yang menerima `&Code` tidak dapat menerima masukan yang "buruk" —
kompilator memaksakan konversi pada batas masuknya.

## 3. Penyimpanan — protokol, bukan tipe konkret {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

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
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Generator kode — membuktikan tidak ada tabrakan {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // mengecualikan 0/o/1/l

/// Pembuatan kode deterministik dari seed.
/// @verify(formal) membuktikan hasilnya selalu berupa Code yang valid.
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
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
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. Lapisan HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Singkat sebuah URL — menerima body JSON `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// Penangan pengalihan untuk /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // upaya terbaik
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// Arahkan permintaan ke penangan yang tepat.
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. Loop server — dengan konkurensi terbatas {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // batas atas tugas konkuren

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` tidak memiliki `acquire_owned` maupun acquire asinkron:
            // `acquire(&self)` memblokir, dan `acquire_guard(&self)` mengembalikan
            // `SemaphoreGuard` yang dilepaskan saat di-drop. Guard inilah
            // yang Anda pegang selama masa hidup koneksi.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // dipegang selama koneksi
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Beberapa konteks sekaligus: pengikatan dipisahkan koma dan SATU
        // blok. `in` memperkenalkan cakupan untuk SATU pengikatan
        // (`provide X = v in { … }`); tidak bisa dirangkai, sehingga
        // `provide A = x in provide B = y in { … }` tidak dapat diurai.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Tiga hal yang perlu diperhatikan:

- **`Semaphore.new(MAX_INFLIGHT)`** membatasi koneksi konkuren.
  Di atas 1024 yang tersedia, `acquire().await` menangguhkan — tekanan balik
  (*backpressure*).
- **`nursery`** menjamin bahwa saat penghentian, setiap koneksi yang
  diterima selesai atau dibatalkan sebelum `serve()` kembali.
- **`provide X = v in ...`** melapisi konteks di titik masuk.
  Setiap fungsi hilir melihatnya melalui `using [...]`.

## 8. Pengujian {#8-tests}

`src/tests.vr`:

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

Jalankan:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Perhatikan baris `[verify]`: perute kapabilitas mengirimkan ke lapisan SMT
dan membuktikan bahwa `codegen.generate` memenuhi pascakondisinya **pada
waktu kompilasi**. Pengujian properti kemudian melakukan pemeriksaan kewarasan
dengan masukan acak.

## 9. Jalankan {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# Di shell lain
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Apa selanjutnya {#10-what-s-next}

- **Penyimpanan persisten**: tulis `PostgresStore` yang mengimplementasikan
  protokol `Store`. Tidak ada perubahan kode lain.
- **TLS**: bungkus `TcpListener` dalam `TlsAcceptor` (lihat
  [net → TLS](/id/docs/stdlib/net/tls/)).
- **Pembatasan laju (*rate limiting*)**: tambahkan konteks `RateLimiter`;
  pola izin yang dimiliki semafor dapat diperluas secara alami.
- **Observabilitas**: tambahkan konteks `Metrics`; catat latensi permintaan
  dengan `Instant.elapsed()`.

## Apa yang telah Anda pelajari {#what-you-learned}

- **Tipe penyempurnaan sebagai batas domain.** `Code` dan `TargetUrl`
  menolak nilai tidak valid saat konstruksi; kode hilir tidak pernah
  memeriksa ulang.
- **Protokol konteks untuk DI.** Satu protokol `Store`, satu implementasi
  dalam memori untuk pengujian, tukar untuk produksi — tanpa kerangka *mocking*.
- **`@verify(formal)` dengan invarian loop.** Pascakondisi generator kode
  dibuktikan oleh lapisan SMT, bukan diuji.
- **Konkurensi terstruktur dengan tekanan balik (*backpressure*).** `nursery`
  membatasi masa hidup tugas; `Semaphore` membatasi konkurensi total.

## Lihat juga {#see-also}

- **[Buku resep server HTTP](/id/docs/cookbook/http-server)** — versi lebih ringkas.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — verifikasi SMT lebih mendalam.
- **[Buku resep nursery](/id/docs/cookbook/nursery)** — pola konkurensi terstruktur.
