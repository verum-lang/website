---
sidebar_position: 19
title: "Motor de lint"
description: "Cómo verum lint combina un motor de escaneo de texto tolerante a errores de análisis sintáctico y un motor de pasadas sobre el AST de verum_fast_parser con reglas personalizadas declarativas y caché de resúmenes por archivo."
locale: "es"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/es/docs/architecture/lint-engine"
---

# Arquitectura del motor de lint {#lint-engine-architecture}

`verum lint` incluye **dos motores cooperantes** en el mismo binario,
ambos invocados desde `commands::lint::lint_file`:

1. **Motor de escaneo de texto** — rápido, basado en líneas y ligero. Detecta la
   clase de «rust-ismos» (`Box::new`, `Vec`, `String`, …) y cualquier regla
   cuya evidencia sea un patrón de expresión regular. Implementado directamente en
   el módulo `lint`.
2. **Motor de AST** — analiza sintácticamente el archivo directamente al AST del compilador
   (`verum_ast::Module`) mediante `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), y luego recorre el `Module`
   resultante con el rasgo de producción `verum_ast::Visitor`. Se utiliza para
   toda regla que necesite conocimiento estructural: predicados de refinamiento,
   listas de atributos, cláusulas `using [...]`, rutas de montaje (`mount`) y firmas
   de tipos. Implementado en el módulo `lint_engine`.

   Los árboles de sintaxis sin pérdidas red-green (`verum_parser` / `verum_syntax`)
   son exclusivos para IDE/LSP (`verum_lsp`) y no los usan ni `verum lint` ni
   la tubería del compilador.

Los motores son ortogonales — las reglas de escaneo de texto no tienen AST y las reglas de AST
no tienen vista de cadena de texto. Cada uno se ejecuta de forma independiente por archivo y fusiona
los diagnósticos en una única lista de incidencias filtrada por
`LintConfig::effective_level`.

## Inicio rápido {#quick-start}

Ejecute una función refinada compacta que supera tanto la pasada rápida de lint sintáctico como la pasada semántica de lint de refinamientos/CBGR:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Por qué dos motores {#why-two-engines}

El escaneo de texto destaca en:

- coincidencia de patrones frente a una expresión regular (`\.unwrap\(\)`),
- velocidad (sin análisis sintáctico — una sola pasada basada en líneas),
- funcionamiento sobre archivos que aún no superan el análisis sintáctico (estado intermedio de edición en IDE).

El AST destaca en:

- introspección de atributos (¿está presente `@verify`? ¿está presente `@hot`?),
- inspección de formas de tipo (`TypeKind::Refined { predicate, .. }`),
- conocimiento del *ámbito de enlace* de un nombre (importaciones usadas frente a no usadas,
  detección de sombreado, resolución de `it` en predicados de refinamiento),
- inmunidad a falsos positivos (un `TODO` dentro de un literal de cadena *no* es un
  comentario TODO en el AST).

Un motor unificado que hiciera ambas cosas a plena capacidad tendría que reconstruir un
escáner de texto tolerante al análisis sintáctico (la elección de clippy — y clippy vive
dentro de rustc) o perder la resiliencia del escaneo de texto. La separación en dos motores de Verum
mantiene a cada uno en su punto óptimo.

## La interfaz de pasadas de lint {#the-lint-pass-interface}

Cada regla de AST es una *pasada* (pass). Una pasada es una unidad pequeña que expone
cinco datos sobre sí misma más un único punto de entrada que la ejecuta:

| Elemento        | Función |
|-----------------|---------|
| `name`          | Identificador estable referenciado por la configuración `[lint]`. |
| `description`   | Resumen de una línea orientado al usuario mostrado por `verum lint --explain`. |
| `default_level` | La severidad que emite la pasada cuando el usuario no la ha anulado. |
| `category`      | Categoría usada por los preajustes (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Ejecuta la pasada contra un contexto por archivo y devuelve sus hallazgos sin filtrar. |

El conjunto de pasadas es un **registro estático**: el motor incluye
todas las pasadas disponibles en tiempo de compilación y no hay cargador de
complementos. Añadir una regla significa agregar una entrada al registro
y un descriptor a la tabla de reglas — sin script de compilación ni
macro de registro.

Las pasadas suelen ser sin estado — el estado por llamada vive dentro de un
visitante nuevo que la pasada construye dentro de `check`. El
visitante es el visitante de AST de producción exportado por `verum_ast`;
el motor de lint no mantiene un recorredor paralelo. Las pasadas nuevas
anulan únicamente los métodos de visita relevantes para su objetivo; cualquier
otro nodo se recorre por sí mismo de forma predeterminada.

## El contexto de lint {#the-lint-context}

Cada pasada recibe un contexto por archivo con tres campos:

| Campo    | Función |
|----------|---------|
| `file`   | La ruta que se está comprobando, usada para la ubicación del diagnóstico. |
| `source` | El texto fuente original, usado por las pasadas que necesitan búsquedas a nivel de bytes. |
| `module` | El AST ya analizado sintácticamente. |

Las pasadas siempre ven el módulo **ya analizado sintácticamente** — la E/S de archivos y el
análisis sintáctico ocurren una vez por archivo, no una vez por pasada. Añadir pasadas
nuevas tiene un coste prácticamente nulo.

## Span → (línea, columna) {#span-line-column}

Los intervalos (`span`) de Verum son rangos de bytes. Los diagnósticos de lint necesitan `(línea,
columna)` para los editores, por lo que el motor incluye un ayudante que recorre
el código fuente una vez por llamada (lineal respecto al tamaño del archivo). Para la cardinalidad
típica del lint — decenas de incidencias por archivo — este coste es
despreciable.

## Integración de los motores {#engine-integration}

`lint_file` ejecuta los dos motores en secuencia:

1. **Leer** el archivo una vez.
2. **Reglas de escaneo de texto**: se ejecutan sobre el texto sin procesar, usando un
   descriptor ligero basado en líneas producido en una única pasada sobre el fuente. Esta
   etapa es tolerante a fallos de análisis sintáctico y se ejecuta siempre.
3. **Pasadas de AST**: se ejecutan únicamente si el archivo se analiza sintácticamente sin errores. El
   módulo analizado se comparte con todas las pasadas mediante el contexto
   de lint.
4. **Agregar** la lista de incidencias resultante y devolverla al
   llamador.

Si el análisis sintáctico falla, las pasadas de AST simplemente no se disparan — los hallazgos
del escaneo de texto siguen reportándose. Esto ofrece al linter la misma
robustez que un IDE espera de un archivo a medio escribir.

## Resolución de severidad {#severity-resolution}

Ambos motores emiten incidencias con el nivel *predeterminado* de cada regla.
El filtrado ocurre **después** de la recolección: para cada incidencia sin filtrar, se calcula
el nivel efectivo recorriendo la pila de precedencia y
emitiendo la incidencia con el nivel resuelto o descartándola
cuando la regla está desactivada en la configuración.

La pila de precedencia está documentada en
[configuración de lint → pila de precedencia](/es/docs/reference/lint-configuration#precedence-stack):
`severity_map` → preajuste → disabled / denied / allowed /
warned → valor predeterminado.

## Lecciones adoptadas {#lessons-borrowed}

| Origen | Qué adoptamos |
|--------|---------------|
| **rustc / clippy** (LateLintPass) | El patrón de «la pasada recorre el AST» y el patrón de recorrido predeterminado del visitante. Divergimos en no tener equivalente de MIR — cada pasada es sobre AST en una única etapa. |
| **scalafix** (descubrimiento de reglas) | Modelo de registro estático frente a cargador de complementos. Añadir una regla = añadir al slice; sin script de compilación ni macro de registro. |
| **biome / oxc** (JS/TS) | Agregación de resultados — las pasadas emiten sin filtrar y el motor filtra por severidad aguas abajo. Coherente con nuestro cortocircuito `LintLevel::Off`. |
| **golangci-lint** | La idea de *ejecutar múltiples linters con estado de archivo compartido*. Nuestra división en dos motores refleja esto; cada pasada comparte el `Module` analizado en lugar de volver a analizar por regla. |

## Añadir una regla nueva {#adding-a-new-rule}

1. Añadir una estructura con una implementación de `LintPass` en el
   módulo `lint_engine`.
2. Añadir una entrada `LintRule { name, level, description, category }` en
   la constante `LINT_RULES` de `lint.rs` para que `--list-rules`,
   `--explain` y `--validate-config` la detecten.
3. Añadir la estructura al slice `PASSES` en `lint_engine::passes()`.
4. Documentarla en [reglas de lint → categoría](/es/docs/reference/lint-rules).

Eso es todo — no se toca ningún otro archivo. La CLI, los formateadores JSON / GitHub Actions,
`severity-map` / preajustes / `--validate-config` quedan
conectados automáticamente.

## Reglas de AST definidas por el usuario {#user-authored-ast-rules}

Las pasadas integradas no son la única forma de añadir comprobaciones estructurales —
`[[lint.custom]]` acepta un bloque `[lint.custom.ast_match]` que
describe declarativamente una forma de AST. `CustomAstRulesPass` lee
cada regla de usuario desde la `LintConfig` cargada y ejecuta un pequeño `Visitor`
sobre el módulo analizado de cada archivo.

Por qué una sola pasada para *todas* las reglas de AST de usuario en lugar de una pasada por
regla:

- Los nombres de reglas de usuario viven en `LintConfig`, no en el registro estático `PASSES`
  — se descubren en tiempo de ejecución, no en tiempo de compilación.
- El comparador de cada regla de usuario es una de cuatro formas fijas — no hay
  lógica aportada por el usuario, solo datos. Así que una pasada + un `match` sobre
  `spec.kind` las cubre todas.
- Un visitante por archivo, con todas las reglas integradas en él, mantiene el AST recorrido
  exactamente una vez sin importar cuántas reglas de usuario estén definidas.

Las reglas de AST de usuario soportan exactamente cuatro valores de `kind`, cada uno
coincidente con una forma de AST bien definida:

| `kind`         | Coincide con |
|----------------|--------------|
| `method_call`  | Expresiones de llamada a método (`receiver.name(args)`). |
| `call`         | Expresiones de llamada a función. |
| `attribute`    | Atributos adjuntos a elementos a nivel de módulo. |
| `unsafe_block` | Bloques de expresión `unsafe { ... }`. |

Las reglas de usuario son datos, no código: el comparador es una de las cuatro
formas anteriores y el motor despacha puramente sobre el campo `kind`.
El diagnóstico de cada regla de usuario se etiqueta con el `name`
configurado de la regla, recogido automáticamente por todo formateador aguas abajo.

Las reglas de usuario participan gratuitamente en todas las funcionalidades posteriores:
`[lint.severity]`, anulaciones por archivo, atributos `@allow(...)`,
filtrado `--severity`, `--format sarif|tap|json|github-actions`.

## Caché de resúmenes por archivo {#per-file-digest-cache}

Dado que los diagnósticos de lint son deterministas para una terna dada `(source, LintConfig,
versión de verum_cli)`, el linter persiste resultados por archivo en
`target/lint-cache/<config-hash>/<source-hash>.json` junto con un `index.json`
de nivel superior (implementado en `commands::lint_cache`). Cualquier cambio en
los ajustes de `[lint]`, preajustes, reglas personalizadas o la versión de `verum_cli`
produce un directorio `<config-hash>` nuevo; las claves por archivo incorporan tanto la
ruta del archivo como los bytes del fuente para que las reglas sensibles a la ruta se invaliden con precisión.

Véase **[compilación incremental](/es/docs/architecture/incremental-compilation)**
para conocer los directorios separados de caché de compilación y verificación.

## Contrato de rendimiento {#performance-contract}

El linter está diseñado en torno a presupuestos de latencia predecibles tanto para
ejecuciones interactivas de un solo archivo como para escaneos paralelos de repositorios:

| Escenario | Objetivo | Perfil de coste |
|-----------|----------|-----------------|
| Un solo archivo (~1000 líneas, todas las reglas activadas) | `< 5 ms` | Una sola lectura del fuente, una pasada sobre líneas y un recorrido compartido del AST a través de todas las pasadas registradas |
| Escaneo en frío de repositorio de 100 archivos (8 hilos) | `< 500 ms` | Trabajo por archivo distribuido entre hilos de trabajo sin estado mutable compartido del AST |
| Escaneo con caché tibia de repositorio de 100 archivos (8 hilos) | `< 50 ms` | Servido desde `target/lint-cache/` tras comprobaciones de resumen de configuración y fuente |
| Escalado paralelo multiarchivo (200 archivos) | aceleración `>= 1.5x` sobre secuencial | Escalado lineal con el número de archivos, protegiendo frente a escaneos cuadráticos accidentales |

La CI somete continuamente estos presupuestos a pruebas de regresión en cargas de
trabajo de un solo archivo y multiarchivo para que las regresiones accidentales `O(n²)`
fallen antes de la publicación.

## Véase también {#see-also}

- **[Referencia → Reglas de lint](/es/docs/reference/lint-rules)** — cada regla que el linter comprueba actualmente.
- **[Referencia → Configuración de lint](/es/docs/reference/lint-configuration)** — el esquema `[lint]`.
- Módulo `lint_engine` — el código fuente del motor de AST.
- Módulo `lint` — motor de escaneo de texto + `LintConfig` + preajustes.
