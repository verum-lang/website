---
sidebar_position: 3
title: "QPACK-Header-Komprimierung (RFC 9204)"
description: "Statische + dynamische Tabelle, Präfix-Ganzzahlkodierung, Huffman-Codec, Encoder-/Decoder-Stream-Anweisungen und Feldabschnitte."
locale: "de"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/de/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK ist die HPACK-Variante, die für die Out-of-Order-Stream-Zustellung von
HTTP/3 angepasst wurde. Anders als bei den In-Stream-Aktualisierungen der
dynamischen Tabelle in HPACK isoliert QPACK Tabellenmutationen auf getrennte
*Encoder*- und *Decoder*-Streams, sodass Feldabschnitte auf Request-Streams auf
die Tabelle verweisen können, ohne Head-of-Line-Blocking zu verursachen.

Modularität von `core.net.h3.qpack`:

| Modul | Aufgabe |
|-------|---------|
| `qpack.static_table` | RFC 9204 Anhang A — die 99 statischen Einträge |
| `qpack.dynamic_table` | Byte-begrenzte Tabelle mit Verdrängung des ältesten Eintrags zuerst |
| `qpack.integer` | Präfix-Ganzzahl-Codec (§4.1.1) |
| `qpack.huffman` | Huffman-Encoder / -Decoder (RFC 7541 Anhang B) |
| `qpack.encoder` | Feldabschnitts-Emitter |
| `qpack.decoder` | Feldabschnitts-Parser + `QpackHeaderField` |
| `qpack.instructions` | Encoder- + Decoder-Stream-Opcodes |
| `qpack.session` | Wrapper, der Encoder/Decoder an ihre Streams bindet |

## Präfix-Ganzzahlen (§4.1.1) {#prefixed-integers-4-1-1}

Ganzzahlen werden mit einem Präfix variabler Länge in den niederwertigen Bits
des ersten Bytes sowie Fortsetzungsbytes mit gesetztem höchstwertigem Bit
kodiert:

```
if value < 2^N - 1:
    emit [opcode | value]           ← N-Bit-Präfix + Opcode
else:
    emit [opcode | (2^N - 1)]       ← Überlauf maskieren
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← Fortsetzungsbit gesetzt
        remaining /= 128
    emit [remaining]                ← letztes Byte, höchstes Bit gelöscht
```

Beispiele (5-Bit-Präfix mit Opcode `0x00`):

