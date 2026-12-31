---
sidebar_position: 36
title: "core.protobuf — Codec per il formato wire Protocol Buffers"
description: "Encoder a basso livello per il formato wire Protocol Buffers e decoder streaming ProtobufCursor con primitive varint, ZigZag, a larghezza fissa e length-delimited con limite."
status: partial
status_detail: "core-tests/protobuf/wire è stable e core-tests/protobuf/error dispone di copertura partial sotto l'interprete; la piena parità nativa AOT resta tracciata."
locale: "it"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/it/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec per il formato wire Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` fornisce un encoder a basso livello e un decoder streaming per
il [formato wire Protocol Buffers](https://protobuf.dev/programming-guides/encoding/)
al **Ring 5 (domain)**. Offre le primitive wire necessarie per costruire
envelope gRPC/Connect, interoperare con servizi protobuf esterni o inquadrare
protocolli binari personalizzati senza introdurre generazione di codice.

La generazione di codice guidata da schema `.proto` è intenzionalmente esterna
a questo modulo — componi `core.protobuf` direttamente con normali tipi Verum.

## Avvio rapido: codificare e decodificare un messaggio {#quick-start}

Questo esempio codifica un messaggio con campi varint, intero con segno ZigZag,
stringa e fixed64, quindi lo decodifica con `Cursor` (alias riesportato di
`ProtobufCursor`) saltando i campi sconosciuti:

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

## Scelta di una primitiva wire protobuf {#choosing-a-protobuf-primitive}

| Esigenza | Primitiva wire | Note |
| --- | --- | --- |
| Interi non negativi, booleani ed enum (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint compatto in base 128 (1–10 byte); evitare per interi negativi frequenti |
| Interi con segno in cui i valori negativi sono comuni (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Applica la codifica ZigZag affinché `-1`, `-2`, ... occupino 1 byte invece di 10 |
| Hash a larghezza fissa a 32/64 bit, bitset o float IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Layout little-endian costante a 4 o 8 byte (`WireType.Fixed32` / `WireType.Fixed64`) |
| Stringhe UTF-8, blob di byte, messaggi incorporati o campi ripetuti packed | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Payload con prefisso di lunghezza limitato in decodifica da `MAX_LENGTH_DELIM` |
| Decodifica compatibile in avanti con campi sconosciuti | `cursor.skip(wire_type)` | Salta i numeri di campo non riconosciuti; rifiuta i gruppi proto2 deprecati con `UnsupportedGroup` |
| File di configurazione leggibili dall'uomo o payload JSON/Base64/hex | [`core.configuration`](/it/docs/stdlib/configuration) / [`core.encoding`](/it/docs/stdlib/encoding) | Preferire codec di testo/configurazione quando la leggibilità senza schema conta più della compattezza binaria sul wire |

## Struttura del modulo {#module-layout}

| Modulo | Esportazioni |
| --- | --- |
| `core.protobuf` | Riesportazioni alla radice: `WireType`, `Cursor` (alias di `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Modulo di definizione per `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** e tutte le funzioni encoder/decoder. |
| `core.protobuf.error` | `ProtobufError` e `DecodeResult<T> is Result<T, ProtobufError>`. |

## Tipi wire e tag {#wire-types-and-tags}

`WireType` modella i quattro tipi wire protobuf attivi e rifiuta
esplicitamente i tag group proto2 deprecati (`3` e `4`):

| Valore wire | Variante `WireType` | Tipi di campo protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, messaggio incorporato, campo ripetuto packed |
| `3`, `4` | *(rifiutato)* | Inizio/fine gruppo proto2 deprecato — `WireType.from_u8` restituisce `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(rifiutato)* | `WireType.from_u8` restituisce `ProtobufError.InvalidWireType(b)` |

Metodi e helper per i tag:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — calcola `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — emette `tag_value` come varint

Il numero di campo `0` è riservato dalla specifica protobuf; `read_tag` lo
rifiuta con `ProtobufError.InvalidFieldNumber(0)`.

## API Encoder {#encoder-api}

Tutti gli encoder accodano byte little-endian a `out: &mut List<Byte>`:

| Funzione | Firma | Codifica wire |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint senza segno in base 128 (1–10 byte). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag a 32 bit + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag a 64 bit + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Intero little-endian a 4 byte. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Intero little-endian a 8 byte. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Pattern di bit IEEE 754 `f32` tramite `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Pattern di bit IEEE 754 `f64` tramite `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` o `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Lunghezza varint in byte + byte UTF-8 grezzi. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Lunghezza varint in byte + byte grezzi. |

Sono inoltre esportati helper puri di conversione ZigZag:

- `encode_zigzag_32(n: Int32) -> UInt32` e `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` e `decode_zigzag_64(n: UInt64) -> Int64`

## Funzioni decoder senza stato {#stateless-decoder-functions}

Ciascun decoder a basso livello accetta `buf: &[Byte]` e un offset in byte
`pos: Int`, restituendo `Result<(T, Int), ProtobufError>` con il valore
decodificato e la posizione aggiornata del cursore:

| Funzione | Firma | Validazione |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Limitato a 10 byte; rifiuta i bit di overflow al 10º byte (`(b & 0x7F) > 1`) con `ProtobufError.VarintOverflow` affinché codifiche non canoniche non possano fare aliasing su valori `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + decodifica ZigZag a 32 bit. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + decodifica ZigZag a 64 bit. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Lettura little-endian a 4 byte; `UnexpectedEof` se restano meno di 4 byte. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Lettura little-endian a 8 byte; `UnexpectedEof` se restano meno di 8 byte. |

