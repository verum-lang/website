---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Implementasi Verum murni dari RFC 8446, RFC 8449, dan RFC 8879 dengan fase jabat tangan bertipe, jadwal kunci HKDF linear, dan primitif X25519/Ed25519 Verum murni."
status: partial
status_detail: "Submodul codepoint (alert, cipher_suite, named_group, sig_scheme, version) berstatus stable di bawah interpreter; rangkaian payung tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext}, dan session.state memiliki cakupan interpreter partial; kesetaraan AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/id/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` adalah mesin protokol TLS 1.3 Verum murni milik Verum (**Ring 5 — domain** di `core/rings.toml`). Modul ini menopang fasad aliran [`core.net.tls`](/id/docs/stdlib/net#tls-transport) tingkat tinggi (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, dan `SystemCerts` dengan `SSL_CERT_FILE` serta pemuatan bundel CA platform) tanpa memerlukan pustaka TLS C eksternal.

## Memilih lapisan TLS 1.3 {#choosing-a-tls13-layer}

| Kebutuhan | Modul | Tipe & titik masuk utama |
| --- | --- | --- |
| Soket TLS klien/server tingkat tinggi dengan CA akar sistem | [`core.net.tls`](/id/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Sesi klien/server sans-I/O bertipe (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Mesin status jabat tangan RFC 8446 langsung, ekstensi, dan perutean SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Jadwal kunci HKDF linear dan hashing transkrip | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Perlindungan rekaman, pembingkaian, dan negosiasi penyandi/grup/tanda tangan | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Data awal 0-RTT, tiket sesi, dan perlindungan replay | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Mulai cepat {#quick-start}

Negosiasikan suite penyandi TLS 1.3 dan validasi kapabilitas tanda tangan Ed25519 tanpa membuka soket jaringan:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Penyelarasan spesifikasi {#specification-alignment}

| Spesifikasi | Judul | Ruang lingkup |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Lapisan rekaman, mesin status jabat tangan, jadwal kunci HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Penyelarasan jejak tingkat-wire |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Ekstensi `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Pembantu *greasing* ekstensibilitas |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Ekstensi `compress_certificate` dan pesan sertifikat terkompresi |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitif penurunan jadwal kunci |

TLS 1.3 di Verum menekankan dua properti struktural:

1. **Sesi dan fase jabat tangan bertipe** — `TlsClient<Phase>` dan `TlsServer<Phase>` membawa fase siklus hidupnya (`Handshaking`, `Established`, `Closed`) di tingkat tipe, dan `ClientSm` / `ServerSm` menyandikan setiap langkah jabat tangan RFC 8446 sebagai varian status eksplisit.
2. **Jadwal kunci bertahap dan transkrip monotonik** — `EarlySecret`, `HandshakeSecret`, `MasterSecret`, dan `TrafficSecret` adalah tipe berbeda yang mengonsumsi snapshot `Transcript`, sehingga mencegah penyalahgunaan rahasia lintas tahap.

## Peta modul {#module-map}

| Urusan | Modul | Tipe & fungsi utama |
| --- | --- | --- |
| Lapisan rekaman | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Jadwal kunci | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Mesin status jabat tangan | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias dari `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Sesi bertipe | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Suite penyandi | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Grup bernama | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Skema tanda tangan | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Ekstensi | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Peringatan & galat | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT & pelanjutan | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Perutean SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Kompresi sertifikat | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` dan pembantu codepoint RFC 8701 |

## Alur sesi bertipe {#typed-session-flow}

Bangun konfigurasi klien dengan `TrustStore` aplikasi, nilai CSPRNG 32-bita segar untuk `ClientHello.random`, serta grup bernama, suite penyandi, skema tanda tangan, dan protokol ALPN yang ditawarkan:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` memulai jabat tangan dan mengembalikan `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` yang membawa bita jabat tangan `ClientHello` keluar. Masukkan setiap pesan jabat tangan peer yang telah didekodekan ke `progress(self, &inbound) -> Result<Progress, TlsError>` (yang mengonsumsi pegangan saat ini). Panggil `take_pending()` pada sesi yang dikembalikan di dalam `Progress.Continue` atau `Progress.Done` untuk menguras bita jabat tangan keluar yang mengantre satu kali; penerbangan klien terakhir membawa `Finished`, yang dilindungi oleh lapisan rekaman di bawah kunci lalu lintas jabat tangan klien sebelum mengirimkan data aplikasi ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

`TlsClient<Established>` atau `TlsServer<Established>` yang sudah terjalin memaparkan `write(&mut self, data: &[Byte])` dan `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` meminjam ringkasan negosiasi selama masa hidup server yang tertutup. Baik pertukaran kunci X25519 maupun penandatanganan/verifikasi Ed25519 (`core.security.ecc.ed25519`) berjalan dalam Verum murni tanpa pustaka kriptografi C eksternal.

## Jadwal kunci (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Jadwal kunci adalah rantai HKDF linear dengan tipe berbeda untuk setiap tahap sehingga kekeliruan rahasia lintas tahap ditolak pada waktu kompilasi:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret`, dan `TrafficSecret` berada di `core.net.tls13.keyschedule.schedule` dan mendukung baik `HashKind.Sha256` maupun `HashKind.Sha384`.

## Invarian protokol {#protocol-invariants}

Arsitektur modul menegakkan invarian inti RFC 8446 berikut di seluruh tipe dan kodeknya:

| Invarian | Ditegakkan di |
| --- | --- |
| Penghitung urutan AEAD per arah meningkat secara monotonik dan gagal tertutup pada luapan `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Nonce AEAD per rekaman sama dengan IV statis 12-bita di-XOR penghitung urutan 64-bit big-endian (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` unik dan tidak kosong; SHA-1 dan RSA PKCS#1 v1.5 ditolak untuk `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Setiap `CipherSuite` dipetakan secara bersih ke pasangan `(AeadKind, HashKind)` RFC 8446-nya | `core.net.tls13.cipher_suite` |
| `Transcript` memanjang secara monotonik dan disemai ulang melalui `message_hash` sintetis pada HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Sentinel penurunan versi (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) membatalkan jabat tangan yang diturunkan versinya (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| `ReplayCache` filter-Bloom dua-ember yang berputar mencakup jendela kesegaran penuh dengan tumpang tindih tenggang (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Verifikasi MAC *constant-time* untuk `Finished` dan pengikat PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Penanganan penyangga rahasia"}
`SecretBytes` membungkus `List<Byte>` sebagai pembawa rahasia bertipe; penolakan otomatis saat drop belum dipancarkan oleh kompilator, sehingga pemanggil dengan persyaratan pembersihan memori yang ketat harus menimpa penyangga sensitif secara eksplisit sebelum men-drop-nya.
:::

## 0-RTT dan pelanjutan sesi {#0-rtt-and-session-resumption}

Setelah menerima `Finished` dari klien, server dapat menerbitkan satu atau beberapa pesan `NewSessionTicket` melalui `core.net.tls13.handshake.ticket_issuer`. Pada klien yang sudah terjalin, `recv` memaparkan kejadian pasca-jabat tangan terbaru melalui `last_post_handshake()`. Saat metode tersebut mengembalikan `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, ambil alih kepemilikan tiket sebelum memproses pesan pasca-jabat tangan berikutnya atau memanggil `close()` (yang beralih ke `TlsClient<Closed>`, di mana `last_post_handshake()` tidak lagi dipaparkan).

`TlsClient.new(config)` selalu memulai jabat tangan 1-RTT baru; konstruktor klien-lanjutan publik yang menyajikan tiket tersimpan dan mengirimkan data aplikasi awal belum dipaparkan pada `TlsClient`. Verifikasi PSK sisi server (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) dan anti-replay 0-RTT (filter Bloom berputar `ReplayCache` dan pelacakan tiket sekali pakai) tersedia sebagai komponen sans-I/O.

## Autentikasi pasca-jabat tangan & offload kTLS {#post-handshake-authentication-ktls-offload}

- **Autentikasi pasca-jabat tangan (RFC 8446 §4.6.2)**: `core.net.tls13.handshake.extension` memodelkan ekstensi wire `Extension.PostHandshakeAuthExt` (ID 49) dan `core.net.tls13.handshake.messages` menyandikan/mendekodekan `CertificateRequest` (tipe 13). Autentikasi ulang klien pasca-jabat tangan otomatis belum dihubungkan ke `TlsClient`/`TlsServer`.
- **Offload Kernel TLS (kTLS)**: kTLS dipaparkan pada pembungkus aliran [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/id/docs/stdlib/net#tls-transport) alih-alih di dalam `core.net.tls13.record`. Setelah jabat tangan TLS 1.3 selesai pada soket Linux, `enable_ktls` memasang kunci lalu lintas yang dinegosiasikan ke soket kernel sehingga pembacaan dan penulisan berikutnya memindahkan AEAD ke kernel sambil tetap menjaga logika jabat tangan, pembaruan kunci, dan peringatan di Verum.

## Halaman pendalaman {#deep-dive-pages}

- [Mesin status jabat tangan (RFC 8446 §4)](/id/docs/stdlib/net/tls/handshake) — progres `ClientSm` / `ServerSm`, pesan jabat tangan, pelipatan transkrip, penyemaian ulang HRR, MAC `Finished`, `CertificateVerify`, dan verifikasi tiket pelanjutan.
- [Ekstensi (RFC 8446 §4.2)](/id/docs/stdlib/net/tls/extensions) — katalog ekstensi dengan tata letak wire, konteks pembawa, GREASE, PSK, early data, dan parameter transpor QUIC.
- [Jadwal kunci (RFC 8446 §7)](/id/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, penurunan early/handshake/master, kunci lalu lintas, dan rotasi `KeyUpdate`.
- [Lapisan rekaman (RFC 8446 §5)](/id/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, padding plaintext dalam, seal/open `AeadState`, konstruksi nonce, dan `HandshakeReassembler`.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.net.tls13` (payung) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Lihat juga {#see-also}

- [`core.net.tls`](/id/docs/stdlib/net#tls-transport) — `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, dan `enable_ktls` tingkat tinggi.
- [`core.net.quic`](/id/docs/stdlib/net/quic/) — QUIC membawa `core.net.tls13.handshake` di dalam bingkai `CRYPTO`.
- [`core.net.h3`](/id/docs/stdlib/net/http3/) — HTTP/3 yang dinegosiasikan ALPN dan dilapiskan di atas QUIC.
- [`core.security`](/id/docs/stdlib/security/overview) — `TrustStore.verify` X.509, AEAD, kurva, dan primitif HKDF.
