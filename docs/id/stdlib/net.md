---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS, dan DNS melalui antarmuka jaringan Verum dan runtime platform."
status: partial
locale: "id"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/id/docs/stdlib/net"
---

# `core.net` — Jaringan {#core-net-networking}

API jaringan menggunakan antarmuka sistem Verum. Handler interpreter host
boleh menggunakan `std::net` Rust dan libc; kode jaringan AOT yang dihasilkan
harus mematuhi batas target tanpa libc yang ketat. Kedua jalur harus
mengimplementasikan semantik API yang sama. Lihat
[persyaratan dependensi host dan AOT](/id/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` mengurai URL ke komponen-komponennya. Metode `host()`
mengembalikan host dari otoritasnya. Untuk URL seperti
`https://user@example.org:443/path`, host yang dikembalikan adalah
`example.org`. URL tanpa otoritas mengembalikan `None`. Mount `Url` dari
`core.net` untuk tipe URL umum dan `HttpUrl` untuk tipe URL klien HTTP.

URL yang sudah diurai juga mengekspos skema huruf kecilnya melalui `scheme()`
dan port numerik eksplisitnya melalui `port()`. Port bernilai `None` ketika
URL menghilangkannya.

Transpor HTTP yang mengimplementasikan `core.net.http.HttpClient` dapat
mengonsumsi permintaan dengan `request.into_parts()`. Tuple-nya berisi metode,
URL, versi HTTP, header, dan badan opsional yang dimiliki. `None` dan badan
kosong yang diberikan secara eksplisit tetap dapat dibedakan.

Mengklon `core.net.http.Cookie` mempertahankan kebijakan `SameSite`
opsionalnya. Cookie tanpa kebijakan menghilangkan atribut tersebut dari
`to_set_cookie_header()`. `SameSite.None` eksplisit menghasilkan
`SameSite=None`. `SameSite.Lax` dan `SameSite.Strict` mempertahankan nilai
header masing-masing.

## Rekaman DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` mengembalikan `Text` milik sendiri yang
berisi mnemonik rekaman tersebut, seperti `A`, `AAAA`, atau `MX`. Label tetap
tersedia setelah rekaman keluar dari cakupan.

## Batas waktu koneksi TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` menerima titik
akhir `ToSocketAddrs` dan batas waktu positif dalam milidetik. Koneksi
kandidat berbagi satu anggaran waktu monotonik. Resolusi nama sinkron juga
mengonsumsi anggaran tersebut dan dapat kembali setelah tenggat. Pemanggilan
yang berhasil mengembalikan aliran pemblokiran yang mendukung protokol `Read`
dan `Write` standar.

`SocketAddr` mempertahankan alamat IP, informasi aliran IPv6, dan cakupan
antarmukanya saat Anda memanggil `with_port(port)`. Port berkisar dari 0
hingga 65535. Gunakan `address.with_port(0)` untuk meminta port yang tersedia
saat mengikat soket baru.

## Batas waktu soket dan kelas lalu lintas {#socket-timeouts-and-traffic-class}

Pada aliran TCP dan soket UDP, `set_read_timeout` dan `set_write_timeout`
memengaruhi satu arah pada satu waktu. Teruskan `Maybe.None` untuk menghapus
batas waktu tersebut. Pada Windows, batas waktu harus muat dalam nilai
milidetik 32-bit tak bertanda.

Untuk UDP, `set_ip_tos` dan `set_ipv6_tclass` meminta kelas lalu lintas
keluar. Pemanggilan `set_ip_recvtos` dan `set_ipv6_recvtclass` yang sesuai
meminta data tambahan untuk datagram masuk. Periksa setiap hasil. Penyedia
soket dapat menolak suatu opsi. Permintaan yang berhasil saja tidak dapat
memastikan kelas lalu lintas yang diterima oleh peer.

## Kepemilikan soket {#socket-ownership}

`TcpStream` atau `UdpSocket` memiliki handle soketnya. Pada Linux dan macOS,
`try_clone()` mengembalikan handle kedua ke titik akhir yang sama. Setiap
handle menutup secara independen, sehingga duplikatnya dapat mengirim dan
menerima setelah yang asli keluar dari cakupan. Pada Windows, kedua metode
mengembalikan galat I/O dengan jenis `Unsupported`.

`TcpListener` dan `UnixListener` bersifat affine. Memindahkan listener
mentransfer kepemilikan. Menjatuhkan (drop) pemilik menutup deskriptornya.
Nilai yang dikembalikan oleh `as_raw_fd()` bersifat dipinjam. Duplikasikan
sebelum memberi pemilik lain handle yang dapat ditutup secara independen.

## Listener yang diwarisi {#inherited-listeners}

Pada Linux dan macOS, panggil `core.net.shutdown.listen_fds()` saat startup,
sebelum menggunakan ulang deskriptor atau memulai thread. Ia memeriksa
`LISTEN_PID` terhadap proses saat ini dan membaca `LISTEN_FDS` desimal
positif. Jika supervisor menyediakan `LISTEN_PIDFDID`, proses juga harus dapat
memverifikasi identitas pidfd Linux-nya. Pemanggilan yang berhasil mengaktifkan
close-on-exec pada setiap deskriptor yang diiklankan, dimulai dari 3. Galat
pada deskriptor berikutnya dapat meninggalkan deskriptor sebelumnya bertanda
close-on-exec.

`listen_fd(index)` mencari posisi berbasis nol. Ambil semua posisi sebelum
menutup deskriptor mana pun. Lingkungan dipertahankan, dan pencarian berulang
mengembalikan nomor deskriptor yang sama.

Gunakan `core.net.shutdown.tcp_listener_from_raw_fd(fd)` atau
`core.net.shutdown.unix_listener_from_raw_fd(fd)` dalam blok `unsafe` hanya
jika Anda secara eksklusif memiliki deskriptor tersebut dan dapat mencegah
penutupan atau penggantian konkuren. Fungsi memeriksa keluarga soket, tipe
aliran, dan status mendengarkan serta mengaktifkan close-on-exec. Jika
berhasil, gunakan hanya listener yang dikembalikan. Pada `Err(IoError)`, Anda
masih memiliki deskriptornya. Alamat listener Unix harus dapat direpresentasikan
sebagai UTF-8. Pada platform lain, fungsi-fungsi ini mengembalikan galat
operasi-tidak-didukung.

## Aliran domain Unix {#unix-domain-streams}

Pada Linux dan macOS, `core.net.unix.UnixListener.bind(&path)` membuat
listener aliran lokal. Klien menggunakan `UnixStream.connect(&path)`. Baik
`listener.accept()` maupun `listener.accept_async().await` mengembalikan aliran
peer dan nama jalurnya yang opsional. Hapus nama jalur soket sistem berkas
setelah menutup listener jika Anda perlu menggunakan ulang nama tersebut.

`UnixStream.read_async(&mut bytes).await` menambahkan ke `List<Byte>` dengan
ruang yang dicadangkan untuk pembacaan. Hasilnya memberikan jumlah byte yang
ditambahkan. Setelah peer memanggil `shutdown(ShutdownKind.Write)`, pembacaan
mengembalikan nol setelah byte yang dikirim sebelumnya habis dikonsumsi.

Gunakan `stream.peer_cred()` untuk mengueri kernel mengenai peer yang
terhubung. Hasil yang berhasil berisi rekaman `PeerCred` dengan ID proses
(`pid: Int32`), ID pengguna efektif (`uid: UInt32`), dan ID grup efektif
(`gid: UInt32`). PID negatif menandakan proses yang tidak diketahui. Gunakan
hasil kueri saat memeriksa identitas. Kode aplikasi dapat membangun rekaman
dengan angka sembarang.

### Meneruskan deskriptor berkas {#passing-file-descriptors}

Implementasi `SCM_RIGHTS` di `core/net/unix.vr` menargetkan Linux dan macOS
64-bit little-endian. Kedua metode mengembalikan
`Result<Int, FdPassingError>`. Gunakan `core.sys.common.FileDesc` untuk tipe
deskriptor. Hitungannya memberikan jumlah byte payload yang ditransfer.
Sediakan slice byte yang tidak kosong. Setiap pemanggilan menangani hingga
4096 byte dan 253 deskriptor.

- `stream.send_fds(buf, fds)` meminjam `&[Byte]` dan `&[FileDesc]`. Pengirim
  mempertahankan kepemilikan. Setelah penulisan singkat positif, kirim sisa
  byte tanpa mengulang deskriptornya.
- `stream.recv_fds(buf, fds)` menulis ke `&mut [Byte]` dan menambahkan
  deskriptor baru ke `&mut List<FileDesc>`. Pemanggil memiliki setiap
  deskriptor baru dan harus menutupnya tepat satu kali. Jika peer hanya
  mengirim data, daftar tetap tidak berubah. `Ok(0)` menandakan akhir aliran.

Linux menyetel close-on-exec saat memasang deskriptor. Pada macOS, `recv_fds`
menyetel flag setelah penerimaan. Serialkan pemanggilan dengan `fork` dan
`exec` untuk mencegah anak mewarisi deskriptor pada interval tersebut.

Pada galat penerimaan, metode menutup deskriptor apa pun yang berhasil
dipulihkan dan membiarkan entri yang sudah ada tidak tersentuh. Soket mungkin
sudah mengonsumsi byte yang terkait.

| Varian `FdPassingError` | Arti |
| --- | --- |
| `Os(code)` | Pemanggilan sistem gagal dengan `errno` platform. |
| `Malformed(message)` | Masukan atau data kontrol tidak valid, termasuk slice byte kosong atau terlalu banyak deskriptor. |
| `ControlBufferTooSmall { need, have }` | Bidang publik memberikan ruang yang dibutuhkan dan tersedia dalam byte. Pada pemotongan, `need` dapat berupa batas bawah. |
| `NotImplemented(message)` | Build tidak memiliki penerusan deskriptor untuk target ini. |

Pemeriksaan soket langsung mencakup transfer deskriptor melalui interpreter
macOS yang dikemas. Eksekusi Linux dan biner natif tetap belum terverifikasi.

## Transpor TLS {#tls-transport}

`core.net.tls` mengimplementasikan transpor TLS 1.3 dalam Verum murni di atas
[`core.net.tls13`](/id/docs/stdlib/net/tls/) (RFC 8446), tanpa memerlukan
pustaka TLS C eksternal atau penyedia TLS host terpisah.
`SystemCerts.load()` memuat sertifikat akar tepercaya dari `SSL_CERT_FILE`
(bila disetel dan dapat dibaca) serta bundel PEM kanonis sistem operasi pada
macOS, Linux, Windows, dan FreeBSD.

`core.net.tls.TlsStream.connect` mengonsumsi aliran TCP yang terhubung, nama
server (SNI), dan `TlsConfig` klien. Server meneruskan alirannya dan
konfigurasi dengan identitas (`with_identity`) ke `TlsStream.accept`.
`TlsConfig.is_server()` melaporkan peran yang dikonfigurasi. Aliran yang
terbentuk mengekspos alamat lokalnya melalui `local_addr()` dan menerima batas
waktu soket melalui `set_read_timeout()`.

Adaptor MySQL dan PostgreSQL beralih ke I/O terenkripsi hanya setelah jabat
tangan berhasil. `Server.serve_tls` milik Weft menerima koneksi TCP dan
melewatkan masing-masing melalui jabat tangan server TLS 1.3 Verum murni
sebelum memanggil HTTP.

## Lihat juga {#see-also}

- **[`core.net.tls13`](/id/docs/stdlib/net/tls/)** — mesin protokol TLS 1.3
  Verum murni (RFC 8446).
- **[`core.net.quic`](/id/docs/stdlib/net/quic/)** — transpor QUIC v1 Verum
  murni (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/id/docs/stdlib/net/http3/)** — HTTP/3
  dan QPACK Verum murni (RFC 9114 / 9204).
- **[`core.net.http2`](/id/docs/stdlib/http2)** — pembingkaian HTTP/2, HPACK,
  dan kontrol aliran Verum murni.
- **[io](/id/docs/stdlib/io)** — protokol `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/id/docs/stdlib/async)** — eksekutor yang menggerakkan I/O jaringan.
- **[sys](/id/docs/stdlib/sys)** — syscall V-LLSI di bawah tumpukan jaringan.
- **[encoding](/id/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/id/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / hashing kata sandi / token CSPRNG /
  HPKE / Merkle.
- **[Proksi balik Weft](/id/docs/stdlib/net/weft/overview)** —
  middleware kumpulan koneksi, pemeriksaan kesehatan, penyeimbang beban,
  pemutus sirkuit, percobaan ulang, dan pembatas laju.
