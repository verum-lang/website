---
sidebar_position: 6
title: API de flujo de tokens
description: "Los tipos TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag y core.meta.reflection incluidos en la biblioteca estándar de Verum."
locale: "es"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/es/docs/language/meta/token-api"
---

# La API de flujo de tokens {#the-token-stream-api}

`quote { ... }` es la forma declarativa de construir sintaxis. Cuando una
metafunción necesita inspeccionar tokens entrantes, manipular spans, consultar
metadatos de tipos o emitir diagnósticos estructurados, utiliza los módulos de
la biblioteca estándar bajo `core.meta`:

| Módulo | Declaraciones clave |
|--------|---------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Catorce metacontextos (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), manejadores opacos de AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) y `ToTokens` |

## Inicio rápido {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## El modelo de datos {#the-data-model}

La metaprogramación inspecciona la sintaxis en dos niveles:

1. **Árboles de tokens (`core.meta.token`)** — secuencias balanceadas de
   elementos `TokenTree` (`Leaf(Token)` o `Grouped(TokenGroup)`). Producidos
   por `quote { ... }`, `QuoteBuilder` y `TokenStream.from_str(...)`.
2. **Reflexión y manejadores opacos de AST (`core.meta.reflection` y `AstAccess`)**
   — registros de reflexión estructurados (`FieldInfo`, `VariantInfo`,
   `FunctionInfo`, `ProtocolInfo`, `TypeKind`) devueltos por `TypeInfo`, junto
   con manejadores opacos del AST del compilador (`MetaExpr`,
   `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`)
   analizados y visitados mediante `AstAccess`.

:::info{title="Sin familia separada de estructuras Ident, Punct o *Ast"}

Los identificadores y la puntuación son variantes de `TokenKind` en `Token`
(`TokenKind.Ident(Text)` y `TokenKind.Punct(Char, Spacing)`), no tipos de
registro independientes. De manera similar, no existen estructuras públicas
`FnAst`, `TypeAst`, `BlockAst` o `Quotable` en `core.meta`: utilice `Token` /
`TokenStream` para tokens, `ToTokens` para la conversión de tokens, manejadores
de `AstAccess` (`MetaExpr`, `Item`, `MetaBlock`, …) para nodos del AST
analizados, y `core.meta.reflection` (`FunctionInfo`, `FieldInfo`,
`VariantInfo`) para metadatos estructurados.

:::

## `TokenStream` {#tokenstream}

