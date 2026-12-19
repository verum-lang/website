---
sidebar_position: 2
title: Sintaxis
description: "La superficie léxica y sintáctica completa de Verum."
locale: "es"
canonicalId: "language/syntax"
canonicalSha256: "275d43e5ead39b76"
slug: "/es/docs/language/syntax"
---

# Sintaxis {#syntax}

La sintaxis concreta de Verum está definida por la
[referencia de la gramática](/es/docs/reference/grammar-ebnf). Esta página es
el recorrido amigable para el lector, una capa por debajo de la gramática y
una capa por encima de la documentación por característica.

## Estructura léxica {#lexical-structure}

### Palabras clave {#keywords}

Solo tres son **reservadas** y no pueden usarse como identificadores:

```
let   fn   is
```

Las 109 palabras clave restantes son **contextuales** —son palabras clave
donde la gramática las espera e identificadores ordinarios en cualquier otro
lugar. Por ejemplo, `async` es una palabra clave únicamente delante de `fn` o
al comienzo de una expresión de bloque; por lo demás, es un nombre de
variable válido.

Categorías de palabras clave contextuales (véase
[Palabras clave](/es/docs/reference/keywords) para la lista completa):

| Categoría           | Miembros (parcial)                                                   |
|---------------------|----------------------------------------------------------------------|
| **Primarias**       | `type`, `where`, `using`                                             |
| **Control**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Asíncronas**      | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificadores**   | `pub`, `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `default` |
| **Visibilidad**     | `public`, `internal`, `protected`, `private`                         |
| **Módulos**         | `module`, `mount`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `crate`, `as`, `provide`, `ffi` |
| **Contratos**       | `ensures`, `requires`, `invariant`, `decreases`, `result`, `some`    |
| **Pruebas**         | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `tactic` |
| **Tipos**           | `affine`, `linear`, `stream`, `tensor`, `dyn`, `checked`, `view`, `Self`, `Type`, `Level`, `universe` |
| **Valores**         | `true`, `false`, `null`                                              |

La enumeración completa es normativa y se encuentra en
**[Palabras clave](/es/docs/reference/keywords)**.

### Identificadores {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Los identificadores son secuencias de letras Unicode, dígitos y guiones
bajos, que comienzan con una letra o un guion bajo. Los nombres de tipos y
constructores usan convencionalmente `UpperCamelCase`; las funciones y
variables usan `snake_case`; las constantes usan `SCREAMING_SNAKE_CASE`. El
compilador no impone estas convenciones.

### Literales numéricos {#numeric-literals}

Los literales enteros y de punto flotante pueden incluir guiones bajos como
separadores de dígitos y sufijos de tipo opcionales.

```verum
42             // Int (predeterminado)
42i32          // i32
42u64          // u64
1_000_000      // separador de guion bajo
0xFF           // hexadecimal
0o77           // octal
0b1010         // binario
0xDEAD_BEEF    // hexadecimal con separador
0xFFu8         // hexadecimal con sufijo

3.14           // Float (predeterminado, f64)
3.14f32        // f32
2.7e-3         // científica
1.5e10f64      // f64 explícito
```

Sufijos de enteros:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Sufijos de punto flotante:

```
f32  f64
```

### Literales de cadena {#string-literals}

Cuatro formas:

```verum
"hello"                           // plana, escapes procesados
"""raw
multiline
no \n escapes"""                  // en bruto multilínea

