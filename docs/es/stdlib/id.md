---
sidebar_position: 10
title: "id — identificadores únicos"
description: "UUID, ULID, NanoID y Snowflake. No son primitivas del lenguaje: leen un reloj y obtienen entropía."
status: partial
locale: "es"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/es/docs/stdlib/id"
---

# `core.id` — identificadores únicos {#core-id-unique-identifiers}

Generadores para identificadores que no deben colisionar.

Residieron en `core/base/` hasta que la ley de anillos de la stdlib midió la consecuencia: `base` es el anillo 0, el vocabulario propio del lenguaje, y estos módulos importan mediante `mount` `core.time.system_time` (anillo 2). `core.base.snowflake` afirmaba que un ID Snowflake es una primitiva del LENGUAJE, junto a `Maybe` y `Result`. No lo es: es una marca de tiempo, un identificador de máquina y un número de secuencia.

| módulo | forma |
|---|---|
| `core.id.uuid` | UUID según RFC 9562 |
| `core.id.ulid` | ordenable lexicográficamente, con prefijo de marca de tiempo (Crockford base32) |
| `core.id.nanoid` | corto, seguro para URL, solo entropía — 21 caracteres, 126 bits |
| `core.id.snowflake` | 64 bits: marca de tiempo + máquina + secuencia |

## Alfabetos de NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` acepta un segmento de bytes UTF-8 con hasta 256 símbolos. Cada símbolo muestreado es un escalar Unicode completo. Con el alfabeto `é` y una longitud solicitada de cuatro, el resultado es `éééé`. Un alfabeto malformado o demasiado grande provoca un pánico antes de que el generador solicite entropía. Un alfabeto vacío o una longitud solicitada no positiva devuelve texto vacío.

## Formato de texto de ULID {#ulid-text-format}

`Ulid.parse` y `parse` leen los mismos 26 dígitos Crockford Base32. Ambos aceptan entrada en minúsculas y los alias I y L para 1 y O para 0. El primer dígito debe decodificarse a un valor entre 0 y 7. Un valor mayor devuelve `UlidError.Overflow`. El formateador emite dígitos en mayúsculas con la marca de tiempo seguida de los diez bytes de entropía en orden de red. [Especificación ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Ordenamiento de UUID {#uuid-ordering}

`Uuid` implementa `Clone`, `Eq` y `Ord`. La comparación examina lexicográficamente los 16 bytes en orden de red. Por ejemplo, `7fffffff-ffff-ffff-ffff-ffffffffffff` se ordena antes que `80000000-0000-0000-0000-000000000000`. El mismo orden se aplica cuando los UUID identifican orígenes en un conjunto GTID de MySQL.

## Decodificación de Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` decodifica un identificador Snowflake de 64 bits en un valor `SnowflakeParts` cuyos campos son privados. El código llamador inspecciona los componentes decodificados mediante los descriptores de acceso públicos de solo lectura `parts.timestamp_ms()`, `parts.worker_id()` y `parts.sequence()`; la lectura o modificación directa de los campos falla la comprobación de visibilidad (`E202`). `SnowflakeParts` implementa `PartialEq`, `Eq` y `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Un identificador no es un secreto {#an-identifier-is-not-a-secret}

Los cuatro obtienen datos de [`core.random.secure`](/es/docs/stdlib/random), por lo que la entropía es sólida. Esa es una propiedad del GENERADOR, no del formato: `ulid` y `snowflake` incrustan una marca de tiempo por diseño y revelan su momento de creación a cualquiera que posea uno. Si necesitas un valor que un observador no pueda correlacionar, `nanoid` no transporta estructura, o bien obtén los bytes tú mismo.

Ninguno de estos es un hash. Para direccionamiento por contenido consulta [`core.hash.crypto`](/es/docs/stdlib/hash); para una etiqueta con clave consulta [`core.mac`](/es/docs/stdlib/mac).

## Estado por módulo {#per-module-status}

| archivo | estado | detalle |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` y `Uuid.from_bytes` son estables. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` y `generate()` leen el reloj del sistema y diez bytes de entropía del sistema operativo. Un fallo de entropía detiene la generación. El intérprete admite generación, formateo, análisis y construcción explícita a partir de partes. La compilación nativa del argumento de arreglo fijo en `Ulid.from_parts` requiere soporte para el almacenamiento de su argumento. [Pruebas de conformidad ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | Las [pruebas de NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) cubren el alfabeto seguro para URL y la longitud predeterminados. El generador personalizado comprueba su alfabeto UTF-8 y muestrea un carácter por cada posición de salida. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — los conjuntos de pruebas unitarias, de propiedades, de integración y de regresión pasan tanto en el intérprete como en AOT nativo. El comportamiento cubierto incluye la validación de `Snowflake.new`, las constantes de disposición, las variantes de `SnowflakeError` y su igualdad, la identidad analizar-y-construir, y los descriptores de acceso de solo lectura e igualdad de `SnowflakeParts`. |