`TokenStream` es una secuencia ordenada de valores `TokenTree` que transporta
un `MetaSpan` envolvente (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Operaciones fundamentales {#core-operations}

| Método | Devuelve | Propósito |
|--------|----------|-----------|
| `TokenStream.empty()` | `TokenStream` | Crea un flujo vacío |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Hoja o árbol de tokens único |
| `TokenStream.from_trees(trees)` | `TokenStream` | Toma propiedad de una `List<TokenTree>` ordenada |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Constructores prácticos de flujos de un solo token |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Analiza léxicamente una cadena fuente `Text` en tokens |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Tamaño del flujo y span envolvente |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Consume y combina flujos (también admite `+` vía `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Toma prestado el primer o último árbol de nivel superior |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Toma prestados los árboles de nivel superior en orden fuente |
| `stream.into_trees()` | `List<TokenTree>` | Consume el flujo devolviendo sus árboles de nivel superior |
| `stream.clone()` | `TokenStream` | Copia en profundidad el flujo y los grupos anidados con sus spans |
| `stream.to_trees()` | `List<TokenTree>` | Copia cada árbol, delimitador, hoja y span |
| `stream.flatten()` | `List<Token>` | Copia todos los tokens hoja en orden fuente a través de grupos anidados |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Rebana o divide en los límites de árboles de nivel superior |
| `stream.wrap(delimiter)` | `TokenStream` | Envuelve el flujo en un `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Transforma árboles de nivel superior en orden fuente |
| `stream.with_span(span)` | `TokenStream` | Aplica `span` al flujo y a sus árboles |

### Combinación de flujos de tokens {#combining-token-streams}

`TokenStream` implementa `Add` (`a + b`) y puede empalmarse directamente dentro
de `quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Análisis léxico de texto a tokens {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` ejecuta
únicamente el analizador léxico. Se detiene en la primera secuencia léxica no
válida, sin comprobar la gramática de nivel superior; pase el flujo resultante
a `AstAccess.parse_expr` o `AstAccess.parse_item` para validar la gramática:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind` y `Spacing` {#token-tokenkind-and-spacing}

Una hoja en un `TokenTree` es un `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // seguido inmediatamente por otro signo de puntuación (p. ej., `-` en `->`)
    | Alone;  // separado de los tokens siguientes
```

### Constructores y descriptores de acceso en `Token` {#constructors-and-accessors-on-token}

| Método | Devuelve | Propósito |
|--------|----------|-----------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Crea un token de identificador |
| `Token.keyword(kw)` | `Token` | Crea un token de palabra clave |
| `Token.literal(lit)` | `Token` | Crea un token literal |
| `Token.punct(ch, spacing)` | `Token` | Crea un token de puntuación |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Comprueba y extrae un nombre de identificador |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Comprueba y extrae una palabra clave |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Comprueba y toma prestada la carga útil de un literal |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Comprueba y extrae la puntuación |
| `token.with_span(span)` | `Token` | Reemplaza el `MetaSpan` del token |

Para construir nombres de identificador higiénicos nuevos, llame a
`Hygiene.gensym("prefix")` o `Hygiene.stage_unique_ident("prefix")` (ambos
devuelven `Text`), y luego envuélvalo con `Token.ident(...)` o
`TokenStream.ident(...)`.

## `Literal` {#literal}

Tome prestada la carga útil literal de un token con `token.as_literal()`. Los
constructores `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char`
y `Literal.bool` construyen literales estándar; `Literal.raw_string` y
`Literal.format_string` conservan los metadatos del tipo de cadena.

| Descriptor de acceso | Resultado |
|----------------------|-----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (tomado prestado del literal) |

Cada descriptor de acceso devuelve `Maybe.None` para otros tipos de literal.
Haga coincidencia directa con `Literal.Char(c)` y `Literal.Bool(b)` para
literales de carácter y booleanos. El `Token` envolvente transporta el
`MetaSpan` de origen.

## `TokenGroup` y `Delimiter` {#tokengroup-and-delimiter}

Un `TokenGroup` representa un subflujo delimitado balanceado:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // agrupación sin delimitadores visibles

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` preserva la precedencia de operadores durante la
expansión sin introducir paréntesis visibles en los diagnósticos ni en la
salida formateada. Utilice `group.delimiter()`, `group.tokens()`,
`group.tokens_mut()` y `group.into_tokens()` para inspeccionar o desenvolver
grupos.

## `AstAccess` y manejadores opacos de AST {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` analiza valores `TokenStream` en manejadores
opacos del compilador (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`), admite análisis sintáctico con recuperación de
errores (`parse_*_recovery`), recorrido del AST (`visit_expr`, `visit_type`,
`visit_item`, `visit_all_exprs`) e impresión estructurada (`pretty_print`,
`pretty_print_expr`, `pretty_print_type`).

Cuatro de estos tipos de manejadores (`MetaExpr`, `core.meta.contexts.Type`, `Item` y `Pattern`, junto con `TokenStream`) implementan `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), preservando el orden original de los tokens y los spans (`Statement` y `MetaBlock` no implementan `ToTokens`).

## Reflexión — `TypeInfo` y `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Utilice `TypeInfo` cuando inspeccione un parámetro de tipo genérico `T` en
tiempo de compilación:

| Método | Devuelve |
|--------|----------|
| `TypeInfo.name_of<T>()` | Nombre de tipo canónico con puntos (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Nombre de tipo no calificado (`Text`) |
| `TypeInfo.module_of<T>()` | Ruta del módulo definitorio (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (propiedades de tipo) |

`FieldInfo` y `VariantInfo` transportan `name`, `index`, `attributes`, `doc`
y `span`, además de `has_attribute(name)` y `get_attribute(name) -> Maybe<&Attribute>`
(que devuelve el primer atributo coincidente en orden fuente). Un nombre de
campo vacío o un nombre decimal ASCII identifica un campo de tupla.

`ProtocolInfo.all_methods()` toma prestados los métodos requeridos seguidos
de los métodos provistos en orden. `FunctionInfo.self_param()` toma prestado
el receptor cuando está presente y `non_self_params()` toma prestados los
parámetros restantes. `VariantInfo.pattern()`, `FunctionInfo.signature()` y
`LifetimeParam.declaration()` devuelven `Text` con propiedad.

### Comprobación de restricciones antes de emitir {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Los tokens, atributos y registros de reflexión transportan un `MetaSpan` de
`core.meta.span` (distinto de `core.tracing.data.Span`). Llame a `location()`
para resolver un `MetaSpan` a una `SourceLocation` (archivo, línea, columna,
desplazamiento) cuando la información de origen esté disponible.

| Método | Devuelve | Propósito |
|--------|----------|-----------|
| `MetaSpan.call_site()` | `MetaSpan` | Sitio de invocación de la macro |
| `MetaSpan.def_site()` | `MetaSpan` | Sitio de definición de la macro |
| `MetaSpan.mixed_site()` | `MetaSpan` | Ubicación del sitio de invocación con higiene del sitio de definición |
| `MetaSpan.synthetic()` | `MetaSpan` | Span sintético sin posición en el código fuente |
| `span.location()` | `Maybe<SourceLocation>` | Archivo, línea, columna y desplazamiento (cuando no es sintético) |
| `span.start()` / `span.end()` | `Int` | Desplazamientos en bytes |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Anchura en bytes |
| `span.join(other)` | `MetaSpan` | Span envolvente mínimo |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Subspan semiabierto más estrecho |
| `span.source_text()` | `Maybe<Text>` | Texto fuente cubierto por el span |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Predicados de rango |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Indicadores de origen |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Reetiqueta la higiene del span |

Cuando se invocan en código ordinario en tiempo de ejecución, los cuatro
constructores de sitio devuelven spans sintéticos con identidades de higiene
distintas (`call_site()`, `def_site()` y `mixed_site()` son distintos;
`synthetic()` comparte la identidad de higiene de `call_site`). Para spans
sin ubicación en tiempo de ejecución, `a.join(b)` devuelve un span con la
higiene de `a`, y `a.subspan(0, 0)` devuelve `Maybe.Some(...)`, mientras que
cualquier otro intervalo devuelve `Maybe.None`.

Haga siempre coincidencia de patrones con `location()` y `source_text()`
porque los spans sintéticos no tienen archivo ni bytes de origen:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Iteración de spans de diagnóstico (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` devuelve una instantánea con propiedad que produce primero
el span primario con etiqueta `Maybe.None`, seguido de los spans etiquetados
en orden de inserción. Mutar el `MultiSpan` original no afecta a un iterador
existente; utilice `into_iter()` al transferir la propiedad.

## Diagnósticos — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` es la interfaz de diagnóstico para las
metafunciones:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

No existe `abort`: emita un error y devuelva `TokenStream.empty()` para que
puedan acumularse múltiples diagnósticos en una sola pasada de compilación.

### Diagnósticos estructurados (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Utilice `.warning(...)` para diagnósticos no fatales y
`.suggest(message, span, replacement)` para acciones de código aplicables
automáticamente.

## Ejemplo desarrollado — extracción y validación de un literal en un flujo de tokens {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Valida la sintaxis de parámetros vinculados (todos los errores se recogen en una pasada).
    // La resolución de ámbitos ocurre más adelante en la comprobación de tipos de la Pasada 3.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cuándo se ejecutan las metafunciones.
- **[Tipos de macros](./macro-kinds)** — las cuatro formas de macros.
- **[Cita e higiene](./quote-and-hygiene)** — `quote { ... }` y `QuoteBuilder`.
- **[`stdlib → meta`](/es/docs/stdlib/meta)** — referencia completa de la API para los catorce metacontextos.
- **[Diagnósticos](./error-codes)** — códigos de error meta y advertencias del analizador.
