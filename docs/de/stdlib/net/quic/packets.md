---
sidebar_position: 3
title: "QUIC-Pakete (RFC 9000 §17)"
description: "Long-Header- und Short-Header-Paketlayouts, Version Negotiation, Retry sowie die Parse-/Build-Pipeline."
locale: "de"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/de/docs/stdlib/net/quic/packets"
---

# QUIC-Pakete — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Die Paketschicht liegt in `core.net.quic.packet`. Sie stellt einen
`Packet`-Summentyp mit drei Varianten bereit — `Long(LongPacket)`,
`Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` — sowie die
Parse- und Build-Funktionen zwischen dem UDP-Transport und dem Frame-Decoder.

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
| [nur Initial]      |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← umfasst PN-Bytes + Nutzdaten + 16-Byte-AEAD-Tag
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Die Long-Typ-Bits `TT` wählen den Untertyp:

| Typ-Bits | Untertyp | Erstes Byte (nach HP) |
|:--------:|----------|-----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (keine PN) |

Die reservierten Bits `RR` MÜSSEN nach Entfernen des Header-Schutzes 0 sein;
sind sie gesetzt, MUSS der Empfänger die Verbindung mit `PROTOCOL_VIOLATION`
schließen.

### Initial-Paket (§17.2.2) {#initial-packet-17-2-2}

Initial-Pakete tragen den ersten CRYPTO-Frame des Handshakes
(`ClientHello` / `ServerHello`) sowie ACKs. Das Token-Feld spiegelt ein
Server-Retry-Token (nach Retry) oder ein `NEW_TOKEN`-Token (bei
wiederaufgenommenen Verbindungen) wider; andernfalls ist es leer.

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