b"bytes only, ASCII"              // cadena de bytes — produce &[Byte]
f"interpolated {expr}"            // literal de formato — empalmes comprobados
```

Los literales de cadena de bytes producen valores `&[Byte]` inmutables. Su
longitud incluye los bytes cero incrustados. Un escape `\xNN` codifica un
byte. Hacer mutable el enlace permite reemplazar la referencia conservando
el almacenamiento de solo lectura del literal.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` es un **desazucarado en tiempo de compilación** que se
reescribe en un literal de cadena interpolado y comparte exactamente la misma
tubería de descenso que `f"…"`. Ambas formas producen un valor `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (el especificador se elimina)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Formas de marcadores de posición admitidas en `format`:

| Forma        | Significado                                     |
|--------------|-------------------------------------------------|
| `{}`         | empalme posicional anónimo                      |
| `{:spec}`    | anónimo con especificador (especificador descartado) |
| `{{` / `}}`  | `{` / `}` literal escapado                      |

Los marcadores posicionales (`{0}`) y con nombre (`{x}`) **no** son
admitidos por el desazucarado de `format(...)`. Use `f"{x}"` directamente
para empalmes con nombre.

Regla de aridad: el número de marcadores `{…}` debe ser igual al número de
argumentos suministrados después de `fmt`. Una discrepancia deja la llamada
sin cambios —la comprobación de tipos informará entonces `undefined function:
format`.

### Especificadores de formato en `f"…"` {#format-specifiers-in-f}

A diferencia del desazucarado de `format(...)` anterior —que descarta los
especificadores—, un **literal f-string sí los representa**. Las siguientes
formas se aplican al valor interpolado:

| Especificador | Efecto | Ejemplo → salida |
|---------------|--------|------------------|
| `{:?}` | Representación de depuración | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadecimal, minúsculas / mayúsculas | `f"{255:x}"` → `ff` |
| `{:b}` | Binario | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Ancho mínimo `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Ancho rellenado con ceros | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Alineación izquierda / derecha | `f"[{42:<6}]"` → `[42    ]` |
| `{:.N}` | Precisión flotante (N dígitos fraccionarios) | `f"{3.14159:.2}"` → `3.14` |
| `{:^N}` | Alineación centrada | `f"[{42:^6}]"` → `[  42  ]` |
| `{:+}` | Signo explícito | `f"{42:+}"` → `+42` |

Los números se alinean a la derecha de forma predeterminada; `<`/`>`/`^` lo
sobrescriben. La precisión y el ancho se componen (`f"{3.14159:8.2}"` →
`    3.14`).

Las filas anteriores están cubiertas por pruebas de formato; la alineación
centrada y la bandera `+`, que esta página listaba como «todavía en
conexión», funcionan ambas.

:::note{title="`{:e}` se acepta y se ignora"}
`f"{31415.9:e}"` imprime `31415.9`, no `3.14159e4` —el especificador se
analiza y se descarta en lugar de rechazarse, de modo que un programa que
pide notación científica obtiene notación normal sin diagnóstico alguno. Los
protocolos `LowerExp` / `UpperExp` existen en `core/text/format.vr` y nada
enruta hacia ellos.

Esto importa sobre todo allí donde la representación normal resulta
inutilizable: `Float.max` se imprime como 309 dígitos decimales.
:::

La **única** regla de comillas duplicadas para multilínea en bruto:

```verum
r1 = """content with " inside""";        // bien — comilla simple permitida
r2 = """""value""""";                    // """ dentro: duplicado como """"
```

El contenido entre comillas triples está en bruto (`\n`, `\t`, `\x00` son
caracteres literales) salvo para la interpolación `${...}`, que siempre
interpola.

### Literales etiquetados {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Los literales etiquetados se **validan en tiempo de compilación** mediante
la gramática de la etiqueta y producen valores tipados (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, `DateTime`, `IpAddress`…). Véase
**[Literales etiquetados](/es/docs/language/tagged-literals)** para el
registro completo.

### Literales de carácter {#character-literals}

```verum
'a'          // simple
'\n'         // escape
'\\'         // barra invertida
'\''         // apóstrofo
'\x7F'       // hexadecimal
'\u{1F600}'  // escalar Unicode por punto de código hexadecimal
```

### Secuencias de escape {#escape-sequences}

| Escape        | Significado                  |
|---------------|------------------------------|
| `\n`          | salto de línea               |
| `\r`          | retorno de carro             |
| `\t`          | tabulación                   |
| `\0`          | byte nulo                    |
| `\a`          | campana                      |
| `\b`          | retroceso                    |
| `\f`          | salto de página              |
| `\v`          | tabulación vertical          |
| `\\`          | barra invertida              |
| `\'`          | apóstrofo                    |
| `\"`          | comilla doble                |
| `\xNN`        | byte hexadecimal             |
| `\u{NN..NN}`  | punto de código Unicode      |

