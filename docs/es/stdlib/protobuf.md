---
title: "core.protobuf — Códec del formato de cable de Protocol Buffers"
description: "Codificador / decodificador de bajo nivel para el formato de cable canónico de Protocol Buffers (google.protobuf de Google). Codificación tag / varint / fijo / delimitado por longitud con un lector en flujo Cursor y ayudantes de vista de copia cero."
status: regression-only
locale: "es"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/es/docs/stdlib/protobuf"
---

# `core.protobuf` — Códec del formato de cable de Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Codificador / decodificador de bajo nivel para el formato de cable canónico de Protocol
Buffers. Suficiente para construir manualmente disposiciones de mensajes para clientes y
servidores gRPC o Connect, para integrarse con servicios externos que hablan
protobuf, o para implementar protocolos binarios ad hoc que reutilizan el
vocabulario de entramado varint / delimitado por longitud.

La generación de código dirigida por esquemas (a partir de archivos `.proto`) es un
seguimiento independiente de metaprogramación; este módulo se mantiene deliberadamente en la
capa de cable para que los llamadores puedan componerlo con cualquier ADT de su
elección.

## Alineación con la especificación {#spec-alignment}

| Aspecto | Autoridad |
|---------|-----------|
| Formato de cable | [Especificación del formato de cable de Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Codificación varint | Base-128 little-endian; MSB = bit de continuación |
| Codificación ZigZag para enteros con signo | `(n << 1) ^ (n >> 31)` (32 bits), `(n << 1) ^ (n >> 63)` (64 bits) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 para `float` / `double`; little-endian |
| Delimitado por longitud | Prefijo de longitud varint, luego `len` bytes sin procesar |
| Tipos de cable de grupo (3, 4) | Rechazados — solo proto2, obsoletos según la especificación |

## Estructura del módulo {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.protobuf.wire` | `WireType`, códecs varint / ZigZag / fijo / delimitado por longitud, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Tipos de cable {#wire-types}

| Valor en cable | Variante | Usado para |
|----------------|----------|------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, mensaje incrustado, repetición empaquetada |
| 3 | *(sin variante — rechazado)* | inicio de grupo proto2; `WireType` no lo modela y `WireType.from_u8` responde `ProtobufError.UnsupportedGroup` |
| 4 | *(sin variante — rechazado)* | fin de grupo proto2; igual que arriba |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Codificación de etiquetas {#tag-encoding}

Una etiqueta (*tag*) es un varint igual a `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

El número de campo `0` está reservado (la decodificación lo rechaza con
`ProtobufError.InvalidFieldNumber(0)`).

## API del codificador {#encoder-api}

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

Reglas:

- `write_string` / `write_bytes` anteponen un varint de longitud y luego añaden
  los bytes sin procesar (sin revalidación UTF-8 al escribir — la superficie de `Text`
  garantiza UTF-8 por construcción).
- `write_float32` / `write_float64` emiten el patrón de bits IEEE 754
  mediante `to_bits` + `write_fixed32 / _64` — sin aliasing, sin ida y vuelta
  a través de `Text`.
- Componer un mensaje completo es estrictamente etiqueta-luego-carga útil:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Codificación ZigZag de varint con signo {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implementado mediante los cuatro ayudantes puros:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` componen `encode_zigzag_*` con
`write_varint`; `read_sint32` / `read_sint64` componen la inversa.

## API del decodificador (bajo nivel) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Cada una devuelve `(decoded_value, new_pos)` de modo que los llamadores puedan encadenar
lecturas sobre el mismo búfer sin gestionar una variable de posición
explícita. `new_pos - pos` son los bytes consumidos.

## Lector en flujo — `Cursor` {#streaming-reader-cursor}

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
        (_, wt)                   => cursor.skip(wt)?,   // reenviar campos desconocidos
    }
}
```

Referencia de métodos de `Cursor`:

| Método | Devuelve |
|--------|----------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | entero decodificado |
| `read_fixed32` / `read_fixed64` | decodificado en little-endian |
| `read_bool()` | `Bool` desde varint (`0` ↔ `false`, distinto de cero ↔ `true`) |
| `read_string()` | `Text` validado en UTF-8 (produce `InvalidUtf8` ante entrada errónea) |
| `read_bytes()` | `List<Byte>` con propiedad |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — vista de copia cero en `buf` |
| `skip(wire_type)` | avanza más allá de un campo de forma desconocida |
| `at_end()` | `Bool` — verdadero cuando `pos == buf.len()` |

La forma `read_length_delim_view` es la ruta crítica de rendimiento
para decodificadores gRPC / Connect de copia cero — los llamadores rebanan directamente
en el búfer de origen en lugar de asignar una nueva `List<Byte>`.

## Modelo de errores {#error-model}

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

| Variante | Cuándo |
|----------|--------|
| `UnexpectedEof` | El lector alcanzó el final del búfer a mitad de un campo |
| `VarintOverflow` | La cadena de continuación varint superó los 10 bytes (tope de la especificación) |
| `InvalidWireType { bits }` | Los 3 bits inferiores no pertenecen a `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Prefijo delimitado por longitud > búfer restante |
| `InvalidUtf8` | `read_string` falló la validación de valores escalares Unicode |
| `InvalidFieldNumber(0)` | Número de campo 0 (reservado por la especificación) |
| `UnsupportedGroup` | Tipo de cable 3 o 4 (grupos proto2 obsoletos) |

## Notas de rendimiento {#performance-notes}

- La lectura / escritura de varint es un bucle ajustado acotado a 10 bytes (el tope de la
  especificación que evita el desbordamiento de `UInt64`). `VarintOverflow` se dispara si una
  entrada maliciosa mantiene el bit de continuación activado más allá de 10 bytes.
- Las lecturas / escrituras de ancho fijo son cargas / almacenamientos únicos en little-endian;
  en x86-64 compilan a un `MOV` (ruta AOT) o a un memcpy de 4/8 bytes
  (intérprete).
- `read_length_delim_view` devuelve pares `(offset, len)` para que el
  llamador pueda rebanar en el búfer de entrada sin copia — la ruta caliente
  para gRPC de copia cero.
- La validación UTF-8 en `read_string` utiliza el mismo DFA que
  `core.text.text.from_utf8`; aplica una ruta rápida para ASCII válido.

## Reenvío de campos desconocidos {#unknown-field-forwarding}

Un servidor gRPC que implementa la versión N del esquema debe reenviar los campos
desconocidos de las solicitudes entrantes sin cambios a los servicios *upstream*. La
llamada `Cursor.skip(wire_type)` avanza más allá de un campo arbitrario
sin inspeccionar su carga útil — combinada con una captura del rango actual del
búfer, esto permite al llamador volver a emitir los bytes desconocidos sin procesar en la
respuesta.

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

## Véase también {#see-also}

- [`stdlib/encoding`](/es/docs/stdlib/encoding) — códecs JSON / CBOR /
  MessagePack / Base64 / varint cuando el formato de cable no es
  protobuf.
- [`stdlib/http2`](/es/docs/stdlib/http2) — el transporte sobre el que se ejecutan gRPC /
  Connect.
- La [guía del lenguaje protobuf](https://protobuf.dev/programming-guides/proto3/) de Google
  para las convenciones de esquemas `.proto`.
