---
sidebar_position: 4
title: Contratos
description: "Documentación de Verum: Contratos."
locale: "es"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/es/docs/verification/contracts"
---

# Contratos {#contracts}

Los contratos adjuntan precondiciones, postcondiciones e invariantes a
funciones y bucles. Son el puente entre «creo que esto se cumple»
y «el compilador demostró que esto se cumple».

:::note{title="`verum check` no ejecuta la pasada de obligaciones SMT"}
`verum check` realiza la comprobación de tipos y, para aquello que no puede resolver
estáticamente, recurre a una aserción en tiempo de ejecución — no invoca
al solucionador, por lo que no puede informar ningún fallo de contrato.
`verum verify` es el punto de entrada dedicado que descarga las obligaciones de
`requires`/`ensures`/refinamiento mediante SMT y puede fallar
en ellas. Si intentas observar una violación de contrato y `verum
check` no informa nada, es el comportamiento esperado — usa `verum verify`.
:::

## Sintaxis de cláusulas de un vistazo {#clause-syntax-at-a-glance}

Verum acepta cláusulas de contrato en dos formas equivalentes.

**Forma simple** — cada palabra clave de cláusula aparece sola en su propia
línea de firma. Cada precondición lleva su propio `requires`; cada
postcondición lleva su propio `ensures`. Esta es la forma usada
en toda la stdlib y en las especificaciones de conformidad de VCS bajo
`vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**Forma `where`** — aceptada para firmas de una sola línea con un único
`ensures`:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Dos detalles que el compilador impone actualmente:

1. `where requires` no se analiza sintácticamente — usa la palabra clave simple
   `requires` en su propia línea de firma.
2. Cada precondición / postcondición requiere su propia palabra clave;
   unirlas con comas en una sola línea (p. ej. `requires a, b, c` o
   `ensures x, y`) falla en el análisis sintáctico. Repite la palabra clave por cláusula.

## `requires` — precondiciones {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Múltiples precondiciones: repite la palabra clave `requires` (sin
unión por comas en una sola línea).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Todo llamador debe establecer la conjunción de todas las cláusulas `requires`
— esa es la afirmación que hace esta sección, y actualmente no
se cumple según las pruebas realizadas. `fn divide(a: Int, b: Int) -> Int requires
b != 0 { a / b }` llamada con un argumento literal `0` se comprobó
directamente con `verum verify`: tanto `divide` como su llamador informaron
`Proved`, no un fallo. **La transcripción que estaba aquí ha sido
eliminada en lugar de corregida** — nunca coincidió en formato con la salida real
de `verum verify` (un informe por función con un contraejemplo sin
procesar, no un bloque `error[...]` anclado al código fuente), y dado que
la afirmación en sí no se reproduce, mostrar una transcripción «corregida»
presentaría falsamente una comprobación exitosa como fallida. Si
el establecimiento de precondiciones del lado del llamador se exige siquiera es una cuestión
abierta, no una laguna de documentación.

Las precondiciones se componen naturalmente con los tipos de refinamiento. Lo anterior es
equivalente a:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Prefiere la forma de refinamiento cuando la precondición concierne a un único
parámetro; prefiere la cláusula `requires` cuando abarca varios
parámetros o referencia estado externo:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — postcondiciones {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Cada palabra clave `ensures` toma una expresión booleana; múltiples
cláusulas se unen en conjunción repitiendo la palabra clave. `result` se refiere
al valor de retorno.

## `invariant` y `decreases` en bucles {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** se cumple en la entrada y después de cada iteración.
- **`decreases`** es una medida bien fundada que decrece estrictamente
  en cada iteración — demuestra la terminación.

Sin un `decreases` explícito, el compilador intenta inferir uno a partir de
la forma del bucle (`while i < n` con `i += 1`). Cuando la inferencia falla,
debes proporcionarlo.

## `throw` y el marco de error {#throw-and-the-error-frame}

Una función con `throws(E)` se compromete a cumplir un contrato en sus casos de error:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` en contratos {#forall-exists-in-contracts}

Los cuantificadores acotados son ciudadanos de primera clase:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Los cuantificadores no acotados (`forall i: Int. ...`) están permitidos, pero pueden
degradar el rendimiento de la prueba; el solucionador a menudo necesitará disparadores.

## `old()` — referencia al estado previo {#old-referring-to-prior-state}

En postcondiciones de métodos que mutan, `old(self.field)` se refiere al
valor del campo a la entrada de la llamada:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Herencia de contratos {#contract-inheritance}

Un protocolo puede declarar contratos; las implementaciones deben satisfacerlos:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Cada `implement Stack<T> for X` está obligada a satisfacer los
contratos; el compilador emite una obligación por método por
implementación.

## Contratos como documentación {#contracts-as-documentation}

Los contratos que pasan la verificación sirven también como documentación. La herramienta
docgen (`verum doc`) los extrae en la referencia generada:

```verum
/// Transfiere `amount` de `from` a `to`, asumiendo que ambas cuentas
/// son distintas y `from` tiene saldo suficiente.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Lógica de separación (casos seleccionados) {#separation-logic-selected-cases}

Las aserciones de separación expresan la propiedad exacta de celdas del montículo y
composición disjunta. La API SMT explícita es
`verum_smt::separation_logic::SepLogicEncoder`. Comprueba implicaciones
entre aserciones; por sí sola no demuestra los accesos a memoria de un cuerpo de
función ni proporciona un certificado reproducible por el núcleo. Las llamadas en código fuente
conservan sus significados declarados; el nombre de una función no selecciona semántica espacial.

El núcleo soportado cubre montículos vacíos, propiedad de singleton, conjunción
separadora y lógica escalar con alcance. Las particiones generales de arreglos y las disposiciones
recursivas no las establece este codificador. Consulta [Lógica de separación](./separation-logic.md)
para ver la semántica exacta, los casos no soportados y el límite de integración con el código fuente.

## Véase también {#see-also}

- **[Verificación gradual](/es/docs/verification/gradual-verification)** —
  cuándo se comprueba cada contrato.
- **[Reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — ampliación del vocabulario de contratos con predicados reflejados.
- **[Pruebas](/es/docs/verification/proofs)** — cuándo los contratos necesitan una
  descarga manual.
