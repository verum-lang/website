---
sidebar_position: 6
title: Estructura del proyecto
description: "Anatomía de un proyecto Verum: archivos, módulos, visibilidad y espacios de trabajo."
locale: "es"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/es/docs/getting-started/project-structure"
---

# Estructura del proyecto {#project-structure}

Un proyecto Verum se denomina **cog**. Esta página cubre la disposición, el
manifiesto, el sistema de módulos y cómo encaja todo ello.

## Anatomía de un cog {#anatomy-of-a-cog}

Después de `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifiesto del paquete (también acepta Verum.toml)
├── README.md             # generado inicialmente
├── .gitignore            # generado inicialmente
├── src/
│   └── main.vr           # punto de entrada
├── tests/
│   └── main_test.vr      # pruebas de integración
├── benches/              # benchmarks integrados (verum bench)
└── examples/             # ejemplos ejecutables
```

A medida que el proyecto crece, organiza `src/` en módulos — archivos `.vr`
y directorios con `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # raíz de biblioteca opcional
├── config.vr             # módulo: my_project.config
├── handlers/             # módulo de directorio: my_project.handlers
│   ├── mod.vr            #   raíz del módulo
│   ├── user.vr           #   submódulo: my_project.handlers.user
│   └── order.vr          #   submódulo: my_project.handlers.order
└── protocols.vr          # módulo: my_project.protocols
```

Subárboles opcionales a nivel de proyecto que el sistema de compilación detecta:

| Directorio    | Propósito                                           |
|---------------|-----------------------------------------------------|
| `tests/`      | Pruebas de integración — un archivo por binario     |
| `benches/`    | Benchmarks estadísticos integrados ejecutables con `verum bench` |
| `examples/`   | Ejemplos ejecutables mediante `verum run examples/<name>.vr` |
| `proofs/`     | Directorio opcional para certificados de teoremas (`verum elaborate-proof` usa por defecto `<source-dir>/elaborated/*.vproof`; sobrescriba con `--output-dir`; la exportación general a proyectos externos no está disponible) |
| `target/`     | Artefactos de compilación (ignorados por Git): `debug/`, `release/`, `doc/`, además de `target/.verum_cache/closure-hashes/` cuando se usa `--closure-cache`. La caché de verificación predeterminada reside en `.verum/verify-cache` (configurable mediante `[verify].cache_dir`). |
| `verum.lock`  | Archivo de bloqueo de dependencias (también se reconoce `Verum.lock` con mayúscula inicial) |

Solo se requieren tres elementos: `verum.toml`, `src/` y `main.vr` o
`lib.vr` dentro de `src/`.

## `verum.toml` — el manifiesto {#verum-toml-the-manifest}

El manifiesto describe la identidad y las dependencias del cog. La CLI
busca primero `Verum.toml` y recurre a `verum.toml` (que
`verum new` genera actualmente). Mantenga un único manifiesto por proyecto.

