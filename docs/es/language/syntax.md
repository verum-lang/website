---
sidebar_position: 2
title: Sintaxis
description: "La superficie léxica y sintáctica completa de Verum."
locale: "es"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/es/docs/language/syntax"
---

# Sintaxis {#syntax}

La sintaxis concreta de Verum está definida por la
[referencia de la gramática](/es/docs/reference/grammar-ebnf). Esta página es el
recorrido amigable para el lector, una capa por debajo de la gramática EBNF y
una capa por encima de las páginas de referencia por característica.

Si viene de Rust, TypeScript, Go o C++, comience por
**[Modelo mental y Piedra de Rosetta](/es/docs/getting-started/mental-model)**
para obtener un mapa comparativo de las convenciones superficiales clave:

- **Una sola forma de tipo**: `type Name is ...;` define registros, tipos suma, newtypes, alias, refinamientos y protocolos.
- **Puntos en todas partes**: `.` separa módulos, tipos, variantes y elementos asociados — Verum nunca utiliza `::`.
- **`@` para tiempo de compilación, nunca `!`**: los atributos (`@derive(...)`), metafunciones (`@cfg(...)`) y macros (`@sql_query(...)`) usan `@`; las funciones integradas (`print(...)`, `assert(...)`, `panic(...)`) son llamadas ordinarias.
- **Bloques orientados a expresiones**: `if`, `match`, `loop` y `{ ... }` producen valores; un `;` final descarta el valor del bloque a `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tabla de referencia rápida de sintaxis {#syntax-quick-reference}

| Construcción | Sintaxis en Verum | Nota |
|---|---|---|
| Registro (struct) | `type Point is { x: Float, y: Float };` | El punto y coma termina las declaraciones `type` |
| Tipo suma (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Se califica con `.` (`Result.Ok(v)`) |
| Protocolo (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Se implementa mediante `implement Show for T { ... }` |
| Newtype y refinamiento | `type Port is Int { 1 <= self && self <= 65535 };` | Comprobado estáticamente o mediante SMT |
| Importación | `mount core.collections.{List, Map};` | Puntos en todas partes — nunca `::` |
| Cadena de formato | `f"x={x}, y={y:.2}"` | Sin macro `format!` |
| Funciones integradas y macros | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` para tiempo de compilación; nunca `!` |
| Prueba de patrón | `val is Maybe.Some(x)` | Reemplaza a `matches!` |

## Estructura léxica {#lexical-structure}

### Palabras clave {#keywords}

Verum mantiene reducido su vocabulario reservado principal: solo **3 palabras
clave principales** están reservadas incondicionalmente en toda la gramática:

```
let   fn   is
```

Además, **51 palabras clave adicionales** se rechazan en posición de enlace
(`let <name> = ...`, parámetros de función y enlaces de patrón), lo que abarca
palabras de flujo de control (`if`, `else`, `match`, `for`, `while`, `loop`,
`return`, `break`, `continue`), palabras de declaración y modificadores (`type`,
`mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`,
`private`, `where`, `move`, `with`, `checked`, `view`) y literales booleanos
(`true`, `false`).

Las palabras clave restantes son **contextuales**: actúan como palabras clave
únicamente donde la gramática las espera y como identificadores ordinarios en
cualquier otro lugar. Por ejemplo, `protocol` introduce un protocolo en
`type Show is protocol { ... };` y es un nombre de variable ordinario en
`let protocol = "https";`.

Categorías de palabras clave (véase
**[Palabras clave](/es/docs/reference/keywords)** para el desglose normativo
completo de las 3 palabras clave reservadas principales, las 51 palabras clave
rechazadas en posición de enlace y todas las palabras clave contextuales):

