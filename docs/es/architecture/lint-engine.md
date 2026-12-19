---
sidebar_position: 14
title: Motor de lint
description: "Documentación de Verum: Motor de lint."
locale: "es"
canonicalId: "architecture/lint-engine"
canonicalSha256: "a802c703a0a19b4f"
slug: "/es/docs/architecture/lint-engine"
---

# Arquitectura del motor de lint {#lint-engine-architecture}

`verum lint` incluye **dos motores cooperantes** en el mismo binario, ambos
invocados desde `commands::lint::lint_file`:

1. **Motor de escaneo de texto** — rápido, basado en líneas y económico.
   Detecta la clase de «rust-ismos» (`Box::new`, `Vec`, `String`, …) y cualquier
   regla cuya evidencia tenga forma de expresión regular. Implementado en línea
   en el módulo `lint`.
2. **Motor de AST** — analiza el archivo mediante `verum_lexer` +
   `verum_parser` y recorre el `Module` resultante con el trait de producción
   `verum_ast::Visitor`. Lo utiliza toda regla que requiera conocimiento
   estructural: predicados de refinamiento, listas de atributos, cláusulas
   `using [...]`, rutas de montaje y signaturas de tipos. Implementado en el
   módulo `lint_engine`.

Los motores son ortogonales: las reglas de escaneo de texto no tienen AST y
las reglas de AST no tienen vista de cadena de texto. Cada uno se ejecuta de
forma independiente por archivo y combina los diagnósticos en un único
`Vec<LintIssue>` filtrado mediante `LintConfig::effective_level`.

## Por qué dos motores {#why-two-engines}

El escaneo de texto destaca en:

- coincidencia de patrones frente a una expresión regular (`\.unwrap\(\)`),
- velocidad (sin análisis sintáctico — una sola pasada basada en líneas),
- funcionamiento sobre archivos que aún no se analizan sintácticamente (estado intermedio de edición en el IDE).

El AST destaca en:

- introspección de atributos (¿está presente `@verify`? ¿está presente `@hot`?),
- inspección de formas de tipos (`TypeKind::Refined { predicate, .. }`),
- conocimiento del *ámbito de enlace* de un nombre (importaciones usadas frente a no usadas, detección de sombreado, resolución de `it` en predicados de refinamiento),
- inmunidad frente a falsos positivos (un `TODO` dentro de un literal de cadena *no* es un comentario TODO en el AST).

Un motor unificado que hiciera ambas cosas a plena capacidad tendría que
reconstruir un escáner de texto tolerante a fallos sintácticos (la elección de
clippy — y clippy vive dentro de rustc) o perder la resiliencia del escaneo de
texto. La separación en dos motores de Verum mantiene a cada uno en su punto
óptimo.

## La interfaz de pasada de lint {#the-lint-pass-interface}

Cada regla de AST es una *pasada*. Una pasada es una unidad pequeña que expone
cinco datos sobre sí misma más un único punto de entrada que la ejecuta:

