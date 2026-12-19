---
sidebar_position: 3
title: "Расширения TLS 1.3 (RFC 8446 §4.2)"
description: "Полный каталог расширений со схемой проводного формата, правилами носителей и побайтово точными KAT."
locale: "ru"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/ru/docs/stdlib/net/tls/extensions"
---

# Расширения TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

Модуль `core.net.tls13.handshake.extension` предоставляет единую сумму типов `Extension`,
охватывающую каждое расширение, с которым работает warp. Декодер учитывает контекст:
`decode_extensions_block(reader, ctx)` выполняет диспетчеризацию по сообщению-носителю
(`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`), благодаря чему `supported_versions` корректно разворачивается в
`SupportedVersionsClient` или `SupportedVersionsServer`.

Каждое расширение оборачивает своё тело с `u16`-префиксом длины:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Каталог расширений {#extension-catalogue}

| ID | Имя | Носители | KAT |
|---:|-----|----------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | косвенно через [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (последнее), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` выбирает один из
16 идентификаторов GREASE, используя младшие четыре бита входного значения `UInt64`.
Например, входное значение `2` кодируется как `2a 2a 00 00` — идентификатор с телом
нулевой длины. При повторном кодировании декодер расширений сохраняет идентификатор и тело
неизвестного расширения. Усечённое тело возвращает `CodecError.Truncated`.

## Key share (§4.2.8) — три носителя {#key-share-4-2-8-three-carriers}

Расширение KeyShare имеет три структурно различные проводные формы
в зависимости от носителя:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← повторяется для каждой предложенной группы

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← единственная выбранная доля

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← без ключевого материала
```

АТД (алгебраический тип данных):

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

Поддерживаемые именованные группы (RFC 8446 §4.2.7): X25519 (0x001D, обязательная),
Secp256r1 (0x0017, обязательная для WebPKI), Secp384r1, Secp521r1, X448,
ffdhe2048/3072/4096. См.
[`named_group_codepoints`](#references).

## Signature algorithms и signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Два расширения с *идентичным проводным форматом*, но разными идентификаторами:

- `signature_algorithms` (13) — список алгоритмов, принимаемых узлом для
  подписи `CertificateVerify` другой стороны.
- `signature_algorithms_cert` (50) — список алгоритмов, принимаемых узлом для
  подписей в самой *цепочке сертификатов*. Если отсутствует, применяется список
  из другого расширения.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

Кодовые точки `SignatureScheme` (§4.2.3 / §4.4.3): `rsa_pkcs1_sha256`,
`ecdsa_secp256r1_sha256`, `rsa_pss_rsae_sha256`, `ed25519` и т. д. Схема
допустима для `CertificateVerify` тогда и только тогда, когда она относится к уровню
после TLS 1.2 (без SHA-1, без PKCS#1 v1.5); это проверяет `SignatureScheme.is_valid_for_certificate_verify()`.

## Supported versions (§4.2.1) — два носителя {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 имеет код `0x0304`; устаревшее поле версии во внешнем `ClientHello.legacy_version`
всегда равно `0x0303` (маркер TLS 1.2). *Настоящая* версия находится в этом
расширении. Логику дополняют маркеры понижения версии (§4.1.3): клиент
с поддержкой 1.3, получивший TLS 1.2, обязан проверить наличие `DOWNGRD\x01`
в последних 8 байтах `ServerHello.random` и прервать соединение, если маркер присутствует.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

Носитель возобновления сессии: задаёт PSK, предложенные клиентом, вместе с
HMAC-связывателями (binders), подтверждающими владение:

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← по одному на идентификатор, вывод HMAC-Hash
    }
}
```

Вычисление связывателя (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` — это всё сообщение до блока связывателей, исключая сам этот
блок. `ResumptionBinder` используется для билетов из `NewSessionTicket`;
`ExternalBinder` — для внеполосных (out-of-band) PSK.

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32`
скрывает возраст билета по часам реального времени от пассивных наблюдателей.

См. [`psk_extension_encode_kat`](#references),
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — три формы {#early-data-4-2-10-three-forms}

Один идентификатор расширения (42), три формы в зависимости от носителя:

- **ClientHello + EncryptedExtensions:** пустое тело (0 байт).
- **NewSessionTicket:** 4-байтовое поле `max_early_data_size` (u32 big-endian)
  — объявляет бюджет 0-RTT для следующего возобновления.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

См. [`nst_early_data_ext_kat`](#references),
[`early_data_budget`](#references).

## Транспортные параметры QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Расширение с ID 57 оборачивает непрозрачную байтовую строку с проводным форматом
QUIC `transport_params`, сформированным `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Уровень TLS не разбирает тело; этим занимается QUIC после завершения
рукопожатия. См. [`quic_tp_record_size_ext_kat`](#references).

## Ограничение размера записи (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Объявляет максимальный размер открытого текста записи, который отправитель готов
принять. Верхний предел внутреннего открытого текста TLS 1.3 равен 16384 (2¹⁴); значение `limit` ДОЛЖНО быть
≥ 64 во избежание хрупкости при передаче предупреждений (alert). См.
[`quic_tp_record_size_ext_kat`](#references).

## Пропуск неизвестных расширений {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

Сохраняет любой тип расширения, который warp не декодирует структурно.
Необходимо для GREASE и для прямой совместимости, когда узел объявляет
расширение, которое платформа ещё не понимает.

## Ссылки {#references}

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
