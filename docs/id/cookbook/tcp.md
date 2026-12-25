---
title: Server echo TCP
description: "Server dan klien echo pemblokir yang lengkap, pembingkaian aliran byte, I/O parsial, dan kesalahan soket."
locale: "id"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/id/docs/cookbook/tcp"
---

# Server echo TCP {#tcp-echo-server}

TCP mengangkut aliran byte yang terurut. Satu kali penulisan dapat tiba dalam beberapa
pembacaan, dan beberapa penulisan dapat tiba dalam satu pembacaan. Protokol aplikasi harus
menentukan batas pesannya sendiri.

Program di bawah ini menggunakan soket pemblokir (blocking) dan menangani satu koneksi. Program ini adalah
titik awal untuk memahami perilaku transport. Penerimaan konkuren,
batas waktu permintaan, pembatalan, dan pengurasan (draining) memerlukan logika server tambahan;
lihat [listener Weft](/id/docs/stdlib/net/weft/listener).

Untuk listener asinkron, `accept_async().await` menunggu satu koneksi.
Gunakan `accept_future()` ketika eksekutor atau cabang `select` perlu melakukan polling
terhadap accept secara eksplisit. Listener yang kosong mengembalikan `Pending`. Menjatuhkan (drop)
future yang tertunda membiarkan listener tetap terbuka dan koneksi yang mengantre tetap tersedia untuk
accept berikutnya. Setelah `Ready`, buat future baru untuk koneksi berikutnya — melakukan polling
ulang pada `TcpAcceptFut` yang sudah selesai akan menyebabkan panic. Untuk accept yang peka terhadap pembatalan, gunakan
`accept_cancellable(&token)`.

## Server {#server}

