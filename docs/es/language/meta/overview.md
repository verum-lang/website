---
sidebar_position: 1
title: Metaprogramación
description: El sistema de metaprogramación de Verum — un único lenguaje utilizado en tiempo de compilación y de ejecución, que unifica atributos, derives, macros, citas, manejadores de literales y reflexión en tiempo de compilación.
locale: "es"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/es/docs/language/meta/overview"
---

# Metaprogramación {#metaprogramming}

La metaprogramación en Verum no es un dialecto separado. **El lenguaje que utiliza en tiempo de compilación es el mismo lenguaje que utiliza en tiempo de ejecución**, con el mismo sistema de tipos, resolución de módulos, contextos y herramientas — ejecutado en una etapa anterior. No existe separación entre `macro_rules!` y macros procedurales, ni el sufijo `!` en ningún lugar de la sintaxis.

Esta página es el mapa del subsistema. Toda forma superficial en tiempo de compilación en Verum —`@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`, `f"..."`, `meta fn` y `quote { ... }`— se resuelve a través de la maquinaria descrita aquí.

La evaluación en tiempo de compilación admite un subconjunto de formas de expresión; aceptar la sintaxis no implica soporte del evaluador. Los paréntesis preservan el cálculo. La evaluación no soportada produce un diagnóstico en lugar de una cita implícita: utilice `quote { ... }` cuando el resultado deba ser sintaxis en lugar de un valor evaluado. Las declaraciones meta con parámetros genéricos sin instanciar no se ejecutan simplemente por carecer de parámetros de valor.

## Inicio rápido {#quick-start}

Evalúe una función `@const` en tiempo de compilación para rellenar un elemento
`const` e inspeccionar los metadatos del código fuente en tiempo de compilación
con `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Qué le ofrece Verum en tiempo de compilación {#what-compile-time-verum-gives-you}

Cuatro capacidades, en orden creciente de expresividad:

1. **Evaluación en tiempo de compilación** — `@const`, plegado de constantes y cálculo puro en tiempo de compilación. Valores calculados durante la compilación e incorporados en la salida.
2. **Generación de código** — derives (`@derive`), macros derive personalizadas (`@derive_macro`), transformaciones de atributos, `meta fn` de tipo función y reglas declarativas `meta`.
3. **Reflexión en tiempo de compilación** — inspeccione tipos, campos, variantes, protocolos, atributos, metadatos del proyecto y dependencias de módulos a través de contextos meta tipados.
4. **Extensión de literales** — literales etiquetados (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`) y manejadores de interpolación segura (`@interpolation_handler`).

Las cuatro se ejecutan en un entorno determinista y aislado en tiempo de compilación con requisitos de capacidad explícitos declarados mediante la misma cláusula `using [...]` usada para los contextos en tiempo de ejecución.

## Modelo mental en una imagen {#mental-model-in-one-picture}

```text
código fuente (.vr)
    │
    │  pasada 1: analiza cada archivo, registra elementos y manejadores meta
    ▼
registro meta  ────────┐
    │                  │
    │  pasada 2:       │  los manejadores se ejecutan con:
    │  expande macros  │  • metadatos de tipo completos
    │                  │  • flujo de tokens / entrada AST
    │  ◄───────────────┘  • contexto de higiene
    ▼
AST expandido
    │
    │  pasada 3: comprobación de tipos, CBGR, contextos, verificación
    ▼
bytecode VBC → intérprete / AOT
```

La arquitectura multipasada resuelve el problema del huevo y la gallina: las macros necesitan declaraciones para inspeccionar, mientras que la comprobación de tipos necesita que las macros se expandan primero. Al registrar las declaraciones de todos los módulos antes de la expansión, ambas pasadas observan un programa coherente. Consulte [Modelo de compilación](./compilation-model).

## Las formas superficiales, de un vistazo {#the-surface-forms-at-a-glance}

### Atributos — anotaciones en tiempo de compilación {#attributes-compile-time-annotations}

