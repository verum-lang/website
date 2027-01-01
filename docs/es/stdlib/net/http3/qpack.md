---
sidebar_position: 3
title: "Compresión de cabeceras QPACK (RFC 9204)"
description: "Tablas estática y dinámica, codificación de enteros con prefijo, códec Huffman, instrucciones de flujo de codificador y decodificador y APIs de sección de campos."
status: partial
status_detail: "Los adaptadores de sesión de core.net.http3.qpack son estables en core-tests/net/http3/qpack, y las suites granulares core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} cuentan con cobertura parcial en el intérprete; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/es/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adapta HPACK para los flujos QUIC desordenados de HTTP/3. En lugar de mutar la tabla dinámica en línea dentro de los bloques de cabeceras de petición, QPACK aísla las actualizaciones de la tabla en flujos unidireccionales dedicados de *codificador* y *decodificador* para evitar el bloqueo de cabecera de línea (*head-of-line blocking*) entre peticiones independientes.

## Inicio rápido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Buscar una entrada estática canónica del Apéndice A de RFC 9204 (:method: GET = índice 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Codificar y decodificar una sección de campos QPACK sin estado (RIC = 0, Delta Base = 0).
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

## Estructura de submódulos (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Módulo | Función |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Apéndice A — 99 entradas estáticas (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Tabla dinámica acotada por bytes con desalojo de la entrada más antigua con seguimiento de referencias |
| `core.net.h3.qpack.integer` | Códec de enteros con prefijo (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Codificador y decodificador Huffman canónico de RFC 7541 Apéndice B |
| `core.net.h3.qpack.encoder` | Codificador de secciones de campos sin estado (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Decodificador de secciones de campos y `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Códecs de instrucciones del flujo de codificador y del flujo de decodificador |
| `core.net.h3.qpack.session` | `QpackSession` con estado que coordina la codificación dinámica (`encode_stream`) y ambos flujos de control |

## Enteros con prefijo (§4.1.1) {#prefixed-integers-4-1-1}

Los enteros se empaquetan en los `N` bits bajos de un byte de código de operación, desbordándose en bytes de continuación de 7 bits (bit alto activado) cuando `value >= 2^N - 1`:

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

Ejemplos con un prefijo de 5 bits:

| Valor | Bytes en red |
| ---: | --- |
| `10` | `0x0A` (código de operación `0x00`) |
| `31` | `0x1F 0x00` (máximo en línea + continuación cero) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (código de operación `0xC0`) |

## Tablas estática y dinámica (§3.2) {#static-and-dynamic-tables-3-2}

### Tabla estática (`static_table`) {#static-table-statictable}

99 entradas inmutables (`0..=98`), incluidas `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) y `user-agent` (`95`).

Utilice `core.net.h3.qpack.static_table.get(index)` para leer una entrada. Un campo indexado estático con índice `>= 99` devuelve `QpackDecodeError.InvalidIndex(index)`. Pasar un campo indexado dinámico al `decode_field_section` sin estado devuelve `DynamicTableNotSupported`; utilice `QpackSession` o `core.net.http3.qpack.QpackDecoder` para referencias dinámicas.

### Tabla dinámica (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` establece el techo en bytes y comienza con capacidad activa `0`. `set_capacity` rechaza valores por encima de `max_capacity` con `DynamicTableError.CapacityExceedsSettings`. Cada entrada cuesta `name.len() + value.len() + 32` bytes. El desalojo elimina primero la entrada más antigua sin referencias y rehúsa desalojar entradas con referencias de flujo pendientes. `insert` y `duplicate` devuelven `Result<UInt64, DynamicTableError>` con el índice absoluto asignado, consultado mediante `get_by_absolute`.

## Instrucciones de flujo de codificador y decodificador (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Flujo de codificador (§4.3.1) {#encoder-stream-4-3-1}

| Bits altos | Instrucción | Ancho de prefijo |
| :---: | --- | :---: |
| `001` | Establecer capacidad de tabla dinámica | 5 bits |
| `1T` | Insertar con referencia de nombre (`T=1` estática, `T=0` dinámica) | 6 bits |
| `01H` | Insertar con nombre literal (`H=1` Huffman) | 5 bits |
| `000` | Duplicar entrada dinámica existente | 5 bits |

### Flujo de decodificador (§4.3.2) {#decoder-stream-4-3-2}

| Bits altos | Instrucción | Ancho de prefijo |
| :---: | --- | :---: |
| `1` | Acuse de recibo de sección (`stream_id`) | 7 bits |
| `01` | Cancelación de flujo (`stream_id`) | 6 bits |
| `00` | Incremento del recuento de inserciones (`delta`) | 6 bits |

## Secciones de campos (§4.5) {#field-sections-4-5}

Toda carga útil `HEADERS` o `PUSH_PROMISE` comienza con un prefijo de 2 campos:

```text
[Encoded Required Insert Count (prefijo de 8 bits)]
[Sign-bit + Delta Base (prefijo de 7 bits)]
[líneas de campo...]
```

Un bloque únicamente estático comienza con `0x00 0x00`. Códigos de operación de línea de campo (`T` = estática, `N` = nunca indexada, `H` = Huffman):

| Bits altos | Representación de línea de campo | Prefijo |
| :---: | --- | :---: |
| `1T` | Línea de campo indexada | 6 bits |
| `01NT` | Línea de campo literal con referencia de nombre | 4 bits |
| `001NH` | Línea de campo literal con nombre literal | 3 bits |
| `0001` | Línea de campo indexada, posterior a la base | 4 bits |
| `0000N` | Línea de campo literal con referencia de nombre posterior a la base | 3 bits |

Por ejemplo, las pseudocabeceras estáticas `GET https://example.com/` se codifican como `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Códec Huffman (RFC 7541 Apéndice B) {#huffman-codec-rfc-7541-appendix-b}

Los valores literales de cadena llevan una bandera inicial `H` y una longitud en bytes con prefijo de 7 bits (los nombres literales usan un prefijo de longitud de 3 bits en las líneas de campo `001NHxxx` y un prefijo de 5 bits en las instrucciones de codificador `01Hxxxxx` `InsertWithLiteralName`). El codificador selecciona la codificación Huffman únicamente cuando resulta estrictamente más corta que los bytes sin procesar. El decodificador acepta de 0 a 7 bits `1` finales de relleno EOS y rechaza códigos EOS completos, rellenos mayores de 7 bits o palabras código truncadas.

:::note{title="Nota sobre compilación nativa en macOS"}
El intérprete realiza el recorrido completo de ida y vuelta sobre el alfabeto Huffman de 256 bytes. La compilación AOT nativa en macOS se detiene actualmente al descender el arreglo de trabajo de tamaño fijo del decodificador.
:::

## API de sesión con estado (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Utilice `core.net.h3.qpack.{encode_field_section, decode_field_section}` para secciones sin estado sobre `QpackHeaderField`. Para compresión dinámica con estado sobre valores `HeaderField` de HTTP/2, construya `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` con la capacidad de tabla negociada y el límite de flujos bloqueados:

1. Llame a `encode` en un `QpackEncoder` mutable, añadiendo la sección de campos y cualquier instrucción del flujo de codificador en búferes de salida separados.
2. Entregue los bytes ordenados del flujo de codificador a `QpackDecoder.feed_encoder_stream` (las instrucciones parciales se almacenan en búfer entre llamadas) y luego llame a `decode` con `stream_id` y la sección de campos completa.
3. Ante `DecodeOutput.Blocked`, conserve la sección codificada y reintente después de que lleguen más actualizaciones del codificador, o llame a `cancel_stream` al abandonar el flujo. Superar el límite negociado de flujos bloqueados devuelve `BlockedStreamLimitExceeded`.
4. Vacíe la retroalimentación del decodificador con `take_decoder_stream` y entréguela al `feed_decoder_stream` del par para que puedan liberarse las referencias pendientes en la tabla dinámica.

## Véase también {#see-also}

- [Resumen de `core.net.h3`](/es/docs/stdlib/net/http3/) — mapa de módulos y tabla de conformidad.
- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` y prefijos de flujo QPACK.
- [`core.net.http2`](/es/docs/stdlib/http2) — HPACK que comparte la tabla Huffman de RFC 7541.
