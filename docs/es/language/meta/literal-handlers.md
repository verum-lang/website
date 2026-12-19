---
sidebar_position: 8
title: Manejadores de literales
description: 'Literales etiquetados (sql#"..."), literales con sufijo (42_px), manejadores de interpolación y cómo registrar los suyos propios.'
locale: "es"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "341511ea5ef1738e"
slug: "/es/docs/language/meta/literal-handlers"
---

# Manejadores de literales {#literal-handlers}

Un manejador de literales es una función `meta` que recibe el texto sin
procesar de un literal y devuelve un `TokenStream`. El sistema de literales
de Verum se construye por completo sobre esta primitiva. No existe una lista
fija de formas literales «especiales»: `sql#"..."`, `json#"..."`, `rx#"..."`,
`42_px`, `3.14_ft` y todo lo demás son extensibles por el usuario,
implementados mediante funciones `meta` ordinarias sobre las que el compilador
despacha.

Esta página es la referencia completa para las tres categorías de
manejadores de literales: **literales etiquetados**, **literales con sufijo**
y **manejadores de interpolación**. La cuarta forma —los literales
adaptativos al contexto— es una composición de las tres primeras y se cubre
al final.

## Por qué usar manejadores de literales {#why-literal-handlers}

La motivación es clara: los datos específicos de dominio en el código fuente
no encajan bien como cadenas opacas.

```verum
// Sin manejadores: todo es Text, todos los errores son en tiempo de ejecución:
let q: Text = "SELECT * FROM users WHERE id = ?";
let re: Text = r"^[a-z]+@[a-z]+\.[a-z]+$";
let width: Int = 120;   // ¿son píxeles, porcentaje, columnas?

// Con manejadores: tipados y validados en tiempo de compilación:
let q = sql#"SELECT * FROM users WHERE id = :id";   // SqlQuery<[id: Int]>
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";             // CompiledRegex
let width = 120_px;                                 // Pixels
```

El texto del literal se analiza sintácticamente en tiempo de compilación, se
tipa con precisión y cualquier error de sintaxis aparece como un error de
compilación que señala dentro del literal. En tiempo de ejecución se transporta
la representación ya analizada, no la cadena.

## Literales etiquetados {#tagged-literals}

Forma: `tag#"content"` (una sola línea) o `tag#"""content"""` (multilínea).
La etiqueta (`tag`) es un identificador que nombra un manejador registrado;
el contenido es el texto entre los delimitadores.

### Registro de un manejador {#registering-a-handler}

```verum
@tagged_literal("sql")
pub meta fn sql_literal(content: Text, span: Span) -> TokenStream
    using [AstAccess, CompileDiag]
{
    let parsed = match SqlParser.parse(&content) {
        Result.Ok(ast) => ast,
        Result.Err(e) => {
            CompileDiag.emit_error(&f"sql: {e.message}", e.span_within(span));
            return TokenStream.empty();
        }
    };

    let param_names = parsed.bind_params.iter().map(|p| p.name).collect();
    let param_types = parsed.infer_param_types();

    quote {
        SqlQuery<[${lift(param_types)}]>.from_parsed(
            ${lift(parsed.to_canonical())},
            ${lift(param_names)}
        )
    }
}
```

### Uso {#usage}

```verum
let q = sql#"SELECT id, name FROM users WHERE id = :id AND active = :active";
// q tiene tipo SqlQuery<[id: Int, active: Bool]>
// Errores en tiempo de compilación:
//   - SQL mal formado
//   - Columna o tabla ausente del esquema (si el contexto Schema está disponible)
//   - Parámetro de enlace sin una vinculación correspondiente en Verum
```

### Forma multilínea {#multi-line-form}

```verum
let html = html#"""
    <div class="card">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
"""
```

El manejador recibe el contenido sin procesar con la sangría inicial
recortada hasta la sangría común mínima, lo que coincide con la mayoría de
las expectativas de formateo.

### Literales etiquetados estándar incluidos con el compilador {#standard-tagged-literals-shipped-with-the-compiler}

