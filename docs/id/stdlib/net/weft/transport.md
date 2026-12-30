---
sidebar_position: 9
title: "Transport — protokol dupleks-bita"
description: "WeftTransport — protokol dupleks-bita abstrak di atas List<Byte> dengan pembacaan sadar-pembatalan, tenggat fase, dan implementasi konkret TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport lulus di bawah interpreter, mencakup read_deadline, semantik batas read_deadline_elapsed, dan pemformatan WeftReadError; I/O WeftTransport soket langsung dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/id/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Penghubung yang memungkinkan pipeline koneksi HTTP/1.1 bekerja secara seragam
di atas TCP biasa, TCP terbungkus TLS, dan pembawa dupleks-bita lainnya.

Sumber: `core/net/weft/transport.vr`.

## Mulai cepat {#quick-start}

Hitung tenggat waktu fase opsional dengan `read_deadline` dan periksa apakah tenggat tersebut telah terlewati terhadap `Instant.now()`:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — protokol dupleks-bita {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Alamat peer untuk pencatatan log, pelacakan, dan daftar akses.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Lakukan satu upaya pembacaan non-pemblokiran. Pending membiarkan `buf`
    /// tidak berubah dan meminta polling lain sehingga pembatalan dan tenggat waktu
    /// tetap dapat diamati di antara upaya.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Pembacaan yang dapat dibatalkan. Result luar adalah saluran pembatalan;
    /// Result dalam adalah hasil pembacaan normal. Pipeline koneksi
    /// menggerakkan ini sehingga token penutupan pendengar dapat
    /// menjangkau pembacaan yang tersedia dalam waktu terbatas.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Lakukan satu upaya penulisan dan laporkan jumlah bita yang diterima.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Ambil kepemilikan bingkai dan kembalikan keberhasilan setelah semua bita tertulis.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Tutup-setengah arah penulisan. No-op diizinkan untuk transpor
    /// tanpa penutupan yang bermakna (loopback vsock, tiruan dalam-memori).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Pengimplementasi **harus** sadar-pembatalan pada `read_cancellable` —
inilah yang memungkinkan token penutupan pendengar menjangkau pembacaan
yang tersedia dalam waktu terbatas.

`write_async` dan `write_frame` **boleh** mengabaikan pembatalan — respons harus
menyelesaikan penulisan setelah dimulai. Fase penghentian keras (*hard-stop*)
pada penutupan halus (*graceful shutdown*) adalah katup pengaman untuk penulisan
yang macet.

## Tenggat fase dan `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Bersama `WeftTransport`, `core.net.weft.transport` menyediakan primitif
polling sadar-tenggat yang dapat dibatalkan secara eksplisit:

```verum
// Mengimplementasikan `Display` dan `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Keempat bidang bersifat privat; konstruksi melalui `read_until(...)`.
// Mengimplementasikan `Future<Output = Result<Int, WeftReadError>>`.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` mengonversi anggaran milidetik positif menjadi `Instant`
monotonik absolut (`0` atau nilai negatif mengembalikan `Maybe.None`, yang
menonaktifkan anggaran). Mengonstruksi `WeftReadFuture` melalui `read_until`
tidak melakukan I/O. Pada setiap `poll`, ia memeriksa `token.throw_if_cancelled()`
terlebih dahulu, kemudian `read_deadline_elapsed(deadline, Instant.now())`,
dan barulah memanggil `poll_transport_read` — sehingga pembatalan diprioritaskan
jika bertepatan dengan kesiapan atau habisnya tenggat waktu.
`transport_read_cancellable` mengadaptasi `read_until` dengan `Maybe.None` ke
bentuk `Result<Result<Int, IoError>, CancellationError>` bersarang.

## Implementasi `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Mendefinisikan protokol secara terpisah dari `core.net.tcp` memungkinkan
`TcpStream` mengadopsi `WeftTransport` melalui implementasi konkret sekaligus
memberikan satu titik pengikatan tunggal bagi adaptor TLS dan transpor kustom.

## Pengimplementasi lain {#other-implementors}

| Tipe | Modul | Catatan |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementasi konkret di `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Memaparkan `TlsStream` yang telah terjalin ke pelari HTTP dan WebSocket. |
| Transpor kustom / tiruan | Kode pengguna atau pengujian | Tipe apa pun yang mengimplementasikan `WeftTransport` (seperti pipa dalam-memori untuk pengujian) bekerja dengan `serve_http1` dan `WsSession`. |

Implementasi `WeftTransport` untuk soket domain-Unix (`UnixStream`), vsock,
dan aliran dua-arah QUIC tidak disertakan dalam `core.net.weft`.

## Penyangga bertipe bita {#byte-typed-buffers}

`WeftTransport` meneruskan `List<Byte>` ujung-ke-ujung di seluruh
`poll_transport_read`, `read_cancellable`, `write_async`, dan `write_frame`,
cocok langsung dengan `AsyncRead` dan `AsyncWrite` tanpa konversi elemen
per-await.

## Kontrak pembatalan {#cancellation-contract}

Di `read_cancellable`, `Result<_, CancellationError>` luar membawa pembatalan:
ketika token terpicu, `WeftReadFuture.poll` mengembalikan
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` dan
`transport_read_cancellable` memetakannya ke `Result.Err(reason)`.
`Result<Int, IoError>` dalam membawa hasil pembacaan normal: jumlah bita yang
terbaca atau galat I/O, dengan `0` menandakan EOF / penutupan bersih.

Di antara poll yang tertunda, `WeftReadFuture` membangunkan `Waker` milik
pemanggil sehingga pembatalan dan tenggat fase tetap dapat diamati di bawah
polling kooperatif bahkan jika kejadian kesiapan transpor tidak tiba;
polling ulang kooperatif ini bukanlah pembangungan reaktor yang diparkir dan
tidak menjamin latensi bangun tertentu.

`write_async` dan `write_frame` tidak memaparkan saluran pembatalan luar —
begitu runtime menyerahkan penyangga ke kernel, menariknya kembali bersifat
rawan balapan (*racy*). Ketika penulisan harus diinterupsi selama penutupan
keras, pendengar memanggil `shutdown_write` untuk menutup-setengah soket
sehingga penulisan berikutnya gagal dan tugas koneksi dapat keluar.

## Keterbatasan yang diketahui {#known-limitations}

- Adaptor `WeftTransport` bawaan untuk soket domain-Unix, vsock, dan aliran dua-arah QUIC tidak disertakan di `core.net.weft`.
- `WeftReadFuture` bergantung pada polling ulang kooperatif alih-alih pembangungan reaktor yang diparkir saat memeriksa tenggat waktu dan pembatalan di antara pembacaan yang tertunda.

## Dokumentasi terkait {#related-documentation}

- [Koneksi — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Pendengar](./listener)
