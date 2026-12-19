---
sidebar_position: 1
title: Gramática (EBNF)
description: "La gramática léxica y sintáctica completa de Verum: la especificación autoritativa."
locale: "es"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/es/docs/reference/grammar-ebnf"
---

# Gramática — EBNF {#grammar-ebnf}

Esta página constituye la especificación autoritativa de la sintaxis
concreta de Verum. La gramática EBNF completa tiene algo menos de dos
mil quinientas líneas (versión **3.0**); todo analizador sintáctico,
integración con IDE y herramienta de pruebas del proyecto debe ajustarse
a ella.

:::info{title="Estado"}
Versión 3.0 — Lista para producción · Especificación formal.
Todos los analizadores sintácticos, herramientas de IDE y herramientas
de pruebas **deben** ajustarse a esta gramática.
:::

## Convenciones de lectura {#reading-conventions}

La gramática utiliza **EBNF de estilo ISO** con estos metasímbolos:

| Notación | Significado |
|---|---|
| `=` | definición de regla |
| `,` | concatenación |
| `\|` | alternancia |
| `[...]` | opcional (cero o uno) |
| `{...}` | repetición (cero o más) |
| `(...)` | agrupación |
| `'literal'` o `"literal"` | símbolo terminal |
| `..` | rango de caracteres (p. ej., `'a'..'z'`) |
| `(* ... *)` | comentario en el código fuente |
| `epsilon` | producción vacía |

Los nombres de regla están en **`snake_case`**. Los terminales van entre comillas.

## Principios de diseño codificados en la gramática {#design-principles-encoded-in-the-grammar}

Cada producción refleja una decisión deliberada del lenguaje. Seis
principios impregnan todo el diseño:

1. **Las palabras clave reservadas son exactamente tres** — `let`, `fn`, `is`.
   Todo lo demás es contextual.
2. **Definiciones de tipo unificadas** — `type T is …` abarca registros,
   variantes, protocolos, tipos sigma, alias y existenciales.
3. **Sistema de contextos explícito** — `using [...]` es obligatorio para
   los contextos de los que depende una función.
4. **Referencias en tres niveles** — `&T`, `&checked T`, `&unsafe T`.
5. **Sin macros con sufijo `!`** — toda construcción de tiempo de compilación
   usa `@`.
6. **El operador `is` reemplaza a `matches!()`** — los patrones son de
   primera clase en las expresiones.

---

## Capa 1 — Gramática léxica {#layer-1-lexical-grammar}

### 1.1 Espacios en blanco y comentarios {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Los comentarios de bloque **no** se anidan (es intencional: mantiene el
analizador léxico trivial). Los comentarios de documentación son azúcar
sintáctico superficial (`///` → `@doc("…")`).

### 1.2 Identificadores {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` y `digit` admiten Unicode (`unicode_letter`, `unicode_digit`)
además de ASCII: el código fuente de Verum es completamente compatible con
Unicode. Los nombres de parámetros de tipo siguen por convención el estilo
UpperCamelCase.

### 1.3 Palabras clave {#1-3-keywords}

#### Reservadas (3) {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Estas palabras *nunca* pueden usarse como identificadores bajo ninguna circunstancia.

#### Contextuales (~60) {#contextual-60}

Agrupadas tal como aparecen en la fuente EBNF:

