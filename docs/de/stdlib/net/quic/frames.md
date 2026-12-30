---
sidebar_position: 2
title: "QUIC-Frames (RFC 9000 §19)"
description: "Byte-exaktes Wire-Layout und Klassifizierung jedes QUIC-Frame-Typs in core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges und core.net.quic.connection_sm.stream_assembler verfügen neben der Dach-Suite core-tests/net/quic über partielle Interpreter-Konformitätsabdeckung; vollständiger Payload-Codec und native AOT-Parität werden weiterhin separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/de/docs/stdlib/net/quic/frames"
---

# QUIC-Frames — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Jedes QUIC-Paket transportiert eine Folge von Frames. Der Frame-Codec liegt in
`core.net.quic.frame` und stellt einen einzigen Summentyp `QuicFrame` mit 24
Varianten bereit. Die Variantenanzahl weicht von der Anzahl der RFC-Typcodes ab,
da mehrere Wire-Codes eine Variante teilen (`AckFrame` deckt `0x02`/`0x03` ab,
`StreamFrame` deckt `0x08`–`0x0F` ab, `Datagram` deckt `0x30`/`0x31` ab),
während gerichtete Konzepte in getrennte Varianten aufgeteilt sind
(`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`,
`ConnectionCloseTransport`/`ConnectionCloseApplication`).

Jeder Frame wird serialisiert als:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` und
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` übernehmen
Serialisierung und Parsing. Dekodierungsfehler geben `FrameError` zurück
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` oder `VarintFailure`).

## Schnellstart {#quick-start}

Kodieren und dekodieren Sie einen RFC-9000-`MAX_DATA`-Frame im Round-Trip in reinem Verum:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Frame-Katalog {#frame-catalogue}

| Typ | Name | Ack-auslösend | Probing | Spezifikation |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Ja | RFC 9000 §19.1 |
| `0x01` | `PING` | Ja | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Ja | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Ja | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Ja | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Ja | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 Flag-Kombinationen) | Ja | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Ja | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Ja | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Ja | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Ja | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Ja | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Ja | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Ja | Ja | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Ja | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Ja | Ja | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Ja | Ja | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (Transport) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (Anwendung) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Ja | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (ohne/mit Länge) | Ja | — | RFC 9221 |

`QuicFrame` stellt drei Prädikate bereit: `is_ack_eliciting()` (steuert die
ACK-Pflicht des Peers innerhalb von `max_ack_delay`), `is_probing()` (erlaubt
die Übertragung auf nicht validierten Pfaden gemäß RFC 9000 §9.1) und
`is_flow_controlled()` (`true` ausschließlich für `StreamFrame`).

## Ganzzahlkodierung variabler Länge {#variable-length-integer-encoding}

Jedes in RFC 9000 mit `(i)` markierte Frame-Feld ist ein QUIC-Varint (variable
Länge, §16). Die oberen beiden Bits des ersten Bytes bestimmen die kodierte
Byte-Breite:

| Präfix | Länge | Wertebereich |
| :---: | :---: | --- |
| `00` | 1 Byte | `0 ..= 63` |
| `01` | 2 Bytes | `0 ..= 16,383` |
| `10` | 4 Bytes | `0 ..= 2³⁰ − 1` |
| `11` | 8 Bytes | `0 ..= 2⁶² − 1` |

Der Codec liegt in `core.encoding.varint` (`quic_encode`, `quic_encode_into`,
`quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Typ-Byte des `STREAM`-Frames {#stream-frame-type-byte}

`STREAM` (§19.8) packt drei Flag-Bits in die unteren Bits des Typ-Bytes:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` setzt `L` immer (sodass Frames sicher in einem Paket
zusammengeführt werden können), setzt `O` genau dann, wenn `offset > 0`, und
setzt `F` gemäß `fin`:

| Typ | Bedingung |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Die Wire-Formen `0x08`, `0x09`, `0x0C` und `0x0D` (`LEN` gelöscht — Frame
reicht bis zum Paketende) werden von `decode_frame` akzeptiert.

In `core.net.quic.connection_sm.stream_assembler` belastet
`assemble_stream_frames` (gepaart mit `AssemblyBudget.from_caps`) die volle
kodierte Frame-Größe gegen Paketkapazität und Staufenster, während nur neu
ausgegebene Anwendungsbytes gegen das Verbindungs-Flusskontrollguthaben
gerechnet werden. Ein geschlossener Stream darf einen leeren `FIN`-Frame
ausgeben, wenn sein Header passt, selbst bei null Datenguthaben.

## `ACK`-Frame-Layout {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

Bereiche sind in absteigender Paketnummern-Reihenfolge geordnet mit
`prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges`
(`core.net.quic.ack_ranges`) hält nicht-überlappende, streng absteigende
Intervalle mit Abstand ≥ 2 über jeden `insert_pn`-Aufruf hinweg (prüfbar über
`is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Zwei unterschiedliche Typ-Bytes unterscheiden Schließungen auf Transport- und
Anwendungsebene (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Keine der beiden Varianten ist ack-auslösend (§13.2.1).
`core.net.quic.error.TransportErrorCode` definiert die 17 registrierten
Transportfehlercodes (`0x00` bis `0x10`) sowie `CRYPTO_ERROR_BASE = 0x0100` zum
Weiterleiten von TLS-Alerts.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consumes remainder of packet)
0x31: type || length(i) || data    (explicit length, safe to coalesce)
```

Peer-Unterstützung wird über den Transportparameter `max_datagram_frame_size`
(`0x20`) angekündigt.

## Siehe auch {#see-also}

- [`core.net.quic`-Überblick](/de/docs/stdlib/net/quic/) — Modulkarte und Konformitätsstatus.
- [QUIC-Pakete](/de/docs/stdlib/net/quic/packets) — wie kodierte Frames verpackt und geschützt werden.
- [QUIC-Recovery](/de/docs/stdlib/net/quic/recovery) — `AckRanges` und Verlust-Erkennung für ack-auslösende Frames.
