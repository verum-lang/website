---
sidebar_position: 3
title: "TLS 1.3-Erweiterungen (RFC 8446 §4.2)"
description: "Vollständiger Erweiterungskatalog mit Wire-Layout, Trägerregeln und bytegenauen KATs."
locale: "de"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/de/docs/stdlib/net/tls/extensions"
---

# TLS 1.3-Erweiterungen — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` stellt den Summentyp `Extension` und den
kontextabhängigen Codec der TLS-1.3-Handshake-Schicht bereit.
`decode_extensions_block(reader, ctx)` verzweigt anhand des Trägerkontexts
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), sodass kontextabhängige
Erweiterungen (`supported_versions`, `key_share` und `early_data`) in die
exakte Trägervariante dekodiert werden.

Jede Erweiterung umschließt ihren Rumpf mit einem `u16`-Längenpräfix:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Erweiterungskatalog {#extension-catalogue}

| ID | Name | Träger | Codec | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indirekt über [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | Konstante + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (zuletzt), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` bewahrt `compress_certificate` (27), `pre_shared_key` (41)
und `signed_certificate_timestamp` (18) als `Extension.Unknown`-Nutzdaten auf,
während eigene Codecs in `core.net.tls13.cert_compress` und
`core.net.tls13.handshake.psk` die Rümpfe nach RFC 8879 und RFC 8446 §4.2.11
direkt kodieren und dekodieren.

`core.net.tls13.handshake.grease.grease_extension(entropy)` wählt mithilfe der
niedrigsten vier Bits seiner `UInt64`-Eingabe einen der 16 GREASE-Bezeichner
aus. Beispielsweise wird Eingabe `2` als `2a 2a 00 00` kodiert — ein Bezeichner
gefolgt von einem Rumpf der Länge null. Der Erweiterungsdecoder erhält
Bezeichner und Rumpf unbekannter Erweiterungen beim erneuten Kodieren. Ein
abgeschnittener Rumpf liefert `CodecError.Truncated`.

## Key Share (§4.2.8) — drei Träger {#key-share-4-2-8-three-carriers}

Die Erweiterung `key_share` besitzt abhängig vom Träger drei strukturell
unterschiedliche Wire-Formen:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← für jede angebotene Gruppe wiederholt

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← ein einziger ausgewählter Share

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← kein Schlüsselmaterial
```

ADT-Varianten (die Felder haben die Sichtbarkeit
`public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definiert
Codepoints für `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) und `Unknown(UInt16)`.
`NamedGroup.is_supported()` liefert `true` für die aktiv ausgehandelten
Gruppen: `X25519`, `Secp256r1` und `Secp384r1`. Siehe
[`named_group_codepoints`](#references).

## `signature_algorithms` vs. `signature_algorithms_cert` (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Zwei Erweiterungen mit *identischem Wire-Layout*, aber unterschiedlichen IDs:

- `signature_algorithms` (13) — Akzeptanzliste der Gegenstelle für die
  `CertificateVerify`-Signatur der anderen Seite.
- `signature_algorithms_cert` (50) — Akzeptanzliste der Gegenstelle für
  Signaturen auf der *Zertifikatskette* selbst. Fehlt sie, gilt die Liste der
  anderen Erweiterung.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) definiert
Varianten wie `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` sowie reine
Zertifikatsvarianten wie `RsaPkcs1Sha256`. Ein Verfahren ist genau dann für
`CertificateVerify` zulässig, wenn es nach TLS 1.2 liegt (kein SHA-1, kein
RSA-PKCS#1 v1.5 und nicht `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` setzt diesen Filter durch.

## `supported_versions` (§4.2.1) — zwei Träger {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 ist `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` ist stets
`0x0303` (Sentinel `LEGACY_VERSION_TLS_1_2`). Die ausgehandelte Version steht
in dieser Erweiterung. Downgrade-Sentinels in `core.net.tls13.version` (§4.1.3)
ergänzen die Prüfung: `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) und
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) stehen in den letzten 8 Bytes von
`ServerHello.random` und führen beim Erkennen durch einen TLS-1.3-Client zum
Abbruch.

## Pre-Shared Key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` enthält die Wiederaufnahmestrukturen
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
        opaque binder<32..255>   ← einer pro Identität, HMAC-Hash-Ausgabe
    }
}
```

Binder-Berechnung (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` ist alles bis unmittelbar vor den Binder-Block. Verwenden Sie
`BinderFlavor.ResumptionBinder` für Tickets aus `NewSessionTicket` und
`BinderFlavor.ExternalBinder` für extern bereitgestellte PSKs.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` berechnet
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`, um das reale
Ticket-Alter vor passiven Beobachtern zu verschleiern.

Siehe [`psk_extension_encode_kat`](#references) und
[`binder_flavor_label`](#references).

## Early Data (§4.2.10) — drei Formen {#early-data-4-2-10-three-forms}

Eine Erweiterungs-ID (42) erscheint in drei Trägernachrichten mit zwei
Wire-Formen:

- **ClientHello + EncryptedExtensions:** leerer Rumpf (0 Bytes), dekodiert als
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** 4-Byte-`max_early_data_size` (`UInt32` Big-Endian),
  das das 0-RTT-Byte-Limit für die nächste Wiederaufnahme ankündigt.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Siehe [`nst_early_data_ext_kat`](#references) und
[`early_data_budget`](#references).

## QUIC-Transportparameter (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Erweiterungs-ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) umschließt eine opake
Bytefolge mit dem Wire-Format der QUIC-Transportparameter aus
`core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Die TLS-Schicht reicht die Bytes unverändert durch; QUIC parst und validiert
sie während der Handshake-Verarbeitung. Siehe
[`quic_tp_record_size_ext_kat`](#references).

## Record-Größenbegrenzung (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Kündigt die maximale Record-Klartextgröße an, die der Absender empfangen kann
(`Extension.RecordSizeLimitExt { limit }`). Die innere Klartext-Obergrenze von
TLS 1.3 beträgt 16384 (2¹⁴); `limit` MUSS mindestens 64 betragen, um
Fragilität bei Alert-Größen zu vermeiden. Siehe
[`quic_tp_record_size_ext_kat`](#references).

## Weiterleitung unbekannter Erweiterungen {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` bewahrt jeden
Erweiterungstyp auf, den `core.net.tls13.handshake.extension` nicht
strukturell dekodiert, und unterstützt damit GREASE-Werte sowie
Vorwärtskompatibilität mit unbekannten Peer-Erweiterungen. Seine Felder sind
privat in `core.net.tls13.handshake.extension`; Aufrufer erzeugen
GREASE-Passthrough-Erweiterungen über `grease_extension` oder erhalten
`Extension.Unknown`-Werte aus `decode_extension` und übergeben sie an
`encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Referenzen {#references}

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
