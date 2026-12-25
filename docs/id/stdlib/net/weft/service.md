---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Melakukan polling layanan Weft untuk kesiapan, mengirimkan permintaan dengan izin, dan menyusun lapisan peminjaman.
locale: "id"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/id/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Sebuah `Service<Req, Resp>` menangani permintaan bertipe `Req` dan mengembalikan `Result<Resp, Self.Error>`. Pengimplementasi menyediakan `poll_ready` dan `call`. Kode aplikasi dapat menggunakan `ready` dan `Permit.dispatch` untuk menunggu kapasitas sebelum setiap panggilan.

## Menunggu kesiapan dan mengirim {#wait-for-readiness-and-dispatch}

| Hasil dari `poll_ready` | Apa yang dilakukan `ready` |
| --- | --- |
| `Poll.Pending` | Menunggu waker dan melakukan polling layanan lagi. |
| `Poll.Ready(Result.Ok(()))` | Mengembalikan izin untuk satu permintaan. |
| `Poll.Ready(Result.Err(error))` | Mengembalikan kesalahan tersebut dan menyelesaikan future. |

Layanan yang mengembalikan `Poll.Pending` mengatur kebangkitan (wake) ketika polling lain dapat membuat kemajuan. Contoh ini menjadwalkan percobaan ulang segera pada polling pertamanya. Layanan berbasis antrean dapat menyimpan waker hingga ruang tersedia.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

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

`Permit` dan `PollReadyFuture` adalah tipe `affine`, dan `dispatch` mengonsumsi izinnya. Selesaikan penggunaan izin tersebut sebelum meminta izin lain dari layanan yang sama. Kompiler menolak pengiriman kedua melalui izin yang sudah dipindahkan. Pemanggil juga harus menjaga akses eksklusif di seluruh ekspresi `await` terpisah. Melakukan polling ulang pada future kesiapan yang telah selesai akan memicu panik.

## Membungkus layanan dengan lapisan {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` mengambil kepemilikan nilai dalam. Metode `layer`-nya menerima `self` dan argumen lapisan bertipe `&L`, di mana `L: Layer<S>`. Metode ini memanggil `layer.wrap(inner)` dan mengembalikan `ServiceBuilder<L.Wrapped>`. Setiap panggilan berturut-turut membungkus hasil sebelumnya. `build()` mengembalikan nilai akhir.

Sebuah lapisan dapat mengembalikan referensi ke statusnya sendiri. Pemanggil harus menjaga lapisan tersebut tetap hidup selama hasilnya masih digunakan.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` menyediakan lapisan yang `wrap`-nya mengembalikan nilai dalam tanpa perubahan.

## Menetapkan tenggat permintaan {#set-a-request-deadline}

Gunakan `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)`, atau `TimeoutLayer.new(duration)` dari `core.net.weft.timeout` bersama `Handler`. Teruskan lapisan berdasarkan referensi ke `ServiceBuilder.layer` dan panggil `build()` untuk memperoleh `TimeoutHandler` (yang membungkus handler dalam di `Shared<H>`). Setiap permintaan mendapatkan tenggat baru. Anggaran nonpositif mengembalikan `WeftError.Timeout` sebelum pengiriman. Durasi positif dibulatkan ke atas ke milidetik penuh berikutnya bila diperlukan.

Respons handler yang berhasil mempertahankan status dan badannya. Handler yang mengembalikan `WeftError.BadRequest` mempertahankan pesannya karena `IntoResponse.into_route_result` milik `WeftError` mempertahankan kesalahan kerangka kerja sebagai `Result.Err`. Kesalahan kustom menggunakan implementasi `IntoResponse`-nya, sehingga respons dengan status 422 mempertahankan status tersebut. Permintaan yang kedaluwarsa mengembalikan `WeftError.Timeout`, yang dipetakan ke HTTP 504.

Interpreter menunggu tugas permintaan dan anak-anaknya selesai. Titik penangguhan dapat menginterupsi handler yang tertunda. Kode pemblokir, atau handler yang menangkap interupsi, dapat memperpanjang waktu tunggu. Penurunan (lowering) native dari tugas permintaan generik tidak tersedia.

## Dokumentasi terkait {#related-documentation}

- Penanganan permintaan Weft dan ekstraktor. [Handler](./handler)
- Pencocokan dan pengiriman rute. [Router](./router)
