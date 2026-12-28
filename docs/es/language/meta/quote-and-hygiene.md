---
sidebar_position: 4
title: Citas, empalme e higiene
description: El lenguaje de plantillas quote { ... }, formas de empalme, QuoteBuilder e higiene basada en conjuntos de ámbitos.
locale: "es"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/es/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, empalme e higiene {#quote-splicing-and-hygiene}

Verum expone dos formas de construir código en tiempo de compilación: la plantilla declarativa `quote { ... }` (la forma principal dentro de los cuerpos de `meta fn`) y la API imperativa `QuoteBuilder` / `TokenStream` (cubierta en [Construcción de flujos de tokens](#building-token-streams) y [API de flujos de tokens](./token-api)).

Esta página explica la citación, cada operador de empalme en `grammar/verum.ebnf` y el **modelo de higiene por conjuntos de ámbitos** que evita la captura accidental de nombres.

## Inicio rápido {#quick-start}

Captura la grafía de token de un identificador en tiempo de compilación con
`@stringify(...)` junto con un cálculo `@const` en tiempo de compilación:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — una expresión de flujo de tokens {#quote-a-token-stream-expression}

`quote { tokens }` se evalúa a un `TokenStream` que contiene el árbol de tokens balanceado dentro de las llaves. Los tokens citados se comprueban sintácticamente como un árbol de tokens balanceado en el momento de la cita y se comprueban por tipos en el sitio de empalme una vez expandidos:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Citas multitoken {#multi-token-quotes}

Una cita puede producir cualquier unidad gramatical válida en su sitio de empalme destino:

- **Cita de expresión**: `quote { x + 1 }`
- **Cita de sentencia**: `quote { let y = f(); }`
- **Cita de elemento**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Cita de bloque**: `quote { { let a = 1; a + 1 } }`

La sintaxis de cita malformada o las formas de empalme incompatibles emiten `M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407` (`InvalidTokenTree`) o `M409` (`RepetitionMismatch`).

## Formas de empalme {#splice-forms}

La gramática (`grammar/verum.ebnf` `quote_expr`) define cinco construcciones de empalme dentro de `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — empalme de expresión {#expr-expression-splice}

Evalúa `expr` en tiempo de compilación y empalma los tokens resultantes en la cita envolvente. Acepta `TokenStream`, `Token`, literales o valores que implementen `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // empalma el literal 42
}
```

Cuatro manejadores AST proporcionados por el compilador (`MetaExpr`, `core.meta.contexts.Type`, `Item` y `Pattern`, junto con `TokenStream`) implementan `ToTokens` (`Statement` y `MetaBlock` no implementan `ToTokens`). Llamar a `to_tokens()` preserva el orden de los tokens y los tramos de origen (nota: escriba el manejador de sintaxis de tipo como `core.meta.contexts.Type`, ya que `Type` sin cualificar nombra un universo):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — abreviatura de identificador {#var-identifier-shorthand}

Abreviatura de `${var}` al empalmar un único enlace de variable:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Utilice `${expr}` siempre que empalme expresiones compuestas, accesos a campos o llamadas a métodos.

### `$[for pattern in iter { ... }]` — repetición {#for-pattern-in-iter-repetition}

Repite una plantilla citada sobre una lista en tiempo de compilación enlazada a un identificador simple (`iter` debe ser un identificador, no una llamada a método como `fields.iter()`, y el cuerpo `{ ... }` se expande como árboles de tokens citados en bruto en lugar de sentencias de etapa 1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Cuando necesite separadores explícitos entre flujos repetidos (como comas en una lista de argumentos), construya un `List<TokenStream>` y combínelos con `core.meta.quote.join_with(streams, sep)`.

### Emisión condicional {#conditional-emission}

`quote` no introduce una sintaxis `$[if ...]` separada. Calcule fragmentos condicionales con expresiones `if` ordinarias de Verum y empalme el `TokenStream` resultante:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` y `lift(expr)` — empalmes multietapa {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` apunta a una etapa inferior explícita `M` (siempre estrictamente menor que la etapa envolvente — por ejemplo `quote(1) { ... }` dentro de `meta(2) fn`, y `quote(2) { ... }` dentro de `meta(3) fn`). Dentro de citas anidadas:

- `$var` empalma en la cita inmediatamente envolvente (etapa `N - 1`).
- `$$var` cruza una frontera de cita exterior (etapa `N - 2`); `$$$var` cruza dos, y así sucesivamente.
- `$(stage N){ expr }` evalúa `expr` explícitamente en la etapa `N`.
- `lift(expr)` eleva un valor en tiempo de compilación de la etapa actual a tokens.

Consulte [Citas multietapa](./staging) para ver ejemplos completos y aritmética de etapas.

## Construcción de flujos de tokens {#building-token-streams}

`core.meta.quote.QuoteBuilder` construye flujos de tokens de forma programática. Utilice `ident` para nombres y `keyword` para una grafía de origen representada por `core.meta.token.Keyword`. Las grafías distinguen mayúsculas y minúsculas: `"fn"`, `"Some"` y `"mount"` producen tokens de palabra clave distintos. `Keyword.from_name(&name)` devuelve `Maybe.None` para una grafía no reconocida; pasar una grafía no reconocida directamente a `QuoteBuilder.keyword` provoca un pánico.

`new_spanned(span)` y `with_span(span)` establecen el `MetaSpan` para hojas recién emitidas y delimitadores de grupo. `splice(stream)` preserva los árboles suministrados y sus tramos originales. `operator("->")` emite dos tokens de puntuación con `Spacing.Joint` en el primero y `Spacing.Alone` en el segundo.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` inserta una copia del separador entre flujos vecinos preservando los límites de grupo. Con una lista vacía devuelve `TokenStream.empty()`; un singleton conserva sus tokens originales.

En tiempo de compilación, `QuoteBuilder.interpolate` convierte un `T: ToTokens` mediante `to_tokens()` y empalma el flujo resultante. `QuoteBuilder.join` toma un `List<T>` con la misma restricción y emite puntuación separadora entre elementos. Ambos métodos requieren el contexto `AstAccess`.

## El modelo de higiene {#the-hygiene-model}

Verum implementa **higiene por conjuntos de ámbitos** (`crates/verum_compiler/src/hygiene/`): cada identificador lleva un conjunto de marcas de ámbito opacas (`ScopeSet` / `SyntaxContext`). La resolución selecciona el enlace cuyo conjunto de ámbitos es un subconjunto del conjunto de ámbitos de la referencia, prefiriendo la coincidencia más específica.

### Las marcas evitan la captura accidental {#marks-prevent-accidental-capture}

Cada expansión de cita acuña una marca nueva. Los enlaces introducidos dentro de una cita llevan esa marca y no pueden colisionar con enlaces en el código del llamador:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // El `y` de la macro y el `y` del llamador llevan distintos conjuntos de ámbitos;
    // el `y` del llamador sigue siendo 100.
}
```

### Los identificadores empalmados conservan las marcas del llamador {#spliced-identifiers-keep-caller-marks}

Cuando un llamador pasa un identificador a una macro y la macro lo empalma mediante `$name` o `${name}`, el identificador conserva el conjunto de ámbitos de su origen, por lo que sigue resolviendo al enlace del llamador:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Violaciones de higiene {#hygiene-violations}

Tras la sustitución de empalmes, el compilador vuelve a comprobar los tokens expandidos en busca de violaciones de higiene (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Si una macro necesita referenciar un enlace del llamador, recíbalo explícitamente como parámetro y empálmelo en lugar de nombrarlo implícitamente dentro de `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Cuando una cita introduce variables temporales o etiquetas que deben permanecer distintas entre invocaciones, solicite nombres nuevos al contexto `Hygiene`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` devuelve un nombre `Text` único garantizado para no colisionar con código del usuario ni con otras expansiones. Para código multietapa, `Hygiene.stage_unique_ident(base)` incorpora información de etapa para que los nombres sigan siendo distintos a través de las fronteras de etapa.

### `Hygiene.call_site()`, `def_site()` y `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Los tres devuelven un `MetaSpan`:

- **`Hygiene.call_site()`** — ubicación de origen y contexto de higiene donde se invocó la macro. Úselo para diagnósticos del lado del llamador.
- **`Hygiene.def_site()`** — ubicación y contexto de higiene donde se definió la macro. Úselo para auxiliares internos de la macro y errores internos.
- **`Hygiene.mixed_site()`** — ubicación del sitio de llamada con semántica de resolución del sitio de definición.

## Depuración de citas y trazas de expansión {#quote-debugging-and-expansion-traces}

Dentro de una `meta fn`, emita migas de diagnóstico con `CompileDiag.emit_note(...)` para inspeccionar tokens generados y tramos durante la compilación. (Actualmente no está implementada una bandera `--show-expansions` de CLI en `verum build` ni en `verum check`.)

### Traza de expansión programática {#programmatic-expansion-trace}

Las herramientas del compilador y las pruebas que ejecutan `QuoteExpander` directamente pueden habilitar `ExpansionConfig.debug_bindings = true` (por defecto `false`, cero asignaciones cuando está deshabilitado) para registrar una traza ordenada de seis puntos de control de higiene:

| Tipo de evento | Registrado cuando |
|----------------|-------------------|
| `EnterQuote` | `enter_quote` aumenta la profundidad de anidamiento de citas |
| `ExitQuote` | `exit_quote` disminuye la profundidad de anidamiento de citas |
| `Binding(BindingKind)` | `process_binding` registra un `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` o `Label` |
| `Reference` | `process_reference` procesa un uso de identificador |
| `Splice` | Un empalme `$name` resuelve a una búsqueda de enlace |
| `Lift` | Se procesa una expresión `lift(expr)` |

Cada `DebugBindingEvent` transporta `kind`, `name`, `span` y `depth`, expuestos mediante `debug_bindings_log()` (préstamo) y `take_debug_bindings_log()` (vaciado).

## Ejemplo práctico — generador higiénico de getter/setter {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cuándo se ejecuta la expansión de citas.
- **[Tipos de macros](./macro-kinds)** — cómo encajan las citas en cada tipo de macro.
- **[Citas multietapa](./staging)** — citas multietapa, `lift` y escapes `$$`.
- **[API de flujos de tokens](./token-api)** — `TokenStream`, `Token`, `MetaSpan` y `CompileDiag`.
- **[Diagnósticos](./error-codes)** — códigos de citas e higiene `M400`–`M409`.
