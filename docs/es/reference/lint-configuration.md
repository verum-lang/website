---
sidebar_position: 11
title: Configuración de lint
description: "Documentación de Verum: Configuración de lint."
locale: "es"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/es/docs/reference/lint-configuration"
---

# Configuración de `[lint]` {#lint-configuration}

`verum lint` lee su política desde el bloque `[lint]` de `verum.toml`
o —cuando prefiera mantener limpio el manifiesto— desde un archivo
dedicado `.verum/lint.toml`. El esquema refleja el resto del manifiesto
(`[verify]`, `[linker]`, `[codegen]`), por lo que resulta familiar en
cuanto haya configurado cualquier otro aspecto en Verum.

Lo que lo diferencia de los analizadores que haya usado antes es que
las reglas son **conscientes del lenguaje** de formas que un visitante
genérico del AST no puede alcanzar:

- **Conscientes del refinamiento** — las reglas pueden leer formas de
  predicado (`Int{ x > 0 }`) y reaccionar ante restricciones
  redundantes o ausentes.
- **Conscientes de las capacidades** — las reglas de `[lint.capability_policy]`
  se configuran para anotaciones explícitas de capacidad (nota: `@cap(...)`
  no está registrado actualmente en el validador de atributos y emite `W0400`;
  véase el [registro de atributos](/es/docs/reference/attribute-registry)).
- **Conscientes del contexto** — la cláusula `using [Database, Logger]`
  es una entrada de primera clase para las reglas.
- **Conscientes del nivel CBGR** — las referencias gestionadas `&` (~15 ns)
  frente a `&checked` (0 ns) frente a `&unsafe` aparecen en los
  diagnósticos, con reglas de presupuesto que hacen cumplir límites de
  coste por módulo.

La referencia siguiente documenta el esquema completo de configuración de `verum lint`.

## Inicio rápido {#quick-start}

Los valores predeterminados son sensatos — un proyecto sin bloque
`[lint]` utiliza el ajuste predefinido `recommended`. Para personalizarlo:

