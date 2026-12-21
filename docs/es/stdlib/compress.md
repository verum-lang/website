---
title: "core.compress — códecs de compresión"
description: "Compresión Gzip, DEFLATE sin procesar, zlib, LZ4, Brotli y Zstd, decodificación acotada y selección de códec."
status: regression-only
locale: "es"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/es/docs/stdlib/compress"
---

# `core.compress` — códecs de compresión {#core-compress-compression-codecs}

Gzip, DEFLATE sin procesar, zlib, LZ4, Brotli y Zstd proporcionan codificadores y
decodificadores acotados escritos en Verum. `Identity` copia bytes sin compresión.

## Decodificar un miembro gzip {#decode-one-gzip-member}

Este programa completo decodifica un miembro gzip fijo y verifica su salida.
Ejecútelo con `verum run --tier interpret` en un proyecto.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un miembro gzip completo que contiene los bytes UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

El ejemplo verifica la ejecución en intérprete. No establece soporte nativo AOT
para todas las operaciones de compresión.

## Contrato de decodificación {#decoding-contract}

Los métodos de decodificación siguientes aceptan `input: &[Byte]`, un
`max_output_bytes: Int` positivo y `out: &mut List<Byte>`. Devuelven
`Result<Int, CompressError>` con el número de bytes añadidos en caso de éxito.

| Método | Entrada aceptada |
|---|---|
| `Gzip.decode` | Uno o más miembros gzip completos consecutivos. |
| `Gzip.decode_single` | Exactamente un miembro gzip completo. |
| `Deflate.decode` | Un flujo DEFLATE sin procesar completo, sin contenedor. |
| `Zlib.decode` | Un único flujo zlib con ventana, cabecera y suma de comprobación Adler-32 válidas. |
| `Lz4.decode` | Marcos LZ4 completos, incluidos marcos omitibles y bloques dependientes. |
| `Lz4.decode_raw` | Un único bloque LZ4 sin procesar. |
| `Brotli.decode` | Exactamente un flujo Brotli completo. |
| `Zstd.decode` | Marcos Zstandard completos, incluidos marcos concatenados y omitibles. |
| `Zstd.decode_with_dict` | Marcos Zstandard con un prefijo de historial compartido o un diccionario entrenado. |

El límite se aplica a la suma de los bytes añadidos entre todos los miembros o marcos.
Los bytes de salida previamente existentes se conservan. El fallo deja `out` sin cambios,
incluso cuando un miembro posterior falla después de que un miembro anterior se haya decodificado correctamente.
El decodificador prepara su salida en una etapa intermedia antes de añadirla, por lo que debe presupuestar memoria tanto para
el búfer decodificado como para el destino en lugar de tratar la API como un
lector en flujo continuo.

La decodificación gzip valida cabeceras, campos opcionales de cabecera, CRC de cabecera cuando
está presente, CRC32 de carga útil e ISIZE. DEFLATE admite bloques almacenados, de Huffman fijo y
de Huffman dinámico. Se rechazan árboles de códigos no válidos, símbolos reservados, referencias hacia atrás
imposibles y entrada truncada. Los bytes finales, incluido el relleno con ceros, se rechazan;
`decode_single` también rechaza un segundo miembro gzip.
Las comprobaciones de CRC y longitud detectan corrupción. No autentican al remitente.

## Flujos Brotli {#brotli-streams}

Use `Algorithm.Brotli` para contenido HTTP codificado con `br`. El decodificador
usa el [diccionario estático RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)
automáticamente. Las referencias hacia atrás pueden cruzar límites de metabloques dentro de la
ventana del flujo. Los bytes que ya están en `out` nunca entran en ese historial.

El límite `max_output_bytes` topa la salida combinada de todos los metabloques.
`Brotli.decode` comprueba el relleno final antes de añadir cualquier byte.
El truncamiento, los bits de relleno distintos de cero y los datos finales, incluido un segundo
flujo, producen `CorruptInput`. En caso de error, `out` conserva su contenido original.