| Etiqueta  | Se analiza como                   | Origen del manejador  |
|-----------|-----------------------------------|-----------------------|
| `sql#`    | `SqlQuery<Params>`                | `core.tagged.sql`     |
| `rx#`     | `CompiledRegex`                   | `core.tagged.regex`   |
| `json#`   | `JsonValue` (validado)            | `core.tagged.json`    |
| `uri#`    | `Uri` (validado según RFC 3986)   | `core.tagged.uri`     |
| `time#`   | `Instant` / `Duration` (RFC 3339) | `core.tagged.time`    |
| `html#`   | `HtmlFragment`                    | `core.tagged.html`    |
| `css#`    | `CssRule`                         | `core.tagged.css`     |
| `shell#`  | `ShellCommand` (con escape)       | `core.tagged.shell`   |
| `path#`   | `Path` (validado, sin `..`)       | `core.tagged.path`    |
| `email#`  | `EmailAddress` (RFC 5322-lite)    | `core.tagged.email`   |
| `uuid#`   | `Uuid`                            | `core.tagged.uuid`    |
| `ipv4#`   | `Ipv4Addr`                        | `core.tagged.net`     |
| `ipv6#`   | `Ipv6Addr`                        | `core.tagged.net`     |
| `cidr#`   | `CidrBlock`                       | `core.tagged.net`     |
| `hex#`    | `Bytes` (decodificado en hex)     | `core.tagged.bytes`   |
| `base64#` | `Bytes` (decodificado en b64)     | `core.tagged.bytes`   |

El código fuente completo de cada manejador se incluye en `core.tagged.*`. Un
proyecto puede reemplazar un manejador etiquetado definiendo uno con la misma
etiqueta en un ámbito de mayor prioridad; véase **Resolución de prioridad** más
abajo.

### Requisitos de contexto {#context-requirements}

Los manejadores etiquetados pueden necesitar contextos adicionales:

- La validación de texto puro (`rx#`, `email#`, `uuid#`) solo necesita
  `AstAccess` + `CompileDiag`.
- Los manejadores conscientes del esquema (`sql#` frente a un esquema tipado,
  `json#` frente a un esquema JSON) necesitan `Schema`.
- Los manejadores que leen recursos externos (por ejemplo, un manejador
  `import#"..."` que obtiene un esquema desde el disco) necesitan `BuildAssets`.

La cláusula `using [...]` del manejador los declara del mismo modo que
cualquier otra función `meta`.

## Literales con sufijo {#suffixed-literals}

Forma: `value_suffix` — un literal numérico seguido inmediatamente por un
guion bajo y un identificador. El sufijo nombra un manejador registrado.

### Registro de un manejador {#registering-a-handler-1}

```verum
@suffixed_literal("px")
pub meta fn pixels(value: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match value {
        Literal.Int(n, _) => quote { Pixels(${lift(n)}) },
        Literal.Float(n, _) => {
            CompileDiag.emit_error(
                "pixels must be integral — use `.round() as Int` if necessary",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("px suffix requires a numeric literal", span);
            TokenStream.empty()
        }
    }
}
```

### Uso {#usage-1}

```verum
let width: Pixels = 120_px;       // → Pixels(120)
let height: Pixels = 1080_px;     // → Pixels(1080)
let scale: Pixels = 1.5_px;       // error de compilación: no es entero
```

### Literales con sufijo estándar {#standard-suffixed-literals}

Los literales de unidades se incluyen en `core.units`:

| Familia de sufijos | Ejemplos                                            | Tipo                       |
|--------------------|-----------------------------------------------------|----------------------------|
| Longitud           | `120_px`, `2_cm`, `100_mm`, `10_m`, `2.4_km`        | `Length<UnitKind>`         |
| Tiempo             | `500_ms`, `30_s`, `5_min`, `2_h`, `7_days`          | `Duration<UnitKind>`       |
| Tamaño de datos    | `1024_B`, `128_KiB`, `2_MiB`, `4_GiB`               | `DataSize<UnitKind>`       |
| Frecuencia         | `100_Hz`, `2_kHz`, `5_MHz`, `3_GHz`                 | `Frequency<UnitKind>`      |
| Ángulo             | `90_deg`, `3.14_rad`, `100_gon`                     | `Angle<UnitKind>`          |
| Porcentaje / razón | `50_pct`, `0.5_ratio`                               | `Percent` / `Ratio`        |
| Moneda             | `100_usd`, `99.99_eur`, `150_gbp`                   | `Money<Currency>`          |

