---
title: Patrones de refinamiento que realmente usarás
description: Modelado de dominio con tipos de refinamiento — los modismos habituales y sus compromisos.
locale: "es"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/es/docs/cookbook/refinements"
---

# Patrones de refinamiento {#refinement-patterns}

Los tipos de refinamiento asocian un predicado a un tipo: todo valor
del refinamiento debe satisfacer el predicado. El solucionador SMT
comprueba esto en tiempo de compilación; no hay coste en tiempo de
ejecución salvo que el refinamiento atraviese una frontera dinámica
(deserialización, FFI).

Para la gramática y los detalles formales, véase
[language/refinement-types](/es/docs/language/refinement-types). Esta
página es el menú de recetas.

## Cotas numéricas {#numeric-bounds}

```verum
type Positive<T: Numeric>  is T { self > T.zero() };
type NonZero<T: Numeric>   is T { self != T.zero() };
type NonNeg<T: Numeric>    is T { self >= T.zero() };
type Negative<T: Numeric>  is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

La aritmética preserva los refinamientos cuando el solucionador SMT
puede demostrarlo:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // sigue siendo positivo; el compilador lo verifica
}
```

Para operaciones que no preservan el predicado de forma evidente, el
compilador pide una demostración — normalmente un `@verify(formal)` o
un `ensures` explícito.

## Colecciones indexadas por longitud {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // el indexado es seguro — el refinamiento lo demuestra
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // división segura — len > 0
}
```

### Vectores indexados por longitud {#length-indexed-vectors}

Para vectores de tamaño estático, usa un tipo arreglo, no una lista
refinada:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // sin comprobación de longitud
}
```

`[Float; 3]` es un tipo distinto de `List<Float>`; la longitud está en
el tipo, no en un predicado.

## Invariantes estructurales {#structural-invariants}

```verum
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

Algunos de estos predicados (`is_sorted`, `is_unique`) no son nativos
de SMT — requieren reflexión; véase
[verification/refinement-reflection](/es/docs/verification/refinement-reflection).

## Texto validado por patrón {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

Los literales etiquetados `rx#` se validan en tiempo de compilación
(véase [language/tagged-literals](/es/docs/language/tagged-literals));
se sabe que la propia expresión regular está bien formada, y el
solucionador SMT razona sobre la pertenencia usando la teoría de
expresiones regulares.

## Refinamientos entre parámetros {#cross-parameter-refinements}

Cuando un parámetro restringe a otro:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` indica que «`hi` no debe ser menor que `lo`».
El refinamiento de retorno es el resultado acotado.

Para restricciones complejas entre parámetros, usa `requires`:

```verum
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

La obligación SMT en cada punto de llamada es `0 ≤ start ∧ start + len ≤ s.len()`;
si falla cualquiera de las dos, falla la compilación.

## Invariantes a nivel de registro {#record-level-invariants}

Un refinamiento sobre un tipo registro restringe el valor completo,
vinculando campos entre sí:

```verum
type BankAccount is {
    balance:       Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:         NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

El `where` final es un predicado sobre todo el registro: «si el saldo es
cero, debe haber una `last_activity` registrada» — el tipo de
invariante que solo puede enunciarse sobre múltiples campos.

### Refinamientos de tuplas {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // no negativo por refinamiento
}
```

## Invariantes que sobreviven a las operaciones {#invariants-that-survive-operations}

Usa `where ensures` en métodos mutantes para preservar los refinamientos:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

El solucionador SMT descarga la demostración: la inserción en
`partition_point` preserva el orden y la longitud aumenta en 1.

### Observación de solo lectura {#read-only-observation}