Los escapes se procesan en `"..."` y `f"..."`, pero **no** en `"""..."""` ni
en los literales etiquetados en bruto.

### Literales booleanos {#boolean-literals}

```verum
true   false
```

### Literales adaptativos al contexto {#context-adaptive-literals}

Un pequeño conjunto de literales que no son cadenas posee sintaxis dedicada:

```verum
#FF0000             // color hexadecimal (RGB — 6 hex)
#FF0000FFu8         // RGBA — 8 hex
@tag                // literal arroba (valor de etiqueta)
$identifier         // literal dólar (variable de shell/macro)
```

### Comentarios {#comments}

```verum
// comentario de línea
/* comentario de bloque, sin anidamiento — termina en el primer */ */
/// comentario de documentación — se adjunta al elemento siguiente
//! comentario de documentación interno — se adjunta al elemento contenedor
```

### Operadores {#operators}

Tabla completa de precedencia en
**[Operadores](/es/docs/reference/operators)**. Las familias de alto nivel:

| Familia             | Operadores                                       |
|---------------------|--------------------------------------------------|
| Aritméticos         | `+` `-` `*` `/` `%` `**`                         |
| Comparación         | `==` `!=` `<` `>` `<=` `>=`                      |
| Lógicos             | `&&` `\|\|` `!`                                  |
| Bit a bit           | `&` `\|` `^` `<<` `>>` `~`                       |
| Asignación          | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Rango               | `..` `..=`                                       |
| Tubería             | `\|>`                                            |
| Composición         | `>>` `<<`                                        |
| Flecha              | `->` `=>`                                        |
| Opcionales          | `?.` `??` `?`                                    |
| Ruta/miembro        | `.` `::`                                         |

Operadores especiales con comportamiento similar a palabras clave:

- `is` — prueba de patrón (`value is Some(x)`, `x is Int`).
- `as` — adscripción de tipo (`x as Int`, `x as &T`).
- `.await` — espera de futuro (`fut.await`).

## Elementos de nivel superior {#top-level-items}

Un archivo (módulo) es una secuencia de elementos. Un **elemento** es
cualquiera de los siguientes:

```verum
mount core.io;                             // importación (módulo de stdlib)
public type Color is Red | Green | Blue;   // definición de tipo
public const MAX: Int = 1024;              // constante
public static mut LOG_LEVEL: Int = 0;      // estática mutable
module net { /* módulo anidado */ }        // submódulo
fn main() { /* … */ }                      // función (no requiere ctx para integradas)
implement Display for Color { /* … */ }    // implementación de protocolo
context Database { /* … */ }               // definición de contexto
type Serializable is protocol { /* … */ }; // protocolo (como clase de tipo)
extern "C" { fn c_fn(x: Int) -> Int; }     // FFI
ffi OpenSSL extends Crypto { /* … */ }     // frontera FFI
pattern Even(n: Int) -> Bool = n % 2 == 0; // patrón activo
meta fn sql_query(input: tt) { /* … */ }   // definición meta (macro)
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
    proof by auto;                         // teorema
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C>(c: C) -> Bool
    ensures true;                          // axioma de marco
@verify(formal) fn critical() { /* … */ }  // elemento con atributo
```

### Visibilidad {#visibility}

`public` y `pub` son equivalentes. El comprobador de acceso a módulos
distingue estas formas cuando una declaración llega hasta él:

- `pub` — visible para cualquier módulo.
- `pub(cog)` — visible dentro del mismo cog; `pub(crate)` es una escritura
  aceptada.
- `pub(super)` — visible únicamente para el módulo padre inmediato.
- `pub(in path)` — visible dentro del módulo nombrado y su subárbol.
- *(ninguna)* o `private` — privada al módulo definidor.
- `internal` y `protected` — limitadas al módulo definidor por el
  comprobador actual. `internal` no es un alias de `pub(cog)`; `protected`
  no otorga acceso a tipos implementadores ni a submódulos.

