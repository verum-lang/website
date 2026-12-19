---
sidebar_position: 6
title: API de flujo de tokens
description: "Los tipos `TokenStream`, `Token`, `Literal` y `Span` que manipulan los cuerpos de las macros — y qué partes de esta página no están disponibles."
locale: "es"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/es/docs/language/meta/token-api"
---

# La API de flujo de tokens {#the-token-stream-api}

`quote { ... }` es la herramienta adecuada para **construir** código. Cuando una
macro necesita **inspeccionar** el código que recibió, o construir una salida con
una forma programática que `quote` no puede expresar directamente, recurre a la
API de flujo de tokens.

Esta página documenta los tipos y operaciones que tocará toda meta-función no
trivial.

:::caution{title="La mitad de esta página es un diseño, no una API"}
Todas las declaraciones disponibles se encuentran en `core/meta/token.vr` salvo que
se indique lo contrario: `TokenStream`, `TokenTree`, `Token`, `TokenKind`,
`TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`,
`LexError`; `Span` y `MetaSpan` (`span.vr`); `QuoteBuilder`, `GroupBuilder`,
`QuotePart` (`quote.vr`); `TypeKind`, `FieldInfo`, `VariantInfo`,
`GenericParam`, `ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

LO QUE NO ESTÁ DISPONIBLE: `Ident`, `Punct`, `Group`, `HygieneMark`,
`Quotable`, `Param` y todos los tipos `*Ast` — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` y `Hygiene` están declarados como
contextos en `core/meta/contexts.vr`. Las búsquedas limitadas a declaraciones
`type` no los incluyen.

```bash
# el censo, consultando ahora todas las palabras clave que puede usar una declaración
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag y Hygiene — el resto no imprime nada
```

Ese patrón está en una sola línea larga a propósito. Dividirlo con una barra
invertida DENTRO de las comillas simples introduce un salto de línea literal en
la alternancia y anula silenciosamente la rama que le sigue — comprobado: la
forma dividida no puede encontrar `AstAccess`, mientras que todos los demás
nombres siguen coincidiendo, por lo que el resultado permanece en 0 y parece una
medición válida.

El alcance es `core/meta/`, deliberadamente. Dos de esos nombres SÍ aparecen en
otras partes de la biblioteca y significan algo no relacionado:
`core/database/sqlite/native/l5_sql/lexer.vr` tiene un `Punct` para puntuación
SQL, y `core/math/algebra.vr` un protocolo `Group` para álgebra. Ninguno es un
tipo de metaprogramación, y buscar estos nombres en todo el árbol los encuentra y
lleva a error. Las secciones que se basan en los nombres ausentes llevan su
propio marcador más abajo.

La mitad disponible se ha corregido frente al código fuente en esta revisión: el
árbol de tokens es `| Leaf(Token) | Grouped(TokenGroup)`, no cuatro variantes; el
tipo de grupo es `TokenGroup`, no `Group`; y las variantes de `Delimiter` son
`Parenthesis` / `Brace` / `Bracket` / `Invisible`, no `Paren` / … / `None`
(`core/meta/token.vr:409`).
:::

## El modelo de datos {#the-data-model}

La metaprogramación opera en dos niveles de granularidad:

1. **Árboles de tokens** — la representación presemántica del código fuente
   producida por el analizador sintáctico. Es la más cercana a la sintaxis en
   bruto. La produce `quote { ... }`, la consumen las macros de tipo función y se
   emite de vuelta al flujo de compilación.

2. **Nodos AST** — tipos estructurados semánticamente (`FnAst`, `TypeAst`,
   `ExprAst`, …) con campos con nombre. Los produce el análisis sintáctico o la
   reflexión, y los consumen las macros de atributo y de derivación que desean
   tratar la entrada como «una función» o «un tipo», no como un conjunto de
   tokens.

Está previsto que ambas vistas coexistan, con una reducción en cada dirección.
SOLO LA PRIMERA ESTÁ DISPONIBLE: los árboles de tokens son reales y la capa
`*Ast` no lo es, de modo que hoy en día se accede al segundo nivel mediante
`FunctionInfo`, `FieldInfo` y sus afines de `core/meta/reflection.vr` en lugar
de mediante un `FnAst` analizado. La advertencia anterior enumera lo que existe;
las secciones siguientes lo indican donde corresponde.