| Wert | Wire |
|-----:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (Inline-Obergrenze, dann Fortsetzung 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (mit Opcode `0xC0`, 5-Bit-Präfix) |

Siehe [`qpack_integer_kat`](#references).

## Statische Tabelle (§3.2.2) {#static-table-3-2-2}

99 Einträge, die durch die Spezifikation fest vorgegeben sind. Wichtige Zeilen:

| Index | Name | Wert |
|------:|------|------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Verwenden Sie `core.net.h3.qpack.static_table.get(index)`, um einen Eintrag zu
lesen. Der Feld-Decoder liefert den indizierten Namen und Wert in der
Reihenfolge zurück. Ein statisch indiziertes Feld mit Index 99 gibt
`QpackDecodeError.InvalidIndex(99)` zurück. Ein dynamisch indiziertes Feld im
Feldabschnitts-Decoder gibt `DynamicTableNotSupported` zurück. Verwenden Sie eine
Sitzung, um Abschnitte zu dekodieren, die auf dynamische Einträge verweisen.

## Dynamische Tabelle (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` legt die Obergrenze in Bytes fest. Die Tabelle
startet mit Kapazität null. `set_capacity` weist Werte oberhalb des Limits mit
`DynamicTableError.CapacityExceedsSettings` zurück. Jeder Eintrag kostet die
UTF-8-Bytelängen seines Namens und Werts plus 32 Bytes. Die Verdrängung beginnt
beim ältesten Eintrag und stoppt an einem Eintrag, auf den noch Referenzen
verweisen.

`insert` und `duplicate` liefern absolute `UInt64`-Indizes zurück.
`get_by_absolute` gibt ein `Maybe<DynEntry>` zurück. Feldabschnitte verwenden
Indizes relativ zur Abschnittsbasis, einschließlich Post-Base-Indizes für neuere
Einträge.

Siehe [`qpack_dynamic_table`](#references).

## Encoder-Stream-Anweisungen (§4.3.1) {#encoder-stream-instructions-4-3-1}

Opcode-Taxonomie (höherwertige Bits des ersten Bytes):

| Opcode | Anweisung | Präfixbreite |
|:------:|-----------|:------------:|
| `001` | Set Dynamic Table Capacity | 5 Bits |
| `1T`  | Insert with Name Reference (T = Statisch-Flag) | 6 Bits |
| `01H` | Insert with Literal Name (H = Huffman-Flag) | 5 Bits |
| `000` | Duplicate (Verweis auf bestehenden Eintrag) | 5 Bits |

Byte-Layout der Opcodes:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statisch, T=0 → dynamisch)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Siehe [`qpack_instructions_kat`](#references).

## Decoder-Stream-Anweisungen (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Anweisung | Präfixbreite |
|:------:|-----------|:------------:|
| `1`    | Section Acknowledgement | 7 Bits |
| `01`   | Stream Cancellation | 6 Bits |
| `00`   | Insert Count Increment | 6 Bits |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Feldabschnitte (§4.5) {#field-sections-4-5}

Ein Feldabschnitt bildet die Nutzdaten eines `HEADERS`- oder `PUSH_PROMISE`-Frames.
Präfix:

```
[Encoded Required Insert Count (8-Bit-Präfix, Varint)]
[Vorzeichenbit + Delta Base (7-Bit-Präfix, Varint)]
[Feldzeilen...]
```

Ein rein statischer Abschnitt beginnt mit `0x00 0x00`. Die höherwertigen Bits des
nächsten Bytes bestimmen die Darstellung. `T` wählt bei gesetztem Bit die
statische Tabelle aus, `N` markiert ein Feld, das niemals indiziert werden darf,
und `H` kennzeichnet einen Huffman-kodierten Namen.

| Opcode | Feldzeile | Präfix |
|:------:|-----------|:------:|
| `1T` | Indiziert | 6 Bits |
| `01NT` | Literal mit Namensreferenz | 4 Bits |
| `001NH` | Literal mit Literalnamen | 3 Bits |
| `0001` | Indiziert, Post-Base | 4 Bits |
| `0000N` | Literal mit Post-Base-Namensreferenz | 3 Bits |

Beispiel — `:method: GET` (statischer Index 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — indizierte Feldzeile, statisch
```

Beispiel — dreizeilige Anfragezeile für `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (statisch 17)
[0xD7]             ← :scheme https (statisch 23)
[0xC1]             ← :path / (statisch 1)
```

Siehe [`qpack_field_section_kat`](#references).

## Huffman-Codec (RFC 7541 Anhang B) {#huffman-codec-rfc-7541-appendix-b}

QPACK verwendet die HPACK-Huffman-Tabelle wieder. Zeichenketten innerhalb von
Feldzeilen tragen ein führendes Bit, das Huffman- gegenüber Literal-Kodierung
anzeigt:

```
[H x x x x x x x]   ← H = Huffman-Flag, 7-Bit-Präfix für die Länge
[kodierte Bytes...]
```

Der Encoder wählt Huffman genau dann, wenn die kodierte Länge echt kürzer als
die rohe Bytelänge ist. Siehe [`qpack_huffman_roundtrip`](#references) und
[`rfc9204_qpack_huffman`](#references).

Der öffentliche Decoder akzeptiert null bis sieben abschließende Eins-Bits aus
dem EOS-Präfix. Er weist einen vollständigen EOS-Code in der Eingabe, längeres
Padding sowie unvollständige Codewörter zurück. Mit dem RFC-Codebuch belegt
`www.example.com` 89 Inhaltsbits und 12 Bytes. Der Interpreter führt für das
vollständige 256-Byte-Alphabet zudem einen verlustfreien Roundtrip durch. Die
native Kompilierung unter macOS bricht derzeit beim Lowering des
Arbeits-Arrays fester Größe im Decoder ab.

## API-Oberfläche {#api-surface}

Verwenden Sie `core.net.h3.qpack.encode_field_section` und
`decode_field_section` für zustandslose Abschnitte mit `QpackHeaderField`. Für
HTTP/2-`HeaderField`-Werte stellt `core.net.http3.qpack` `QpackEncoder` und
`QpackDecoder` bereit. Jede Instanz besitzt einen veränderlichen
Sitzungszustand. Konstruieren Sie beide mit der vereinbarten Tabellenkapazität
und dem Limit für blockierte Streams.

1. Rufen Sie `encode` auf einem veränderlichen Encoder auf. Die Methode hängt
   einen Feldabschnitt und etwaige Encoder-Stream-Aktualisierungen an getrennte
   Ausgabepuffer an.
2. Übergeben Sie geordnete Aktualisierungen an `feed_encoder_stream`. Ein Aufruf
   darf einen Teil einer Anweisung liefern. Rufen Sie `decode` auf einem
   veränderlichen Decoder mit der Stream-ID und dem vollständigen Feldabschnitt
   auf.
3. Behalten Sie bei `DecodeOutput.Blocked` die Eingabe und wiederholen Sie den
   Aufruf auf demselben Stream, sobald weitere Aktualisierungen eintreffen. Wenn
   der Stream abgebrochen wird, rufen Sie `cancel_stream` auf. Ein
   Überschreiten des ausgehandelten Limits liefert `BlockedStreamLimitExceeded`.
4. Senden Sie die Bytes aus `take_decoder_stream` an `feed_decoder_stream` der
   Gegenstelle. Das Feedback umfasst Bestätigungen, Inkremente des
   Einfüge-Zählers und Abbrüche, die ausstehende Referenzen freigeben.

## Referenzen {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
