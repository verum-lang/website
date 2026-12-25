---
sidebar_position: 3
title: Rozszerzenia TLS 1.3 (RFC 8446 §4.2)
description: Pełny katalog rozszerzeń wraz z układem binarnym, regułami nośników i wektorami testowymi KAT co do bajtu.
locale: "pl"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/pl/docs/stdlib/net/tls/extensions"
---

# Rozszerzenia TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` udostępnia typ sumaryczny `Extension`
oraz kontekstowy kodek używany przez warstwę uzgadniania TLS 1.3.
`decode_extensions_block(reader, ctx)` dokonuje dyspozycji na podstawie
nośnika `ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), dzięki czemu rozszerzenia
zależne od kontekstu (`supported_versions`, `key_share` oraz `early_data`)
dekodują się dokładnie do właściwego wariantu nośnika.

Każde rozszerzenie otacza swoje ciało prefiksem długości `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Katalog rozszerzeń {#extension-catalogue}

| ID | Nazwa | Nośniki | Kodek | KAT |
|---:|-------|---------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | pośrednio przez [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | stała + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (ostatni), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` zachowuje `compress_certificate` (27), `pre_shared_key`
(41) oraz `signed_certificate_timestamp` (18) jako ładunki `Extension.Unknown`,
podczas gdy dedykowane kodeki w `core.net.tls13.cert_compress` oraz
`core.net.tls13.handshake.psk` bezpośrednio kodują i dekodują ciała
zdefiniowane w RFC 8879 oraz RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` wybiera jeden
z 16 identyfikatorów GREASE na podstawie czterech najniższych bitów wartości
wejściowej `UInt64`. Na przykład wejście `2` koduje się jako `2a 2a 00 00`,
czyli identyfikator z następującym po nim ciałem o zerowej długości. Dekoder
rozszerzeń zachowuje identyfikator oraz ciało nieznanego rozszerzenia przy
ponownym kodowaniu. Obcięte ciało zwraca `CodecError.Truncated`.

## Wymiana klucza (§4.2.8) — trzy nośniki {#key-share-4-2-8-three-carriers}

Rozszerzenie `key_share` ma trzy strukturalnie odmienne postaci binarne
w zależności od nośnika:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← powtarzane dla każdej oferowanej grupy

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← pojedynczy wybrany udział

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← brak materiału kluczowego
```

Warianty ADT (pola mają widoczność `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definiuje punkty
kodowe dla `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072`
(`0x0101`), `Ffdhe4096` (`0x0102`) oraz `Unknown(UInt16)`.
`NamedGroup.is_supported()` zwraca `true` dla aktywnie negocjowanych grup:
`X25519`, `Secp256r1` oraz `Secp384r1`. Zobacz
[`named_group_codepoints`](#references).

## Algorytmy podpisu a signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Dwa rozszerzenia o *identycznym układzie binarnym*, lecz różnych
identyfikatorach:

- `signature_algorithms` (13) — lista algorytmów akceptowanych przez stronę
  dla podpisu `CertificateVerify` drugiej strony.
- `signature_algorithms_cert` (50) — lista algorytmów akceptowanych przez
  stronę dla podpisów na samym *łańcuchu certyfikatów*. W przypadku braku tego
  rozszerzenia obowiązuje lista z drugiego rozszerzenia.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) definiuje
warianty obejmujące `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, a także warianty
przeznaczone wyłącznie dla certyfikatów, takie jak `RsaPkcs1Sha256`. Schemat
jest dopuszczalny dla `CertificateVerify` wtedy i tylko wtedy, gdy jest nowszy
niż TLS 1.2 (bez SHA-1, bez RSA PKCS#1 v1.5 oraz bez `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` wymusza ten filtr.

## Obsługiwane wersje (§4.2.1) — dwa nośniki {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 ma wartość `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` to zawsze
wartość znacznikowa `0x0303` (`LEGACY_VERSION_TLS_1_2`). Wynegocjowana wersja
znajduje się w tym rozszerzeniu. Strażniki obniżenia wersji
w `core.net.tls13.version` (§4.1.3) uzupełniają to sprawdzenie:
`DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) oraz `DOWNGRADE_SENTINEL_TLS11`
(`"DOWNGRD\x00"`) mieszczą się w ostatnich 8 bajtach `ServerHello.random`
i wywołują przerwanie połączenia po wykryciu przez klienta TLS 1.3.

## Klucz współdzielony PSK (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` zawiera struktury wznawiania sesji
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
        opaque binder<32..255>   ← po jednym na tożsamość, wynik HMAC-Hash
    }
}
```

Obliczanie wiązania (binder, §4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` obejmuje wszystko aż do bloku wiązań z wyłączeniem samego tego
bloku. Użyj `BinderFlavor.ResumptionBinder` dla biletów z `NewSessionTicket`
oraz `BinderFlavor.ExternalBinder` dla kluczy PSK dostarczonych zewnętrznie.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` oblicza
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`, aby zamaskować
rzeczywisty wiek biletu przed pasywnymi obserwatorami.

Zobacz [`psk_extension_encode_kat`](#references) oraz
[`binder_flavor_label`](#references).

## Wczesne dane (§4.2.10) — trzy postaci {#early-data-4-2-10-three-forms}

Jeden identyfikator rozszerzenia (42) występuje w trzech komunikatach
nośnikowych z dwoma kształtami binarnymi:

- **ClientHello + EncryptedExtensions:** puste ciało (0 bajtów), dekodowane
  jako `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** 4-bajtowy limit `max_early_data_size` (`UInt32`
  big-endian) ogłaszający limit bajtów 0-RTT dla następnego wznowienia sesji.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Zobacz [`nst_early_data_ext_kat`](#references) oraz
[`early_data_budget`](#references).

## Parametry transportowe QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Rozszerzenie o ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) opakowuje nieprzezroczysty
ciąg bajtów zawierający reprezentację binarną parametrów transportowych QUIC
wytworzoną przez `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Warstwa TLS przekazuje te bajty bez zmian; QUIC parsuje je i waliduje podczas
przetwarzania uzgadniania. Zobacz [`quic_tp_record_size_ext_kat`](#references).

## Limit rozmiaru rekordu (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Ogłasza maksymalny rozmiar tekstu jawnego rekordu, jaki nadawca jest gotów
odebrać (`Extension.RecordSizeLimitExt { limit }`). Górny limit wewnętrznego
tekstu jawnego TLS 1.3 wynosi 16384 (2¹⁴); `limit` MUSI wynosić co najmniej 64,
aby uniknąć podatności na problemy z rozmiarem alertów. Zobacz
[`quic_tp_record_size_ext_kat`](#references).

## Przekazywanie nieznanych rozszerzeń {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` zachowuje dowolny
typ rozszerzenia, którego `core.net.tls13.handshake.extension` nie dekoduje
strukturalnie, wspierając wartości GREASE oraz zgodność w przód
z nierozpoznanymi rozszerzeniami drugiej strony. Jego pola są prywatne dla
`core.net.tls13.handshake.extension`; wywołujący konstruują rozszerzenia
przekazujące GREASE przez `grease_extension` lub odbierają wartości
`Extension.Unknown` z `decode_extension` i przekazują je bezpośrednio do
`encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Odnośniki {#references}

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