```toml
# verum.toml
[lint]
extends = "recommended"           # o "minimal" | "strict" | "relaxed"

# ajustar la severidad por regla
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# parámetros específicos de regla
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# anulaciones por archivo
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Eso es todo. Las secciones siguientes muestran cada parámetro disponible.

### Ejemplo ejecutable limpio para lint {#runnable-lint-clean-example}

Guarda el siguiente archivo y ejecuta `verum lint` junto con `verum run` para confirmar que los tipos refinados, los parámetros prestados y las aserciones explícitas pasan limpiamente los ajustes predefinidos `recommended` y `strict`:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Nivel superior `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # ajuste predefinido base (§ Ajustes predefinidos)
disabled = []                     # reglas a silenciar (sinónimo: severity = "off")
denied   = ["deprecated-syntax"]  # reglas forzadas a severidad error
allowed  = []                     # reglas silenciadas (verbos de clase "allow")
warned   = []                     # reglas forzadas a warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Clave | Tipo | Predeterminado | Significado |
|-------|------|----------------|-------------|
| `extends` | cadena | `"recommended"` | Ajuste predefinido integrado del que heredar. Véase [§ Ajustes predefinidos](#presets). |
| `disabled` | lista de cadenas | `[]` | Reglas a desactivar por completo. Mismo efecto que `severity.<rule> = "off"`. |
| `denied` | lista de cadenas | `[]` | Fuerza la severidad a `error`. |
| `warned` | lista de cadenas | `[]` | Fuerza la severidad a `warn`. |
| `allowed` | lista de cadenas | `[]` | Silencia (sinónimo de `disabled`; convención heredada de pruebas). |
| `include` | lista de globs | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Archivos que recorre el analizador. |
| `exclude` | lista de globs | `["target/**", "vendor/**"]` | Se resta de `include`. |

## Severidad por regla {#per-rule-severity}

Anula el nivel predeterminado de una regla sin desactivarla:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # equivalente a disabled = ["todo-in-code"]
```

Valores aceptados: `error | warn | info | hint | off`.

La lista de nombres de regla se valida al cargar — los errores tipográficos
se muestran como
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Configuración por regla {#per-rule-configuration}

Las reglas con parámetros se configuran bajo `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # exigir formato TODO

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` sin coincidencias

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Cada regla documenta sus opciones en `verum lint --explain <rule>`.
Las claves desconocidas dentro de la sección de una regla conocida son errores.

## Anulaciones por archivo {#per-file-overrides}

Coincidencia por glob (o subcadena) frente a la ruta relativa:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Cada anulación acepta las mismas claves que el nivel superior: `allow`,
`deny`, `warn`, `disable`, `include` (reemplaza al padre), `exclude`.

## Perfiles {#profiles}

Los perfiles con nombre se seleccionan mediante `verum lint --profile <name>`
(o la variable de entorno `VERUM_LINT_PROFILE`). Los perfiles heredan
por defecto y pueden anular cualquier clave de nivel superior:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Esto sigue el mismo esquema que `[verify.profiles.<name>]`.

## Arquitectura / capas {#architecture-layering}

Las capas y listas de prohibiciones convierten las restricciones de
importación de módulos en reglas aplicadas mecánicamente:

```toml
[lint.architecture]
strict_layering = true                 # error ante cualquier importación prohibida
report_metrics  = true                 # mostrar sugerencias de fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# consciente de la dirección: «X no puede importar desde Y»
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Resolución: cada `mount X.Y.Z` se contrasta con las reglas de la capa del
archivo importador más cualquier prohibición explícita. Las infracciones
se muestran como detecciones de lint `architecture-violation`.

## Convenciones de nomenclatura {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # los tipos FFI siguen la convención externa
```

Valores reconocidos: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Los valores no reconocidos producen errores al cargar la configuración.

## Bloques de políticas propios de Verum {#verum-unique-policy-blocks}

Estos bloques son la característica distintiva del analizador — ningún
otro lenguaje dispone de ellos porque ningún otro lenguaje expone tipos
de refinamiento, un sistema de contextos, capacidades y un modelo de
memoria por niveles en el sistema de tipos.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # fn públicas: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # parámetros refinados implican @verify
disallow_redundant_refinements    = true   # `Int{ true }`, etc.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Estado futuro del atributo @cap(...)"}
Las claves de esquema de `[lint.capability_policy]` siguientes se analizan en `verum.toml`,
pero `@cap(...)` aún no está registrado en el validador de atributos del compilador
(usar `@cap(...)` emite actualmente `W0400`; véase
[Referencia → Registro de atributos](/es/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ declaración @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Las claves `forbid`, `allow` y `forbid_all` siguen el estilo de listas
explícitas tipo VPN. La resolución sigue la precedencia de globs de la
sección del manifiesto (gana la ruta más específica).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ se requiere &checked / &unsafe
```

Leído por `cbgr-budget-exceeded`. Cuando se configura un archivo de perfil
válido mediante `measurements`, la regla compara el valor `deref_ns_p99`
registrado frente al presupuesto; de lo contrario, recurre a la estimación
estática de 15 ns por desreferencia.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # fn pública ⇒ @verify(...) obligatorio
default_strategy_for_lint     = "fast"     # modo que usa la autosugerencia
```

## Política de documentación {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # exigente — activación opcional
example_must_compile      = true           # los bloques /// @example deben pasar `verum check`
```

## Política de estilo más allá de la nomenclatura {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Política de severidad / salida / corrección {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # protección contra errores tipográficos

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Niveles de `auto_fix`:

- `off` — no aplicar nunca, solo sugerir en la salida.
- `safe-only` (predeterminado) — aplica reglas formalmente demostradas
  como preservadoras de la semántica (espacios en blanco, clonación
  redundante, conversión de importaciones glob a explícitas).
- `all` — aplica toda regla que tenga un campo `suggestion`. Puede
  reformatear para mejorar la legibilidad; revise el diff.
- `manual` — emite un diff unificado en `target/lint/fixes.diff` para
  que el usuario lo aplique.

## Esquemas de salida {#output-schemas}

Cada `--format` produce un flujo estable y documentado — los scripts de
CI y los paneles de control pueden confiar en que la estructura se
mantendrá constante entre versiones de parche.

### `--format human` — diagnósticos subrayados por rango {#format-human-span-underlined-diagnostics}

El formato que todo desarrollador de Rust / Python / JS reconoce: código
de regla entre corchetes, ruta de archivo con `--> `, la línea fuente
infractora, un subrayado con acentos circunflejos en la columna a la que
apunta el problema y una línea de ayuda cuando la regla proporciona una
sugerencia. Para `Box::new(5)`, el diagnóstico de asignación aparece en la
columna 13. Un segundo diagnóstico apunta al separador `::` en la
columna 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

La longitud del subrayado recorre el token de tipo identificador a
partir de la columna, con un límite de 80 caracteres para que una línea
descontroladamente larga nunca llene la pantalla. El color ANSI se añade
mediante la ruta habitual compatible con `--color`; establecer
`NO_COLOR=1` produce el mismo diagnóstico en monocromo — útil para
registros de CI que eliminan códigos ANSI.

Este formato es el predeterminado recomendado para lectores humanos. El
formato `pretty` sigue disponible (y es el predeterminado) por
compatibilidad con scripts existentes que analizan su salida.

### `--format json` — JSON delimitado por saltos de línea {#format-json-newline-delimited-json}

Un problema por línea. Cada línea incluye `schema_version` para que un
consumidor pueda comprobar que comprende la estructura antes de analizar
los campos. Añadir nuevos campos no rompe la compatibilidad; renombrar o
eliminar campos incrementa la versión. El diagnóstico de asignación
siguiente se muestra expandido para facilitar su lectura.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Campo | Tipo | Notas |
|-------|------|-------|
| `event` | cadena | Siempre `"lint"` para líneas de diagnóstico |
| `schema_version` | entero | `1` |
| `rule` | cadena | Nombre de regla en kebab-case |
| `level` | cadena | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | cadena | Ruta relativa al directorio de invocación |
| `line` | entero | Indexado desde 1 |
| `column` | entero | Indexado desde 1 |
| `message` | cadena | Resumen legible por humanos |
| `fixable` | booleano | `true` cuando `--fix` sabe cómo reparar este problema |
| `suggestion` | cadena | Texto de reemplazo o pista. Presente cuando `fixable` es `true`; también puede aparecer en problemas no autocorregibles como pista de acción manual |
| `fix.edits` | arreglo | Ediciones estructuradas al estilo LSP cuando hay una autocorrección disponible. Presente solo en problemas `fixable` con un reemplazo preciso. Cada elemento: `{start_line, start_column, end_line, end_column, new_text}`, todos indexados desde 1. Añadir este campo no rompe la compatibilidad — `schema_version` permanece en 1; los consumidores que no entienden `fix` lo ignoran |

#### Transmisión en flujo y orden {#streaming-ordering}

`--format json` se ejecuta en **modo de transmisión en flujo** (*streaming*)
cuando la ejecución no usa ni `--baseline` (lectura o `--write-baseline`)
ni `--fix`. Los diagnósticos se vuelcan a stdout a medida que finaliza la
fase por archivo de cada fichero, emitiéndose los hallazgos entre archivos
al término de la fase transversal. El tiempo hasta el primer byte pasa de
«latencia de todo el corpus» a «latencia de un solo archivo» — útil para
consumidores de IDE o CI que desean mostrar los primeros problemas
mientras aún se analizan archivos posteriores.

Consecuencia: **el orden no está ordenado por archivo**. El orden en
flujo sigue la finalización de los hilos de trabajo, que es no
determinista bajo el paralelismo de rayon. La identidad estable según el
esquema de un diagnóstico es `(rule, file, line, column)` — los
consumidores que necesiten una lista ordenada deben ordenar a posteriori
por esas claves.

Cuando cualquiera de `--baseline` / `--write-baseline` / `--fix` está
activo, el ejecutor recurre a la ruta sin flujo: cada diagnóstico se
almacena en búfer, se ordena, se filtra y se emite como un único bloque.
El esquema y el conjunto de campos son idénticos; solo cambia el orden.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Un documento JSON por ejecución, conforme con el esquema OASIS
SARIF 2.1.0. Lo utilizan GitHub Code Scanning, Azure DevOps y la
mayoría de los agregadores de análisis estático. El vocabulario de
niveles se asigna como sigue:

| Nivel de Verum | Nivel SARIF |
|----------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (omitido) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` seguido de un plan `1..N` y una línea `ok` / `not ok`
por problema. Los errores y advertencias emiten `not ok`; `info` y
`hint` emiten `ok ... # SKIP info` para que los consumidores TAP
estrictos no fallen por problemas no bloqueantes. Cada `not ok` incluye
un bloque de diagnóstico YAML con la regla, el nivel, el archivo, la
línea y la columna.

### `--format github-actions` {#format-github-actions}

Una línea de anotación de flujo de trabajo por problema:
`::error file=path,line=N,col=M,title=<rule><message>`. Los saltos de
línea en el mensaje se codifican como `%0A` para que los mensajes
multilínea sobrevivan al analizador de anotaciones orientado a líneas de
GitHub.

## Atributos en el código fuente {#in-source-attributes}

Anule la configuración para un elemento sin tocar `verum.toml`. Los nombres
de regla en kebab-case deben ir entrecomillados como literales de cadena
(sin comillas, `unused-import` se analiza como la resta `unused - import`):

```verum
@allow("unused-import", reason = "necesario para la macro derive")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` es obligatorio cuando `require_allow_reason = true`
(predeterminado en el ajuste predefinido `strict`). La razón se incluye
en la salida de `--format json` para que los revisores vean *por qué* se
silenció un lint.

Ámbito del atributo:

- en una `fn` → cubre el tramo fuente de la función
- en un `type` → cubre el tramo fuente de la declaración de tipo
- en un `theorem`, `lemma`, `corollary` o `axiom` → cubre el tramo fuente de esa declaración
- a nivel de módulo (archivo) → cubre cada línea del archivo

## Obsolescencia de reglas y migración {#rule-deprecations-migration}

Cuando una regla se renombra (o se programa para su eliminación), no
desaparece de inmediato — eso rompería toda configuración que haga
referencia a ella. En su lugar, la regla pasa al estado *Obsoleta*
(*Deprecated*): deja de emitir diagnósticos propios, pero las referencias
a ella (`[lint.severity]`, `@allow / @deny / @warn`, opciones de CLI)
siguen funcionando durante una versión menor y emiten una sugerencia que
apunta al reemplazo.

El ciclo de obsolescencia:

1. **Marcar como obsoleta.** La regla pasa al mapa auxiliar
   `DEPRECATED_RULES` con `since: "<version>"` y
   `replacement: Some(...)`. `--list-rules` la anota:
   `[DEPRECATED — use new-name]`.
2. **Margen de una versión.** Durante esta ventana ambos nombres
   funcionan; las supresiones del nombre antiguo siguen aplicándose a
   los disparos del nuevo.
3. **Eliminación.** La siguiente versión menor elimina la entrada tanto
   del catálogo como del mapa de obsoletas. Las configuraciones que aún
   referencien el nombre antiguo fallan en `--validate-config`.

La lista de reglas obsoletas permanece vacía hasta que se renombren o
retiren reglas mediante este flujo de obsolescencia.

## Grupos de lint {#lint-groups}

`extends` acepta los cuatro ajustes predefinidos integrados *y*
identificadores `verum::<group>` para familias de reglas opcionales. Use un
grupo cuando desee activar un conjunto con nombre de reglas sin enumerar
cada nombre en `[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Grupos disponibles:

| Grupo | Miembros |
|-------|----------|
| `verum::correctness` | toda regla de nivel `error`. La barrera mínima que detecta errores reales. |
| `verum::strict` | toda regla de seguridad y verificación, más toda regla de nivel `error`. Apta para CI. |
| `verum::pedantic` | toda regla de nivel `hint`. Modo para refactorizar la base de código. |
| `verum::nursery` | reglas experimentales (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Desactivadas por defecto en el resto de ajustes predefinidos. |
| `verum::deprecated` | reglas programadas para su eliminación; vacío cuando no hay reglas obsoletas. |

Ejecute `verum lint --list-groups` para imprimir cada grupo con sus
reglas miembro actuales — el registro es la fuente de verdad, por lo que
este comando siempre coincide con lo que aplica realmente el binario.

## Reglas personalizadas {#custom-rules}

Dos variantes: reglas **regex** (análisis de texto — rápidas, difusas,
útiles para detectar convenciones de cadenas como formatos de TODO) y
reglas de **patrón AST** (conscientes del AST, estrictamente más
precisas — recorren el módulo analizado, por lo que no pueden dispararse
sobre subcadenas dentro de literales de cadena o comentarios). Una regla
proporciona exactamente uno de `pattern` o `[lint.custom.ast_match]`.

### Reglas regex {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # reemplazo de autocorrección (opcional)
```

### Reglas de patrón AST {#ast-pattern-rules}

```toml
# 1. Coincidencia de llamada a método: cualquier invocación `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Coincidencia de llamada libre: destino con ruta punteada.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Coincidencia de atributo: cualquier elemento con este @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Coincidencia de bloque unsafe: cualquier bloque `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Los cuatro valores de `kind` cubren de manera exhaustiva las formas del
AST que necesitan la mayoría de los equipos — llamadas a métodos,
llamadas libres, comprobaciones de atributos y bloques `unsafe`. Cada
regla recorre el módulo analizado mediante `verum_ast.Visitor` y emite
diagnósticos bajo su `name`, de modo que el mismo `[lint.severity]`, las
anulaciones por archivo, los atributos `@allow(...)` y el filtro
`--severity` que usan las reglas integradas se aplican uniformemente a
las reglas de usuario.

| Campo | Obligatorio | Significado |
|-------|-------------|-------------|
| `name` | sí | nombre de la regla (kebab-case, sin conflictos con reglas integradas) |
| `pattern` | uno de `pattern` / `ast_match` | expresión regular estilo PCRE |
| `ast_match.kind` | uno de `pattern` / `ast_match` | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | para `method_call` | nombre del método (p. ej. `"unwrap"`); vacío coincide con cualquier método |
| `ast_match.path` | para `call` | ruta punteada de la función llamada (p. ej. `"core.unsafe.from_raw"`); vacío coincide con cualquier llamada libre |
| `ast_match.name` | para `attribute` | nombre del atributo sin `@` (p. ej. `"deprecated"`) |
| `message` / `description` | sí | qué mostrar |
| `level` / `severity` | no | `error \| warn \| info \| hint`; predeterminado `warn` |
| `paths` | no | inclusiones por glob |
| `exclude` | no | exclusiones por glob |
| `suggestion` | no | texto de reemplazo para `--fix` (solo reglas regex) |

## Ajustes predefinidos {#presets}

Valores integrados de `extends`. Cada ajuste predefinido rellena el mapa
de severidades según la tabla siguiente; las entradas explícitas de
`[lint.severity]` siempre prevalecen sobre las elecciones del ajuste
predefinido, por lo que `extends = "strict"` junto con
`severity.deprecated-syntax = "warn"` mantiene el modo estricto en todas
partes salvo en esa regla concreta.

| Ajuste predefinido | Comportamiento |
|--------------------|----------------|
| `minimal` | Solo las reglas de nivel `Error` sobreviven como error; todo lo demás queda en `Off`. Útil al portar código heredado a Verum sin una avalancha de advertencias. |
| `recommended` *(predeterminado)* | Cada regla mantiene su nivel integrado. Comportamiento por defecto cuando no se define ningún ajuste predefinido. |
| `strict` | Todo error sigue siendo error; las advertencias de **Seguridad** y **Verificación** se *promueven a errores*; todo lo demás mantiene su nivel. Apto para CI. |
| `relaxed` | Los errores siguen siendo errores; advertencias → info; info → hint. Útil como «modo de sugerencias» exclusivo para el IDE sin romper la compilación. |

La tabla muestra cómo afectan los ajustes predefinidos a las reglas
comunes. Use `verum lint --list-rules` para consultar el catálogo
completo.

| Regla | Categoría | Predeterminado | minimal | recommended | strict | relaxed |
|-------|-----------|----------------|---------|-------------|--------|---------|
| `missing-context-decl` | seguridad | error | error | error | error | error |
| `deprecated-syntax` | estilo | error | error | error | error | error |
| `mutable-capture-in-spawn` | seguridad | error | error | error | error | error |
| `empty-refinement-bound` | verificación | error | error | error | error | error |
| `unchecked-refinement` | verificación | warn | off | warn | error | info |
| `unused-import` | estilo | warn | off | warn | warn | info |
| `missing-error-context` | seguridad | warn | off | warn | error | info |
| `large-copy` | rendimiento | warn | off | warn | warn | info |
| `unused-result` | seguridad | warn | off | warn | error | info |
| `missing-cleanup` | seguridad | warn | off | warn | error | info |
| `unbounded-channel` | rendimiento | warn | off | warn | warn | info |
| `missing-timeout` | seguridad | warn | off | warn | error | info |
| `redundant-clone` | rendimiento | warn | off | warn | warn | info |
| `empty-match-arm` | estilo | warn | off | warn | warn | info |
| `todo-in-code` | estilo | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | seguridad | warn | off | warn | error | info |
| `cbgr-hotspot` | rendimiento | info | off | info | info | hint |
| `single-variant-match` | estilo | hint | off | hint | hint | hint |
| `missing-type-annotation` | estilo | hint | off | hint | hint | hint |
| `redundant-refinement` | verificación | hint | off | hint | hint | hint |
| `shadow-binding` | estilo | info | off | info | info | hint |

Implementación: véase `LintPreset.level_for` en el módulo `lint`.

## Pila de precedencia {#precedence-stack}

Cuando `verum lint` resuelve la severidad efectiva para
`(rule, file, item)`, aplica las reglas en este orden — mayor prioridad
primero:

1. **Atributos en el código fuente** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` en el elemento o archivo envolvente (gana el tramo
   de líneas coincidente más pequeño). `@allow` descarta los diagnósticos
   coincidentes antes de ejecutar la búsqueda de severidad en la configuración;
   `@deny` y `@warn` fijan el nivel de diagnóstico del elemento salvo que una
   entrada de configuración de archivo o de regla los anule.
2. **Perfil activo** — seleccionado mediante `--profile <name>` o
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), combinado encima de
   la configuración base.
