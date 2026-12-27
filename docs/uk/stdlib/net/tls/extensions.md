---
sidebar_position: 3
title: "Розширення TLS 1.3 (RFC 8446 §4.2)"
description: "Повний каталог розширень TLS 1.3 із мережевим форматом, правилами носіїв, GREASE, PSK, ранніми даними та параметрами транспорту QUIC."
status: unverified
status_detail: "Кодеки розширень і помічники GREASE реалізовані в core.net.tls13.handshake.{extension, grease, psk} та core.net.tls13.cert_compress; набори кодових точок named_group, sig_scheme і version стабільні, тоді як набори для розширень залишаються неперевіреними."
locale: "uk"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/uk/docs/stdlib/net/tls/extensions"
---

# Розширення TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` надає тип-суму `Extension` і контекстно-залежний кодек, який використовується в повідомленнях рукостискання TLS 1.3. `decode_extensions_block(reader, ctx)` виконує диспетчеризацію за `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`), щоб контекстно-чутливі розширення (`supported_versions`, `key_share`, `early_data`) декодувалися точно у відповідний варіант носія.

Кожне розширення обгортає своє тіло в 16-бітний big-endian ідентифікатор типу та 16-бітну байтову довжину:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Швидкий старт {#quick-start}

Згенеруйте розширення GREASE згідно з RFC 8701 і перевірте підтримувані іменовані групи та схеми підпису TLS 1.3 без відкриття сокета:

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

## Каталог розширень {#extension-catalogue}

| ID | Назва | Носії | Кодек / подання |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Зберігається як `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (останнє), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` зберігає `compress_certificate` (`27`), `pre_shared_key` (`41`) та `signed_certificate_timestamp` (`18`) як корисні навантаження `Extension.Unknown`, тоді як спеціалізовані кодеки в `core.net.tls13.cert_compress` і `core.net.tls13.handshake.psk` кодують і декодують їхні тіла RFC 8879 та RFC 8446 §4.2.11 безпосередньо.

`core.net.tls13.handshake.grease.grease_extension(entropy)` обирає один із 16 ідентифікаторів GREASE RFC 8701 за молодшими чотирма бітами свого входу `UInt64` (наприклад, `2` кодується як `2a 2a 00 00`). Невідомі розширення зберігають свій ідентифікатор і сире тіло під час декодування/повторного кодування; урізані тіла повертають `CodecError.Truncated`.

## Key share (§4.2.8) — три носії {#key-share-4-2-8-three-carriers}

`key_share` має три різні мережеві формати залежно від повідомлення-носія:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // повторюється для кожної запропонованої групи

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // єдина обрана частка

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // без ключового матеріалу
```

Відповідні варіанти `Extension` (поля мають видимість `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) визначає кодові точки для `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) і `Unknown(UInt16)`. `NamedGroup.is_supported()` повертає `true` для `X25519`, `Secp256r1` і `Secp384r1`; `LocalDhePool` і `compute_dhe` наразі виконують обмін ключами для `X25519` і `Secp256r1` (передання `Secp384r1` повертає `TlsError.IllegalParameter`).

## `signature_algorithms` проти `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Обидва розширення мають однаковий мережевий формат під різними ідентифікаторами:

- `signature_algorithms` (`13`) — прийнятні схеми для підпису `CertificateVerify` віддаленої сторони.
- `signature_algorithms_cert` (`50`) — прийнятні схеми для підписів у самому ланцюжку сертифікатів (типово збігається із `signature_algorithms`, якщо відсутнє).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) містить `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` і схеми лише для сертифікатів, як-от `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` відхиляє SHA-1, RSA PKCS#1 v1.5 та `Unknown`.

## `supported_versions` (§4.2.1) — два носії {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 має код `0x0304` (`TLS_1_3`), тоді як `ClientHello.legacy_version` залишається `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` також визначає `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) і `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) для виявлення зниження версії за RFC 8446 §4.1.3.

## Попередній спільний ключ (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` надає `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` та `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // по одному на кожну identity, вивід HMAC-Hash
    }
}
```

Виведення зв’язувача (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" або "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` охоплює все до блоку зв’язувачів (binders), не включаючи його. Обирайте `BinderFlavor.ResumptionBinder` для квитків сесій та `BinderFlavor.ExternalBinder` для зовні наданих PSK. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` обчислює `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Ранні дані (§4.2.10) {#early-data-4-2-10}

Ідентифікатор розширення `42` з’являється в трьох носіях із двома мережевими формами:

- **`ClientHello` та `EncryptedExtensions`:** порожнє тіло (0 байтів), подане як `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`:** 4-байтний big-endian `max_early_data_size` (`UInt32`), що оголошує максимальний бюджет байтів 0-RTT для відновлення.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Параметри транспорту QUIC (RFC 9001 §8.2) та обмеження розміру запису (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`):** обгортає непрозору послідовність байтів, згенеровану `core.net.quic.transport_params.encode`, і передає її дослівно між рукостисканням TLS 1.3 та QUIC.
- **`record_size_limit` (`28`):** несе 16-бітне обмеження (`Extension.RecordSizeLimitExt { limit }`), обмежене зверху значенням `16384` (2¹⁴) і рекомендоване бути не меншим за `64`, щоб уникати фрагментації сповіщень.

## Прозоре передавання невідомих розширень і GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` зберігає нерозпізнані розширення для GREASE та зворотно-сумісного майбутнього розширення. Його поля є приватними для `core.net.tls13.handshake.extension`; викликачі конструюють значення GREASE за допомогою `grease_extension` або передають декодовані значення `Extension.Unknown` безпосередньо до `encode_extension`:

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

## Див. також {#see-also}

- [Огляд `core.net.tls13`](/uk/docs/stdlib/net/tls/) — мапа модулів і статус відповідності.
- [Скінченний автомат рукостискання](/uk/docs/stdlib/net/tls/handshake) — як розширення керують `ClientSm` і `ServerSm`.
- [Параметри транспорту QUIC](/uk/docs/stdlib/net/quic/transport-params) — мережевий формат, що переноситься всередині розширення `57`.