| Categoría | Miembros representativos |
|-----------|--------------------------|
| **Reservadas principales** | `let`, `fn`, `is` |
| **Primarias** | `type`, `where`, `using` |
| **Control** | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Asincronía y errores** | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modificadores** | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibilidad** | `public`, `pub`, `internal`, `protected`, `private` |
| **Módulos y contextos** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Contratos** | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some` |
| **Pruebas** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Tipos** | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Valores** | `true`, `false` |

Verum no tiene palabra clave ni literal `null`; la ausencia se representa
mediante `Maybe.None`. La enumeración completa es normativa y reside en
**[Palabras clave](/es/docs/reference/keywords)**.

### Identificadores {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Los identificadores son secuencias de letras Unicode, dígitos y guiones bajos,
que comienzan con una letra o un guion bajo. Los nombres de tipos y
constructores usan por convención `UpperCamelCase`; las funciones y variables
usan `snake_case`; las constantes usan `SCREAMING_SNAKE_CASE`. El compilador no
impone estas convenciones.

### Literales numéricos {#numeric-literals}

Los literales enteros y de punto flotante pueden incluir guiones bajos como
separadores de dígitos y sufijos de tipo opcionales.

```verum
42             // Int (predeterminado, con signo de 64 bits)
42i32          // Int32
42u64          // UInt64
1_000_000      // separador de guion bajo
0xFF           // hexadecimal
0o77           // octal
0b1010         // binario
0xDEAD_BEEF    // hexadecimal con separador
0xFF_u8        // hexadecimal con sufijo (el guion bajo separa los dígitos hexadecimales del sufijo)

3.14           // Float (predeterminado, Float64)
3.14f32        // Float32
2.7e-3         // notación científica
1.5e10f64      // Float64 explícito
```

Los literales enteros decimales, binarios y octales aceptan sufijos directos
(`42u64`, `0b1010u8`) o sufijos separados por guion bajo (`42_u64`). Los
literales hexadecimales requieren un guion bajo antes del sufijo (`0xFF_u8`)
para que los dígitos hexadecimales `a–f` no resulten ambiguos.

Sufijos enteros:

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
"hello"                           // cadena simple, con secuencias de escape procesadas
"""raw
multiline
no \n escapes"""                  // cadena multilínea sin formato

b"bytes only, ASCII"              // cadena de bytes — produce &[Byte]
f"interpolated {expr}"            // literal de formato — produce Text
```

Los literales de cadena de bytes producen valores inmutables `&[Byte]`. Su
longitud incluye bytes nulos incrustados. Un escape `\xNN` codifica un byte.
Hacer mutable el enlace permite reemplazar la referencia mientras se preserva
el almacenamiento de solo lectura del literal.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` es un **azúcar sintáctico que se elimina en tiempo de
compilación** y se reescribe en un literal de cadena interpolado, compartiendo
la misma canalización de reducción que `f"…"`. Ambas formas producen un valor
`Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (el especificador se elimina)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Formas de marcador de posición admitidas en `format`:

| Forma | Significado |
|-------|-------------|
| `{}` | empalme posicional anónimo |
| `{:spec}` | anónimo con especificador (el especificador se descarta) |
| `{{` / `}}` | `{` / `}` literal escapado |

Los marcadores posicionales (`{0}`) y con nombre (`{x}`) **no** son admitidos
por la eliminación de azúcar de `format(...)`. Utilice `f"{x}"` directamente
para empalmes con nombre.

Regla de aridad: el número de marcadores `{…}` debe coincidir con el número de
argumentos suministrados después de `fmt`. Una discrepancia deja la llamada sin
cambios y la comprobación de tipos informa `undefined function: format`.

### Especificadores de formato en `f"…"` {#format-specifiers-in-f}

A diferencia de la reducción de `format(...)` anterior — que descarta los
especificadores — un **literal f-string sí los procesa**. Se aplican las
siguientes formas al valor interpolado:

