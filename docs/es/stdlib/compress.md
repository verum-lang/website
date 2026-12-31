---
sidebar_position: 35
title: "core.compress — códecs de compresión"
description: "Códecs en Verum puro para Gzip, DEFLATE sin procesar, zlib, Brotli, Zstd (con diccionarios) y LZ4 con decodificación acotada, protección contra bombas de descompresión y despacho de algoritmos en tiempo de ejecución."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan para mod_gzip, mod_lz4, mod_brotli y mod_zstd (stable) y cubren la superficie de despacho de nivel superior Algorithm y CompressError en core-tests/compress/mod (partial); la paridad nativa AOT completa sigue bajo seguimiento."
locale: "es"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/es/docs/stdlib/compress"
---

# `core.compress` — Códecs de compresión {#core-compress-compression-codecs}

`core.compress` proporciona codificadores de una sola pasada y decodificadores
acotados en Verum puro en el **Anillo 5 (`domain`)**, cubriendo **Gzip**
(RFC 1952), **DEFLATE sin procesar** (RFC 1951), **zlib** (RFC 1950),
**Brotli** (RFC 7932), **Zstandard** (RFC 8878, incluidos diccionarios en crudo
y entrenados), **LZ4** (tramas y bloques en crudo) e **Identity** (paso directo
sin operación).

Cada decodificador exige un techo positivo explícito `max_output_bytes` para
frenar bombas de descompresión y almacena de forma transaccional los bytes
decodificados para que cualquier error deje intacto el búfer destino del
llamador.

## Elección de un códec de compresión {#choosing-a-compression-codec}

