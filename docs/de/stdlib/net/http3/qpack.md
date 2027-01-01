---
sidebar_position: 3
title: "QPACK-Header-Komprimierung (RFC 9204)"
description: "Statische und dynamische Tabellen, Präfix-Ganzzahlkodierung, Huffman-Codec, Encoder- und Decoder-Stream-Anweisungen sowie Feldabschnitt-APIs."
status: partial
status_detail: "Die Sitzungsadapter von core.net.http3.qpack sind in core-tests/net/http3/qpack stabil, und die granularen Suiten für core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} verfügen über partielle Interpreter-Abdeckung; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/de/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK passt HPACK für die Out-of-Order-QUIC-Streams von HTTP/3 an. Statt die
dynamische Tabelle inline innerhalb von Request-Header-Blöcken zu verändern,
isoliert QPACK Tabellenaktualisierungen auf dedizierte unidirektionale
*Encoder*- und *Decoder*-Streams, um Head-of-Line-Blocking zwischen
unabhängigen Anfragen zu vermeiden.

## Schnellstart {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Einen kanonischen statischen Eintrag aus RFC 9204 Anhang A nachschlagen (:method: GET = Index 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Einen zustandslosen QPACK-Feldabschnitt kodieren und dekodieren (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Submodullayout (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Modul | Rolle |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Anhang A — 99 statische Einträge (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Byte-begrenzte dynamische Tabelle mit referenzverfolgter Verdrängung des ältesten Eintrags zuerst |
| `core.net.h3.qpack.integer` | Präfix-Ganzzahl-Codec (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Kanonischer Huffman-Encoder und -Decoder nach RFC 7541 Anhang B |
| `core.net.h3.qpack.encoder` | Zustandsloser Feldabschnitt-Encoder (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Feldabschnitt-Decoder und `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Anweisungs-Codecs für Encoder- und Decoder-Stream |
| `core.net.h3.qpack.session` | Zustandsbehaftete `QpackSession`, die die dynamische Kodierung (`encode_stream`) und beide Kontroll-Streams koordiniert |

## Präfix-Ganzzahlen (§4.1.1) {#prefixed-integers-4-1-1}

Ganzzahlen werden in die unteren `N` Bits eines Opcode-Bytes gepackt und laufen
in 7-Bit-Fortsetzungsbytes (oberstes Bit gesetzt) über, sobald
`value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Beispiele mit einem 5-Bit-Präfix:

| Wert | Wire-Bytes |
| ---: | --- |
| `10` | `0x0A` (Opcode `0x00`) |
| `31` | `0x1F 0x00` (Inline-Maximum + Null-Fortsetzung) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (Opcode `0xC0`) |

## Statische und dynamische Tabellen (§3.2) {#static-and-dynamic-tables-3-2}

### Statische Tabelle (`static_table`) {#static-table-statictable}

99 unveränderliche Einträge (`0..=98`), darunter `:authority` (`0`), `:path: /`
(`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`),
`:status: 200` (`25`), `:status: 500` (`71`) und `user-agent` (`95`).

Verwenden Sie `core.net.h3.qpack.static_table.get(index)`, um einen Eintrag zu
lesen. Ein statisch indiziertes Feld mit Index `>= 99` liefert
`QpackDecodeError.InvalidIndex(index)`. Das Übergeben eines dynamisch
indizierten Felds an das zustandslose `decode_field_section` liefert
`DynamicTableNotSupported`; verwenden Sie für dynamische Referenzen
`QpackSession` oder `core.net.http3.qpack.QpackDecoder`.

### Dynamische Tabelle (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` legt die Obergrenze in Bytes fest und beginnt
bei `0` aktiver Kapazität. `set_capacity` weist Werte oberhalb von
`max_capacity` mit `DynamicTableError.CapacityExceedsSettings` zurück. Jeder
Eintrag kostet `name.len() + value.len() + 32` Bytes. Die Verdrängung entfernt
zuerst den ältesten unreferenzierten Eintrag und verweigert das Verdrängen von
Einträgen mit offenen Stream-Referenzen. `insert` und `duplicate` geben
`Result<UInt64, DynamicTableError>` mit dem zugewiesenen absoluten Index zurück,
der über `get_by_absolute` nachgeschlagen wird.

## Encoder- und Decoder-Stream-Anweisungen (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Encoder-Stream (§4.3.1) {#encoder-stream-4-3-1}

| Hohe Bits | Anweisung | Präfixbreite |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 Bits |
| `1T` | Insert with Name Reference (`T=1` statisch, `T=0` dynamisch) | 6 Bits |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 Bits |
| `000` | Bestehenden dynamischen Eintrag duplizieren | 5 Bits |

### Decoder-Stream (§4.3.2) {#decoder-stream-4-3-2}

| Hohe Bits | Anweisung | Präfixbreite |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 Bits |
| `01` | Stream Cancellation (`stream_id`) | 6 Bits |
| `00` | Insert Count Increment (`delta`) | 6 Bits |

## Feldabschnitte (§4.5) {#field-sections-4-5}

Jede `HEADERS`- oder `PUSH_PROMISE`-Nutzlast beginnt mit einem
Zwei-Felder-Präfix:

```text
[Encoded Required Insert Count (8-Bit-Präfix)]
[Sign-Bit + Delta Base (7-Bit-Präfix)]
[field lines...]
```

Ein rein statischer Block beginnt mit `0x00 0x00`. Feldzeilen-Opcodes
(`T` = statisch, `N` = never-indexed, `H` = Huffman):

| Hohe Bits | Feldzeilen-Darstellung | Präfix |
| :---: | --- | :---: |
| `1T` | Indizierte Feldzeile | 6 Bits |
| `01NT` | Literale Feldzeile mit Namensreferenz | 4 Bits |
| `001NH` | Literale Feldzeile mit literalem Namen | 3 Bits |
| `0001` | Indizierte Feldzeile, Post-Base | 4 Bits |
| `0000N` | Literale Feldzeile mit Post-Base-Namensreferenz | 3 Bits |

Beispielsweise kodieren statische Pseudo-Header für `GET https://example.com/`
als `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`,
`:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Huffman-Codec (RFC 7541 Anhang B) {#huffman-codec-rfc-7541-appendix-b}

Zeichenkettenliteral-Werte tragen ein führendes `H`-Flag und eine 7-Bit-präfigierte
Bytelänge (literale Namen verwenden ein 3-Bit-Längenpräfix in `001NHxxx`-Feldzeilen
und ein 5-Bit-Präfix in `01Hxxxxx`-`InsertWithLiteralName`-Encoder-Anweisungen).
Der Encoder wählt Huffman-Kodierung nur dann, wenn sie echt kürzer
als die Rohbytes ist. Der Decoder akzeptiert 0–7 abschließende `1`-Bits an
EOS-Padding und weist vollständige EOS-Codes, Padding über 7 Bits oder
abgeschnittene Codewörter zurück.

:::note{title="Hinweis zur nativen Kompilierung unter macOS"}
Der Interpreter durchläuft das vollständige 256-Byte-Huffman-Alphabet im
Roundtrip. Die native macOS-AOT-Kompilierung stoppt derzeit beim Absenken des
Arbeits-Arrays fester Größe im Decoder.
:::

## Zustandsbehaftete Sitzungs-API (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Verwenden Sie `core.net.h3.qpack.{encode_field_section, decode_field_section}`
für zustandslose Abschnitte über `QpackHeaderField`. Für zustandsbehaftete
dynamische Kompression über HTTP/2-`HeaderField`-Werte konstruieren Sie
`core.net.http3.qpack.{QpackEncoder, QpackDecoder}` mit der ausgehandelten
Tabellenkapazität und dem Limit blockierter Streams:

1. Rufen Sie `encode` auf einem veränderlichen `QpackEncoder` auf, wodurch der Feldabschnitt und etwaige Encoder-Stream-Anweisungen in getrennte Ausgabepuffer angehängt werden.
2. Füttern Sie geordnete Encoder-Stream-Bytes in `QpackDecoder.feed_encoder_stream` (unvollständige Anweisungen werden über Aufrufe hinweg gepuffert) und rufen Sie anschließend `decode` mit `stream_id` und dem vollständigen Feldabschnitt auf.
3. Bei `DecodeOutput.Blocked` behalten Sie den kodierten Abschnitt zurück und versuchen es erneut, sobald weitere Encoder-Aktualisierungen eintreffen, oder rufen Sie beim Abbrechen des Streams `cancel_stream` auf. Das Überschreiten des ausgehandelten Limits blockierter Streams liefert `BlockedStreamLimitExceeded`.
4. Entnehmen Sie Decoder-Rückmeldungen mit `take_decoder_stream` und füttern Sie sie in `feed_decoder_stream` des Peers, sodass offene Referenzen auf die dynamische Tabelle freigegeben werden können.

## Siehe auch {#see-also}

- [`core.net.h3`-Übersicht](/de/docs/stdlib/net/http3/) — Modulkarte und Konformitätstabelle.
- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` und QPACK-Stream-Präfixe.
- [`core.net.http2`](/de/docs/stdlib/http2) — HPACK, das die Huffman-Tabelle aus RFC 7541 teilt.
