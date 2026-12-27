---
sidebar_position: 3
title: "Rozszerzenia TLS 1.3 (RFC 8446 §4.2)"
description: "Kompletny katalog rozszerzeń TLS 1.3 wraz z układem binarnym, regułami nośników, GREASE, PSK, wczesnymi danymi oraz parametrami transportowymi QUIC."
status: unverified
status_detail: "Kodeki rozszerzeń i funkcje pomocnicze GREASE są zaimplementowane w core.net.tls13.handshake.{extension, grease, psk} oraz core.net.tls13.cert_compress; zestawy kodów named_group, sig_scheme i version są stabilne, natomiast zestawy rozszerzeń pozostają niezweryfikowane."
locale: "pl"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/pl/docs/stdlib/net/tls/extensions"
---

# Rozszerzenia TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` udostępnia typ sumaryczny `Extension`
oraz kontekstowy kodek używany w komunikatach uzgadniania TLS 1.3.
`decode_extensions_block(reader, ctx)` dokonuje dyspozycji według
`ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`,
`HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`,
`CertificateRequestCtx`, `NewSessionTicketCtx`), dzięki czemu rozszerzenia
zależne od kontekstu (`supported_versions`, `key_share`, `early_data`)
dekodują się dokładnie do właściwego wariantu nośnika.

Każde rozszerzenie otacza swoje ciało 16-bitowym identyfikatorem typu
big-endian oraz 16-bitową długością w bajtach:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Szybki start {#quick-start}

Wygeneruj rozszerzenie GREASE zgodne z RFC 8701 i sprawdź obsługiwane grupy nazwane oraz schematy podpisów TLS 1.3 bez otwierania gniazda:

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

## Katalog rozszerzeń {#extension-catalogue}

| ID | Nazwa | Nośniki | Kodek / reprezentacja |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Zachowywane jako `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (ostatnie), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` zachowuje `compress_certificate` (`27`), `pre_shared_key`
(`41`) oraz `signed_certificate_timestamp` (`18`) jako ładunki `Extension.Unknown`,
podczas gdy dedykowane kodeki w `core.net.tls13.cert_compress` oraz
`core.net.tls13.handshake.psk` kodują i dekodują bezpośrednio ich ciała
zdefiniowane w RFC 8879 i RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` wybiera jeden
z 16 identyfikatorów GREASE z RFC 8701 na podstawie czterech najniższych bitów
wejścia `UInt64` (na przykład `2` koduje się jako `2a 2a 00 00`). Nieznane
rozszerzenia zachowują swój identyfikator i surowe ciało w trakcie dekodowania
i ponownego kodowania; obcięte ciała zwracają `CodecError.Truncated`.

## Udział klucza (§4.2.8) — trzy nośniki {#key-share-4-2-8-three-carriers}

`key_share` ma trzy różne układy sieciowe w zależności od komunikatu będącego
nośnikiem:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // powtórzone dla każdej oferowanej grupy

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // pojedynczy wybrany udział

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // brak materiału kluczowego
```

Odpowiadające warianty `Extension` (pola mają widoczność
`public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definiuje kody dla
`X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) oraz `Unknown(UInt16)`.
`NamedGroup.is_supported()` zwraca `true` dla `X25519`, `Secp256r1` i
`Secp384r1`; `LocalDhePool` i `compute_dhe` wykonują obecnie wymianę kluczy dla
`X25519` i `Secp256r1` (przekazanie `Secp384r1` zwraca `TlsError.IllegalParameter`).

## `signature_algorithms` a `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Oba rozszerzenia współdzielą ten sam układ sieciowy pod różnymi identyfikatorami:

- `signature_algorithms` (`13`) — akceptowane schematy dla podpisu `CertificateVerify` drugiej strony.
- `signature_algorithms_cert` (`50`) — akceptowane schematy dla podpisów na samym łańcuchu certyfikatów (domyślnie przyjmuje `signature_algorithms`, gdy jest nieobecne).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) obejmuje
`EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`,
`RsaPssPssSha256`, `Ed25519Scheme` oraz schematy wyłącznie dla certyfikatów,
takie jak `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()`
odrzuca SHA-1, RSA PKCS#1 v1.5 oraz `Unknown`.

## `supported_versions` (§4.2.1) — dwa nośniki {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 ma kod `0x0304` (`TLS_1_3`), podczas gdy `ClientHello.legacy_version`
pozostaje `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` definiuje
również `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) oraz
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) do wykrywania zaniżenia wersji
zgodnie z RFC 8446 §4.1.3.

## Klucz wstępnie współdzielony (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` udostępnia `PskIdentity`, `OfferedPsks`,
`BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder` oraz
`obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // po jednym na tożsamość, wynik HMAC-Hash
    }
}
```

Wyprowadzanie wiązadła (binder) (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" lub "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` obejmuje wszystko aż do bloku wiązadeł z jego
wyłączeniem. Wybierz `BinderFlavor.ResumptionBinder` dla biletów sesji oraz
`BinderFlavor.ExternalBinder` dla zewnętrznie dostarczonych kluczy PSK.
`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` oblicza
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Wczesne dane (§4.2.10) {#early-data-4-2-10}

Rozszerzenie o ID `42` występuje w trzech nośnikach w dwóch kształtach sieciowych:

- **`ClientHello` oraz `EncryptedExtensions`**: puste ciało (0 bajtów), reprezentowane jako `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: 4-bajtowe big-endian `max_early_data_size` (`UInt32`), ogłaszające maksymalny budżet bajtów 0-RTT przy wznowieniu.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Parametry transportowe QUIC (RFC 9001 §8.2) i limit rozmiaru rekordu (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: opakowuje nieprzezroczystą sekwencję bajtów wytworzoną przez `core.net.quic.transport_params.encode` i przekazuje ją dosłownie między uzgadnianiem TLS 1.3 a QUIC.
- **`record_size_limit` (`28`)**: przenosi 16-bitowy limit (`Extension.RecordSizeLimitExt { limit }`), ograniczony z góry przez `16384` (2¹⁴) i zalecany jako co najmniej `64`, aby uniknąć fragmentacji alertów.

## Przepuszczanie nieznanych rozszerzeń i rozszerzeń GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` zachowuje
nierozpoznane rozszerzenia dla GREASE oraz zgodności w przód. Jego pola są
prywatne dla `core.net.tls13.handshake.extension`; wywołujący konstruują
wartości GREASE za pomocą `grease_extension` albo przekazują zdekodowane
wartości `Extension.Unknown` bezpośrednio do `encode_extension`:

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

## Zobacz także {#see-also}

- [Przegląd `core.net.tls13`](/pl/docs/stdlib/net/tls/) — mapa modułów i status zgodności.
- [Maszyna stanowa uzgadniania](/pl/docs/stdlib/net/tls/handshake) — jak rozszerzenia napędzają `ClientSm` i `ServerSm`.
- [Parametry transportowe QUIC](/pl/docs/stdlib/net/quic/transport-params) — format sieciowy przenoszony wewnątrz rozszerzenia `57`.