| Grupo | Palabras clave |
|---|---|
| **Primarias** | `type`, `where`, `using` |
| **Flujo de control** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Asíncronía / concurrencia** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **Modificadores** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **Sistema de módulos** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **Varios** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **DSL de pruebas** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **Alineación con el AST** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` no figura en la lista de palabras clave de la gramática: se
trata como un identificador contextual en `impl_item` para que `fn default()`
y `T.default()` sigan analizándose correctamente.

### 1.4 Literales {#1-4-literals}

#### 1.4.1 Numéricos {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

Se permiten guiones bajos en cualquier posición dentro de los dígitos
(`1_000_000`); no se exige ningún guion bajo antes de un sufijo (`42i32`).

#### 1.4.2 Texto {#1-4-2-text}

Verum dispone de **dos formas de literal de texto** (intencionadamente minimalista):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Las comillas triples equivalen **siempre a texto sin procesar y multilínea**.
Para incrustar `"""` literalmente, use cuatro comillas (`"""" ... """"`). La
sintaxis de estilo Rust `r#"…"#` se ha **eliminado deliberadamente**.

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 Cadenas de formato (interpolación) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

Permite incrustar expresiones arbitrarias: `f"x = {x}, y = {y + 1:.3}"`.

#### 1.4.4 Literales etiquetados {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

La etiqueta de formato habilita la **validación de contenido en tiempo de compilación** por categoría:

| Categoría | Etiquetas |
|---|---|
| Intercambio de datos | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Lenguajes de consulta | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Coincidencia de patrones | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Identificadores | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Temporal | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Redes | `ip`, `cidr`, `mac`, `host` |
| Versionado / codificación | `ver`, `semver`, `b64`, `hex`, `pct` |
| Estructurados | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Código / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| Científicos | `chem`, `music`, `geo` |
| Personalizados | cualquier `identifier` |

`json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` — el analizador sintáctico despacha
al validador de la etiqueta y construye el tipo semántico correspondiente
(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) en tiempo de compilación. Un
contenido inválido produce un **error de compilación**, no una excepción en
tiempo de ejecución.

#### 1.4.5 Literales compuestos y adaptativos al contexto {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token       = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 Booleanos {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Operadores {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` y `<->` son conectivos de ESPECIFICACIÓN. Se aceptan en
`requires` y `ensures`; en una expresión ordinaria, `a implies b` se
rechaza: el comprobador informa que el operador requiere una implementación
de protocolo y ningún tipo en `core/` proporciona una. Escriba `!a || b`
para una implicación en tiempo de ejecución.

```verum
fn f(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Para la precedencia completa, véase [Operadores](/es/docs/reference/operators).

### 1.6 Puntuación {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Capa 2 — Gramática sintáctica {#layer-2-syntactic-grammar}

### 2.1 Programas y elementos {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

Una **capa** (*layer*) es un grupo con nombre de enlaces `provide`, y las
capas se componen con `+`:

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

La forma de composición toma las capas de izquierda a derecha; el orden de
inicialización se deriva de las dependencias entre los contextos provistos,
por lo que el orden escrito no coincide con el orden de ejecución.

### 2.2 Visibilidad y atributos {#2-2-visibility-and-attributes}

```ebnf
visibility      = ( 'public' | 'pub' ) , [ visibility_restriction ]
                | 'internal' | 'protected' | 'private' | epsilon ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute   = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` selecciona una **estrategia semántica** en lugar de un solucionador
concreto: el compilador elige un adaptador o portafolio según el enrutador.
Véase [Enrutamiento SMT](/es/docs/verification/smt-routing).

Las catorce estrategias aceptadas se disponen en una escalera estrictamente
monótona de ordinales ν (véase
[Verificación gradual](/es/docs/verification/gradual-verification) para la
escalera completa). La forma de lista encadena una secuencia de respaldo:
`@verify([proof, static, runtime])` ejecuta primero `proof`; si falla,
recurre a `static` y después a `runtime`. Las cadenas se escriben de izquierda
a mayor nivel de confianza; el núcleo rechaza las cadenas que violan la
monotonicidad, como `@verify([runtime, proof])`. `assume` es la vía de escape
fuera de la escalera: usarla en una cadena desactiva la verificación para el
resto de la cadena y queda registrada para auditoría mediante
`verum audit --assumptions`.

#### Clasificación de atributos (la reestructuración arquitectónica) {#attribute-classification-the-architecture-rework}

Los atributos de Verum se dividen en dos clases arquitectónicas:

**1. Atributos tipados internos del compilador** — reconocidos por nombre en
el analizador sintáctico; su forma semántica reside en
`verum_ast::attr::typed::*` porque las pasadas en Rust (TCB / tubería /
recorrido de auditoría / controlador de CLI) despachan sobre ellos en
tiempo de compilación:

| Atributo | Especificación | Sitio de despacho |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | recorrido de auditoría |
| `@quantity(0 \| 1 \| omega)` | §7.6 | comprobador de tipos |
| `@derive(Trait, ...)` | §8.7 | macros de derivación |
| `@cfg(...)` | §3.2 | compilación condicional |
| `@inline` / `@cold` / `@repr(C)` / etc. | varios | sugerencias de generación de código |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + fase 6.5 de ATS-V |

**2. Atributos consultivos del metasistema** — analizados mediante la forma
genérica `identifier(args)`; la validación semántica se realiza en
`core/meta/diakrisis_attrs.vr` (y otros metamódulos). No requiere extensión
del analizador sintáctico; los usuarios pueden definir clasificadores
análogos en sus propios metamódulos:

| Atributo | Especificación | Meta-fn |
|---|---|---|
| `@effect(kind)` | Parte B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Parte B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Parte B §5 | `parse_autopoietic` |
| `@ludic_design` | Parte B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Parte B §10 | `parse_cut_elimination` |

**Principio arquitectónico (V8.1 META1)**: *los atributos tipados están
reservados para el despacho interno del compilador donde importan el
rendimiento o las restricciones de TCB*. Todo marcador consultivo que NO
participe en el despacho en tiempo de compilación se expresa MEJOR a través
del metasistema: cero inflamiento gramatical, extensible por el usuario y una
única fuente de verdad (definición + validación + cadena de documentación +
cita de especificación todo en un único archivo `.vr`).

#### ATS-V `@arch_module(...)` — Sistema de tipos arquitectónicos ATS-V {#ats-v-archmodule-ats-v-architectural-type-system}

El atributo tipado `@arch_module(...)` (según la especificación ATS-V §8)
toma **argumentos con nombre** analizados mediante la forma genérica
`attribute_args = named_arg_list` (sin nueva producción gramatical). Cada
campo reutiliza la sintaxis canónica de Verum: constructores de variante
para campos de tipo suma, literales de lista para colecciones y rutas de
identificadores para referencias.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Constructivo
    cve_closure_V_strategy = certified,          // V — escalera @verify
    cve_closure_E = AuthenticationServer,        // E — Punto de entrada ejecutable
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

La fase ATS-V (la fase de comprobación de tipos arquitectónicos en la
tubería del compilador) analiza los argumentos con nombre de
`@arch_module(...)` en un registro canónico `Shape` (espejo del tipo
`Shape` del lado del núcleo), ejecuta comprobaciones de antipatrones en el
catálogo de 40 patrones (AP-001..AP-040) y emite diagnósticos estructurados
con códigos de error RFC estables bajo un diseño de doble audiencia
(legible por máquina + legible por humanos en la misma superficie).

Véase [Arquitectura como tipos](../architecture-types/index.md) para la
superficie completa del sistema de tipos arquitectónicos y el
[catálogo de antipatrones](../architecture-types/anti-patterns/overview.md)
para la referencia de los 40 patrones.

### 2.3 Módulos e importaciones {#2-3-modules-and-imports}

```ebnf
mount_stmt       = visibility , ( 'mount' | 'link' ) , mount_tree
                 , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment    = identifier | 'self' | 'super' | 'cog' | crate_alias ;
```

### 2.4 Definiciones de tipos — sintaxis unificada `is` {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

Un tipo **inductivo** viene dado por sus constructores y está bien fundado:
todo valor es finito, por lo que la recursión sobre él termina:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Un tipo **coinductivo** viene dado por sus DESTRUCTORES —las observaciones
que pueden hacerse sobre él— y sus valores pueden ser infinitos. Es lo que
producen las funciones `cofix`, y se evalúa por productividad en lugar de
por terminación:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` es una grafía aceptada de la misma idea en forma de registro,
donde cada campo es una observación. Es un identificador ordinario para el
analizador léxico, no una palabra clave:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Registros {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Los tipos registro (como expresiones de tipo) aceptan una extensión
   de fila opcional para el polimorfismo de filas (T1-E). Un registro
   cerrado omite la extensión; un registro extensible captura los campos
   adicionales en la variable de fila. Véase language/row-polymorphism.md
   para la semántica, el predicado `lacks` y la sintaxis splat. *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* forma de rango *)
type Interval is Zero | One   | Seg()  = Zero..One;

// Forma de anotación de tipo — refleja la sintaxis superficial `Path<C>(a, b)`
// usada en todo `core/math/hott.vr`.
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Los nombres de variante viven en su propio espacio de nombres
(`Type.Variant`), por lo que palabras clave reservadas como `loop`,
`merid`, `trunc_path` o `push` son identificadores de constructor válidos.

#### Tipos sigma (pares dependientes) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Protocolos {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Refinamientos {#refinements}

```ebnf
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 Funciones {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generador *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Contratos de funciones en tiempo de ejecución: una SECUENCIA de cláusulas tras la
   signatura, independiente del tipo de retorno — la biblioteca estándar usa
   `requires`/`ensures` directos sobre `public fn` ordinarias de forma generalizada. La
   antigua forma `ensures_clause = 'where' , …` documentada aquí anteriormente es la
   variante de AZÚCAR sintáctico, renombrada a `where_ensures_clause` en la gramática
   canónica; `@ghost` puede prefijar cualquier cláusula (solo de prueba, borrada). *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**El orden de los modificadores** es fijo y la gramática lo impone: `pure → meta(N) → async → cofix → unsafe`.

| Modificador | Efecto |
|---|---|
| `pure` | verificado por el compilador sin efectos secundarios |
| `meta`, `meta(N)` | ejecución en tiempo de compilación; escalonada en el nivel N |
| `async` | devuelve `Future<T>` |
| `cofix` | punto fijo coinductivo; el cuerpo debe ser `copattern_body` |
| `unsafe` | omite las garantías de seguridad |

#### Parámetros {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

Una función síncrona segura puede aplicar `@noescape` a una referencia
administrada con nombre o a un receptor administrado. El préstamo termina en la
frontera de la llamada. Una sobrescritura de protocolo hereda el requisito sobre
el receptor o argumento correspondiente.

### 2.6 Genéricos {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* polimorfismo de contextos *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### Características a nivel de tipo {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7: literales a nivel de tipo y metaaritmética en posición de tipo *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Tipos {#2-7-types}

```ebnf
type_expr  = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;
never_type     = '!' ;
unknown_type   = 'unknown' ;
```

#### Referencias (tres niveles) {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### Tipos de función {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rango 2: el tipo de función cuantifica sus propios parámetros de tipo *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### Tipos de función dependiente (Π) {#dependent-function-types-π}

No existe una producción `Pi`, porque no existe sintaxis superficial `Pi`.
`Π` es el nombre en el núcleo para el tipo de función dependiente; un programa
escribe la propia función dependiente y deja que se elabore:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

Ambas formas se elaboran al mismo nodo `Ty::Pi`. `type X is Pi (n: Int) . T;`
es un error de análisis sintáctico: el analizador se detiene en el `.`. Véase
[tipos dependientes](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Jerarquía de universos {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` es la jerarquía predicativa.
- `Prop : Type(1)` clasifica las proposiciones; la comprobación de universos por sí sola no establece el borrado de pruebas.
- `max(u, v)` conserva ambos operandos de nivel. `imax` no es compatible.
- El polimorfismo de niveles usa `universe u` o `u: Level` en los genéricos.

Véase [language/universes.md](../language/universes.md).

#### Tipos tensoriales (arreglos tipados por forma) {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params: dimensiones en tiempo de compilación separadas por comas; cada una es un
   literal entero, un identificador enlazado de clase Nat o una expresión de metaaritmética.
   Forma genérica equivalente: Tensor<T, [d1, d2, ...]>. *)
```

Dos formas equivalentes:

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

La representación subyacente es un único `Type::Tensor { element, shape, strides }`.
La validación de formas para `reshape` / `matmul` / `broadcast` la realiza
`tensor_shape_checker`. Véase [language/tensor-types.md](../language/tensor-types.md).

#### Linealidad en definiciones de tipo {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Se adjunta a `type_def` (véase §2.4). `linear T` debe consumirse exactamente
una vez; `affine T` como máximo una vez. Los tipos sin calificador no tienen
restricciones. La regla de contagio propaga la linealidad hacia arriba a través
de campos/variantes; véase [language/linearity.md](../language/linearity.md).

#### Cúbico / dependiente {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generaliza Path<A>(a,b) a constructores de tipo dependiente
                        arbitrarios indexados por valores en tiempo de ejecución:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Tipos restringidos por capacidades {#capability-restricted-types}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_name = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                | identifier ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Regla de subtipado: `T with [A, B, C] <: T with [A, B]` cuando las capacidades
forman un superconjunto.

### 2.8 Protocolos e implementaciones {#2-8-protocols-and-implementations}

```ebnf
protocol_item   = protocol_function
                | protocol_type
                | protocol_const
                | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type     = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , [ where_clause ] , [ default_type ] , ';' ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Bloque de implementación — admite especialización y elementos predeterminados *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (implementación inherente) *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* Enlace de tipo asociado dentro de bloques `implement` / `protocol`.        *)
(* Distinto del `type_def` de nivel superior (§2.4): solo el enlace de tipo   *)
(* asociado usa `=`. Las definiciones de tipo de nivel superior SIEMPRE usan `is`. *)
(*                                                                            *)
(* Ejemplo:                                                                   *)
(*   implement Iterator for Range {                                           *)
(*       type Item = Int;            (* esta producción *)                    *)
(*       fn next(&mut self) -> ... { ... }                                    *)
(*   }                                                                        *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Contextos {#2-9-contexts}

#### Definiciones de contexto {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Protocolos de contexto de doble clase {#dual-kind-context-protocols}

```ebnf
(* Forma primaria *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternativa (simetría completa con las definiciones de tipo) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Un protocolo de contexto puede usarse **tanto** como cota de tipo (`T: Logger`,
0 ns) como contexto inyectable (`using [Logger]`, 5–30 ns).

#### Cláusulas de contexto (el sistema `using [...]` — 5 formas) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // transformado
        Logger as primary,                      // con alias
        Analytics if cfg.analytics_enabled,     // condicional
        !Random,                                // negativo — prohíbe Random
    ]
{ ... }
```

#### Grupos de contextos y `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

```verum
using Pure = [!IO, !State<_>, !Random];
provide Database = db in { fetch_user(id) };
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* Una declaración EXTERNA puede terminar en `...`, reflejando el prototipo de C que
   describe: `int open(const char *path, int oflag, ...)`. Solo una externa:
   el cuerpo de una función Verum no tiene forma de leer la cola, y una llamada
   que pase una es rechazada. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

(* Contratos de frontera *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

Toda frontera FFI lleva un **contrato tipado**: precondiciones, poscondiciones,
anotaciones de efectos de memoria, seguridad de hilos, protocolo de errores y
transferencia de propiedad. Véase [FFI](/es/docs/language/ffi).

### 2.11 Expresiones {#2-11-expressions}

La escalera de precedencia, de arriba abajo (enlace más débil → enlace más fuerte):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* asoc. derecha *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* índice de tupla *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagación *)

(* `as` NO es postfijo: un operador prefijo enlaza más fuerte que él, de modo *)
(* que `-a as Int` es `(-a) as Int`. Véase cast_expr en §2.10.                *)
```

:::warning{title="Sin comparaciones encadenadas"}
`a < b < c` se analiza como `(a < b) < c` (asociativo por la izquierda), lo que
produce un error de tipos. Use `a < b && b < c`. La gramática rechaza
deliberadamente las cadenas al estilo de Python por predictibilidad.
:::

#### Asignación con desestructuración {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Expresiones primarias {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr     = 'inject' , path ;
```

`using [Log]` hace invocable `Log.note(..)` por nombre; `inject Log` nombra la
INSTANCIA, para pasarla o almacenarla.

#### Flujo de control {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* cadenas if-let (semántica RFC 2497) *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### Clausuras {#closures}

```ebnf
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asíncronía / concurrencia estructurada {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Literales de flujo y comprensiones {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / metaprogramación por etapas {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* un $ por cada nivel de etapa escapado *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` se inserta en el `quote` inmediatamente envolvente (etapa N−1);
`$$var` en el padre (N−2); `$$$var` en N−3; y así sucesivamente.

#### Cuantificadores (especificaciones y pruebas) {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Se admiten tres formas: basada en tipos, basada en colecciones y combinada.

#### `typeof` y comprobación de patrón {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* información de tipo en tiempo de ejecución *)

(* `is` es una alternativa de comparison_expr (§2.10): enlaza como *)
(* `==` y `<`, y toma un PATRÓN a su derecha.                        *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Patrones {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern   = range_bound , range_op , [ range_bound ]
                | range_op , range_bound ;
```

#### Patrones activos (estilo F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* total, sin parámetros *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* parcial, sin parámetros *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* con parámetros *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Los patrones totales devuelven `Bool`; los patrones parciales devuelven `Maybe<T>` para
la extracción.

### 2.13 Sentencias {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 Constantes y estáticos {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Metaprogramación {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Invocación de macro — solo prefijo @ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Funciones integradas de tiempo de compilación *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Prioridad de análisis sintáctico del prefijo `@` (resuelta por el analizador):
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin` (donde `builtin ∈ {const, cfg, file, …}`) → **meta_function**
4. `@name` aislado → **at_literal**

### 2.16 Propiedades de tipo (introspección en tiempo de compilación) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

Las propiedades de tipo son la superficie canónica para la disposición de memoria
y la identidad declaradas.

### 2.17 Funciones integradas (sin sufijo `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Estas son **funciones**, no macros. `print(f"x = {x}")` — nunca `print!()`.

### 2.18 Pruebas formales y verificación (Sección 2.19 en la EBNF) {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma comparten una misma superficie: la antigua producción de
   orden fijo cubría solo una fracción de lo que usan el analizador y la
   biblioteca estándar. Nótese [ generics ] — forma con corchetes angulares;
   la antigua cita sin corchetes [ generic_params ] era un defecto de la
   especificación. *)
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* La prueba de un teorema adopta dos formas, y ambas están en uso —
   contadas en el árbol de código: 381 cuerpos delimitados por llaves frente
   a 38 sin ellas. Ambas llaves son obligatorias; la falta de la llave de
   cierre es E029. *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

axiom_decl     = 'axiom'     , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

(* Los axiomas también pueden aparecer dentro de cuerpos de protocolo (T1-R) — se
   convierten en obligaciones de prueba en cada sitio `implement`, realizando la
   semántica de teoría de modelos de los protocolos: una implementación ES un
   modelo de la teoría si y solo si cada axioma se cumple sobre sus operaciones concretas. *)
corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;
tactic_decl    = 'tactic'    , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                    , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;
proof_justification = 'by' , ( tactic_expr | identifier ) ;

(* Combinadores de tácticas — véase Verificación → DSL de tácticas *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` admite TANTO la forma de bloque como la forma de lista estilo Lean *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Cadenas calculacionales *)
calc_chain =
    'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step =
    calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

| | |
|---|---|
| `theorem sum_first_n(n: Int { self >= 0 })` |  |
| `-> sum(0..=n) == n * (n+1) / 2` |  |
| `{` |  |
| `proof by induction n {` |  |
| `case 0 => qed` |  |
| `case k + 1 => calc {` |  |
| `sum(0..=k+1)` |  |
| `== { by unfold sum }` |  |
| `sum(0..=k) + (k+1)` |  |
| `== { by ih }` |  |
| `k*(k+1)/2 + (k+1)` |  |
| `== { by ring }` |  |
| `(k+1)*(k+2)/2` |  |
| `}` |  |
| `}` |  |
| `}` |  |

---

## Capa 3 — Recuperación de errores {#layer-3-error-recovery}

Las estrategias de recuperación del analizador sintáctico están codificadas en la
gramática para que las herramientas se comporten de forma coherente entre
implementaciones.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

Puntos de recuperación: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. El analizador salta tokens hasta alcanzar uno y reanuda el análisis,
emitiendo un único diagnóstico por recuperación (sin cascadas).

---

## Referencias cruzadas {#cross-references}

| Si desea leer sobre… | Véase |
|---|---|
| Recorrido accesible de estas producciones | [Lenguaje → Sintaxis](/es/docs/language/syntax) |
| Superficie del sistema de tipos | [Lenguaje → Tipos](/es/docs/language/types), [Tipos de refinamiento](/es/docs/language/refinement-types), [Tipos dependientes](/es/docs/language/dependent-types) |
| Patrones en profundidad | [Lenguaje → Patrones](/es/docs/language/patterns) |
| Funciones y contratos | [Lenguaje → Funciones](/es/docs/language/functions) |
| Referencias y CBGR | [Lenguaje → Referencias](/es/docs/language/references), [CBGR](/es/docs/language/cbgr) |
| Semántica del sistema de contextos | [Lenguaje → Sistema de contextos](/es/docs/language/context-system) |
| Asíncronía / nursery / select | [Lenguaje → Asíncronía](/es/docs/language/async-concurrency) |
| Sistema de macros / quote | [Lenguaje → Metaprogramación](/es/docs/language/meta/overview) |
| Contratos de frontera FFI | [Lenguaje → FFI](/es/docs/language/ffi) |
| Semántica de la DSL de pruebas | [Verificación → Pruebas](/es/docs/verification/proofs) |
| Tabla de precedencia de operadores | [Referencia → Operadores](/es/docs/reference/operators) |
| Índice completo de palabras clave | [Referencia → Palabras clave](/es/docs/reference/keywords) |
| Semántica de atributos | [Referencia → Registro de atributos](/es/docs/reference/attribute-registry) |

## Herramientas {#tooling}

```bash
verum grammar dump            # no existe — véase la nota más abajo
verum grammar search <rule>   # no existe — véase la nota más abajo
verum grammar validate FILE   # no existe — véase la nota más abajo
verum disasm --show-tokens    # no existe — véase la nota más abajo
```

:::warning{title="Ninguno de estos cuatro comandos existe"}
Inspeccione los comandos con:

```
$ verum grammar          # no existe
error: unrecognized subcommand 'grammar'
$ verum disasm           # no existe
error: unrecognized subcommand 'disasm'
verum --help    ->  neither name appears
```

Para comprobar un archivo frente a la gramática actualmente, use `verum check FILE`:
analiza sintácticamente y comprueba tipos, y los errores de sintaxis se informan con
la producción esperada. Para consultar la gramática, lea `grammar/verum.ebnf`; es la
fuente de verdad declarada del proyecto y se mantiene sincronizada con el analizador
sintáctico mediante medición.
:::

## Versión {#version}

Esta página refleja la versión **3.0** de la gramática — 2423 líneas de EBNF.
Las revisiones futuras se anunciarán en el blog y se enlazarán desde aquí.
