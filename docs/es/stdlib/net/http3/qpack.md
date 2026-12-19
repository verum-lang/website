---
sidebar_position: 3
title: Compresión de cabeceras QPACK (RFC 9204)
description: Tabla estática y dinámica, codificación de enteros con prefijo, códec Huffman, instrucciones de flujo de codificador y decodificador y secciones de campos.
locale: "es"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/es/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK es la variante de HPACK adaptada para la entrega de flujos desordenada
de HTTP/3. A diferencia de las actualizaciones de la tabla dinámica dentro del
propio flujo en HPACK, QPACK aísla las mutaciones de la tabla en flujos
separados de *codificador* y *decodificador*, de modo que las secciones de campos
en los flujos de petición pueden referenciar la tabla sin provocar bloqueo de
cabecera de línea (head-of-line blocking).

Modularidad de `core.net.h3.qpack`:

| Módulo | Rol |
|--------|-----|
| `qpack.static_table` | Apéndice A del RFC 9204 — las 99 entradas estáticas |
| `qpack.dynamic_table` | Tabla limitada en bytes con desalojo por antigüedad (el más antiguo primero) |
| `qpack.integer` | Códec de enteros con prefijo (§4.1.1) |
| `qpack.huffman` | Codificador / decodificador Huffman (Apéndice B del RFC 7541) |
| `qpack.encoder` | Emisor de secciones de campos |
| `qpack.decoder` | Analizador de secciones de campos + `QpackHeaderField` |
| `qpack.instructions` | Códigos de operación de los flujos de codificador y decodificador |
| `qpack.session` | Envoltorio que vincula el codificador y el decodificador a sus flujos |

## Enteros con prefijo (§4.1.1) {#prefixed-integers-4-1-1}

Los enteros se codifican con un prefijo de longitud variable en los bits bajos
del primer byte más bytes de continuación con el bit superior activado:

```
if value < 2^N - 1:
    emit [opcode | value]           ← prefijo de N bits + código de operación
else:
    emit [opcode | (2^N - 1)]       ← máscara de desbordamiento
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit de continuación activado
        remaining /= 128
    emit [remaining]                ← byte final, bit superior en cero
```

Ejemplos (prefijo de 5 bits con código de operación 0x00):