El intérprete puede leer flujos de las herramientas de referencia Brotli y
escribir flujos que estas pueden decodificar. Al compilar el decodificador desde el código fuente,
el backend de LLVM puede informar `Unproven native array storage` para una lectura de
arreglo empaquetado en [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Si encuentra este diagnóstico, ejecute el proyecto con `verum run --tier interpret`.

## Marcos y diccionarios Zstandard {#zstandard-frames-and-dictionaries}

Use `Algorithm.Zstd` para marcos ordinarios. El decodificador acepta bloques sin procesar, de byte
repetido y comprimidos. Comprueba los tamaños de contenido declarados y verifica los 32 bits
bajos de la suma de comprobación XXH64 cuando está presente. Cada marco comienza con un historial
nuevo. El contenido previo del destino no puede satisfacer una referencia hacia atrás.

Para compresión con diccionario, llame a `Zstd.encode_with_dict(input, dict, level, out)`
y `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Pase el mismo
fragmento de bytes como `dict` en ambos lados. Un [diccionario Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) entrenado
incluye un identificador, tablas de entropía y distancias iniciales de coincidencia. Cuando un marco
especifica un identificador de diccionario distinto de cero, un identificador ausente o diferente
produce `DictionaryMismatch`. El historial sin procesar no tiene identificador. Lleve el registro del
prefijo correcto por separado porque el decodificador no puede detectar de forma fiable
un prefijo sin procesar distinto.

## Límites y errores {#limits-and-errors}

Acote la entrada comprimida antes de llamar a un decodificador y elija un presupuesto de salida
realista para la aplicación. Un límite de expansión positivo no sustituye los límites
sobre el tamaño de la solicitud entrante, las solicitudes concurrentes o el formato dentro de los bytes
decodificados. Para un archivo tar comprimido con gzip, decodifique primero y luego llame al
[lector tar estricto](/es/docs/stdlib/archive#strict-complete-stream-reading) con su
propia política de recursos.

| Error | Significado |
|---|---|
| `CorruptInput(Text)` | Entramado no válido, truncamiento, suma de comprobación o datos comprimidos. |
| `OutputTooLarge { limit }` | Límite de salida no positivo o expansión que supera el presupuesto. |
| `UnsupportedAlgorithm(Algorithm)` | Error declarado para un algoritmo no disponible. |
| `BufferTooSmall { need, have }` | Error declarado por almacenamiento de salida fijo insuficiente. |
| `InvalidLevel { algo, level }` | Error declarado para un nivel de codificación no válido. |
| `DictionaryMismatch` | Un diccionario incompatible o no disponible. |
| `IoFailure(Text)` | Portador de error de E/S o desbordamiento de tamaño (p. ej., comprobaciones de tamaño en `Zstd.encode`). |

Las interfaces de zlib y LZ4 no aceptan ningún diccionario predefinido. Los flujos que declaran
uno fallan con `DictionaryMismatch`.

## Elegir un nivel de compresión {#choose-a-compression-level}

Para `Gzip.encode`, `Deflate.encode` y `Zlib.encode`, el nivel 0 almacena bloques
sin compresión. Los niveles del 1 al 9 establecen la profundidad de búsqueda para secuencias
repetidas. El codificador escribe bloques almacenados o de Huffman fijo. Un nivel fuera de rango
selecciona 6.

`Lz4.encode` escribe bloques independientes de hasta 64 KiB con sumas de comprobación de bloque y
de contenido. Los niveles del 1 al 12 controlan el esfuerzo de búsqueda. Otros valores seleccionan
el nivel 1. Use `Lz4.encode_raw` cuando el formato circundante ya suministre el
entramado y el lector espere un único bloque.

`Brotli.encode` acepta niveles del 0 al 11 y usa una ventana de 22 bits.
Niveles más altos permiten una tabla de búsqueda mayor y coincidencias más cortas. Un nivel
fuera de rango selecciona 4. Use
`Brotli.encode_with(input, level, window_bits, out)` para ajustar la ventana
entre 10 y 24 bits. Otros ajustes de ventana seleccionan 22.

`Zstd.encode` usa bloques sin procesar, rachas de un byte repetido y coincidencias contra
bytes anteriores. Escribe como máximo una coincidencia por bloque comprimido. Los niveles 1–5
y 6–22 seleccionan dos tamaños de tabla de búsqueda. Los niveles negativos hasta −131072
seleccionan una tabla menor, con un paso de búsqueda limitado a 64 bytes. El nivel 0 y los
valores fuera de este rango seleccionan el nivel 3. El codificador omite la suma de comprobación
de contenido opcional. Los números de nivel no implican la misma relación de compresión que
otros codificadores.

## Estructura de módulos {#module-layout}

| Módulo | Tipos y operaciones |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Codificador y decodificador DEFLATE compartido con entramado gzip y zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` y `Brotli.decode`. |
| `core.compress.mod_zstd` | Marcos Zstandard, historial sin procesar y diccionarios entrenados. |
| `core.compress.mod_lz4` | Marcos LZ4 y bloques sin procesar. |

Las implementaciones de Verum usan CRC32 para gzip, Adler-32 para zlib, XXH32
para LZ4 y XXH64 para marcos Zstandard. Compruebe las dependencias de cada ejecutable nativo por separado.

## Selección de algoritmo {#algorithm-selection}

`Algorithm` contiene `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` e
`Identity`. `content_encoding()` devuelve un token HTTP;
`Algorithm.from_content_encoding(&Text)` analiza tokens sin distinguir mayúsculas de minúsculas y
devuelve `Maybe.None` para un token desconocido.

| Algoritmo | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

El auxiliar asigna el token ambiguo `deflate` a `Deflate` sin procesar. Cuando un
protocolo requiera entramado zlib, seleccione `Algorithm.Zlib` explícitamente.

## Protocolo y despacho {#protocol-and-dispatch}

`Codec` declara una constante asociada `ALGORITHM` además de los métodos `encode` y
`decode`. Codificar recibe un nivel; decodificar recibe un límite de salida. Ambos aceptan un
fragmento de bytes y una lista mutable de salida y devuelven el número de bytes añadidos
mediante `Result<Int, CompressError>`. Los tipos unitarios de códec integrados (`Gzip`,
`Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) exponen `ALGORITHM`, `encode` y `decode`
como elementos inherentes en lugar de bloques `implement Codec for ...`.

Pase un `Algorithm` a las funciones libres `encode` y `decode` para seleccionar un
códec en tiempo de ejecución. Con `Algorithm.Identity`, ambas funciones añaden los bytes de
entrada al destino existente. Decodificar requiere un límite positivo. Si la
entrada lo supera, haga coincidir `CompressError.OutputTooLarge { limit }` para leer
el límite suministrado. El destino conserva exactamente sus bytes anteriores.

## Véase también {#see-also}

- [Empaquetado de archivos](/es/docs/stdlib/archive) — entradas nombradas dentro de bytes decodificados.
- [Formatos de codificación](/es/docs/stdlib/encoding) — representación de datos, incluidos JSON y Base64.
- [Redes](/es/docs/stdlib/net) — integraciones HTTP y transporte.
- [Implementación del decodificador](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
