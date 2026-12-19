---
sidebar_position: 6
title: Verum.toml
description: "Documentación de Verum: Verum.toml."
locale: "es"
canonicalId: "reference/verum-toml"
canonicalSha256: "41db79294b2aa05e"
slug: "/es/docs/reference/verum-toml"
---

# `Verum.toml` — Referencia del manifiesto {#verum-toml-manifest-reference}

El manifiesto canónico del proyecto es `Verum.toml`. La CLI también lee la grafía heredada
`verum.toml`, dando preferencia al archivo canónico cuando ambos existen. El andamiaje inicial
del proyecto aún escribe la grafía en minúsculas. Mantenga un único manifiesto por proyecto.

Esta página describe el esquema de la CLI del host. La API del lado de Verum
[`core.cog.manifest`](/es/docs/stdlib/cog#manifest) tiene un esquema independiente y
no es el analizador utilizado por la CLI del host.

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
| `application` (predeterminado) | — | opcional (opt-in) | ~80 % de los usuarios — sin `unsafe`, refinamientos + comprobaciones en tiempo de ejecución |
| `systems`               | ✓ | ✓ | asignadores, controladores, código de sistema operativo |
| `research`              | ✓ | ✓ + verificación obligatoria | código intensivo en pruebas |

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

Los especificadores de versión siguen SemVer:
- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exactamente 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — rango explícito.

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
target        = "native"             # o una terna de destino (target triple)
opt_level     = 2                    # 0-3
incremental   = true
lto           = false                # booleano aquí; use [lto] para estrategias
codegen_units = 16
panic         = "unwind"             # unwind | abort
```

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Sobrescrituras por perfil. Cada perfil contiene:

```toml
[profile.release]
tier             = "1"               # "0" intérprete | "1" aot (se aceptan alias)
verification     = "certified"       # véase la tabla de «niveles de verificación» más abajo
opt_level        = 3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1
cbgr_checks      = "optimized"       # all | optimized | proven
```

`tier` acepta las cadenas `"0"`, `"interpreter"`, `"interp"` para el modo
intérprete y `"1"`, `"aot"`, `"release"`, `"native"` para AOT.

### Niveles de verificación — escala de catorce estrategias {#verification-levels-fourteen-strategy-ladder}

El campo `verification` de cada perfil (y `default_strategy`
de `[verify]` más abajo) acepta una de quince cadenas en minúsculas:
las catorce estrategias de verificación admitidas por la gramática más
el centinela `none`, exclusivo de las herramientas. Las estrategias están ordenadas en
una escala de ordinales ν estrictamente monótona, de modo que las promociones siempre se
comprueban en una sola dirección (laxo → estricto).

| Valor                | Ordinal ν      | Estrategia                                                                                       | Cuándo elegirlo |
|----------------------|:--------------:|------------------------------------------------------------------------------------------------|--------------|
| `none`               | —              | Sin comprobación (centinela exclusivo de herramientas — no corresponde a un atributo `@verify(...)`) | Nunca se selecciona automáticamente; solo por sobrescritura explícita. |
| `runtime`            | 0              | Aserciones en tiempo de ejecución; sin prueba formal                                            | Predeterminado para el perfil `application`. |
| `static`             | 1              | Flujo de datos + CBGR (referencias generacionales basadas en capacidades)                      | Refinamientos trivialmente decidibles sin SMT. |
| `fast`               | 2              | Enrutador de capacidades con tiempo límite reducido (≤ 100 ms / objetivo)                      | Tolerante a UNKNOWN; desarrollo iterativo. |
| `complexity_typed`   | < ω (n)        | Verificación en aritmética acotada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tiempo polinómico; CI ≤ 30 s | Protocolos criptográficos, tiempo real, embebidos. |
| `formal`             | ω              | Verificación SMT completa (estrategia predeterminada)                                          | `dev` predeterminado para el perfil `research`. |
| `proof`              | ω + 1          | Bloque de tácticas del usuario + recomprobación del núcleo (domina sobre SMT; admite inducción) | Teoremas / lemas fundacionales. |
| `thorough`           | ω · 2          | Carrera de portafolio con tiempo límite extendido; `decreases` / `invariant` / `frame` obligatorios | Detecta especificaciones faltantes. |
| `reliable`           | ω · 2 + 1      | `thorough` + concordancia entre solucionadores: dos adaptadores deben devolver UNSAT           | UNKNOWN en caso de desacuerdo. |
| `certified`          | ω · 2 + 2      | `reliable` + materialización de certificados + exportación multiformato                        | `release` predeterminado para el perfil `research`; obligatorio para exportación `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherent_static`    | ω · 2 + 3      | Coherencia operacional débil — α-cert + afirmación simbólica ε; polinómico en `\|P\|·\|φ\|`; CI ≤ 60 s | Alternativa de producción para código que requiere coherencia. |
| `coherent_runtime`   | ω · 2 + 4      | Coherencia operacional híbrida — α-cert + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min | Coherencia híbrida; monitorización en tiempo de ejecución aceptable. |
| `coherent`           | ω · 2 + 5      | Coherencia operacional estricta — comprobación bidireccional α/ε; exponencial simple; CI ≤ 30 min | Código de seguridad crítica que requiere coherencia operacional completa. |
| `synthesize`         | ≤ ω · 3 + 1    | Búsqueda inversa de pruebas (síntesis); huecos rellenados por adaptador SyGuS despachado por el enrutador de capacidades | El coste no está acotado — solo bajo solicitud explícita (opt-in). |
| `assume`             | —              | **No se realiza ninguna verificación** — vía de escape fuera de la escala                       | Rastreado en auditorías mediante `verum audit --assumptions`; úselo solo cuando la obligación se establezca fuera del flujo de verificación. |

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
default_strategy      = "formal"          # runtime | static | formal | fast |
                                          # thorough | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # escribe .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # certified + divergencia entre verificadores = fallo de compilación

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

# Sobrescritura por módulo: ámbito más específico que [verify] de nivel superior.
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Perfiles con nombre — seleccionados mediante `verum verify --verify-profile <name>`.
# Herencia: opción CLI > perfil > [verify] > valor predeterminado.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000
fail_on_divergence      = true

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

Multiplicadores de tiempo límite específicos por estrategia: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Precedencia (de mayor → menor):

1. Opción CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` activo si se especifica `--verify-profile <name>`.
3. Sobrescritura por módulo en `[verify.modules."module.path"]` (para funciones
   que residen en ese módulo y sus descendientes).
4. `[verify]` de nivel superior.
5. Valor predeterminado integrado.

Duraciones legibles por humanos: sufijos `s`, `m`, `h`, `d` (o un entero sin
sufijo = segundos).

### `[verify.solver]` — ajuste del solucionador {#verify-solver-solver-tuning}

Parámetros transferidos directamente a las configuraciones del backend (`Z3Config`,
`Cvc5Config`) y a las configuraciones del verificador intermedio — véase
[Arquitectura → Integración SMT → Parámetros de configuración](/es/docs/architecture/smt-integration#configuration-knobs)
para consultar la matriz completa y el ámbito de parámetros del adaptador de solucionador
al que afecta cada ajuste.

:::info{title="Una clave mal escrita aquí es un ERROR, no algo ignorado"}
`[verify.solver]` y sus subtablas se deserializan con
`deny_unknown_fields`. Escribir `[verify.solver.sep-logic]` (con guion) o
`max_unfoldng_depth` hace fallar el análisis del manifiesto e indica la clave infractora,
en lugar de descartarla en silencio.

Dos consecuencias importantes:

* **Una tabla parcial es válida.** Todos los campos tienen valores predeterminados, así que
  `[verify.solver.qe] simplify_level = 0` deja las otras seis claves de
  esa tabla — y las otras nueve tablas — exactamente como estaban.
* **Los valores se leen una sola vez, al principio.** `verum build` y `verum verify`
  instalan este bloque antes de que comience cualquier trabajo de verificación; la capa del solucionador
  rechaza una instalación posterior antes que permitir que un componente use el
  manifiesto y otro use los valores predeterminados.

`[smt]`, `[smt.fallback]`, `[smt.portfolio]` y `[smt.validation]`
aparecen en los propios comentarios de documentación en Rust de `verum_smt`. NO son una
grafía alternativa para el manifiesto de un proyecto: ese cargador
(`SmtConfig::from_toml_file`) lee un archivo independiente y se invoca desde
un único programa de ejemplo. En un `Verum.toml`, la interfaz válida es
`[verify.solver.*]`.
:::

```toml
[verify.solver]
# Selección del solucionador
backend                 = "auto"          # auto | auto | portfolio | capability_router

# Ajuste del contexto de Z3 — `verum_smt::z3_backend::Z3Config`
[verify.solver.z3]
enable_proofs           = true
minimize_cores          = true
enable_interpolation    = false
global_timeout_ms       = 30_000          # límite a nivel de contexto (Config::set_timeout_msec)
memory_limit_mb         = 8_192           # para todo el proceso (set_global_param)
enable_mbqi             = true
enable_patterns         = true
random_seed             = 42              # reproducibilidad (smt.random_seed)
auto_tactics            = true            # parámetro Config auto_config

# Ajuste del adaptador cvc5 — `verum_smt::cvc5_backend::Cvc5Config`
# (antes repetía el encabezado `[verify.solver.smt-backend]` de arriba,
#  lo cual es un error de clave duplicada: dos backends con campos distintos
#  no pueden compartir una misma tabla)
[verify.solver.cvc5]
logic                   = "ALL"           # ALL | QF_LIA | QF_LRA | QF_BV |
                                          # QF_NIA | QF_NRA | QF_AX |
                                          # QF_UFLIA | QF_AUFLIA
timeout_ms              = 30_000          # tlimit-per
incremental             = true
produce_models          = true
produce_proofs          = true
produce_unsat_cores     = true
preprocessing           = true            # preprocess-only=false
quantifier_mode         = "auto"          # none | ematching | cegqi | mbqi | auto
random_seed             = 42
verbosity               = 0               # 0–5, satura en 5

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
strength                = "balanced"      # weakest | balanced | strongest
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
infinite_strategy       = "bounded_unfolding"  # coinduction | up_to | bounded_unfolding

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
method                  = "lexicographic" # lexicographic | pareto | independent | box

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

# Caché de verificación (reutilización de resultados SMT entre compilaciones)
[verify.solver.cache]
max_size                = 2_000           # entradas
max_size_bytes          = "500MB"
ttl                     = "30d"
statistics_driven       = true            # almacena en caché solo consultas costosas
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disciplina de ámbito de los parámetros del solucionador"}
Cada parámetro ajustable en esta sección está conectado a un ámbito específico dentro
de la capa SMT (global del proceso, por contexto o por consulta). La asignación
no es intercambiable: asignar un parámetro en el ámbito incorrecto puede quedar sin
efecto silenciosamente. El verificador elige el ámbito correcto para cada clave,
y el manual del operador en
[Verificación → Ajuste del solucionador → Disciplina de ámbito de parámetros](/es/docs/verification/solver-tuning#parameter-scope-discipline)
documenta cada ajuste que expone el manifiesto.
:::

### Resumen: cómo llega el manifiesto al solucionador {#recap-how-the-manifest-reaches-the-solver}

La cadena completa cuando establece un valor en `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← una sola vez, antes de cualquier trabajo de verificación
    ↓ (verum_smt::config::effective)
Constructores de subsistemas (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (consultado por el método del verificador)
Configuración del backend (verum_smt::z3_backend::Z3Config,
                verum_smt::cvc5_backend::Cvc5Config)
    ↓ (enlace por llamada en cada solucionador nuevo)
Parámetros del adaptador / opciones SMT-LIB
```

`Default::default()` deliberadamente NO se redirige a través de la configuración
instalada: solo los constructores `new()` la consultan. Una prueba o un
llamador que solicite los valores predeterminados literales seguirá obteniéndolos, diga lo que diga
cualquier manifiesto en otro lugar.

Una revisión anterior de esta página afirmaba que cada campo de la cadena había
sido auditado frente a «establecido pero nunca leído». Esa auditoría midió las flechas
por debajo de la primera y no la primera en sí, que era precisamente la flecha
que no existía.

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
use_lld           = true             # predeterminado true en Linux, false en otros sistemas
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

Ajuste fino del backend de LLVM. Estas secciones le permiten controlar el generador
de código nativo más allá de lo que expone `[build]`.

```toml
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # sobrescribe `[build].target` para LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # separado por comas, con prefijo `+`/`-`

[optimization]
level    = 3           # 0–3, ortogonal a `[build].opt_level` cuando necesite
size_opt = false       # divergir de la correspondencia debug/release de la CLI
inline   = true

[lto]
enabled = true
mode    = "thin"       # "thin" (rápido, ganancias moderadas) | "full" (lento, ganancias máximas)

[pgo]
enabled      = true
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"
sysroot = "/opt/xcode-sdks/MacOSX.sdk"
linker  = "clang"
```

**`[cross_compile]` se analiza y valida, pero todavía nada conecta
`target` / `sysroot` / `linker` con la invocación de la cadena de herramientas**:
establecerlo se registra (una compilación emite una línea de registro de depuración indicando los
valores) y, por lo demás, no tiene ningún efecto. La ruta activa de compilación cruzada es
`[llvm].target_triple` o la opción `--target` de la CLI; `sysroot` y
`linker` aún no tienen un equivalente funcional en el manifiesto — páselos al
enlazador de su sistema como lo haría con cualquier otra cadena de herramientas de compilación cruzada
(véase
[Instalación → Compilación cruzada de programas Verum](/es/docs/getting-started/installation#cross-compiling-verum-programs)).

Equivalentes en la CLI (en tiempo de compilación):

| Campo TOML | Opción CLI |
|------------|----------|
| `[build].target`, `[llvm].target_triple` | `--target TRIPLE` |
| `[optimization].level`, `[build].opt_level` | `--release` (= 3) |
| `[lto].enabled` + `[lto].mode` | `--lto thin\|full` |
| `[build].incremental` | `--timings` activa el informe cuando está habilitado |
| enlazado estático | `--static-link` |
| eliminación de símbolos (stripping) | `--strip` / `--strip-debug` |
| emisión de artefactos | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Las opciones de la CLI **siempre sobrescriben** al manifiesto para la compilación actual;
los valores de `verum.toml` describen la línea base del proyecto. `[cross_compile]`
es la excepción — según la nota anterior, todavía no llega a la compilación.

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

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core", "std"] }
domain = { allow_imports = ["core", "std", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Esquema completo, cada parámetro, cada preajuste y la pila de precedencia:
**[Referencia → Configuración del linter](/es/docs/reference/lint-configuration)**.

## `[profile]` — ajustes de compilación por tipo de compilación {#profile-per-build-kind-compilation-settings}

Cuatro subtablas, una por cada tipo de compilación: `[profile.dev]`, `[profile.release]`,
`[profile.test]`, `[profile.bench]`. Cada una contiene las mismas diez claves.

```toml
[profile.release]
tier              = "1"          # "0" (intérprete) | "1" (AOT)
verification      = "static"     # none | runtime | static | fast
opt_level         = 3            # 0..3
debug             = false
debug_assertions  = false
overflow_checks   = false
lto               = true
incremental       = false
codegen_units     = 1            # omitir para usar la elección del compilador
cbgr_checks       = "optimized"  # all | optimized | proven | audit-points
```

`tier` se escribe como la cadena `"0"` o `"1"`; `"interpreter"`,
`"interp"`, `"aot"`, `"release"` y `"native"` son alias aceptados.
`verification` está en minúsculas; `cbgr_checks` usa kebab-case, en correspondencia con
[el modelo de referencias de tres niveles](/es/docs/language/cbgr) —
`optimized` permite que el análisis de escape elida lo que pueda demostrar, `proven`
comprueba únicamente lo que no pudo demostrar y `audit-points` restringe las comprobaciones a
puntos de frontera.

Cada clave es opcional y cada subtabla es opcional: un `[profile.release]`
ausente recibe los valores predeterminados del compilador, que son los que
`verum build --release` utiliza actualmente.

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

`verum config show` muestra el valor efectivo de cada indicador después de aplicar
todas las sobrescrituras, de modo que pueda verificar que sus opciones `-Z` y
`verum.toml` producen la configuración esperada.

## Véase también {#see-also}

- **[Paquetes Cog](/es/docs/tooling/cog-packages)** — modelo de distribución.
- **[Sistema de compilación](/es/docs/tooling/build-system)** — cómo el manifiesto
  dirige al compilador.
- **[Comandos de la CLI](/es/docs/reference/cli-commands)** — subcomandos de `verum`
  que consumen estos ajustes.
