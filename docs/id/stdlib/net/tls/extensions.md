---
sidebar_position: 3
title: "Ekstensi TLS 1.3 (RFC 8446 §4.2)"
description: "Katalog ekstensi lengkap beserta tata letak wire, aturan pembawa, dan KAT tepat-byte."
locale: "id"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/id/docs/stdlib/net/tls/extensions"
---

# Ekstensi TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` memaparkan tipe jumlah `Extension` dan codec sadar-konteks yang digunakan oleh lapisan jabat tangan TLS 1.3. `decode_extensions_block(reader, ctx)` melakukan dispatch berdasarkan pembawa `ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`) sehingga ekstensi yang bergantung pada konteks (`supported_versions`, `key_share`, dan `early_data`) didekodekan menjadi varian pembawa yang tepat.

Setiap ekstensi membungkus tubuhnya dalam awalan panjang `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Katalog ekstensi {#extension-catalogue}

| ID | Nama | Pembawa | Codec | KAT |
|---:|------|---------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | tidak langsung melalui [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | konstanta + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (terakhir), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` mempertahankan `compress_certificate` (27), `pre_shared_key` (41), dan `signed_certificate_timestamp` (18) sebagai payload `Extension.Unknown`, sementara codec khusus di `core.net.tls13.cert_compress` dan `core.net.tls13.handshake.psk` mengodekan dan mendekodekan tubuh RFC 8879 dan RFC 8446 §4.2.11 secara langsung.

`core.net.tls13.handshake.grease.grease_extension(entropy)` memilih salah satu dari 16 pengenal GREASE menggunakan empat bit rendah dari masukan `UInt64`-nya. Misalnya, masukan `2` dikodekan sebagai `2a 2a 00 00`, sebuah pengenal yang diikuti tubuh berpanjang nol. Dekoder ekstensi mempertahankan pengenal dan tubuh ekstensi yang tidak dikenal saat pengodean ulang. Tubuh yang terpotong mengembalikan `CodecError.Truncated`.

## Pertukaran kunci (§4.2.8) — tiga pembawa {#key-share-4-2-8-three-carriers}

Ekstensi `key_share` memiliki tiga bentuk wire yang berbeda secara struktural tergantung pembawanya:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← diulang per grup yang ditawarkan

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← satu share yang dipilih

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← tanpa materi kunci
```

Varian ADT (field memiliki visibilitas `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) mendefinisikan titik kode untuk `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`), dan `Unknown(UInt16)`. `NamedGroup.is_supported()` mengembalikan `true` untuk grup yang dinegosiasikan secara aktif: `X25519`, `Secp256r1`, dan `Secp384r1`. Lihat [`named_group_codepoints`](#references).

## Algoritme tanda tangan vs signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Dua ekstensi dengan *tata letak wire yang identik* tetapi ID berbeda:

- `signature_algorithms` (13) — daftar penerimaan rekan untuk tanda tangan `CertificateVerify` pihak lawan.
- `signature_algorithms_cert` (50) — daftar penerimaan rekan untuk tanda tangan pada *rantai sertifikat* itu sendiri. Jika tidak ada, daftar ekstensi lainnya yang berlaku.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) mendefinisikan varian termasuk `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, dan varian khusus sertifikat seperti `RsaPkcs1Sha256`. Suatu skema sah untuk `CertificateVerify` jika dan hanya jika berada setelah TLS 1.2 (bukan SHA-1, bukan RSA PKCS#1 v1.5, dan bukan `Unknown`); `SignatureScheme.is_valid_for_certificate_verify()` menegakkan filter ini.

## Versi yang didukung (§4.2.1) — dua pembawa {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 adalah `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` selalu `0x0303` (sentinel `LEGACY_VERSION_TLS_1_2`). Versi yang dinegosiasikan berada di dalam ekstensi ini. Sentinel penurunan versi di `core.net.tls13.version` (§4.1.3) melengkapi pemeriksaan ini: `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) dan `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) terletak di 8 byte terakhir `ServerHello.random` dan memicu pembatalan saat terdeteksi oleh klien TLS 1.3.

## Kunci prabagi (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` membawa struktur pemulihan sesi (`PskIdentity`, `OfferedPsks`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`, `obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← satu per identitas, keluaran HMAC-Hash
    }
}
```

Komputasi binder (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` adalah seluruh isi hingga dan tidak termasuk blok binder itu sendiri. Gunakan `BinderFlavor.ResumptionBinder` untuk tiket dari `NewSessionTicket`, dan `BinderFlavor.ExternalBinder` untuk PSK yang disediakan secara eksternal.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` menghitung `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` untuk mengaburkan usia tiket jam dinding dari pengamat pasif.

Lihat [`psk_extension_encode_kat`](#references) dan [`binder_flavor_label`](#references).

## Data awal (§4.2.10) — tiga bentuk {#early-data-4-2-10-three-forms}

Satu ID ekstensi (42) muncul di tiga pesan pembawa dengan dua bentuk wire:

- **ClientHello + EncryptedExtensions:** tubuh kosong (0 byte), didekodekan sebagai `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** `max_early_data_size` 4-byte (`UInt32` big-endian) yang mengiklankan batas byte 0-RTT untuk pemulihan sesi berikutnya.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Lihat [`nst_early_data_ext_kat`](#references) dan [`early_data_budget`](#references).

## Parameter transport QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Ekstensi ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) membungkus string byte buram yang membawa wire parameter transport QUIC yang dihasilkan oleh `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Lapisan TLS meneruskan byte tersebut secara apa adanya; QUIC mengurai dan memvalidasinya selama pemrosesan jabat tangan. Lihat [`quic_tp_record_size_ext_kat`](#references).

## Batas ukuran rekaman (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Mengiklankan ukuran teks terang rekaman maksimum yang bersedia diterima oleh pengirim (`Extension.RecordSizeLimitExt { limit }`). Batas teks terang bagian dalam TLS 1.3 adalah 16384 (2¹⁴); `limit` HARUS setidaknya 64 untuk menghindari kerapuhan ukuran peringatan (alert). Lihat [`quic_tp_record_size_ext_kat`](#references).

## Penerusan ekstensi tak dikenal {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` mempertahankan tipe ekstensi apa pun yang tidak didekodekan secara struktural oleh `core.net.tls13.handshake.extension`, mendukung nilai GREASE dan kompatibilitas maju dengan ekstensi rekan yang tidak dikenali. Field-nya bersifat privat untuk `core.net.tls13.handshake.extension`; pemanggil membangun ekstensi penerusan GREASE melalui `grease_extension` atau menerima nilai `Extension.Unknown` dari `decode_extension` lalu meneruskannya ke `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Referensi {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/signature_algorithms_cert_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/key_share_extension_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_cookie_status_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_ke_mode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/post_handshake_auth_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/quic_tp_record_size_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/cert_compress_rfc8879.vr`
- `vcs/specs/L2-standard/net/tls13/grease_rfc8701.vr`
- `vcs/specs/L2-standard/net/tls13/named_group_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/signature_scheme_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