:::info{title="Biblioteca estándar core frente a dependencias externas"}
`core` (la biblioteca estándar de Verum) viene precompilada e incluida dentro de la cadena de herramientas `verum`: puede usar `mount core.*` sin descargar paquetes externos. Plantillas como `verum new` pueden seguir registrando `stdlib = "0.1"` en `[dependencies]` como marcador de compatibilidad, mientras que los cogs de terceros se resuelven mediante versiones del registro, entradas `path` locales o coordenadas `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` y `windows_subsystem` están activos en la generación de código;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` y `panic`
# están proyectados a futuro (controles activos: [llvm].target_triple / --target,
# [profile.*] y [linker].lto).
target       = "native"        # "native" = máquina anfitriona
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = número de CPUs
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Esto refleja un `verum.toml` representativo tras ejecutar `verum new --profile
application`, abreviado para facilitar la lectura. El esquema completo abarca
secciones adicionales para `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`
y `[verify.modules]`.

`[verify].default_strategy` acepta los nueve valores `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` y
`synthesize` (cualquier otro valor falla la validación del manifiesto).
`[profile.*].verification` acepta `none`, esas mismas nueve estrategias
y las grafías en minúsculas sin guiones bajos `complexitytyped`,
`coherentstatic`, `coherentruntime` y `coherent` (no existe el nivel de
perfil `assume`). Las trece estrategias —incluidas las grafías con guion bajo
`complexity_typed`, `coherent_static`, `coherent_runtime` y `coherent`—
junto con la vía de escape auditada `assume` están disponibles en los
atributos a nivel de código fuente `@verify(...)` / `@assume(...)`.
(Para la política de CBGR, `[runtime].cbgr_mode` acepta `managed`,
`checked`, `mixed` o `unsafe`, mientras que `[profile.*].cbgr_checks`
acepta `all`, `optimized`, `proven` o `audit-points`.) Consulte
[verificación gradual](/es/docs/verification/gradual-verification) para
conocer qué hace cada estrategia.

Consulte [reference/verum-toml](/es/docs/reference/verum-toml) para ver el
esquema completo y cada campo configurable.

### Perfiles {#profiles}

`[language].profile` selecciona las capacidades predeterminadas del lenguaje y
la configuración de verificación del proyecto:

| Perfil | Bloques `unsafe` | Verificación predeterminada (`dev` / `release`) | Uso típico |
|--------|------------------|--------------------------------------------------|------------|
| `application` (predeterminado) | No permitidos | `runtime` / `runtime` | Servicios, CLIs, APIs web (seguros por defecto). |
| `systems` | Permitidos | `runtime` / `runtime` | Asignadores, controladores, FFI, código de SO y bajo nivel. |
| `research` | No permitidos | `formal` / `certified` | Tipos dependientes, pruebas formales, trabajo intensivo con SMT. |

Anule cualquier ajuste individual en `[verify]`, `[safety]`, `[llvm]`,
`[linker]` o `[profile.*]`.

## El sistema de módulos {#the-module-system}

### Archivos de módulo {#module-files}

El nombre del cog en el manifiesto determina la primera parte de cada ruta de módulo.
Para un cog llamado `my-project`, el compilador registra `src/main.vr` como
`my_project.main` y `src/model.vr` como `my_project.model`. Renombrar el
directorio de trabajo deja ambas rutas intactas. Un archivo anidado añade un segmento por
cada directorio. Por ejemplo, `src/handlers/mod.vr` posee `my_project.handlers`.

Un cog anidado tiene su propio árbol de fuentes. Al compilar o ejecutar un proyecto,
el compilador comienza desde el archivo de entrada resuelto y deja de recopilar
módulos hermanos cuando alcanza un directorio con su propio `verum.toml` o
`Verum.toml`. Puede mantener allí un segundo proyecto sin añadir sus
funciones ni su `main` al cog padre.

### Montaje de módulos {#mounting-modules}

Comience con este manifiesto en un directorio vacío.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

En `src/model.vr`, dé acceso a otros módulos de este cog al valor de la lectura.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

En `src/main.vr`, monte la función. El tipo de `reading` proviene de su
firma de retorno, por lo que el llamador puede usar el campo sin montar `Reading`
por separado.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Desde el directorio que contiene el manifiesto, ejecute `verum check` y luego
`verum run --tier interpret`. El programa imprime `42`. Elimine `public(cog)`
de la declaración del campo y vuelva a comprobar. El compilador informa `E202` en
el acceso al campo porque `value` ahora es privado a `my_project.model`.

### Rutas {#paths}

| Raíz | Significado |
|------|-------------|
| `cog` | El módulo raíz del cog actual |
| `self` | El módulo actual |
| `super` | El módulo padre |

:::note{title="crate también se analiza actualmente"}
`crate` se tokeniza en el mismo token que `cog`, por lo que se aceptan
`crate.types.User` y `public(crate)`. `cog` es el nombre canónico: así se
denomina la unidad, es lo que muestran los diagnósticos y lo que especifica la
gramática. Escriba `cog`.
:::

### Visibilidad {#visibility}

La visibilidad pertenece a cada declaración. `public` es la palabra clave
canónica (`pub` se acepta como sinónimo); una declaración sin marcador es
privada.

El comprobador de acceso de módulos aplica estas reglas cuando un elemento llega hasta él:

| Modificador | Accesible desde |
|-------------|-----------------|
| `public` | Cualquier módulo. |
| `public(cog)` | Módulos del mismo cog. |
| `public(super)` | Únicamente el módulo padre inmediato. |
| `public(in net)` | El módulo nombrado y su subárbol. |
| `private` o sin modificador | Únicamente el módulo donde se define. |
| `internal` o `protected` | Únicamente el módulo donde se define en el comprobador actual. |

`internal` es distinto de `public(cog)`. `protected` no concede acceso a
tipos que implementan ni a submódulos mediante esta comprobación. La extracción de exportaciones de código fuente
puede rechazar declaraciones restringidas antes de comprobar su alcance; la carga de proyectos
y el acceso cualificado también tienen limitaciones. Consulte
[Módulos → visibilidad](/es/docs/language/modules#visibility) antes de depender de un
modificador para establecer una frontera de importación.

## Puntos de entrada {#entry-points}

Cuando pasa un archivo fuente a `verum run --tier interpret`, el
intérprete busca `main` en el módulo de ese archivo. Un hermano puede
aportar declaraciones para el programa sin asumir su punto de
entrada. Para un módulo normal sin `main`, el comando informa
un error. Los scripts ejecutables aún pueden usar sentencias de nivel superior.

- **Binarios** (`verum new my-app`, predeterminado `--template binary`):
  compila `src/main.vr` en un ejecutable. El punto de entrada es `fn main()`,
  que puede ser `async`.
- **Bibliotecas** (`verum new my-lib --lib` o `--template library`):
  compila `src/lib.vr` en un cog reutilizable.
- **Ambos**: un cog puede contener tanto `src/main.vr` como `src/lib.vr`.
- **Perfil del lenguaje** (`[language].profile`: `application`, `systems`
  o `research`) es ortogonal a la disposición de binario frente a biblioteca.

Un `main.vr` mínimo:

```verum
fn main() {
    print("Hello, World!");
}
```

Un `lib.vr` mínimo:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Pruebas {#tests}

Las pruebas residen en `tests/`. Tres estilos, todos descubiertos automáticamente:

```verum
// tests/arith.vr