3. **Anulación por archivo** — `[lint.per_file_overrides]` (gana el
   patrón glob coincidente más largo).
4. **Severidad por regla** — `[lint.severity]`.
5. **Listas allow / deny / warn / disable** — nivel superior `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Ajuste predefinido o grupo `extends`** — `recommended` / `strict` /
   `minimal` / `relaxed` o `verum::<group>`.
7. **Valor predeterminado integrado** — el nivel intrínseco de la regla.

Las entradas vacías o no establecidas pasan al nivel siguiente. Un
`off` explícito (o `allow` / `disable`) suprime la regla en esa capa.
Una vez resuelta la severidad por regla, se aplican las opciones en tiempo
de ejecución de la CLI: `--severity <level>` filtra la salida a los
diagnósticos en ese umbral o por encima, `--baseline` silencia los
problemas de referencia y `--deny-warnings` / `--max-warnings <N>` controlan
el estado de salida.

## Superficie de la CLI {#cli-surface}

Más allá de `--fix` y `--deny-warnings`:

```bash
verum lint --profile ci                  # perfil activo
verum lint --explain unused-import       # documentación y ejemplos de una regla
verum lint --list-rules                  # cada regla conocida + categoría
verum lint --list-groups                 # cada grupo de lint + reglas miembro
verum lint --validate-config             # validación solo de configuración, sale 0/distinto de 0
verum lint --since origin/main           # solo archivos modificados respecto a ref
verum lint --new-only-since origin/main  # solo incidencias nuevas introducidas respecto a ref
verum lint --severity error              # informar a partir de este nivel o superior
verum lint --format human                # salida legible subrayada por rango
verum lint --format sarif > x.sarif      # legible por máquinas
verum lint --format github-actions       # anotaciones ::warning file=…::msg
verum lint --max-warnings 50             # fallar si las advertencias superan el límite
verum lint --no-cache                    # omitir la caché de resúmenes por archivo
verum lint --clean-cache                 # limpiar target/lint-cache/ y salir
verum lint --watch                       # vigilar cambios y volver a analizar al guardar
verum lint --threads 4                   # número de hilos de trabajo (0 = secuencial)
```

`verum lint` **no** acepta las opciones `-D`, `-W`, `-A` ni `-F` — esas
opciones pertenecen a `verum build` para los lints de compilación del
compilador (como `missing_intrinsic`, `missing_docs`, `missing_param_docs`
y `doc_integrity`). Para ajustar reglas individuales de `verum lint`, use
`[lint.severity]`, `[lint.per_file_overrides]`, `[lint.profiles.*]` o
atributos `@allow` / `@deny` / `@warn` en el código fuente.

### Presupuesto `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Hace fallar la ejecución cuando se emiten más de N advertencias (tras
aplicar todos los filtros — `severity_map`, anulaciones por archivo,
`--severity`, línea base, `@allow`). Los errores fallan siempre con
independencia de N — el presupuesto se aplica únicamente al grupo de
advertencias.

