---
sidebar_position: 36
title: "core.protobuf — Códec del formato de cable de Protocol Buffers"
description: "Codificador de bajo nivel del formato de cable de Protocol Buffers y decodificador en flujo ProtobufCursor con primitivas varint, ZigZag, ancho fijo y delimitadas por longitud acotadas."
status: partial
status_detail: "core-tests/protobuf/wire es stable y core-tests/protobuf/error cuenta con cobertura partial bajo el intérprete; la paridad nativa AOT completa sigue bajo seguimiento."
locale: "es"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/es/docs/stdlib/protobuf"
---

# `core.protobuf` — Códec del formato de cable de Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` proporciona un codificador de bajo nivel y un decodificador en flujo para el [formato de cable de Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) en el **Anillo 5 (domain)**. Le ofrece las primitivas de cable necesarias para construir sobres gRPC/Connect, interoperar con servicios protobuf externos o enmarcar protocolos binarios personalizados sin incorporar generación de código.

La generación de código dirigida por esquemas a partir de archivos `.proto` queda intencionadamente fuera de este módulo — componga `core.protobuf` directamente con tipos ordinarios de Verum.

## Inicio rápido: codificar y decodificar un mensaje {#quick-start}

Este ejemplo codifica un mensaje con campos varint, entero con signo ZigZag, cadena y fixed64, y luego lo decodifica con `Cursor` (alias reexportado de `ProtobufCursor`) omitiendo los campos desconocidos:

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

## Cómo elegir una primitiva de cable de protobuf {#choosing-a-protobuf-primitive}

