---
sidebar_position: 12
title: "labels — etiquetas de clasificación en tiempo de ejecución"
description: "Valores de etiqueta, comparaciones explícitas de flujo y la interfaz del envoltorio Labeled."
status: regression-only
status_detail: "Ring 5 (domain). core-tests/security/labels contiene cobertura de regresión en el intérprete sobre variantes de Label, construcción de Labeled, ordenamiento flows_to y join."
locale: "es"
canonicalId: "stdlib/security/labels"
canonicalSha256: "3d56713f3c7c8179"
slug: "/es/docs/stdlib/security/labels"
---

# `core.security.labels` — etiquetas de clasificación en tiempo de ejecución {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Etiquetas de clasificación de flujo de información en tiempo de ejecución**

`core.security.labels` empareja valores con etiquetas de clasificación y
proporciona funciones para comparar y combinar dichas etiquetas. Una etiqueta es
un valor en tiempo de ejecución: `Labeled<Text>` con `Secret` y `Labeled<Text>`
con `Public` tienen el mismo tipo. El envoltorio no impide automáticamente que la
información llegue a un registro (*log*), una respuesta u otra salida.

## Etiquetas y ordenamiento {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` devuelve un `Bool` según este ordenamiento canónico:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

La función compara etiquetas; quien llama decide cómo utilizar su respuesta. Por
ejemplo, la comparación de `Secret` a `Public` devuelve `false`, mientras que la
comparación inversa devuelve `true`.

Una etiqueta personalizada fluye únicamente hacia una etiqueta personalizada con
el mismo nombre. No fluye hacia ni desde ninguna etiqueta canónica, incluidas
`Public` y `TopSecret`. El módulo no tiene ninguna API para declarar relaciones
de ordenamiento adicionales. Si su aplicación necesita un ordenamiento distinto,
debe implementar y aplicar esa política por separado.

## El envoltorio `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` expone dos campos públicos: `public label: Label` y
`public value: T` (y `Label.Custom` expone `public name: Text`).
Usa la fábrica `labeled` para construir valores etiquetados y `combine` para
propagar etiquetas a través de operaciones binarias; el código externo puede
inspeccionar `x.label` y `x.value` directamente cuando corresponda:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` adjunta la etiqueta suministrada sin validar cómo se obtuvo el valor.
`combine` invoca `op` con ambos valores sin procesar y luego devuelve su
resultado con las etiquetas combinadas mediante `join`. La función de retorno
devuelve `T`, por lo que `combine` no es una conversión general de `Labeled<T>`
a `Labeled<U>`.

La función de retorno es una función ordinaria. La propagación de etiquetas no
restringe sus efectos secundarios ni impide que exponga sus argumentos. Revise
el comportamiento de las funciones de retorno y las operaciones de salida donde
importe la confidencialidad; las etiquetas en tiempo de ejecución portan
metadatos explícitos de clasificación en lugar de confinamiento de flujo de
información en tiempo de compilación.

## Comparar y combinar etiquetas {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Entradas | Resultado de `join` |
|---|---|
| Dos etiquetas canónicas | La etiqueta superior en el ordenamiento canónico |
| Etiquetas personalizadas con el mismo nombre | Esa etiqueta personalizada |
| Etiquetas personalizadas distintas, o una personalizada y una canónica | `TopSecret` |

Para etiquetas canónicas, `join` calcula el supremo (*least upper bound*). El
respaldo `TopSecret` para etiquetas personalizadas incomparables es únicamente un
valor de retorno: `flows_to` sigue rechazando un flujo desde una etiqueta
personalizada hacia `TopSecret`. No trate este respaldo como prueba de que ambas
entradas puedan fluir hacia el resultado bajo una política personalizada.

## Uso de etiquetas en una aplicación {#using-labels-in-an-application}

Utilice `Label` y `flows_to` para decisiones explícitas de clasificación donde
su aplicación disponga de las etiquetas pertinentes. Compruebe el resultado antes
de la operación cuya política desea hacer cumplir. Dado que el envoltorio no
tiene una API pública de inspección, no proporciona un adaptador general de
registro o serialización verificada a través de su interfaz pública.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Mantenga los secretos fuera de los registros y de las respuestas públicas mediante
el código de aplicación que genera esas salidas. Crear un `Labeled<T>` no hace
que el registrador rastree su etiqueta, y un `Text` ordinario no se convierte en
un tipo restringido estáticamente por haber pasado por este envoltorio.

El módulo no proporciona ninguna operación `declassify(Labeled<T>)`, auditoría
automática de degradación de etiquetas ni comando `verum analyze --label-lattice`.
Las anotaciones de clasificación del compilador son un mecanismo separado; un
campo `Label` en tiempo de ejecución no las configura. Consulte las
[limitaciones de capacidades](/es/docs/stdlib/security/capabilities) antes de
depender de anotaciones para autorizar una operación.

## Código fuente y guía relacionada {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — declaraciones e implementaciones de las funciones anteriores.
- [Guía de seguridad](/es/docs/guides/security) — prácticas de seguridad en aplicaciones.
- [Regiones](/es/docs/stdlib/security/regions) — APIs y limitaciones de regiones de memoria.