| Elemento        | Función |
|-----------------|---------|
| `name`          | Identificador estable referenciado por la configuración `[lint]`. |
| `description`   | Resumen de una línea orientado al usuario que muestra `verum lint --explain`. |
| `default_level` | La severidad que emite la pasada cuando el usuario no la ha sobrescrito. |
| `category`      | Categoría usada por los preajustes (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Ejecuta la pasada sobre un contexto por archivo y devuelve sus hallazgos en bruto. |

El conjunto de pasadas es un **registro estático**: el motor incluye todas las
pasadas disponibles en tiempo de compilación y no existe cargador de
complementos. Añadir una regla significa agregar una entrada al registro y un
descriptor a la tabla de reglas — sin script de compilación ni macro de
registro.

Las pasadas suelen carecer de estado: el estado por invocación vive dentro de
un visitante nuevo que la pasada construye dentro de `check`. El visitante es
el visitante de AST de producción exportado por `verum_ast`; el motor de lint
no mantiene un recorredor paralelo. Las nuevas pasadas solo sobrescriben los
métodos de visita pertinentes a su propósito; todo otro nodo se recorre a sí
mismo por defecto.

## El contexto de lint {#the-lint-context}

Cada pasada recibe un contexto por archivo con tres campos:

| Campo    | Función |
|----------|---------|
| `file`   | La ruta que se está comprobando, usada para la ubicación del diagnóstico. |
| `source` | El texto fuente original, usado por pasadas que requieren búsquedas a nivel de bytes. |
| `module` | El AST ya analizado sintácticamente. |

Las pasadas siempre ven el módulo **ya analizado sintácticamente**: la E/S de
archivo y el análisis sintáctico ocurren una vez por archivo, no una vez por
pasada. Añadir nuevas pasadas es esencialmente gratuito.

## Span → (línea, columna) {#span-line-column}

Los spans de Verum son rangos de bytes. Los diagnósticos de lint necesitan
`(línea, columna)` para los editores, por lo que el motor incluye un auxiliar
que recorre el código fuente una vez por llamada (lineal respecto al tamaño del
archivo). Para la cardinalidad típica de lint —decenas de problemas por
archivo— este coste es despreciable.

## Integración de motores {#engine-integration}

`lint_file` ejecuta los dos motores en secuencia:

1. **Leer** el archivo una sola vez.
2. Las **reglas de escaneo de texto** se ejecutan sobre el texto en bruto,
   utilizando un descriptor ligero basado en líneas producido por una única
   pasada sobre el código fuente. Esta etapa es tolerante a fallos sintácticos
   y siempre se ejecuta.
3. Las **pasadas de AST** se ejecutan únicamente si el archivo se analiza
   sintácticamente de forma limpia. El módulo analizado se comparte con todas
   las pasadas mediante el contexto de lint.
4. **Agregar** la lista de incidencias resultante y devolverla al invocador.

Si el análisis sintáctico falla, las pasadas de AST simplemente no se ejecutan
— los hallazgos del escaneo de texto siguen notificándose. Esto proporciona al
linter la misma robustez que un IDE espera de un archivo a medio escribir.

## Resolución de severidad {#severity-resolution}

Ambos motores emiten incidencias con el nivel *predeterminado* de cada regla.
El filtrado ocurre **después** de la recopilación: para cada incidencia en
bruto, se calcula el nivel efectivo recorriendo la pila de precedencia y
emitiendo la incidencia con el nivel resuelto o descartándola cuando la regla
está configurada como desactivada.

La pila de precedencia está documentada en
[configuración de lint → pila de precedencia](/es/docs/reference/lint-configuration#precedence-stack):
`severity_map` → preset → disabled / denied / allowed / warned → default.

## Lecciones adoptadas {#lessons-borrowed}

| Origen | Qué adoptamos |
|--------|---------------|
| **rustc / clippy** (LateLintPass) | El modismo «la pasada recorre el AST» y el patrón de recorrido predeterminado del visitante. Divergimos al no tener equivalente a MIR: cada pasada es de AST en una sola etapa. |
| **scalafix** (descubrimiento de reglas) | Modelo de registro estático frente a un cargador de complementos. Añadir una regla = agregarla al slice; sin script de compilación ni macro de registro. |
| **biome / oxc** (JS/TS) | Agregación de resultados: las pasadas emiten en bruto y el motor filtra por severidad aguas abajo. Coherente con nuestro cortocircuito `LintLevel::Off`. |
| **golangci-lint** | La noción de *ejecutar múltiples linters con estado de archivo compartido*. Nuestra división en dos motores refleja esto; cada pasada comparte el `Module` analizado en lugar de reanalizarlo por regla. |

## Añadir una nueva regla {#adding-a-new-rule}

1. Añada una estructura con una implementación de `LintPass` en el módulo `lint_engine`.
2. Añada una entrada `LintRule { name, level, description, category }` en la
   constante `LINT_RULES` de `lint.rs` para que `--list-rules`, `--explain` y
   `--validate-config` la reconozcan.
3. Añada la estructura al slice `PASSES` en `lint_engine::passes()`.
4. Documéntela bajo [reglas de lint → categoría](/es/docs/reference/lint-rules).

Eso es todo — no se toca ningún otro archivo. La CLI, los formateadores JSON /
GitHub Actions, el mapa de severidad, los preajustes y el cableado de
`--validate-config` se activan automáticamente.

## Reglas de AST definidas por el usuario {#user-authored-ast-rules}

Las pasadas integradas no son la única forma de añadir comprobaciones de lint
estructurales: `[[lint.custom]]` acepta un bloque `[lint.custom.ast_match]` que
describe una forma de AST de manera declarativa. `CustomAstRulesPass` lee cada
regla de usuario desde la `LintConfig` cargada y ejecuta un pequeño `Visitor`
sobre el módulo analizado de cada archivo.

Por qué una sola pasada para *todas* las reglas de AST de usuario en lugar de
una pasada por regla:

- Los nombres de las reglas de usuario viven en `LintConfig`, no en el registro
  estático `PASSES` — se descubren en tiempo de ejecución, no en tiempo de
  compilación.
- El emparejador de cada regla de usuario es una de cuatro formas fijas — no
  hay lógica aportada por el usuario, solo datos. Así, una sola pasada + un
  único `match` sobre `spec.kind` las cubre todas.
- Un visitante por archivo, con todas las reglas plegadas dentro, mantiene el
  AST recorrido exactamente una vez sin importar cuántas reglas de usuario se
  definan.

Las reglas de AST de usuario admiten exactamente cuatro valores `kind`, cada
uno coincidente con una forma de AST bien definida:

| `kind`         | Coincide con |
|----------------|-------------|
| `method_call`  | Expresiones de llamada a método (`receiver.name(args)`). |
| `call`         | Expresiones de llamada a función. |
| `attribute`    | Atributos adjuntos a elementos a nivel de módulo. |
| `unsafe_block` | Bloques de expresión `unsafe { ... }`. |

Las reglas de usuario son datos, no código: el emparejador es una de las cuatro
formas anteriores y el motor despacha puramente según el campo `kind`. El
diagnóstico de cada regla de usuario se etiqueta con el `name` configurado de
la regla, recogido automáticamente por todos los formateadores aguas abajo.

Las reglas de usuario participan gratuitamente en todas las funcionalidades aguas
abajo: `[lint.severity]`, anulaciones por archivo, atributos `@allow(...)`,
filtrado `--severity`, `--format sarif|tap|json|github-actions`.

## Contrato de rendimiento {#performance-contract}

El linter tiene tres modelos de coste diferenciados, cada uno fijado por pruebas
para que una futura regresión rompa la CI en lugar de pasar inadvertida en una
revisión:

| Escenario | Objetivo | Dónde se verifica |
|-----------|----------|-------------------|
| Un archivo de ~1 KLOC, todas las reglas activas | < 5 ms | benchmark criterion `lint_single_file` |
| Escaneo en frío de 100 archivos, 8 hilos | < 500 ms | benchmark criterion `lint_repo_parallel` + prueba de integración con límite de tiempo real de 2 s |
| Escaneo con caché caliente de 100 archivos, 8 hilos | < 50 ms | benchmark criterion `lint_cache_hit` + prueba de integración con límite de tiempo real de 1 s |
| Ejecutor paralelo frente a secuencial en 200 archivos | dentro de ±50 % | `lint_perf_contract::parallel_speedup_is_at_least_1_5x` (suelo contra regresiones catastróficas) |

Ejecute los benchmarks con:

```bash
cargo bench -p verum_cli --bench lint_throughput
cargo bench -p verum_cli --bench lint_throughput -- --save-baseline main
cargo bench -p verum_cli --bench lint_throughput -- --baseline main
```

Las pruebas de integración se ejecutan como parte de `cargo test -p verum_cli`
y tienen límites de tiempo real deliberadamente ~3× superiores a los objetivos
de criterion para no fallar de forma intermitente en ejecutores lentos, sin
dejar de detectar el caso en que alguien reintroduzca un comportamiento O(n²).

## Véase también {#see-also}

- **[Referencia → Reglas de lint](/es/docs/reference/lint-rules)** — cada regla que el linter comprueba actualmente.
- **[Referencia → Configuración de lint](/es/docs/reference/lint-configuration)** — el esquema `[lint]`.
- Módulo `lint_engine` — el código fuente del motor de AST.
- Módulo `lint` — motor de escaneo de texto + `LintConfig` + preajustes.