// Prueba unitaria simple — pasa si y solo si no hay pánico.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Prueba basada en propiedades — el arnés genera 256 entradas List<Int> aleatorias
// de forma predeterminada y reduce cualquier fallo a un contraejemplo mínimo.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Prueba parametrizada basada en tabla — se expande en add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Cada archivo se compila como un programa de nivel superior independiente; comparten las
dependencias del proyecto pero se ejecutan de forma autónoma. Un archivo con `fn main()`
y sin atributos se trata como una única prueba de archivo completo (código de salida 0 significa éxito).

Consulte **[Herramientas → Pruebas](/es/docs/tooling/testing)** para ver la guía completa,
o **[Herramientas → Pruebas basadas en propiedades](/es/docs/tooling/property-testing)**
para profundizar en el arnés `@property`.

Ejecutar las pruebas:

```bash
verum test
verum test --filter "addition"             # coincidencia de subcadena por nombre
verum test --interp                        # intérprete de Nivel 0 (--tier interpret)
verum test --aot                           # AOT nativo de Nivel 1 (--tier aot, predeterminado)
```

## Benchmarks {#benchmarks}

Verum incluye un arnés integrado de benchmarking estadístico (`verum bench`)
con presupuestos de calentamiento, muestreo adaptativo, notificación de valores atípicos y líneas base
guardadas. Los benchmarks residen en `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` descubre funciones `@bench` sin argumentos y las cronometra
directamente (en proceso en el Nivel 0 con `--interp`, o mediante un binario
controlador sintetizado en AOT de Nivel 1 de forma predeterminada).

Ejecutar:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Nivel 0 en proceso (--tier interpret)
```

## Ejemplos {#examples}

Los ejemplos ejecutables residen en `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Cada ejemplo es un programa Verum completo (tiene su propia función `fn main`).

## Espacios de trabajo {#workspaces}

Los espacios de trabajo multi-cog comparten un archivo de bloqueo y un directorio de compilación:

