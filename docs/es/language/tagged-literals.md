---
sidebar_position: 25
title: Literales etiquetados
description: "Literales validados en tiempo de compilación — sql#, json#, rx#, url#, d#, y más."
locale: "es"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/es/docs/language/tagged-literals"
---

# Literales etiquetados {#tagged-literals}

Los literales etiquetados de Verum son el puente entre una cadena de bytes y
un valor fuertemente tipado y validado en tiempo de compilación. La gramática
permite cualquier identificador como etiqueta; alrededor de cuarenta etiquetas
son reconocidas por el compilador de forma nativa y producen tipos reales
(`SqlQuery`, `Regex`, `Uri`, …) en lugar de `Text`.

La escritura es siempre la misma:

```verum
tag#"content"          // una sola línea — escapes procesados
tag#"""content"""      // en bruto, multilínea — sin escapes
```

El compilador asigna a cada literal etiquetado su propio **tipo** en tiempo de
análisis sintáctico —esa mitad funciona, y es la mitad que importa para
detectar un `Uri` usado allí donde se esperaba un `Int`.

:::warning{title="El contenido no se valida"}
El contenido claramente inválido es aceptado por **todas** las etiquetas. La
prueba completa consta de tres archivos y acompaña a esta afirmación para que
pueda volver a ejecutarla:

```verum
// bad.vr — cada literal de abajo es un sinsentido para su etiqueta
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` termina con código **0** y sin diagnóstico. Reemplazar
cada literal por uno bien formado también termina con 0, lo cual por sí solo
no probaría nada —un comprobador que ignorase el archivo también devolvería 0
dos veces. Por ello la prueba incluye un tercer archivo que DEBE fallar:

```verum
// mustfail.vr — el control
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Ese control cumple dos funciones. Demuestra que el comprobador realmente lee
este archivo y demuestra que la etiqueta SÍ asigna un tipo al literal —`Uri`,
no `Text`. El tipo se asigna; solo el contenido queda sin examinar. Por lo
tanto, un literal mal formado no constituye un error de compilación hoy en
día; prevea el fallo allí donde consuma el valor.
:::

## ¿Por qué literales etiquetados? {#why-tagged-literals}

Un `Text` simple no le dice nada al compilador sobre la forma de los bytes que
contiene. Los literales etiquetados adjuntan una **gramática** y un **tipo de
resultado**:

| Usted escribe                          | Usted obtiene      | Validado por                   |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | analizador JSON5 relajado      |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | gramática SQL                  |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | compilador de expresiones regulares |
| `url#"https://example.com/path"`       | `Uri`              | analizador de URL (RFC 3986)   |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | analizador ISO-8601            |
| `ip#"2001:db8::1"`                     | `IpAddr`           | analizador IPv4/IPv6           |
| `ver#"1.2.3-rc.4"`                     | `Version`          | analizador de versionado semántico |

La propiedad importante: un valor mal formado **no puede existir** en un
programa Verum. Los validadores se ejecutan antes de que se genere código
alguno.

## El registro completo de etiquetas {#the-full-tag-registry}

La gramática agrupa las etiquetas por categoría. Todas las categorías listadas
a continuación son aceptadas por el compilador; las etiquetas personalizadas
recurren a macros definidas por el usuario.

### Intercambio de datos {#data-interchange}

Tipos de resultado, comprobados pasando cada literal allí donde se requiere un
`Int` y leyendo el tipo que nombra el compilador:

```verum
json#"..."     → Json
json5#"..."    → Text            // NO es un tipo distinto — véase abajo
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` es el caso particular: produce un `Text` plano, por lo que es un alias
únicamente de escritura y no conlleva ninguna de la disciplina de tipos que
tienen los demás. Si desea la ayuda del comprobador, escriba `json#`.

`json#` implementa una gramática **relajada** —cercana a JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // claves sin comillas
        features: [
            "refinement",
            "dependent",     // coma final permitida
        ],
        /* comentarios de bloque permitidos */
        quoted_ok: 'single quotes too',
    }
