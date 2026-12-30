---
sidebar_position: 2
title: "Jabat tangan TLS 1.3 (RFC 8446 §4)"
description: "Mesin status jabat tangan klien dan server bertipe, tata letak pesan, pelipatan transkrip, dan verifikasi tiket sesi."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} dan suite payung tls13 lulus di bawah interpreter; core-tests/net/tls13/handshake/client_sm masih belum terverifikasi, dan kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/id/docs/stdlib/net/tls/handshake"
---

# Jabat tangan TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` mendefinisikan pesan, kodek, hash transkrip, dan
mesin status klien/server dari jabat tangan TLS 1.3. Klien mengonsumsi setiap
pesan jabat tangan yang didekode melalui `ClientSm.on_handshake` dan
mengembalikan status berikutnya bersama `StepOutput` (atau `TlsError`).

## Mulai cepat {#quick-start}

Bangun dan validasi entri identitas pre-shared key (PSK) TLS 1.3 untuk pelanjutan sesi:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Mesin status bertipe {#typed-state-machine}

Setiap cabang `ClientSm` menyimpan status persis yang dibutuhkan untuk pesan
jabat tangan sah berikutnya:

```verum
// Setiap cabang membawa akhiran `Sm` agar varian jumlah tidak bertabrakan
// dengan tipe rekaman status yang mendasarinya.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` memperoleh pasangan kunci efemeral dari `LocalDhePool`. Aplikasi yang menyediakan pembuatan kunci kustom meneruskan `&mut dyn DhePool` ke `start_with_key_pool`. `DheKeyPair.from_x25519_secret` menurunkan separuh publik dari kunci privat segar yang dipasok pemanggil.
- `ServerConfig.new` menerima rantai sertifikat DER berawal-daun, `Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, nilai `NamedGroup` yang diterima, preferensi ALPN, dan nilai `CipherSuite`. Setiap jabat tangan menarik `ServerHello.random` segar dan meminta pasangan kunci efemeralnya sendiri dari pool terkonfigurasi.
- `ServerSm` mengonsumsi `ClientHello`, memancarkan penerbangan server (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`), dan memverifikasi `Finished` milik klien sebelum beralih ke sesi terhubung.

:::note{title="Catatan interpreter untuk pegangan CertSigner dinamis"}
Interpreter saat ini melaporkan galat ketika melepaskan pegangan termiliki terakhir ke `CertSigner` yang diimplementasikan secara dinamis.
:::

## Tabel pesan jabat tangan {#handshake-message-table}

| Kode tipe | Pesan | Modul | Bagian RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (digest HRR sintetis) | `handshake.transcript` | §4.4.1 |

Setiap pesan jabat tangan menggunakan pembungkus 4-byte umum:

```text
[msg_type u8] [length u24] [body ...]
```

Pembantu berawalan-panjang (`vec_u8`, `vec_u16`, `vec_u24` di
`handshake.codec`) memesan ruang awalan di penyangga keluaran dan mengisi
balik panjangnya setelah penutup penulis sinkron kembali; isi yang melebihi
lebar awalan mengembalikan `CodecError.Overflow`, dan penulis yang gagal
menyisakan byte yang sudah tertulis di dalam penyangga.

### Penawaran PSK dan resolusi SNI {#psk-offers-and-sni-resolution}

- **Penawaran PSK (`handshake.psk`)**: bangun setiap identitas melalui `PskIdentity.new(identity, age)` (1–65.535 byte) dan rakit penawaran dengan `OfferedPsks.new(identities, binders)`. `encode_binders` memancarkan panjang 1-byte untuk setiap pengikat 32–255 byte. Penawaran kosong, pengikat lebih pendek dari 32 byte, atau jumlah tak cocok gagal dengan `CodecError.InvalidValue`.
- **Resolusi SNI (`handshake.sni_resolver`)**: konfigurasikan `ExactMatchResolver` dengan `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (pola harus diawali `*.`), dan `with_default(identity)`, memasangkan rantai berawal-daun dengan penanda tangan melalui `ServerIdentity.new(chain, signer)`. Nama host persis didahulukan daripada wildcard label-tunggal, yang didahulukan daripada bawaan; nama tak cocok atau absen menghasilkan `SniResolveError.NoMatch` atau `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // kompatibilitas middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Persyaratan kompatibilitas middlebox yang diisi oleh `ClientSm` dan divalidasi pada `ServerHello` (`encode_client_hello` menulis bidang-bidang tersebut sebagaimana adanya):