La aritmética de unidades se verifica en tiempo de compilación: `2_km + 500_m`
es válido, `2_km + 500_ms` es un error de tipos. El protocolo completo de
unidades reside en la sección `core.units` de la biblioteca estándar.

### Manejadores de sufijo conscientes del refinamiento {#refinement-aware-suffix-handlers}

Un manejador de sufijo puede emitir un tipo refinado:

```verum
@suffixed_literal("port")
pub meta fn port_literal(v: Literal, span: Span) -> TokenStream
    using [CompileDiag]
{
    match v {
        Literal.Int(n, _) if n >= 1 && n <= 65535 => {
            quote { Port<{1..=65535}>.unchecked(${lift(n)}) }
        }
        Literal.Int(n, _) => {
            CompileDiag.emit_error(
                &f"port number {n} out of range [1, 65535]",
                span
            );
            TokenStream.empty()
        }
        _ => {
            CompileDiag.emit_error("port suffix requires an integer", span);
            TokenStream.empty()
        }
    }
}

// Uso:
let p = 8080_port;        // Port { 1 <= self && self <= 65535 }
let bad = 70000_port;     // error de compilación: fuera de rango
```

## Manejadores de interpolación {#interpolation-handlers}

Un literal de formato —escrito con el prefijo `f"..."` o con un prefijo de
manejador de interpolación— puede ser procesado por un manejador, en lugar de
por el formateador predeterminado. Así es como `log.info(level"message {x}")`
o `assert(invariant"x > 0 && x < n")` adquieren semántica específica de
dominio.

### Registro de un manejador {#registering-a-handler-2}

```verum
@interpolation_handler("sql")
pub meta fn sql_interpolation(parts: List<InterpPart>, span: Span)
    -> TokenStream
    using [AstAccess, CompileDiag]
{
    let mut sql_text = Text.new();
    let mut bind_exprs = List.new();

    for part in parts.iter() {
        match part {
            InterpPart.Literal(s) => sql_text.push_str(&s),
            InterpPart.Interpolated(expr) => {
                sql_text.push_str(&f" ?{bind_exprs.len()+1} ");
                bind_exprs.push(expr.clone());
            }
        }
    }

    let parsed = SqlParser.parse(&sql_text)?;
    quote {
        Database.execute_prepared(
            ${lift(parsed.to_canonical())},
            &[$[for e in bind_exprs { ${e}, }]]
        )
    }
}
```

### Uso {#usage-2}

```verum
let id = 42;
let user = sql"SELECT * FROM users WHERE id = {id} AND active = true";
// Se compila a una sentencia preparada con `id` vinculado como primer
// parámetro. La inyección SQL es imposible por construcción.
```

### `InterpPart` {#interppart}

El manejador recibe una lista de partes:

```verum
type InterpPart is
    | Literal(Text)           // un tramo de texto plano entre llaves
    | Interpolated(ExprAst);  // el contenido de un grupo {expr}
```

El manejador predeterminado `f"..."` concatena las partes mediante el
protocolo `Display`; un manejador personalizado puede hacer lo que desee con
los fragmentos.

### Manejadores de interpolación comunes {#common-interpolation-handlers}

| Prefijo     | Propósito                                                     | Origen del manejador |
|-------------|---------------------------------------------------------------|----------------------|
| `f"..."`    | Formateador predeterminado: `Display` por parte               | `core.fmt`           |
| `sql"..."`  | SQL preparado; los valores interpolados pasan a ser de enlace | `core.tagged.sql`    |
| `html"..."` | HTML; los valores interpolados se escapan para HTML           | `core.tagged.html`   |
| `shell"..."`| Comando de shell; valores interpolados escapados para shell   | `core.tagged.shell`  |
| `log"..."`  | Registro estructurado con campos extraídos                    | `core.tagged.log`    |
| `path"..."` | Ruta; los valores interpolados se escapan para rutas          | `core.tagged.path`   |

