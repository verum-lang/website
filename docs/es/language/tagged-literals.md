---
sidebar_position: 25
title: Literales etiquetados
description: "Literales con tipo de dominio — sql#, json#, rx#, url#, d#, sh# y más."
locale: "es"
canonicalId: "language/tagged-literals"
canonicalSha256: "2d34334a6606ca55"
slug: "/es/docs/language/tagged-literals"
---

# Literales etiquetados {#tagged-literals}

Los literales etiquetados de Verum asocian una etiqueta de dominio al contenido
de una cadena para que el compilador asigne un tipo de dominio (`SqlQuery`,
`Regex`, `Uri`, `Json`, `ShellCommand`, …) en lugar de un simple `Text`. La
gramática admite cualquier identificador como etiqueta, y el compilador reconoce
de serie unas cuarenta etiquetas integradas.

La escritura es siempre la misma:

```verum
tag#"content"          // una sola línea — escapes procesados
tag#"""content"""      // en bruto, multilínea — sin escapes
```

:::warning{title="Alcance actual de validación y reducción entre canalizaciones"}
El manejo de literales etiquetados difiere entre la canalización predeterminada
de la CLI y la canalización autónoma de expansión de macros:

- **Canalización predeterminada de la CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **Las comprobaciones estructurales en tiempo de análisis sintáctico (`verum_fast_parser`)**
    solo se ejecutan para `json#` (token JSON inicial válido y `{}` / `[]` /
    comillas equilibradas) y `sh#` (comillas equilibradas y sin barra
    invertida final fuera de `${...}`). Todas las demás etiquetas (`url#`,
    `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) se aceptan sin validar su contenido.
  - **La comprobación de tipos (`verum_types`)** asigna a cada etiqueta
    reconocida su tipo nominal (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), por lo que las discordancias de tipo se
    rechazan:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Los cuerpos mal formados en etiquetas distintas de `json#` y `sh#` no son
    rechazados por `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Generación de código (`verum_vbc`)**: **`sh#"..."`** se reduce
    directamente a `core.shell.command.ShellCommand.new(...)` con escape POSIX
    automático sobre `${expr}` mediante `core.shell.escape.Escaper.posix` e
    inserciones explícitas `$unsafe{expr}` tanto en Nivel 0 como en Nivel 1
    AOT. Los demás literales etiquetados se reducen actualmente a constantes de
    cadena planas en tiempo de ejecución.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Los analizadores completos de contenido en tiempo de compilación para
  etiquetas integradas (`d#`, `dur#`, `rx#`, `interval#`, `mat#`,
  `url#`/`uri#`, `email#`, `uuid#`/`guid#`, `json#`, `xml#`, `yaml#`/`yml#`,
  `sql#` + etiquetas de dialecto y `sh#`) residen en `LiteralRegistry`
  (`crates/verum_compiler/src/literal_registry.rs`) y se ejecutan cuando
  `MacroExpansionPhase` procesa nodos `LiteralKind::Tagged`. Consulta
  **[Manejadores de literales](/es/docs/language/meta/literal-handlers)** para
  la API de `LiteralRegistry` y la arquitectura de pasadas.

Fuera de `sh#"..."`, construye objetos de dominio en tiempo de ejecución
mediante el constructor de cada tipo de la biblioteca estándar (por ejemplo,
`Regex.new`, `Url.parse` o `Uuid.parse`) cuando se requiera validación y
métodos de dominio en tiempo de ejecución.
:::

## ¿Por qué literales etiquetados? {#why-tagged-literals}

Un simple `Text` no le dice nada al compilador sobre el dominio de los bytes que
transporta. Los literales etiquetados adjuntan una **etiqueta de dominio**, un
**tipo de resultado nominal** y (mediante `LiteralRegistry`) un **analizador en
tiempo de compilación**:

| Usted escribe                          | Tipo nominal (`verum_types`) | Analizador de `LiteralRegistry` |
|----------------------------------------|------------------------------|----------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                       | Analizador JSON (+ comprobación estructural al analizar) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                   | Analizador de dialectos SQL      |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                      | Validador de expresiones regulares |
| `url#"https://example.com/path"`       | `Uri`                        | Analizador de URI (RFC 3986)     |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                   | Analizador ISO-8601              |
| `ip#"2001:db8::1"`                     | `IpAddr`                     | *(solo tipo; sin analizador integrado)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                    | *(solo tipo; sin analizador integrado)* |

Asignar tipos nominales distintos separa los literales de dominio del `Text` sin
tipar durante la comprobación de tipos, mientras que `LiteralRegistry`
proporciona los analizadores en tiempo de compilación usados en
`MacroExpansionPhase`.

## El registro completo de etiquetas {#the-full-tag-registry}

El analizador sintáctico reduce cada literal fuente `tag#"..."` /
`tag#"""..."""` (salvo `contract#`, que usa `LiteralKind::Contract`) a
`LiteralKind::Composite`, y `verum_types` asigna los tipos nominales mostrados a
continuación (`crates/verum_types/src/infer/env.rs`). Las etiquetas no
reconocidas recaen en `Text` salvo que las gestione una declaración
`@tagged_literal` personalizada.

### Intercambio de datos {#data-interchange}

```verum
json#"..."     → Json            // comprobación estructural básica al analizar
json5#"..."    → Text            // sin entrada en tipado Composite; recae en Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` comprueba la estructura JSON básica en tiempo de análisis sintáctico
(token JSON inicial válido y llaves, corchetes y comillas equilibrados) y
analiza JSON completo en `LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` es reconocido por la gramática de etiquetas del analizador léxico, pero
la tabla de tipado `Composite` del analizador sintáctico no le asigna un tipo
nominal separado, por lo que recae en `Text`. Prefiere `json#` cuando necesites
tipado nominal y comprobaciones estructurales en tiempo de análisis sintáctico.

### Lenguajes de consulta {#query-languages}

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` asigna actualmente el tipo nominal no parametrizado `SqlQuery` a
los literales `sql#`. En `LiteralRegistry`, el analizador SQL (`sql#`,
`sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`,
`mysql#`) valida la sintaxis del dialecto, cuenta las ranuras de parámetros
`${expr}` y calcula una huella digital de sentencia de 64 bits.