```
my-workspace/
├── verum.toml                 # raíz del espacio de trabajo
├── verum.lock                 # bloqueo compartido (también se reconoce Verum.lock)
├── target/                    # destino de compilación compartido
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifiesto del espacio de trabajo:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Los manifiestos de miembros individuales referencian cogs hermanos locales mediante `path` y
declaran las versiones externas explícitamente:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Consulte [tooling/build-system](/es/docs/tooling/build-system) para conocer la semántica
de compilación de espacios de trabajo y [tooling/cog-packages](/es/docs/tooling/cog-packages)
para la publicación.

## Trabajo en tiempo de compilación — no hay script de compilación {#compile-time-work-there-is-no-build-script}

Verum **no tiene `build.vr`**, y las dos tareas que normalmente realiza un script de compilación
se resuelven en código fuente ordinario. Esta es una
diferencia deliberada respecto a Cargo: un script de compilación es un segundo
programa, en un segundo lenguaje de convenciones, cuya salida el
comprobador de tipos no puede ver. Ambos reemplazos a continuación son comprobados por
el mismo compilador que comprueba el resto del cog.

**Enlazar una biblioteca nativa** es declarativo — `@ffi` nombra la
biblioteca, `extern` declara sus símbolos y la línea del enlazador se
deriva de lo que el módulo usa realmente:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Leer un recurso en tiempo de compilación** es una función `meta`. Se ejecuta
durante la compilación con el contexto `BuildAssets`, que es
de solo lectura — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — e informa a través de `CompileDiag`,
de modo que un recurso faltante es un error de compilación en un tramo de código (`span`) en lugar de un
mensaje en `stderr`:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` no puede escribir y no puede leer fuera de los límites del
proyecto: las rutas que contienen `..` se rechazan. Una función `meta` que
necesite emitir código devuelve un `TokenStream` — consulte
[meta/overview](/es/docs/language/meta/overview).

## El directorio `target/` {#the-target-directory}

`target/` almacena todos los artefactos de compilación. La disposición:

```
target/
├── debug/                      # salida de `verum build`
│   ├── my-project              # binario compilado (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # archivos objeto por cog
├── release/                    # salida de `verum build --release`
├── cog-vbca/                   # archivos de `verum cog precompile` (`.vbca`)
├── doc/                        # salida de `verum doc` (documentación HTML)
└── .verum_cache/
    └── closure-hashes/         # caché incremental de `verum verify --closure-cache`
```

`target/` se puede eliminar con seguridad; se regenera desde cero. La caché
de verificación predeterminada en disco reside fuera de `target/` en
`.verum/verify-cache` (configurable mediante `[verify].cache_dir`) —
conservarla acelera las verificaciones posteriores.

## Patrones ignorados {#ignore-patterns}

Un `.gitignore` mínimo:

```
target/
verum.lock              # aplicaciones: confirmar en Git  |  bibliotecas: no confirmar en Git
```

Confirme `verum.lock` (o `Verum.lock`) para las aplicaciones a fin de mantener compilaciones
reproducibles; omítalo en las bibliotecas para que los consumidores resuelvan sus propias
versiones de dependencias. La CLI busca primero `Verum.lock` y recurre a
`verum.lock`.

## `verum.toml` mínimo {#verum-toml-minimum}

El manifiesto mínimo del proyecto declara la identidad del cog y el perfil del
lenguaje:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

¿No hay `src/main.vr`? `verum new hello` genera ambos.

## Siguiente {#next}

- **[Hola, Mundo](/es/docs/getting-started/hello-world)** — compile un
  programa ejecutable.
- **[Recorrido por el lenguaje](/es/docs/getting-started/tour)** — recorra las
  características del lenguaje en 10 minutos.
- **[tooling/build-system](/es/docs/tooling/build-system)** — cómo
  funciona `verum build`, perfiles y destinos.
- **[tooling/cog-packages](/es/docs/tooling/cog-packages)** — publicación
  y consumo de cogs.
- **[reference/verum-toml](/es/docs/reference/verum-toml)** — cada
  campo del manifiesto.
- **[language/modules](/es/docs/language/modules)** — la historia completa
  de módulos y visibilidad.
