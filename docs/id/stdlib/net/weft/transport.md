---
sidebar_position: 9
title: "Transport — protokol dupleks-bita"
description: "WeftTransport — protokol dupleks-bita abstrak di atas List<Byte> dengan pembacaan sadar-pembatalan, tenggat fase, dan implementasi menyeluruh TcpStream."
locale: "id"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/id/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Penghubung yang memungkinkan pipeline koneksi HTTP/1.1 bekerja secara seragam
di atas TCP biasa, TCP terbungkus TLS, dan pembawa dupleks-bita lainnya.

Sumber: `core/net/weft/transport.vr`.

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
    /// menggerakkan ini agar token penghentian listener dapat
    /// menjangkau pembacaan yang tersedia dalam waktu terbatas.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Lakukan satu upaya penulisan dan laporkan jumlah bita yang diterima.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Ambil kepemilikan bingkai dan kembalikan keberhasilan setelah setiap bita tertulis.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Setengah-tutup arah penulisan. No-op diizinkan untuk transport
    /// tanpa penghentian yang bermakna (vsock loopback, mock dalam-memori).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Pengimplementasi **harus** sadar-pembatalan pada `read_cancellable` —
inilah yang memungkinkan token penghentian listener menjangkau pembacaan yang
tersedia dalam waktu terbatas.

`write_async` dan `write_frame` **boleh** mengabaikan pembatalan — respons harus
selesai ditulis setelah dimulai. Fase penghentian paksa (hard-stop) dari penghentian anggun adalah
katup pengaman untuk penulisan yang macet.

## Tenggat fase dan `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Di samping `WeftTransport`, `core.net.weft.transport` menyediakan primitif
polling eksplisit yang sadar-tenggat dan dapat dibatalkan:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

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
monotonik absolut (`0` atau nilai negatif mengembalikan `Maybe.None`, menonaktifkan
anggaran). Membangun `WeftReadFuture` melalui `read_until` tidak melakukan I/O. Pada
setiap `poll`, future memeriksa `token.throw_if_cancelled()` terlebih dahulu, lalu
`read_deadline_elapsed(deadline, Instant.now())`, dan baru kemudian memanggil
`poll_transport_read` — sehingga pembatalan didahulukan jika bertepatan dengan
kesiapan atau berakhirnya tenggat. `transport_read_cancellable` mengadaptasi `read_until`
dengan `Maybe.None` ke bentuk bersarang `Result<Result<Int, IoError>, CancellationError>`.

## Implementasi menyeluruh untuk `TcpStream` {#blanket-impl-for-tcpstream}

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

Mendefinisikan protokol secara terpisah dari `core.net.tcp` memungkinkan `TcpStream` mengadopsi
`WeftTransport` melalui implementasi menyeluruh sekaligus memberi adaptor TLS dan
transport kustom satu titik pengikatan tunggal.

## Pengimplementasi lain {#other-implementors}

| Tipe | Modul | Catatan |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementasi menyeluruh di `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Mengekspos `TlsStream` yang telah terjalin ke runner HTTP dan WebSocket. |
| Transport kustom / mock | Kode pengguna atau pengujian | Tipe apa pun yang mengimplementasikan `WeftTransport` (seperti pipa dalam-memori untuk pengujian) bekerja dengan `serve_http1` dan `WsSession`. |

Implementasi `WeftTransport` untuk soket domain Unix (`UnixStream`), vsock, dan
aliran dua arah QUIC tidak disertakan dalam `core.net.weft`.

## Buffer bertipe bita {#byte-typed-buffers}

`WeftTransport` meneruskan `List<Byte>` secara ujung-ke-ujung melintasi `poll_transport_read`,
`read_cancellable`, `write_async`, dan `write_frame`, mencocokkan `AsyncRead` dan
`AsyncWrite` secara langsung dengan nol konversi elemen per await.

## Kontrak pembatalan {#cancellation-contract}

Dalam `read_cancellable`, `Result<_, CancellationError>` luar membawa
pembatalan: ketika token aktif, `WeftReadFuture.poll` mengembalikan
`WeftReadError.Cancelled(reason)` dan `transport_read_cancellable` memetakan hal tersebut
ke `Result.Err(reason)`. `Result<Int, IoError>` dalam membawa hasil
pembacaan normal: bita yang dibaca atau kesalahan I/O, dengan `0` menunjukkan EOF / penutupan
bersih.

Di antara polling yang tertunda, `WeftReadFuture` membangunkan `Waker` pemanggil sehingga
pembatalan dan tenggat fase tetap dapat diamati di bawah polling kooperatif
meskipun peristiwa kesiapan transport tidak tiba; polling ulang kooperatif ini
bukanlah kebangkitan reaktor yang diparkir dan tidak menjamin latensi kebangkitan
tertentu.

`write_async` dan `write_frame` tidak mengekspos saluran pembatalan luar —
setelah runtime menyerahkan buffer ke kernel, menariknya kembali bersifat balapan (racy). Ketika
penulisan harus diinterupsi selama penghentian keras, listener memanggil
`shutdown_write` untuk menutup setengah soket sehingga penulisan berikutnya gagal dan
tugas koneksi dapat keluar.

## Status {#status}

- **Implementasi**: protokol `WeftTransport`, pembantu `WeftReadFuture` / `read_until` / `read_deadline`, implementasi menyeluruh `TcpStream`, dan adaptor `TlsTransport`.
- **Keterbatasan**: adaptor `WeftTransport` bawaan untuk soket domain Unix, vsock, dan aliran dua arah QUIC tidak tersedia; `WeftReadFuture` bergantung pada polling ulang kooperatif alih-alih parkir reaktor.

## Dokumentasi terkait {#related-documentation}

- [Connection — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