| Valor | En el cable |
|------:|-------------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (límite en línea y luego continuación 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (con código de operación 0xC0, prefijo de 5 bits) |

Véase [`qpack_integer_kat`](#references).

## Tabla estática (§3.2.2) {#static-table-3-2-2}

99 entradas fijadas en la especificación. Filas principales:

| Índice | Nombre | Valor |
|-------:|--------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Use `core.net.h3.qpack.static_table.get(index)` para leer una entrada. El
decodificador de campos devuelve el nombre y el valor indexados en orden. Un
campo indexado estático con índice 99 devuelve
`QpackDecodeError.InvalidIndex(99)`. Un campo indexado dinámico en el
decodificador de secciones de campos devuelve `DynamicTableNotSupported`. Use
una sesión para decodificar secciones que hagan referencia a entradas
dinámicas.

## Tabla dinámica (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` establece el límite superior en bytes. La tabla
comienza con capacidad cero. `set_capacity` rechaza valores por encima del
límite con `DynamicTableError.CapacityExceedsSettings`. Cada entrada cuesta la
suma de las longitudes en bytes UTF-8 de su nombre y su valor más 32 bytes. El
desalojo comienza por la entrada más antigua y se detiene ante una entrada que
aún tenga referencias.

`insert` y `duplicate` devuelven índices absolutos `UInt64`.
`get_by_absolute` devuelve un `Maybe<DynEntry>`. Las secciones de campos usan
índices relativos a la base de la sección, incluidos índices posteriores a la
base (post-base) para entradas más recientes.

Véase [`qpack_dynamic_table`](#references).

## Instrucciones del flujo del codificador (§4.3.1) {#encoder-stream-instructions-4-3-1}

Taxonomía de códigos de operación (bits altos del primer byte):

| Código de operación | Instrucción | Ancho de prefijo |
|:-------------------:|-------------|:----------------:|
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T`  | Insert with Name Reference (T = indicador estático) | 6 bits |
| `01H` | Insert with Literal Name (H = indicador Huffman) | 5 bits |
| `000` | Duplicate (referencia a entrada existente) | 5 bits |

Disposición de bytes del código de operación:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → estática, T=0 → dinámica)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Véase [`qpack_instructions_kat`](#references).

## Instrucciones del flujo del decodificador (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Código de operación | Instrucción | Ancho de prefijo |
|:-------------------:|-------------|:----------------:|
| `1`    | Section Acknowledgement | 7 bits |
| `01`   | Stream Cancellation | 6 bits |
| `00`   | Insert Count Increment | 6 bits |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Secciones de campos (§4.5) {#field-sections-4-5}

Una sección de campos es la carga útil de una trama `HEADERS` o `PUSH_PROMISE`.
Prefijo:

```
[Encoded Required Insert Count (prefijo de 8 bits, varint)]
[Bit de signo + Delta Base (prefijo de 7 bits, varint)]
[líneas de campos...]
```

Una sección exclusivamente estática comienza con `0x00 0x00`. Los bits altos
del siguiente byte identifican la representación. `T` selecciona la tabla
estática cuando está activado, `N` marca un campo que nunca debe indexarse y `H`
indica un nombre codificado con Huffman.

| Código de operación | Línea de campo | Prefijo |
|:-------------------:|----------------|:-------:|
| `1T` | Indexada | 6 bits |
| `01NT` | Literal con referencia de nombre | 4 bits |
| `001NH` | Literal con nombre literal | 3 bits |
| `0001` | Indexada, posterior a la base | 4 bits |
| `0000N` | Literal con referencia de nombre posterior a la base | 3 bits |

Ejemplo — `:method: GET` (índice estático 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — línea de campo indexada, estática
```

Ejemplo — línea de petición de tres campos para `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (estático 17)
[0xD7]             ← :scheme https (estático 23)
[0xC1]             ← :path / (estático 1)
```

Véase [`qpack_field_section_kat`](#references).

## Códec Huffman (Apéndice B del RFC 7541) {#huffman-codec-rfc-7541-appendix-b}

QPACK reutiliza la tabla de Huffman de HPACK. Las cadenas dentro de las líneas
de campos llevan un bit inicial que indica codificación Huffman frente a
literal:

```
[H x x x x x x x]   ← H = indicador Huffman, prefijo de 7 bits para la longitud
[bytes codificados...]
```

El codificador elige Huffman si y solo si la longitud codificada es
estrictamente menor que la longitud en bytes sin procesar. Véanse
[`qpack_huffman_roundtrip`](#references) y
[`rfc9204_qpack_huffman`](#references).

El decodificador público acepta de cero a siete bits finales en uno del prefijo
EOS. Rechaza un código EOS completo en la entrada, rellenos más largos y
palabras código incompletas. Con el libro de códigos del RFC, `www.example.com`
usa 89 bits de contenido y ocupa 12 bytes. El intérprete también realiza
ida y vuelta (round-trip) sobre el alfabeto completo de 256 bytes. La
compilación nativa en macOS actualmente se detiene al rebajar el arreglo de
trabajo de tamaño fijo del decodificador.

## Superficie de la API {#api-surface}

Use `core.net.h3.qpack.encode_field_section` y `decode_field_section` para
secciones sin estado con `QpackHeaderField`. Para valores `HeaderField` de
HTTP/2, `core.net.http3.qpack` expone `QpackEncoder` y `QpackDecoder`. Cada
instancia posee estado de sesión mutable. Construya ambos con la capacidad de
tabla y el límite de flujos bloqueados acordados.

1. Llame a `encode` sobre un codificador mutable. Añade una sección de campos y
   cualquier actualización del flujo del codificador a búferes de salida
   separados.
2. Pase las actualizaciones ordenadas a `feed_encoder_stream`. Una llamada
   puede suministrar parte de una instrucción. Llame a `decode` sobre un
   decodificador mutable con el ID del flujo y la sección de campos completa.
3. Ante `DecodeOutput.Blocked`, conserve la entrada y reinténtela en el mismo
   flujo cuando lleguen más actualizaciones. Si abandona el flujo, llame a
   `cancel_stream`. Superar el límite negociado devuelve
   `BlockedStreamLimitExceeded`.
4. Envíe los bytes de `take_decoder_stream` al `feed_decoder_stream` del par.
   La retroalimentación incluye acuses de recibo, incrementos en el conteo de
   inserciones y cancelaciones que liberan referencias pendientes.

## Referencias {#references}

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