- `legacy_version` selalu `0x0303`; TLS 1.3 (`0x0304`) dinegosiasikan di ekstensi `supported_versions`.
- `legacy_compression_methods` selalu `[0x00]`.
- `legacy_session_id` digemakan oleh server di `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest`, dan sentinel penurunan versi {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` dan `HelloRetryRequest` berbagi tata letak kawat yang sama.
Server menandakan percobaan ulang dengan menyetel `ServerHello.random` ke
digest SHA-256 32-byte tetap dari `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Gunakan `is_hello_retry_request(&server_hello)` untuk membedakan HRR dari
`ServerHello` biasa.

Sesuai RFC 8446 §4.1.3, server berkemampuan TLS 1.3 yang menegosiasikan
TLS 1.2 atau 1.1 menempatkan sentinel 8-byte di akhir `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` mendeteksi kedua sentinel tersebut dan membatalkan dengan
`TlsError.ProtocolVersion`.

## Hash transkrip (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` mengakumulasi setiap byte pesan jabat tangan sejak
`ClientHello1`. `Transcript.snapshot()` mengembalikan `List<Byte>` termiliki
berukuran 32 byte untuk `HashKind.Sha256` atau 48 byte untuk
`HashKind.Sha384` tanpa memutasi hasher yang berjalan. Pada
`HelloRetryRequest`, `Transcript.reseed_for_hrr()` mengganti hasher yang
berjalan dengan instans baru yang disemai pembingkaian `message_hash`
sintetis:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` adalah rahasia lalu lintas jabat tangan milik penulis
(`client_handshake_traffic_secret` atau `server_handshake_traffic_secret`).
Kedua mesin status memverifikasi panjang digest persis dan membandingkan
`verify_data` dalam waktu konstan. Setelah memverifikasi `Finished` klien,
`ServerSm` berbagi sesi ternegosiasi dengan keluaran penyelesaiannya
sehingga rahasia lalu lintas aplikasi tetap tersedia setelah mesin status
dilepaskan.

## `Certificate` dan `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Setelah memproses pesan `Certificate` server,
`WaitCertVerify.received_certificate()` meminjam sertifikat daun yang
diurai dan `received_chain_der()` meminjam entri DER mentah sesuai urutan
kawat. Autentikasi rekan belum selesai hingga `CertificateVerify`, validasi
rantai kepercayaan/nama host, dan `Finished` berhasil;
`StepOutput.is_connected()` melaporkan kapan jabat tangan selesai.

Untuk mengodekan rantai server, teruskan entri DER berawal-daun ke
`CertificateMessage.server_chain`, yang memancarkan konteks permintaan kosong
dan ekstensi per-entri kosong.

`CertificateVerify` menandatangani:

```text
64 * 0x20 (spasi ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(hingga dan termasuk Certificate)
```

String konteks adalah `"TLS 1.3, server CertificateVerify"` (server ke
klien) dan `"TLS 1.3, client CertificateVerify"` (klien ke server). Sesuai
RFC 8446 §4.4.3, SHA-1 dan RSA PKCS#1 v1.5 dilarang dalam
`CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()`
menegakkan aturan ini.

## Penerbangan 1-RTT penuh {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [ekstensi grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [opsional ChangeCipherSpec kompatibilitas middlebox]
-> Finished
-> (data aplikasi)

<- NewSessionTicket * N
```

## Pesan pasca-jabat tangan dan pelanjutan tiket {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: merotasi kunci lalu lintas aplikasi melalui `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` menerima stempel waktu Unix tak bertanda (detik) sebagai argumen terakhirnya, mengautentikasi masa hidup, masker usia, waktu terbit, dan batas data-awal di dalam tiket terenkripsi menggunakan entropi OS segar (gagal tertutup saat entropi gagal), serta menolak `lifetime_seconds > 604_800` (7 hari) dengan `IssueError.Ticket(TicketError.MalformedTicket)` (masa hidup `0` menonaktifkan pelanjutan).
- **Status pelanjutan klien (`handshake.resumption`)**: `client_session_from_nst` membangun `ClientSession` yang mencatat waktu penerimaan monotonik lokal; `offer_identity(now)` menghitung identitas opak dan usia tiket terobfuskasi.
- **Verifikasi PSK server (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` mengembalikan `Result<ResumedSession, ResumeVerifyError>`, mengekspos `selected_identity()` (indeks berbasis-0) dan `early_data_limit()`. Pergeseran usia melampaui 10 detik mengizinkan pelanjutan 1-RTT dengan batas data-awal nol; hanya indeks identitas `0` yang dapat menerima data awal, dan server tetap harus menegakkan perlindungan replay (`core.net.tls13.handshake.zero_rtt_antireplay`). Ketidakcocokan pengikat gagal dengan `ResumeVerifyError.BinderMismatch`, dan tiket kedaluwarsa, bertanggal masa depan, atau tak terautentikasi warisan dilewati.

## Lihat juga {#see-also}

- [Ikhtisar `core.net.tls13`](/id/docs/stdlib/net/tls/) — peta modul dan tabel kesesuaian.
- [Ekstensi (RFC 8446 §4.2)](/id/docs/stdlib/net/tls/extensions) — konteks pembawa dan format kawat.
- [Jadwal kunci (RFC 8446 §7)](/id/docs/stdlib/net/tls/keyschedule) — rantai derivasi rahasia.
- [Lapisan rekaman (RFC 8446 §5)](/id/docs/stdlib/net/tls/record-layer) — pembingkaian AEAD dan `HandshakeReassembler`.