Los métodos que solo *observan* un valor refinado son gratuitos:

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
        self.last()                      // el último elemento es el máximo (está ordenado)
    }
}
```

## Refinamiento en resultados de funciones {#refinement-on-function-results}

Etiqueta el tipo de retorno:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

El refinamiento `{ self => u.email.is_some() }` sobre un retorno `Bool`
dice: «si el resultado es verdadero, se cumple `u.email.is_some()`». Es
útil para *predicados refinados* — devolver un indicador junto con un
invariante.

## Usar refinamientos que el solucionador ya comprende {#using-refinements-the-solver-already-understands}

A veces el predicado ya es nativo de SMT — aritmética, indexado,
cuantificadores acotados — y no necesita reflexión en absoluto:

```verum
type NonNegative is Float { self >= 0.0 };              // nativo de SMT
type Bounded     is Int   { 0 <= self && self <= 100 }; // nativo de SMT
type Power2      is Int   { self & (self - 1) == 0 };   // a nivel de bits, nativo de SMT
```

`is_sorted()`, `is_palindrome()` e `is_cyclic()` sí necesitan reflexión —
escribe la función auxiliar de modo que califique (pura, una sola
expresión):

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

Véase [verification/refinement-reflection](/es/docs/verification/refinement-reflection).

## Conversión y coerción {#conversion-and-coercion}

Los tipos refinados son **subtipos** de su tipo base. Puedes estrecharlos
mediante coincidencia de patrones:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // ampliación automática
}
```

Para estrechar (`Int` → `Positive`), debes demostrar el predicado:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // verificado por el solucionador
    else     { Maybe.None }
}
```

La rama `if x > 0` proporciona al solucionador SMT el hecho que necesita
para demostrar que `x` satisface el predicado `self > 0`.

## Problemas frecuentes {#pitfalls}

### Restringir en exceso es costoso {#overconstraining-is-expensive}

Una función que recibe `NonEmpty<T>` exige que cada llamador demuestre
que la lista no está vacía en tiempo de compilación. Reserva los
refinamientos para invariantes verdaderamente estructurales.

Prefiere refinamientos cuando:
- El invariante es una precondición para la seguridad (indexado, división).
- El invariante es fundamental para la corrección (`balance ≥ 0`).
- La frontera del tipo es el lugar donde importa el invariante.

Evita los refinamientos cuando:
- El invariante es oportunista (sugerencia de rendimiento).
- El invariante es fácil de demostrar localmente pero difícil de
  demostrar globalmente.
- La comprobación tiene un coste despreciable en tiempo de ejecución
  (`if` + retorno anticipado).

### Refinamientos no monótonos {#non-monotone-refinements}

`Sorted<T>` se preserva con `.push` solo si el nuevo elemento es `>=` que
el último. Si añades elementos arbitrarios con frecuencia, usa `List<T>`
y convierte con `.sort()` solo cuando se necesite el orden.

### Refinamientos sobre estado mutable compartido {#refinements-on-mutable-shared-state}

Los refinamientos sobre `&mut T` rastrean invariantes entre
observaciones, pero un `Shared<Mutex<T>>` que contiene un `T` refinado
solo verifica el refinamiento cuando se libera el cerrojo — entre
`lock().await` y `drop(guard)`, el valor puede estar transitoriamente
fuera de especificación. Diseña los refinamientos para que se cumplan en
los **puntos de liberación**, no a mitad de la mutación.

### Coste en tiempo de compilación {#cost-at-compile-time}

Los refinamientos pesados ralentizan el motor SMT. Si los tiempos de
compilación crecen demasiado, anota los puntos críticos con
`@verify(fast)` o usa `@verify(runtime)` en las rutas no críticas.

## Véase también {#see-also}

- **[language/refinement-types](/es/docs/language/refinement-types)** —
  la referencia de sintaxis.
- **[verification/refinement-reflection](/es/docs/verification/refinement-reflection)** —
  qué funciones se reflejan y en qué se convierten.
- **[language/dependent-types](/es/docs/language/dependent-types)** —
  cuando un refinamiento necesita un valor en el tipo.
- **[verification/smt-routing](/es/docs/verification/smt-routing)** —
  cómo se despachan los refinamientos complejos.
- **[tutorials/refinement-types](/es/docs/tutorials/refinement-types)** —
  un ejemplo práctico completo.
- **[tutorials/verified-data-structure](/es/docs/tutorials/verified-data-structure)** —
  refinamientos que sobreviven a las mutaciones.
