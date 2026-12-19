---
title: "core.protobuf — Wire-Format-Codec für Protocol Buffers"
description: "Low-Level-Encoder / -Decoder für das kanonische Wire-Format von Protocol Buffers (Googles google.protobuf). Tag-, Varint-, Fixed- und längenbegrenzte Kodierung mit einem Streaming-Cursor-Reader und Zero-Copy-View-Helfern."
status: regression-only
locale: "de"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/de/docs/stdlib/protobuf"
---

# `core.protobuf` — Wire-Format-Codec für Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Low-Level-Encoder / -Decoder für das kanonische Wire-Format von Protocol
Buffers. Ausreichend, um Nachrichtenlayouts für gRPC- oder Connect-Clients
und -Server von Hand zu bauen, um mit externen Diensten zu integrieren, die
Protobuf sprechen, oder um Ad-hoc-Binärprotokolle zu implementieren, die das
Framing-Vokabular aus Varint und Längenbegrenzung wiederverwenden.

Schemagesteuerte Codegenerierung (aus `.proto`-Dateien) ist ein separates
Metaprogrammierungs-Folgevorhaben; dieses Modul bleibt bewusst auf der
Wire-Schicht, sodass Aufrufer es mit jedem beliebigen ADT ihrer Wahl
kombinieren können.

## Spezifikationskonformität {#spec-alignment}

