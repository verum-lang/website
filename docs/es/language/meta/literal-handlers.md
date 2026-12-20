---
sidebar_position: 8
title: Manejadores de literales
description: Literales etiquetados en tiempo de compilación (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), interpolación etiquetada (`${expr}`), `@tagged_literal` y `@interpolation_handler`.
locale: "es"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/es/docs/language/meta/literal-handlers"
---

# Manejadores de literales {#literal-handlers}

Verum valida literales específicos de dominio en tiempo de compilación en lugar de dejar consultas SQL, expresiones regulares, fechas, URIs, documentos JSON o comandos de shell como cadenas `Text` sin comprobar.

La gramática (`grammar/verum.ebnf`) admite:

- **Literales etiquetados** — `tag#"content"` (cadena simple con secuencias de escape) y `tag#"""content"""` (cadena multilínea sin procesar).
- **Literales etiquetados con interpolación** — `tag#"prefix ${expr} suffix"` y `tag#"""... ${expr} ..."""`, combinando análisis de dominio en tiempo de compilación con interpolación segura `${expr}`.
- **Cadenas de formato y manejadores de interpolación segura** — los integrados `f"..."` / `fmt"..."` y manejadores personalizados declarados con `@interpolation_handler("name")`.

## Por qué usar manejadores de literales {#why-literal-handlers}

```verum
// Sin literales etiquetados — Text simple, los errores esperan al tiempo de ejecución:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Con literales etiquetados — analizados y validados en tiempo de compilación:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Los errores de sintaxis dentro de un literal etiquetado se informan en tiempo de compilación con el tramo de origen del literal.

## Literales etiquetados {#tagged-literals}

Sintaxis (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Forma multilínea {#multi-line-form}

Las comillas triples `"""..."""` son cadenas multilínea sin procesar (sin procesamiento de escapes con barra invertida; escriba `""""` para una comilla triple literal), manteniendo la compatibilidad con la interpolación `${expr}` en literales etiquetados con interpolación:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Literales etiquetados integrados incluidos con el compilador {#built-in-tagged-literals-shipped-with-the-compiler}

El compilador preregistra estos analizadores de literales etiquetados integrados en `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Etiqueta(s) | Representación analizada | Descripción |
|-------------|--------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (marca de tiempo Unix) | Fecha / fecha y hora ISO 8601 (p. ej. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosegundos) | Literal de duración (p. ej. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Expresión regular validada en tiempo de compilación |
| `interval#` | `Interval` | Intervalo numérico con límites inclusivos/exclusivos (p. ej. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriz de coma flotante en orden por filas (p. ej. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL validada según RFC 3986 |
| `email#` | `Email` | Dirección de correo electrónico validada |
| `uuid#`, `guid#` | `Uuid` | UUID validado y normalizado |
| `json#` | `Json` | Valor JSON validado en tiempo de compilación |
| `xml#` | `Xml` | Documento XML validado en tiempo de compilación |
| `yaml#`, `yml#` | `Yaml` | Documento YAML validado en tiempo de compilación |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL validado en tiempo de compilación con etiqueta de dialecto, ranuras de parámetros `${expr}` y huella de sentencia de 64 bits |
| `sh#` | `ShellCmd` | Plantilla de comando de shell reducida a `core.shell.exec.sh()` con `${expr}` escapado automáticamente mediante `core.shell.escape.Escaper.posix` (`$unsafe{...}` omite el escape dentro de `unsafe`) |

Además, la gramática reconoce `contract#"..."` para anotaciones de contratos de verificación formal.

### Registro de un manejador `@tagged_literal` personalizado {#registering-a-custom-taggedliteral-handler}

Los manejadores de literales etiquetados personalizados se registran en la Pasada 1 (`MetaRegistryPhase`) adjuntando `@tagged_literal("tag")` a una `meta fn`. La fase de registro valida que el manejador:

1. Esté declarado como una `meta fn`.
2. Acepte **exactamente un parámetro** (el texto del literal).
3. Declare un tipo de retorno explícito.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Despacho actual para manejadores `@tagged_literal` personalizados"}

Las etiquetas integradas listadas arriba ejecutan analizadores completos en tiempo de compilación dentro de `LiteralRegistry`. Los manejadores `@tagged_literal("tag")` definidos por el usuario se validan y registran en `LiteralRegistry` durante la Pasada 1, mientras que la invocación en tiempo de compilación de funciones manejadoras arbitrarias en Verum produce actualmente `ParsedLiteral::Custom` en lugar de ejecutar el cuerpo del usuario en línea.

:::

## Manejadores de interpolación {#interpolation-handlers}

La interpolación de cadenas integrada utiliza `f"Hello {name}"` (o `fmt"..."`), formateando cada `{expr}` mediante `Display` con especificadores de formato opcionales (`{val:.2}`).

Para interpolación segura específica de dominio (como consultas parametrizadas o marcado con escape automático), la Pasada 1 (`MetaRegistryPhase`) admite `@interpolation_handler("name")` sobre una `meta fn` de dos parámetros:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

Para plantillas SQL y de shell en código ordinario hoy en día, prefiera las formas etiquetadas con interpolación integradas `sql#"SELECT * FROM users WHERE id = ${id}"` y `sh#"ls -la ${dir}"`, que realizan análisis en tiempo de compilación, parametrización y escape POSIX directamente en el compilador.

## Anotaciones de seguridad del linter (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

El linter meta (`crates/verum_compiler/src/meta/linter/`) analiza manejadores `meta fn` —incluidos los manejadores de interpolación— en busca de riesgos de inyección y seguridad (inyección SQL, inyección de comandos, recorrido de rutas, concatenación de cadenas sin escape o formateo de entradas externas):

- `@safe` afirma que el manejador supera todas las comprobaciones de seguridad del meta-linter; si se encuentra un patrón inseguro, el linter emite un error estricto.
- `@unsafe` marca un manejador que emite intencionadamente entrada sin escapar; los sitios de llamada emiten advertencias.
- Un manejador sin anotar en el que se detectan patrones inseguros genera una advertencia y se marca automáticamente como `@unsafe`.

## Literales compuestos y adaptativos al contexto {#composite-and-context-adaptive-literals}

La gramática (`grammar/verum.ebnf` §1.5.4) también define producciones sintácticas para literales compuestos (`ident#"..."`, `ident#(...)`, `ident#[...]`, `ident#{...}`) y literales adaptativos al contexto sin prefijo (literales hexadecimales de color `#RRGGBB` / `#RRGGBBAA`, `@ident`, `$ident`). Los atributos de registro personalizados como `@suffixed_literal` o `@context_adaptive_literal` no forman parte del registro de atributos del compilador; utilice los literales etiquetados integrados anteriores o constructores tipados ordinarios (`Duration.from_millis(500)`, `Money.from_cents(...)`) para unidades de dominio.

## Véase también {#see-also}

- **[Literales etiquetados (página del lenguaje)](/es/docs/language/tagged-literals)** — guía orientada al usuario sobre la sintaxis de literales de Verum.
- **[Tipos de macros](./macro-kinds)** — cómo encajan los manejadores de literales entre las cuatro formas de macros.
- **[API de flujos de tokens](./token-api)** — `TokenStream`, `Literal`, `MetaSpan` y `CompileDiag`.
- **[Modelo de compilación](./compilation-model)** — registro en la Pasada 1 y reglas del entorno aislado.
- **[Diagnósticos](./error-codes)** — códigos de error meta y avisos del linter.