Toda construcción con prefijo `@` en posición de declaración es un atributo validado frente al registro de atributos del compilador:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — sintetiza `implement P for T`. Consulte [Derives](./derives) para conocer los derives expandidos en la ruta de código fuente ordinaria.
- `@verify(strategy)` — selecciona la estrategia de verificación para el elemento.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` — controla la disposición en memoria del tipo.
- `@cfg(predicate)` — compilación condicional sobre elementos, métodos, campos, variantes y bloques.
- `@differentiable(wrt = "...")` — diferenciación automática.
- `@specialize` — especialización de implementación de protocolos.

Consulte [Atributos](/es/docs/language/attributes) y el [Registro de atributos](/es/docs/reference/attribute-registry) para ver la lista completa.

### `meta fn` — la función en tiempo de compilación {#meta-fn-the-compile-time-function}

Una `meta fn` es una función pura en tiempo de compilación. Utiliza sintaxis ordinaria de Verum para parámetros, restricciones genéricas, refinamientos y contextos meta `using [...]`, y normalmente devuelve un `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Una `meta fn` se ejecuta en la etapa 1 (tiempo de compilación) dentro del [entorno aislado meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — construcción estructurada de código {#quote-structured-code-construction}

`quote { ... }` construye un `TokenStream` directamente a partir de sintaxis Verum, con operadores de empalme que incorporan valores en tiempo de compilación:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` empalma un valor en la sintaxis citada. Para la construcción programática a partir de nombres, literales y flujos, consulte [Construcción de flujos de tokens](./quote-and-hygiene#building-token-streams).
- `$var` es abreviatura de `${var}` sobre un identificador.
- `$[for x in xs { ... }]` repite una plantilla de tokens sobre una secuencia.
- `$(stage N){ expr }` evalúa `expr` en la etapa `N` y empalma el resultado.
- `$$var` cruza una frontera de etapa dentro de citas anidadas (consulte [Citas multietapa](./staging)).
- `lift(value)` eleva un valor en tiempo de compilación a tokens en la etapa actual.

Referencia completa: [Citas e higiene](./quote-and-hygiene).

### Flujos de tokens y reflexión {#token-streams-and-reflection}

Cuando una función meta necesita inspeccionar tokens o metadatos de tipos directamente, utiliza `TokenStream` / `TokenTree` / `Token` de `core.meta.token`, manejadores AST opacos (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) a través de `AstAccess`, y registros de reflexión (`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) de `core.meta.reflection`. Consulte [API de flujos de tokens](./token-api).

### Manejadores de literales {#literal-handlers}

Los literales etiquetados (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`) asignan tipos nominales de dominio en `verum_types` y se emparejan con analizadores en tiempo de compilación en `LiteralRegistry` (invocado durante `MacroExpansionPhase` en `verum_compiler::api::compile_with_config`). En la canalización predeterminada de la CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`), no se ejecuta la validación de contenido de `LiteralRegistry`: `json#` y `sh#` reciben comprobaciones estructurales básicas en tiempo de análisis sintáctico y `sh#` se reduce directamente a `ShellCommand.new(...)`. Los manejadores definidos por el usuario se declaran con `@tagged_literal("tag")` y `@interpolation_handler("name")`. Consulte [Literales etiquetados](/es/docs/language/tagged-literals) y [Manejadores de literales](./literal-handlers).

### Los cuatro tipos de macros {#the-four-macro-kinds}

Verum organiza la generación de sintaxis en tiempo de compilación en cuatro formas superficiales (consulte [Tipos de macros](./macro-kinds)):

- **Derive** — `@derive(P)` sobre una declaración de tipo; emite bloques `implement`.
- **Atributo** — `@name(args)` sobre un elemento; inspecciona o transforma declaraciones.
- **De tipo función** — `@name(args)` / `@name[...]` / `@name{...}` en posición de expresión o sentencia, usando el prefijo `@` (nunca `!`).
- **Declarativa** — reescritura basada en reglas `meta name(x: expr) { pattern => expr }` (`grammar/verum.ebnf` `meta_def`).

## Los catorce contextos en tiempo de compilación {#the-fourteen-compile-time-contexts}

Toda función meta declara sus capacidades en tiempo de compilación mediante `using [...]`. En `core.meta.contexts` se definen catorce contextos meta:

| Contexto | Rol principal |
|----------|---------------|
| `TypeInfo` | Reflexión de tipos — nombres, campos, variantes, genéricos, protocolos, disposición |
| `AstAccess` | Análisis de flujos de tokens a manejadores AST, recorrido de AST, formateo, tramos |
| `CompileDiag` | Errores, advertencias, notas, ayuda y constructores de diagnósticos estructurados |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Lecturas de archivos restringidas al proyecto (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Configuración de compilación, versión del compilador, límites activos de recursos del entorno aislado |
| `MacroState` | Almacenamiento en caché entre invocaciones (`cache_get`, `cache_set`, `memo`) y seguimiento de dependencias |
| `SourceMap` | Seguimiento de procedencia y mapeo de tramos para código generado |
| `StageInfo` | Etapa actual, etapa destino de cita, cadena de generación, límites por etapa |
| `ProjectInfo` | Metadatos del manifiesto de cog, dependencias, características habilitadas, triple de destino |
| `CodeSearch` | Consultas sobre la base de código para funciones, tipos, usos y módulos |
| `Schema` | Validación estructural de `TokenStream` generados |
| `DepGraph` | Grafo de dependencias de módulos, detección de ciclos, orden topológico |
| `MetaBench` | Medición de tiempos en tiempo de compilación, uso de memoria y contadores |

Los grupos de contextos estándar (también en `core.meta.contexts`) agrupan subconjuntos comunes:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
y `MetaFull`. Los detalles completos de la API se encuentran en **[stdlib → meta](/es/docs/stdlib/meta)**.

## Higiene, en una frase {#hygiene-in-one-sentence}

Los identificadores introducidos dentro de un `quote { ... }` no pueden capturar accidentalmente enlaces del llamador, y los identificadores empalmados dentro de una cita conservan sus marcas de ámbito originales. Consulte [Citas e higiene](./quote-and-hygiene).

## Citas multietapa, en un párrafo {#staging-in-one-paragraph}

Una `meta fn` ordinaria se ejecuta en la etapa 1; `quote { ... }` o `quote(0) { ... }` dentro de ella genera código en tiempo de ejecución de etapa 0. Cuando necesite una función en tiempo de compilación que genere otra función en tiempo de compilación, escriba `meta(2) fn` con `quote(1) { ... }` (la etapa destino es siempre estrictamente menor que la etapa actual). Los valores entre etapas utilizan `lift(value)` o `$(stage N){ expr }`. Consulte [Citas multietapa](./staging).

## El entorno aislado meta, en un párrafo {#the-meta-sandbox-in-one-paragraph}

Toda `meta fn` se ejecuta en un entorno aislado determinista que prohíbe E/S de red, relojes, aleatoriedad, creación de procesos, código `unsafe` y variables globales mutables. El único acceso permitido al sistema de archivos es la carga de solo lectura restringida al proyecto mediante `BuildAssets`. Esto mantiene la compilación como una función pura de sus entradas, lo que permite compilaciones reproducibles y almacenamiento en caché incremental. Consulte [Modelo de compilación → entorno aislado](./compilation-model#the-meta-sandbox).

## Qué herramienta elegir según el problema {#when-to-reach-for-what}

| Problema | Herramienta |
|----------|-------------|
| Añadir `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` o `Default` | `@derive(...)` |
| Definir un manejador derive personalizado | `@derive_macro("Name")` sobre una `meta fn` |
| Evaluar en línea en tiempo de compilación hacia una constante | `@const(expr)` o una `meta fn` |
| Escribir un literal tipado por dominio de SQL, regex, JSON, URI o shell | Literal etiquetado integrado (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Añadir un literal etiquetado específico de dominio | `@tagged_literal("tag")` sobre una `meta fn` |
| Escapar valores interpolados automáticamente | `@interpolation_handler("name")` sobre una `meta fn` |
| Hacer coincidir patrones de sintaxis hacia sintaxis más simple | `meta name(params) { pattern => expr }` declarativa |
| Generar código a partir de un archivo de esquema del proyecto | `meta fn` con `using [BuildAssets, Schema, CompileDiag]` |
| Producir una `meta fn` de etapa 1 desde un generador de etapa 2 | `meta(2) fn` que devuelve `quote(1) { ... }` |

## Un ejemplo pequeño y completo {#a-complete-small-example}

Un manejador derive personalizado que sintetiza `to_url_query()` y `from_url_query()` para un tipo registro usando `TypeInfo`, `Hygiene` y `CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` y `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) residen en `core.net.url` (`parse_query_map` es un auxiliar local
de aplicación que divide pares `k=v&...` en un `Map<Text, Text>`). Ten en cuenta
que `$[for item in list { ... }]` recibe un identificador de lista simple (no
`list.iter()`) y expande árboles de tokens citados sin procesar — calcula los
identificadores de etapa 1 (`Token.ident`, `lift`) antes de `quote` y empalma
los flujos de tokens resultantes en la repetición.

:::note{title="Estado actual de la expansión para derives definidos por el usuario"}

`@derive_macro("Name")` registra manejadores en `MetaRegistry` del compilador durante la Pasada 1. En la ruta de compilación de código fuente ordinaria, los derives integrados (`Clone`, `PartialEq`, `Eq`, `Hash`, además de `Ord` y `Default` en compilaciones de proyecto) se expanden directamente, mientras que los nombres de derive no aplicados producen `W0507`. Consulte [Implementaciones de protocolos derivadas](./derives).

:::

## Observabilidad {#observability}

- Los diagnósticos de `CompileDiag` fluyen a través de la canalización estándar del compilador (`verum build`, `verum check`, LSP y CI).
- Las métricas de tiempo y memoria en tiempo de compilación están disponibles programáticamente mediante el contexto `MetaBench`.
- Las banderas de CLI dedicadas para volcado de expansión de macros (`expand-macros`, `--show-expansions`) no están implementadas actualmente en `verum build` ni `verum check`.

## Lecturas adicionales {#further-reading}

El resto de la guía de metaprogramación:

- **[Modelo de compilación](./compilation-model)** — canalización multipasada, entorno aislado, garantías de determinismo y límites de recursos.
- **[Tipos de macros](./macro-kinds)** — formas derive, de atributo, de tipo función y declarativas.
- **[Citas e higiene](./quote-and-hygiene)** — `quote { ... }`, operadores de empalme, `QuoteBuilder` e higiene por conjuntos de ámbitos.
- **[Citas multietapa](./staging)** — `meta(N)` y `quote(M)` multietapa, `lift`, `$(stage N){ ... }` y escapes `$$`.
- **[API de flujos de tokens](./token-api)** — `TokenStream`, `Token`, `Literal`, `MetaSpan`, `CompileDiag` y `core.meta.reflection`.
- **[Derives](./derives)** — derives incluidos y semántica exacta del código generado.
- **[Manejadores de literales](./literal-handlers)** — literales etiquetados integrados, `@tagged_literal` y `@interpolation_handler`.
- **[Diagnósticos](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002` y avisos de `MetaLinter`.

Y en secciones relacionadas:

- **[Atributos](/es/docs/language/attributes)** — guía de uso para atributos de declaración.
- **[Referencia → meta-funciones](/es/docs/reference/meta-functions)** — el registro completo de funciones `@name(...)` en posición de expresión.
- **[Referencia → registro de atributos](/es/docs/reference/attribute-registry)** — cada atributo de declaración registrado con sus destinos y semántica.
- **[stdlib → meta](/es/docs/stdlib/meta)** — superficie de API de cada contexto meta.
- **[Recetario → escribir un derive](/es/docs/cookbook/write-a-derive)** — guía paso a paso orientada a tareas.
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — integración de tácticas y pruebas.