Las importaciones de código fuente pueden rechazar declaraciones
restringidas antes de que se apliquen estas reglas, y algunas rutas de carga
de proyectos no preservan sus restricciones. Véase
**[módulos → visibilidad](/es/docs/language/modules#visibility)** para las
limitaciones de importación y acceso calificado.

### Atributos en elementos {#attributes-on-items}

Los elementos pueden llevar como prefijo uno o más atributos `@`:

```verum
@derive(Debug, Clone, Eq)
@repr(C)
pub type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Véase **[Atributos](/es/docs/language/attributes)** y
**[reference/attribute-registry](/es/docs/reference/attribute-registry)**.

## Orientado a expresiones {#expression-oriented}

Casi todo es una expresión. `if`, `match`, `{}`, `loop` y las palabras clave
de flujo de control producen valores.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Un bloque `{ s1; s2; expr }` devuelve `expr`. Un `;` final convierte
`expr` en una sentencia cuyo valor es `()`.

```verum
fn two() -> Int { 1 + 1 }       // devuelve 2
fn unit() -> ()  { 1 + 1; }     // devuelve ()
```

### Expresiones divergentes {#divergent-expressions}

Las expresiones que nunca retornan tienen tipo `!` (never). El compilador
trata cualquier expresión posterior a ellas como inalcanzable.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` y `throw` son divergentes.

## Sentencias {#statements}

```verum
let x = 42;                        // enlace
let (a, b) = pair;                 // enlace con desestructuración
let mut counter = 0;               // enlace mutable
let Some(user) = find(id) else {   // `let else` — diverge si el patrón falla
    return not_found();
};
counter += 1;                      // asignación
(a, b) = (b, a);                   // asignación con desestructuración
defer cleanup();                   // siempre se ejecuta al salir del ámbito
errdefer log_error();              // solo se ejecuta al salir por error
provide Clock = SystemClock.new(); // provisión de contexto
foo();                             // sentencia de expresión
```

Las sentencias terminan con `;`, excepto las expresiones de tipo bloque en
posición de sentencia (`if`, `match`, `loop`, `{}`), que se autoterminan.

### Posiciones de patrones {#pattern-positions}

Los patrones aparecen en:

- ramas de `match`
- enlaces `let`
- parámetros de función
- guardas `if let` / `while let`
- enlaces de bucles `for`
- `let else` (refutable)
- destinos de asignación con desestructuración

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Véase **[Patrones](/es/docs/language/patterns)** para la gramática completa.

## Fines de línea y punto y coma {#line-endings-and-semicolons}

Los puntos y comas separan sentencias. La última expresión de un bloque es
su valor y **no** va seguida de `;`. Añadir un `;` la convierte en una
sentencia que evalúa a `()`.

```verum
fn two() -> Int { 1 + 1 }          // devuelve 2
fn unit() -> ()  { 1 + 1; }        // devuelve ()
```

Los fines de línea no son significativos —un programa Verum es insensible a
si las sentencias ocupan una línea o varias.

## Rutas {#paths}

Una **ruta** es una secuencia de identificadores separados por puntos que
nombra un elemento:

| | |
|---|---|
| `core.io.print` |  |
| `core.collections.Map` |  |
| `core.math.frameworks.lurie_htt.sheafification_is_infinity_topos` |  |
| `self.field` |  |
| `super.function` |  |
| `crate.types.User` |  |

Raíces:

- `core` — la raíz de la biblioteca estándar (el paquete que se incluye en
  cada instalación de Verum: `core.io`, `core.collections`, `core.math`,
  `core.async`, `core.net`, `core.security`, ...).
- `crate` — la raíz del cog actual.
- `self` — el módulo actual.
- `super` — el módulo padre.

## Genéricos y argumentos de tipo {#generics-and-type-arguments}

Los parámetros de tipo se escriben entre corchetes angulares después del
nombre del elemento:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

La invocación con tipos explícitos utiliza los mismos corchetes angulares
—tanto en posición de tipo como en argumentos de tipo en el sitio de llamada:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **no tiene turbofish al estilo Rust**: la sintaxis `::<T>` no es un
token en [`grammar/verum.ebnf`](../reference/grammar-ebnf.md). La gramática
desambigua `foo<T>(args)` de `foo < T` únicamente mediante búsqueda
anticipada (*lookahead*).

## Cláusulas de contexto `using` {#using-context-clauses}

La cláusula `using [...]` aparece después del tipo de retorno de una función
o de un tipo función:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Un único contexto puede omitir los corchetes:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

La sintaxis completa admite especificaciones de contexto **negativas**,
**condicionales**, **transformadas** y **con alias**:

```verum
fn pure() using [!IO, !Random, !State<_>]            // negativo — no debe usarse
fn maybe_track() using [Analytics if cfg.prod]       // condicional
fn tx() using [Database.transactional()]             // transformado
fn dual() using [Database as primary,                // con alias
                 Database as replica]
```

:::note{title="`transactional()` es la SINTAXIS, no un transformador incluido"}
La forma transformada es gramática real —
`transformed_context = context_path, context_transform, {…}` con
`context_transform = '.', identifier, ['(', [transform_args], ')']` en
`grammar/verum.ebnf`— y se analiza sintácticamente; una especificación de
conformidad escribe `using TransactionalContexts = [Database.transactional(),
Cache.scoped()]`.

Pero `transactional` no es un transformador que `core/` proporcione. Tampoco
lo es `scoped`. La posición de transformación acepta cualquier
identificador, y la biblioteca estándar no incluye ninguno para colocar allí,
de modo que la línea anterior muestra la forma más que una llamada que pueda
hacer hoy. (Se lee como un ejemplo funcional en esta página y en el propio
comentario de documentación de `core/context/provider.vr`, que es de donde
provino.)
:::

Véase **[Sistema de contextos](/es/docs/language/context-system)** para más
detalles.

## Cláusulas `where` {#where-clauses}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    requires from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }
```

Tres variantes de `where` para límites / tipado dependiente —más cláusulas
de contrato hermanas que utilizan sus propias palabras clave:

- `where T: Bound` — restricciones genéricas.
- `where meta ...` — invariantes en tiempo de compilación sobre parámetros
  genéricos.
- `requires ...` / `ensures ...` — especificaciones de contrato. Estas son
  cláusulas **desnudas** en sus propias líneas de firma; cada precondición
  lleva su propio `requires`, cada poscondición lleva su propio `ensures`
  (sin unir por comas en una sola línea). Las formas `where requires` /
  `where ensures` que combinan la palabra clave con `where` **no** se
  analizan sintácticamente —véase
  [verificación → contratos](/es/docs/verification/contracts) para la
  gramática completa y el resumen de las dos trampas.

## Anotaciones y refinamientos {#annotations-and-refinements}

Los tipos y funciones pueden llevar refinamientos (predicados que deben
cumplirse):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Véase **[Tipos de refinamiento](/es/docs/language/refinement-types)**.

## Asignaciones {#assignments}

La asignación con desestructuración reutiliza la gramática de patrones. Véase
**[Desestructuración](/es/docs/language/destructuring)** para la matriz
completa de formas.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Qué omite esta página {#what-this-page-omits}

Muchas características tienen sus propias páginas dedicadas. Esta página
solo cubre la superficie **estructural** —la forma de la gramática y las
reglas para los terminales. Semántica y detalles:

- Tipos: **[Tipos](/es/docs/language/types)**
- Funciones: **[Funciones](/es/docs/language/functions)**
- Patrones: **[Patrones](/es/docs/language/patterns)**
- Memoria: **[Referencias](/es/docs/language/references)**
- Asincronía: **[Asincronía y concurrencia](/es/docs/language/async-concurrency)**
- Contextos: **[Sistema de contextos](/es/docs/language/context-system)**
- Pruebas: **[DSL de pruebas](/es/docs/language/proof-dsl)**

## Véase también {#see-also}

- **[Gramática (EBNF)](/es/docs/reference/grammar-ebnf)** — gramática normativa.
- **[Palabras clave](/es/docs/reference/keywords)** — lista completa de palabras clave.
- **[Operadores](/es/docs/reference/operators)** — tabla de precedencia.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — registro de etiquetas.
