---
sidebar_position: 3
title: "TLS 1.3-Erweiterungen (RFC 8446 §4.2)"
description: "Vollständiger Erweiterungskatalog mit Wire-Layout, Trägerregeln und bytegenauen KATs."
locale: "de"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/de/docs/stdlib/net/tls/extensions"
---

# TLS 1.3-Erweiterungen — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` stellt einen einzigen Summentyp `Extension`
bereit, der jede von warp gesprochene Erweiterung abdeckt. Der Decoder arbeitet kontextabhängig:
`decode_extensions_block(reader, ctx)` verzweigt anhand der Trägernachricht
(`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`), sodass `supported_versions` korrekt in
`SupportedVersionsClient` bzw. `SupportedVersionsServer` aufgelöst wird.

Jede Erweiterung umschließt ihren Rumpf mit einem `u16`-Längenpräfix:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Erweiterungskatalog {#extension-catalogue}

| ID | Name | Träger | KAT |
|---:|------|--------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | indirekt über [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (zuletzt), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` wählt einen der
16 GREASE-Bezeichner anhand der unteren vier Bits seiner `UInt64`-Eingabe aus.
Beispielsweise wird die Eingabe `2` als `2a 2a 00 00` kodiert – ein Bezeichner gefolgt von
einem Rumpf der Länge null. Der Erweiterungsdecoder bewahrt Bezeichner und Rumpf
einer unbekannten Erweiterung beim erneuten Kodieren. Ein abgeschnittener Rumpf liefert
`CodecError.Truncated`.

## Key Share (§4.2.8) — drei Träger {#key-share-4-2-8-three-carriers}

Die KeyShare-Erweiterung besitzt je nach Träger drei strukturell
verschiedene Wire-Formen:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← je angebotener Gruppe wiederholt

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← einzelner ausgewählter Share

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← kein Schlüsselmaterial
```

ADT:

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

Unterstützte Named Groups (RFC 8446 §4.2.7): X25519 (0x001D, verpflichtend),
Secp256r1 (0x0017, verpflichtend für WebPKI), Secp384r1, Secp521r1, X448,
ffdhe2048/3072/4096. Siehe
[`named_group_codepoints`](#references).

## `signature_algorithms` vs. `signature_algorithms_cert` (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Zwei Erweiterungen mit *identischem Wire-Layout*, aber unterschiedlichen IDs:

- `signature_algorithms` (13) — Akzeptanzliste des Peers für die
  `CertificateVerify`-Signatur der Gegenseite.
- `signature_algorithms_cert` (50) — Akzeptanzliste des Peers für
  Signaturen auf der *Zertifikatskette* selbst. Fehlt sie, gilt die Liste
  der anderen Erweiterung.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

Codepoints für `SignatureScheme` (§4.2.3 / §4.4.3): `rsa_pkcs1_sha256`,
`ecdsa_secp256r1_sha256`, `rsa_pss_rsae_sha256`, `ed25519` usw. Ein
Verfahren ist für `CertificateVerify` genau dann zulässig, wenn es nach TLS 1.2 liegt (kein
SHA-1, kein PKCS#1 v1.5); `SignatureScheme.is_valid_for_certificate_verify()`
setzt dies durch.

## `supported_versions` (§4.2.1) — zwei Träger {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 ist `0x0304`; die Legacy-Version im äußeren `ClientHello.legacy_version`
ist immer `0x0303` (TLS-1.2-Sentinel). Die *tatsächliche* Version steht in dieser
Erweiterung. Downgrade-Sentinels (§4.1.3) ergänzen die Logik: Ein
1.3-fähiger Client, der TLS 1.2 empfängt, muss auf `DOWNGRD\x01`
in den letzten 8 Bytes von `ServerHello.random` prüfen und bei Vorhandensein abbrechen.

## Pre-Shared Key (§4.2.11) {#pre-shared-key-4-2-11}

Der Resumption-Träger: identifiziert vom Client angebotene PSKs sowie
HMAC-Binder als Besitznachweis:

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← einer je Identität, HMAC-Hash-Ausgabe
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

`Truncate(CH1)` = alles bis ausschließlich zum Binder-Block
selbst. `ResumptionBinder` für Tickets aus `NewSessionTicket`;
`ExternalBinder` für Out-of-Band-PSKs.

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32`
verbirgt das reale Alter gegenüber passiven Beobachtern.

Siehe [`psk_extension_encode_kat`](#references),
[`binder_flavor_label`](#references).

## Early Data (§4.2.10) — drei Formen {#early-data-4-2-10-three-forms}

Dieselbe Erweiterungs-ID (42), drei Ausprägungen je nach Träger:

- **ClientHello + EncryptedExtensions:** leerer Rumpf (0 Bytes).
- **NewSessionTicket:** 4-Byte `max_early_data_size` (u32 Big-Endian)
  — kündigt das 0-RTT-Budget für die nächste Wiederaufnahme an.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Siehe [`nst_early_data_ext_kat`](#references),
[`early_data_budget`](#references).

## QUIC-Transportparameter (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

Erweiterungs-ID 57 umschließt eine opake Bytefolge, welche die von
`core.net.quic.transport_params.encode` erzeugten QUIC-`transport_params`-Wire-Daten trägt:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Die TLS-Schicht parst den Rumpf nicht; QUIC übernimmt dies nach Abschluss des
Handshakes. Siehe [`quic_tp_record_size_ext_kat`](#references).

## Record-Größenbegrenzung (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Kündigt die maximale Record-Plaintext-Größe an, die der Sender zu empfangen
bereit ist. Die innere Plaintext-Obergrenze von TLS 1.3 liegt bei 16384 (2¹⁴); `limit` MUSS
≥ 64 sein, um Fragilität bei der Alert-Größe zu vermeiden. Siehe
[`quic_tp_record_size_ext_kat`](#references).

## Weiterleitung unbekannter Erweiterungen {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

Bewahrt jeden Erweiterungstyp, den warp nicht strukturell dekodiert.
Dies ist erforderlich für GREASE und für Aufwärtskompatibilität, wenn ein Peer eine
Erweiterung ankündigt, welche die Plattform noch nicht versteht.

## Referenzen {#references}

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
