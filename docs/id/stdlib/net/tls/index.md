---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementasi Verum murni untuk RFC 8446 + RFC 8449 + RFC 8879 dengan fase jabat tangan bertipe, transkrip terbukti-penyempurnaan, dan invarian sesi terperiksa SMT."
locale: "id"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/id/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Implementasi Verum murni untuk TLS 1.3 yang menopang fasad aliran
tingkat tinggi [`core.net.tls`](/id/docs/stdlib/net#tls-transport) (`TlsStream`,
`TlsConfig`, dan `SystemCerts` dengan pemuatan `SSL_CERT_FILE` dan bundel
CA platform) melalui jalur pemrosesan bertipe penuh yang terverifikasi
penyempurnaan. Modul ini mengikuti spesifikasi berikut:

| Spesifikasi | Judul | Cakupan |
|-------------|-------|---------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Lapisan rekaman, jabat tangan, jadwal kunci, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Cakupan KAT tingkat byte |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Ekstensi `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interoperabilitas dengan kompresi brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitif jadwal kunci |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | Semantik early-data DTLS 1.3 | Dirujuk silang oleh QUIC 0-RTT |

Desain TLS 1.3 di Verum memiliki dua perbedaan yang disengaja dari
implementasi cermin-wire:

1. **Fase jabat tangan bertipe** — nilai sesi membawa status jabat
   tangannya sebagai parameter tipe. Perpindahan dari `Handshaking` ke
   `Established` adalah transisi tipe, bukan pemeriksaan waktu jalan.
2. **Hash transkrip sebagai parameter dependen** — setiap pesan jabat
   tangan diindeks oleh hash awalan yang harus ditempelkan padanya,
   sehingga bug ketidakcocokan transkrip (misalnya bergaya Lucky-13)
   menjadi kesalahan waktu kompilasi, bukan pembatalan protokol waktu
   jalan.

## Peta modul {#module-map}

| Aspek | Modul | Tipe utama |
|-------|-------|------------|
| Lapisan rekaman | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Jadwal kunci | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Penggerak jabat tangan | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Sesi bertipe | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Cipher suite | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Grup bernama | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Skema tanda tangan | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Ekstensi | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Peringatan (alert) | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / pemulihan sesi | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Autentikasi pasca-jabat tangan | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, pemicu CertificateRequest |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, bloom-filter + strike-register |
| Penyerahan kTLS | `core.net.tls13.record.ktls` | Lapisan rekaman yang di-offload ke kernel Linux 5.x |

## Alur sesi bertipe {#typed-session-flow}

Bangun konfigurasi klien dengan penyimpanan kepercayaan aplikasi, nilai
CSPRNG 32-byte baru untuk ClientHello.random, serta grup, cipher suite,
skema tanda tangan, dan protokol ALPN yang akan ditawarkan.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` memulai jabat tangan dan mengembalikan sesi
jabat tangan beserta byte ClientHello keluarannya. Teruskan satu pesan
jabat tangan yang telah didekodekan ke `progress`. Panggil `take_pending()`
pada sesi yang dikembalikan oleh `Progress.Continue` maupun
`Progress.Done`. Metode ini memindahkan pesan jabat tangan yang
mengantre satu kali. Flight klien terakhir mencakup Finished. Lapisan
rekaman harus melindungi pesan tersebut dengan kunci lalu lintas jabat
tangan klien sebelum mengirimkan data aplikasi.
[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Klien atau server yang telah mapan memaparkan `write` dan `recv`.
`TlsServer<Closed>.connected_summary()` meminjamkan ringkasan negosiasi
selama masa hidup server yang tertutup. Baik penurunan key-share
X25519 (`verum.x25519.scalar_mult`) maupun penandatanganan/verifikasi
Ed25519 (`core.security.ecc.ed25519`) dieksekusi tanpa pustaka
kriptografi C eksternal.

## Jadwal kunci (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Jadwal kunci berupa rantai HKDF linear. Setiap penurunan merupakan
fungsi terpisah sehingga pelabelan rahasia yang keliru (misalnya
menurunkan rahasia `c hs traffic` dari `server_handshake_secret`)
tertangkap oleh sistem tipe:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Ketiga titik masuk (`early_secret`, `handshake_secret`,
`master_secret`) merupakan tipe yang berbeda; `derive_secret` bersifat
parametrik-modul terhadap hash (`Sha256`, `Sha384`).

## Kontrak penyempurnaan (V1–V9) {#refinement-contracts-v1-v9}

Invarian yang dikodekan pada tingkat tipe dan dituntaskan oleh `verum verify`:

| # | Invarian | Modul |
|---|----------|-------|
| V1 | Nomor urut rekaman monotonik (per arah) | `record` |
| V2 | Nonce AEAD = IV statis xor penghitung urutan (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` unik + tidak kosong | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` cocok dengan jenis hash (invarian tupel TLS 1.3) | `cipher_suite` |
| V5 | Hash transkrip memanjang secara monotonik | `handshake.transcript` |
| V6 | CertificateRequest autentikasi pasca-jabat tangan diizinkan pada 0 atau lebih posisi | `handshake.post_handshake_auth` |
| V7 | Jendela anti-replay `(psk_id, hash ClientHello)` tidak pernah menyusut | `handshake.zero_rtt_antireplay` |
| V8 | Tingkat peringatan (`Warning`/`Fatal`) mencakup seluruh enum deskripsi | `alert` |
| V9 | Batas pembaruan kunci ≥ batas kerahasiaan | dibagikan dengan `key_update` QUIC |

Setiap invarian memiliki berkas teorema di bawah
`vcs/specs/L2-standard/net/tls13/`. Pembuktiannya bergantung pada HKDF
yang diaksiomakan terhadap spesifikasi RFC 5869-nya (terlihat melalui
`verum audit --framework-axioms`).

## 0-RTT / pemulihan sesi {#0-rtt-resumption}

Server dapat mengirimkan NewSessionTicket setelah menerima Finished dari
klien. Pada klien yang telah mapan, `recv` menyediakan peristiwa
pasca-jabat tangan terbaru melalui `last_post_handshake()`. Ketika
peristiwa tersebut adalah `NewSession(ticket)`, pemanggil memiliki tiket
tersebut. Ambil tiket itu sebelum memproses pesan pasca-jabat tangan
berikutnya atau menutup sesi. `close` menghapus peristiwa ini.
[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` memulai jabat tangan baru. Penyajian tiket
tersimpan dan pengiriman data aplikasi awal memerlukan konstruktor
klien-pemulihan, yang tidak disediakan oleh API publik.

Server harus menegakkan anti-replay. `zero_rtt_antireplay` menawarkan
dua strategi — tiket sekali pakai (hangus pada pemakaian pertama) dan
deduplikasi bloom-filter atas `(psk_id, ClientHello-hash)` — sesuai
RFC 8446 §8.

## Autentikasi pasca-jabat tangan (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` memungkinkan server
menerbitkan `CertificateRequest` kapan saja setelah jabat tangan
selesai. Sesi bertipe membawa parameter bayangan `HasClientAuth` yang
berubah setelah klien mengirim pesan `Certificate` pasca-jabat
tangannya, sehingga lapisan aplikasi dapat menegaskan
`client.is_authenticated()` dalam konteks bertipe penyempurnaan.

## Offload kTLS {#ktls-offload}

`core.net.tls13.record.ktls` memaparkan lapisan rekaman yang di-offload
ke kernel Linux 5.x: setelah jabat tangan selesai,
`TlsClient<Established>` dapat menyerahkan kunci lalu lintasnya ke
kernel melalui `setsockopt(TLS_TX)` / `setsockopt(TLS_RX)`.
`write`/`read` berikutnya lalu melewati I/O `TcpStream` biasa — kernel
yang menerapkan AEAD. Hal ini menghemat satu penyalinan pada bidang data
tanpa melemahkan jaminan mesin status TLS 1.3 (jabat tangan, pembaruan
kunci, peringatan, dan autentikasi pasca-jabat tangan semuanya tetap
berada di Verum).

## Pengujian {#testing}

- Jejak RFC 8448 tingkat byte:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Pengujian peringatan menguji setiap deskripsi peringatan pada kedua
  tingkat.
- Pengujian unit cache anti-replay menyimulasikan bloom filter berisi
  10⁶ entri dan memverifikasi laju positif palsu.

## Halaman pendalaman {#deep-dive-pages}

- [Mesin status jabat tangan (RFC 8446 §4)](/id/docs/stdlib/net/tls/handshake) — progresi
  klien / server berstatus-bertipe, seluruh 10 pesan jabat tangan,
  pelipatan hash transkrip + penyemaian ulang HRR, MAC Finished, konteks
  CertificateVerify.
- [Ekstensi (RFC 8446 §4.2)](/id/docs/stdlib/net/tls/extensions) — katalog
  lengkap beserta tata letak wire: SNI, ALPN, key_share,
  supported_versions, PSK, early_data, signature_algorithms(_cert),
  cookie, status_request, record_size_limit, quic_transport_parameters.
- [Jadwal kunci (RFC 8446 §7)](/id/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, rantai early → handshake → master, teorema V1/V2.
- [Lapisan rekaman (RFC 8446 §5)](/id/docs/stdlib/net/tls/record-layer) — header
  luar TLSPlaintext, TLSInnerPlaintext, seal/open AEAD, konstruksi
  nonce, sifat monotonik V8.

## Lihat juga {#see-also}

- [`core.net.quic`](/id/docs/stdlib/net/quic/) — QUIC mengonsumsi
  `tls13.handshake` melalui bingkai CRYPTO; permukaan `session`
  digunakan kembali.
- [`core.net.h3`](/id/docs/stdlib/net/http3/) — HTTP/3 yang
  dinegosiasikan dengan ALPN berjalan di atasnya.
- [`core.security`](/id/docs/stdlib/security/overview) — validasi rantai
  sertifikat (`TrustStore.verify(...)`) serta primitif cipher / AEAD /
  KDF yang dikonsumsi jadwal kunci.

## Status {#status}

`core.net.tls13` mengimplementasikan mesin status jabat tangan 1-RTT dan
0-RTT RFC 8446, jadwal kunci HKDF, HelloRetryRequest, autentikasi
pasca-jabat tangan sisi server, cache anti-replay (strategi bloom-filter
dan strike-register), perlindungan rekaman, dan offload kTLS Linux, yang
didukung oleh primitif X25519 dan Ed25519 Verum murni.

Cakupan kesesuaian di seluruh submodul `core.net.tls13` bersifat parsial
di dalam interpreter, dan konstruktor klien-pemulihan untuk menyajikan
tiket tersimpan bersama data aplikasi awal belum dipaparkan pada API
publik `TlsClient`. Periksa `core-tests/INVENTORY.md` untuk status
kesesuaian per submodul, serta `vcs/specs/L2-standard/net/tls13/` untuk
jejak jawaban yang diketahui RFC 8448 dan teorema penyempurnaan yang
dituntaskan dengan SMT (`V1`, `V2`, `V8`).

Kebersihan keamanan di seluruh modul menegakkan pembandingan rahasia
dalam waktu konstan, penghapusan menjadi nol saat pelepasan (zeroisation
on drop) untuk buffer byte rahasia, pencegahan penurunan versi protokol,
entropi CSPRNG platform, perlindungan putar ulang 0-RTT, serta penolakan
masukan yang rusak.
