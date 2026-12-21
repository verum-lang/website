---
sidebar_position: 2
title: "QUIC-Frames (RFC 9000 §19)"
description: "Byte-exaktes Wire-Layout und Klassifizierung jedes QUIC-Frame-Typs in core.net.quic.frame."
locale: "de"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/de/docs/stdlib/net/quic/frames"
---

# QUIC-Frames — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Jedes QUIC-Paket transportiert eine Folge von Frames. Die Frame-Schicht liegt
in `core.net.quic.frame` (`core/net/quic/frame.vr`) und stellt einen einzigen
Summentyp `QuicFrame` mit 24 Varianten bereit. Die Variantenanzahl weicht von
der Anzahl der RFC-Typcodes ab, da mehrere Wire-Codes eine Variante teilen
(`AckFrame` deckt `0x02`/`0x03` ab, `StreamFrame` deckt `0x08`–`0x0F` ab,
`Datagram` deckt `0x30`/`0x31` ab), während einzelne Konzepte in mehrere
Varianten aufgeteilt sind (`MaxStreamsBidi` / `MaxStreamsUni`,
`StreamsBlockedBidi` / `StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Die letzte Variante ist `Datagram` aus
RFC 9221. Jeder Frame wird serialisiert als:

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` und
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` übernehmen
Serialisierung und Dekodierung; Dekodierungsfehler werden als `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` oder
`VarintFailure`) gemeldet.

## Frame-Katalog {#frame-catalogue}

| Typ | Name | ACK-auslösend | Probing | Abschnitt | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 Flag-Kombinationen) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (Transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (Anwendung) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (ohne/mit Länge) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Die Spalte „ACK-auslösend“ steuert, ob die Gegenstelle innerhalb von
`max_ack_delay` ein ACK senden muss. „Probing“ kennzeichnet Frames, die über
einen noch nicht validierten Pfad übertragen werden DÜRFEN (RFC 9000 §9.1).
`QuicFrame` stellt in `core/net/quic/frame.vr` drei öffentliche Prädikate
bereit: `is_ack_eliciting()`, `is_probing()` und `is_flow_controlled()` (`true`
nur für `StreamFrame`).

## Kodierung von Ganzzahlen variabler Länge {#variable-length-integer-encoding}

Jedes in RFC 9000 mit `(i)` markierte Frame-Feld ist ein QUIC-Varint (§16).
Die obersten 2 Bits des ersten Bytes kodieren die Gesamtlänge:

| Präfix | Länge | Wertebereich |
|:------:|:------:|-------------|
| `00` | 1 Byte | 0 ..= 63 |
| `01` | 2 Bytes | 0 ..= 16.383 |
| `10` | 4 Bytes | 0 ..= 2³⁰ − 1 |
| `11` | 8 Bytes | 0 ..= 2⁶² − 1 |

Das Primitiv liegt in `core.encoding.varint` als `quic_encode`,
`quic_encode_into` und `quic_decode`. Alle durchgerechneten Beispiele aus
RFC 9000 §A.1 sind in [`varint_examples_errors_kat`](#references) abgedeckt:

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## STREAM-Frame-Typbyte {#stream-frame-type-byte}

`STREAM` (§19.8) kodiert drei Flag-Bits direkt im Typbyte:

```
Type = 0b00001OLF   wobei
  O = OFF-Bit (Offset-Feld vorhanden)
  L = LEN-Bit (Längenfeld vorhanden)
  F = FIN-Bit (abschließender Frame auf diesem Stream)
```

`core.net.quic.frame.encode_frame` setzt `L` immer, setzt `O` genau dann, wenn
`offset > 0`, und setzt `F` gemäß dem Feld `fin` des Frames. Daraus ergeben
sich folgende Typbyte-Werte:

| Typ | Bedingung |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Die Werte `0x08`, `0x09`, `0x0C` und `0x0D` sind auf der Leitung gültig
(`LEN`-Bit gelöscht — Länge ergibt sich aus dem umschließenden Paket) und
werden von `decode_frame` akzeptiert. `encode_frame` gibt ausschließlich die
Formen mit gesetztem `L`-Bit aus, damit mehrere Frames in einem Paket
zusammengeführt werden können.

In `core.net.quic.connection_sm.stream_assembler` verrechnet
`assemble_stream_frames` (zusammen mit `AssemblyBudget.from_caps`) den
vollständig kodierten Frame gegen den Paketplatz und das Überlastungsfenster.
Nur neu ausgegebene Anwendungsbytes verbrauchen Flusssteuerungskredit der
Verbindung. Ein geschlossener Stream kann ein leeres `FIN` senden, wenn sein
Header hineinpasst — selbst bei null Datenkredit. Neue Frames beginnen am
nächsten noch ungesendeten Offset, und der zurückgegebene Cursor wählt den
Stream nach dem zuletzt sendenden aus.

## ACK-Frame-Layout {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← Länge des ersten Bereichs
    ACK Range (..) ... ,       ← (Gap, Range-Länge)-Paare
    [ECN Counts (..)],         ← drei Varints bei Type = 0x03
}
```

Bereiche werden in absteigender PN-Reihenfolge gespeichert. Die Lücke zwischen
Bereich `i` und Bereich `i + 1` erfüllt `prev.smallest = curr.largest + gap + 2`
(§19.3.1). Der Nachsatz `ECN Counts` ist genau dann vorhanden, wenn
Type = `0x03`, und enthält drei Varints für die Zähler ECT(0), ECT(1) und CE.

`AckRanges` (`core.net.quic.ack_ranges`) kapselt `List<AckRange>`, sodass
jeder Aufruf von `insert_pn` nicht überlappende, streng absteigende Intervalle
mit einer Lücke ≥ 2 erhält (zur Laufzeit geprüft über `is_valid()`, während
paarweise Ordnung, Singleton- und Nachbarschafts-Verschmelzungsschritte
statisch über `verum verify` in `v3_ackranges_theorem.vr` verifiziert sind).

## CONNECTION_CLOSE {#connectionclose}

Zwei unterschiedliche Typbytes trennen Fehler auf Transport- und
Anwendungsebene (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Das Feld `frame_type` bei Transportvarianten benennt den auslösenden Frame-Typ
(`0` = allgemein). Keine der beiden Varianten ist ACK-auslösend (§13.2.1) —
die Gegenstelle DARF ein `CONNECTION_CLOSE` NICHT bestätigen.
`core.net.quic.error.TransportErrorCode` katalogisiert die 17 registrierten
Transportfehler (`0x00` bis `0x10`) sowie `CRYPTO_ERROR_BASE = 0x0100` für die
Weiterleitung von TLS-Alerts.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Zwei Typbytes unterscheiden längenlose von längenpräfigierten Datagrammen:

```
0x30: type | data (verbraucht den Rest des Pakets)
0x31: type | length(i) | data
```

Verwenden Sie die längenpräfigierte Form (`with_length: true`), wenn das
Datagramm nicht der letzte Frame im Paket ist; die längenlose Form ist
kompakter, muss aber am Ende stehen. `max_datagram_frame_size`
(Transportparameter `0x20`) signalisiert Unterstützung durch die Gegenstelle.

## Referenzen {#references}

Referenz-KAT- und Spezifikationsdateien:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