### Coincidencia de patrones {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` incluye un validador de expresiones regulares en tiempo de
compilación para `rx#` y `regex#` (ejecutado en `MacroExpansionPhase`). En la
canalización predeterminada de la CLI, `rx#"..."` asigna el tipo `Regex` sin
validar ni compilar el patrón en un valor `Regex` en tiempo de ejecución —
consulta [Recetario → Regex](/es/docs/cookbook/regex) y
[`text/regex`](/es/docs/stdlib/text) para construir patrones ejecutables con
`Regex.new(...)`.

:::danger{title="Tipos nominales de etiqueta frente a declaraciones concretas en core/"}

Varios tipos de etiqueta asignados por `verum_types` son nombres nominales
simbólicos sin una declaración `type` concreta correspondiente en `core/`:

- **Declarados en `core/`**: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`,
  `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`, `Duration`,
  `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer` y `ShellCommand` (ten en
  cuenta que `core.net.http.Version` es el enumerado de versión del protocolo
  HTTP, no un tipo de versión semántica).
- **Solo nominales (sin declaración de tipo concreta en `core/`)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`, `Xml`,
  `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`, `Base64`, `HexBytes`,
  `PercentEncoded`, `LuaScript`, `Assembly`, `GeoCoord`, `ChemicalFormula` y
  `MusicNotation`.

Además, el comprobador de tipos mantiene dos tablas de etiquetas separadas: los
literales fuente analizados como `LiteralKind::Composite`
(`crates/verum_types/src/infer/env.rs`) usan `Uri`, `Json`, `Yaml`, `Xml`,
`HtmlTemplate`, `CssStyles`, `Hostname`, `ChemicalFormula`, `MusicNotation` y
`GeoCoord`, mientras que `infer_tagged_literal_type` para
`LiteralKind::Tagged` (`crates/verum_types/src/infer/modules.rs`) mapea esas
etiquetas a `Url`, `JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`,
`CssStylesheet`, `Host`, `Chemical`, `Musical` y `GeoPoint` (y también mapea
`json5#` a `JsonValue` y `ratio#` a `Ratio`). Como `url#"..."` en el código
fuente toma la ruta `Composite`, su tipo es `Uri` en lugar de
`core.net.url.Url`.