[`initial_handshake_parse_kat`](#references) testet genau dieses Layout sowie
eine Variante mit 4-Byte-Token (`"tokn"`) und die Zurückweisung eines
abgeschnittenen Tokens.

### Handshake und 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identisch zu Initial ohne die Token-Felder; es ändern sich lediglich die
Typ-Bits. Handshake-Pakete werden mit den aus `handshake_secret` abgeleiteten
Handshake-AEAD-Schlüsseln verschlüsselt; 0-RTT verwendet die bei der
Wiederaufnahme abgeleiteten Early-Data-Schlüssel.

### Retry (§17.2.5) {#retry-17-2-5}

Ein QUIC-v1-Retry trägt die vom Server gewählte Quell-Verbindungs-ID, ein Token
und ein 16-Byte-Integritäts-Tag. Die Ziel-ID gibt die Quell-ID des Clients aus
dessen Initial-Paket zurück.

```
0xF0–0xFF                                  ← erstes Byte, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID-Länge + DCID]
[SCID-Länge + SCID]
[Retry-Token (variabel)]
[Integritäts-Tag (fest 16 Bytes)]
```

Das Tag ist `AEAD_AES_128_GCM` mit festem Schlüssel und Nonce gemäß
RFC 9001 §5.8:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Die AAD ist die längenpräfixierte ursprüngliche Ziel-ID, gefolgt von allen
empfangenen Bytes des Retry vor dem Tag. Um ein Paket zu konstruieren,
übergeben Sie die Version, die ursprüngliche Ziel-ID, die Client-Quell-ID, die
Server-Retry-Quell-ID und das Token an `build_server_retry` in
`core.net.quic.connection_sm.retry`. Die Retry-Quell-ID des Servers ist das
HKDF-Eingangsschlüsselmaterial für die nächsten Initial-Schlüssel.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Spezielle Form des ersten Bytes — das Versionsfeld `0x00000000` wählt
unabhängig von den Typ-Bits den VN-Zweig. Der Rumpf ist eine Liste von 4 Bytes
großen unterstützten Versionen:

```
[erstes Byte: beliebig]
0x00 0x00 0x00 0x00                        ← Version = 0 → VN-Sentinel
[DCID-Länge + DCID]
[SCID-Länge + SCID]
[Unterstützte Versionen: je 4 Bytes, N ≥ 1]
```

`parse_long` verzweigt zum VN-Parsing, sobald es `version == 0` sieht.
RFC 9369 QUIC v2 (`0x6B3343CF`) erscheint neben v1 (`0x00000001`) sowie
GREASE-Versionen nach RFC 8701 (jedes Byte hat das untere Nibble `0xA` — z. B.
ist `0xAABAAAAA` gemäß Spezifikation gegreased). Siehe
[`version_greased_predicate`](#references) und [`retry_vn_parse_kat`](#references).

## Short-Header-Pakete (§17.3) {#short-header-packets-17-3}

1-RTT-Pakete verwenden einen kompakten Header, bei dem die DCID-Länge *nicht auf
der Leitung* steht — der Empfänger kennt sie aus dem Kontext der CID-Vergabe.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Ziel-CID (dcid_len Bytes)             |
| Packet Number (1..4 Bytes)            |
| Payload (..)                          |
```

Bit-Semantik:

- **Bit 7 (form)** = 0 für Short-Header.
- **Bit 6 (fixed)** = 1; wird ohne GREASE-Aushandlung eine 0 empfangen, MUSS der
  Empfänger mit `PROTOCOL_VIOLATION` schließen.
- **Bit 5 (spin)** — Latency-Spin-Bit nach RFC 9000 §17.4; optionales passives
  RTT-Signal.
- **Bits 4-3 (reserved)** — MÜSSEN nach Entfernen des Header-Schutzes 0 sein.
- **Bit 2 (key phase)** — Signal für die Schlüsselaktualisierung nach
  RFC 9001 §6 (kippt bei jeder Rotation).
- **Bits 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Der Header-Schutz maskiert die Bits 0-4 (untere 5 Bits) und die PN-Bytes; die
Bits 5-7 (spin / fixed / form) bleiben sichtbar. Siehe
[`short_header_fields`](#references) und
[`short_header_parse_roundtrip`](#references).

## Paketnummer-Kodierung (§17.1) {#packet-number-encoding-17-1}

Paketnummern sind vollständige 62-Bit-Werte, die Wire-Darstellung wird jedoch je
nach Flag-Bits auf 1–4 Bytes gekürzt.
`encode_packet_number_len(pn, largest_acked)` wählt die minimale Breite, die
die gekürzte Form eindeutig hält:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Der Decoder kehrt dies über
`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` mithilfe des
Standardalgorithmus zur Fenster-Wiederherstellung (RFC 9000 §A.3) um. Siehe
[`pn_encoding_kat`](#references).

## Build-Pipeline {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame für jeden Frame (→ Nutzdaten-Bytes)
  → Header bauen (erstes Byte | Version | CIDs | [Token] | Länge | PN)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → HP-Maske aus Sample = ciphertext[4..20] anwenden
  → Wire-Datagramm
```

Die Paket-Builder in `core.net.quic.connection_sm.tx` akzeptieren geliehene
Eingaben. `LongPacketInput.new` übernimmt den Long-Pakettyp, die Version, Ziel-
und Quell-Verbindungs-IDs, das Token, die Paketnummer, die größte bestätigte
Nummer, die Frames und die gerichteten Schlüssel. `ShortPacketInput.new`
übernimmt die Ziel-ID, das Spin-Bit, die Key-Phase, die Paketnummer, die größte
bestätigte Nummer, die Frames und die gerichteten Schlüssel. Übergeben Sie die
Eingabe an `build_long_packet` oder `build_short_packet`. Beispielsweise
benötigen eine ein Byte lange Paketnummer und ein ein Byte langes `PING` zwei
`PADDING`-Bytes, um das Sample für den Header-Schutz bereitzustellen.
Paketnummern müssen kleiner als 2⁶² sein. Retry-Pakete verwenden ihr eigenes
Integritäts-Tag-Format.

[`build_long_packet_integration_kat`](#references) treibt die gesamte Pipeline
mit den Initial-Schlüsseln aus RFC 9001 §A.1 und prüft die strukturellen
Invarianten nach dem Header-Schutz (Form-/Fixed-Bits, Version in Big-Endian,
DCID erhalten, AEAD-Expansion begrenzt).
[`build_short_packet_integration_kat`](#references) ist das 1-RTT-Gegenstück.

Um Pakete zusammenzuführen (Coalescing), übergeben Sie eine Liste aus
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` oder `.one_rtt`-Werten an
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` und rufen Sie
`assemble(&plan)` auf. Geben Sie die Paketnummer, die größte bestätigte Nummer
und die gerichteten Schlüssel für jeden Paketnummernraum an. Ein
Short-Header-Paket darf höchstens einmal am Ende des Datagramms erscheinen.

`pad_to` legt die Mindestgröße des Datagramms in Bytes fest. Das letzte Paket
trägt die zusätzlichen `PADDING`-Frames innerhalb seiner authentifizierten
Nutzdaten. Das `Length`-Feld eines Long-Pakets schließt dieses Padding mit ein,
und das Überschreiten einer Kodierungsgrenze von `Length` kann das Datagramm
geringfügig größer als das geforderte Minimum machen. Ein leerer Plan kann bei
`pad_to` gleich null ein leeres Datagramm erzeugen.

Die Empfangsfunktionen `parse_long_packet` und `parse_short_packet` liefern
`InboundPacket` zurück. Dessen Methode `consumed()` gibt die Anzahl der
Wire-Bytes des Pakets zurück, einschließlich bei einem
Version-Negotiation-Paket. Für die Varianten `Long` und `Short` liefert
`packet_number()` die rekonstruierte Nummer, und `payload()` leiht die
authentifizierten Frame-Bytes aus. Ein Tag-Fehler liefert `RxError.AeadFailure`.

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
