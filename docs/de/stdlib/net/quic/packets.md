---
sidebar_position: 3
title: "QUIC-Pakete (RFC 9000 §17)"
description: "Long-Header- und Short-Header-Paketlayouts, Version Negotiation, Retry, Paketnummern-Kodierung und die geschützte Build-/Empfangs-Pipeline."
status: partial
status_detail: "Paket-Header-Codecs, Koaleszierung und TX/RX/Retry-Pipelines verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/quic/packet und core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/de/docs/stdlib/net/quic/packets"
---

# QUIC-Pakete — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Der Klartext-Paketcodec befindet sich in `core.net.quic.packet` und stellt den
Summentyp `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { .. }`) sowie `parse_long`, `parse_short`,
`encode_packet_number_len` und `decode_packet_number` bereit (alle Felder auf
`LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` und
`Packet.VersionNegotiation` sind privat für `core.net.quic.packet`). Die
geschützten TX-, RX-, Koaleszierungs- und Retry-Pipelines, die AEAD-Versiegelung
und Header-Schutz kombinieren, liegen in
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Schnellstart {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // QUIC-v1-Unterstützung und Erkennung gegreaster Versionen nach RFC 8701 prüfen.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Paketnummer 0x0001_0005 bei gegebenem largest_acked = 0x0001_0000 kürzen.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Klartext-Initial-Paket dekodieren (1-Byte-PN, 4-Byte-DCID, leere SCID/Token).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Long-Header-Pakete (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN-Bytes + Nutzdaten + 16-Byte-AEAD-Tag
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Die Long-Type-Bits `TT` wählen `LongPacketType`:

| Typ-Bits | Untertyp | Erstes Byte (nach HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (keine Paketnummer) |

Gemäß RFC 9000 §17.2 müssen die reservierten Bits `RR` nach Entfernen des
Header-Schutzes `0` sein (`TransportErrorCode.PROTOCOL_VIOLATION` bei Bits
ungleich null; die Post-HP-Validierung der reservierten Bits und des Fixed-Bits
wird in `packet.vr` / `rx.vr` noch nicht automatisch durchgesetzt).

### Initial, Handshake und 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial-Pakete tragen frühe `CRYPTO`- und `ACK`-Frames sowie ein optionales
Retry- oder `NEW_TOKEN`-Token. Beispiel-Klartextlayout für ein Initial-Paket
mit leerem Token und 4-Byte-DCID:

```text
0xC0                                       // erstes Byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-Byte-DCID
0x00                                       // leere SCID
0x00                                       // leere Tokenlänge
0x04                                       // Length = 4 (1 PN + 3 Nutzdaten)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // Nutzdaten
```

Handshake- und 0-RTT-Pakete nutzen dasselbe Header-Layout ohne die
Token-Felder und unterscheiden sich lediglich durch Typ-Bits und
Verschlüsselungsschlüssel.

### Retry (§17.2.5) {#retry-17-2-5}

Ein QUIC-v1-Retry-Paket trägt die vom Server gewählte Source-CID, ein opakes
Retry-Token sowie ein 16-Byte-`AEAD_AES_128_GCM`-Integritätstag, das mit dem
festen Schlüssel und der Nonce gemäß RFC 9001 §5.8 berechnet wird
(`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // erstes Byte, Typ = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variabel)]
[Integrity Tag (16 Bytes)]
```

Verwenden Sie `core.net.quic.connection_sm.retry.build_server_retry` auf dem
Server und `accept_retry` auf dem Client; `accept_retry` verifiziert das Tag
und leitet frische Initial-Schlüssel aus der Retry-SCID des Servers ab
([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Version Negotiation (§17.2.1) {#version-negotiation-17-2-1}

Wenn `Version == 0x00000000` (`VERSION_NEGOTIATION`), dekodiert `parse_long`
ein Version-Negotiation-Paket, das eine Liste von 4-Byte-unterstützten
Versionen enthält. `core.net.quic.version` definiert `VERSION_1` (`0x00000001`),
`VERSION_2` (`0x6B3343CF`, RFC 9369) und `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` akzeptiert `VERSION_1`; `is_greased(v)` erkennt nach RFC 8701
gegreaste Werte der Form `0x?A?A?A?A`.

## Short-Header-Pakete (§17.3) {#short-header-packets-17-3}

1-RTT-Pakete lassen die DCID-Länge auf der Leitung weg (aus der lokalen
CID-Länge bekannt):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len Bytes)      |
| Packet Number (1..4 Bytes)            |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (erforderlich, sofern kein GREASE-Bit ausgehandelt).
- Bit 5 (`spin`) = Latenz-Spin-Bit nach RFC 9000 §17.4.
- Bits 4–3 (`reserved`) = müssen nach HP `0` sein.
- Bit 2 (`key_phase`) = wechselt bei jeder Schlüsselrotation nach RFC 9001 §6.
- Bits 1–0 (`pn_len - 1`) = 1, 2, 3 oder 4 PN-Bytes.

Der Header-Schutz maskiert die unteren 5 Bits des ersten Bytes sowie die
PN-Bytes, sodass Form-, Fixed- und Spin-Bit sichtbar bleiben.

## Paketnummern-Kodierung (§17.1) {#packet-number-encoding-17-1}

Paketnummern sind 62-Bit-Ganzzahlen, die auf der Leitung auf 1–4 Bytes gekürzt
werden. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
wählt die kürzeste eindeutige Kodierung:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` stellt gemäß RFC 9000
§A.3 die vollständige Paketnummer wieder her.

## Geschützte TX-, Koaleszierungs- und RX-Pipelines {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame für jeden Frame
  -> Klartext-Header bauen (erstes Byte, Version, CIDs, [Token], Länge, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> Header-Schutz-Maske anwenden aus sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> Wire-Datagramm
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` und
  `ShortPacketInput.new` leihen CIDs, Frames und richtungsgebundene
  `QuicSpaceKeys` aus und übergeben sie an `build_long_packet` oder
  `build_short_packet`. Kurze Nutzdaten (wie eine 1-Byte-PN plus ein
  1-Byte-`PING`) werden von `encode_frames` automatisch auf mindestens
  `4 - pn_len` Bytes aufgefüllt, sodass das 16-Byte-Header-Schutz-Sample
  verfügbar ist, ohne manuell `PADDING` hinzuzufügen. Paketnummern `>= 2⁶²`
  schlagen mit `TxError.InvalidPacketNumber` fehl; die Übergabe von
  `LongPacketType.Retry` liefert `TxError.InvalidLongPacketType`.
- **Koaleszierung (`core.net.quic.connection_sm.coalesce`)**: Übergeben Sie
  Einträge `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` an
  `CoalescePlan.new(version, dcid, scid, packets, pad_to)` und rufen Sie
  `assemble(&plan)` auf. Höchstens ein Short-Header-Paket darf vorkommen, und
  zwar nur als letztes (`CoalesceError.MultipleShortHeaders` /
  `CoalesceError.ShortHeaderNotLast`). `pad_to` setzt die minimale
  Datagrammlänge bis `MAX_PLPMTU`, indem `PADDING` in der authentifizierten
  Nutzlast des letzten Pakets angehängt wird (ein leerer Plan mit `pad_to`
  ungleich null liefert `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` und
  `parse_short_packet` liefern `Result<InboundPacket, RxError>`.
  `InboundPacket.consumed()` meldet die verbrauchten Wire-Bytes über alle
  Varianten; `InboundLongPacket` und `InboundShortPacket` stellen
  `packet_number()` und `payload()` bereit. Fehler bei der Tag-Verifizierung
  liefern `RxError.AeadFailure`.

## Siehe auch {#see-also}

- [`core.net.quic` Überblick](/de/docs/stdlib/net/quic/) — Modulübersicht und Konformitätsstatus.
- [QUIC-Frames](/de/docs/stdlib/net/quic/frames) — Kodierung der Nutzdaten-Frames.
- [QUIC-Kryptografie](/de/docs/stdlib/net/quic/crypto) — AEAD-Schlüssel, Header-Schutz und Retry-Tag.