A diferencia del resto de etiquetas —que actualmente se reducen a constantes de
cadena planas en tiempo de ejecución—, **`sh#"..."` se reduce directamente a
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) con escape POSIX
automático sobre `${expr}` mediante `Escaper.posix` e inserciones explícitas
sin escape `$unsafe{expr}` tanto en el Nivel 0 como en el Nivel 1 AOT (véase
[Modo de scripts → literales `sh#`](/es/docs/getting-started/script-mode#top-level-statements)).
Para otros dominios en código ejecutable, construye valores mediante el
constructor propio de cada tipo de la biblioteca estándar (`Regex.new`,
`Url.parse`, `Uuid.parse`, etc.).
:::

### Identificadores {#identifiers}

```verum
url#"..."      → Uri             // RFC 3986 (`Url` en infer_tagged_literal_type)
uri#"..."      → Uri             // URI genérico (`Url` en infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // ruta del sistema de archivos
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Temporales {#temporal}

```verum
d#"2026-04-17"                → DateTime   // alias: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

Todos los literales `d#`, `date#`, `datetime#` y `dt#` asignan el tipo nominal
`DateTime`; usa `time#` para `Time`, `dur#`/`duration#` para `Duration` y
`tz#`/`timezone#` para `Timezone`.

### Redes {#networking}

```verum
ip#"192.168.1.1"              → IpAddr     // v4 o v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` en infer_tagged_literal_type
```

### Versionado, codificación {#versioning-encoding}

```verum
ver#"1.2.3"                   → Version    // alias: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Estructurados {#structured}

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` en infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Código / guiones {#code-script}

```verum
sh#"..."                      → ShellCommand  // alias: shell#, bash#; `${expr}` con escape POSIX + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` en infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // literal de especificación formal (`LiteralKind::Contract`)
```

### Científicos {#scientific}

```verum
chem#"H2O"                    → ChemicalFormula  // alias: chemical#, formula#
music#"C major"               → MusicNotation    // alias: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` en infer_tagged_literal_type
```

## Interpolación: `${expr}` dentro de literales etiquetados {#interpolation-expr-inside-tagged-literals}

Los literales etiquetados admiten interpolación de expresiones con `${expr}` —
un `$` aislado es literal.

En `sh#"..."`, el generador de código VBC reduce las inserciones `${expr}`
directamente tanto en Nivel 0 como en Nivel 1 AOT, escapando cada valor
interpolado mediante `core.shell.escape.Escaper.posix` (mientras que
`$unsafe{expr}` inserta texto sin escapar de forma explícita):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

En `sql#` y `json#`, `${expr}` marca posiciones de inserción de parámetros o
valores para el analizador de dominio:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Ten en cuenta que la extracción de ranuras de parámetros de `sql#` se ejecuta
en `LiteralRegistry` (`MacroExpansionPhase`), mientras que en la canalización
predeterminada de la CLI actualmente solo `sh#` realiza la reducción completa
en tiempo de ejecución de `${expr}`.

## Comillas simples vs. comillas triples {#single-vs-triple-quotes}

| Forma                | ¿Escapes? | ¿Multilínea? | Regla de comilla de cierre |
|----------------------|-----------|--------------|----------------------------|
| `tag#"..."`          | sí        | no           | `"` cierra el literal; escapa las comillas internas con `\"` |
| `tag#"""..."""`      | no        | sí           | `"` y `""` incrustadas son literales; `N >= 3` comillas `"` consecutivas cierran dejando `N - 3` comillas finales literales |

El contenido entre comillas triples está **en bruto** — sin `\n`, sin `\t`. Una
comilla `"` simple o doble `""` dentro del cuerpo no requiere escape; una
secuencia de tres o más `"` consecutivas cierra el literal y conserva `N - 3`
comillas al final del contenido:

```verum
let quoted = rx#""""bar"""";    // el patrón es "bar" (4 comillas de cierre -> 1 " literal + """)
```

La interpolación (`${expr}`) funciona tanto en la forma simple como en la
triple.

## Etiquetas personalizadas {#custom-tags}

Los manejadores de literales etiquetados definidos por el usuario se declaran
adjuntando `@tagged_literal("tag")` a una `meta fn` de un solo parámetro con un
tipo de retorno explícito:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // analizar KDL en tiempo de compilación y emitir tokens que construyen un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Reglas aplicadas durante la Pasada 1 (`MetaRegistryPhase`):

1. El manejador **debe** llevar `@tagged_literal("tag")` sobre una `meta fn`.
2. **Debe** recibir exactamente un parámetro (el contenido del literal) y
   declarar un tipo de retorno explícito.
3. Los errores de validación se notifican mediante
   `CompileDiag.emit_error(...)` (o `@error(...)` en posición de expresión).

Consulta **[Manejadores de literales](/es/docs/language/meta/literal-handlers)**
para conocer el estado completo de registro y despacho (`ParsedLiteral::Custom`
frente a los analizadores integrados de `LiteralRegistry`).

## Literales etiquetados en el sistema de tipos {#tagged-literals-in-the-type-system}

El tipo nominal de un literal etiquetado se compone con refinamientos y
declaraciones `const`:

```verum
// Valor refinado:
let even: Int { self % 2 == 0 } = 42;

// Literal etiquetado con su tipo nominal:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interacción con `@verify` {#interaction-with-verify}

Al verificar código que realiza coincidencias contra expresiones regulares,
construye un `Regex` compilado con `Regex.new(...)` y llama a `.is_match(text)`
(`Text.matches` es un iterador de subcadenas, no un predicado de expresión
regular):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Gramática {#grammar}

De la [referencia de la gramática](/es/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Véase también {#see-also}

- **[Sintaxis](/es/docs/language/syntax#tagged-literals)** — la superficie léxica.
- **[Manejadores de literales](/es/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal` y `@interpolation_handler`.
- **[Metaprogramación](/es/docs/language/meta/overview)** — programación en tiempo de compilación y registro multipasada.
- **[`text/regex`](/es/docs/stdlib/text)** — la API de `Regex`.
- **[Seguridad](/es/docs/guides/security)** — interpolación segura y defensa contra inyecciones.