""";
```

El ejemplo de gramática relajada anterior muestra para qué *sirve* la etiqueta;
tenga en cuenta la advertencia al inicio de esta página: hoy en día el
contenido no se comprueba realmente contra esa gramática, por lo que un cuerpo
que ni siquiera sea JSON también compila.

### Lenguajes de consulta {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 con extensiones comunes
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Los literales SQL participan en el *tipado estructurado de consultas*: el
compilador infiere los tipos de parámetros y la forma de la fila de resultado
a partir de las variables enlazadas de la consulta.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Coincidencia de patrones {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // patrones glob estilo shell
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Los literales de expresiones regulares se validan en tiempo de compilación. **No**
se compilan en una expresión regular —véase el cuadro de peligro en
[cookbook/regex](/es/docs/cookbook/regex), que mide lo que `rx#"..."` hace
realmente hoy. Su API pública es
[`text/regex`](/es/docs/stdlib/text).

:::danger{title="Diez de las dieciocho formas en esta página nombran un tipo que no existe"}

Censo de todos los tipos declarados en `core/`, eliminando los comentarios
para que un nombre dentro de uno no pueda confundirse con una declaración:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nada
```

Ausentes: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Presentes y utilizables como tipos: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` y `ShellCommand`.
A diferencia del resto de etiquetas —que actualmente almacenan una cadena plana
en tiempo de ejecución de modo que las llamadas a métodos se despachan contra
`Text`—, **`sh#"..."` se reduce directamente a `core.shell.command.ShellCommand`**
(`ShellCommand.new(...)`) con escape POSIX automático de `${expr}` mediante
`Escaper.posix` e inserciones explícitas sin escape `$unsafe{expr}` tanto en el
Nivel 0 como en el Nivel 1 AOT (véase
[Modo de scripts → literales `sh#`](/es/docs/getting-started/script-mode#top-level-statements)).
Para las demás etiquetas, la página de expresiones regulares documenta el
comportamiento actual de cadena plana.

Las dos mitades del compilador también discrepan sobre `url#`: una tabla dice
`Url`, otra dice `Uri`, y `Uri` no está declarado en ninguna parte —el
comprobador informará de un método faltante "for type `Uri`" sobre un tipo que
no existe.

Excepto por `sh#"..."`, trate el registro de etiquetas siguiente como la
superficie prevista y construya los valores tipados mediante el constructor
propio de cada tipo al ejecutar código.
:::

### Identificadores {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // URI genérico (superconjunto de URL)
email#"..."    → EmailAddress    // RFC 5321 local+dominio
path#"..."     → Path            // ruta del sistema de archivos, consciente de la plataforma
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporales {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Alias: `date#`, `time#`, `datetime#`. El compilador desambigua `d#"..."`
inspeccionando el contenido —no se necesita indicar una clase explícita.

### Redes {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 o v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Versionado, codificación {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // validado en base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // codificado por porcentaje → Text
```

### Estructurados {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // matriz por filas (row-major)
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Código / guiones {#code-script}

```verum
sh#"..."                      → ShellCommand  // escape POSIX `${expr}` + inserción `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // especificación formal
```

### Científicos {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolación: `${expr}` dentro de literales etiquetados {#interpolation-expr-inside-tagged-literals}

Los literales etiquetados admiten interpolación de expresiones con sustitución
**segura frente a capturas**. La secuencia de escape es siempre `${expr}` —un
`$` aislado es literal.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

El SQL generado está **parametrizado** —no ocurre concatenación de cadenas.
`${table}` es interpretado por el validador SQL como una posición de
identificador; `${id}` se infiere como parámetro. Así es como los literales
etiquetados neutralizan la inyección: el validador, no el programador, decide
dónde son seguros los empalmes.

Para JSON:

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

El validador JSON exige empalmes `${...}` en posiciones donde se espera un
valor JSON; empalmar bytes en bruto en una posición de clave es un error:

```verum
// Error: ${user.field_name} en una posición de clave JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Comillas simples vs. comillas triples {#single-vs-triple-quotes}

| Forma                | ¿Escapes? | ¿Multilínea? | Regla de duplicación para `"""` |
|----------------------|-----------|--------------|---------------------------------|
| `tag#"..."`          | sí        | no           | n/a                             |
| `tag#"""..."""`      | no        | sí           | `""""..."""" `                  |

El contenido entre comillas triples está **en bruto** —sin `\n`, sin `\t`. El
único escape es la regla de cuádruple comilla: `"""` dentro del contenido se
escribe como `""""`.

```verum
let literal = rx#""""bar"""";   // regex que coincide con la cadena bar"""
```

La interpolación (`${expr}`) funciona tanto en la forma simple como en la
triple.

## Etiquetas personalizadas {#custom-tags}

El registro de etiquetas es cerrado para los validadores del compilador, pero
abierto para el código de usuario. Una macro definida por el usuario (`meta fn
foo`) cuyo nombre coincide con una etiqueta desconocida intercepta el literal
en tiempo de análisis sintáctico:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // analizar KDL en tiempo de compilación, emitir un KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Reglas para etiquetas personalizadas:

1. La macro **debe** declararse como `meta fn` y devolver un `TokenStream`.
2. El nombre de la macro es la etiqueta.
3. El cuerpo recibe el contenido del literal como un `tt` (árbol de tokens —
   bytes UTF-8 en bruto envueltos).
4. Los errores de validación se notifican mediante `@error(...)`; la
   compilación se aborta con el diagnóstico de la macro.

## Literales etiquetados en el sistema de tipos {#tagged-literals-in-the-type-system}

El tipo de resultado de un literal etiquetado interactúa con todo el sistema
de tipos:

```verum
// Literal etiquetado refinado:
let even: Int { self % 2 == 0 } = 42;

// Una expresión regular con longitud refinada (tiempo de compilación):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Literales etiquetados en contexto const:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Los refinamientos sobre el resultado se comprueban después de la validación.

## Interacción con `@verify` {#interaction-with-verify}

Los literales etiquetados son especialmente valiosos para código verificado
mediante SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

La expresión regular se compila una vez en tiempo de verificación. El motor
SMT razona sobre el conjunto de patrones, no sobre cadenas arbitrarias.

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

- **[Sintaxis](/es/docs/language/syntax#tagged-literals)** — el registro léxico.
- **[Metaprogramación](/es/docs/language/meta/overview)** — definición de etiquetas personalizadas.
- **[`text/regex`](/es/docs/stdlib/text)** — la API de `Regex`.
- **[Seguridad](/es/docs/guides/security)** — literales etiquetados como
  defensa contra inyecciones.
