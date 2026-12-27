---
title: Patrones de refinamiento que realmente usarás
description: Modelado de dominio con tipos de refinamiento — los modismos habituales y sus compromisos.
locale: "es"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/es/docs/cookbook/refinements"
---

# Patrones de refinamiento {#refinement-patterns}

Los tipos de refinamiento asocian un predicado a un tipo: todo valor
del refinamiento debe satisfacer el predicado. El motor de verificación
formal comprueba esto en tiempo de compilación; no hay coste en tiempo de
ejecución salvo que el refinamiento se valide en una frontera dinámica
(deserialización, FFI).

Para la gramática y los detalles formales, véase
[language/refinement-types](/es/docs/language/refinement-types). Esta
página es el menú de recetas.

## Inicio rápido {#quick-start}

Define alias de dominio acotados (`Port`, `Percentage`) y un predicado de
parámetro refinado comprobado directamente por el sistema de tipos:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Cómo elegir una forma de refinamiento {#choosing-a-refinement-form}

| Forma | Sintaxis | Ámbito | Ideal para |
|---|---|---|---|
| Refinamiento de tipo en línea | `Int { self > 0 }` | Valor único o alias | Escalares de dominio reutilizables (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` de registro completo | `type R is { ... } where self.head < self.capacity;` | Invariante entre campos | Registros cuyos campos se restringen entre sí (búferes circulares, intervalos) |
| `requires` de función | `fn f(a: Int, b: Int) where requires b != 0` | Precondición entre parámetros | Relaciones entre dos o más argumentos |
| `ensures` de función | `where ensures result >= lo && result <= hi` | Poscondición sobre `result` | Garantizar propiedades de salida para los invocadores aguas abajo |
| Parámetro `meta` dependiente | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Parámetro de tamaño en tiempo de compilación | Cotas parametrizadas de longitud o dimensión sin arreglos fijos |

## Cotas numéricas {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

La aritmética preserva los refinamientos cuando el motor de verificación
puede demostrarlo:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // sigue siendo positivo; el compilador lo verifica
}
```

Para operaciones que no preservan el predicado de forma evidente, el
compilador pide una demostración — normalmente `@verify(formal)` o
un `ensures` explícito.

## Colecciones indexadas por longitud {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // el indexado es seguro — el refinamiento lo demuestra
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // división segura — len > 0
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
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Los predicados expresados mediante funciones definidas por el usuario en
lugar de aritmética integrada o cuantificadores acotados requieren
reflexión; véase
[verification/refinement-reflection](/es/docs/verification/refinement-reflection).

## Texto validado por patrón {#pattern-validated-text}

Para invariantes de longitud y clases de caracteres, refina `Text`
directamente con predicados decidibles:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Para formatos completos de expresiones regulares (correos electrónicos,
slugs, UUID), **no** llames a `self.matches(...)` en un predicado de
refinamiento: `Text.matches` itera sobre apariciones literales de
subcadenas en lugar de evaluar una expresión regular, y la comprobación
de refinamientos en tiempo de compilación no descarga llamadas
arbitrarias a expresiones regulares en tiempo de ejecución. Valida esos
formatos una sola vez en la frontera del sistema con
`core.text.regex.Regex.new` y envuelve el valor validado en un *newtype*
nominal:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Véase [cookbook/regex](/es/docs/cookbook/regex) y
[cookbook/validation](/es/docs/cookbook/validation) para patrones
completos de validación en la frontera.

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
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

La obligación de verificación en cada punto de llamada es
`0 <= start && 0 <= len && start + len <= s.len()`; si alguna cláusula
no se cumple, la compilación rechaza la llamada.

## Invariantes a nivel de registro {#record-level-invariants}

Un refinamiento sobre un tipo registro restringe el valor completo,
vinculando campos entre sí:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

El `where` final es un predicado sobre todo el registro: «siempre que
`balance` sea distinto de cero, debe registrarse una marca de tiempo
`last_activity`» — el tipo de invariante que solo puede enunciarse sobre
múltiples campos.

### Refinamientos de tuplas {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // no negativo por refinamiento
}
```

## Invariantes que sobreviven a las operaciones {#invariants-that-survive-operations}

Usa cláusulas `ensures` en funciones mutantes para preservar los refinamientos:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

El motor de verificación formal descarga las poscondiciones: la
inserción en `partition_point` preserva el orden y la longitud aumenta
en 1.

### Observación de solo lectura {#read-only-observation}

Los métodos que solo *observan* un valor refinado son gratuitos:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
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

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

El refinamiento `{ self implies u.email.is_some() }` sobre un retorno
`Bool` dice: «si el resultado es verdadero, se cumple
`u.email.is_some()`». Es útil para *predicados refinados* — devolver un
indicador junto con un invariante.

## Usar refinamientos que el motor ya comprende {#using-refinements-the-engine-already-understands}

A veces el predicado cae directamente en teorías decidibles integradas —
aritmética, operaciones bit a bit, indexado, cuantificadores acotados —
y no necesita reflexión en absoluto:

```verum
type NonNegative is Float { self >= 0.0 };               // aritmética decidible
type Bounded     is Int   { 0 <= self && self <= 100 };  // aritmética decidible
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // operaciones bit a bit
```

Las funciones auxiliares estructurales personalizadas necesitan reflexión
— escribe la función auxiliar de modo que califique (pura, una sola
expresión):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Véase [verification/refinement-reflection](/es/docs/verification/refinement-reflection).

## Conversión y coerción {#conversion-and-coercion}

Los tipos refinados son **subtipos** de su tipo base. La ampliación desde
un tipo refinado a su tipo base es automática:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // ampliación automática
}
```

Para estrechar (`Int` → `Positive<Int>`), debes demostrar el predicado:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // la condición de la rama demuestra self > 0
    else     { Maybe.None }
}
```

La rama `if x > 0` proporciona al motor de verificación el hecho que
necesita para demostrar que `x` satisface `self > 0`. Ten en cuenta que
las comprobaciones de refinamiento se aplican a parámetros, retornos,
campos, enlaces `let`, cargas útiles de variantes y tipos de
refinamiento con nombre — no a predicados en línea sin envolver
colocados dentro de un argumento de tipo genérico (como
`Result<Int { self >= 0 }, E>`). Coloca el refinamiento en un tipo de
dominio con nombre o directamente en el tipo de retorno.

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
solo hace cumplir el invariante en las fronteras de bloqueo — entre
adquirir la guarda mediante `lock()` y `drop(guard)`, las mutaciones
intermedias pueden dejar el valor interno transitoriamente fuera de
especificación. Diseña los refinamientos para que se cumplan en los
**puntos de liberación**, no a mitad de la mutación.

### Coste en tiempo de compilación {#cost-at-compile-time}

Los refinamientos pesados aumentan el tiempo de verificación. Si los
tiempos de compilación crecen, anota los puntos críticos con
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