Los manejadores sensibles a la seguridad (`sql`, `html`, `shell`, `path`)
realizan el escape automáticamente en tiempo de compilación. Son la razón
principal por la que existen los manejadores de interpolación: cierran por
construcción toda una clase de vulnerabilidades de inyección.

## Literales adaptativos al contexto {#context-adaptive-literals}

La composición de literales etiquetados e interpolados con conciencia de
esquema o contexto. Por ejemplo: `color#"red"` se resuelve de forma distinta
en un contexto `@ColorTheme(Dark)` que en un contexto `@ColorTheme(Light)`,
eligiendo el tono adecuado al tema.

```verum
@context_adaptive_literal("color")
pub meta fn color(content: Text, span: Span)
    -> TokenStream
    using [ProjectInfo, AstAccess, CompileDiag]
{
    // Las características son BOOLEANAS en ProjectInfo: `is_feature_enabled`,
    // `enabled_features`, `default_features`. No existe búsqueda clave-valor,
    // así que un tema es una bandera y su ausencia es el valor predeterminado
    // en lugar de un error que reportar.
    let dark = ProjectInfo.is_feature_enabled("dark_theme");
    let table = if dark { dark_palette() } else { light_palette() };

    match table.get(&content) {
        Maybe.Some(rgb) => quote { Color.new(${lift(rgb)}) },
        Maybe.None => {
            CompileDiag.emit_error(&f"no colour named `{content}` in theme", span);
            TokenStream.empty()
        }
    }
}
```

## Resolución de prioridad {#priority-resolution}

Varios `cogs` en un grafo de dependencias pueden definir manejadores para la
misma etiqueta o sufijo. El compilador resuelve con una prioridad
determinista:

1. **Los manejadores del `cog` actual** prevalecen sobre los manejadores
   importados.
2. Entre las importaciones, **las importaciones explícitas**
   (`mount core.tagged.sql;`) prevalecen sobre las reexportaciones transitivas.
3. Los empates se resuelven alfabéticamente por el nombre del `cog`,
   registrando el conflicto como una advertencia del linter que nombra a
   ambos contendientes.

Un proyecto puede establecer un manejador como predeterminado para todo el
`cog` reexportándolo bajo `core.tagged.*` o listándolo en
`[meta.tagged_literals]` dentro de `verum.toml`.

## Atributos de seguridad {#safety-attributes}

Los manejadores de interpolación que aceptan entradas controladas por el
usuario deben documentar su clase de seguridad. Los atributos convencionales
son:

| Atributo   | Significado                                                                |
|------------|----------------------------------------------------------------------------|
| `@safe`    | Predeterminado. El manejador escapa o rechaza entradas inseguras.          |
| `@unsafe`  | El manejador puede emitir entradas literalmente. Emite advertencia al usar.|

Un manejador sin atributo de seguridad se trata convencionalmente como
`@safe` cuando realiza únicamente escape a nivel de cadena, y como `@unsafe`
cuando emite cualquier valor interpolado literalmente. Los proyectos sensibles
a la seguridad pueden elevar la advertencia por falta de seguridad a error en
`verum.toml` bajo `[lint]`.

## Depuración de literales {#debugging-literals}

:::note{title="No implementado"}

`--show-expansions` no es una opción que `verum build` o `verum check`
acepten actualmente; ambos responden `error: unexpected argument
'--show-expansions' found`. La sección siguiente describe la herramienta
prevista.

:::

Pasar `--show-expansions` a `verum build` (o `verum check`) emite la forma
posterior a la expansión de cada literal etiquetado e interpolado de la
compilación, para que pueda leer exactamente qué produjo el manejador.

## Véase también {#see-also}

- **[Literales etiquetados (página del lenguaje)](/es/docs/language/tagged-literals)**
  — la documentación orientada al usuario del conjunto estándar.
- **[Tipos de macros](./macro-kinds)** — cómo encajan los manejadores de
  literales entre las cuatro formas de macros.
- **[API de flujo de tokens](./token-api)** — `InterpPart`, `Literal`,
  `Span`.
- **[Modelo de compilación](./compilation-model)** — cuándo se ejecuta la
  expansión de literales.
- **[Diagnósticos](./error-codes)** — cómo se estructuran los diagnósticos
  de los manejadores de literales.