## `TokenStream` {#tokenstream}

El tipo principal. Un `TokenStream` es una secuencia ordenada de `TokenTree`.

```verum
// core/meta/token.vr:436 — dos variantes, no cuatro. Un token individual
// lleva su propio kind; solo una secuencia delimitada necesita su propio tipo.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Operaciones fundamentales {#core-operations}

| Método                                 | Devuelve            | Propósito                                      |
|----------------------------------------|---------------------|------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | un flujo vacío |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | una hoja o un árbol |
| `TokenStream.from_trees(trees)` | `TokenStream` | toma posesión de una lista ordenada de árboles |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | consume el flujo y devuelve los árboles combinados |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | toma prestado un árbol de nivel superior del flujo |
| `stream.trees()` | `&List<TokenTree>` | toma prestados todos los árboles de nivel superior en el orden de origen |
| `stream.into_trees()` | `List<TokenTree>` | consume el flujo y devuelve sus árboles de nivel superior en el orden de origen |
| `stream.clone()` | `TokenStream` | copia el flujo y sus grupos anidados con sus tramos (`Span`) |
| `stream.to_trees()` | `List<TokenTree>` | copia cada grupo, delimitador, hoja y tramo |
| `stream.flatten()` | `List<Token>` | copia las hojas en el orden de origen, descendiendo a los grupos |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | mueve las partes ordenadas en un límite desde cero hasta `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | transforma árboles de nivel superior en el orden de origen mediante una retrollamada síncrona |

### Abreviatura de concatenación {#concatenation-shorthand}

