---
sidebar_position: 1
title: Gramática (EBNF)
description: "La gramática léxica y sintáctica completa de Verum: la especificación autoritativa."
locale: "es"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/es/docs/reference/grammar-ebnf"
---

# Gramática — EBNF {#grammar-ebnf}

La gramática formal (`grammar/verum.ebnf`) define la sintaxis superficial completa
de Verum; cada analizador sintáctico, integración de IDE y herramienta de pruebas
del proyecto se ajusta a ella.

:::info{title="Especificación autoritativa"}
Versión 3.0 — Especificación formal de la gramática.
Todos los analizadores sintácticos, herramientas de IDE y herramientas de pruebas se ajustan a `grammar/verum.ebnf`.
:::

## Inicio rápido {#quick-start}

Observa las producciones EBNF centrales de Verum (tipo suma `type ... is`, expresión `match`,
literal de formato `f"..."` y `fn main()`) funcionando juntas en un mismo archivo:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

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

Cada producción refleja una decisión deliberada del lenguaje. Seis principios recorren toda la gramática:

1. **Vocabulario reservado central mínimo** — `let`, `fn` e `is` son las 3 palabras
   clave reservadas centrales, junto con 51 tokens adicionales rechazados en posición
   de enlace de variables (54 identificadores no enlazables en total); todas las demás
   palabras clave son contextuales. Véase [Palabras clave](/es/docs/reference/keywords).
2. **Definiciones de tipos unificadas** — `type T is …` cubre registros, variantes,
   protocolos, tipos sigma, tipos inductivos y coinductivos, alias y existenciales.
3. **Sistema de contextos explícito** — `using [...]` declara los contextos en tiempo
   de ejecución de los que depende una función.
4. **Referencias de tres niveles** — `&T`, `&checked T`, `&unsafe T`.
5. **Sin macros con sufijo `!`** — toda construcción en tiempo de compilación usa `@`.
6. **El operador `is` reemplaza a las macros de prueba de patrones** — los patrones son
   de primera clase en las expresiones (`value is Some(x)`).

---

## Capa 1 — Gramática léxica {#layer-1-lexical-grammar}

### 1.1 Espacios en blanco y comentarios {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Los comentarios de bloque **se anidan** a profundidad arbitraria (`/* externo /* interno */ sigue externo */`),
rastreados iterativamente con espacio de pila `O(1)` por el escáner nativo en Rust puro
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Los comentarios de documentación son azúcar sintáctico superficial (`///` → `@doc("…")`).

### 1.2 Identificadores {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` y `digit` admiten Unicode (`unicode_letter`, `unicode_digit`)
además de ASCII: el código fuente de Verum es completamente compatible con Unicode.
Por convención, los nombres de parámetros de tipo usan UpperCamelCase.

### 1.3 Palabras clave {#1-3-keywords}

#### Reservadas centrales (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Estos tres tokens centrales están reservados en todo lugar y nunca pueden usarse como
identificadores.

#### Grupos de palabras clave de la gramática y `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Tokens del analizador léxico reservados en posición de enlace que no pertenecen a los grupos anteriores *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

En posición de enlace de variables (`let <name> = ...`, parámetros de función y
enlaces de patrones), **54 identificadores no son enlazables**:

