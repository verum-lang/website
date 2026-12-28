---
sidebar_position: 8
title: Manejadores de literales
description: Literales etiquetados (sql#"...", rx#"...", json#"...", sh#"..."), analizadores de LiteralRegistry, interpolación etiquetada (${expr}), @tagged_literal y @interpolation_handler.
locale: "es"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/es/docs/language/meta/literal-handlers"
---

# Manejadores de literales {#literal-handlers}

La arquitectura de manejadores de literales de Verum separa los literales específicos de dominio —consultas SQL, expresiones regulares, fechas, URIs, documentos JSON y comandos de shell— de las cadenas `Text` sin tipar mediante tipos de dominio nominales y analizadores en tiempo de compilación en `LiteralRegistry`.

La gramática (`grammar/verum.ebnf`) admite:

- **Literales etiquetados** — `tag#"content"` (cadena simple con secuencias de escape) y `tag#"""content"""` (cadena multilínea sin procesar).
- **Literales etiquetados con interpolación** — `tag#"prefix ${expr} suffix"` y `tag#"""... ${expr} ..."""`, combinando etiquetas de dominio con interpolación `${expr}`.
- **Cadenas de formato y manejadores de interpolación segura** — los integrados `f"..."` / `fmt"..."` y manejadores personalizados declarados con `@interpolation_handler("name")`.

:::warning{title="Alcance del pipeline: MacroExpansionPhase frente a la CLI predeterminada"}

El análisis completo en tiempo de compilación mediante `LiteralRegistry::parse_literal` se ejecuta en `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`) al procesar nodos `LiteralKind::Tagged`.

El `CompilationPipeline` predeterminado de la CLI (`verum check`, `verum run`, `verum build`) **no** invoca actualmente `LiteralRegistry::parse_literal`: ejecuta comprobaciones estructurales básicas en tiempo de análisis sobre `json#` y `sh#` (`verum_fast_parser`), asigna tipos de etiqueta nominales en `verum_types` y reduce `sh#` directamente a `core.shell.command.ShellCommand.new(...)` con escape POSIX (`Escaper.posix`), sin validar el contenido en otras etiquetas. Véase **[Literales etiquetados](/es/docs/language/tagged-literals)** para consultar la tabla completa de tipos y el comportamiento de reducción de la CLI predeterminada.

:::

## Inicio rápido {#quick-start}

Utiliza literales de formato integrados (`f"..."`) y literales enteros tipados
(`0xFF_u8`) comprobados directamente por el compilador:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Por qué usar manejadores de literales {#why-literal-handlers}

```verum
// Text simple — sin tipo de dominio:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Literales etiquetados — tipos de dominio nominales, con analizadores en LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Cuando `MacroExpansionPhase` invoca `LiteralRegistry::parse_literal`, los errores de sintaxis dentro de un literal etiquetado admitido se informan en tiempo de compilación con el tramo de origen del literal.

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

Las comillas triples `"""..."""` son cadenas multilínea sin procesar (sin procesamiento de escapes con barra invertida; las comillas incrustadas `"` y `""` son literales, y una secuencia de `N >= 3` comillas consecutivas cierra el literal dejando `N - 3` comillas literales al final), manteniendo la compatibilidad con la interpolación `${expr}` en literales etiquetados con interpolación:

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

### Literales etiquetados integrados en `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) preregistra estos analizadores de literales etiquetados integrados para `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Etiqueta(s) | Variante de `ParsedLiteral` | Descripción |
|-------------|-----------------------------|-------------|
| `d#`, `date#`, `datetime#` | `DateTime` (marca de tiempo Unix) | Fecha / fecha y hora ISO 8601 (p. ej. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosegundos) | Literal de duración (p. ej. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Validador de expresiones regulares |
| `interval#` | `Interval` | Intervalo numérico con límites inclusivos/exclusivos (p. ej. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Matriz de coma flotante en orden por filas (p. ej. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Analizador de URI / URL según RFC 3986 |
| `email#` | `Email` | Analizador de direcciones de correo electrónico |
| `uuid#`, `guid#` | `Uuid` | Analizador de UUID normalizado |
| `json#` | `Json` | Analizador de JSON (también comprobado estructuralmente en tiempo de análisis en la CLI predeterminada) |
| `xml#` | `Xml` | Analizador de documentos XML |
| `yaml#`, `yml#` | `Yaml` | Analizador de documentos YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Analizador de SQL con etiqueta de dialecto, ranuras de parámetros `${expr}` y huella de sentencia de 64 bits |

Dos etiquetas adicionales se manejan fuera de `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: no está prerregistrada en la tabla de manejadores de `LiteralRegistry` (a pesar de tener una rama `ParsedLiteral::ShellCmd`); en la generación de código VBC (`verum_vbc`) se reduce directamente a `core.shell.command.ShellCommand.new(...)` con `${expr}` escapado automáticamente mediante `core.shell.escape.Escaper.posix` (`$unsafe{...}` omite el escape).
- **`contract#"..."`**: reconocida en la gramática para anotaciones de contratos de verificación formal.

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

:::note{title="Despacho actual para manejadores integrados y personalizados de @tagged_literal"}

En `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`), las etiquetas integradas listadas arriba ejecutan sus analizadores en tiempo de compilación dentro de `LiteralRegistry` para nodos `LiteralKind::Tagged`, mientras que los manejadores `@tagged_literal("tag")` definidos por el usuario se validan y registran durante la Pasada 1 y actualmente producen `ParsedLiteral::Custom` en lugar de ejecutar el cuerpo de Verum del usuario en línea.

En el `CompilationPipeline` predeterminado de la CLI (`verum check`, `verum run`, `verum build`), no se invoca `LiteralRegistry::parse_literal`: los literales etiquetados reciben tipos nominales en `verum_types`, se ejecutan comprobaciones estructurales básicas en tiempo de análisis para `json#` y `sh#`, y `sh#` se reduce directamente a `ShellCommand.new(...)`. Véase **[Literales etiquetados](/es/docs/language/tagged-literals)**.

:::

## Manejadores de interpolación {#interpolation-handlers}

La interpolación de cadenas integrada utiliza `f"Hello {name}"` (o `fmt"..."`), formateando cada `{expr}` mediante `Display` con especificadores de formato opcionales (`{val:.2}`).

Para interpolación segura específica de dominio (como consultas parametrizadas o marcado con escape automático), la Pasada 1 (`MetaRegistryPhase`) admite `@interpolation_handler("name")` sobre una `meta fn` de dos parámetros:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

En código ejecutable bajo la tubería predeterminada de la CLI, `sh#"ls -la ${dir}"` se reduce directamente a `ShellCommand.new(...)` con escape POSIX automático sobre `${expr}` tanto en el Nivel 0 como en el Nivel 1 AOT; el análisis de ranuras de parámetros de `sql#"SELECT * FROM users WHERE id = ${id}"` se ejecuta en `LiteralRegistry` bajo `MacroExpansionPhase` (fuera de `MacroExpansionPhase`, utilice APIs de consultas parametrizadas en `core.database` al ejecutar consultas en tiempo de ejecución).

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
