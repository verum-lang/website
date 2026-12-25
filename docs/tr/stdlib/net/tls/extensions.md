---
sidebar_position: 3
title: "TLS 1.3 eklentileri (RFC 8446 §4.2)"
description: "Tel yerleşimi, taşıyıcı kuralları ve bayt düzeyinde tam KAT’larla eksiksiz eklenti kataloğu."
locale: "tr"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/tr/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 eklentileri — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension`, TLS 1.3 el sıkışma katmanı tarafından
kullanılan `Extension` toplam türünü ve bağlama duyarlı kodeği dışa açar.
`decode_extensions_block(reader, ctx)`, taşıyıcı `ExtensionContext`
(`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`) üzerinde dağıtım yaparak bağlama bağımlı eklentilerin
(`supported_versions`, `key_share` ve `early_data`) tam olarak doğru taşıyıcı
varyantına çözülmesini sağlar.

Her eklenti gövdesini bir `u16` uzunluk ön ekiyle sarar:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Eklenti kataloğu {#extension-catalogue}

| ID | Ad | Taşıyıcılar | Kodek | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | [`certificate_request_encode`](#references) üzerinden dolaylı |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | sabit + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (son), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension`, `compress_certificate` (27), `pre_shared_key` (41) ve
`signed_certificate_timestamp` (18) eklentilerini `Extension.Unknown` yükleri
olarak korurken `core.net.tls13.cert_compress` ve
`core.net.tls13.handshake.psk` içindeki adanmış kodekler RFC 8879 ve RFC 8446
§4.2.11 gövdelerini doğrudan kodlar ve çözer.

`core.net.tls13.handshake.grease.grease_extension(entropy)`, `UInt64`
girdisinin en düşük dört bitini kullanarak 16 GREASE tanımlayıcısından birini
seçer. Örneğin `2` girdisi `2a 2a 00 00` şeklinde kodlanır; yani bir tanımlayıcı
ve ardından sıfır uzunluklu bir gövde gelir. Eklenti çözücüsü, yeniden kodlama
sırasında bilinmeyen bir eklentinin tanımlayıcısını ve gövdesini korur. Kesilmiş
bir gövde `CodecError.Truncated` döndürür.

## Anahtar paylaşımı (§4.2.8) — üç taşıyıcı {#key-share-4-2-8-three-carriers}

`key_share` eklentisi taşıyıcıya bağlı olarak yapısal olarak birbirinden farklı
üç tel biçimine sahiptir:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← sunulan her grup için yinelenir

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← tek seçili paylaşım

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← anahtar malzemesi yok
```

ADT varyantları (alanlar `public(in core.net.tls13.handshake)` görünürlüğüne sahiptir):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7), `X25519`
(`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1`
(`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`),
`Ffdhe4096` (`0x0102`) ve `Unknown(UInt16)` için kod noktalarını tanımlar.
`NamedGroup.is_supported()` etkin biçimde müzakere edilen gruplar için `true`
döndürür: `X25519`, `Secp256r1` ve `Secp384r1`. Bkz.
[`named_group_codepoints`](#references).

## signature_algorithms ve signature_algorithms_cert karşılaştırması (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

*Özdeş tel yerleşimine* ancak farklı ID’lere sahip iki eklenti:

- `signature_algorithms` (13) — eşin, karşı tarafın `CertificateVerify`
  imzası için kabul listesi.
- `signature_algorithms_cert` (50) — eşin, *sertifika zincirinin* kendi
  üzerindeki imzalar için kabul listesi. Yoksa diğer eklentinin listesi
  uygulanır.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3),
`EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`,
`RsaPssPssSha256`, `Ed25519Scheme` ve `RsaPkcs1Sha256` gibi yalnızca sertifikaya
özgü varyantları tanımlar. Bir şema yalnızca TLS 1.2 sonrası ise (SHA-1 yok,
RSA PKCS#1 v1.5 yok ve `Unknown` değilse) `CertificateVerify` için yasal
sayılır; `SignatureScheme.is_valid_for_certificate_verify()` bu filtreyi uygular.

## Desteklenen sürümler (§4.2.1) — iki taşıyıcı {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 değeri `0x0304` (`TLS_1_3`) olup `ClientHello.legacy_version` her
zaman `0x0303` (`LEGACY_VERSION_TLS_1_2` nöbetçisi) değerindedir. Müzakere
edilen sürüm bu eklentide yer alır. `core.net.tls13.version` (§4.1.3) içindeki
sürüm düşürme nöbetçileri denetimi tamamlar: `DOWNGRADE_SENTINEL_TLS12`
(`"DOWNGRD\x01"`) ve `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`),
`ServerHello.random` alanının son 8 baytında bulunur ve bir TLS 1.3 istemcisi
tarafından algılandığında durdurmayı tetikler.

## Ön paylaşımlı anahtar (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` oturum sürdürme yapılarını taşır (`PskIdentity`,
`OfferedPsks`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← kimlik başına bir tane, HMAC-Hash çıktısı
    }
}
```

Bağlayıcı (binder) hesaplaması (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)`, bağlayıcılar bloğunun kendisine kadar olan ve onu dışarıda
bırakan her şeydir. `NewSessionTicket` biletleri için
`BinderFlavor.ResumptionBinder`, dışarıdan sağlanan PSK’lar için ise
`BinderFlavor.ExternalBinder` kullanın.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)`, pasif gözlemcilerden
gerçek saat bilet yaşını gizlemek için
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` işlemini hesaplar.

