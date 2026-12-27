---
sidebar_position: 3
title: "TLS 1.3 eklentileri (RFC 8446 §4.2)"
description: "Tel yerleşimi, taşıyıcı kuralları, GREASE, PSK, erken veri ve QUIC aktarım parametreleriyle eksiksiz TLS 1.3 eklenti kataloğu."
status: unverified
status_detail: "Eklenti kodekleri ve GREASE yardımcıları core.net.tls13.handshake.{extension, grease, psk} ve core.net.tls13.cert_compress içinde uygulanmıştır; named_group, sig_scheme ve version kod noktası paketleri kararlıyken eklenti paketleri doğrulanmamış durumdadır."
locale: "tr"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/tr/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 eklentileri — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension`, TLS 1.3 el sıkışma iletileri boyunca kullanılan `Extension` toplam türünü ve bağlama duyarlı kodeği sunar. `decode_extensions_block(reader, ctx)`, `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) üzerinde dağıtım yaparak bağlama duyarlı eklentilerin (`supported_versions`, `key_share`, `early_data`) tam taşıyıcı varyantlarına çözülmesini sağlar.

Her eklenti gövdesini 16 bit büyük-endian tür kimliği ve 16 bit bayt uzunluğu ile sarar:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Hızlı başlangıç {#quick-start}

Bir soket açmadan RFC 8701 GREASE eklentisi üretin ve desteklenen TLS 1.3 adlandırılmış grupları ile imza şemalarını doğrulayın:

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

## Eklenti kataloğu {#extension-catalogue}

| ID | Ad | Taşıyıcılar | Kodek / gösterim |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | `Extension.Unknown` olarak korunur |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (son), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension`; `compress_certificate` (`27`), `pre_shared_key` (`41`) ve `signed_certificate_timestamp` (`18`) eklentilerini `Extension.Unknown` yükleri olarak korurken, `core.net.tls13.cert_compress` ve `core.net.tls13.handshake.psk` içindeki özel kodekler RFC 8879 ve RFC 8446 §4.2.11 gövdelerini doğrudan kodlar ve çözer.

`core.net.tls13.handshake.grease.grease_extension(entropy)` işlevi, `UInt64` girdisinin düşük dört bitinden 16 RFC 8701 GREASE tanımlayıcısından birini seçer (örneğin `2`, `2a 2a 00 00` olarak kodlanır). Bilinmeyen eklentiler çözme/yeniden kodlama boyunca tanımlayıcılarını ve ham gövdelerini korur; kesilmiş gövdeler `CodecError.Truncated` döndürür.

## Anahtar paylaşımı (§4.2.8) — üç taşıyıcı {#key-share-4-2-8-three-carriers}

`key_share`, taşıyıcı iletiye bağlı olarak üç ayrı tel yerleşimine sahiptir:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // sunulan her grup için yinelenir

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // seçilen tek paylaşım

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // anahtar malzemesi yok
```

Karşılık gelen `Extension` varyantları (alanlar `public(in core.net.tls13.handshake)` görünürlüğüne sahiptir):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7); `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) ve `Unknown(UInt16)` kod noktalarını tanımlar. `NamedGroup.is_supported()`, `X25519`, `Secp256r1` ve `Secp384r1` için `true` döndürür; `LocalDhePool` ve `compute_dhe` şu anda `X25519` ve `Secp256r1` için anahtar değişimi gerçekleştirir (`Secp384r1` geçirilmesi `TlsError.IllegalParameter` döndürür).

## `signature_algorithms` karşılık `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Her iki eklenti de farklı kimlikler altında aynı tel yerleşimini paylaşır:

- `signature_algorithms` (`13`) — eşin `CertificateVerify` imzası için kabul edilen şemalar.
- `signature_algorithms_cert` (`50`) — sertifika zincirinin kendi üzerindeki imzalar için kabul edilen şemalar (yokluğunda varsayılan olarak `signature_algorithms` kullanılır).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`); `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` ve `RsaPkcs1Sha256` gibi yalnızca sertifika şemalarını içerir. `SignatureScheme.is_valid_for_certificate_verify()`, SHA-1, RSA PKCS#1 v1.5 ve `Unknown` değerlerini reddeder.

## `supported_versions` (§4.2.1) — iki taşıyıcı {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 değeri `0x0304` (`TLS_1_3`), `ClientHello.legacy_version` ise `0x0303` (`LEGACY_VERSION_TLS_1_2`) olarak kalır. `core.net.tls13.version` ayrıca RFC 8446 §4.1.3 sürüm düşürme algılaması için `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) ve `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) sabitlerini tanımlar.

## Ön paylaşımlı anahtar (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk`; `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` ve `obfuscated_ticket_age` öğelerini sunar:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // kimlik başına bir tane, HMAC-Hash çıktısı
    }
}
```

Bağlayıcı türetme (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` bağlayıcılar bloğuna kadar olan ve bu bloğu hariç tutan her şeyi kapsar. Oturum biletleri için `BinderFlavor.ResumptionBinder` ve harici olarak sağlanan PSK'lar için `BinderFlavor.ExternalBinder` seçin. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` ise `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` hesaplar.

## Erken veri (§4.2.10) {#early-data-4-2-10}

42 numaralı eklenti kimliği iki tel biçimiyle üç taşıyıcıda görünür:

- **`ClientHello` ve `EncryptedExtensions`**: boş gövde (0 bayt), `EarlyDataIndication.EarlyDataClient` olarak temsil edilir.
- **`NewSessionTicket`**: sürdürme için azami 0-RTT bayt bütçesini duyuran 4 baytlık büyük-endian `max_early_data_size` (`UInt32`).

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC aktarım parametreleri (RFC 9001 §8.2) ve kayıt boyutu sınırı (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: `core.net.quic.transport_params.encode` tarafından üretilen opak bayt dizisini sarar ve bunu TLS 1.3 el sıkışması ile QUIC arasında olduğu gibi iletir.
- **`record_size_limit` (`28`)**: `16384` (2¹⁴) ile yukarıdan sınırlandırılmış ve uyarı parçalanmasını önlemek için en az `64` olması önerilen 16 bitlik bir sınır (`Extension.RecordSizeLimitExt { limit }`) taşır.

## Bilinmeyen ve GREASE eklenti doğrudan geçişi {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }`, GREASE ve ileriye dönük uyumluluk için tanınmayan eklentileri korur. Alanları `core.net.tls13.handshake.extension` modülüne özeldir; çağıranlar `grease_extension` ile GREASE değerleri oluşturur veya çözülen `Extension.Unknown` değerlerini doğrudan `encode_extension` işlevine geçirir:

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

## Ayrıca bakınız {#see-also}

- [`core.net.tls13` genel bakış](/tr/docs/stdlib/net/tls/) — modül haritası ve uyumluluk durumu.
- [El sıkışma durum makinesi](/tr/docs/stdlib/net/tls/handshake) — eklentilerin `ClientSm` ve `ServerSm` makinelerini nasıl sürdüğü.
- [QUIC aktarım parametreleri](/tr/docs/stdlib/net/quic/transport-params) — 57 numaralı eklenti içinde taşınan tel biçimi.
