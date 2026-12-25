---
title: "core.protobuf — Codec per il formato wire Protocol Buffers"
description: "Encoder e decoder a basso livello per il formato wire canonico Protocol Buffers (google.protobuf di Google). Codifica tag / varint / fixed / length-delimited con lettore streaming Cursor e helper di vista zero-copy."
status: regression-only
locale: "it"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/it/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec per il formato wire Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Encoder e decoder a basso livello per il formato wire canonico Protocol
Buffers. Sufficiente per costruire manualmente layout di messaggi per client e
server gRPC o Connect, per integrarsi con servizi esterni che parlano
protobuf o per implementare protocolli binari ad hoc che riutilizzano il
vocabolario di framing varint / length-delimited.

La generazione di codice guidata da schema a partire da file `.proto` non è
fornita da questo modulo; `core.protobuf` rimane deliberatamente al livello
wire affinché i chiamanti possano comporlo con qualsiasi ADT di loro scelta.

## Allineamento alle specifiche {#spec-alignment}

| Aspetto | Autorità |
|---------|----------|
| Formato wire | [Specifica del formato wire Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Codifica varint | Base-128 little-endian; MSB = bit di continuazione |
| Codifica ZigZag per interi con segno | `(n << 1) ^ (n >> 31)` (32 bit), `(n << 1) ^ (n >> 63)` (64 bit) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 per `float` / `double`; little-endian |
| Length-delimited | Prefisso di lunghezza varint, seguito da `len` byte grezzi |
| Tipi wire group (3, 4) | Rifiutati — solo proto2, deprecati dalla specifica |

## Struttura del modulo {#module-layout}

| Sottomodulo | Scopo |
|-------------|-------|
| `core.protobuf.wire` | `WireType`, codec varint / ZigZag / fixed / length-delimited, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Tipi wire {#wire-types}

| Valore wire | Variante | Usato per |
|-------------|----------|-----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, messaggio incorporato, ripetizione packed |
| 3 | *(nessuna variante — rifiutato)* | inizio gruppo proto2; `WireType` non lo modella e `WireType.from_u8` risponde `ProtobufError.UnsupportedGroup` |
| 4 | *(nessuna variante — rifiutato)* | fine gruppo proto2; come sopra |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Codifica dei tag {#tag-encoding}

Un tag è un varint pari a `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Il numero di campo `0` è riservato (la decodifica lo rifiuta con
`ProtobufError.InvalidFieldNumber(0)`).

## API dell'encoder {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Regole:

- `write_string` / `write_bytes` prepongono un varint di lunghezza, poi
  accodano i byte grezzi (nessuna rivalidazione UTF-8 in scrittura — la
  superficie `Text` garantisce UTF-8 per costruzione).
- `write_float32` / `write_float64` emettono la configurazione di bit IEEE 754
  tramite `to_bits` + `write_fixed32 / _64` — zero aliasing, nessun passaggio
  intermedio attraverso `Text`.
- La composizione di un messaggio completo segue rigorosamente l'ordine
  tag-poi-payload:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Codifica varint con segno ZigZag {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implementata dai quattro helper puri:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` compongono `encode_zigzag_*` con
`write_varint`; `read_sint32` / `read_sint64` compongono l'inversa.

## API del decoder (basso livello) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Ciascuna funzione restituisce `(decoded_value, new_pos)` in modo che i
chiamanti possano concatenare letture sullo stesso buffer senza gestire una
variabile di posizione esplicita. `new_pos - pos` rappresenta i byte consumati.

## Lettore streaming — `Cursor` {#streaming-reader-cursor}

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
        (_, wt)                   => cursor.skip(wt)?,   // inoltra i campi sconosciuti
    }
}
```

Riferimento dei metodi di `Cursor`:

| Metodo | Valore restituito |
|--------|-------------------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | intero decodificato |
| `read_fixed32` / `read_fixed64` | decodificato in little-endian |
| `read_bool()` | `Bool` da varint (`0` ↔ `false`, diverso da zero ↔ `true`) |
| `read_string()` | `Text` validato UTF-8 (produce `InvalidUtf8` su input non valido) |
| `read_bytes()` | `List<Byte>` posseduto |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — vista zero-copy dentro `buf` |
| `skip(wire_type)` | avanza oltre un campo di forma sconosciuta |
| `at_end()` | `Bool` — vero quando `pos == buf.len()` |

La forma `read_length_delim_view` costituisce il percorso critico per le
prestazioni dei decoder gRPC / Connect zero-copy — i chiamanti effettuano lo
slicing direttamente nel buffer sorgente anziché allocare una nuova
`List<Byte>`.

## Modello degli errori {#error-model}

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

| Variante | Quando |
|----------|--------|
| `UnexpectedEof` | Il lettore ha raggiunto la fine del buffer a metà campo |
| `VarintOverflow` | La catena di continuazione varint ha superato 10 byte (limite della specifica) |
| `InvalidWireType { bits }` | 3 bit bassi non appartenenti a `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Prefisso length-delim > buffer rimanente |
| `InvalidUtf8` | `read_string` ha fallito la validazione dei valori scalari Unicode |
| `InvalidFieldNumber(0)` | Numero di campo 0 (riservato dalla specifica) |
| `UnsupportedGroup` | Tipo wire 3 o 4 (gruppi proto2 deprecati) |

## Note sulle prestazioni {#performance-notes}

- Lettura e scrittura varint sono un ciclo stretto limitato a 10 byte (il
  limite della specifica che previene l'overflow di `UInt64`). `VarintOverflow`
  scatta se un input malevolo mantiene impostato il bit di continuazione oltre
  i 10 byte.
- Letture e scritture a larghezza fissa sono singole operazioni load/store in
  little-endian; su x86-64 compilano in una `MOV` (percorso AOT) o in un
  memcpy da 4/8 byte (interprete).
- `read_length_delim_view` restituisce coppie `(offset, len)` così che il
  chiamante possa effettuare lo slicing nel buffer di input senza copie — il
  percorso caldo per gRPC zero-copy.
- La validazione UTF-8 in `read_string` usa lo stesso DFA di
  `core.text.text.from_utf8`; i dati ASCII validi seguono un percorso rapido.

## Inoltro dei campi sconosciuti {#unknown-field-forwarding}

Un server gRPC che implementa la versione di schema N deve inoltrare senza
modifiche i campi sconosciuti delle richieste in ingresso verso i servizi
upstream. La chiamata `Cursor.skip(wire_type)` avanza oltre un campo
arbitrario senza ispezionarne il payload — abbinata a una cattura continua
dell'intervallo di buffer, permette al chiamante di riemettere i byte grezzi
sconosciuti nella risposta.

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

## Vedi anche {#see-also}

- [`stdlib/encoding`](/it/docs/stdlib/encoding) — codec JSON / CBOR /
  MessagePack / Base64 / varint quando il formato wire non è protobuf.
- [`stdlib/http2`](/it/docs/stdlib/http2) — il trasporto su cui poggiano gRPC
  / Connect.
- La [guida al linguaggio protobuf](https://protobuf.dev/programming-guides/proto3/)
  di Google per le convenzioni degli schemi `.proto`.