| Especificador | Efecto | Ejemplo → salida |
|---------------|--------|------------------|
| `{:?}` | Representación de depuración | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hexadecimal, minúsculas / mayúsculas | `f"{255:x}"` → `ff` |
| `{:b}` | Binario | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Ancho mínimo `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Ancho rellenado con ceros | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Alineación izquierda / derecha | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Alineación centrada | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Precisión decimal (`N` dígitos fraccionarios) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Signo explícito | `f"{42:+}"` → `+42` |

Los números se alinean a la derecha de manera predeterminada; `<`, `>` y `^`
anulan la alineación. La precisión y el ancho se componen
(`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` se acepta y se ignora"}
`f"{31415.9:e}"` imprime `31415.9`, no `3.14159e4`: el especificador se analiza
y se descarta en lugar de rechazarse, por lo que un programa que solicita
notación científica recibe una salida decimal simple sin diagnóstico. Los
protocolos `LowerExp` y `UpperExp` existen en `core/text/format.vr`, pero la
reducción de especificadores de formato aún no despacha hacia ellos.
:::

Las cadenas multilínea sin formato (`"""..."""`) no procesan secuencias de
escape ni realizan interpolación. Las comillas `"` y `""` incrustadas no
necesitan escape; una secuencia de tres o más `"` consecutivas cierra el
literal, y cualquier comilla excedente más allá del `"""` de cierre se conserva
como comillas literales finales:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 comillas de cierre -> 1 " literal + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 comillas de cierre -> 2 "" literales + """)
```

Para cadenas multilínea con interpolación, utilice `f"""..."""` (con empalmes
`{expr}` y segmentos literales sin procesar) o literales multilínea etiquetados
como `sql#"""..."""` (que admiten interpolación `${expr}`).

### Literales etiquetados {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Los literales etiquetados llevan una etiqueta de dominio que asigna un tipo
nominal (`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`,
`ShellCommand`, …) en lugar de `Text` simple. En la canalización predeterminada
de la CLI, `json#` y `sh#` reciben comprobaciones estructurales en tiempo de
análisis sintáctico y `sh#` se reduce directamente a `ShellCommand`; el
análisis completo del contenido en tiempo de compilación mediante
`LiteralRegistry` se ejecuta en `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). Consulte
**[Literales etiquetados](/es/docs/language/tagged-literals)** para ver el
registro completo y los límites actuales de validación.

### Literales de carácter {#character-literals}

```verum
'a'          // escalar Unicode simple
'\n'         // escape
'\\'         // barra invertida
'\''         // apóstrofo
'\x7F'       // byte hexadecimal
'\u{1F600}'  // escalar Unicode por punto de código hexadecimal
```

Los literales de carácter de un solo byte utilizan el prefijo `b` (`b'a'`,
`b'\n'`, `b'\x41'`) y tienen tipo `Byte`.

### Secuencias de escape {#escape-sequences}

| Escape | Significado |
|--------|-------------|
| `\n` | nueva línea |
| `\r` | retorno de carro |
| `\t` | tabulación |
| `\0` | byte nulo |
| `\a` | campana |
| `\b` | retroceso |
| `\f` | salto de página |
| `\v` | tabulación vertical |
| `\\` | barra invertida |
| `\'` | apóstrofo |
| `\"` | comilla doble |
| `\xNN` | byte hexadecimal |
| `\u{NN..NN}` | punto de código Unicode |

Los escapes se procesan en `"..."` y `f"..."`, pero **no** en `"""..."""`,
`f"""..."""` ni en literales etiquetados sin formato (`tag#"""..."""`).

### Literales booleanos {#boolean-literals}

```verum
true   false
```

### Literales adaptativos al contexto {#context-adaptive-literals}

Los literales de color hexadecimal tienen una sintaxis de literal independiente dedicada:

```verum
#FF0000             // color hexadecimal (RGB — 6 dígitos hexadecimales)
#FF0000FF           // color hexadecimal (RGBA — 8 dígitos hexadecimales)
```

