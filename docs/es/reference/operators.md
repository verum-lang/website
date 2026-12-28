---
sidebar_position: 3
title: Operadores
description: "Tabla completa de operadores — precedencia, asociatividad y protocolo de sobrecarga."
locale: "es"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/es/docs/reference/operators"
---

# Operadores {#operators}

Todos los operadores de Verum, por categoría, con su precedencia, asociatividad
y el protocolo que se sobrecarga para cambiar su comportamiento.

## Inicio rápido {#quick-start}

Ejercite la precedencia aritmética, las máscaras bit a bit, la coalescencia nula (`??`)
y los rangos inclusivos (`..=`) en un único ejemplo ejecutable:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tabla de precedencia {#precedence-table}

De **mayor vinculación** (evaluado primero) a **menor vinculación**.

| Prec | Operadores                                                       | Asociatividad | Protocolo de sobrecarga   |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | izquierda     | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefijo | `Neg`, `Not`, `Deref` |
| 3    | `as` (conversión)                                                | izquierda     | — (conversión comprobada por el compilador) |
| 4    | `**` (exponente)                                                 | derecha       | — (numérico integrado)    |
| 5    | `*`, `/`, `%`                                                    | izquierda     | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | izquierda     | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | izquierda     | `Shl`, `Shr`              |
| 8    | `&` (AND bit a bit)                                              | izquierda     | `BitAnd`                  |
| 9    | `^` (XOR bit a bit)                                              | izquierda     | `BitXor`                  |
| 10   | `\|` (OR bit a bit)                                              | izquierda     | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | izquierda     | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (AND lógico)                                                | izquierda     | cortocircuito             |
| 13   | `\|\|` (OR lógico)                                               | izquierda     | cortocircuito             |
| 14   | `..`, `..=` (rango)                                              | izquierda     | —                         |
| 15   | `??` (coalescencia nula), `->` / `implies`, `=>`, `<->` (implicación / bicondicional) | derecha | —               |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | derecha     | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (tubería)                                                  | izquierda     | —                         |

**Número menor = vinculación más estrecha.** `a + b * c` se analiza como
`a + (b * c)` porque `*` (5) enlaza más estrechamente que `+` (6).

**Los rangos enlazan más estrechamente que `??` y la implicación, mientras que `??` y los
operadores de implicación comparten el nivel 15**: `..` / `..=` es asociativo a la izquierda
en el nivel 14, y `??`, `->` / `implies`, `=>` y `<->` comparten todos el
nivel 15 asociativo a la derecha (`a ?? b implies c` se agrupa como
`a ?? (b implies c)`, `a ?? b ?? c` se agrupa como `a ?? (b ?? c)` y
`P implies Q implies R` se agrupa como `P implies (Q implies R)`). La palabra
`iff` solo se acepta como relación de paso dentro de cadenas de demostración
`calc { ... }`, no como operador general de expresión.

**Los tres operadores bit a bit ocupan tres niveles, no uno** — `&`
enlaza más estrechamente que `^`, y este más que `|`, igual que en C. Así, `a | b & c` es
`a | (b & c)`, y `diff | a ^ b` acumula `a ^ b` en `diff`
en lugar de aplicar XOR a `diff | a`.

**La comparación es un único nivel asociativo a la izquierda**, por lo que `a == b < c`
se agrupa como `(a == b) < c`. Las comparaciones encadenadas se analizan sintácticamente y luego son
rechazadas por el verificador de tipos (un `Bool` comparado con un número); escriba
`a < b && b < c` en su lugar. `is` e `in` también se sitúan en este nivel.

**La asignación toma todo el lado derecho**: `x = a ?? b` es
`x = (a ?? b)`. Solo la tubería `|>` (nivel 17) es más laxa, de modo que `x = a |> f`
se agrupa como `(x = a) |> f` — use paréntesis si pretendía canalizar el
valor: `x = (a |> f)`.

**Un operador prefijo enlaza más estrechamente que `as`**: `-a as Int` es
`(-a) as Int`, y `-2 ** 2` es `(-2) ** 2`.

## Operadores sobrecargables {#overloadable-operators}

Implemente el protocolo indicado para que un operador funcione en su tipo.

| Operador       | Protocolo                | Firma del método                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (de forma similar para `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Para `T: Neg<Output = Int>`, `-value` devuelve un `Int` incluso cuando `value`
es un registro de tipo `T`. Una cota heredada de `Neg` proporciona el mismo tipo de
resultado. Un protocolo independiente en `T` puede declarar su propio `Output`.

Los operadores binarios nominales importados (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`
y `Ord.cmp` — incluidos los constructores de suma simples y aplicados como
`Device.CPU == Device.CPU`, `GPUBackend.Metal` y los envoltorios genéricos de
variantes) se resuelven a través del propietario nominal declarante canónico del
operando tanto en el Nivel 0 como en AOT de Nivel 1. Un tipo con el mismo nombre en
otro módulo no puede secuestrar la implementación de operador de un módulo hermano.

## Cotas de invocables {#closure-protocols}

Verum **no** define protocolos al estilo de Rust como `Fn` / `FnMut` / `FnOnce`.
En su lugar, las funciones de orden superior restringen los invocables directamente
con la sintaxis de tipo de función:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Los tipos de función también se componen con `async fn(...) -> ...`, cláusulas de
contexto `using [...]` y ligadores polimórficos de rango 2 (`fn<R>(...) -> ...`).

## Operadores no sobrecargables {#non-overloadable-operators}

Estos operadores tienen semántica fija:

| Operador  | Significado                                                             |
|-----------|-------------------------------------------------------------------------|
| `&&`      | AND lógico, en cortocircuito (se omite el lado derecho si el izquierdo es falso). |
| `\|\|`    | OR lógico, en cortocircuito.                                            |
| `**`      | Exponenciación (operación numérica integrada; asociativa a la derecha). |
| `=`       | Asignación.                                                             |
| `..`      | Rango exclusivo.                                                        |
| `..=`     | Rango inclusivo.                                                        |
| `?`       | Propaga `Result.Err` / `Maybe.None`.                                    |
| `.await`  | Suspensión de futuro.                                                   |
| `is`      | Prueba de patrón (`value is Pattern`, `x is Type`).                     |
| `as`      | Conversión de tipo (`x as Int`, `&x as *mut T`).                        |
| `\|>`     | Tubería — `a \|> f(args)` se desazucara a `f(a, args)`.                 |
| `??`      | Coalescencia nula — `a ?? b` = `a.unwrap_or(b)`.                        |
| `.`       | Acceso a campo / método.                                                |
| `?.`      | Encadenamiento opcional — `a?.b` = `a.and_then(\|x\| x.b)`.             |
| `..`      | Resto / actualización de registro (en patrones y expresiones de registro). |
| `@`       | Vinculación de alias de patrón; `x @ Pattern` vincula `x` *y* comprueba. |
| `->`      | Flecha de tipo de función / tipo de retorno.                            |
| `=>`      | Flecha de rama de `match` / clausura / lambda.                          |

## Operadores de rango {#range-operators}

Ambos operadores acotados construyen un `core.base.iterator.Range<T>`. El valor
registra si la iteración incluye el límite superior. Una función que acepta
`Range<Int>` puede recibir cualquiera de las dos formas.

| Expresión  | Valores generados |
|------------|-------------------|
| `1..4`     | 1, 2, 3           |
| `1..=4`    | 1, 2, 3, 4        |
| `2..2`     | Vacío             |

En un índice de porción puede omitir cualquiera de los límites. Por ejemplo, `&bytes[1..]`
toma prestado el sufijo que comienza en el desplazamiento 1 y `&bytes[0..=1]` toma prestados los
dos primeros bytes. Iterar un rango requiere una implementación de iterador para
su tipo de elemento.

## Operadores unarios de referencia {#unary-reference-operators}

```verum
&x              // gestionada de Nivel 0 (objetivo CBGR < 15 ns)
&checked x      // demostrada por el compilador de Nivel 1 (0 ns)
&unsafe x       // demostrada por el programador de Nivel 2 (0 ns), requiere bloque `unsafe`
&mut x          // referencia mutable
&checked mut x
&unsafe mut x
*x              // desreferencia — segura para &T/&checked T; insegura para &unsafe T y punteros crudos
```

Véase [language/references](/es/docs/language/references).

## Asignación compuesta {#compound-assignment}

`a += b` es azúcar sintáctico para `a = a + b`, pero el compilador llama al
protocolo `AddAssign` cuando está implementado, evitando una copia temporal:

```verum
let mut total = 10;
total += 4;                     // se desazucara a total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implementa AddAssign<Text>
```

Cada operador binario aritmético/bit a bit tiene su contraparte `*Assign`.

## El operador `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // prueba de patrón, vincula x
while result is Pending()    { poll(); }             // condición de bucle
if x is not None             { use(x); }             // negación
```

`is` tiene la misma precedencia que `==`/`<`/`>` (nivel 11). Es una
**prueba** de patrón; las vinculaciones introducidas por el patrón tienen alcance fuera de
la expresión de prueba donde sean accesibles.

:::note{title="is no admite guarda y la prueba de tipo es un patrón"}

**Una guarda después del patrón es un error de análisis sintáctico.** No existe `is P if cond`;
una prueba de patrón con guarda debe escribirse como un `match` con una rama con guarda.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**La prueba de tipo es un PATRÓN, no una expresión.** `let flag = value is Int;`
se rechaza — "Pattern 'Int' is not a defined constant" — porque la gramática
coloca `x is Type` bajo los patrones. En posición de patrón sí funciona:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

La prueba de tipo compara el tipo en tiempo de ejecución del valor con el tipo declarado.
No compara un índice de cadena de nombre de tipo con una etiqueta de variante.

Véase [language/patterns](/es/docs/language/patterns) y
[language/active-patterns](/es/docs/language/active-patterns).

:::

## El operador `as` {#the-as-operator}

`as` realiza una **conversión comprobada por el compilador** entre tipos
primitivos, numéricos, de carácter, booleanos, punteros, referencias y
objetos de protocolo compatibles:

```verum
let n: Int = 3.7 as Int;        // trunca hacia cero a 3 (con advertencia de truncamiento)
let code: Int = 'A' as Int;     // valor escalar Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **no** despacha a los protocolos `From` / `Into` y no puede
analizar `Text` (escribir `"42" as Int` es un error de tipo). Para analizar texto,
use `Text.parse_int()` o `FromStr.from_str` (por ejemplo,
`"42".parse_int()` o `Int.from_str(&"42")`). Para conversiones de tipos definidos
por el usuario, llame a `From.from(...)`, `.into()`, `TryFrom.try_from(...)`
o `.try_into()`.

## Tubería `|>` y tubería de método `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// equivalente a:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Para funciones ordinarias:

```verum
value |> transform(extra_arg)
// se desazucara a:
transform(value, extra_arg)
```

La forma de tubería de método (`|> .method(args)`) es azúcar a nivel de gramática
para canalizaciones encadenables; véase
[language/syntax](/es/docs/language/syntax).

## Encadenamiento opcional `?.` {#optional-chaining}

*Equivalente a:*

| | |
|---|---|
| `user?.address?.city?.name` | devuelve `Maybe.None` si cualquier paso es None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Cada `?.method()` hace cortocircuito en `Maybe.None`; el tipo de resultado es
`Maybe<Final>`.

## Coalescencia nula `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred y default son Maybe<Text>; "anonymous" es el respaldo final
```

`a ?? b` devuelve `a.unwrap()` si `a.is_some()`, de lo contrario `b`. Se encadena
de forma asociativa a la derecha (`a ?? b ?? c` se agrupa como `a ?? (b ?? c)`).

## Propagación de errores `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propaga IoError → Error
    let cfg  = parse(&text)?;                        // propaga ParseError → Error
    Result.Ok(cfg)
}
```

`?` es posfijo. En `Result.Ok(v)` evalúa a `v`; en
`Result.Err(e)` retorna anticipadamente con `Result.Err(From.from(e))`,
lo cual convierte el tipo de error interno mediante `From`.

También funciona con `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None se propaga
    Maybe.Some(*head * 2)
}
```

## Ejemplos de precedencia {#precedence-examples}

```verum
a + b * c == b * c + a          // se analiza como: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // se analiza como: let v = (x ?? y) |> .foo();
a && b || c                     // se analiza como: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // se analiza como: match (x is Some(v) && v > 0)
-x.y                             // se analiza como: -(x.y)
```

Para código que parezca ambiguo, use paréntesis.

## Véase también {#see-also}

- **[Sintaxis](/es/docs/language/syntax)** — cómo encajan los operadores en la
  gramática.
- **[Protocolos](/es/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Patrones](/es/docs/language/patterns)** — la prueba de patrón `is`.
- **[Manejo de errores](/es/docs/language/error-handling)** — `?` en
  contexto.
- **[Referencias](/es/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
