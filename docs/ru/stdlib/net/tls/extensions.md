---
sidebar_position: 3
title: "Расширения TLS 1.3 (RFC 8446 §4.2)"
description: "Полный каталог расширений TLS 1.3 со схемой проводного формата, правилами носителей, GREASE, PSK, ранними данными (early data) и параметрами транспорта QUIC."
status: unverified
status_detail: "Кодеки расширений и помощники GREASE реализованы в core.net.tls13.handshake.{extension, grease, psk} и core.net.tls13.cert_compress; наборы тестов кодовых точек named_group, sig_scheme и version имеют статус stable, тогда как наборы тестов расширений остаются непроверенными."
locale: "ru"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/ru/docs/stdlib/net/tls/extensions"
---

# Расширения TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` предоставляет тип-сумму `Extension` и контекстно-зависимый кодек, используемый во всех сообщениях рукопожатия TLS 1.3. `decode_extensions_block(reader, ctx)` выполняет диспетчеризацию по `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`), благодаря чему контекстно-чувствительные расширения (`supported_versions`, `key_share`, `early_data`) декодируются ровно в вариант своего носителя.

Каждое расширение оборачивает своё тело в 16-битный идентификатор типа и 16-битную длину в байтах (big-endian):

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Быстрый старт {#quick-start}

Создайте расширение GREASE по RFC 8701 и проверьте поддерживаемые именованные группы и схемы подписи TLS 1.3 без открытия сокета:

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

## Каталог расширений {#extension-catalogue}

| ID | Имя | Носители | Кодек / представление |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Сохраняется как `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (последнее), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` сохраняет `compress_certificate` (`27`), `pre_shared_key` (`41`) и `signed_certificate_timestamp` (`18`) как полезные нагрузки `Extension.Unknown`, тогда как специализированные кодеки в `core.net.tls13.cert_compress` и `core.net.tls13.handshake.psk` кодируют и декодируют их тела по RFC 8879 и RFC 8446 §4.2.11 напрямую.

`core.net.tls13.handshake.grease.grease_extension(entropy)` выбирает один из 16 идентификаторов GREASE по RFC 8701 на основе младших четырёх битов входа `UInt64` (например, `2` кодируется как `2a 2a 00 00`). Неизвестные расширения сохраняют свой идентификатор и сырое тело при декодировании/повторном кодировании; усечённые тела возвращают `CodecError.Truncated`.

## Обмен ключами (§4.2.8) — три носителя {#key-share-4-2-8-three-carriers}

`key_share` имеет три различных проводных формата в зависимости от несущего сообщения:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // повторяется для каждой предложенной группы

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // единственная выбранная доля

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // без ключевого материала
```

Соответствующие варианты `Extension` (поля имеют видимость `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) определяет кодовые точки для `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) и `Unknown(UInt16)`. `NamedGroup.is_supported()` возвращает `true` для `X25519`, `Secp256r1` и `Secp384r1`; `LocalDhePool` и `compute_dhe` в настоящее время выполняют обмен ключами для `X25519` и `Secp256r1` (передача `Secp384r1` возвращает `TlsError.IllegalParameter`).

## `signature_algorithms` и `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Оба расширения используют одинаковую проводную разметку под разными идентификаторами:

- `signature_algorithms` (`13`) — допустимые схемы для подписи `CertificateVerify` пира.
- `signature_algorithms_cert` (`50`) — допустимые схемы для подписей в самой цепочке сертификатов (при отсутствии по умолчанию используется `signature_algorithms`).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) включает `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` и схемы только для сертификатов, такие как `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` отклоняет SHA-1, RSA PKCS#1 v1.5 и `Unknown`.

## `supported_versions` (§4.2.1) — два носителя {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 имеет код `0x0304` (`TLS_1_3`), тогда как `ClientHello.legacy_version` остаётся `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` также определяет `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) и `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) для обнаружения понижения версии по RFC 8446 §4.1.3.

## Предварительно разделённый ключ (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` предоставляет `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` и `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // по одному на идентификатор, вывод HMAC-Hash
    }
}
```

Выведение связки (binder, §4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` охватывает всё вплоть до блока binders, исключая его. Выбирайте `BinderFlavor.ResumptionBinder` для билетов сессии и `BinderFlavor.ExternalBinder` для внешне настроенных PSK. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` вычисляет `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Ранние данные (§4.2.10) {#early-data-4-2-10}

Расширение с ID `42` встречается в трёх носителях с двумя проводными формами:

- **`ClientHello` и `EncryptedExtensions`**: пустое тело (0 байт), представляется как `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: 4-байтный `max_early_data_size` (`UInt32`) в порядке big-endian, объявляющий максимальный бюджет байтов 0-RTT для возобновления.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Параметры транспорта QUIC (RFC 9001 §8.2) и ограничение размера записи (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: оборачивает непрозрачную последовательность байтов, сформированную `core.net.quic.transport_params.encode`, и передаёт её дословно между рукопожатием TLS 1.3 и QUIC.
- **`record_size_limit` (`28`)**: несёт 16-битный предел (`Extension.RecordSizeLimitExt { limit }`), ограниченный сверху значением `16384` (2¹⁴) и рекомендуемый не ниже `64`, чтобы избежать фрагментации предупреждений.

## Проброс неизвестных расширений и GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` сохраняет нераспознанные расширения для GREASE и прямой совместимости. Его поля приватны для `core.net.tls13.handshake.extension`; вызывающий код конструирует значения GREASE с помощью `grease_extension` или передаёт декодированные значения `Extension.Unknown` напрямую в `encode_extension`:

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

## См. также {#see-also}

- [Обзор `core.net.tls13`](/ru/docs/stdlib/net/tls/) — карта модулей и статус соответствия.
- [Конечный автомат рукопожатия](/ru/docs/stdlib/net/tls/handshake) — как расширения управляют `ClientSm` и `ServerSm`.
- [Параметры транспорта QUIC](/ru/docs/stdlib/net/quic/transport-params) — проводной формат, переносимый внутри расширения `57`.