Los literales de color hexadecimal toman 6 (RGB) u 8 (RGBA) dígitos
hexadecimales sin sufijo de tipo. Otras formas con sigilo pertenecen a
contextos sintácticos específicos en lugar de ser literales independientes:
`@name(...)` invoca una metafunción en tiempo de compilación (los nombres
desconocidos provocan `E0410`), y `$ident` / `${expr}` son empalmes de
etapas válidos únicamente dentro de bloques `quote { ... }` / `meta`
(`M401` fuera de ellos).

### Comentarios {#comments}

```verum
// comentario de línea
/* comentario de bloque /* se admiten comentarios de bloque anidados */ */
/// comentario de documentación — se adjunta al elemento siguiente
//! comentario de documentación interno — se adjunta al elemento contenedor
```

Los comentarios de bloque (`/* ... */`) **se anidan limpiamente** hasta una
profundidad arbitraria, por lo que puede comentar regiones que ya contengan
comentarios de bloque.

### Operadores {#operators}

Tabla completa de precedencia y sobrecarga de protocolos en
**[Operadores](/es/docs/reference/operators)**. Las familias de alto nivel:

| Familia | Operadores |
|---------|------------|
| Aritméticos | `+` `-` `*` `/` `%` `**` |
| Comparación | `==` `!=` `<` `>` `<=` `>=` |
| Lógicos | `&&` `\|\|` `!` |
| Nivel de bits | `&` `\|` `^` `<<` `>>` `~` |
| Asignación | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Rango | `..` `..=` |
| Tubería (Pipe) | `\|>` |
| Flecha | `->` `=>` |
| Especificación | `implies` `<->` |
| Opcional | `?.` `??` `?` |
| Ruta / miembro | `.` |

Verum utiliza `.` de manera uniforme para rutas de módulos, elementos
asociados, constructores de variantes, acceso a campos y llamadas a métodos —
nunca `::`.

Operadores especiales con comportamiento similar a palabras clave:

