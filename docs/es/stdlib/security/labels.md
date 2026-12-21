---
sidebar_position: 12
title: "labels — etiquetas de clasificación en tiempo de ejecución"
description: "Valores de etiqueta, comparaciones explícitas de flujo y la API del envoltorio Labeled."
locale: "es"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/es/docs/stdlib/security/labels"
---

# `core.security.labels` — etiquetas de clasificación en tiempo de ejecución {#core-security-labels-runtime-classification-tags}

`core.security.labels` empareja valores con etiquetas de clasificación y proporciona
funciones para comparar y combinar dichas etiquetas. Una etiqueta es un valor en
tiempo de ejecución: `Labeled<Text>` con `Secret` y `Labeled<Text>` con
`Public` tienen el mismo tipo. El envoltorio no impide automáticamente que
la información llegue a un registro (log), una respuesta u otra salida.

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

La función compara etiquetas; el llamador decide cómo usar su respuesta.
Por ejemplo, la comparación de `Secret` a `Public` devuelve `false`,
mientras que la comparación inversa devuelve `true`.

Una etiqueta personalizada fluye únicamente hacia una etiqueta personalizada con el mismo nombre. No
fluye hacia ni desde ninguna etiqueta canónica, incluidas `Public` y `TopSecret`.
El módulo no tiene una API para declarar relaciones de ordenamiento adicionales.
Si su aplicación necesita un ordenamiento diferente, debe implementar y
aplicar esa política por separado.

## El envoltorio `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` almacena un `label: Label` y un `value: T`. Ambos campos son
privados en su declaración. La API pública proporciona la fábrica `labeled`
y `combine`; no proporciona accesores de campo, método de extracción
ni función `map`. El código externo debe usar las operaciones exportadas
en lugar de construir el registro o leer sus campos directamente.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` adjunta la etiqueta proporcionada sin validar cómo se obtuvo
el valor. `combine` llama a `op` con los dos valores sin envolver y luego devuelve su
resultado con las etiquetas combinadas mediante `join`. La función de retorno (*callback*) devuelve `T`, por lo que
`combine` no es una conversión general de `Labeled<T>` a `Labeled<U>`.

La función de retorno es una función ordinaria. La propagación de etiquetas no
restringe sus efectos secundarios ni le impide exponer sus argumentos.
Revise el comportamiento de la función de retorno y las operaciones de salida dondequiera que la confidencialidad
importe; los campos privados por sí solos no establecen el control de flujo de
información.

## Comparación y combinación de etiquetas {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Entradas | Resultado de `join` |
|---|---|
| Dos etiquetas canónicas | La etiqueta superior en el ordenamiento canónico |
| Etiquetas personalizadas con el mismo nombre | Esa etiqueta personalizada |
| Etiquetas personalizadas diferentes, o una etiqueta personalizada y una canónica | `TopSecret` |

Para las etiquetas canónicas, `join` calcula la cota superior mínima (*least upper bound*). El
respaldo `TopSecret` para etiquetas personalizadas incomparables es solo un valor de
retorno: `flows_to` sigue rechazando un flujo de una etiqueta personalizada a
`TopSecret`. No trate este respaldo como prueba de que ambas entradas pueden
fluir hacia el resultado bajo una política personalizada.

## Uso de etiquetas en una aplicación {#using-labels-in-an-application}

Use `Label` y `flows_to` para decisiones explícitas de clasificación donde
su aplicación disponga de las etiquetas relevantes. Compruebe el resultado antes de la
operación cuya política desea hacer cumplir. Dado que el envoltorio no tiene una
API pública de inspección, no proporciona un adaptador general de registro
o serialización verificado a través de su interfaz pública.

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

Mantenga los secretos fuera de los registros y las respuestas públicas mediante el código
de aplicación que produce esas salidas. Crear un `Labeled<T>` no hace que
el registrador rastree su etiqueta, y un `Text` ordinario no se convierte en un
tipo restringido estáticamente por haber pasado por este envoltorio.

El módulo no proporciona ninguna operación `declassify(Labeled<T>)`, auditoría
automática de degradación de etiquetas ni comando `verum analyze --label-lattice`.
Las anotaciones de clasificación del compilador son un mecanismo separado; un
campo `Label` en tiempo de ejecución no las configura. Consulte las
[limitaciones de capacidades](/es/docs/stdlib/security/capabilities) antes de
confiar en anotaciones para autorizar una operación.

## Código fuente y orientación relacionada {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — declaraciones e implementaciones de las funciones anteriores.
- [Guía de seguridad](/es/docs/guides/security) — prácticas de seguridad en aplicaciones.
- [Regiones](/es/docs/stdlib/security/regions) — APIs y limitaciones de regiones de memoria.
