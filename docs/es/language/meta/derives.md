---
sidebar_position: 7
title: Implementaciones derivadas de protocolos
description: Genera implementaciones verificadas de Clone, igualdad y hashing a partir de los campos de un tipo de Verum.
locale: "es"
canonicalId: "language/meta/derives"
canonicalSha256: "a61f72da076bcdc5"
slug: "/es/docs/language/meta/derives"
---

# Implementaciones derivadas de protocolos {#derived-protocol-implementations}

Usa `@derive` cuando el comportamiento de un tipo se deduce de sus campos almacenados. El compilador genera implementaciones ordinarias de protocolos. Un llamador genérico puede exigir esas implementaciones en su firma.

| Atributo | Comportamiento |
| --- | --- |
| `@derive(Clone)` | Reconstruye el registro o la variante activa a partir de sus campos. |
| `@derive(PartialEq)` | Compara los campos correspondientes mediante su operación de igualdad declarada. Variantes distintas se comparan como desiguales. |
| `@derive(Eq)` | Genera la comparación estructural y exige igualdad reflexiva para sus componentes. |
| `@derive(Hash)` | Calcula el hash de los campos en orden de declaración. Un tipo suma también incluye en el hash el discriminador de su variante activa. |

## Clone {#clone}

El método generado toma prestado el origen. Para cada campo ordinario invoca la implementación de `Clone` del tipo almacenado exacto. Una implementación personalizada puede asignar memoria, compartir almacenamiento o calcular un valor nuevo. El contenedor hereda esas decisiones. Un tipo suma preserva su discriminador y visita únicamente la carga útil de la variante seleccionada.

Un campo con nombre puede solicitar explícitamente una copia exacta de valor con `@clone(copy)`. El portador del campo debe implementar `Copy`. Para un campo refinado, el compilador lee el valor original con su tipo declarado completo, preservando su predicado. Invocar el `clone` de un portador arbitrario no ofrecería tal garantía.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Aquí la secuencia se copia sin cambios y la carga útil utiliza su propia implementación de `Clone`. Un llamador con `Sample<T>` debe suministrar evidencia para `T: Clone`. Darle a un tipo un método inherente llamado `clone` solo proporciona ese método. Las restricciones de protocolo requieren una implementación de protocolo.

Usa un `implement Clone` manual cuando la copia dependa de una relación entre campos, o cuando un campo necesite una operación específica del dominio para preservar su invariante. La implementación debe construir un valor completo. El [contrato de copia de valores](/es/docs/language/memory-model#copy-depth) describe la asignación y el tratamiento del almacenamiento propio y las referencias.

## Igualdad y hashing {#equality-and-hashing}

Usa `PartialEq` para una relación que admita valores no reflexivos. Elige `Eq` solo cuando cada componente almacenado admita igualdad reflexiva. Un registro que contiene un campo de punto flotante, por ejemplo, no puede adquirir una prueba de reflexividad a partir de la forma de su registro.

Cuando definas igualdad o hashing manualmente para una clave, asegúrate de que dos claves iguales entreguen datos equivalentes al hasher. Para una suma derivada, la variante activa contribuye tanto a la igualdad como al hashing.

## Ordenamiento y valores predeterminados {#ordering-and-defaults}

El compilador del proyecto puede generar `Ord` y `Default` para registros no vacíos. El ordenamiento derivado compara los campos lexicográficamente en orden de declaración. Los valores predeterminados derivados invocan el constructor predeterminado de cada tipo de campo. La biblioteca estándar proporciona `PartialOrd` para los tipos que implementan `Ord`.

## Derivaciones no soportadas {#unsupported-derives}

Una derivación de proyecto no aplicada produce `W0507`. Esto incluye solicitudes de derivaciones definidas por el usuario y de serialización, visualización o constructores generados. Proporciona la implementación de protocolo requerida explícitamente. La [referencia de atributos](/es/docs/reference/attribute-registry#derive) enumera las formas disponibles.
