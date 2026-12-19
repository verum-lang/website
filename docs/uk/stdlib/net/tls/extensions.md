---
sidebar_position: 3
title: "Розширення TLS 1.3 (RFC 8446 §4.2)"
description: "Повний каталог розширень із дротовим форматом, правилами носіїв та побайтово точними KAT."
locale: "uk"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/uk/docs/stdlib/net/tls/extensions"
---

# Розширення TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` надає єдину суму типів `Extension`,
що охоплює кожне розширення, яке підтримує warp. Декодер залежить від контексту:
`decode_extensions_block(reader, ctx)` виконує диспетчеризацію за повідомленням-носієм
(`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`), тож `supported_versions` коректно розгортається у
`SupportedVersionsClient` або `SupportedVersionsServer`.

Кожне розширення обгортає своє тіло префіксом довжини `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Каталог розширень {#extension-catalogue}

| ID | Назва | Носії | KAT |
|---:|-------|-------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | непрямо через [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (останнє), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` вибирає один із
16 ідентифікаторів GREASE за чотирма молодшими бітами вхідного значення `UInt64`.
Наприклад, вхідне значення `2` кодується як `2a 2a 00 00` — ідентифікатор із
тілом нульової довжини. Декодер розширень зберігає ідентифікатор та тіло
невідомого розширення під час повторного кодування. Усічене тіло повертає
`CodecError.Truncated`.

## Key share (§4.2.8) — три носії {#key-share-4-2-8-three-carriers}

Розширення KeyShare має три структурно відмінні дротові форми
залежно від носія:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← повторюється для кожної запропонованої групи

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← єдиний вибраний обмін ключами

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← без ключового матеріалу
```

АТД:

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

Підтримувані іменовані групи (RFC 8446 §4.2.7): X25519 (0x001D, обов'язкова),
Secp256r1 (0x0017, обов'язкова для WebPKI), Secp384r1, Secp521r1, X448,
ffdhe2048/3072/4096. Див.
[`named_group_codepoints`](#references).

## Signature algorithms vs signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Два розширення з *ідентичним дротовим форматом*, але різними ідентифікаторами:

- `signature_algorithms` (13) — список алгоритмів, які вузол приймає для
  підпису `CertificateVerify` іншої сторони.
- `signature_algorithms_cert` (50) — список алгоритмів, які вузол приймає для
  підписів у самому *ланцюжку сертифікатів*. Якщо розширення відсутнє, застосовується список з іншого розширення.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

Кодові точки `SignatureScheme` (§4.2.3 / §4.4.3): `rsa_pkcs1_sha256`,
`ecdsa_secp256r1_sha256`, `rsa_pss_rsae_sha256`, `ed25519` тощо. Схема
дозволена для `CertificateVerify` тоді й лише тоді, коли вона належить до пост-TLS-1.2
(без SHA-1, без PKCS#1 v1.5); це забезпечує
`SignatureScheme.is_valid_for_certificate_verify()`.

## Supported versions (§4.2.1) — два носії {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 має код `0x0304`; застаріла версія в зовнішньому полі `ClientHello.legacy_version`
завжди дорівнює `0x0303` (сигнальне значення TLS 1.2). *Справжня* версія міститься в цьому
розширенні. Логіку доповнюють сигнальні значення зниження версії (§4.1.3):
клієнт із підтримкою 1.3, отримавши TLS 1.2, має перевірити наявність `DOWNGRD\x01`
в останніх 8 байтах `ServerHello.random` і перервати з'єднання, якщо воно присутнє.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

Носій для відновлення сесії: ідентифікує PSK, запропоновані клієнтом, а також
HMAC-зв'язувачі (binders), що підтверджують володіння:

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← по одному на ідентифікатор, результат HMAC-Hash
    }
}
```

Обчислення зв'язувача (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` = усе до блоку зв'язувачів включно без самого блоку.
`ResumptionBinder` використовується для квитків із `NewSessionTicket`;
`ExternalBinder` — для позасмугових PSK.

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32`
приховує реальний вік квитка від пасивних спостерігачів.

Див. [`psk_extension_encode_kat`](#references),
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — три форми {#early-data-4-2-10-three-forms}

Той самий ідентифікатор розширення (42), три форми залежно від носія:

- **ClientHello + EncryptedExtensions:** порожнє тіло (0 байтів).
- **NewSessionTicket:** 4-байтове значення `max_early_data_size` (u32 у порядку big-endian)
  — оголошує бюджет 0-RTT для наступного відновлення сесії.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Див. [`nst_early_data_ext_kat`](#references),
[`early_data_budget`](#references).

## Параметри транспорту QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Розширення з ID 57 обгортає непрозорий байтовий рядок із дротовим форматом QUIC
`transport_params`, сформованим через `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Рівень TLS не розбирає тіло; QUIC обробляє його після завершення
рукостискання. Див. [`quic_tp_record_size_ext_kat`](#references).

## Обмеження розміру запису (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Оголошує максимальний розмір відкритого тексту запису, який відправник готовий
прийняти. Верхня межа внутрішнього відкритого тексту TLS 1.3 становить 16384 (2¹⁴); `limit` ПОВИНЕН бути
≥ 64, щоб уникнути крихкості розміру попереджень. Див.
[`quic_tp_record_size_ext_kat`](#references).

## Пропуск невідомих розширень {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

Зберігає будь-який тип розширення, який warp не декодує структурно.
Це необхідно для GREASE та прямої сумісності, коли вузол оголошує
розширення, яке платформа ще не розуміє.

## Посилання {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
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
