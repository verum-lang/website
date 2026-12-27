---
sidebar_position: 7
title: Implementaciones de protocolos derivadas
description: "Genera implementaciones verificadas de Clone, igualdad, hashing, ordenamiento, valores predeterminados y filas de base de datos tipadas a partir de los campos de un tipo en Verum."
locale: "es"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/es/docs/language/meta/derives"
---

# Implementaciones de protocolos derivadas {#derived-protocol-implementations}

Usa `@derive` cuando el comportamiento de un tipo se deduce directamente de sus
campos almacenados. El compilador genera bloques `implement` ordinarios que pasan
por el verificador de tipos habitual, por lo que los llamadores genéricos pueden
exigir esas restricciones de protocolo en sus signaturas.

| Atributo | Objetivo | Comportamiento |
| --- | --- | --- |
| `@derive(Clone)` | Tipo registro nominal o tipo suma | Reconstruye el registro o la variante activa a partir de sus campos. |
| `@clone(copy)` | Campo con nombre de un tipo que deriva `Clone` | Copia directamente el valor almacenado. Requiere `Copy` en su portador y preserva el refinamiento declarado del campo. |
| `@derive(PartialEq)` | Tipo registro nominal o tipo suma | Compara los campos correspondientes mediante su operación de igualdad declarada. Variantes distintas se comparan como desiguales. |
| `@derive(Eq)` | Tipo registro nominal o tipo suma | Genera comparación estructural y exige igualdad reflexiva (`Eq`) para sus componentes. |
| `@derive(Hash)` | Tipo registro nominal o tipo suma | Calcula el hash de los campos en orden de declaración. Un tipo suma también incluye en el hash el discriminador de su variante activa. |
| `@derive(Ord)` | Registro de proyecto no vacío | Genera comparación lexicográfica en orden de declaración. La biblioteca estándar proporciona `PartialOrd` mediante su implementación general para `Ord`. |
| `@derive(Default)` | Registro de proyecto no vacío | Construye el registro invocando `Default.default()` para el tipo de cada campo. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Registro de fila de base de datos | Genera implementaciones de decodificación tipada de filas SQL para filas de resultados de PostgreSQL/SQLite o MySQL. |

## Inicio rápido {#quick-start}

Deriva `Clone`, `PartialEq` y `Eq` sobre un registro genérico, combina `@clone(copy)`
con un campo refinado y pasa el registro a un llamador genérico restringido por
`T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

El método generado toma prestado el origen. Para cada campo ordinario invoca la
implementación de `Clone` del tipo exacto almacenado. Una implementación
personalizada puede asignar memoria, compartir almacenamiento o calcular un
valor nuevo; el contenedor hereda esas decisiones. Un tipo suma preserva su
discriminador y visita únicamente la carga útil de la variante seleccionada.

Un campo con nombre puede solicitar explícitamente una copia de valor exacta
mediante `@clone(copy)`. El portador del campo debe implementar `Copy`. Para un
campo refinado, el compilador lee el valor original con su tipo completo
declarado, preservando su predicado. Llamar al `clone` de un portador arbitrario
no ofrecería esa garantía.

En `Sample<T>` arriba, `sequence` se copia sin cambios y `value` usa su propia
implementación de `Clone`. Un llamador con `Sample<T>` debe aportar evidencia
para `T: Clone`. Darle a un tipo un método inherente llamado `clone` solo
proporciona ese método; las restricciones de protocolo requieren una
implementación del protocolo.

Usa un bloque manual `implement Clone for T` cuando la copia dependa de un
invariante entre campos, o cuando un campo requiera una operación específica del
dominio para preservar su invariante. La implementación debe construir un valor
completo. Consulta el
[contrato de copia de valores](/es/docs/language/memory-model#copy-depth) para la
semántica de asignación y almacenamiento en propiedad.

## Igualdad y hashing {#equality-and-hashing}

Usa `PartialEq` para una relación que admita valores no reflexivos (como `NaN` de
punto flotante). Elige `Eq` solo cuando cada componente almacenado admita
igualdad reflexiva.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Cuando definas igualdad o hashing manualmente para una clave, asegúrate de que
las claves iguales entreguen datos idénticos al hasher (`a == b` implica entradas
de hash idénticas). Para un tipo suma derivado, el discriminante de la variante
activa contribuye tanto a la igualdad como al hashing, por lo que las variantes
distintas nunca colisionan por accidente.

## Ordenamiento y valores predeterminados {#ordering-and-defaults}

En compilaciones de proyecto, el compilador genera `Ord` y `Default` para
registros no vacíos:

- `Ord` derivado encadena `self.<field>.cmp(&other.<field>)` con `Ordering.then`
  en orden de declaración. Dado que el orden de los campos define la prioridad de
  ordenación, coloca primero la clave de comparación más significativa. La
  biblioteca estándar proporciona `PartialOrd` mediante su implementación general
  `implement<T: Ord> PartialOrd for T`.
- `Default` derivado construye el registro llamando a `<FieldType>.default()`
  para cada campo.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Elección entre implementaciones derivadas y manuales {#choosing-derived-vs-manual}

| Situación | Enfoque recomendado |
| --- | --- |
| Cada campo participa por igual en la clonación, la igualdad, el hashing o el ordenamiento | Usa `@derive(...)` para evitar código repetitivo y mantenerte sincronizado a medida que cambian los campos. |
| Un tipo almacena metadatos derivados en caché (como un hash precalculado o una marca de tiempo) que no deben afectar a la igualdad | Escribe bloques manuales `implement PartialEq`, `Eq` y `Hash` para excluir los campos en caché de forma coherente. |
| Un registro tiene un refinamiento entre campos o un valor predeterminado canónico personalizado (como una capacidad o un puerto distinto de cero) | Escribe un bloque manual `implement Default` para que el valor predeterminado satisfaga cada invariante. |
| Un tipo necesita formato legible o de diagnóstico (`Display`, `Debug`) o serialización en formato de transmisión | Escribe bloques explícitos `implement Display` / `implement Debug` en lugar de depender de `@derive`. |

## Derivaciones no soportadas {#unsupported-derives}

Una solicitud `@derive(...)` no aplicada en el código fuente del proyecto
produce la advertencia `W0507`. Esto incluye nombres de derivación definidos por
el usuario y protocolos sin un generador de código fuente ordinario (como `Copy`,
`Debug`, `Display`, `Serialize`, `Deserialize` o `Builder`). Proporciona un
bloque explícito `implement Proto for T` para esos protocolos. Consulta el
[registro de atributos](/es/docs/reference/attribute-registry#derive) para ver
la tabla completa de derivaciones.

## Véase también {#see-also}

- [Protocolos](/es/docs/language/protocols) — escritura de implementaciones de protocolos manuales e implementaciones generales.
- [Modelo de memoria y profundidad de copia](/es/docs/language/memory-model#copy-depth) — reglas de asignación y copia de valores en almacenamiento en propiedad.
- [Registro de atributos](/es/docs/reference/attribute-registry#derive) — referencia completa del compilador para `@derive` y `@clone(copy)`.