| Invocación | Efecto |
|------------|--------|
| `--max-warnings 0` | Cualquier advertencia falla. Equivalente a `--deny-warnings`. |
| `--max-warnings 50` | Pasa mientras las advertencias sean ≤ 50, falla cuando > 50. |
| (omitido) | Sin límite. Se aplica la semántica de `--deny-warnings` si está activo. |

Una barrera típica de CI durante una limpieza gradual:

```bash
verum lint --severity warn --max-warnings 50
```

A medida que el equipo corrige advertencias, reduzca el presupuesto. La
compilación falla en cuanto alguien añade la advertencia 51, de modo que
el umbral nunca retrocede.

## Validación {#validation}

Los errores de configuración deben ser útiles. El cargador valida, en
orden:

1. **Esquema** — cada clave reconocida; las claves desconocidas emiten
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Nombre de regla** — cada regla referenciada debe ser una regla
   conocida. Los errores tipográficos incluyen sugerencias.
3. **Rangos de umbrales** — se rechazan los valores negativos o fuera de
   rango.
4. **Ciclos de perfiles** — los ciclos de `extends` entre perfiles se
   detectan con una traza del ciclo.
5. **Referencias de capas** — las prohibiciones que referencian capas no
   declaradas emiten una advertencia.

`verum lint --validate-config` ejecuta únicamente el validador. El código
de salida es 0 / distinto de cero — utilizable en hooks de pre-commit y CI.

## Ejemplos de configuración {#sample-configs}

### Una biblioteca pequeña — ceremonia mínima {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Una aplicación en producción — estricta {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # las rutas críticas deben promoverse de nivel

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Una base de código de investigación — sugerencias solo en IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Véase también {#see-also}

- **[Referencia → Comandos de CLI → verum lint](/es/docs/reference/cli-commands#verum-lint)** — todas las opciones.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** — esquema completo del manifiesto.
- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Herramientas → CLI](/es/docs/tooling/cli)** — la referencia rápida.
