---
sidebar_position: 3
title: "TLS 1.3-Erweiterungen (RFC 8446 §4.2)"
description: "Vollständiger Katalog der TLS-1.3-Erweiterungen mit Wire-Layout, Trägerregeln, GREASE, PSK, Early Data und QUIC-Transportparametern."
status: unverified
status_detail: "Erweiterungscodecs und GREASE-Hilfsfunktionen sind in core.net.tls13.handshake.{extension, grease, psk} und core.net.tls13.cert_compress implementiert; die Codepunkt-Suiten für named_group, sig_scheme und version sind stable, während die Erweiterungssuiten noch unverified sind."
locale: "de"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/de/docs/stdlib/net/tls/extensions"
---

# TLS 1.3-Erweiterungen — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` stellt den Summentyp `Extension` sowie den
kontextabhängigen Codec für TLS-1.3-Handshake-Nachrichten bereit.
`decode_extensions_block(reader, ctx)` verzweigt anhand von `ExtensionContext`
(`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`,
`EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`,
`NewSessionTicketCtx`), sodass kontextabhängige Erweiterungen
(`supported_versions`, `key_share`, `early_data`) in ihre exakte
Trägervariante dekodiert werden.

Jede Erweiterung umschließt ihren Rumpf mit einer 16-Bit-Big-Endian-Typ-ID
und einer 16-Bit-Bytelänge:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Schnellstart {#quick-start}

Erzeugen Sie eine RFC-8701-GREASE-Erweiterung und prüfen Sie unterstützte TLS-1.3-Named-Groups sowie Signaturverfahren, ohne einen Socket zu öffnen:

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

## Erweiterungskatalog {#extension-catalogue}

| ID | Name | Träger | Codec / Darstellung |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Als `Extension.Unknown` erhalten |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (last), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` bewahrt `compress_certificate` (`27`), `pre_shared_key` (`41`)
und `signed_certificate_timestamp` (`18`) als `Extension.Unknown`-Payloads auf,
während spezialisierte Codecs in `core.net.tls13.cert_compress` und
`core.net.tls13.handshake.psk` deren Rümpfe gemäß RFC 8879 und RFC 8446 §4.2.11
direkt kodieren und dekodieren.

`core.net.tls13.handshake.grease.grease_extension(entropy)` wählt aus den
unteren vier Bits seiner `UInt64`-Eingabe einen der 16 RFC-8701-GREASE-Bezeichner
(beispielsweise wird `2` als `2a 2a 00 00` kodiert). Unbekannte Erweiterungen
behalten ihren Bezeichner und Roh-Rumpf über Dekodierung/Rekodierung hinweg;
abgeschnittene Rümpfe liefern `CodecError.Truncated`.

## Key Share (§4.2.8) — drei Träger {#key-share-4-2-8-three-carriers}

`key_share` besitzt abhängig von der Trägernachricht drei verschiedene
Wire-Layouts:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // pro angebotener Gruppe wiederholt

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // einzelner ausgewählter Anteil

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // kein Schlüsselmaterial
```

Die zugehörigen `Extension`-Varianten (Felder besitzen Sichtbarkeit
`public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definiert Codepunkte
für `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) und `Unknown(UInt16)`.
`NamedGroup.is_supported()` gibt `true` für `X25519`, `Secp256r1` und `Secp384r1`
zurück; `LocalDhePool` und `compute_dhe` führen den Schlüsselaustausch derzeit
für `X25519` und `Secp256r1` aus (die Übergabe von `Secp384r1` liefert
`TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Beide Erweiterungen teilen dasselbe Wire-Layout unter unterschiedlichen IDs:

- `signature_algorithms` (`13`) — akzeptierte Verfahren für die `CertificateVerify`-Signatur des Peers.
- `signature_algorithms_cert` (`50`) — akzeptierte Verfahren für Signaturen auf der Zertifikatskette selbst (fällt bei Fehlen auf `signature_algorithms` zurück).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) umfasst
`EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`,
`RsaPssPssSha256`, `Ed25519Scheme` sowie reine Zertifikatsverfahren wie
`RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` lehnt
SHA-1, RSA PKCS#1 v1.5 und `Unknown` ab.

## `supported_versions` (§4.2.1) — zwei Träger {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 ist `0x0304` (`TLS_1_3`), während `ClientHello.legacy_version` auf
`0x0303` (`LEGACY_VERSION_TLS_1_2`) bleibt. `core.net.tls13.version` definiert
außerdem `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) und
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) für die Downgrade-Erkennung nach
RFC 8446 §4.1.3.

## Pre-Shared Key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` stellt `PskIdentity`, `OfferedPsks`,
`BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder` und
`obfuscated_ticket_age` bereit:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // eines pro Identität, HMAC-Hash-Ausgabe
    }
}
```

Binder-Ableitung (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` umfasst alles bis einschließlich vor dem
Binders-Block. Wählen Sie `BinderFlavor.ResumptionBinder` für Session-Tickets
und `BinderFlavor.ExternalBinder` für extern bereitgestellte PSKs.
`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` berechnet
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Early Data (§4.2.10) {#early-data-4-2-10}

Erweiterungs-ID `42` tritt auf drei Trägern in zwei Wire-Formen auf:

- **`ClientHello` und `EncryptedExtensions`**: leerer Rumpf (0 Bytes), dargestellt als `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: 4-Byte-Big-Endian-`max_early_data_size` (`UInt32`), der das maximale 0-RTT-Bytebudget für die Wiederaufnahme ankündigt.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC-Transportparameter (RFC 9001 §8.2) und Record Size Limit (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: umhüllt die von `core.net.quic.transport_params.encode` erzeugte opake Bytefolge und reicht sie unverändert zwischen dem TLS-1.3-Handshake und QUIC weiter.
- **`record_size_limit` (`28`)**: trägt ein 16-Bit-Limit (`Extension.RecordSizeLimitExt { limit }`), nach oben begrenzt durch `16384` (2¹⁴) und empfohlen mit mindestens `64`, um Alert-Fragmentierung zu vermeiden.

## Durchleitung unbekannter und GREASE-Erweiterungen {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` bewahrt nicht
erkannte Erweiterungen für GREASE und Vorwärtskompatibilität auf. Seine Felder
sind privat für `core.net.tls13.handshake.extension`; Aufrufer erzeugen
GREASE-Werte mit `grease_extension` oder übergeben dekodierte
`Extension.Unknown`-Werte direkt an `encode_extension`:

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

## Siehe auch {#see-also}

- [`core.net.tls13`-Übersicht](/de/docs/stdlib/net/tls/) — Modulkarte und Konformitätsstatus.
- [Handshake-Zustandsautomat](/de/docs/stdlib/net/tls/handshake) — wie Erweiterungen `ClientSm` und `ServerSm` steuern.
- [QUIC-Transportparameter](/de/docs/stdlib/net/quic/transport-params) — Wire-Format innerhalb der Erweiterung `57`.