Bkz. [`psk_extension_encode_kat`](#references) ve
[`binder_flavor_label`](#references).

## Erken veri (§4.2.10) — üç biçim {#early-data-4-2-10-three-forms}

Tek bir eklenti ID’si (42), iki tel biçimiyle üç taşıyıcı iletide görünür:

- **ClientHello + EncryptedExtensions:** boş gövde (0 bayt),
  `EarlyDataIndication.EarlyDataClient` olarak çözülür.
- **NewSessionTicket:** bir sonraki sürdürme için 0-RTT bayt sınırını bildiren
  4 baytlık `max_early_data_size` (`UInt32` big-endian).

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Bkz. [`nst_early_data_ext_kat`](#references) ve
[`early_data_budget`](#references).

## QUIC aktarım parametreleri (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

57 numaralı eklenti ID’si (`EXT_QUIC_TRANSPORT_PARAMETERS`),
`core.net.quic.transport_params.encode` tarafından üretilen QUIC aktarım
parametreleri tel verisini taşıyan opak bir bayt dizisini sarar:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS katmanı baytları olduğu gibi geçirir; QUIC bunları el sıkışma işleme
sırasında ayrıştırır ve doğrular. Bkz.
[`quic_tp_record_size_ext_kat`](#references).

## Kayıt boyutu sınırı (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Gönderenin almaya istekli olduğu en büyük kayıt düz metni boyutunu
(`Extension.RecordSizeLimitExt { limit }`) bildirir. TLS 1.3 iç düz metin
tavanı 16384’tür (2¹⁴); uyarı boyutu kırılganlığından kaçınmak için `limit` en
az 64 OLMALIDIR. Bkz. [`quic_tp_record_size_ext_kat`](#references).

## Bilinmeyen eklenti doğrudan geçişi {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }`,
`core.net.tls13.handshake.extension` tarafından yapısal olarak çözülmeyen her
eklenti türünü koruyarak GREASE değerlerini ve tanınmayan eş eklentileriyle
ileriye dönük uyumluluğu destekler. Alanları
`core.net.tls13.handshake.extension` modülüne özeldir; çağırıcılar
`grease_extension` aracılığıyla GREASE doğrudan geçiş eklentileri oluşturur
veya `decode_extension` işlevinden `Extension.Unknown` değerlerini alıp
bunları doğrudan `encode_extension` işlevine iletir:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Başvurular {#references}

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
