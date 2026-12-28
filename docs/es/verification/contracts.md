---
sidebar_position: 4
title: Contratos
description: "Documentación de Verum: Contratos."
locale: "es"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/es/docs/verification/contracts"
---

# Contratos {#contracts}

Los contratos adjuntan precondiciones, postcondiciones e invariantes a
funciones y bucles. Son el puente entre «creo que esto se cumple»
y «el compilador demostró que esto se cumple».

:::note{title="verum check no ejecuta la pasada de obligaciones SMT"}
`verum check` realiza la comprobación de tipos y, para aquello que no puede resolver
estáticamente, recurre a una aserción en tiempo de ejecución — no invoca
al solucionador, por lo que no puede informar ningún fallo de contrato.
`verum verify` es el punto de entrada dedicado que descarga las obligaciones de
`requires`/`ensures`/refinamiento mediante SMT y puede fallar
en ellas. Si intentas observar una violación de contrato y `verum
check` no informa nada, es el comportamiento esperado — usa `verum verify`.
:::

## Elegir una forma de contrato {#choosing-a-contract-form}

| Forma | Adjunta a | Mejor uso |
|---|---|---|
| Tipo de refinamiento (`Int { self != 0 }`) | Definición de tipo o parámetro | Invariantes que acompañan al valor allá donde se pase o almacene |
| `requires` | Firma de función | Precondiciones que relacionan múltiples argumentos (p. ej. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Firma de función | Postcondiciones sobre `result` y relaciones con las entradas |
| `old(expr)` | Dentro de `ensures` | Relacionar el estado posterior mutado con el estado previo a la llamada (p. ej. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Bucles `while` / `for` y recursión | Propiedades inductivas de bucle y medidas de terminación bien fundadas |

## Inicio rápido — verificación superada frente a contraejemplo {#quick-start}

Escribe una función con una precondición y una postcondición, y luego ejecuta
`verum verify` para que el solucionador SMT demuestre (o refute) la obligación:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Al ejecutar `verum verify` se descarga la postcondición para todas las entradas
que satisfacen `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Si rompes la rama `else if` (`if x < 0 { 0 } else { x }`), el
solucionador produce un contraejemplo concreto en lugar de un error silencioso
en tiempo de ejecución:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Comprobación de contrato ejecutable {#runnable-contract-check}

Ejecuta una función protegida por cláusulas `requires` y `ensures` que el verificador comprueba antes de la ejecución:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Sintaxis de cláusulas de un vistazo {#clause-syntax-at-a-glance}

Verum acepta cláusulas de contrato en dos formas equivalentes.

**Forma simple** — cada palabra clave de cláusula introduce uno o más
predicados separados por comas (`requires_clause` / `ensures_clause` en
`grammar/verum.ebnf`). Repetir la palabra clave en su propia línea es la
convención usada en toda la stdlib y en las especificaciones de conformidad de VCS
bajo `vcs/specs/L1-core/proof/contracts/`:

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

Las listas separadas por comas en una única cláusula `requires` o `ensures`
(p. ej. `requires pre1, pre2` o `ensures post1, post2`) se analizan mediante la
misma regla y se unen en conjunción de forma idéntica.

**Forma `where`** — aceptada para postcondiciones (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Ten en cuenta que `where requires` no se analiza sintácticamente: escribe
siempre las precondiciones con la palabra clave simple `requires` en la firma.

## `requires` — precondiciones {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Múltiples precondiciones pueden ya sea repetir la palabra clave `requires` o
separar los predicados con comas en una única cláusula `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Semánticamente, las cláusulas `requires` se asumen como hipótesis al verificar el
cuerpo de la función llamada y declaran la precondición esperada de los
llamadores.

:::note{title="Límite actual de aplicación en el lado del llamador"}
`verum verify` asume las cláusulas `requires` al comprobar el cuerpo de la
función llamada, pero la descarga en el lado del llamador de las cláusulas
`requires` en sitios de llamada arbitrarios aún no se impone de manera uniforme.
Cuando se requiera rechazo inmediato en el sitio de llamada, adjunta un tipo de
refinamiento directamente al parámetro (como `b: Int { self != 0 }`) o protege
la llamada explícitamente.
:::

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

Cada cláusula `ensures` acepta una o más expresiones booleanas separadas por
comas; repetir `ensures` une en conjunción todas las postcondiciones. `result`
se refiere al valor de retorno.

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