`TokenStream` implementa `Quotable`, por lo que puedes empalmar uno dentro de
otro `quote` mediante `${ts}`:

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Analizar un literal de texto como tokens {#parsing-a-text-literal-into-tokens}

En ocasiones una macro recibe una cadena (de un recurso de compilación, un
archivo de configuración o un literal etiquetado) y necesita analizarla como
tokens de Verum:

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` es el frontal exclusivamente léxico —
`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>`. Se
detiene en el primer carácter que no puede tokenizar; no realiza análisis
sintáctico, por lo que un flujo que regresa sin errores aún puede fallar en
`AstAccess.parse_item`.

## `Ident` {#ident}

:::caution{title="`Ident` no está disponible"}
No existe ningún tipo `Ident` en `core/`, ni tampoco `Hygiene` o `HygieneMark`.
Un token individual es `Token { kind: TokenKind, … }` (`core/meta/token.vr:505`),
y un identificador es un `TokenKind`, no un tipo propio. Todo lo que figura en
esta sección —las factorías, los ayudantes de renombrado, `Hygiene.gensym`—
describe la API que este diseño persigue, no una que un programa `.vr` pueda
invocar hoy.
:::

Un identificador lleva un nombre, un tramo (`Span`) y un contexto de higiene.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Construcción de identificadores {#constructing-identifiers}

| Factoría                             | Semántica                                     |
|--------------------------------------|-----------------------------------------------|
| `Ident.from(text)`                   | analiza como identificador; higiene predeterminada del sitio de llamada |
| `Ident.with_span(text, span)`        | como el anterior, con un tramo explícito      |
| `Hygiene.gensym(prefix)`             | identificador nuevo, marca nueva              |
| `Hygiene.from_caller(name)`          | reutiliza el contexto de higiene del invocador |

### Operaciones comunes {#common-operations}

| Método                           | Devuelve      | Propósito                          |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | la forma en el código fuente       |
| `id.span()`                      | `Span`        | la posición en el código fuente    |
| `id.is_keyword()`                | `Bool`        | verdadero para `let`, `fn`, `is`   |
| `id.to_pascal_case()`            | `Ident`       | convención de renombrado           |
| `id.to_snake_case()`             | `Ident`       | convención de renombrado           |
| `id.prefix_with(&Text)`          | `Ident`       | deriva un nuevo identificador      |
| `id.suffix_with(&Text)`          | `Ident`       | deriva un nuevo identificador      |

Crear un *setter* a partir del identificador de un campo:

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

Un token literal contiene un `Literal`. Tómalo prestado con
`token.as_literal()`. Los constructores `Literal.int`, `Literal.float`,
`Literal.string`, `Literal.char` y `Literal.bool` construyen valores literales
ordinarios. `Literal.raw_string` y `Literal.format_string` conservan el tipo de
cadena correspondiente.

| Descriptor de acceso | Resultado exitoso |
|---|---|
| `literal.as_int()` | El entero como `Maybe<Int>` |
| `literal.as_float()` | El valor de punto flotante como `Maybe<Float64>` |
| `literal.as_string()` | El contenido de la cadena como `Maybe<&Text>`, tomado en préstamo del literal |

Cada descriptor de acceso devuelve `Maybe.None` para otro tipo de literal. Haz
coincidencia de patrones con `Literal.Char(character)` y
`Literal.Bool(value)` para leer esos valores. El token envolvente conserva el
tramo de origen.

## `Punct` {#punct}

:::caution{title="`Punct` no está disponible"}
`Spacing` SÍ es real (`core/meta/token.vr:700`, variantes `Joint` y `Alone`), y
la distinción que traza esta sección es la correcta. El tipo `Punct` que lo
transporta no lo es: la puntuación llega al cuerpo de una macro como un `Token`
cuyo `kind` así lo indica.
:::

Un token de puntuación — `+`, `->`, `::`, `{`, etc. Rara vez se construye a
mano; suele surgir de `quote { ... }` o `tokenize(...)` y se consume mediante
coincidencia de patrones.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` indica al analizador sintáctico si esta puntuación está unida con la
siguiente (como `-` seguido de `>` para formar `->`). La puntuación escrita a
mano suele requerir `Spacing.Alone`; los operadores multicarácter utilizan
`Joint`.

## `TokenGroup` {#tokengroup}

Un `TokenGroup` es un subflujo entre delimitadores:

```verum
// core/meta/token.vr:409 y :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // sin delimitador

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

`Delimiter.Invisible` es la variante que conviene conocer: existe para
agrupaciones que el expansor necesita y que el lector no debe ver — preservando
la precedencia sin introducir paréntesis visibles. Es la variante que esta página
denominaba anteriormente `None`, que también es el nombre de una variante de
`Maybe`, por lo que el cambio de nombre vale más que una simple corrección
ortográfica.

## Tipos de nodo AST {#ast-node-types}

:::caution{title="Los tipos `*Ast` siguientes no existen; los contextos a través de los cuales se usan sí"}
Ninguno de los tipos `*Ast` siguientes — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst` — aparece en `core/`, ni tampoco `Quotable` o `Param`. Lee estas
secciones como la forma hacia la que se está construyendo la capa de macros.

**Los contextos a través de los cuales se usan sí existen.**
`core/meta/contexts.vr` declara catorce contextos, entre ellos `TypeInfo` con 37
métodos, `AstAccess` con 30, `StageInfo` con 24, `CompileDiag` con 10 y
`Hygiene` con 6. Lo que falta es el vocabulario AST que entregarían, no los
contextos en sí.

LO QUE SÍ EXISTE para las dos tareas que describen estas secciones. Para
reflexión: `core/meta/reflection.vr` declara `TypeKind`, `FieldInfo`,
`VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`,
`AssociatedTypeInfo` y `FunctionInfo` — estructurados y accesibles —, de modo
que la pregunta «qué campos tiene este tipo» sí tiene respuesta; simplemente no
se escribe `TypeInfo.of<T>()`. Para construir salida: `core/meta/quote.vr`
dispone de `QuoteBuilder`, `GroupBuilder` y la forma `quote { … }`, que es donde
comienza la página `Building code`.
:::

Las funciones `AstAccess.parse_*` convierten un `TokenStream` en un nodo AST
tipado. Los tipos estructurados son:

| Tipo             | Qué representa                                 |
|------------------|------------------------------------------------|
| `FnAst`          | Una declaración de función                     |
| `TypeAst`        | Una declaración `type ... is ...`              |
| `ImplAst`        | Un bloque `implement ... for ...`              |
| `ProtocolAst`    | Una declaración `type ... is protocol { ... }` |
| `ContextAst`     | Una declaración `context ... { ... }`          |
| `ExprAst`        | Cualquier expresión                            |
| `StmtAst`        | Cualquier sentencia                            |
| `BlockAst`       | Un bloque `{ ... }`                            |
| `PatternAst`     | Un patrón de coincidencia o desestructuración  |
| `AttributeAst`   | Un único atributo `@...(...)`                  |

### `FnAst` — el más común {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

Cada campo es citable (*quotable*), por lo que puedes construir un nuevo `FnAst`
partiendo de uno existente y sustituyendo un campo:

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`, `ImplAst`, … {#typeast-implast}

Cada tipo de nodo AST cuenta con una familia de constructores
(`FnAst.builder()`, `TypeAst.builder()`, …), un patrón para desestructuración y
`to_tokens()` para volver a serializar. Consulta
[`stdlib → meta`](/es/docs/stdlib/meta) para conocer la superficie de métodos
por tipo.

## Reflexión — `TypeInfo` {#reflection-typeinfo}

El contexto `TypeInfo` realiza introspección sobre los tipos sin pasar por el
AST. Utiliza `AstAccess` cuando tengas tokens de código fuente; utiliza
`TypeInfo` cuando tengas un parámetro de tipo.

| Método                                  | Devuelve                 |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()`                 | ruta canónica separada por puntos |
| `TypeInfo.simple_name_of<T>()`          | último componente        |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>` (registros) |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>` (tipos suma) |
| `TypeInfo.kind_of<T>()`                 | enumeración `TypeKind`   |
| `T.size`                                | bytes                    |
| `T.alignment`                           | bytes                    |
| `TypeInfo.implements<T, P>()`           | `Bool` — en tiempo de compilación |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`      |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`     |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`     |

`FieldInfo` y `VariantInfo` son registros proporcionados por el contexto de
reflexión. Ambos admiten `has_attribute(name)` y `get_attribute(name)`. Este
último devuelve `Maybe<&Attribute>` y selecciona el primer atributo coincidente
en orden de aparición en el código fuente. La referencia devuelta toma prestado
el registro de metadatos. Un nombre de campo vacío o un nombre decimal ASCII
identifica a un campo de tupla.

`ProtocolInfo.all_methods()` toma prestados los métodos requeridos seguidos de
los métodos provistos, conservando el orden de cada lista.
`FunctionInfo.self_param()` toma prestado el receptor inicial cuando está
presente, y `non_self_params()` toma prestados los parámetros restantes.
`VariantInfo.pattern()`, `FunctionInfo.signature()` y
`LifetimeParam.declaration()` devuelven texto en propiedad.

### Comprobación antes de emitir {#checking-before-emitting}

El patrón canónico dentro de una derivación:

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

Los tokens y nodos AST de macro llevan un `MetaSpan` de `core.meta.span`. El
identificador registra la identidad de origen y la higiene. Llama a `location()`
para resolverlo a un archivo, línea y columna cuando la información de origen
esté disponible.

| Método                          | Devuelve                | Propósito                                      |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`          | `MetaSpan`              | el tramo del invocador — la elección habitual  |
| `MetaSpan.def_site()`           | `MetaSpan`              | el tramo propio de la definición de la macro   |
| `MetaSpan.mixed_site()`         | `MetaSpan`              | higiene del sitio de llamada, resolución del sitio de definición |
| `MetaSpan.synthetic()`          | `MetaSpan`              | sin ninguna posición de origen                 |
| `span.location()`               | `Maybe<SourceLocation>` | archivo, línea y columna — `Maybe`, véase abajo |
| `span.start()` / `span.end()`   | `Int`                   | desplazamientos en bytes                       |
| `span.len()` / `span.is_empty()`| `Int` / `Bool`          | longitud                                       |
| `span.join(other)`              | `MetaSpan`              | rango contenedor más pequeño                   |
| `span.subspan(start, end)`      | `Maybe<MetaSpan>`       | un subtramo más estrecho dentro de este        |
| `span.source_text()`            | `Maybe<Text>`           | los bytes de origen, cuando existan            |
| `span.overlaps` / `.contains`   | `Bool`                  | relaciones entre rangos                        |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`        | de dónde proviene este tramo                   |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | re-higienizar un tramo existente |

Cuando los invoca un programa ordinario, los cuatro constructores de sitio
devuelven tramos sintéticos. `call_site()`, `def_site()` y `mixed_site()`
conservan identidades de higiene distintas. `synthetic()` comparte la identidad
de higiene del sitio de llamada. Estas identidades se preservan cuando el
programa se guarda y se carga como VBC.

Para estos tramos sin ubicación, `a.join(b)` devuelve un tramo en propiedad con
la higiene de `a`. El rango vacío válido `a.subspan(0, 0)` produce `Maybe.Some`
con esa identidad. Cualquier otro desplazamiento produce `Maybe.None`.

LOS DOS `Maybe` SON LA CLAVE. Tanto `location()` como `source_text()` devuelven
`Maybe` porque un tramo sintético — uno que inventó una macro — no tiene
archivo ni bytes de origen, y una macro que asuma lo contrario fallará sobre su
propia salida. `SourceLocation` (`span.vr:295`) es donde residen realmente
`file`, `line` y `column`:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Los tramos se gestionan en su mayoría automáticamente — cualquier identificador,
literal o nodo AST que recibas ya tiene uno, y `to_tokens()` los preserva.

### Iteración sobre tramos de diagnóstico {#iterating-diagnostic-spans}

`MultiSpan.iter()` devuelve una instantánea en propiedad. El tramo primario,
cuando está presente, aparece primero con una etiqueta `Maybe.None`. Los tramos
adicionales siguen en orden de inserción con sus etiquetas. Modificar el
`MultiSpan` original o una etiqueta devuelta deja independientes los demás
valores. Utiliza `into_iter()` cuando transfieras la propiedad de la colección al
iterador.

## Diagnósticos — `CompileDiag` {#diagnostics-compilediag}

El contexto `CompileDiag` es el medio por el que las macros emiten
diagnósticos:

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Los diagnósticos emitidos participan en la canalización estándar de errores.
Aparecen en `verum build`, en el LSP y en los ejecutores de pruebas de CI.

No existe `abort`. Una macro que no puede continuar emite su diagnóstico y
devuelve `TokenStream.empty()`; la compilación falla porque se emitió un error,
no porque la expansión se haya interrumpido bruscamente. Esto es deliberado —
una macro que aborta ante el primer problema informa de un único error por
compilación, mientras que el ejemplo práctico siguiente termina de comprobar cada
parámetro de enlace antes de rendirse.

### Diagnósticos estructurados {#structured-diagnostics}

Para cualquier cosa más rica que un mensaje y un tramo, `CompileDiag` entrega
un constructor (*builder*). Cada método devuelve el constructor y `emit` lo
consume:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` añade una corrección aplicable por
máquina, que es lo que el LSP ofrece como acción de código; `warning` sustituye
a `error` para un diagnóstico no fatal.

## Ejemplo práctico — un DSL de SQL con una ruta de error adecuada {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // No existe `TokenStream.as_text_literal()`. Los miembros del flujo
    // son `TokenTree`; se llega a un literal de cadena único recorriendo
    // uno — `first()` -> `as_token()` -> la variante `Literal.String`.
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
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
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Validar cada parámetro de enlace e informar de TODOS los incorrectos —
    // una macro que regresa al primer error cuesta al invocador una
    // compilación por cada fallo.
    //
    // NOTA sobre el límite: la API meta no tiene consulta de ámbito. Nada en
    // `AstAccess` ni en `Hygiene` puede responder «está este nombre enlazado en el
    // sitio de llamada», por lo que una macro no puede comprobar que `:user_id`
    // coincida con un enlace de Verum — ese error aparece después, cuando la expansión
    // se comprueba en tipos. Lo que una macro SÍ puede comprobar es la forma de lo
    // que recibió.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

El ayudante sigue las vistas públicas desde el primer árbol hasta el contenido
de su cadena y devuelve una copia en propiedad de ese texto.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

La macro (1) valida que la entrada sea un literal de cadena, (2) analiza el SQL
y emite un diagnóstico enriquecido en caso de error de análisis, (3) realiza la
validación cruzada de los parámetros de enlace frente al ámbito exterior y (4)
emite la llamada a `Database.execute` con los parámetros debidamente
serializados. La ruta de error es tan importante como la ruta de éxito; las macros
en producción rara vez tienen menos diagnósticos que líneas de `quote`.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cuándo se ejecutan los
  cuerpos de las macros.
- **[Tipos de macros](./macro-kinds)** — qué entradas recibe cada forma de
  macro.
- **[Quote e higiene](./quote-and-hygiene)** — el lado declarativo de la
  construcción de código.
- **[`stdlib → meta`](/es/docs/stdlib/meta)** — la superficie completa de la API
  para cada método de los contextos meta.
- **[Diagnósticos](./error-codes)** — categorías de diagnóstico y la forma de
  cada mensaje.
