---
sidebar_position: 3
title: "Розширення TLS 1.3 (RFC 8446 §4.2)"
description: "Повний каталог розширень із дротовим форматом, правилами носіїв та побайтово точними KAT."
locale: "uk"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/uk/docs/stdlib/net/tls/extensions"
---

# Розширення TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` надає тип-суму `Extension` і
контекстно-залежний кодек, який використовує шар рукостискання TLS 1.3.
`decode_extensions_block(reader, ctx)` виконує диспетчеризацію за носієм
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), тому контекстно-залежні
розширення (`supported_versions`, `key_share` та `early_data`) декодуються точно
у відповідний варіант носія.

Кожне розширення обгортає своє тіло в префікс довжини `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Каталог розширень {#extension-catalogue}

| ID | Назва | Носії | Кодек | KAT |
|---:|-------|-------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | опосередковано через [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | константа + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (останнє), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` зберігає `compress_certificate` (27), `pre_shared_key` (41)
та `signed_certificate_timestamp` (18) як корисне навантаження
`Extension.Unknown`, тоді як спеціалізовані кодеки в
`core.net.tls13.cert_compress` і `core.net.tls13.handshake.psk` безпосередньо
кодують і декодують тіла RFC 8879 та RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` обирає один із 16
ідентифікаторів GREASE за молодшими чотирма бітами вхідного значення `UInt64`.
Наприклад, вхід `2` кодується як `2a 2a 00 00` — ідентифікатор із тілом нульової
довжини. Декодер розширень зберігає ідентифікатор і тіло невідомого розширення
під час повторного кодування. Усічене тіло повертає `CodecError.Truncated`.

## Key share (§4.2.8) — три носії {#key-share-4-2-8-three-carriers}

Розширення `key_share` має три структурно відмінні дротові форми залежно від
носія:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← повторюється для кожної запропонованої групи

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← єдина обрана частка

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← без ключового матеріалу
```

Варіанти ADT (поля мають видимість `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) визначає кодові
точки для `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072`
(`0x0101`), `Ffdhe4096` (`0x0102`) і `Unknown(UInt16)`.
`NamedGroup.is_supported()` повертає `true` для активно узгоджуваних груп:
`X25519`, `Secp256r1` і `Secp384r1`. Див. [`named_group_codepoints`](#references).

## Signature algorithms та signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Два розширення з *ідентичним дротовим форматом*, але різними ідентифікаторами:

- `signature_algorithms` (13) — список допустимих стороною схем для підпису
  `CertificateVerify` співрозмовника.
- `signature_algorithms_cert` (50) — список допустимих стороною схем для
  підписів у самому *ланцюжку сертифікатів*. Якщо розширення відсутнє,
  застосовується список із `signature_algorithms`.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) визначає
варіанти, зокрема `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, а також варіанти лише
для сертифікатів, як-от `RsaPkcs1Sha256`. Схема є допустимою для
`CertificateVerify` тоді й лише тоді, коли вона належить до схем після TLS 1.2
(без SHA-1, без RSA PKCS#1 v1.5 і не `Unknown`); цей фільтр забезпечує
`SignatureScheme.is_valid_for_certificate_verify()`.

## Supported versions (§4.2.1) — два носії {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 відповідає `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` завжди
дорівнює `0x0303` (маркер `LEGACY_VERSION_TLS_1_2`). Узгоджена версія
передається саме в цьому розширенні. Перевірку доповнюють маркери зниження
версії в `core.net.tls13.version` (§4.1.3): `DOWNGRADE_SENTINEL_TLS12`
(`"DOWNGRD\x01"`) і `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) розташовуються
в останніх 8 байтах `ServerHello.random` і призводять до переривання з'єднання,
коли їх виявляє клієнт TLS 1.3.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` містить структури відновлення сесії
(`PskIdentity`, `OfferedPsks`, `encode_identities`, `encode_binders`,
`encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← по одному на ідентифікатор, вихід HMAC-Hash
    }
}
```

Обчислення біндера (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` — усе до блока біндерів, не включаючи сам блок. Використовуйте
`BinderFlavor.ResumptionBinder` для квитків із `NewSessionTicket` та
`BinderFlavor.ExternalBinder` для зовні наданих PSK.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` обчислює
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`, щоб приховати реальний
вік квитка від пасивних спостерігачів.

Див. [`psk_extension_encode_kat`](#references) та
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — три форми {#early-data-4-2-10-three-forms}

Один ідентифікатор розширення (42) трапляється у трьох повідомленнях-носіях із
двома дротовими формами:

- **ClientHello + EncryptedExtensions:** порожнє тіло (0 байтів), декодується як
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** 4-байтне поле `max_early_data_size` (`UInt32`,
  big-endian), що оголошує ліміт байтів 0-RTT для наступного відновлення.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Див. [`nst_early_data_ext_kat`](#references) та
[`early_data_budget`](#references).

## Транспортні параметри QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Розширення з ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) обгортає непрозорий рядок
байтів із дротовим поданням транспортних параметрів QUIC, створеним
`core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Шар TLS передає ці байти без змін; QUIC розбирає й перевіряє їх під час обробки
рукостискання. Див. [`quic_tp_record_size_ext_kat`](#references).

## Обмеження розміру запису (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Оголошує максимальний розмір відкритого тексту запису, який відправник готовий
приймати (`Extension.RecordSizeLimitExt { limit }`). Верхня межа внутрішнього
відкритого тексту TLS 1.3 становить 16384 (2¹⁴); значення `limit` ПОВИННЕ бути
щонайменше 64, щоб уникнути вразливості розміру сповіщень. Див.
[`quic_tp_record_size_ext_kat`](#references).

## Наскрізне передавання невідомих розширень {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` зберігає будь-який
тип розширення, який `core.net.tls13.handshake.extension` не декодує структурно,
підтримуючи значення GREASE та пряму сумісність із нерозпізнаними розширеннями
співрозмовника. Його поля приватні в `core.net.tls13.handshake.extension`;
викликачі створюють наскрізні розширення GREASE через `grease_extension` або
отримують значення `Extension.Unknown` з `decode_extension` і передають їх до
`encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Посилання {#references}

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
