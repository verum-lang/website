---
sidebar_position: 36
title: "core.protobuf — Wire-Format-Codec für Protocol Buffers"
description: "Low-Level-Encoder und Streaming-ProtobufCursor-Decoder für das Wire-Format von Protocol Buffers mit Varint-, ZigZag-, Fixed-Width- und begrenzt längenbegrenzten Primitiven."
status: partial
status_detail: "Unter dem Interpreter ist core-tests/protobuf/wire stabil, und core-tests/protobuf/error verfügt über partielle Abdeckung; volle native AOT-Parität wird weiterhin verfolgt."
locale: "de"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/de/docs/stdlib/protobuf"
---

# `core.protobuf` — Wire-Format-Codec für Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` stellt auf **Ring 5 (domain)** einen Low-Level-Encoder und
Streaming-Decoder für das [Protocol-Buffers-Wire-Format](https://protobuf.dev/programming-guides/encoding/)
bereit. Er liefert die Wire-Primitiven, die zum Aufbau von gRPC-/Connect-Umschlägen,
zur Interoperation mit externen Protobuf-Diensten oder zum Framing eigener
Binärprotokolle ohne Codegenerierung benötigt werden.

Schemagesteuerte `.proto`-Codegenerierung liegt bewusst außerhalb dieses Moduls
— kombinieren Sie `core.protobuf` direkt mit gewöhnlichen Verum-Typen.

## Schnellstart: eine Nachricht kodieren und dekodieren {#quick-start}

Dieses Beispiel kodiert eine Nachricht mit Varint-, vorzeichenbehaftetem
ZigZag-Integer-, String- und Fixed64-Feldern und dekodiert sie anschließend mit
`Cursor` (re-exportierter Alias für `ProtobufCursor`), wobei unbekannte Felder
übersprungen werden:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Wahl einer Protobuf-Wire-Primitive {#choosing-a-protobuf-primitive}

| Bedarf | Wire-Primitive | Hinweise |
| --- | --- | --- |
| Nicht-negative Ganzzahlen, Wahrheitswerte und Enums (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Kompaktes Base-128-Varint (1–10 Bytes); bei häufigen negativen Ganzzahlen vermeiden |
| Vorzeichenbehaftete Ganzzahlen mit häufig negativen Werten (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Wendet ZigZag-Kodierung an, sodass `-1`, `-2`, ... in 1 Byte statt 10 Bytes kodiert werden |
| 32-/64-Bit-Hashes fester Breite, Bitsets oder IEEE-Gleitkommazahlen | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Konstantes Little-Endian-Layout mit 4 oder 8 Bytes (`WireType.Fixed32` / `WireType.Fixed64`) |
| UTF-8-Zeichenketten, Byte-Blobs, eingebettete Nachrichten oder gepackte wiederholte Felder | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Längenpräfigierte Nutzdaten, beim Dekodieren begrenzt durch `MAX_LENGTH_DELIM` |
| Vorwärtskompatibles Dekodieren mit unbekannten Feldern | `cursor.skip(wire_type)` | Überspringt unbekannte Feldnummern; lehnt veraltete Proto2-Gruppen mit `UnsupportedGroup` ab |
| Menschenlesbare Konfigurationsdateien oder JSON-/Base64-/Hex-Nutzdaten | [`core.configuration`](/de/docs/stdlib/configuration) / [`core.encoding`](/de/docs/stdlib/encoding) | Bevorzugen Sie Text-/Konfigurations-Codecs, wenn schemalose Lesbarkeit wichtiger ist als binäre Wire-Kompaktheit |

## Modulaufbau {#module-layout}

| Modul | Exporte |
| --- | --- |
| `core.protobuf` | Wurzel-Re-Exporte: `WireType`, `Cursor` (Alias von `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Definierendes Modul für `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** sowie alle Encoder-/Decoder-Funktionen. |
| `core.protobuf.error` | `ProtobufError` und `DecodeResult<T> is Result<T, ProtobufError>`. |

## Wire-Typen und Tags {#wire-types-and-tags}

`WireType` modelliert die vier aktiven Protobuf-Wire-Typen und lehnt veraltete
Proto2-Gruppen-Tags (`3` und `4`) explizit ab:

| Wire-Wert | `WireType`-Variante | Protobuf-Feldtypen |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, eingebettete Nachricht, gepacktes wiederholtes Feld |
| `3`, `4` | *(abgelehnt)* | Veralteter Proto2-Gruppen-Start/-Ende — `WireType.from_u8` gibt `ProtobufError.UnsupportedGroup` zurück |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(abgelehnt)* | `WireType.from_u8` gibt `ProtobufError.InvalidWireType(b)` zurück |

Methoden und Tag-Helfer:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — berechnet `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — schreibt `tag_value` als Varint

Feldnummer `0` ist durch die Protobuf-Spezifikation reserviert; `read_tag` lehnt
sie mit `ProtobufError.InvalidFieldNumber(0)` ab.

## Encoder-API {#encoder-api}

Alle Encoder hängen Little-Endian-Bytes an `out: &mut List<Byte>` an:

| Funktion | Signatur | Wire-Kodierung |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Vorzeichenloses Basis-128-Varint (1–10 Bytes). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32-Bit-ZigZag + Varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64-Bit-ZigZag + Varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4-Byte-Little-Endian-Ganzzahl. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8-Byte-Little-Endian-Ganzzahl. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | IEEE-754-`f32`-Bitmuster über `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | IEEE-754-`f64`-Bitmuster über `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` oder `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint-Byte-Länge + rohe UTF-8-Bytes. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint-Byte-Länge + rohe Bytes. |

Reine ZigZag-Konvertierungshelfer werden ebenfalls exportiert:

- `encode_zigzag_32(n: Int32) -> UInt32` und `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` und `decode_zigzag_64(n: UInt64) -> Int64`

## Zustandslose Decoder-Funktionen {#stateless-decoder-functions}

Jeder Low-Level-Decoder nimmt `buf: &[Byte]` sowie einen Byte-Offset
`pos: Int` entgegen und gibt `Result<(T, Int), ProtobufError>` mit dem
dekodierten Wert und der aktualisierten Cursor-Position zurück:

| Funktion | Signatur | Validierung |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Auf 10 Bytes begrenzt; lehnt Überlaufbits im 10. Byte (`(b & 0x7F) > 1`) mit `ProtobufError.VarintOverflow` ab, sodass nicht-kanonische Kodierungen keine `UInt64`-Werte aliasieren können. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32-Bit-ZigZag-Dekodierung. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64-Bit-ZigZag-Dekodierung. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4-Byte-Little-Endian-Lesevorgang; `UnexpectedEof`, falls weniger als 4 Bytes verbleiben. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8-Byte-Little-Endian-Lesevorgang; `UnexpectedEof`, falls weniger als 8 Bytes verbleiben. |

:::note{title="Noch keine Helfer read_float32 / read_float64"}
`core.protobuf.wire` bietet `write_float32` und `write_float64`, passende
`read_float32`- und `read_float64`-Reader sind jedoch derzeit nicht vorhanden.
Dekodieren Sie IEEE-754-Float-/Double-Felder, indem Sie das rohe Bitmuster mit
`read_fixed32` oder `read_fixed64` (bzw. `Cursor.read_fixed32` /
`Cursor.read_fixed64`) lesen und die Bits im Aufrufercode konvertieren.
:::

## Streaming-Reader — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (an `core.protobuf` als `Cursor` re-exportiert) besitzt eine
kopierte `buf: List<Byte>` und verwaltet `pos: Int`. **Sowohl `buf` als auch
`pos` sind privat** — prüfen Sie den Cursor-Fortschritt über `position()` und
`at_end()`, und lesen Sie eingebettete Slices über `read_length_delim_view()`.

```verum
// Definiert in core.protobuf.wire (Felder sind privat):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Kopiert `buf` in eine interne `List<Byte>` (`List.from_slice(buf)`) beginnend bei `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true`, wenn `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Aktueller Byte-Offset ab Pufferbeginn. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Dekodiert Tag-Varint, validiert Wire-Typ, lehnt Feldnummer `0` ab. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Liest vorzeichenloses 64-Bit-Varint. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Liest vorzeichenbehaftetes ZigZag-Varint. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Liest 4-Byte- oder 8-Byte-Little-Endian-Ganzzahl. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Liest Varint (`0` ist `false`, ungleich null ist `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Prüft Länge gegen `MAX_LENGTH_DELIM` und Puffergrenzen, rückt `pos` vor und gibt `(start, len)`-Offsets zurück, ohne eine Kopie zu allokieren. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Liest längenbegrenztes Slice und validiert UTF-8 (`InvalidUtf8` bei ungültigen Bytes). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Liest längenbegrenztes Slice in eine eigene `List<Byte>`. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Springt über ein Feld des angegebenen Wire-Typs hinweg. |

### Schutzgrenze für feindliche Eingaben (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` beträgt **`32 * 1024 * 1024`** (32 MiB)
und muss aus `core.protobuf.wire` eingebunden werden (es wird nicht an der
Wurzel von `core.protobuf` re-exportiert). `read_length_delim_view` schützt in
drei Schichten vor OOM- und Integer-Overflow-Angriffen:

1. Lehnt Wire-Längen über `Int.MAX` ab (gibt `LengthTooLarge` mit `declared: -1` und `limit: MAX_LENGTH_DELIM` zurück).
2. Lehnt Wire-Längen über `MAX_LENGTH_DELIM` vor jeder Allokation ab (gibt `LengthTooLarge` zurück).
3. Prüft `pos + len` auf Überlauf und Puffergrenzen (gibt `InvalidLength` zurück).

## Eingebettete Nachrichten und Weiterleitung unbekannter Felder {#embedded-messages-and-unknown-field-forwarding}

Da Puffer- und Offset-Felder von `ProtobufCursor` privat sind, behalten Sie das
ursprüngliche `wire: &[Byte]`-Slice neben `cursor`, wenn Sie verschachtelte
Nachrichten dekodieren oder unbekannte Felder bytegenau weiterleiten:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Eine verschachtelte längenbegrenzte Nachricht dekodieren, ohne ihr Slice vorab zu kopieren.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Ein unbekanntes Feld wortgetreu in einen ausgehenden Protobuf-Puffer weiterleiten.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Fehlermodell {#error-model}

`ProtobufError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`, und
`DecodeResult<T>` ist `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Variante | Nutzdaten | Wann zurückgegeben |
| --- | --- | --- |
| `UnexpectedEof` | *(keine)* | Eingabe endete mitten in einem Tag, Varint oder Fixed-Feld. |
| `VarintOverflow` | *(keine)* | Varint überschritt 10 Bytes oder trug ungültige obere Bits im 10. Byte. |
| `InvalidWireType` | `(UInt8)` | Die unteren 3 Bits des Tags lagen außerhalb von `{0, 1, 2, 3, 4, 5}` (konkret `6` oder `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Längenbegrenzte Nutzdaten reichen über die verbleibenden Pufferbytes hinaus. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Deklarierte Länge überschreitet `MAX_LENGTH_DELIM` (32 MiB) oder `Int.MAX`. |
| `InvalidUtf8` | *(keine)* | `read_string` traf auf ungültige UTF-8-Bytes. |
| `InvalidFieldNumber` | `(UInt64)` | Tag dekodierte zur reservierten Feldnummer `0`. |
| `UnsupportedGroup` | *(keine)* | Veralteter Proto2-Gruppen-Wire-Typ `3` oder `4`. |

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Nur Wurzel-Re-Exporte. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError`-Varianten, Gleichheitsmatrix, `Display` und `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, kanonische 10-Byte-Varints, ZigZag, Fixed-Width, `ProtobufCursor`, `MAX_LENGTH_DELIM` und `skip` unter dem Interpreter. |

## Siehe auch {#see-also}

- [`core.encoding`](/de/docs/stdlib/encoding) — JSON-, Base64-, Hex- und eigenständige Varint-Codecs.
- [`core.net` / HTTP/2](/de/docs/stdlib/http2) — HTTP/2-Framing, das unter gRPC und Connect verwendet wird.
- [`core.compress`](/de/docs/stdlib/compress) — gzip- und Zstd-Nachrichtenkomprimierung.