Simpan program lengkap ini di `src/main.vr` milik sebuah cog dan jalankan
`verum run --tier interpret`. Program ini mengikat antarmuka loopback, menerima satu klien,
mengirim balik (echo) setiap potongan yang diterima, dan keluar saat klien menutup sisi tulisnya.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` hanya menginisialisasi `count` byte pertama. Server menulis prefiks tersebut,
bukan sisa buffer yang tidak terpakai. Kebutuhan memorinya tidak bertambah
seiring jumlah byte yang dikirim selama koneksi berlangsung.

## Klien {#client}

Jalankan program lengkap kedua ini dari cog lain sementara server sedang menunggu:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

Klien mengetahui panjang balasannya, sehingga ia menggunakan `read_exact`. Menutup
paruh tulis menandakan akhir masukan kepada server sekaligus membiarkan paruh baca
tetap tersedia untuk balasannya. Protokol yang menjaga koneksi tetap terbuka justru memerlukan
pembatas lain, seperti prefiks panjang atau delimiter.

## Operasi parsial dan buffer kosong {#partial-operations-and-empty-buffers}

`write` mengembalikan jumlah byte yang diterima oleh transport. Jumlah tersebut mungkin
lebih kecil dari irisan (slice) yang diberikan (satu panggilan pemblokir menampung paling banyak
4096 byte per syscall). `Write.write_all` mengulang operasi sampai seluruh byte
tertulis atau terjadi kesalahan; penulisan tanpa kemajuan mengembalikan `WriteZero`.
Penulisan yang berhasil berarti transport lokal telah menerima data, bukan berarti
aplikasi jarak jauh telah memproses atau menyimpannya secara persisten.

`read` dapat mengembalikan lebih sedikit byte daripada yang diminta. Dengan tujuan yang tidak kosong,
`Ok(0)` berarti pihak lawan telah menutup sisi tulisnya. Tujuan yang kosong juga
mengembalikan nol dan karena itu tidak dapat digunakan untuk mendeteksi pemutusan koneksi.
`Read.read_exact` mengisi seluruh tujuan atau melaporkan kesalahan, termasuk
`UnexpectedEof` pada akhir masukan yang tidak terduga.

Operasi sinkron menerima irisan byte, termasuk irisan ke dalam `List<Byte>`
dan larik tetap. Unit yang dapat diamatinya adalah byte, tidak bergantung pada
representasi internal kontainernya. Data biner, termasuk byte nol, tidak boleh
dikonversi melalui teks.

## Batas waktu dan penanganan kesalahan {#timeouts-and-error-handling}

`set_read_timeout` dan `set_write_timeout` menerima `Maybe.Some(milliseconds)`;
`Maybe.None` menonaktifkan batas waktu soket yang bersangkutan. Ini adalah batas tingkat soket
pada operasi pemblokir individual. Keduanya tidak memberlakukan tenggat waktu pada satu
permintaan penuh. Untuk membatasi jabat tangan koneksi awal itu sendiri, gunakan
`TcpStream.connect_timeout(address, timeout_ms)`, yang menerapkan satu
anggaran milidetik di seluruh titik akhir yang teresolusi (resolusi alamat sinkron
dihitung ke dalam anggaran) dan mengembalikan `TcpStream` pemblokir.

Kesalahan berupa nilai `StreamError` (diekspor ulang sebagai `IoError` di `core.io`). Periksa
`error.kind()` untuk memperoleh `IoErrorKind`; jangan mencocokkan pola varian fiktif
`IoError.Timeout` atau `IoError.Cancelled`. Batas waktu soket dapat muncul
sebagai `WouldBlock` atau `TimedOut`, bergantung pada sistem operasinya.

| Jenis kesalahan | Arti dan respons |
|---|---|
| `WouldBlock`, `TimedOut` | Tidak ada kemajuan dalam batas operasi soket. Terapkan kebijakan coba ulang atau tenggat waktu aplikasi. |
| `ConnectionReset`, `BrokenPipe` | Koneksi tidak lagi dapat digunakan untuk operasi yang dicoba. Akhiri sesi tersebut. |
| `ConnectionRefused` | Tujuan menolak koneksi. Batasi percobaan ulang dan terapkan backoff. |
| `AddrInUse` | Alamat pengikatan sedang dipakai. Pilih alamat yang tersedia atau konfigurasi berbagi listener secara sengaja. |
| `Interrupted` | Panggilan sistem terinterupsi. Coba ulang hanya selama aplikasi masih mengizinkan operasi tersebut. |
| `UnexpectedEof` | Pihak lawan mengakhiri aliran sebelum `read_exact` selesai. Perlakukan pesan sebagai terpotong. |

## Opsi soket dan layanan konkuren {#socket-options-and-concurrent-services}

`set_nodelay(true)` menonaktifkan algoritme Nagle. Pilih opsi ini berdasarkan kebutuhan
latensi dan ukuran paket protokol. `set_keepalive(true)` mengaktifkan TCP
keepalive; opsi ini tidak menggantikan tenggat waktu aplikasi.

`TcpListener` dan `TcpStream` adalah tipe sumber daya `affine` yang memiliki soket
terikat atau terhubungnya masing-masing. Mengoper salah satu pegangan berdasarkan nilai akan memindahkan kepemilikan; pinjam
listener untuk menerima koneksi atau memeriksa `local_addr()`. Menjatuhkan pemiliknya
akan menutup deskriptor berkas yang mendasarinya.

Backlog dan berbagi listener dipilih saat pengikatan dengan
`TcpListener.bind_with_backlog(address, backlog)` (backlog default adalah 1024) atau
`TcpListener.bind_reuseport(address)`. Listen backlog adalah batas antrean kernel,
bukan batas jumlah penangan aplikasi yang aktif. Terapkan batas penangan aktif secara terpisah.

Permukaan I/O asinkron (`AsyncRead`, `AsyncWrite`, `read_async`, `write_async`,
`write_all_bytes`, `read_cancellable`, `write_cancellable`) beroperasi pada
buffer `List<Byte>` (atau `&[Byte]` untuk `write_all_bytes`). `AsyncRead.poll_read`
dan `read_async` membaca hingga `buf.capacity()` byte (dibatasi pada 64 KiB per poll)
dan menambahkan byte yang diterima ke `buf`, jadi pra-alokasikan kapasitas dengan
`List.with_capacity(...)`; sebaliknya, `Read.read` sinkron menimpa irisan
mutabel yang diberikan. Jangan saling menukar kontrak buffer ini. Tinjau juga
[pemanggilan asinkron eager dan pegangan tugas](/id/docs/cookbook/async-basics) sebelum mengubah
perulangan accept pemblokir menjadi layanan konkuren. Pengubah `async` saja
tidak menjamin penanganan konkuren, pembersihan pembatalan, atau pengurasan terbatas.

## Lihat juga {#see-also}

- [API Jaringan](/id/docs/stdlib/net)
- [Listener Weft dan batas koneksi](/id/docs/stdlib/net/weft/listener)
- [Dasar-dasar async / await](/id/docs/cookbook/async-basics)
- [Penanganan kesalahan](/id/docs/language/error-handling)
