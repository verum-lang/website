---
sidebar_position: 10
title: id — identificadores únicos
description: "UUID, ULID, NanoID y Snowflake. No son primitivos del lenguaje: leen un reloj y extraen entropía."
locale: "es"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/es/docs/stdlib/id"
---

# `core.id` — identificadores únicos {#core-id-unique-identifiers}

Generadores para identificadores que no deben colisionar.

Vivían en `core/base/` hasta que la ley de anillos de la biblioteca estándar midió la
consecuencia: `base` es el anillo 0, el vocabulario propio del lenguaje, y estos
módulos montan `core.time.system_time` (anillo 2). `core.base.snowflake`
afirmaba que un ID Snowflake es un primitivo del LENGUAJE,
junto a `Maybe` y `Result`. No lo es: es una marca de tiempo, un identificador de
máquina y un número de secuencia.

| módulo | forma |
|---|---|
| `core.id.uuid` | UUID según RFC 9562 |
| `core.id.ulid` | ordenable lexicográficamente, con prefijo de marca de tiempo (Crockford base32) |
| `core.id.nanoid` | corto, seguro para URL, solo entropía — 21 caracteres, 126 bits |
| `core.id.snowflake` | 64 bits: marca de tiempo + máquina + secuencia |

## Alfabetos de NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` acepta un slice de bytes UTF-8 con hasta 256 símbolos. Cada símbolo muestreado es un escalar Unicode completo. Con el alfabeto `é` y una longitud solicitada de cuatro, el resultado es `éééé`. Un alfabeto mal formado o demasiado grande provoca un panic antes de que el generador solicite entropía. Un alfabeto vacío o una longitud solicitada no positiva devuelve texto vacío.

## Formato de texto ULID {#ulid-text-format}

`Ulid.parse` y `parse` leen los mismos 26 dígitos en Crockford Base32. Ambos aceptan entrada en minúsculas y los alias I y L para 1 y O para 0. El primer dígito debe decodificarse entre 0 y 7. Un valor mayor devuelve `UlidError.Overflow`. El formateador emite dígitos en mayúsculas con la marca de tiempo seguida de los diez bytes de entropía en orden de red. [Especificación ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` implementa `Clone`, `Eq` y `Ord`. La comparación examina lexicográficamente los 16 bytes en orden de red. Por ejemplo, `7fffffff-ffff-ffff-ffff-ffffffffffff` se ordena antes que `80000000-0000-0000-0000-000000000000`. El mismo orden se aplica cuando los UUID identifican fuentes en un conjunto MySQL GTID.

## Un identificador no es un secreto {#an-identifier-is-not-a-secret}

Los cuatro extraen entropía de [`core.random.secure`](/es/docs/stdlib/random), por lo que la
entropía es sólida. Esa es una propiedad del GENERADOR, no del
formato: `ulid` y `snowflake` incrustan una marca de tiempo por diseño y revelan
su momento de creación a cualquiera que posea uno. Si necesitas un valor que un
observador no pueda correlacionar, `nanoid` no contiene estructura — o extrae los
bytes tú mismo.

Ninguno de estos es un hash. Para direccionamiento por contenido, consulta
[`core.hash.crypto`](/es/docs/stdlib/hash); para una etiqueta con clave, consulta
[`core.mac`](/es/docs/stdlib/mac).

## Estado por módulo {#per-module-status}

| archivo | estado | detalle |
|---|---|---|
| `uuid.vr`            | **parcial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` y `Uuid.from_bytes` son estables. |
| `ulid.vr` | **parcial** | `Ulid.new()`, `Ulid.now()` y `generate()` leen el reloj del sistema y diez bytes de entropía del sistema operativo. Un fallo de entropía detiene la generación. El intérprete soporta generación, formateo, análisis sintáctico y construcción explícita a partir de partes. La compilación nativa del argumento de arreglo fijo en `Ulid.from_parts` requiere soporte para el almacenamiento de su argumento. [Pruebas de conformidad ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **parcial** | Las [pruebas de NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) cubren el alfabeto seguro para URL y la longitud predeterminados. El generador personalizado comprueba su alfabeto UTF-8 y muestrea un carácter por posición de salida. |
| `snowflake.vr`       | **parcial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — las suites unitarias, de propiedades, de integración y de regresión están en verde bajo el intérprete. La superficie de datos está completamente cubierta: validación de `Snowflake.new`, las constantes de diseño, las variantes de `SnowflakeError` y su igualdad, la identidad de análisis-luego-construcción, la construcción de `SnowflakeParts` y los accesores. |