:::note{title="Nessun helper read_float32 / read_float64 al momento"}
`core.protobuf.wire` fornisce `write_float32` e `write_float64`, ma non sono
attualmente forniti i corrispondenti lettori `read_float32` e `read_float64`.
Decodifica i campi IEEE 754 float/double leggendo il pattern di bit grezzo con
`read_fixed32` o `read_fixed64` (oppure `Cursor.read_fixed32` /
`Cursor.read_fixed64`) e convertendo i bit nel codice chiamante.
:::

## Lettore streaming — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (riesportato in `core.protobuf` come `Cursor`) possiede una
`buf: List<Byte>` copiata e traccia `pos: Int`. **Sia `buf` sia `pos` sono
privati** — ispeziona l'avanzamento del cursore tramite `position()` e
`at_end()`, e leggi le slice incorporate tramite `read_length_delim_view()`.

```verum
// Definito in core.protobuf.wire (i campi sono privati):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Copia `buf` in una `List<Byte>` interna (`List.from_slice(buf)`) a partire da `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` quando `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Offset in byte corrente dall'inizio del buffer. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Decodifica il varint del tag, convalida il tipo wire e rifiuta il numero di campo `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Legge un varint senza segno a 64 bit. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Legge un varint con segno ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Legge un intero little-endian a 4 o 8 byte. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Legge un varint (`0` è `false`, diverso da zero è `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Convalida la lunghezza rispetto a `MAX_LENGTH_DELIM` e ai limiti del buffer, fa avanzare `pos` e restituisce gli offset `(start, len)` senza allocare una copia. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Legge una slice length-delimited e convalida UTF-8 (`InvalidUtf8` su byte non validi). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Legge una slice length-delimited in una `List<Byte>` di proprietà. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Avanza oltre un campo del tipo wire specificato. |

### Limite di sicurezza per input ostili (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` vale **`32 * 1024 * 1024`** (32 MiB) e
deve essere montato da `core.protobuf.wire` (non è riesportato alla radice
`core.protobuf`). `read_length_delim_view` protegge da attacchi OOM e integer
overflow in tre livelli:

1. Rifiuta lunghezze wire superiori a `Int.MAX` (restituisce `LengthTooLarge`
   con `declared: -1` e `limit: MAX_LENGTH_DELIM`).
2. Rifiuta lunghezze wire superiori a `MAX_LENGTH_DELIM` prima di qualsiasi
   allocazione (restituisce `LengthTooLarge`).
3. Verifica `pos + len` per wraparound e limiti del buffer (restituisce
   `InvalidLength`).

## Messaggi incorporati e inoltro di campi sconosciuti {#embedded-messages-and-unknown-field-forwarding}

Poiché i campi buffer e offset di `ProtobufCursor` sono privati, mantieni la
slice originale `wire: &[Byte]` accanto a `cursor` quando decodifichi messaggi
annidati o preservi campi sconosciuti byte per byte:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Decodifica un messaggio length-delimited annidato senza copiarne prima la slice.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Inoltra un campo sconosciuto alla lettera verso un buffer protobuf in uscita.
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

## Modello degli errori {#error-model}

`ProtobufError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`, e
`DecodeResult<T>` è `Result<T, ProtobufError>`:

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

| Variante | Payload | Quando viene restituita |
| --- | --- | --- |
| `UnexpectedEof` | *(nessuno)* | Input terminato a metà di un tag, varint o campo a larghezza fissa. |
| `VarintOverflow` | *(nessuno)* | Il varint ha superato 10 byte o conteneva bit alti non validi al 10º byte. |
| `InvalidWireType` | `(UInt8)` | I 3 bit bassi del tag erano fuori da `{0, 1, 2, 3, 4, 5}` (in particolare `6` o `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Il payload length-delimited si estende oltre i byte rimanenti nel buffer. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | La lunghezza dichiarata supera `MAX_LENGTH_DELIM` (32 MiB) o `Int.MAX`. |
| `InvalidUtf8` | *(nessuno)* | `read_string` ha incontrato byte UTF-8 non validi. |
| `InvalidFieldNumber` | `(UInt64)` | Il tag è stato decodificato nel numero di campo riservato `0`. |
| `UnsupportedGroup` | *(nessuno)* | Tipo wire di gruppo proto2 deprecato `3` o `4`. |

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Solo riesportazioni alla radice. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — varianti `ProtobufError`, matrice di uguaglianza, `Display` e `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varint canonici a 10 byte, ZigZag, larghezza fissa, `ProtobufCursor`, `MAX_LENGTH_DELIM` e `skip` nell'interprete. |

## Voci correlate {#see-also}

- [`core.encoding`](/it/docs/stdlib/encoding) — JSON, Base64, hex e codec varint autonomi.
- [`core.net` / HTTP/2](/it/docs/stdlib/http2) — framing HTTP/2 usato sotto gRPC e Connect.
- [`core.compress`](/it/docs/stdlib/compress) — compressione dei messaggi gzip e Zstd.
