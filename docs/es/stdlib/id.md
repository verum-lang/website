---
sidebar_position: 10
title: "id — identificadores únicos"
description: "Generadores, analizadores y guía de selección para UUID (v4 y v7), ULID, NanoID e identificadores Snowflake de 64 bits."
status: partial
status_detail: "Las suites de análisis, disposición, implementaciones de protocolos (Eq/Ord/Clone/Display/Debug) y generación de UUID, ULID, NanoID y Snowflake cuentan con cobertura parcial de intérprete en core-tests/base/{uuid,ulid,nanoid,snowflake} y en todas las suites de core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; la paridad AOT nativa sigue en seguimiento."
locale: "es"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/es/docs/stdlib/id"
---

# `core.id` — Identificadores únicos {#core-id-unique-identifiers}

`core.id` proporciona cuatro generadores de identificadores en **Ring 2 (data)**: UUID RFC 9562 (`uuid`), ULID Crockford Base32 (`ulid`), NanoID seguros para URL (`nanoid`) e IDs Snowflake de 64 bits (`snowflake`).

`core.id` **no tiene reexportaciones en la raíz** — importa siempre desde el submódulo específico (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` o `core.id.snowflake`).

## Elección de un formato de identificador {#choosing-an-identifier-format}

| Módulo | Tamaño | Texto canónico | Ordenado por tiempo | Fuente de entropía | Coordinación | Ideal para |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bits | 36 caracteres (`8-4-4-4-12` hex) | No | CSPRNG del SO (122 bits) | Ninguna | Interoperabilidad entre sistemas donde la hora de creación debe mantenerse oculta. |
| `core.id.uuid` (v7) | 128 bits | 36 caracteres (`8-4-4-4-12` hex) | Sí (ms + contador atómico de 12 bits) | CSPRNG del SO (62 bits) | Ninguna | Claves primarias de bases de datos relacionales (localidad en árbol B) e interoperabilidad RFC 9562. |
| `core.id.ulid` | 128 bits | 26 caracteres (Crockford Base32) | Sí (48 bits ms) | CSPRNG del SO (80 bits) | Ninguna | Claves compactas, seguras para URL, fáciles de copiar/pegar y ordenadas por tiempo. |
| `core.id.nanoid` | Configurable (~126 bits por defecto) | 21 caracteres (`A-Za-z0-9_-` por defecto) | No | CSPRNG del SO (muestreo por rechazo) | Ninguna | *Slugs* cortos de URL, tokens de recursos públicos, alfabetos personalizados. |
| `core.id.snowflake` | 64 bits | Entero de 64 bits sin signo | Sí (41 bits ms + 12 bits de secuencia) | **Ninguna** (reloj + trabajador + secuencia) | `worker_id` único (`0..=1023`) por nodo | Claves primarias enteras compactas de 8 bytes y claves de partición en flotas fragmentadas. |

## Inicio rápido {#quick-start}

Genera identificadores UUIDv7 monótonos conforme a RFC 9562 y realiza el recorrido completo de ida y vuelta de sus representaciones textuales canónicas junto con ULID deterministas en Crockford Base32:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` genera, formatea, analiza y ordena UUID de 128 bits. `Uuid` almacena dos mitades de 64 bits de forma privada e implementa `Clone`, `PartialEq`, `Eq`, `Ord` (lexicográfico a través de sus 16 bytes *big-endian* en orden de red), `Display` (hexadecimal canónico en minúsculas `8-4-4-4-12`) y `Debug`.

- **Versión 4 (`Uuid.new_v4` / `v4`):** 122 bits de entropía CSPRNG del SO más los bits de versión (`0b0100`) y variante (`0b10`) de RFC 9562.
- **Versión 7 (`Uuid.new_v7` / `v7`):** marca de tiempo Unix en milisegundos de 48 bits (desde `SystemTime.now()`), 4 bits de versión (`0b0111`), un **contador monotónico atómico de 12 bits a nivel de proceso** (`rand_a`, según RFC 9562 §6.2 Método 1), 2 bits de variante (`0b10`) y 62 bits aleatorios CSPRNG (`rand_b`). Los ID acuñados dentro del mismo milisegundo preservan el orden de emisión; si el reloj de pared retrocede, el milisegundo almacenado se mantiene fijo y avanza el contador hasta que el reloj lo alcance. Con >4.096 ID v7 dentro de un milisegundo, el generador vuelve a leer el reloj y espera al siguiente milisegundo en lugar de consumir bits de `rand_b`.

### Referencia de API de UUID {#uuid-api-reference}

| Elemento | Signatura | Descripción |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Genera un UUID v4 aleatorio usando `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Genera un UUID v7 ordenado por tiempo y monotónico dentro del milisegundo. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Devuelve el UUID nulo todo ceros (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Devuelve el UUID máximo todo unos (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Comprueba si los 128 bits son todos cero (`nil`) o todos uno (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Construye a partir de 16 bytes *big-endian*. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Analiza hexadecimal canónico de 36 caracteres con guiones (mayúsculas o minúsculas). Exige `-` en los desplazamientos de byte 8, 13, 18 y 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Extrae el cuarteto de versión de 4 bits (`0..=15`; `4` para v4, `7` para v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializa a 16 bytes *big-endian*. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formatea como hexadecimal canónico en minúsculas `8-4-4-4-12` con guiones. |
| `UuidError` | `{ position: Int, message: Text }` (campos privados) | Error de análisis que implementa `Display`, `Debug`, `PartialEq` y `Eq`. |

### Ejemplo de UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Ordenación lexicográfica de bytes: 0x7f... se ordena antes que 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

Un ULID empaqueta una marca de tiempo Unix en milisegundos de 48 bits seguida de 80 bits de aleatoriedad CSPRNG del SO en 128 bits, representados como 26 caracteres Crockford Base32 en mayúsculas (`0-9`, `A-Z` excluyendo `I`, `L`, `O`, `U`).

`Ulid.parse` y `parse` aceptan entrada Crockford Base32 sin distinguir mayúsculas/minúsculas y asignan los alias `I`/`L` a `1` y `O` a `0`. El dígito inicial debe decodificarse a `0..=7`; los valores `8..=31` superan los 128 bits y devuelven `UlidError.Overflow` conforme a la [especificación ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Referencia de API de ULID {#ulid-api-reference}

| Elemento | Signatura | Descripción |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Alfabeto canónico Crockford Base32 de 32 bytes. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Genera un ULID nuevo a partir de `SystemTime.now()` y 10 bytes CSPRNG del SO. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Decodifica una cadena Crockford Base32 de 26 caracteres. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Construye a partir de una marca de tiempo explícita de 48 bits y una carga útil aleatoria de 10 bytes. Entra en pánico si `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Constructor determinista para pruebas que coloca los 8 bytes *little-endian* de `rand_seed` en los primeros 8 bytes aleatorios (los 2 últimos bytes en cero). |
| `from_parts` *(función libre)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias de función libre para `Ulid.from_parts_seeded` (fija entradas negativas a `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Devuelve el ULID nulo todo ceros (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Devuelve `true` si y solo si los 128 bits son cero. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Construye a partir de 16 bytes *big-endian* (marca de tiempo de 6 bytes + aleatoriedad de 10 bytes). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializa a 16 bytes *big-endian*. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Extrae la marca de tiempo Unix en milisegundos de 48 bits. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formatea como 26 caracteres Crockford Base32 en mayúsculas (también utilizado por `Display`). |
| `UlidError` | `InvalidLength(Int)` o `InvalidCharacter(Byte)` o `Overflow` | Error de análisis que implementa `Display`, `Debug`, `PartialEq` y `Eq`. |

`Ulid` implementa `Clone`, `PartialEq`, `Eq`, `Ord` (orden lexicográfico *big-endian* de 128 bits coincidente con Crockford Base32), `Display` y `Debug`.

:::caution{title="Ulid.from_parts frente a la función libre from_parts"}
El método estático `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` recibe un arreglo aleatorio explícito de 10 bytes, mientras que la función libre `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` reenvía a `Ulid.from_parts_seeded`.
:::

### Ejemplo de ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Accesorio de prueba determinista mediante la función libre con semilla:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — IDs compactos seguros para URL {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` genera cadenas aleatorias cortas usando muestreo por rechazo sin sesgo con máscara de bits de potencia de dos sobre bytes CSPRNG del SO (`core.sys.common.random_bytes`). El alfabeto seguro para URL predeterminado de 21 caracteres (`A-Z`, `a-z`, `0-9`, `_`, `-`) proporciona 126 bits de entropía.

### Referencia de API de NanoID {#nanoid-api-reference}

| Elemento | Signatura | Descripción |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Longitud predeterminada (21 caracteres = 126 bits sobre 64 símbolos). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Alfabeto seguro para URL predeterminado (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias de referencia a `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Genera un ID seguro para URL de 21 caracteres. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Genera un ID seguro para URL de `n` caracteres. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Muestrea `n` escalares Unicode uniformemente de un `alphabet` UTF-8 de hasta 256 escalares (como máximo 1024 bytes sin procesar). |

**Reglas de validación del alfabeto:**

- Un `alphabet` vacío o `n <= 0` devuelve un `Text` vacío sin solicitar entropía.
- UTF-8 inválido, longitudes de bytes sin procesar por encima de `1024` o más de `256` escalares Unicode provocan un pánico antes de solicitar entropía.
- Cada posición muestreada emite un escalar Unicode completo; por ejemplo, `generate_with_alphabet("é".as_bytes(), 4)` devuelve `"éééé"`.

### Ejemplo de NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — IDs de 64 bits ordenados por tiempo {#core-id-snowflake-64-bit-time-ordered-ids}

Un ID Snowflake empaqueta tres campos sin signo en un entero positivo de 64 bits sin **ninguna entropía aleatoria**:

```text
bit 63      : 0 (siempre no negativo cuando se lee como Int64 con signo)
bits 62..22 : desplazamiento de 41 bits en milisegundos desde epoch_ms configurado (~69,7 años)
bits 21..12 : worker_id de 10 bits (0..=1023)
bits 11..0  : secuencia por milisegundo de 12 bits (0..=4095)
```

Si el reloj del sistema retrocede (`now_ms < last_ts_ms`), `next_id` devuelve `SnowflakeError.ClockRegressed(delta_ms)` en lugar de emitir un ID no monótono. Si el reloj del sistema es anterior a la época configurada (`now_ms < epoch_ms`), `next_id` devuelve `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Cuando se consumen las 4.096 ranuras de secuencia dentro de un milisegundo, `next_id` realiza espera activa hasta el siguiente pulso de milisegundo.

### Referencia de API de Snowflake {#snowflake-api-reference}

| Elemento | Signatura / Valor | Descripción |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Anchos en bits para los campos de ID de trabajador y secuencia. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Cotas superiores inclusivas para el ID de trabajador y la secuencia por ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Desplazamientos de bits dentro del ID de 64 bits. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Época predeterminada de Twitter (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construye un generador con una época personalizada; rechaza `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construye usando `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Emite el siguiente ID de 64 bits estrictamente creciente. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Lee el ID de trabajador o época vinculado al generador. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Descompone un ID de 64 bits en marca de tiempo, ID de trabajador y secuencia. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Vista decodificada de solo lectura (campos privados; implementa `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` o `ClockRegressed(UInt64)` o `ClockBeforeEpoch(UInt64)` | Tipo de error que implementa `Display`, `Debug`, `PartialEq` y `Eq`. |

### Ejemplo de Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Frontera de seguridad: un identificador no es un secreto {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Fuentes de entropía y fuga de información"}
- `uuid`, `ulid` y `nanoid` extraen sus bytes aleatorios directamente del CSPRNG del SO mediante `core.sys.common.random_bytes` y **entran en pánico** si la entropía del kernel no está disponible, en lugar de emitir identificadores con entropía cero.
- `snowflake` extrae **cero entropía aleatoria** — su salida queda completamente determinada por la hora del reloj de pared, el ID de trabajador y el número de secuencia.
- `uuid` v7, `ulid` y `snowflake` incrustan marcas de tiempo de creación por diseño; cualquiera que posea uno puede leer cuándo se emitió (y en `snowflake`, inferir la topología de trabajadores y la tasa de emisión).
- No uses ningún formato de `core.id` como clave criptográfica, MAC o secreto de restablecimiento de contraseña. Usa [`core.random.secure`](/es/docs/stdlib/random) para material secreto, [`core.hash`](/es/docs/stdlib/hash) para direccionamiento por contenido y [`core.mac`](/es/docs/stdlib/mac) para etiquetas autenticadas.
:::

## Estado por módulo {#per-module-status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) y [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, ordenación y generación v4/v7 cubiertas bajo el intérprete. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) y [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — el intérprete cubre generación, formateo, análisis, `nil`/`from_bytes`/`to_bytes` y `Clone`/`Eq`/`Ord`/`Display`/`Debug`; la paridad AOT nativa para argumentos de arreglo fijo sigue en seguimiento. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — cubre el alfabeto seguro para URL predeterminado, longitud personalizada y validación de alfabeto UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — las suites unitarias, de propiedades, de integración y de regresión cubren la validación de `Snowflake.new`, constantes de disposición, `SnowflakeError`, identidad análisis/construcción y accesores de `SnowflakeParts`. |

## Véase también {#see-also}

- [`core.random`](/es/docs/stdlib/random) — bytes CSPRNG del SO (`secure`) frente a PRNG reproducibles (`deterministic`).
- [`core.hash`](/es/docs/stdlib/hash) — hashing criptográfico y rápido para direccionamiento por contenido.
- [`core.mac`](/es/docs/stdlib/mac) — códigos de autenticación de mensajes con clave.
- [`core.time`](/es/docs/stdlib/time) — `SystemTime` de reloj de pared e `Instant` monótono.
