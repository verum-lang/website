---
sidebar_position: 3
title: "Расширения TLS 1.3 (RFC 8446 §4.2)"
description: "Полный каталог расширений со схемой проводного формата, правилами носителей и побайтово точными KAT."
locale: "ru"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/ru/docs/stdlib/net/tls/extensions"
---

# Расширения TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` предоставляет тип-сумму `Extension` и
контекстно-зависимый кодек, используемый уровнем рукопожатия TLS 1.3.
`decode_extensions_block(reader, ctx)` выполняет диспетчеризацию по носителю
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), благодаря чему расширения,
зависящие от контекста (`supported_versions`, `key_share` и `early_data`),
декодируются ровно в вариант нужного носителя.

Каждое расширение предваряет своё тело префиксом длины `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Каталог расширений {#extension-catalogue}

| ID | Имя | Носители | Кодек | KAT |
|---:|-----|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | косвенно через [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | константа + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (последнее), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` сохраняет `compress_certificate` (27), `pre_shared_key` (41)
и `signed_certificate_timestamp` (18) как полезную нагрузку `Extension.Unknown`,
в то время как специализированные кодеки в `core.net.tls13.cert_compress` и
`core.net.tls13.handshake.psk` напрямую кодируют и декодируют тела RFC 8879 и
RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` выбирает один из 16
идентификаторов GREASE по младшим четырём битам входного значения `UInt64`.
Например, вход `2` кодируется как `2a 2a 00 00` — идентификатор с телом нулевой
длины. Декодер расширений сохраняет идентификатор и тело неизвестного расширения
при повторном кодировании. Усечённое тело возвращает `CodecError.Truncated`.

## Key share (§4.2.8) — три носителя {#key-share-4-2-8-three-carriers}

Расширение `key_share` имеет три структурно различных проводных формата в
зависимости от носителя:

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

Варианты ADT (поля имеют видимость `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) определяет кодовые
значения для `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) и `Unknown(UInt16)`.
`NamedGroup.is_supported()` возвращает `true` для активно согласуемых групп:
`X25519`, `Secp256r1` и `Secp384r1`. См. [`named_group_codepoints`](#references).

## Signature algorithms и signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Два расширения с *одинаковым проводным форматом*, но разными идентификаторами:

- `signature_algorithms` (13) — список алгоритмов, допустимых стороной для
  подписи `CertificateVerify` собеседника.
- `signature_algorithms_cert` (50) — список алгоритмов, допустимых стороной для
  подписей в самой *цепочке сертификатов*. Если расширение отсутствует,
  применяется список из `signature_algorithms`.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) определяет
варианты, включая `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, а также варианты только
для сертификатов, такие как `RsaPkcs1Sha256`. Схема допустима для
`CertificateVerify` тогда и только тогда, когда она относится к схемам после
TLS 1.2 (без SHA-1, без RSA PKCS#1 v1.5 и не `Unknown`); этот фильтр
обеспечивает `SignatureScheme.is_valid_for_certificate_verify()`.

## Supported versions (§4.2.1) — два носителя {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 соответствует `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` всегда
равен `0x0303` (маркер `LEGACY_VERSION_TLS_1_2`). Согласованная версия
передаётся в этом расширении. Проверку дополняют маркеры понижения версии в
`core.net.tls13.version` (§4.1.3): `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`)
и `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) располагаются в последних 8
байтах `ServerHello.random` и вызывают прерывание соединения при обнаружении
клиентом TLS 1.3.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` содержит структуры возобновления сессии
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
        opaque binder<32..255>   ← по одному на идентификатор, выход HMAC-Hash
    }
}
```

Вычисление биндера (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` — всё содержимое до блока биндеров, не включая его самого.
Используйте `BinderFlavor.ResumptionBinder` для билетов из `NewSessionTicket` и
`BinderFlavor.ExternalBinder` для внешне настроенных PSK.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` вычисляет
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`, скрывая реальный возраст
билета от пассивных наблюдателей.

См. [`psk_extension_encode_kat`](#references) и
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — три формы {#early-data-4-2-10-three-forms}

Один идентификатор расширения (42) используется в трёх сообщениях-носителях с
двумя проводными формами:

- **ClientHello + EncryptedExtensions:** пустое тело (0 байт), декодируется как
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** 4-байтное значение `max_early_data_size` (`UInt32`,
  big-endian), объявляющее лимит байтов 0-RTT для следующего возобновления.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

См. [`nst_early_data_ext_kat`](#references) и [`early_data_budget`](#references).

## Транспортные параметры QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Расширение с ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) оборачивает непрозрачную
байтовую строку с проводным представлением транспортных параметров QUIC,
сформированным `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Уровень TLS передаёт эти байты без изменений; QUIC разбирает и проверяет их во
время обработки рукопожатия. См. [`quic_tp_record_size_ext_kat`](#references).

## Ограничение размера записи (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Объявляет максимальный размер открытого текста записи, который отправитель готов
принимать (`Extension.RecordSizeLimitExt { limit }`). Верхний предел внутреннего
открытого текста TLS 1.3 равен 16384 (2¹⁴); значение `limit` ДОЛЖНО быть не
менее 64 во избежание хрупкости при отправке оповещений. См.
[`quic_tp_record_size_ext_kat`](#references).

## Сквозная передача неизвестных расширений {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` сохраняет любой тип
расширения, который `core.net.tls13.handshake.extension` не декодирует
структурно, поддерживая значения GREASE и прямую совместимость с нераспознанными
расширениями собеседника. Его поля приватны для
`core.net.tls13.handshake.extension`; вызывающий код создаёт сквозные расширения
GREASE через `grease_extension` или получает значения `Extension.Unknown` из
`decode_extension` и передаёт их в `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Ссылки {#references}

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
