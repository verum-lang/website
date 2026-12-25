---
sidebar_position: 2
title: "Jabat tangan TLS 1.3 (RFC 8446 §4)"
description: "Mesin status jabat tangan klien dan server bertipe, tata letak pesan, serta pelipatan transkrip."
locale: "id"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/id/docs/stdlib/net/tls/handshake"
---

# Jabat tangan TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` mendefinisikan pesan-pesan dan status jabat tangan TLS 1.3. Klien mengonsumsi setiap pesan jabat tangan yang telah didekodekan melalui `ClientSm.on_handshake` dan mengembalikan status berikutnya atau kesalahan TLS.

## Mesin status bertipe {#typed-state-machine}

Status klien membawa data yang dibutuhkan untuk pesan berikutnya.

```verum
// Setiap cabang membawa akhiran `Sm` — nama polosnya adalah tipe
// rekaman status, dan cabang-cabang tipe jumlah tidak boleh bertabrakan dengannya.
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

`ClientSm.start()` memperoleh pasangan kunci efemeral dari `LocalDhePool`. Aplikasi yang memiliki sumber kunci efemeral sendiri dapat meneruskan `DhePool` ke `start_with_key_pool`. `DheKeyPair.from_x25519_secret` menurunkan bagian publik dari kunci privat baru yang disediakan pemanggil. Klien mengirimkan setiap share publik dan menyimpan bagian privat pasangannya untuk ServerHello. Dengan X25519 terpilih, klien QUIC dapat memancarkan flight Initial yang berisi ClientHello TLS, nilai acak 32-byte, dan share publik X25519 32-byte. Jalur ini berjalan di interpreter baik dari sumber maupun dari bytecode terserialisasi.

`ServerConfig.new` menerima rantai sertifikat DER berurutan leaf-pertama, `Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, grup yang diterima, preferensi ALPN, serta cipher suite. Setiap jabat tangan server menarik nilai `ServerHello.random` baru. Koneksi yang memakai kebijakan bersama menggunakan penanda tangan yang sama dan meminta pasangan kunci efemeralnya sendiri dari pool yang dikonfigurasi. Kunci pada pool hanya mencakup permintaan tersebut.

`ServerSm` menunggu ClientHello, menghasilkan flight-nya, dan memverifikasi Finished milik klien sebelum melaporkan sesi yang terhubung.

## Tabel pesan jabat tangan {#handshake-message-table}