| Necesidad | Primitiva de cable | Notas |
| --- | --- | --- |
| Enteros no negativos, booleanos y enumeraciones (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint compacto en base 128 (1–10 bytes); evítelo si los enteros negativos son frecuentes |
| Enteros con signo donde los valores negativos son habituales (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Aplica codificación ZigZag para que `-1`, `-2`, ... se codifiquen en 1 byte en lugar de 10 |
| Hashes de ancho fijo de 32/64 bits, conjuntos de bits o flotantes IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Disposición constante *little-endian* de 4 u 8 bytes (`WireType.Fixed32` / `WireType.Fixed64`) |
| Cadenas UTF-8, bloques de bytes, mensajes embebidos o campos repetidos empaquetados | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Carga con prefijo de longitud acotada al decodificar por `MAX_LENGTH_DELIM` |
| Decodificación compatible hacia adelante con campos desconocidos | `cursor.skip(wire_type)` | Avanza sobre números de campo no reconocidos; rechaza grupos obsoletos de proto2 con `UnsupportedGroup` |
| Archivos de configuración legibles por humanos o cargas JSON/Base64/hex | [`core.configuration`](/es/docs/stdlib/configuration) / [`core.encoding`](/es/docs/stdlib/encoding) | Prefiera códecs de texto o configuración cuando la legibilidad sin esquema importe más que la compacidad binaria |

## Organización del módulo {#module-layout}

| Módulo | Exportaciones |
| --- | --- |
| `core.protobuf` | Reexportaciones raíz: `WireType`, `Cursor` (alias de `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Módulo de definición para `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** y todas las funciones codificadoras/decodificadoras. |
| `core.protobuf.error` | `ProtobufError` y `DecodeResult<T> is Result<T, ProtobufError>`. |

## Tipos de cable y etiquetas {#wire-types-and-tags}

`WireType` modela los cuatro tipos de cable activos de protobuf y rechaza explícitamente las etiquetas obsoletas de grupo de proto2 (`3` y `4`):

| Valor en cable | Variante de `WireType` | Tipos de campo protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, mensaje embebido, campo repetido empaquetado |
| `3`, `4` | *(rechazado)* | Inicio/fin de grupo obsoleto de proto2 — `WireType.from_u8` devuelve `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(rechazado)* | `WireType.from_u8` devuelve `ProtobufError.InvalidWireType(b)` |

Métodos y auxiliares de etiquetas:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — calcula `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — emite `tag_value` como un varint

El número de campo `0` está reservado por la especificación de protobuf; `read_tag` lo rechaza con `ProtobufError.InvalidFieldNumber(0)`.

## API del codificador {#encoder-api}

Todos los codificadores añaden bytes *little-endian* a `out: &mut List<Byte>`:

| Función | Firma | Codificación en cable |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint sin signo base-128 (1–10 bytes). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag de 32 bits + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag de 64 bits + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Entero *little-endian* de 4 bytes. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Entero *little-endian* de 8 bytes. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Patrón de bits IEEE 754 `f32` mediante `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Patrón de bits IEEE 754 `f64` mediante `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` o `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Longitud de bytes varint + bytes UTF-8 sin procesar. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Longitud de bytes varint + bytes sin procesar. |

También se exportan auxiliares puros de conversión ZigZag:

- `encode_zigzag_32(n: Int32) -> UInt32` y `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` y `decode_zigzag_64(n: UInt64) -> Int64`

## Funciones decodificadoras sin estado {#stateless-decoder-functions}

Cada decodificador de bajo nivel toma `buf: &[Byte]` y un desplazamiento en bytes `pos: Int`, devolviendo `Result<(T, Int), ProtobufError>` con el valor decodificado y la posición de cursor actualizada:

| Función | Firma | Validación |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Acotado a 10 bytes; rechaza bits de desbordamiento en el 10.º byte (`(b & 0x7F) > 1`) con `ProtobufError.VarintOverflow` para que las codificaciones no canónicas no puedan producir alias de valores `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + decodificación ZigZag de 32 bits. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + decodificación ZigZag de 64 bits. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Lectura *little-endian* de 4 bytes; `UnexpectedEof` si quedan menos de 4 bytes. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Lectura *little-endian* de 8 bytes; `UnexpectedEof` si quedan menos de 8 bytes. |

:::note{title="Aún no hay auxiliares read_float32 / read_float64"}
`core.protobuf.wire` proporciona `write_float32` y `write_float64`, pero actualmente no se proporcionan lectores equivalentes `read_float32` ni `read_float64`. Decodifique campos flotantes/dobles IEEE 754 leyendo el patrón de bits sin procesar con `read_fixed32` o `read_fixed64` (o `Cursor.read_fixed32` / `Cursor.read_fixed64`) y convirtiendo los bits en el código del llamador.
:::

## Lector en flujo — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (reexportado en `core.protobuf` como `Cursor`) posee una copia de `buf: List<Byte>` y rastrea `pos: Int`. **Tanto `buf` como `pos` son privados** — inspeccione el progreso del cursor mediante `position()` y `at_end()`, y lea slices embebidos mediante `read_length_delim_view()`.

```verum
// Definido en core.protobuf.wire (los campos son privados):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Copia `buf` en una `List<Byte>` interna (`List.from_slice(buf)`) comenzando en `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` cuando `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Desplazamiento actual en bytes desde el inicio del búfer. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Decodifica el varint de etiqueta, valida el tipo de cable y rechaza el número de campo `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Lee un varint sin signo de 64 bits. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Lee un varint con signo ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Lee un entero *little-endian* de 4 u 8 bytes. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Lee un varint (`0` es `false`, distinto de cero es `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Valida la longitud frente a `MAX_LENGTH_DELIM` y los límites del búfer, avanza `pos` y devuelve desplazamientos `(start, len)` sin asignar una copia. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Lee un slice delimitado por longitud y valida UTF-8 (`InvalidUtf8` ante bytes inválidos). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Lee un slice delimitado por longitud en una `List<Byte>` propia. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Avanza más allá de un campo del tipo de cable indicado. |

### Tope de seguridad ante entradas hostiles (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` es **`32 * 1024 * 1024`** (32 MiB) y debe importarse desde `core.protobuf.wire` (no se reexporta en la raíz `core.protobuf`). `read_length_delim_view` defiende contra ataques de agotamiento de memoria (OOM) y desbordamiento entero en tres capas:

1. Rechaza longitudes de cable que superen `Int.MAX` (devuelve `LengthTooLarge` con `declared: -1` y `limit: MAX_LENGTH_DELIM`).
2. Rechaza longitudes de cable que superen `MAX_LENGTH_DELIM` antes de cualquier asignación (devuelve `LengthTooLarge`).
3. Comprueba `pos + len` para desbordamiento cíclico y límites del búfer (devuelve `InvalidLength`).

## Mensajes embebidos y reenvío de campos desconocidos {#embedded-messages-and-unknown-field-forwarding}

Dado que los campos de búfer y desplazamiento de `ProtobufCursor` son privados, conserve el slice `wire: &[Byte]` original junto a `cursor` al decodificar mensajes anidados o preservar campos desconocidos byte a byte:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Decodifica un mensaje anidado delimitado por longitud sin copiar primero su slice.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Reenvía un campo desconocido literalmente a un búfer protobuf saliente.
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

## Modelo de errores {#error-model}

`ProtobufError` implementa `Display`, `Debug`, `PartialEq` y `Eq`, y `DecodeResult<T>` es `Result<T, ProtobufError>`:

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

| Variante | Carga útil | Cuándo se devuelve |
| --- | --- | --- |
| `UnexpectedEof` | *(ninguna)* | La entrada terminó a mitad de etiqueta, varint o campo fijo. |
| `VarintOverflow` | *(ninguna)* | El varint superó los 10 bytes o llevó bits altos inválidos en el 10.º byte. |
| `InvalidWireType` | `(UInt8)` | Los 3 bits bajos de la etiqueta estaban fuera de `{0, 1, 2, 3, 4, 5}` (en concreto `6` o `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | La carga delimitada por longitud sobrepasa los bytes restantes del búfer. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | La longitud declarada supera `MAX_LENGTH_DELIM` (32 MiB) o `Int.MAX`. |
| `InvalidUtf8` | *(ninguna)* | `read_string` encontró bytes UTF-8 inválidos. |
| `InvalidFieldNumber` | `(UInt64)` | La etiqueta se decodificó al número de campo reservado `0`. |
| `UnsupportedGroup` | *(ninguna)* | Tipo de cable de grupo obsoleto de proto2 `3` o `4`. |

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Solo reexportaciones raíz. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — variantes de `ProtobufError`, matriz de igualdad, `Display` y `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varints canónicos de 10 bytes, ZigZag, ancho fijo, `ProtobufCursor`, `MAX_LENGTH_DELIM` y `skip` en el intérprete. |

## Véase también {#see-also}

- [`core.encoding`](/es/docs/stdlib/encoding) — códecs JSON, Base64, hex y varint autónomo.
- [`core.net` / HTTP/2](/es/docs/stdlib/http2) — entramado HTTP/2 utilizado debajo de gRPC y Connect.
- [`core.compress`](/es/docs/stdlib/compress) — compresión de mensajes gzip y Zstd.
