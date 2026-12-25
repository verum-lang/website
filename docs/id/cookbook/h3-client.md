---
title: Klien HTTP/3
description: 'Konfigurasikan pengaturan, permintaan, dan respons klien HTTP/3 dengan `core.net.h3.client.H3Client` di atas tumpukan QUIC Verum murni.'
locale: "id"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/id/docs/cookbook/h3-client"
---

# Klien HTTP/3 {#http-3-client}

API pesan dan bingkai HTTP/3 beroperasi di atas byte aliran QUIC. `H3Client`
meresolusi alamat rekan (*peer*) dan mengantrekan aliran kontrol HTTP/3 awal
serta aliran searah QPACK di dalam `H3Connection` dalam-memori, sementara hook
kirim/terima transport jaringan QUIC-nya belum dihubungkan untuk bertukar byte
rekan. Contoh-contoh di bawah ini mencakup konfigurasi opsi dan pengaturan
klien, penyusunan permintaan, serta pemeriksaan respons di memori.

## Mengonfigurasi batas bagian field {#configure-a-field-section-limit}

Iklankan batas 32 KiB untuk bagian field tak terkompresi yang dikirim oleh rekan.
`H3Settings.defaults()` tidak menyertakan pengaturan tersebut
(`field_section_limit()` mengembalikan `Maybe.None`). Meneruskan `0_u64`
mengiklankan batas nol byte yang terbatas; nilai di atas `QUIC_VARINT_MAX`
(`2⁶² − 1`) mengembalikan `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Teruskan pengaturan yang dikembalikan ke
`ClientOptions.default().with_settings(settings)` sebelum membuat klien.
`ClientOptions.default()` dimulai dengan penyimpanan kepercayaan kosong
(`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` 30 detik,
`connect_timeout` 10 detik, dan `verify_hostname: true`; panggil
`ClientOptions.with_system_trust()` untuk memuat jangkar kepercayaan sistem
jika tersedia.

## Menyusun permintaan {#build-a-request}

`H3Request.get(authority, path)` membangun permintaan HTTPS GET. Gunakan
`H3Request.post(authority, path, body)` untuk badan `List<Byte>` yang dimiliki
dan rangkai `with_header(name, value)` untuk menambahkan `content-type` atau
field header lainnya. `to_field_list()` memancarkan keempat pseudo-header
permintaan (`:method`, `:scheme`, `:authority`, `:path`) terlebih dahulu, diikuti
oleh header reguler sesuai urutan penyisipan.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Pada `H3Client`, `send(&req).await` mengantrekan permintaan pada aliran dua arah
klien berikutnya dan memompa hingga respons tiba atau `idle_timeout` berlalu.
Metode praktis `get(path).await` dan `post(path, content_type, body).await`
menggunakan kembali otoritas yang diurai dari URL koneksi.

## Membaca respons {#read-a-response}

Baca field publik `H3Response` secara langsung: `status` bertipe `UInt16`,
`body` adalah `List<Byte>` yang dimiliki, dan `headers` serta `trailers` berupa
daftar nilai `QpackHeaderField` (teks `name` dan `value`). Iterasi sesuai urutan
daftar ketika nama field yang berulang berpengaruh. Daftar `trailers` yang
kosong merepresentasikan respons tanpa bagian field penutup (*trailing*).

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Saat menyusun respons, gunakan `H3Response.ok(body)` untuk status `200_u16`
atau `H3Response.status(code)` untuk kode status eksplisit. Tambahkan header
dengan `with_header(name, value)`. Anda dapat mengatur `body` dan `trailers`
sebelum meneruskan respons ke `H3Connection.send_response`. Lihat
[ikhtisar modul HTTP/3](/id/docs/stdlib/net/http3/).

## Transport dan pelanjutan (resumption) {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` mengurai URL `https` (mengembalikan
`H3ClientError.UnsupportedScheme` untuk skema lainnya), meresolusi alamat rekan
melalui `core.net.dns.resolve_async` (atau mengurai literal IPv6 berkurung siku
secara langsung), dan membuat `H3Connection.new_client(opts.settings)`
dalam-memori. Periksa status yang telah diresolusi dengan `authority()`,
`peer_addr()`, dan `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await`
pertama-tama memeriksa `early_data.len()` terhadap `session.early_data_limit()`,
mengembalikan `H3ClientError.EarlyDataTooLarge` jika melampaui batas sebelum
mendelegasikan ke `H3Client.connect`. Mengirim permintaan, menerima respons
rekan, dan mengonfirmasi penerimaan *early-data* memerlukan transport aliran
QUIC yang terpasang; tanpanya, `send`, `get`, dan `post` menunggu hingga
`opts.idle_timeout` dan mengembalikan `H3ClientError.Timeout`. Batas bagian
field mengendalikan ukuran header HTTP/3 secara independen dari batas
*early-data* tiket.

## Kesalahan {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` membungkus model kesalahan RFC 9114 §8.1 — lihat
[katalog kesalahan HTTP/3](/id/docs/stdlib/net/http3/).

## Lihat juga {#see-also}

- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — lapisan kabel yang
  dipancarkan `H3Client`.
- [QPACK](/id/docs/stdlib/net/http3/qpack) — bagaimana header permintaan
  dikompresi.
- [`core.net.quic.api.QuicClient`](/id/docs/cookbook/quic-client) — transport
  di balik layar.