- `is` — comprobación de patrón y de tipo (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — conversión / moldeado de tipo (`x as Int`, `x as &T`).
- `in` — comprobación de pertenencia (`k in keys`) e iteración en bucles y cuantificadores.
- `.await` — espera de futuros (`fut.await`).


## Elementos de nivel superior {#top-level-items}

Un archivo (módulo) es una secuencia de elementos. Un **elemento (item)** es
cualquiera de los siguientes:

```verum
mount core.io;                                           // importación (módulo de stdlib)
public type Color is Red | Green | Blue;                 // definición de tipo
public const MAX: Int = 1024;                            // constante
public static mut LOG_LEVEL: Int = 0;                    // estática mutable
module net { /* submódulo anidado */ }                   // submódulo
fn main() { /* … */ }                                    // función
implement Display for Color { /* … */ }                  // implementación de protocolo
context Database { /* … */ }                             // definición de contexto
layer AppLayer { provide Database = Pool.new(); }        // capa de contexto
type Serializable is protocol { /* … */ };               // protocolo (como clase de tipo)
extern "C" { fn c_fn(x: Int) -> Int; }                   // bloque FFI extern
ffi OpenSSL extends Crypto { /* … */ }                   // frontera FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // patrón activo
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // metafunción
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // teorema
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // axioma de marco
@verify(formal) fn critical() { /* … */ }                // elemento con atributo
```

### Visibilidad {#visibility}

`public` es el modificador de visibilidad canónico (`pub` también se acepta
como abreviatura equivalente). El verificador de acceso de módulos distingue
estas formas cuando una declaración llega hasta él:

- `public` — visible desde cualquier módulo.
- `public(cog)` — visible dentro del mismo cog.
- `public(super)` — visible únicamente para el módulo padre inmediato.
- `public(in path)` — visible dentro del módulo nombrado y su subárbol.
- *(ninguno)* o `private` — privado al módulo que lo define.
- `internal` y `protected` — limitados al módulo definitorio por el
  verificador actual. `internal` no es un alias de `public(cog)`; `protected`
  no otorga acceso a tipos implementadores ni a submódulos.

Las importaciones de código fuente pueden rechazar declaraciones restringidas
antes de que se apliquen estas reglas, y algunas rutas de carga de proyectos
no preservan sus restricciones. Véase
**[Módulos → Visibilidad](/es/docs/language/modules#visibility)** para conocer
las limitaciones de importación y acceso calificado.

### Atributos en elementos {#attributes-on-items}

Los elementos pueden ir precedidos de uno o más atributos con `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Véase **[Atributos](/es/docs/language/attributes)** y
**[Registro de atributos](/es/docs/reference/attribute-registry)**.

## Orientado a expresiones {#expression-oriented}

Casi todo es una expresión. `if`, `match`, `{}`, `loop` y las construcciones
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

Un bloque `{ s1; s2; expr }` devuelve `expr`. Un `;` final convierte a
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
let (a, b) = pair;                 // enlace por desestructuración
let mut counter = 0;               // enlace mutable
let Some(user) = find(id) else {   // `let else` — diverge si falla el patrón
    return not_found();
};
counter += 1;                      // asignación
(a, b) = (b, a);                   // asignación por desestructuración
defer cleanup();                   // se ejecuta siempre al salir del ámbito
errdefer log_error();              // se ejecuta solo al salir por error
provide Clock = SystemClock.new(); // provisión de contexto
foo();                             // sentencia de expresión
```

Las sentencias terminan con `;`, excepto las expresiones de tipo bloque en
posición de sentencia (`if`, `match`, `loop`, `{}`), que terminan
automáticamente.

### Posiciones de patrón {#pattern-positions}

Los patrones aparecen en:

- brazos de `match`
- enlaces `let`
- parámetros de función
- guardas `if let` / `while let`
- enlaces de bucles `for`
- `let else` (refutable)
- destinos de asignación por desestructuración

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Véase **[Patrones](/es/docs/language/patterns)** para la gramática completa.

## Fines de línea y punto y coma {#line-endings-and-semicolons}

Los puntos y coma separan las sentencias. La última expresión de un bloque es
su valor y **no** va seguida de `;`. Añadir un `;` la convierte en una
sentencia que evalúa a `()`.

```verum
fn two() -> Int { 1 + 1 }          // devuelve 2
fn unit() -> ()  { 1 + 1; }        // devuelve ()
```

Los saltos de línea no son significativos: un programa en Verum es insensible
a si las sentencias abarcan una línea o muchas.

## Rutas {#paths}

Una **ruta** es una secuencia de identificadores separados por puntos que nombra
un elemento:

| Ruta | Función |
|------|---------|
| `core.io.print` | Función de la biblioteca estándar |
| `core.collections.Map` | Tipo de la biblioteca estándar |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Axioma de marco |
| `self.field` | Instancia actual o módulo actual |
| `super.function` | Elemento del módulo padre |
| `cog.types.User` | Elemento de la raíz del cog actual |

Raíces:

- `core` — la raíz de la biblioteca estándar incluida con cada instalación de
  Verum (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — la raíz del cog (paquete) actual.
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

La invocación con tipos explícitos usa los mismos corchetes angulares, tanto
en posición de tipo como en argumentos de tipo en el sitio de llamada:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **no tiene turbofish al estilo de Rust**: `::<T>` no es sintaxis válida
de Verum en la [referencia de la gramática](/es/docs/reference/grammar-ebnf).
El analizador sintáctico desambigua `foo<T>(args)` de `foo < T` únicamente
mediante anticipación (lookahead).

## Cláusulas de contexto `using` {#using-context-clauses}

La cláusula `using [...]` declara dependencias en tiempo de ejecución
(contextos) y aparece canónicamente después del tipo de retorno de una función
o tipo de función:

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
fn pure_calc() using [!IO, !Random, !State<_>]       // negativo — no debe usarse
fn maybe_track() using [Analytics if cfg.prod]       // condicional
fn tx() using [Database.transactional()]             // transformado
fn dual() using [Database as primary,                // con alias
                 Database as replica]
```

:::note{title="Gramática de transformación de contextos frente a transformadores incluidos"}
La forma de contexto transformado se analiza mediante
`transformed_context = context_path, context_transform, { ... }` con
`context_transform = '.', identifier, ['(', [transform_args], ')']` en la
gramática. La posición de transformación acepta cualquier identificador; nombres
como `transactional()` y `scoped()` ilustran la forma gramatical y no son
transformadores integrados incluidos en `core/`.
:::

Véase **[Sistema de contextos](/es/docs/language/context-system)** para más
detalles.

## Cláusulas `where` y contratos {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Las restricciones de firma y las cláusulas de contrato siguen cuatro formas
distintas:

- **`where T: Bound`** / **`where type U.Item: Bound`** — restricciones de
  tipos genéricos y de tipos asociados.
- **`where meta ...`** — invariantes en tiempo de compilación sobre parámetros
  meta genéricos.
- **`requires` / `ensures` / `decreases` directos** — cláusulas de contrato en
  firmas de funciones y teoremas. Tanto las expresiones unidas por comas
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) como las
  cláusulas repetidas en líneas separadas se analizan sintácticamente y
  conjuntan sus predicados. `decreases m, n` declara una medida de terminación
  lexicográfica.
- **`where ensures ...`** — abreviatura compacta de poscondición
  (`where ensures result >= 0`, o unida por comas
  `where ensures p1, ensures p2`), práctica en firmas de una sola línea. Las
  precondiciones siempre utilizan `requires` directo (`where requires` no se
  analiza sintácticamente).

Cualquier cláusula de contrato puede llevar el prefijo `@ghost` para
especificaciones solo de prueba borradas en tiempo de ejecución, y también se
aceptan literales de contrato `contract#"..."` / `contract#"""..."""`. Véase
**[Verificación → Contratos](/es/docs/verification/contracts)** para la
semántica completa de los contratos.

## Anotaciones y refinamientos {#annotations-and-refinements}

Los tipos y las funciones pueden llevar refinamientos (predicados que deben
cumplirse):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Véase **[Tipos de refinamiento](/es/docs/language/refinement-types)**.

## Asignaciones {#assignments}

La asignación por desestructuración reutiliza la gramática de patrones. Véase
**[Desestructuración](/es/docs/language/destructuring)** para la matriz
completa de formas.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Lo que esta página omite {#what-this-page-omits}

Muchas características tienen sus propias páginas dedicadas. Esta página cubre
la superficie **estructural**: la forma de la gramática y las reglas para los
terminales. Semántica y detalles:

- Tipos: **[Tipos](/es/docs/language/types)**
- Funciones: **[Funciones](/es/docs/language/functions)**
- Patrones: **[Patrones](/es/docs/language/patterns)**
- Memoria: **[Modelo de memoria](/es/docs/language/memory-model)** y **[Referencias](/es/docs/language/references)**
- Asincronía: **[Asincronía y concurrencia](/es/docs/language/async-concurrency)**
- Contextos: **[Sistema de contextos](/es/docs/language/context-system)**
- Pruebas: **[DSL de pruebas](/es/docs/language/proof-dsl)**

## Véase también {#see-also}

- **[Modelo mental y Piedra de Rosetta](/es/docs/getting-started/mental-model)** — mapa rápido de sintaxis desde Rust, TypeScript, Go y C++.
- **[Gramática (EBNF)](/es/docs/reference/grammar-ebnf)** — gramática normativa.
- **[Palabras clave](/es/docs/reference/keywords)** — lista completa de palabras clave.
- **[Operadores](/es/docs/reference/operators)** — tabla de precedencia.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — registro de etiquetas.