| Códec / API | Módulo | Ideal para | Notas |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Almacenamiento de propósito general, RPC y cargas útiles pequeñas repetidas | Alta relación de compresión y velocidad; admite diccionarios en crudo y entrenados (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Cachés ultrarrápidas, tramas WAL y canalizaciones en tiempo real | Entramado (`encode`/`decode` con XXH32) o bloques en crudo (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Recursos estáticos HTTP/web (`Content-Encoding: br`) | Máxima relación de compresión para texto/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP heredado (`gzip`), archivos `.tar.gz` e interoperabilidad universal | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 y DEFLATE sin procesar RFC 1951 |
| **Despacho dinámico** | `core.compress.Algorithm` | Negociación de cabeceras `Content-Encoding` en tiempo de ejecución | `Algorithm.from_content_encoding` + `encode`/`decode` de nivel superior (incluido `Identity`) |

## Inicio rápido {#quick-start}

### Decodificar un miembro gzip {#decode-a-gzip-member}

Este programa completo decodifica un miembro gzip fijo y verifica la salida
(ejecutar con `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un miembro gzip completo que contiene los bytes UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Despacho en tiempo de ejecución de `Content-Encoding` y diccionarios Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Tramas LZ4 frente a bloques sin procesar {#lz4-frames-vs-raw-blocks}

Use `Lz4.encode` / `Lz4.decode` para flujos entramados autodescriptivos con sumas
de verificación XXH32 de bloque y contenido, o `Lz4.encode_raw` / `Lz4.decode_raw`
cuando un contenedor envolvente ya proporcione entramado y comprobaciones de
integridad:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Elección de un códec {#choosing-a-codec}

| Códec | Comprobación de integridad | Diccionarios | Casos de uso habituales |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (más CRC-16 opcional de cabecera) | No | HTTP `Content-Encoding: gzip`, archivos `.tar.gz`, interoperabilidad portátil de herramientas. |
| `Deflate` | Ninguna | No | Flujos RFC 1951 sin procesar dentro de contenedores de nivel superior (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Rechazado (`DictionaryMismatch`) | Flujos `IDAT` de PNG y cargas útiles entramadas RFC 1950. |
| `Brotli` | Validación de flujo de bits | Diccionario estático integrado RFC 7932 | HTTP `Content-Encoding: br` para recursos HTML, CSS, JavaScript y JSON. |
| `Zstd` | XXH64 opcional (verificada al decodificar) | Prefijo de historial en crudo o diccionario entrenado RFC 8878 | Paquetes `.tar.zst`, cargas útiles RPC, páginas de base de datos, diccionarios para mensajes pequeños. |
| `Lz4` | XXH32 (modo entramado) / Ninguna (modo en crudo) | Rechazado (`DictionaryMismatch`) | Canalizaciones sensibles a la latencia, búferes IPC/RDMA, bloques de registro. |
| `Identity` | Ninguna | No | Respaldo de negociación en paso directo con la misma guarda `max_output_bytes`. |

## Disposición de módulos {#module-layout}

| Módulo | Exportaciones | Suma de verificación / entramado |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protocolo `Codec`, funciones libres `encode` y `decode`. | Despachador en tiempo de ejecución entre todos los códecs + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Códec DEFLATE compartido; CRC-32 + ISIZE para gzip, Adler-32 para zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Flujo de bits RFC 7932 + diccionario estático integrado. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Tramas RFC 8878, verificación de suma de contenido XXH64, diccionarios en crudo y entrenados. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Tramas estándar/saltables LZ4 (sumas XXH32 de bloque y contenido) + bloques en crudo. |

## `Algorithm` y negociación HTTP {#algorithm-and-http-negotiation}

`Algorithm` tiene siete variantes e implementa `Display`, `Debug`, `PartialEq` y `Eq`:

| Variante | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Notas |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Coincide con `"gzip"` (insensible a mayúsculas ASCII) | Contenedor RFC 1952 alrededor de DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Coincide con `"deflate"` | DEFLATE RFC 1951 sin envoltorio. |
| `Algorithm.Zlib` | `"deflate"` | *(seleccione `Algorithm.Zlib` explícitamente)* | Contenedor zlib RFC 1950; comparte token HTTP con `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Coincide con `"br"` | Códec denso RFC 7932 optimizado para texto. |
| `Algorithm.Zstd` | `"zstd"` | Coincide con `"zstd"` | Códec RFC 8878 con relación velocidad/compresión ajustable. |
| `Algorithm.Lz4` | `"lz4"` | Coincide con `"lz4"` | Códec de tramas/bloques de alta velocidad. |
| `Algorithm.Identity` | `"identity"` | Coincide con `"identity"` | Paso directo sin operación. |

Los tokens desconocidos devuelven `Maybe.None`. Como el token `"deflate"` de
HTTP es ambiguo, `from_content_encoding` lo asigna a `Algorithm.Deflate` sin
procesar; elija `Algorithm.Zlib` explícitamente cuando el par utilice
entramado zlib.

## Protocolo `Codec` frente a estructuras de códec unitarias {#codec-protocol-vs-unit-codec-structs}

`core.compress` define un protocolo `Codec` de una sola pasada junto con funciones libres de despacho en tiempo de ejecución:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Métodos inherentes en las estructuras unitarias integradas de códec"}
Los tipos unitarios integrados de códec (`Gzip`, `Deflate`, `Zlib`, `Brotli`,
`Zstd`, `Lz4`) exponen `ALGORITHM`, `encode`, `decode` y extensiones específicas
de cada códec como elementos inherentes en lugar de bloques
`implement Codec for ...`. Llámelos directamente (como `Gzip.encode(...)`)
cuando el algoritmo se conozca estáticamente, o use
`core.compress.encode(algo, ...)` y `core.compress.decode(algo, ...)` para
despacho en tiempo de ejecución.
:::

## Métodos de códec y niveles de compresión {#codec-methods-and-compression-levels}

Todos los codificadores devuelven `Result<Int, CompressError>` con el número de
bytes añadidos a `out`. Todos los decodificadores aceptan `input: &[Byte]`, un
`max_output_bytes: Int` positivo y `out: &mut List<Byte>`, devolviendo el conteo
de bytes decodificados añadidos.

| Códec | Métodos | Niveles (predeterminado / respaldo fuera de rango) | Comportamiento de decodificación |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` almacenado, `1..=9` profundidad de búsqueda (predeterminado y respaldo `6`). | `decode` lee 1 o más miembros gzip completos consecutivos; `decode_single` acepta exactamente un miembro. Valida CRC16 de cabecera (si está presente), CRC-32 de carga útil e ISIZE. Rechaza bytes finales incluido relleno de ceros. |
| `Deflate` | `encode`, `decode` | `0` almacenado, `1..=9` profundidad de búsqueda (predeterminado y respaldo `6`). | Decodifica un flujo DEFLATE sin procesar completo (bloques almacenados, Huffman fijo y Huffman dinámico); rechaza bytes finales. |
| `Zlib` | `encode`, `decode` | `0` almacenado, `1..=9` profundidad de búsqueda (predeterminado y respaldo `6`). | Decodifica un flujo zlib validando los bits de comprobación CMF/FLG y el cierre Adler-32. Los flujos con diccionario preestablecido fallan con `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (predeterminado y respaldo `4`); `window_bits` `10..=24` (predeterminado y respaldo `22`). | Decodifica un flujo RFC 7932 completo usando el diccionario estático integrado; rechaza bits de relleno finales distintos de cero y bytes finales. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` y niveles rápidos negativos `-131072..=-1` (predeterminado, `0` y respaldo `3`). | Decodifica tramas estándar y saltables concatenadas, verificando el tamaño de contenido declarado y la suma XXH64 cuando está presente. El codificador escribe como máximo una coincidencia por bloque comprimido y omite la suma opcional. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (predeterminado y respaldo `1`). | `encode` escribe bloques independientes de 64 KiB con sumas XXH32 de bloque y contenido. `decode` lee tramas estándar y saltables (incluidos bloques dependientes); los IDs de diccionario preestablecido fallan con `DictionaryMismatch`. `encode_raw`/`decode_raw` operan sobre un único bloque sin entramado. |

### Diccionarios de Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` y
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` aceptan tanto un
[diccionario RFC 8878 entrenado](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(con número mágico `0xec30a437`, un ID de diccionario distinto de cero, tablas
de entropía y desplazamientos repetidos) como un prefijo de historial en crudo:

- Los diccionarios entrenados incrustan su ID en la cabecera de la trama; un ID ausente o que no coincida produce `CompressError.DictionaryMismatch`.
- Los prefijos en crudo no llevan ID; los llamadores deben suministrar exactamente la misma porción de bytes tanto al codificar como al decodificar.

## Protección contra bombas de descompresión y semántica transaccional {#decompression-bomb-protection-and-transactional-semantics}

Cada decodificador hace cumplir tres invariantes de seguridad:

1. **Límite positivo obligatorio:** `max_output_bytes <= 0` falla de inmediato con `CompressError.OutputTooLarge { limit: max_output_bytes }`. El límite acota el total de bytes añadidos entre todos los miembros o tramas concatenadas.
2. **Salida transaccional:** Los decodificadores acumulan los bytes decodificados en un búfer interno y los añaden a `out` únicamente cuando superan todas las comprobaciones de entramado, sumas de verificación y ausencia de bytes finales. Cualquier fallo —incluso en un segundo miembro después de haber completado otro anterior— deja intactos los bytes previos de `out`.
3. **Historial aislado:** Los bytes ya presentes en `out` antes de la llamada nunca son visibles para las referencias hacia atrás LZ77.

:::caution{title="Presupuesto de memoria y límites por capas"}
Dado que los decodificadores acumulan la salida decodificada antes de añadirla a
`out`, el pico de memoria durante la decodificación alcanza hasta el doble del
tamaño de la carga útil decodificada. Acote siempre el tamaño de entrada
comprimida antes de decodificar, elija un `max_output_bytes` realista y —para
archivos comprimidos como `.tar.gz`— continúe la descompresión con el
[lector estricto de tar](/es/docs/stdlib/archive#strict-complete-stream-reading)
y sus propios límites `TarReadLimits`. Las sumas de verificación (CRC-32,
Adler-32, XXH32, XXH64) solo detectan corrupción; no autentican a un remitente no
confiable.
:::

## Taxonomía de errores {#error-taxonomy}

`CompressError` implementa `Display`, `Debug`, `PartialEq` y `Eq`:

| Variante | Campos / carga útil públicos | Cuándo se devuelve |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Número mágico inválido, cabecera/árbol/retro-referencia inválida, truncamiento, discrepancia de suma de verificación, relleno distinto de cero o bytes finales. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, expansión que excede `max_output_bytes` o desbordamiento del tamaño de la lista de salida. |
| `DictionaryMismatch` | *(ninguno)* | ID de diccionario Zstd ausente o discordante, o bandera de diccionario preestablecido activada en un flujo zlib o LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Error declarado para un algoritmo no disponible. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Error declarado por almacenamiento de salida fijo insuficiente. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Error declarado para un nivel de codificador inválido. |
| `IoFailure` | `(Text)` | Error de E/S o desbordamiento de cota de tamaño (por ejemplo, comprobaciones de tamaño de `Zstd.encode`). |

## Limitaciones actuales {#current-limitations}

- **Diagnóstico de compilación nativa AOT para Brotli:** Bajo el intérprete, `Brotli` codifica y decodifica flujos de referencia limpiamente. Compilar `br_compressed` en `core/compress/mod_brotli.vr` mediante el backend LLVM puede informar `Unproven native array storage`; ejecute los proyectos afectados con `verum run --tier interpret`.
- **API en búfer de una sola pasada:** Todavía no se proporcionan adaptadores envoltorio en flujo `Read`/`Write`; los códecs operan sobre porciones completas en memoria y búferes `List<Byte>`.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — cobertura de tokens `Algorithm`, análisis insensible a mayúsculas y `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE sin procesar, gzip multimiembro, fallos CRC/ISIZE y zlib bajo el intérprete. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — bloques en crudo, flujos entramados, límites, desplazamientos corruptos y sumas XXH32 bajo el intérprete. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — transformaciones de diccionario estático, contextos de bloque, límites de decodificación y flujos malformados bajo el intérprete. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — sumas de verificación, diccionarios en crudo/entrenados, tramas concatenadas, decodificación Huffman/FSE y límites bajo el intérprete. |

## Véase también {#see-also}

- [`core.archive`](/es/docs/stdlib/archive) — empaquetado tar compuesto sobre `core.compress`.
- [`core.encoding`](/es/docs/stdlib/encoding) — códecs JSON, Base64, hexadecimal y varint.
- [`core.net`](/es/docs/stdlib/net) — integración en el transporte HTTP `Content-Encoding`.