| Bereich | Maßgebliche Quelle |
|---------|--------------------|
| Wire-Format | [Google Protocol Buffers Wire-Format Spec](https://protobuf.dev/programming-guides/encoding/) |
| Varint-Kodierung | Little-Endian Basis 128; MSB = Fortsetzungsbit |
| ZigZag-Kodierung (vorzeichenbehaftete Ganzzahlen) | `(n << 1) ^ (n >> 31)` (32-Bit), `(n << 1) ^ (n >> 63)` (64-Bit) |
| Fixed32 / Fixed64 | IEEE-754-`bitcast` für `float` / `double`; Little-Endian |
| Längenbegrenzt | Varint-Längenpräfix, dann `len` Rohbytes |
| Group-Wire-Typen (3, 4) | Abgelehnt — nur proto2, laut Spezifikation veraltet |

## Modulaufbau {#module-layout}

| Untermodul | Zweck |
|------------|-------|
| `core.protobuf.wire` | `WireType`, Varint-/ZigZag-/Fixed-/längenbegrenzte Codecs, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Wire-Typen {#wire-types}

| Wire-Wert | Variante | Verwendet für |
|-----------|----------|---------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, eingebettete Nachricht, gepackte Wiederholung |
| 3 | *(keine Variante — abgelehnt)* | proto2-Gruppenstart; `WireType` modelliert ihn nicht, und `WireType.from_u8` antwortet mit `ProtobufError.UnsupportedGroup` |
| 4 | *(keine Variante — abgelehnt)* | proto2-Gruppenende; wie oben |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Tag-Kodierung {#tag-encoding}

Ein Tag ist ein Varint gleich `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Feldnummer `0` ist reserviert (die Dekodierung lehnt sie mit
`ProtobufError.InvalidFieldNumber(0)` ab).

## Encoder-API {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + Varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Regeln:

- `write_string` / `write_bytes` stellen ein Längen-Varint voran und hängen dann
  Rohbytes an (keine erneute UTF-8-Validierung beim Schreiben — die `Text`-Oberfläche
  garantiert UTF-8 per Konstruktion).
- `write_float32` / `write_float64` emittieren das IEEE-754-Bitmuster
  über `to_bits` + `write_fixed32 / _64` — ohne Aliasing, kein Umweg
  über `Text`.
- Das Zusammensetzen einer vollständigen Nachricht erfolgt strikt nach dem Muster Tag-dann-Nutzlast:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag-Kodierung vorzeichenbehafteter Varints {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implementiert durch die vier reinen Hilfsfunktionen:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` kombinieren `encode_zigzag_*` mit
`write_varint`; `read_sint32` / `read_sint64` bilden die Umkehrung.

## Decoder-API (Low-Level) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Jede Funktion gibt `(decoded_value, new_pos)` zurück, sodass Aufrufer
Lesevorgänge auf demselben Puffer verketten können, ohne eine explizite
Positionsvariable zu verwalten. `new_pos - pos` entspricht den verbrauchten Bytes.

## Streaming-Reader — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // unbekannte Felder durchreichen
    }
}
```

Methodenreferenz für `Cursor`:

| Methode | Rückgabewert |
|---------|--------------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | dekodierte Ganzzahl |
| `read_fixed32` / `read_fixed64` | Little-Endian-dekodiert |
| `read_bool()` | `Bool` aus Varint (`0` ↔ `false`, ungleich null ↔ `true`) |
| `read_string()` | UTF-8-validierter `Text` (erzeugt `InvalidUtf8` bei fehlerhafter Eingabe) |
| `read_bytes()` | besitzende `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — Zero-Copy-View in `buf` |
| `skip(wire_type)` | rückt über ein Feld unbekannter Form vor |
| `at_end()` | `Bool` — wahr, wenn `pos == buf.len()` |

Die Form `read_length_delim_view` ist der performancekritische Pfad für
Zero-Copy-gRPC-/-Connect-Decoder — Aufrufer bilden direkt ein Slice in den
Quellpuffer, statt eine neue `List<Byte>` zu allokieren.

## Fehlermodell {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Variante | Wann |
|----------|------|
| `UnexpectedEof` | Reader hat das Pufferende mitten in einem Feld erreicht |
| `VarintOverflow` | Varint-Fortsetzungskette hat 10 Bytes überschritten (Spezifikationsgrenze) |
| `InvalidWireType { bits }` | Untere 3 Bits nicht in `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Längenbegrenzungspräfix > verbleibender Puffer |
| `InvalidUtf8` | `read_string` hat die Unicode-Skalarwertvalidierung nicht bestanden |
| `InvalidFieldNumber(0)` | Feldnummer 0 (durch Spezifikation reserviert) |
| `UnsupportedGroup` | Wire-Typ 3 oder 4 (veraltete proto2-Gruppen) |

## Hinweise zur Performance {#performance-notes}

- Das Lesen / Schreiben von Varints ist eine enge Schleife, begrenzt auf 10 Bytes
  (die Spezifikationsgrenze, die einen `UInt64`-Überlauf verhindert). `VarintOverflow`
  löst aus, wenn eine bösartige Eingabe das Fortsetzungsbit über 10 Bytes hinaus gesetzt lässt.
- Lese-/Schreiboperationen fester Breite sind einzelne Little-Endian-Load-/-Store-Operationen;
  auf x86-64 kompilieren sie zu einem `MOV` (AOT-Pfad) oder einem 4-/8-Byte-memcpy
  (Interpreter).
- `read_length_delim_view` gibt `(offset, len)`-Paare zurück, sodass der
  Aufrufer ohne Kopie in den Eingabepuffer slicen kann — der Hot-Path für
  Zero-Copy-gRPC.
- Die UTF-8-Validierung in `read_string` verwendet denselben DFA wie
  `core.text.text.from_utf8`; gültiges ASCII durchläuft einen Fast-Path.

## Weiterleitung unbekannter Felder {#unknown-field-forwarding}

Ein gRPC-Server, der Schemaversion N implementiert, muss unbekannte Felder aus
eingehenden Anfragen unverändert an Upstream-Dienste weiterleiten. Der Aufruf
`Cursor.skip(wire_type)` rückt über ein beliebiges Feld vor, ohne dessen
Nutzlast zu inspizieren — gepaart mit einer mitlaufenden Pufferbereichserfassung
ermöglicht dies dem Aufrufer, die rohen unbekannten Bytes in der Antwort erneut
auszugeben.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Siehe auch {#see-also}

- [`stdlib/encoding`](/de/docs/stdlib/encoding) — JSON- / CBOR- /
  MessagePack- / Base64- / Varint-Codecs, wenn das Wire-Format nicht
  Protobuf ist.
- [`stdlib/http2`](/de/docs/stdlib/http2) — der Transport, auf dem gRPC /
  Connect aufsetzt.
- Googles [Protobuf-Sprachleitfaden](https://protobuf.dev/programming-guides/proto3/)
  für die `.proto`-Schemakonventionen.