- Las **3 palabras clave reservadas centrales**: `let`, `fn`, `is`.
- **45 palabras clave adicionales rechazadas con `error<E071>`** en
  `crates/verum_fast_parser/src/pattern.rs` (48 palabras clave `E071` en total,
  incluidas las palabras de flujo de control, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 tokens especiales de patrón, literal o receptor**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Véase [Palabras clave](/es/docs/reference/keywords) para la clasificación completa en 3 niveles
de todas las palabras clave reservadas, no enlazables y contextuales.

`default` no es una palabra clave del analizador léxico: se analiza como un identificador ordinario
y se comprueba contextualmente dentro de `impl_item` para que `fn default()` y `T.default()`
se analicen limpiamente. `cog` es la palabra clave canónica de módulo raíz; `crate_alias = 'crate'`
se tokeniza al mismo token por compatibilidad.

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

Los guiones bajos se permiten en cualquier lugar dentro de los dígitos (`1_000_000`); no
se requiere guion bajo antes de un sufijo decimal, octal o binario (`42i32`).
Los literales hexadecimales usan un guion bajo antes de un sufijo (`0xFF_u8`) para evitar
ambigüedad con dígitos hexadecimales. El analizador léxico también admite flotantes científicos sin
punto decimal (`1e10`) y flotantes hexadecimales IEEE 754 (`0x1.8p10`).

#### 1.4.2 Texto, bytes y caracteres {#1-4-2-text-bytes-and-characters}

Verum tiene **dos formas de literal de texto** (intencionadamente mínimas):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Las comillas triples (`"""..."""`) son **siempre sin procesar (raw) y multilínea**. Para incrustar
`"""` literalmente, duplique las comillas (`"""" ... """"`). Las cadenas sin procesar de estilo Rust `r#"…"#`
no forman parte de la sintaxis canónica. Los literales de un solo byte (`b'x'`,
`b'\n'`, `b'\x41'`) producen un `Byte` (`UInt8`) y son válidos tanto en
expresiones como en patrones.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Cadenas de formato (interpolación) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Se pueden interpolar expresiones arbitrarias: `f"x = {x}, y = {y + 1:.3}"`.
La forma de comillas triples `f"""..."""` combina texto multilínea sin procesar con interpolación `{...}`.

#### 1.4.4 Literales etiquetados {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

La etiqueta de formato asigna un tipo semántico nominal dedicado por categoría:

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
| Código / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Científico | `chem`, `music`, `geo` |
| Personalizado | cualquier `identifier` |

Durante la comprobación de tipos, las etiquetas como `json#"…"`, `sql#"""…"""`,
`rx#"…"` y `url#"…"` reciben sus tipos semánticos correspondientes (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) en lugar de `Text`. La validación de contenido en
tiempo de compilación mediante `LiteralRegistry` se ejecuta en
`MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
mientras que el flujo predeterminado de la CLI `verum check` / `verum run`
actualmente asigna el tipo nominal sin validar el contenido del literal; véase
[Literales etiquetados](/es/docs/language/tagged-literals).

#### 1.4.5 Literales compuestos y adaptativos al contexto {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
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
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` y `<->` son conectivos de especificación aceptados en `requires`,
`ensures` y proposiciones de prueba. En una expresión ordinaria en tiempo de ejecución,
escriba `!a || b` para la implicación.

```verum
fn preserve_positive(x: Int) -> Int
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

Una **capa** (`layer`) es un grupo con nombre de enlaces `provide`, y las capas
se componen con `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

La forma de composición toma las capas de izquierda a derecha; el orden de inicialización
se deriva de las dependencias entre los contextos provistos, por lo que
el orden escrito no es el orden de ejecución.

### 2.2 Visibilidad y atributos {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` selecciona una **estrategia semántica** en lugar de un solucionador
en particular — el compilador elige un adaptador o portafolio según el enrutador.
Véase [Enrutamiento SMT](/es/docs/verification/smt-routing).

Las trece estrategias canónicas en `verify_strategy` están dispuestas en una
escala ν-ordinal estrictamente monótona (véase
[Verificación gradual](/es/docs/verification/gradual-verification) para
la escala completa). La forma de lista encadena una secuencia de respaldo:
`@verify([proof, static, runtime])` ejecuta primero `proof`; si falla
recurre a `static` y luego a `runtime`. Las cadenas se escriben
de mayor confianza a menor confianza; el núcleo rechaza cadenas que violen la monotonicidad
como `@verify([runtime, proof])`.

#### Clasificación de atributos {#attribute-classification}

Los atributos de Verum se dividen en dos clases arquitectónicas:

**1. Atributos tipados internos del compilador** — reconocidos por su nombre en
el analizador sintáctico; su forma semántica reside en
`verum_ast::attr::typed::*` porque las pasadas del compilador (TCB, pipeline,
recorrido de auditoría y controlador CLI) despachan sobre ellos en tiempo de compilación:

| Atributo | Rol | Sitio de despacho |
|---|---|---|
| `@verify(strategy)` | Selección de la escala de verificación | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Axioma de marco de límite confiable | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Puente de traducción entre marcos | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Extracción de programa, testigo y contrato | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Anotación de promulgación áctica | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Marcador de accesibilidad de Diakrisis | recorrido de auditoría |
| `@quantity(0 \| 1 \| omega)` | Multiplicidad cuantitativa de tipos | verificador de tipos |
| `@derive(Protocol, ...)` | Derivación de protocolos | macros de derivación |
| `@cfg(...)` | Compilación condicional (cubre un elemento, o `@cfg(...) { ... }`) | pasada de compilación condicional |
| `@inline` / `@cold` / `@repr(C)` / etc. | Sugerencias de generación de código y disposición | generación de código |
| `@arch_module(...)` | Forma arquitectónica de módulo [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` y la fase del compilador ATS-V |

**2. Atributos informativos del metasistema** — analizados mediante la forma genérica
`identifier(args)`; la validación semántica reside en
`core/meta/diakrisis_attrs.vr` (y otros metamódulos). No se requiere ninguna
extensión del analizador sintáctico, y los usuarios pueden definir clasificadores análogos
en sus propios metamódulos:

| Atributo | Rol | Metafunción |
|---|---|---|
| `@effect(kind)` | Marcador de categoría computacional áctica | `parse_effect_attr` |
| `@infinity_category(level)` | Marcador de nivel categórico superior | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Anotación de sistema autopoiético | `parse_autopoietic` |
| `@ludic_design` | Clasificación de diseño lúdico | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Cota de normalización por eliminación de cortes | `parse_cut_elimination` |

**Principio arquitectónico:** *los atributos tipados se reservan para el
despacho interno del compilador donde importan el rendimiento o las restricciones de TCB*.
Los marcadores informativos que no participan en el despacho interno del compilador pertenecen
al metasistema — cero saturación de la gramática, extensibles por el usuario y una única fuente
de verdad en código fuente `.vr`.

#### ATS-V `@arch_module(...)` — Sistema de tipos arquitectónico {#ats-v-archmodule-architectural-type-system}

El atributo tipado `@arch_module(...)` acepta **argumentos con nombre** analizados mediante
la forma genérica `attribute_args = named_arg_list` (sin nueva producción gramatical).
Cada campo reutiliza la sintaxis canónica de Verum: constructores de variantes para campos
de tipo enumerado, literales de lista para colecciones y rutas de identificadores para referencias.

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
    cve_closure_V_strategy = certified,          // V — escala @verify
    cve_closure_E = AuthenticationServer,        // E — Punto de entrada ejecutable
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

La fase ATS-V analiza los argumentos con nombre de `@arch_module(...)` en un registro
canónico `Shape`, ejecuta comprobaciones de antipatrones arquitectónicos en todo el catálogo y
emite diagnósticos estructurados diseñados tanto para consumidores automáticos como humanos.

Véase [Arquitectura como tipos](../architecture-types/index.md) para la superficie completa
del sistema de tipos arquitectónico y el
[catálogo de antipatrones](../architecture-types/anti-patterns/overview.md) para la
referencia de patrones.

### 2.3 Módulos e importaciones {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` es la grafía canónica del módulo raíz (`cog.math.Vector`, `public(cog)`);
`crate` se tokeniza al mismo token por compatibilidad. Un `mount` con visibilidad `public`
reexporta los elementos montados como parte de la superficie pública del módulo
que lo contiene.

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

Un tipo **inductivo** se define por sus constructores y está bien fundado — cada
valor es finito, por lo que la recursión estructural sobre él termina:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

Un tipo **coinductivo** se define por sus destructores — las observaciones que pueden
hacerse de él — y sus valores pueden ser infinitos. Es lo que producen las funciones `cofix`,
evaluadas por su productividad en lugar de su terminación:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` es una grafía aceptada de la misma idea en forma de registro, donde cada
campo es una observación. Para el analizador léxico es un identificador ordinario, no una
palabra clave:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Registros, variantes y tipos inductivos superiores {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Los tipos registro en posición de tipo aceptan una extensión de fila final opcional
   para polimorfismo de filas. Un registro cerrado omite `| r`; un registro extensible
   captura campos adicionales en la variable de fila. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Los tipos inductivos superiores (HIT) declaran constructores de camino ya sea con
extremos de rango (`= a..b`, anidando rangos entre paréntesis para celdas superiores) o con
anotaciones de tipo de camino tal como se usan en `core/math/hott.vr`:

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Los nombres de variante viven en su propio espacio de nombres (`Type.Variant`), de modo que las palabras
contextuales y los nombres de constructor no colisionan con variables locales.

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
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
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

(* Contratos de funciones en tiempo de ejecución: una secuencia de cláusulas tras la firma,
   independiente del tipo de retorno. `@ghost` marca cláusulas borradas solo para pruebas. *)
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

El **orden de modificadores** es fijo y lo impone la gramática: `pure → meta(N) → async → cofix → unsafe`.

| Modificador | Semántica |
|---|---|
| `pure` | Propiedad computacional pura verificada por el compilador (sin E/S ni mutación externa) |
| `meta`, `meta(N)` | Ejecución en tiempo de compilación; escalonada en el nivel `N` |
| `async` | Contexto de función asíncrona que permite `.await` en su cuerpo (las llamadas se ejecutan de forma inmediata y devuelven el tipo de resultado declarado; use `spawn` o valores explícitos `Future<Output = T>` para ejecución diferida) |
| `cofix` | Punto fijo coinductivo; el cuerpo debe ser `copattern_body` |
| `unsafe` | Permite operaciones inseguras que requieren pruebas manuales de seguridad |

#### Parámetros {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Una función síncrona segura puede aplicar `@noescape` a una referencia administrada con nombre
o a un receptor administrado. El préstamo termina en el límite de la llamada.
Una sobrescritura de protocolo hereda el requisito sobre el receptor o argumento correspondiente.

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
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* polimorfismo de contextos *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Características a nivel de tipos {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Tipos {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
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

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### Referencias (tres niveles), punteros sin procesar y tiempos de vida {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Referencia CBGR administrada de Nivel 0 (`ThinRef` de 16 bytes o `FatRef` de 32 bytes).
- `&checked T` / `&checked mut T` — Referencia de Nivel 1 verificada por análisis de escape (0 ns de comprobación en tiempo de ejecución).
- `&unsafe T` / `&unsafe mut T` — Referencia de Nivel 2 sin comprobación (0 ns, prueba manual de seguridad).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — punteros sin procesar y MMIO para FFI y código de sistemas sobre hardware desnudo (*bare-metal*).
- `lifetime` (`'a`, `'static`) — tokenizado y analizado por compatibilidad y diagnósticos, luego **descartado por CBGR**; las anotaciones de tiempo de vida no imponen restricciones de comprobación de tipos porque la seguridad de memoria se aplica mediante generaciones CBGR.

#### Tipos de función {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rango 2: el tipo de función cuantifica sus propios parámetros de tipo *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Un parámetro con nombre en `callable_input` tiene alcance sobre los tipos de parámetros posteriores y
el tipo de retorno, admitiendo firmas de función dependientes.

#### Tipos de protocolo estáticos y dinámicos {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` es el tipo de protocolo estático canónico (monomorfizado en tiempo de
compilación, coincidiendo con `implement P for T` a nivel de elemento); `impl P` se acepta como
identificador contextual en la misma posición. `dyn P` selecciona despacho dinámico.

#### Tipos de función dependiente (Π) {#dependent-function-types-π}

No hay producción `Pi`, porque no existe sintaxis superficial `Pi`.
`Π` es el nombre del núcleo para el tipo de función dependiente; un programa
escribe la función dependiente misma y deja que se elabore:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

Ambas formas se elaboran al mismo nodo `Ty::Pi`. `type X is Pi (n: Int) . T;`
es un error de análisis sintáctico — el analizador se detiene en el `.`. Véase
[tipos dependientes](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Jerarquía de universos {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` es la jerarquía predicativa.
- `Prop : Type(1)` clasifica proposiciones; la comprobación de universos por sí sola no establece el borrado de pruebas.
- `max(u, v)` conserva ambos operandos de nivel. `imax` no está soportado.
- El polimorfismo de niveles usa `universe u` o `u: Level` en genéricos.

Véase [language/universes.md](../language/universes.md).

#### Literales de tensor y tensores de la biblioteca estándar {#tensor-literals-and-standard-library-tensors}

Los literales de tensor en CPU con forma fija usan la producción de expresión
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), donde las
extensiones concretas se infieren y su forma se comprueba a través de enlaces
`let` y operaciones elemento a elemento. Los tensores con forma dinámica en la
biblioteca estándar usan `core.math.tensor.Tensor<T>` (un alias de
`DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Véase [language/tensor-types.md](../language/tensor-types.md).

#### Linealidad en definiciones de tipos {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Se adjunta a `type_def` (véase §2.4). `linear T` debe consumirse
exactamente una vez; `affine T` como máximo una vez. Los tipos sin calificador son
no restringidos. La regla de contagio propaga la linealidad hacia arriba a través de
campos y variantes; véase [language/linearity.md](../language/linearity.md).

#### Cúbico / dependiente {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generaliza Path<A>(a, b) a constructores de tipos
                        dependientes arbitrarios indexados por valores en ejecución:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Tipos restringidos por capacidades {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Regla de subtipado: `T with [A, B, C] <: T with [A, B]` cuando las capacidades
son un superconjunto.

### 2.8 Protocolos e implementaciones {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Bloque de implementación — admite especialización, elementos por defecto y pruebas de axiomas *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (impl inherente) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Descarga un axioma con nombre declarado en el protocolo implementado *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Enlace de tipo asociado dentro de bloques `implement` / `protocol`.
   Las definiciones de tipos de nivel superior siempre usan `is`; solo los
   enlaces de tipos asociados usan `=`. *)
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

#### Protocolos de contexto de tipo dual {#dual-kind-context-protocols}

```ebnf
(* Forma primaria *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternativa (simetría completa con definiciones de tipos) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Un protocolo de contexto puede usarse **tanto** como restricción de tipo (`T: Logger`,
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

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // expansión de capa
provide Database = db;                              // enlace con alcance de sentencia
provide Database = db in { fetch_user(id) };        // alcance de bloque explícito
provide Db = prod_db, Logger = stderr_log { run() } // bloque multi-provide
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

(* Una declaración externa puede terminar en `...`, reflejando prototipos C variádicos
   como `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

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

Cada frontera FFI lleva un **contrato tipado** — precondiciones,
poscondiciones, anotaciones de efectos de memoria, seguridad de hilos, protocolo
de errores y transferencia de propiedad. Véase [FFI](/es/docs/language/ffi).

### 2.11 Expresiones {#2-11-expressions}

La escala de precedencia, de arriba hacia abajo (enlace más laxo → más estricto):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* asociativo a la derecha *)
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

(* `as` NO es posfijo: un operador prefijo enlaza más estrechamente que él, así que
   `-a as Int` se analiza como `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) se desazucara a `x.method(args)`.

:::warning{title="Sin comparaciones encadenadas"}
`a < b < c` se analiza como `(a < b) < c` (asociativo a la izquierda) — un error de tipos.
Use `a < b && b < c`. La gramática rechaza deliberadamente las cadenas al estilo
de Python para garantizar predictibilidad.
:::

#### Asignación por desestructuración {#destructuring-assignment}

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

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` hace que `Log.note(...)` sea invocable por nombre; `inject Log`
nombra la instancia de contexto provista como un valor, para pasarla o almacenarla.

#### Flujo de control {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* cadenas if-let *)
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
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Asincronía / concurrencia estructurada {#async-structured-concurrency}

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
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / metaprogramación por etapas {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* un $ por cada nivel de etapa escapado *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` empalma en el `quote` que lo envuelve inmediatamente (etapa `N - 1`);
`$$var` en el padre (`N - 2`); `$$$var` en `N - 3`; y así sucesivamente.

#### Cuantificadores (especificaciones y pruebas) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Se admiten tres formas: basada en tipos (`x: Int`), basada en colecciones (`x in items`)
y combinada (`x: Int in 0..100 where x > 0`).

#### `typeof` y prueba de patrones {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* información de tipo en tiempo de ejecución *)

(* `is` es una alternativa de comparison_expr (§2.11): enlaza con precedencia
   de comparación y toma un patrón a su derecha. *)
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

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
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
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### Patrones activos (estilo F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, sin parámetros *)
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

(* Funciones integradas en tiempo de compilación *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Prioridad de análisis sintáctico del prefijo `@` (resuelta por el analizador sintáctico):
1. `@name item …` → `attribute_item`
2. `@builtin` (donde `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. `@name` sin argumentos ni delimitadores → `at_literal`

Véase [Funciones meta](/es/docs/reference/meta-functions) para el registro completo de
funciones `@name(...)` en tiempo de compilación.

### 2.16 Propiedades de tipos (introspección en tiempo de compilación) {#2-16-type-properties-compile-time-introspection}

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

Las propiedades de tipos son la superficie canónica para la disposición e identidad declaradas.

### 2.17 Funciones integradas (sin sufijo `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Estas son **funciones**, no macros. Escriba `print(f"x = {x}")` usando sintaxis
ordinaria de llamada a función, sin macros con sufijo `!`.
Véase [Funciones integradas](/es/docs/reference/builtins).

### 2.18 Pruebas formales y verificación {#2-18-formal-proofs-and-verification}

```ebnf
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

(* Las colas de prueba pueden ir delimitadas por llaves, como `proof ...` sin llaves o sin cuerpo `;`.
   Se requieren ambas llaves en un cuerpo de prueba entre llaves (la falta de `}` es E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Los axiomas pueden aparecer en el ámbito de módulo o dentro de cuerpos de protocolo,
   donde pasan a ser obligaciones de prueba descargadas mediante `proof_clause` en cada
   sitio `implement` (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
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

(* En un paso estructurado, un punto y coma sin agrupar finaliza la justificación;
   use comas o una secuencia de tácticas entre paréntesis/llaves para pasos intermedios. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Expresiones de táctica y combinadores — véase Verificación → DSL de tácticas *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Cadenas de prueba calculacional *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Ejemplo de teorema con una cadena de prueba calculacional:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## Capa 3 — Recuperación de errores {#layer-3-error-recovery}

Las estrategias de recuperación del analizador sintáctico están codificadas en la gramática para que las herramientas
se comporten de manera coherente entre implementaciones.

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
`mount`. El analizador sintáctico omite tokens hasta alcanzar uno de ellos y reanuda,
emitiendo un diagnóstico por recuperación sin errores en cascada.

---

## Referencias cruzadas {#cross-references}

| Si desea leer sobre… | Véase |
|---|---|
| Recorrido introductorio por estas producciones | [Lenguaje → Sintaxis](/es/docs/language/syntax) |
| Superficie del sistema de tipos | [Lenguaje → Tipos](/es/docs/language/types), [Tipos de refinamiento](/es/docs/language/refinement-types), [Tipos dependientes](/es/docs/language/dependent-types) |
| Patrones en profundidad | [Lenguaje → Patrones](/es/docs/language/patterns) |
| Funciones y contratos | [Lenguaje → Funciones](/es/docs/language/functions) |
| Referencias, CBGR | [Lenguaje → Referencias](/es/docs/language/references), [CBGR](/es/docs/language/cbgr) |
| Semántica del sistema de contextos | [Lenguaje → Sistema de contextos](/es/docs/language/context-system) |
| Async / nursery / select | [Lenguaje → Async](/es/docs/language/async-concurrency) |
| Sistema de macros / quote | [Lenguaje → Metaprogramación](/es/docs/language/meta/overview) |
| Contratos de frontera FFI | [Lenguaje → FFI](/es/docs/language/ffi) |
| Semántica del DSL de pruebas | [Verificación → Pruebas](/es/docs/verification/proofs) |
| Tabla de precedencia de operadores | [Referencia → Operadores](/es/docs/reference/operators) |
| Índice completo de palabras clave | [Referencia → Palabras clave](/es/docs/reference/keywords) |
| Semántica de atributos | [Referencia → Registro de atributos](/es/docs/reference/attribute-registry) |

## Herramientas {#tooling}

Compruebe cualquier archivo fuente `.vr` contra el analizador sintáctico y el verificador de tipos en vivo con
`verum check`:

```bash
verum check path/to/file.vr
```

Los errores de sintaxis informan el rango exacto de tokens y la construcción gramatical esperada.
Para inspeccionar directamente el código fuente completo legible por máquina de la gramática, abra
`grammar/verum.ebnf` en el repositorio del compilador.