| Kode tipe | Pesan | Modul | KAT |
|:---------:|-------|-------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | sama | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | sama | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | sama | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | sama | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | sama | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | sama | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | sama | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | sama | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | sama | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (sintetis, §4.4.1) | sama | [`derive_secret_label_bytes`](#references) |

Setiap pesan dikodekan dengan pembungkus umum 4-byte:

```
[msg_type u8] [length u24] [body ...]
```

Siklus lengkap encode → decode diuji di [`handshake_roundtrip`](#references) untuk seluruh 10 varian yang dipancarkan.

Encoder mencadangkan ruang panjang pada keluaran lalu mengisinya setelah tubuh berhasil ditulis. Penulis yang gagal tetap mempertahankan byte yang sudah ditambahkan. Tubuh yang terlalu besar untuk awalannya mengembalikan `CodecError.Overflow`. Fungsi publik `vec_u8`, `vec_u16`, dan `vec_u24` memerlukan penulis sinkron.

Untuk penawaran PSK, bangun setiap identitas dengan `PskIdentity.new(identity, age)`, lalu teruskan identitas beserta binder pasangannya ke `OfferedPsks.new`. Kedua konstruktor mengembalikan `Result<..., CodecError>`. Satu identitas berisi 1–65.535 byte. `encode_binders` menulis satu byte panjang untuk setiap binder berukuran 32–255 byte. Penawaran kosong, binder yang lebih pendek dari 32 byte, atau jumlah identitas dan binder yang berbeda ditolak dengan `CodecError.InvalidValue`.

Konfigurasikan `ExactMatchResolver` dari `core.net.tls13.handshake.sni_resolver` dengan `with_exact(host, identity)`, `with_wildcard(pattern, identity)`, dan `with_default(identity)`. Setiap metode mengembalikan resolver yang telah dikonfigurasi; pola wildcard harus diawali `*.` atau `with_wildcard` membiarkan resolver tidak berubah. `ServerIdentity.new(chain, signer)` menyatukan rantai sertifikat berurutan leaf-pertama dan backend penandatanganan. Host persis memiliki prioritas lebih tinggi daripada wildcard, yang mencocokkan satu label tidak kosong. Nilai bawaan mencakup nama yang tidak cocok atau tidak ada. Resolver tanpa entri yang cocok maupun nilai bawaan mengembalikan `SniResolveError.NoMatch` atau `SniResolveError.NoSniProvided`.

Interpreter saat ini melaporkan kesalahan ketika melepaskan pegangan (handle) terakhir yang dimiliki terhadap `CertSigner` yang diimplementasikan secara dinamis.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← kompatibilitas middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Jebakan penelusuran middlebox yang sudah ditangani di dalam encoder:

- `legacy_version` selalu `0x0303`; versi sebenarnya masuk ke ekstensi `supported_versions`.
- `legacy_compression_methods` selalu `[0x00]`.
- `legacy_session_id` digemakan kembali oleh server di `legacy_session_id_echo`; nilai 32-byte adalah hal yang umum.

## ServerHello dan HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello dan HRR berbagi bentuk wire yang sama. Server menandakan "percobaan ulang diminta" dengan menyetel field `random` ke hash SHA-256 32-byte tetap dari `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Deteksi klien: bandingkan tepat-byte nilai acak yang diterima terhadap `HRR_RANDOM`. Server HARUS memancarkan nilai persis ini; lihat [`hrr_random_sentinel`](#references).

## Sentinel penurunan versi (§4.1.3) {#downgrade-sentinel-4-1-3}

Server berkemampuan TLS 1.3 yang terpaksa menegosiasikan 1.2 harus menyetel 8 byte terakhir `ServerHello.random` ke suatu sentinel:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Klien sadar-1.3 mendeteksi salah satu sentinel dalam ServerHello 1.2 dan membatalkan dengan `TlsError.ProtocolVersion`. Lihat [`version_codepoints`](#references).

## Hash transkrip (§4.4.1) {#transcript-hash-4-4-1}

Satu hash berjalan mengakumulasi setiap byte pesan jabat tangan dari `ClientHello1` hingga titik saat ini. `Transcript.snapshot()` mengembalikan `List<Byte>` milik sendiri sepanjang 32 byte untuk SHA-256 atau 48 byte untuk SHA-384. `HashKind` milik cipher suite mengimplementasikan `Clone`. Mengkloning pemilih tersebut mempertahankan algoritme untuk digunakan di transkrip maupun jadwal kunci. Pemanggil dapat menyimpan atau memodifikasi cuplikan sementara transkrip terus menerima lebih banyak pesan. HelloRetryRequest menyemai ulang transkrip dengan rekaman `message_hash` sintetis.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` mengganti hasher aktif dengan yang baru lalu memasukkan awalan 4-byte + `Hash(CH1)`. Lihat [`transcript_surface`](#references).

## MAC Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` adalah rahasia lalu lintas milik *penulis* pada tahap saat ini (`client_handshake_traffic_secret` untuk Finished klien, `server_handshake_traffic_secret` untuk Finished server). Tubuh pesan jabat tangan Finished persis berupa `verify_data` tanpa pembingkaian tambahan di luar pembungkus jabat tangan standar 4-byte.

Kedua mesin status jabat tangan memeriksa bahwa MAC memiliki panjang hash yang dinegosiasikan dan membandingkan byte-nya dalam waktu konstan. Setelah Finished klien yang valid, mesin status server dan keluaran penyelesaiannya berbagi sesi yang dinegosiasikan. Keluaran tersebut tetap menyimpan rahasia lalu lintas aplikasi klien dan server setelah mesin status dilepaskan.

Lihat [`finished_mac`](#references) dan [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Setelah pesan Certificate server, `WaitCertVerify.received_certificate()` meminjam leaf yang telah diurai dan `received_chain_der()` meminjam entri DER asli dalam urutan wire. Pada tahap ini rekan baru menyajikan byte-byte tersebut. Autentikasi rekan tetap memerlukan CertificateVerify, pemeriksaan rantai kepercayaan serta nama host, dan verifikasi Finished. `StepOutput.is_connected()` melaporkan apakah suatu langkah menghasilkan koneksi yang mapan.

Untuk mengodekan pesan Certificate server, teruskan entri DER sesuai urutan yang diinginkan ke `CertificateMessage.server_chain`. Encoder memancarkan konteks permintaan kosong dan daftar ekstensi per-entri yang kosong.

Tanda tangan dihitung atas:

```
64 × 0x20 (space padding)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

String konteks:

- `"TLS 1.3, server CertificateVerify"` (server → klien)
- `"TLS 1.3, client CertificateVerify"` (klien → server, mTLS)

Pesan `CertificateVerify` membawa:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 melarang SHA-1 dan PKCS#1 v1.5 untuk CertificateVerify; hanya skema RSA-PSS, ECDSA-SHA2, dan Ed25519/Ed448 yang memenuhi syarat. `SignatureScheme.is_valid_for_certificate_verify()` menegakkan aturan ini.

## Siklus penuh ClientHello → Finished {#clienthello-finished-round-trip}

Flight 1-RTT penuh (tanpa HRR, tanpa pemulihan sesi):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [optional ChangeCipherSpec middlebox dummy]
→ Finished
→ (application data)

← NewSessionTicket × N   (server dapat menunda ini)
```

RFC 8448 Lampiran A mengunci transkrip tepat-byte untuk alur ini — lihat [`rfc8448_simple_1rtt`](#references). Lampiran B mencakup varian pemulihan sesi / 0-RTT; Lampiran C mencakup varian HRR.

## Pasca-jabat tangan {#post-handshake}

- **KeyUpdate (§4.6.3):** meminta rotasi kunci; rekan SEBAIKNYA membalas dengan KeyUpdate miliknya sendiri. Kedua pihak menurunkan rahasia lalu lintas generasi berikutnya melalui `HKDF-Expand-Label(current, "traffic upd", "", len)`. Teorema V2 menuntaskan kewajiban monotonisitas (lihat [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** server menerbitkan materi pemulihan sesi yang terikat pada rahasia utama; dapat membawa ekstensi `early_data` yang mengiklankan `max_early_data_size` untuk 0-RTT.
- **CertificateRequest (§4.6.2):** autentikasi timbal balik pasca-jabat tangan — ekstensi `post_handshake_auth` klien ikut serta pada saat ClientHello.

Fungsi `core.net.tls13.handshake.ticket_issuer` yaitu `issue_post_handshake_ticket` dan `issue_post_handshake_tickets` menerima stempel waktu Unix tak bertanda dalam detik sebagai argumen terakhirnya. Server menyimpan stempel waktu tersebut di dalam tiket terenkripsi. Setiap tiket memakai keacakan OS baru untuk pengabur usia dan nonce-nya. Saat entropi OS gagal, penerbitan berhenti sebelum tiket dapat dikembalikan. Klien mencatat waktu penerimaan lokalnya dengan `Instant` monotonik saat membuat sesi.

`client_session_from_nst` membuat sesi klien dari `NewSessionTicket` yang diterima. Panggil `offer_identity(now)` pada sesi tersebut untuk menghasilkan identitas buram dan usia terselubung saat ini. Penerbit mengautentikasi masa berlaku, selubung usia, waktu terbit, dan batas data awal di dalam tiket terenkripsi. Masa berlaku maksimum adalah tujuh hari. Masa berlaku nol menonaktifkan pemulihan sesi.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` mengembalikan `Result<ResumedSession, ResumeVerifyError>`, dengan `selected_identity()` memberikan indeks identitas terpilih berbasis 0 dan `early_data_limit()` memberikan batas byte data awal. Selisih usia lebih dari sepuluh detik mengizinkan pemulihan sesi 1-RTT dengan batas data awal nol. Hanya identitas pertama yang ditawarkan yang dapat menerima data awal. Server tetap membutuhkan perlindungan putar ulang (replay protection) dari deployment-nya sebelum menerima 0-RTT. Binder yang tidak cocok pada tiket terpilih menggagalkan jabat tangan dengan `ResumeVerifyError.BinderMismatch`. Pemverifikasi melewati tiket kedaluwarsa, waktu terbit di masa depan, serta format tiket lama yang tidak membawa masa berlaku terautentikasi.

## Referensi {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
