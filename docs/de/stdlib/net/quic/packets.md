---
sidebar_position: 3
title: "QUIC-Pakete (RFC 9000 §17)"
description: "Long-Header- und Short-Header-Paketlayouts, Version Negotiation, Retry sowie die Parse-/Build-Pipeline."
locale: "de"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/de/docs/stdlib/net/quic/packets"
---

# QUIC-Pakete — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Die Klartext-Paketschicht liegt in `core.net.quic.packet`. Sie stellt den
Summentyp `Packet` mit drei Varianten — `Long(LongPacket)`,
`Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — sowie
die Klartext-Header- und Paketnummern-Codecs (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`) bereit. Die geschützten
Build-, Empfangs-, Koaleszierungs- und Retry-Pipelines mit AEAD-Versiegelung
und Header-Schutz liegen in
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Long-Header-Pakete (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← erstes Byte: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← umfasst PN-Bytes + Nutzdaten + 16-Byte-AEAD-Tag
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Die Long-Typbits `TT` wählen den Untertyp (`LongPacketType`):

| Typbits | Untertyp | Erstes Byte (nach HP) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (keine PN) |

Die reservierten Bits `RR` MÜSSEN nach dem Entfernen des Header-Schutzes 0
sein; sind sie gesetzt, MUSS der Empfänger die Verbindung mit
`TransportErrorCode.PROTOCOL_VIOLATION` schließen.

### Initial-Paket (§17.2.2) {#initial-packet-17-2-2}

Initial-Pakete tragen den ersten `CRYPTO`-Frame des Handshakes
(`ClientHello` / `ServerHello`) sowie ACKs. Das Token-Feld spiegelt ein
Server-Retry-Token (nach Retry) oder ein `NEW_TOKEN`-Token (bei
wiederaufgenommenen Verbindungen) wider und ist ansonsten leer.

Wire-Layout für ein Initial-Paket mit leerem Token und minimaler DCID:

```
0xC0                                       ← erstes Byte, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4-Byte-DCID
0x00                                       ← leere SCID
0x00                                       ← leere Token-Länge
0x04                                       ← Length = 4 (1 PN + 3 Nutzdaten)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← Nutzdaten
```

[`initial_handshake_parse_kat`](#references) prüft exakt dieses Layout sowie
eine Variante mit 4-Byte-Token (`"tokn"`) und die Zurückweisung abgeschnittener
Tokens.

### Handshake und 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identisch zu Initial abzüglich der Token-Felder; es ändern sich nur die
Typbits. Handshake-Pakete werden mit den aus `handshake_secret` abgeleiteten
AEAD-Schlüsseln der Handshake-Stufe verschlüsselt; 0-RTT nutzt die während der
Wiederaufnahme abgeleiteten Early-Data-Schlüssel.

### Retry (§17.2.5) {#retry-17-2-5}

Ein QUIC-v1-Retry enthält die vom Server gewählte Quell-Verbindungs-ID, ein
Token und ein 16-Byte-Integritäts-Tag. Die Ziel-ID spiegelt die Quell-ID des
Clients aus dessen Initial-Paket wider.

```
0xF0–0xFF                                  ← erstes Byte, Typ=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID-Länge + DCID]
[SCID-Länge + SCID]
[Retry-Token (variabel)]
[Integrity Tag (16 Bytes fest)]
```

Das Tag wird mit `AEAD_AES_128_GCM` und dem festen Schlüssel bzw. der festen
Nonce aus RFC 9001 §5.8 berechnet (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Die AAD besteht aus der längenpräfigierten ursprünglichen Ziel-ID gefolgt von
allen empfangenen Bytes des Retry vor dem Tag. Um ein Server-Retry zu
erstellen, übergeben Sie Version, ursprüngliche Ziel-ID, Client-Quell-ID,
Server-Retry-Quell-ID und Token an `build_server_retry` in
`core.net.quic.connection_sm.retry`. Clientseitig verifiziert `accept_retry`
das Integritäts-Tag und leitet die nächsten Initial-Paketschutzschlüssel mit
der Server-Retry-Quell-ID als HKDF-Eingabematerial ab.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Spezielle Form des ersten Bytes — das Versionsfeld `0x00000000`
(`VERSION_NEGOTIATION`) wählt unabhängig von den Typbits den VN-Zweig. Der
Rumpf ist eine Liste von 4-Byte-Versionen:

```
[erstes Byte: beliebig]
0x00 0x00 0x00 0x00                        ← Version = 0 → VN-Sentinel
[DCID-Länge + DCID]
[SCID-Länge + SCID]
[Unterstützte Versionen: je 4 Bytes, N ≥ 1]
```

`parse_long` verzweigt zur VN-Analyse, sobald es `version == 0` beobachtet.
`core.net.quic.version` definiert `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) und `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` akzeptiert aktuell `VERSION_1`; `VERSION_2` ist für das
Parsen von Version Negotiation definiert. `is_greased(v)` erkennt nach RFC 8701
gegreaste Versionen mit dem Muster `0x?A?A?A?A` (jedes Byte hat das niedrige
Nibble `0xA` — z. B. `0xAABAAAAA`). Siehe
[`version_greased_predicate`](#references) und
[`retry_vn_parse_kat`](#references).

## Short-Header-Pakete (§17.3) {#short-header-packets-17-3}

1-RTT-Pakete nutzen einen kompakten Header, bei dem die DCID-Länge *nicht auf
der Leitung steht* — der Empfänger kennt sie aus dem CID-Ausgabekontext.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Bit-Bedeutung:

- **Bit 7 (form)** = 0 für Short-Header.
- **Bit 6 (fixed)** = 1; wird 0 ohne GREASE-Aushandlung empfangen, MUSS der
  Empfänger mit `TransportErrorCode.PROTOCOL_VIOLATION` schließen.
- **Bit 5 (spin)** — Latenz-Spin-Bit nach RFC 9000 §17.4; optionales passives
  RTT-Signal.
- **Bits 4-3 (reserved)** — MÜSSEN nach HP-Entfernung 0 sein.
- **Bit 2 (key phase)** — Schlüsselwechsel-Signal nach RFC 9001 §6 (wechselt
  bei jeder Rotation).
- **Bits 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Der Header-Schutz maskiert die Bits 0–4 (die unteren 5 Bits) sowie die
PN-Bytes; die Bits 5–7 (spin / fixed / form) bleiben sichtbar. Siehe
[`short_header_fields`](#references) und
[`short_header_parse_roundtrip`](#references).

## Paketnummer-Kodierung (§17.1) {#packet-number-encoding-17-1}

Paketnummern sind vollständige 62-Bit-Werte, werden auf der Leitung jedoch
gemäß den Flag-Bits auf 1–4 Bytes gekürzt.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
wählt die minimale Breite, bei der die gekürzte Form eindeutig bleibt:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Der Decoder kehrt dies über `decode_packet_number(largest_pn, truncated_pn,
pn_nbits)` mithilfe des Standard-Fenster-Rekonstruktionsalgorithmus um
(RFC 9000 §A.3). Siehe [`pn_encoding_kat`](#references).

## Build-Pipeline {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame für jeden Frame (→ Nutzdaten-Bytes)
  → Header bauen (erstes Byte | Version | CIDs | [Token] | Länge | PN)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → HP-Maske aus sample = wire[pn_offset+4..pn_offset+20] anwenden
  → Wire-Datagramm
```

Die Paket-Builder in `core.net.quic.connection_sm.tx` akzeptieren entliehene
Eingaben. `LongPacketInput.new` nimmt den Long-Pakettyp, die Version, Ziel-
und Quell-Verbindungs-IDs, Token, Paketnummer, größte bestätigte Nummer,
Frames und Richtungsschlüssel (`QuicSpaceKeys`) entgegen.
`ShortPacketInput.new` nimmt Ziel-ID, Spin-Bit, Key-Phase, Paketnummer, größte
bestätigte Nummer, Frames und Richtungsschlüssel entgegen. Übergeben Sie die
Eingabe an `build_long_packet` oder `build_short_packet`. Beispielsweise
erfordern eine Ein-Byte-Paketnummer und ein Ein-Byte-`PING` zwei
`PADDING`-Bytes, damit das 16-Byte-Header-Schutz-Sample ab 4 Bytes nach dem
PN-Feldoffset verfügbar ist. Paketnummern müssen kleiner als 2⁶² sein
(`TxError.InvalidPacketNumber`), und `LongPacketType.Retry` wird mit
`TxError.InvalidLongPacketType` abgelehnt, da Retry-Pakete ihr eigenes
Integritäts-Tag-Format nutzen.

[`build_long_packet_integration_kat`](#references) durchläuft die gesamte
Pipeline mit den Initial-Schlüsseln aus RFC 9001 §A.1 und prüft die
Strukturinvarianten nach Header-Schutz (Form-/Fixed-Bits, Version Big-Endian,
DCID unverändert, begrenzte AEAD-Erweiterung).
[`build_short_packet_integration_kat`](#references) ist das 1-RTT-Pendant.

Zum Koaleszieren von Paketen verwenden Sie
`core.net.quic.connection_sm.coalesce`: Übergeben Sie eine Liste aus
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` oder `.one_rtt` an
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` und rufen Sie
`assemble(&plan)` auf. Geben Sie Paketnummer, größte bestätigte Nummer und
Richtungsschlüssel für den jeweiligen Nummernraum an. Ein Short-Header-Paket
darf höchstens einmal und nur am Ende des Datagramms erscheinen
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to` legt die Mindestgröße des Datagramms in Bytes fest (begrenzt durch
`MAX_PLPMTU`). Das letzte Paket trägt eventuelle zusätzliche `PADDING`-Frames
in seinen authentifizierten Nutzdaten. Das Length-Feld eines Long-Pakets
schließt dieses Padding ein, und das Überschreiten einer
Length-Kodierungsgrenze kann das Datagramm geringfügig größer machen als das
angeforderte Minimum. Ein leerer Plan erzeugt ein leeres Datagramm bei
`pad_to == 0` und liefert `CoalesceError.InvalidDatagramSize` bei
`pad_to > 0`.

In `core.net.quic.connection_sm.rx` liefern `parse_long_packet` und
`parse_short_packet` `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` liefert die Anzahl verbrauchter Wire-Bytes über
alle Varianten hinweg (einschließlich `VersionNegotiation`). Das Matchen auf
`InboundPacket.Long(packet)` oder `InboundPacket.Short(packet)` ergibt
`InboundLongPacket` bzw. `InboundShortPacket`, deren `packet_number()` die
rekonstruierte Paketnummer liefert und deren `payload()` die authentifizierten
Frame-Bytes entleiht. Ein AEAD-Tag-Fehler liefert `RxError.AeadFailure`.

## Referenzen {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
