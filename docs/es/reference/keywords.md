---
sidebar_position: 2
title: Palabras clave
description: Referencia completa de 3 niveles de las palabras clave reservadas, no enlazables y contextuales de Verum.
locale: "es"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/es/docs/reference/keywords"
---

# Palabras clave {#keywords}

Verum mantiene su gramática básica compacta y, al mismo tiempo, deja margen para
los identificadores cotidianos. Comprender qué palabras puedes usar como nombres
de variable se reduce a **tres niveles**:

1. **Palabras clave reservadas centrales (3)** — `let`, `fn`, `is`. Reservadas en todas partes.
2. **Rechazadas en posición de enlace (51 adicionales; 54 no enlazables en total)** —
   tokens que no pueden enlazarse como una variable simple en `let <name> = ...`,
   parámetros de función o enlaces de patrones (`45` palabras clave `E071` más, además de
   `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Palabras clave contextuales** — palabras que solo adquieren un significado especial
   en posiciones gramaticales concretas y siguen siendo identificadores válidos en cualquier otro lugar.

```verum
// Nivel 1 y Nivel 2 — rechazadas en posición de enlace
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Nivel 3 — palabras clave contextuales utilizables como variables ordinarias
let protocol = 6;        // correcto
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Coincidencia por token completo"}
Las palabras clave se comparan como tokens completos. Cualquier identificador más
largo que comience por una palabra clave —como `fn_pointer`, `is_valid`,
`view_id` o `match_count`— es un identificador ordinario en todas partes.
:::

---

## Inicio rápido {#quick-start}

Observa las tres palabras clave reservadas centrales de Verum (`let`, `fn`,
`is`) junto con la coincidencia de tipos suma y los identificadores
contextuales (`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Nivel 1 — Palabras clave reservadas centrales (3) {#tier-1-core-reserved-keywords-3}

Estos tres tokens forman la columna vertebral estructural de la sintaxis de Verum
y **nunca** pueden aparecer como identificadores en ninguna posición:

| Palabra clave | Rol |
|---|---|
| `let` | Enlace de variables y patrones (`let x = ...;`). |
| `fn` | Definición de funciones y generadores (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Separador unificado de definición de tipos (`type T is ...;`) y operador de comprobación de patrones (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // válido — coincidencia solo por token completo
let is_ready = true;        // válido
```

---

## Nivel 2 — Rechazadas en posición de enlace (51 adicionales; 54 no enlazables en total) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Junto con `let`, `fn` e `is`, el analizador sintáctico actual
(`crates/verum_fast_parser/src/pattern.rs`) rechaza **51 tokens adicionales** en
posición de enlace de variables (`let <name> = ...`, parámetros de función y
enlaces de patrones desestructurados), lo que da un total de **54 identificadores no enlazables**.

### 45 palabras clave `E071` adicionales {#45-additional-e071-keywords}

Intentar enlazar cualquiera de las siguientes 45 palabras (o las 3 palabras clave
de Nivel 1 anteriores — **48 palabras `E071` en total**) falla con
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Categoría | Palabras clave |
|---|---|
| **Flujo de control (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Enlaces, conversiones y patrones (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Declaraciones y visibilidad (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asincronía, errores y limpieza (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Seguridad, FFI e inyección (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Tipos, linealidad y recursión (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verificación y estadificación (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Palabras cotidianas en inglés que provocan E071"}
Ten cuidado con los sustantivos y adjetivos cortos en inglés de la tabla anterior
al nombrar variables o enlaces de bucle: `view`, `checked`, `match`, `in`, `as`,
`async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`, `quote`,
`linear`, `unknown` y todas las palabras clave de flujo de control (`if`, `else`,
`for`, `while`, `loop`, `break`, `continue`, `return`) fallan con `E071` en
posición de enlace. Renómbralas con un sustantivo o sufijo descriptivo (por
ejemplo, `view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 tokens especiales de enlace, literal y receptor {#6-special-binding-literal-and-receiver-tokens}

Seis tokens léxicos adicionales no pueden enlazarse como variables simples porque
tienen significados dedicados de patrón, literal o receptor:

| Token | Por qué no puede enlazar una variable simple |
|---|---|
| `mut` | Modificador de enlace mutable (`let mut x = 1;`); requiere un identificador después. |
| `ref` | Modificador de enlace por referencia (`let ref x = v;`); requiere un identificador después. |
| `true` | Literal booleano; se analiza como un patrón literal en lugar de un enlace de variable. |
| `false` | Literal booleano; se analiza como un patrón literal en lugar de un enlace de variable. |
| `self` | Valor receptor del método y segmento de ruta del módulo actual; no es un patrón de enlace `let`. |
| `Self` | Tipo implementador dentro de bloques `protocol` e `implement`; no es un patrón de enlace `let`. |

```verum
// Los 6 fallan en posición de enlace `let` simple:
// let mut = 1;     // espera un nombre de enlace después de `mut`
// let ref = 1;     // espera un nombre de enlace después de `ref`
// let true = 1;    // patrón literal refutable (E429)
// let self = 1;    // `self` inesperado en patrón
// let Self = 1;    // `Self` inesperado en patrón
```

---

## Nivel 3 — Palabras clave contextuales {#tier-3-contextual-keywords}

Las palabras clave contextuales adoptan su significado de palabra clave únicamente
en las posiciones gramaticales que las esperan. Se dividen en dos grupos: tokens
léxicos dedicados que el analizador de patrones admite como nombres de enlace e
identificadores contextuales exclusivos del analizador sintáctico que son tokens
`Ident` ordinarios para el analizador léxico.

### Palabras clave léxicas contextuales (58 tokens) {#contextual-lexer-keywords-58-tokens}

Estos 58 tokens están declarados en `crates/verum_lexer/src/token.rs` y son
admitidos en posición de enlace por `crates/verum_fast_parser/src/pattern.rs`:

| Grupo | Palabras clave |
|---|---|
| **Visibilidad (2)** | `internal`, `protected` |
| **Módulos y declaraciones (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modificadores y estadificación (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asincronía, flujos y comprensiones (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Contratos y verificación (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL de pruebas y cuantificadores (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Tácticas de prueba integradas (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Advertencia en posición de expresión para iniciadores de sentencias y cláusulas"}
Aunque los 58 tokens anteriores superan el análisis de patrones en `pattern.rs`,
un subconjunto de iniciadores de declaraciones y cláusulas —`await`, `axiom`,
`corollary`, `implement`, `lemma`, `module`, `provide`, `pure`, `theorem` y
`using`— **no** se analizan como expresiones primarias simples, y `spawn`,
`yield`, `forall` y `exists` inician sus formas de expresión cuando aparecen al
comienzo de una expresión. Evita usar esas 14 palabras como nombres de variables
locales; nombres contextuales cotidianos como `protocol`, `context`, `meta`,
`result`, `layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`,
`stream`, `select`, `nursery`, `recover`, `internal`, `protected`, `volatile`,
`cases`, `proof`, `ring`, `auto` y `requires` funcionan sin problemas tanto como
enlaces como en expresiones.
:::

Notas sobre tokens contextuales clave:

- **`cog`**: palabra clave canónica del módulo raíz (`cog.math.Vector`, `public(cog)`).
  El analizador léxico también acepta `crate` como alias de compatibilidad que
  produce el mismo token `TokenKind::Cog`, aunque `cog` es la grafía canónica
  en Verum.
- **`link`**: sinónimo aceptado de `mount` en `mount_stmt`; prefiere `mount` en
  código nuevo.
- **`layer`**: agrupa sentencias `provide` en capas de contexto componibles
  (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: modificador de tipo puntero para E/S mapeada en memoria
  (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: prefijos de comprensión y flujo
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); utilizables
  como identificadores ordinarios siempre que no vayan seguidos de `{` o `[`.
- **`select`, `nursery`, `calc`**: formas de expresión cuando van seguidas de `{`
  (u opciones y `{`), e identificadores ordinarios en caso contrario (p. ej., `select(fd)`).
- **`result`**: hace referencia al valor de retorno dentro de las poscondiciones
  `ensures`, y sigue siendo un nombre válido de variable local en cualquier otro lugar.

### Identificadores contextuales exclusivos del analizador sintáctico {#parser-only-contextual-identifiers}

Estas palabras son **identificadores ordinarios** (`TokenKind::Ident`) para el
analizador léxico. El analizador sintáctico las comprueba por su grafía
únicamente en una posición sintáctica específica, por lo que son nombres de
variable, parámetro y función completamente irrestrictos en cualquier otro lugar:

| Palabra | Posición gramatical donde actúa como palabra clave |
|---|---|
| `default` | Modificador de elemento sobrescribible dentro de bloques `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Definición de tipo coinductivo de estilo registro (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Alias contextual de `implement` en tipos de protocolo estáticos (`fn f(x: impl Display)`). |
| `biased` | Expresión `select` con orden de prioridad (`select biased { ... }`). |
| `on_cancel` | Manejador de cancelación adjunto a un bloque `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Declaración de táctica de prueba personalizada (`tactic my_tactic(...) { ... }`). |
| `from` | Premisa o fuente de testigo en `obtain`, `corollary` y contratos de teoremas. |
| `given` | Cláusula de hipótesis en declaraciones `theorem` y `lemma`. |
| `ghost` | Prefijo de cláusula de contrato borrada exclusiva de pruebas en declaraciones `theorem` y `lemma`. |
| `some` | Prefijo de tipo existencial (`some I: Iterator<Item = Int>`). |
| `dyn` | Prefijo de tipo de objeto de protocolo dinámico (`dyn Display`). |
| `universe` | Parámetro de nivel de universo en genéricos (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Universo de tipos (`Type`, `Type(0)`, `Type(u)`) y anotación de clase (`F: Type -> Type`). |
| `Prop` | Universo de proposiciones irrelevantes para la prueba (`Prop : Type(1)`). |
| `Level` | Anotación de clase de nivel de universo (`u: Level`). |
| `max` | Máximo de nivel de universo (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // identificador ordinario fuera de `implement`
let tactic = "greedy";  // identificador ordinario fuera de declaraciones de tácticas
let from = 0;           // identificador ordinario fuera de cláusulas de prueba
```

---

## Tokens de variante integrados del preludio (4) {#built-in-prelude-variant-tokens-4}

Cuatro nombres de variante en mayúscula del preludio también se analizan
léxicamente como tokens dedicados en `crates/verum_lexer/src/token.rs` para que
los patrones y expresiones de `Maybe<T>` y `Result<T, E>` se analicen
directamente sin ambigüedad:

```
Some    None    Ok    Err
```

En conjunto, la enumeración `TokenKind` del analizador léxico define **116**
tokens de palabras clave y variantes: **3** reservadas centrales + **51**
no enlazables adicionales + **58** palabras clave léxicas contextuales + **4**
tokens de variante del preludio.

---

## Tokens que no son palabras clave {#tokens-that-are-not-keywords}

Varios símbolos y palabras habituales en otros lenguajes **no** son palabras
clave en Verum:

- **`!`**: token de operador (NOT lógico en expresiones) y tipo nunca/fondo en
  posición de tipo (`fn diverge() -> !`). Verum no tiene macros con sufijo `!`.
- **`null`**: no es una palabra clave. Usa `Maybe.None` en código seguro, o
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` para punteros crudos.
- **`Pi`**: no es una palabra clave. Las funciones dependientes se escriben como
  declaraciones `fn` ordinarias (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: no se admite en expresiones de nivel de universo (usa `max(u, v)`).
- **`struct`, `enum`, `trait`**: no son palabras clave de Verum — Verum usa
  definiciones unificadas `type Name is ...;` (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Referencia gramatical {#grammar-reference}

Las producciones autorizadas de palabras clave se encuentran en la
especificación [Gramática (EBNF)](/es/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Véase también {#see-also}

- **[Gramática (EBNF)](/es/docs/reference/grammar-ebnf)** — producciones léxicas y sintácticas completas.
- **[Sintaxis](/es/docs/language/syntax)** — recorrido guiado por la sintaxis de Verum.
- **[Operadores](/es/docs/reference/operators)** — precedencia y asociatividad de operadores.
- **[Funciones integradas](/es/docs/reference/builtins)** — funciones proporcionadas por el compilador sin `!`.
