---
sidebar_position: 3
title: "Ekstensi TLS 1.3 (RFC 8446 §4.2)"
description: "Katalog ekstensi TLS 1.3 lengkap beserta tata letak wire, aturan pembawa, GREASE, PSK, early data, dan parameter transpor QUIC."
status: unverified
status_detail: "Kodek ekstensi dan pembantu GREASE diimplementasikan di core.net.tls13.handshake.{extension, grease, psk} dan core.net.tls13.cert_compress; rangkaian codepoint named_group, sig_scheme, dan version berstatus stable sementara rangkaian ekstensi masih unverified."
locale: "id"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/id/docs/stdlib/net/tls/extensions"
---

# Ekstensi TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` memaparkan tipe jumlah `Extension` dan kodek sadar-konteks yang digunakan di seluruh pesan jabat tangan TLS 1.3. `decode_extensions_block(reader, ctx)` melakukan dispatch pada `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) sehingga ekstensi yang peka konteks (`supported_versions`, `key_share`, `early_data`) didekodekan menjadi varian pembawa persisnya.

Setiap ekstensi membungkus badannya dalam ID tipe 16-bit big-endian dan panjang bita 16-bit:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Mulai cepat {#quick-start}

Hasilkan ekstensi GREASE RFC 8701 dan validasi grup bernama serta skema tanda tangan TLS 1.3 yang didukung tanpa membuka soket:

```verum
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let ext = grease_extension(2_u64);
    assert(NamedGroup.X25519.is_supported());
    assert(NamedGroup.Secp256r1.is_supported());
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    assert(!SignatureScheme.RsaPkcs1Sha256.is_valid_for_certificate_verify());
    let _e = ext;
    print("tls13 extensions ok\n");
}
```

## Katalog ekstensi {#extension-catalogue}

| ID | Nama | Pembawa | Kodek / representasi |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Dipertahankan sebagai `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (terakhir), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` mempertahankan `compress_certificate` (`27`), `pre_shared_key` (`41`), dan `signed_certificate_timestamp` (`18`) sebagai payload `Extension.Unknown` sementara kodek khusus di `core.net.tls13.cert_compress` dan `core.net.tls13.handshake.psk` menyandikan dan mendekodekan badan RFC 8879 dan RFC 8446 §4.2.11 mereka secara langsung.

`core.net.tls13.handshake.grease.grease_extension(entropy)` memilih salah satu dari 16 pengidentifikasi GREASE RFC 8701 dari empat bit rendah masukan `UInt64`-nya (misalnya, `2` disandikan sebagai `2a 2a 00 00`). Ekstensi tidak dikenal mempertahankan pengidentifikasi dan badan mentahnya di seluruh dekode/enkode ulang; badan terpotong mengembalikan `CodecError.Truncated`.

## Key share (§4.2.8) — tiga pembawa {#key-share-4-2-8-three-carriers}

`key_share` memiliki tiga tata letak wire yang berbeda tergantung pada pesan pembawanya:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // berulang per grup yang ditawarkan

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // satu share terpilih

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // tanpa materi kunci
```

Varian `Extension` yang bersesuaian (bidang memiliki visibilitas `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) mendefinisikan codepoint untuk `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`), dan `Unknown(UInt16)`. `NamedGroup.is_supported()` mengembalikan `true` untuk `X25519`, `Secp256r1`, dan `Secp384r1`; `LocalDhePool` dan `compute_dhe` saat ini melakukan pertukaran kunci untuk `X25519` dan `Secp256r1` (meneruskan `Secp384r1` mengembalikan `TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Kedua ekstensi berbagi tata letak wire yang sama di bawah ID yang berbeda:

- `signature_algorithms` (`13`) — skema yang diterima untuk tanda tangan `CertificateVerify` milik peer.
- `signature_algorithms_cert` (`50`) — skema yang diterima untuk tanda tangan pada rantai sertifikat itu sendiri (bawaannya `signature_algorithms` bila tidak ada).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) mencakup `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, dan skema khusus sertifikat seperti `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` menolak SHA-1, RSA PKCS#1 v1.5, dan `Unknown`.

## `supported_versions` (§4.2.1) — dua pembawa {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 adalah `0x0304` (`TLS_1_3`), sementara `ClientHello.legacy_version` tetap `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` juga mendefinisikan `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) dan `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) untuk deteksi penurunan versi RFC 8446 §4.1.3.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` memaparkan `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`, dan `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // satu per identitas, keluaran HMAC-Hash
    }
}
```

Penurunan pengikat (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` mencakup segala sesuatu hingga dan tidak termasuk blok pengikat. Pilih `BinderFlavor.ResumptionBinder` untuk tiket sesi dan `BinderFlavor.ExternalBinder` untuk PSK yang disediakan secara eksternal. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` menghitung `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Early data (§4.2.10) {#early-data-4-2-10}

ID ekstensi `42` muncul di tiga pembawa dengan dua bentuk wire:

- **`ClientHello` dan `EncryptedExtensions`**: badan kosong (0 bita), direpresentasikan sebagai `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: `max_early_data_size` big-endian 4-bita (`UInt32`), mengiklankan anggaran bita 0-RTT maksimum untuk pelanjutan.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Parameter transpor QUIC (RFC 9001 §8.2) dan batas ukuran rekaman (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: membungkus urutan bita buram yang dihasilkan oleh `core.net.quic.transport_params.encode` dan meneruskannya apa adanya di antara jabat tangan TLS 1.3 dan QUIC.
- **`record_size_limit` (`28`)**: membawa batas 16-bit (`Extension.RecordSizeLimitExt { limit }`), dibatasi di atas oleh `16384` (2¹⁴) dan direkomendasikan minimal `64` untuk menghindari fragmentasi peringatan.

## Penyaluran ekstensi tidak dikenal dan GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` mempertahankan ekstensi yang tidak dikenali untuk GREASE dan kompatibilitas ke depan. Bidangnya bersifat privat bagi `core.net.tls13.handshake.extension`; pemanggil mengonstruksi nilai GREASE dengan `grease_extension` atau meneruskan nilai `Extension.Unknown` yang didekodekan langsung ke `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.handshake.codec.{CodecError};

fn encode_grease() -> Result<List<Byte>, CodecError> {
    let ext = grease_extension(2_u64);
    let mut out: List<Byte> = [];
    encode_extension(&ext, &mut out)?;  // [0x2A, 0x2A, 0x00, 0x00]
    Result.Ok(out)
}
```

## Lihat juga {#see-also}

- [Ringkasan `core.net.tls13`](/id/docs/stdlib/net/tls/) — peta modul dan status kesesuaian.
- [Mesin status jabat tangan](/id/docs/stdlib/net/tls/handshake) — bagaimana ekstensi menggerakkan `ClientSm` dan `ServerSm`.
- [Parameter transpor QUIC](/id/docs/stdlib/net/quic/transport-params) — format wire yang dibawa di dalam ekstensi `57`.
