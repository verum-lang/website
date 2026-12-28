---
sidebar_position: 6
title: Verum.toml
description: "Documentación de Verum: Verum.toml."
locale: "es"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/es/docs/reference/verum-toml"
---

# `Verum.toml` — Referencia del manifiesto {#verum-toml-manifest-reference}

El manifiesto canónico del proyecto es `Verum.toml`. La CLI también lee la grafía heredada
`verum.toml`, dando preferencia al archivo canónico cuando ambos existen. El andamiaje inicial
del proyecto aún escribe la grafía en minúsculas. Mantenga un único manifiesto por proyecto.

Esta página describe el esquema de la CLI del host. La API del lado de Verum
[`core.cog.manifest`](/es/docs/stdlib/cog#manifest) tiene un esquema independiente y
no es el analizador utilizado por la CLI del host.

## Inicio rápido {#quick-start}

Modele los ajustes de los perfiles de desarrollo y publicación en código Verum junto
con el manifiesto `Verum.toml` de su proyecto:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Ejemplo mínimo {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — identidad del paquete {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # obligatorio
version     = "0.1.0"                # obligatorio
authors     = ["Alice <a@example.com>"]
description = "Una breve descripción"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

La sección `[cog]` es únicamente para metadatos. `edition`, `profile`,
`rust-min`, `readme`, `documentation` y `verification` **no** son campos
reconocidos; los conceptos correspondientes se encuentran en las secciones
siguientes.

## `[language]` — perfil del lenguaje {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Perfil | Unsafe | Tipos dependientes | Público objetivo |
|---------|--------|-----------------|-----------------|
| `application` (predeterminado) | ✗ | opcional (opt-in) | ~80 % de los usuarios — sin `unsafe`, refinamientos + comprobaciones en tiempo de ejecución |
| `systems`               | ✓ | ✓ | asignadores, controladores, FFI, código de sistema operativo |
| `research`              | ✗ | ✓ + verificación obligatoria | código intensivo en pruebas (pruebas formales, sin `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Observe la grafía con **guion bajo**: `dev_dependencies`, no
`dev-dependencies`.

Campos detallados de dependencia: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` y `default-features` (alias `default_features`).
Se rechazan los campos desconocidos, incluidos `ipfs`, `registry`, `package` y
`workspace`.

Para la publicación de código fuente, cada entrada en `[dependencies]` necesita un requisito
de versión válido y explícito. Las entradas detalladas conservan la lista de características y ambas
opciones booleanas. Los campos de origen (`path`, `git`, `branch`, `tag`, `rev`) se rechazan incluso
cuando hay una versión presente; la publicación no los reescribe. Se acepta un `"*"` explícito,
mientras que la ausencia de versión constituye un error. Véase
[Paquetes Cog](/es/docs/tooling/cog-packages#dependencies).

### Requisitos de versión {#version-requirements}

La publicación admite la sintaxis de requisitos de versión de Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exactamente 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — rango explícito.
- `0` y `^0` admiten versiones estables `0.x`. `^0.0` admite versiones estables `0.0.x`.

Indique un único comodín (`*`, `x` o `X`) o hasta 32 comparaciones separadas por
comas. Todas deben cumplirse. Se permiten espacios ASCII alrededor de operadores y
comas. Se rechazan las cadenas vacías, `||` y `>=1.4 <2.0`. Consulte las
[reglas de prelanzamiento](/es/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

La CLI acepta `verum build --features gpu` y `--all-features`. La publicación
conserva las declaraciones de características y las opciones de dependencia. La activación
por parte del consumidor de dependencias opcionales, características predeterminadas y unificación
transitiva de características aún no está completamente integrada; declarar estos campos no
garantiza que todas las aristas de dependencia se seleccionen correctamente.

## `[build]` — ajustes básicos de compilación {#build-basic-build-settings}

```toml
[build]
# Ajustes activos
windows_subsystem = "console"        # console | gui (solo Windows PE; --windows-subsystem en CLI sobrescribe)
strict_codegen    = false            # promueve omisiones indulgentes de clase error a errores duros (--strict-codegen sobrescribe)

# Ajustes proyectados a futuro (analizados y validados, aún no conectados a la tubería de compilación)
target            = "native"         # control activo: [llvm].target_triple o --target en CLI
opt_level         = 2                # control activo: [profile.<dev|release>].opt_level
incremental       = true             # proyectado a futuro
lto               = false            # control activo: [linker].lto o --lto en CLI
codegen_units     = 16               # proyectado a futuro
panic             = "unwind"         # proyectado a futuro (unwind | abort)
```

:::note{title="Campos activos frente a campos proyectados a futuro en [build]"}
Solo `windows_subsystem` y `strict_codegen` bajo `[build]` están conectados
a la tubería de compilación. Los campos restantes (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units` y `panic`) son analizados y
validados por el cargador del manifiesto, que emite un diagnóstico de depuración cuando
se establecen en valores distintos al predeterminado, pero aún no afectan la generación de código.
Use `[llvm].target_triple` / `--target`,
`[profile.<dev|release>].opt_level` y
`[linker].lto` / `--lto` para el control activo.
:::

`windows_subsystem` controla si los ejecutables PE de Windows asignan una ventana
de consola al iniciar (`/SUBSYSTEM:CONSOLE` frente a `/SUBSYSTEM:WINDOWS`) y se
ignora en destinos que no son Windows. La precedencia es `--windows-subsystem`,
luego `[build].windows_subsystem`, luego un atributo a nivel de código fuente
`@gui` / `@console` en `fn main` y, por último, `console`.

`strict_codegen = true` promueve las omisiones indulgentes de clase error durante
la reducción de VBC a errores estrictos de compilación mientras mantiene toleradas
las omisiones irreducibles. La precedencia es `VERUM_STRICT_CODEGEN=1`, luego
`--strict-codegen`, luego `[build].strict_codegen` y, por último, `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Sobrescrituras por perfil. Existen cuatro subtablas —`[profile.dev]`,
`[profile.release]`, `[profile.test]` y `[profile.bench]`— y cada una contiene
las mismas diez claves opcionales:

```toml
[profile.release]
tier             = "1"               # "0" intérprete | "1" aot (se aceptan alias)
verification     = "certified"       # véase la tabla de «niveles de verificación» más abajo
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # omitir para usar la elección del compilador
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` acepta las cadenas `"0"`, `"interpreter"`, `"interp"` para el modo
intérprete y `"1"`, `"aot"`, `"release"`, `"native"` para AOT.
`cbgr_checks` utiliza kebab-case, en correspondencia con
[el modelo de referencias de tres niveles](/es/docs/language/cbgr):
`optimized` permite que el análisis de escape elida las comprobaciones que pueda
demostrar seguras, `proven` comprueba únicamente lo que no pudo demostrarse y
`audit-points` restringe las comprobaciones a puntos de frontera. Cada clave y cada
subtabla son opcionales; un `[profile.release]` ausente utiliza los valores
predeterminados de lanzamiento del compilador.

### Niveles de verificación — escala de trece estrategias {#verification-levels-fourteen-strategy-ladder}

El campo `verification` de cada subtabla `[profile.*]` acepta una de
catorce cadenas en minúsculas: las trece estrategias de verificación admitidas
por la gramática más el centinela `none`, exclusivo de las herramientas. Las estrategias
están ordenadas en una escala de ordinales ν estrictamente monótona, de modo que las
promociones siempre se comprueban en una sola dirección (laxo → estricto).

Debido a que `VerificationLevel` se deserializa con nombres de variante en minúsculas
(sin guiones bajos), `[profile.*].verification` escribe las tres estrategias de
varias palabras sin guiones bajos (`complexitytyped`,
`coherentstatic`, `coherentruntime`), mientras que los atributos a nivel de código fuente
`@verify(...)` utilizan las grafías con guion bajo de la gramática
(`complexity_typed`, `coherent_static`, `coherent_runtime`).
`[verify].default_strategy` valida frente a las nueve estrategias de
solucionador/verificación (`runtime`, `static`, `formal`, `proof`, `fast`,
`thorough`, `reliable`, `certified`, `synthesize`) y rechaza
`complexity_typed`, `coherent_static`, `coherent_runtime` y `coherent`.

| `[profile.*].verification` | Grafía en `@verify(...)` | Ordinal ν | Estrategia | Cuándo elegirlo |
|----------------------------|--------------------------|:---------:|------------|-----------------|
| `none` | *(solo herramientas)* | — | Sin comprobación (centinela exclusivo de herramientas — no corresponde a un atributo `@verify(...)`) | Nunca se selecciona automáticamente; solo por sobrescritura explícita. |
| `runtime` | `runtime` | 0 | Aserciones en tiempo de ejecución; sin prueba formal | Predeterminado para el perfil `application`. |
| `static` | `static` | 1 | Flujo de datos + CBGR (referencias generacionales basadas en capacidades) | Refinamientos trivialmente decidibles sin SMT. |
| `fast` | `fast` | 2 | Enrutador de capacidades con tiempo límite reducido (≤ 100 ms / objetivo) | Tolerante a UNKNOWN; desarrollo iterativo. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Verificación en aritmética acotada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tiempo polinómico; CI ≤ 30 s | Protocolos criptográficos, tiempo real, embebidos. |
| `formal` | `formal` | ω | Verificación SMT completa (estrategia predeterminada) | `dev` predeterminado para el perfil `research`. |
| `proof` | `proof` | ω + 1 | Bloque de tácticas del usuario + recomprobación del núcleo (domina sobre SMT; admite inducción) | Teoremas / lemas fundacionales. |
| `thorough` | `thorough` | ω · 2 | Carrera de portafolio con tiempo límite extendido; `decreases` / `invariant` / `frame` obligatorios | Detecta especificaciones faltantes. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + concordancia entre solucionadores: dos adaptadores deben devolver UNSAT | UNKNOWN en caso de desacuerdo. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + materialización de certificados + exportación multiformato | `release` predeterminado para el perfil `research`; obligatorio para exportación `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Coherencia operacional débil — α-cert + afirmación simbólica ε; polinómico en `\|P\|·\|φ\|`; CI ≤ 60 s | Alternativa de producción para código que requiere coherencia. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Coherencia operacional híbrida — α-cert + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min | Coherencia híbrida; monitorización en tiempo de ejecución aceptable. |
| `coherent` | `coherent` | ω · 2 + 5 | Coherencia operacional estricta — comprobación bidireccional α/ε; exponencial simple; CI ≤ 30 min | Código de seguridad crítica que requiere coherencia operacional completa. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Búsqueda inversa de pruebas (síntesis); huecos rellenados por adaptador SyGuS despachado por el enrutador de capacidades | El coste no está acotado — solo bajo solicitud explícita (opt-in). |

**Dirección** — `@verify(proof)` en una función que compila bajo
`@verify(runtime)` siempre se acepta (laxo → estricto, monótono en el
ordinal ν). La dirección inversa requiere volver a probar y es rechazada por la
pasada de inferencia de niveles.

Véase [Verificación gradual](/es/docs/verification/gradual-verification)
para consultar el orden completo en coordenadas ν, la tabla de despacho del enrutador
de capacidades y la relación entre coste y completitud por estrategia.

## `[verify]` — verificación formal {#verify-formal-verification}

```toml
[verify]
# Comportamiento base
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # escribe .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # proyectado a futuro: analizado y validado, aún no conectado

# Ajustes de presupuesto y perfilado — véanse `docs/verification/performance.md` y
# `docs/verification/cli-workflow.md` para el flujo de trabajo.
total_budget            = "120s"          # falla la compilación al superar este tiempo de reloj
slow_threshold          = "5s"            # marca funciones más lentas que este umbral
profile_slow_functions  = true            # habilita el perfilador cuando se pasa --profile
profile_threshold       = "1s"            # solo perfila funciones que superen este umbral

# Caché en disco
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # expulsa entradas más antiguas que esto

# Caché de CI compartida — S3 o Redis, lee y escribe pruebas entre ejecuciones.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Sobrescritura por módulo proyectada a futuro (analizada y validada, aún no conectada al despacho).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Perfiles con nombre — seleccionados mediante `verum verify --verify-profile <name>`.
# Herencia activa: opción CLI > perfil > [verify] > valor predeterminado.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Campos proyectados a futuro en [verify]"}
`[verify.modules."<path>"]` y `[verify].fail_on_divergence` son analizados
y validados por el cargador del manifiesto (emitiendo una traza de depuración cuando se establecen),
pero aún no están conectados a la tubería de despacho de verificación. Los perfiles con nombre
bajo `[verify.profiles.<name>]`, `default_strategy`,
`solver_timeout_ms`, `enable_telemetry`, `persist_stats` y
`[verify.solver.*]` están activos.
:::

Multiplicadores de tiempo límite específicos por estrategia: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Precedencia activa (de mayor → menor):

1. Opción CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` activo si se especifica `--verify-profile <name>`.
3. `[verify]` de nivel superior.
4. Valor predeterminado integrado.

*(Las tablas reservadas `[verify.modules."module.path"]` se analizan pero aún no
se consultan durante el despacho.)*

Duraciones legibles por humanos: sufijos `s`, `m`, `h`, `d` (o un entero sin
sufijo = segundos).

### `[verify.solver]` — ajuste del motor de verificación {#verify-solver-verification-engine-tuning}

Tablas de configuración independientes del solucionador para los subsistemas de
verificación formal de Verum (eliminación de cuantificadores, interpolación,
eliminación estática de cotas, bisimulación, lógica de separación, extracción de
núcleos insatisfacibles, optimización, portafolio paralelo y caché de verificación
entre compilaciones). Véase
[Arquitectura → Integración SMT → Parámetros de configuración](/es/docs/architecture/smt-integration#configuration-knobs)
para consultar la matriz completa y los ámbitos de parámetros. Los motores de
solucionador subyacentes son detalles internos del compilador y no se configuran
mediante secciones específicas de proveedor en el manifiesto.

:::info{title="Una clave mal escrita aquí es un ERROR, no algo ignorado"}
`[verify.solver]` y sus subtablas se deserializan con
`deny_unknown_fields`. Escribir `[verify.solver.sep-logic]` (con guion) o
`max_unfoldng_depth` hace fallar el análisis del manifiesto e indica la clave infractora,
en lugar de descartarla en silencio.

Dos consecuencias importantes:

* **Una tabla parcial es válida.** Todos los campos tienen valores predeterminados, así que
  `[verify.solver.qe] simplify_level = 0` deja las otras seis claves de
  esa tabla — y las tablas hermanas — exactamente como estaban.
* **Los valores se leen una sola vez, al principio.** `verum build` y `verum verify`
  instalan este bloque antes de que comience cualquier trabajo de verificación; la capa de verificación
  rechaza una instalación posterior antes que permitir que un componente use el
  manifiesto y otro use los valores predeterminados.
:::

```toml
[verify.solver]
# Modo de despacho de estrategias
backend                 = "auto"          # auto | portfolio | capability (alias: capability-based, smart)

# Eliminación de cuantificadores
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=omitir | 1=simplificar | 2=+propagar-valores | 3=+simplificar-ctx
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolación
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # si es false, project_onto_shared devuelve la entrada literalmente
max_projection_vars     = 100             # MBI desiste cuando el conjunto de eliminación supera esto

# Verificación estática (eliminación de cotas)
[verify.solver.static]
timeout_ms              = 30_000          # global
constraint_timeout_ms   = 100             # por restricción
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisimulación
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Lógica de separación
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # establézcalo en false para omitir el cálculo residual (~30 % menos de codificación)

# Extracción de núcleos insatisfacibles (unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Optimizador (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # si es false, push/pop no realizan ninguna operación
max_solutions           = 100             # límite del frente de Pareto; el campo es
                                          # `Maybe<usize>`, así que un centinela negativo
                                          # no puede analizarse — omita la clave
                                          # para usar el predeterminado, que es 100
                                          # (`unwrap_or(100)`), NO ilimitado
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portafolio paralelo
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # puerta general sobre enable_lemma_exchange
enable_lemma_exchange   = true            # solo tiene efecto cuando enable_sharing también es true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Caché de verificación (reutilización de resultados de verificación entre compilaciones)
[verify.solver.cache]
max_size                = 2_000           # entradas
max_size_bytes          = 524_288_000     # bytes enteros (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # tabla std::time::Duration (30 días)
statistics_driven       = true            # almacena en caché solo consultas costosas
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disciplina de ámbito de los parámetros de verificación"}
Cada parámetro ajustable en esta sección está conectado a un ámbito específico dentro
de la capa de verificación (global del proceso, por contexto o por consulta). La asignación
no es intercambiable: asignar un parámetro en el ámbito incorrecto puede quedar sin
efecto silenciosamente. El verificador elige el ámbito correcto para cada clave,
y el manual del operador en
[Verificación → Ajuste del solucionador → Disciplina de ámbito de parámetros](/es/docs/verification/solver-tuning#parameter-scope-discipline)
documenta cada ajuste que expone el manifiesto.
:::

### Resumen: cómo llega el manifiesto al verificador {#recap-how-the-manifest-reaches-the-verifier}

La cadena completa cuando establece un valor en `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← una sola vez, antes de cualquier trabajo de verificación
    ↓ (verum_smt::config::effective)
Constructores de subsistemas (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (consultado por el método del verificador)
Configuración interna del motor de verificación
    ↓ (enlace por llamada en cada nuevo contexto de consulta)
Parámetros del verificador por consulta
```

`Default::default()` deliberadamente NO se redirige a través de la configuración
instalada: solo los constructores `new()` la consultan. Una prueba o un
llamador que solicite los valores predeterminados literales seguirá obteniéndolos, diga lo que diga
cualquier manifiesto en otro lugar.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Indique la URL base de su registro sin `/api/v1`; los comandos de paquetes añaden la
ruta de la API. `publish`, `search` e `install` leen este ajuste desde el manifiesto
activo. Establézcalo explícitamente porque los valores predeterminados sin proyecto y con manifiesto
difieren. Un manifiesto inválido se notifica en lugar de seleccionar un registro alternativo.
Véase [Paquetes Cog](/es/docs/tooling/cog-packages#configure-a-registry) para el
flujo de publicación y sus límites.

## Secciones de características del lenguaje {#language-feature-sections}

Nueve secciones ortogonales controlan cada una un subsistema. Todos los campos tienen
un valor predeterminado razonable; incluya únicamente los que desee modificar.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # opcional (opt-in); poco frecuente y costoso
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = número de CPU lógicas
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = predeterminado del sistema operativo
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # ruta MLIR para código @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

En una compilación nativa, `debug_info` en `[codegen]` tiene prioridad sobre `debug` en el perfil elegido. Si se omite `debug_info`, de forma predeterminada `dev` activa la información de depuración y `release` la desactiva. `none` la desactiva explícitamente. Tanto `line` como `full` activan la misma información de depuración de LLVM. `debug_assertions` es independiente.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=tiempo de ejecución, 1=meta fn, 2+=multietapa
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Los comandos sobre archivos (`check`, `build`, `run` y `verify`) usan el
manifiesto al que pertenece el archivo fuente y luego aplican las sobrescrituras explícitas de la CLI.
Utilizan el mismo límite de proyecto que la carga de módulos: el directorio del
manifiesto, sus subdirectorios inmediatos y su árbol `src`.
Un archivo independiente no relacionado utiliza la configuración predeterminada incluso cuando el comando
se ejecuta desde un directorio de proyecto.

`unsafe_allowed = false` también se aplica dentro de clausuras, trabajo diferido
y declaraciones anidadas. `ffi = false` rechaza las declaraciones externas;
`ffi_boundary = "strict"` emite una advertencia para una declaración externa
sin `unsafe`, mientras que `"lenient"` omite esa advertencia.

Un `mls_level` elevado habilita comprobaciones de clasificación en las declaraciones
y en los límites del sistema de contextos configurados. Esto no constituye una prueba de seguridad
de flujo de información a través del grafo de llamadas; véanse los
[límites de clasificación](/es/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC y LLVM AOT deben coincidir
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # semilla hexadecimal opcional de reproducción de 64 bits (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Configuración de Debug Adapter Protocol (DAP) para integración con IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = selección automática; usado con --transport socket
show_erased_proofs = false
```

`verum dap` rechaza iniciarse cuando `dap_enabled = false`.

## `[linker]` — enlazado nativo {#linker-native-linking}

Control completo del enlazador (analizado por `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # predeterminado true en todas las plataformas
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Sobrescrituras con ámbito de perfil:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Configuración del backend de LLVM y secciones de compilación nativa proyectadas a futuro.
Solo `[llvm]` es consumida activamente por la generación de código; `[optimization]`,
`[lto]`, `[pgo]` y `[cross_compile]` son analizadas y validadas por el
cargador del manifiesto, pero aún no están conectadas a la tubería de compilación.

```toml
# Activo: consumido por el backend de LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # terna de destino para generación de código LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # separado por comas, con prefijo `+`/`-`

# Proyectado a futuro: analizado y validado, aún no conectado a la generación de código
[optimization]
level    = 3           # control activo: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # control activo: [linker].lto = "thin" | "full" o --lto
mode    = "thin"

[pgo]
enabled      = true    # aún no conectado al backend LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # control activo: [llvm].target_triple o --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # aún no conectado
linker  = "clang"                               # aún no conectado
```

:::warning{title="Secciones proyectadas a futuro: [optimization], [lto], [pgo] y [cross_compile]"}
El cargador del manifiesto analiza y valida `[optimization]`, `[lto]`,
`[pgo]` y `[cross_compile]` (registrando un diagnóstico cuando hay valores
distintos al predeterminado presentes), pero ninguna de estas cuatro secciones alimenta
actualmente la tubería de compilación o enlazado. Use los controles activos en su lugar:

- **Terna de destino / compilación cruzada:** `[llvm].target_triple` o
  `--target <TRIPLE>` (véase
  [Instalación → Compilación cruzada de programas Verum](/es/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Nivel de optimización:** `[profile.<dev|release>].opt_level`. El valor predeterminado es `0` para `dev` y `3` para `release`. Si se omite `debug_assertions`, las aserciones de depuración solo se activan en el nivel `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (o
  `[profile.release.linker].lto`) o `--lto thin|full`.
- **PGO, sysroot personalizado y controlador de enlazador personalizado:** pase
  opciones de plataforma mediante `[linker].extra_flags` o directamente al enlazador de su sistema.
:::

Controles activos del manifiesto y sus equivalentes en la CLI (en tiempo de compilación):

| Campo TOML activo | Opción CLI |
|-------------------|------------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` selecciona este perfil y conserva el valor explícito de `opt_level`, incluido `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| emisión de artefactos | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Las opciones de la CLI **siempre sobrescriben** los controles activos del manifiesto
para la compilación actual; los valores de `Verum.toml` describen la línea base del proyecto.

## `[lint]` — política del linter {#lint-linter-policy}

La sección `[lint]` controla `verum lint`. Admite severidad por regla,
perfiles, sobrescrituras por archivo, capas arquitectónicas con nombre,
aplicación de convenciones de nomenclatura y políticas de refinamiento / capacidad / contexto
/ nivel de CBGR / verificación exclusivas de Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Esquema completo, cada parámetro, cada preajuste y la pila de precedencia:
**[Referencia → Configuración del linter](/es/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # muestra en línea el nivel de CBGR y los costes de refinamiento
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Se genera automáticamente. Fija las versiones exactas de todas las dependencias
transitivas. Inclúyalo en el control de versiones para proyectos binarios; es opcional para bibliotecas.

## Sobrescrituras por CLI (`-Z`) {#cli-overrides-z}

Cualquier valor del manifiesto puede sobrescribirse desde la línea de comandos sin
editar el archivo:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Precedencia (de menor → mayor):

1. Valores predeterminados integrados
2. Valores de `verum.toml`
3. Opciones de CLI de alto nivel (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Sobrescrituras `-Z KEY=VALUE`

Las claves inválidas producen un error descriptivo que enumera todos los prefijos válidos.
Los errores tipográficos activan sugerencias de tipo «¿quiso decir...?» mediante distancia de edición.

## Inspección y validación {#inspecting-validating}

```bash
verum config show              # conjunto efectivo de características legible por humanos
verum config show --json       # JSON legible por máquina
verum config validate          # código de salida 0 si es válido, distinto de cero con diagnósticos
```

`verum config show` valida `verum.toml` tras aplicar las opciones de la CLI. Muestra el valor explícito de `debug_info` con los cambios introducidos por `-Z codegen.debug_info=<MODE>`. Si no se ha indicado ningún valor, usa `[profile.dev].debug` y muestra `line` para `true` y `none` para `false`. El campo JSON es `features.codegen.debug_info`.

## Véase también {#see-also}

- **[Paquetes Cog](/es/docs/tooling/cog-packages)** — modelo de distribución.
- **[Sistema de compilación](/es/docs/tooling/build-system)** — cómo el manifiesto
  dirige al compilador.
- **[Comandos de la CLI](/es/docs/reference/cli-commands)** — subcomandos de `verum`
  que consumen estos ajustes.
