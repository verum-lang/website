---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Melakukan polling layanan Weft untuk kesiapan, mengirim permintaan dengan Permit afin, menyusun lapisan middleware peminjam, dan menerapkan batas waktu per permintaan."
status: partial
status_detail: "core-tests/net/weft/service lulus di bawah interpreter, mencakup konstruksi ServiceBuilder, Identity, Layer.wrap, dan TimeoutLayer; pengiriman tipe terkait generik ServiceBuilder.layer dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/id/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` mendefinisikan protokol pemrosesan permintaan Weft
yang dapat dikomposisikan (`Service<Req, Resp>` dan `Layer<Inner>`), token
kesiapan afin (`Permit`), dan penyusun middleware fasih
(`ServiceBuilder<S>`). `core.net.weft.timeout` membangun penegakan tenggat
waktu per permintaan (`TimeoutLayer`) di atas `Layer`.

## Mulai cepat {#quick-start}

Bangun `Identity`, `TimeoutLayer` per permintaan, dan `ServiceBuilder`:

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` dan `Permit` afin {#service-and-affine-permit}

`Service<Req, Resp>` memisahkan polling tekanan balik (`poll_ready`) dari
eksekusi permintaan (`call`):

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Kode aplikasi sebaiknya memperoleh `Permit<S, Req, Resp>` afin melalui
`ready(&mut service).await?` alih-alih memanggil `poll_ready` dan `call`
secara manual. Aturan tipe afin secara statis menjamin setiap pemberian
kesiapan mengizinkan paling banyak satu `permit.dispatch(req).await`.

| Hasil dari `poll_ready` | Perilaku `ready(&mut svc)` |
| --- | --- |
| `Poll.Pending` | Menangguhkan hingga waker terdaftar memberi tahu lalu melakukan polling lagi |
| `Poll.Ready(Result.Ok(()))` | Selesai dengan `Result.Ok(permit)` yang mengizinkan satu `dispatch` |
| `Poll.Ready(Result.Err(error))` | Selesai dengan `Result.Err(error)` |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` dan `PollReadyFuture` bersifat `affine`; mengonsumsi `permit` di `dispatch` melepaskan peminjaman `&mut S` sehingga izin baru dapat diminta sesudahnya.
- Melakukan polling `PollReadyFuture` setelah sebelumnya mengembalikan `Poll.Ready` mengalami panik.

## `Layer<Inner>`, `ServiceBuilder<S>`, dan `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

Aturan komposisi kunci:

- **`ServiceBuilder.layer` meminjam `&L`**: teruskan `&layer` alih-alih memindahkan `layer` berdasarkan nilai. Jika `Layer` kustom mengembalikan pembungkus yang meminjam `&self`, pemanggil harus menjaga lapisan tersebut tetap hidup selama masa hidup layanan yang dibangun. Lapisan standar menghasilkan pembungkus `'static` yang dimiliki: lapisan berkeadaan (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, serta `CircuitBreakerLayer` dan `RetryLayer` di `core.net.proxy`) mengklon pegangan `Shared<...>` internal (dengan `RetryLayer` mengklon anggaran percobaan ulang opsionalnya saat dikonfigurasi), sementara `TimeoutLayer` menyalin `Duration`-nya dan membungkus `inner` dalam `Shared.new(inner)` di dalam `wrap`.
- **Pembungkusan dari dalam ke luar**: `.layer(&a).layer(&b)` membungkus `inner` dengan `a` terlebih dahulu lalu membungkus hasil tersebut dengan `b`, sehingga `b` berjalan lebih dulu pada permintaan masuk dan `a` berjalan lebih dekat ke handler terdalam.
- **`Identity.new()`**: meneruskan layanan dalam tanpa perubahan, berguna untuk tumpukan middleware bersyarat.

### Contoh lapisan peminjam {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## Contoh server lengkap: menyusun middleware dengan `TimeoutLayer` {#worked-server-example-composing-middleware-with-timeoutlayer}

Contoh ini membungkus `Router` dalam `RateLimitLayer`, `TimeoutLayer`, dan
`LoadShedLayer`, lalu mengikatnya dengan `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // Urutan masuk: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Tenggat waktu per permintaan (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)`, dan
`TimeoutLayer.new(duration)` membungkus `Handler` mana pun dalam
`TimeoutHandler<H>` (menyimpan handler dalam di `Shared<H>`).

- Setiap permintaan menerima tenggat waktu segar; durasi non-positif langsung mengembalikan `WeftError.Timeout` sebelum pengiriman. Durasi positif dibulatkan ke atas ke milidetik penuh berikutnya bila perlu.
- Handler yang mengembalikan `WeftError` (seperti `WeftError.BadRequest`) mempertahankan galatnya melalui `IntoResponse.into_route_result`. Galat kustom dirender melalui implementasi `IntoResponse`-nya (misalnya, mempertahankan HTTP 422). Tenggat waktu yang habis mengembalikan `WeftError.Timeout` (HTTP 504).
- Di bawah interpreter, lapisan batas waktu menunggu tugas permintaan dan anak-anaknya selesai; titik penangguhan mengamati interupsi, sementara kode pemblokiran yang tidak menyerahkan kendali dapat memperpanjang penantian. Penurunan native untuk tugas batas waktu generik saat ini belum tersedia.

## Lihat juga {#see-also}

- [Handler & ekstraktor FromRequest](./handler)
- [Router](./router)
- [Tekanan balik & pelepasan beban](./backpressure)
- [Model galat](./error)
