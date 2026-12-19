---
sidebar_position: 4
title: Estructura del proyecto
description: "Anatomía de un proyecto Verum: archivos, módulos, visibilidad y espacios de trabajo."
locale: "es"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/es/docs/getting-started/project-structure"
---

# Estructura del proyecto {#project-structure}

Un proyecto en Verum se llama **cog**. Esta página cubre la disposición de
archivos, el manifiesto, el sistema de módulos y cómo encaja todo ello.

## Anatomía de un cog {#anatomy-of-a-cog}

Después de ejecutar `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifiesto del paquete (también acepta Verum.toml)
├── README.md             # generado automáticamente
├── .gitignore            # generado automáticamente
├── src/
│   └── main.vr           # punto de entrada
├── tests/
│   └── main_test.vr      # pruebas de integración
├── benches/              # benchmarks al estilo criterion
└── examples/             # ejemplos ejecutables
```

A medida que el proyecto crece, organizas `src/` en módulos — archivos `.vr` y
directorios con `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # raíz de biblioteca opcional
├── config.vr             # módulo: my_project.config
├── handlers/             # módulo de directorio: my_project.handlers
│   ├── mod.vr            #   la raíz del módulo
│   ├── user.vr           #   submódulo: my_project.handlers.user
│   └── order.vr          #   submódulo: my_project.handlers.order
└── protocols.vr          # módulo: my_project.protocols
```

Subárboles opcionales a nivel de proyecto que el sistema de compilación detecta
automáticamente:

| Directorio    | Propósito                                           |
|---------------|-----------------------------------------------------|
| `tests/`      | Pruebas de integración — un archivo por binario     |
| `benches/`    | Benchmarks al estilo Criterion                      |
| `examples/`   | Ejemplos ejecutables con `verum run --example <name>` |
| `proofs/`     | Paquetes `.verum-cert` exportados (producidos por `@verify(certified)`) |
| `target/`     | Artefactos de compilación (ignorados por git). `debug/`, `release/`, además de `target/smt-cache/` — caché de resultados SMT direccionada por contenido. |
| `verum.lock`  | Archivo de bloqueo de dependencias                  |

Solo son obligatorios tres elementos: `verum.toml`, `src/` y `main.vr` o
`lib.vr` dentro de `src/`.

## `verum.toml` — el manifiesto {#verum-toml-the-manifest}

El manifiesto describe la identidad y las dependencias del cog. El nombre de
archivo canónico es `verum.toml` (en minúsculas — lo que genera `verum new`);
el compilador también acepta la grafía histórica `Verum.toml` por compatibilidad
retroactiva, pero los proyectos nuevos deben usar minúsculas.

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
target       = ""              # "" = host
opt_level    = 0               # 0..3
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
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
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

Esto refleja un `verum.toml` representativo tras `verum new --profile
application`, recortado para facilitar la lectura. El esquema completo abarca
secciones adicionales para `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` y `[verify.modules]`.

Los nueve nombres de `verify_strategy` — `runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` — son
aceptados en `default_strategy`. Consulta
[verificación gradual](/es/docs/verification/gradual-verification) para saber
qué hace cada uno.

Consulta [reference/verum-toml](/es/docs/reference/verum-toml) para ver el
esquema completo y cada campo configurable.

### Perfiles {#profiles}

`[cog].profile` selecciona los ajustes predeterminados de verificación y
compilación del proyecto:

| Perfil         | Estrategia predeterminada | Optimización de compilación | Uso típico                    |
|----------------|---------------------------|-----------------------------|-------------------------------|
| `application`  | `static`                  | `balanced`                  | Servicios, CLIs.              |
| `systems`      | `formal`                  | `aggressive`                | Código de sistemas (SO, red). |
| `research`     | `thorough`                | `balanced`                  | Exploración intensiva en pruebas. |

Sobrescribe cualquier ajuste individual en las secciones `[verify]` / `[build]`.

## El sistema de módulos {#the-module-system}

### Archivos de módulo {#module-files}

El nombre del cog en el manifiesto determina la primera parte de cada ruta de
módulo. Para un cog llamado `my-project`, el compilador registra `src/main.vr`
como `my_project.main` y `src/model.vr` como `my_project.model`. Renombrar el
directorio de trabajo mantiene intactas ambas rutas. Un archivo anidado añade
un segmento por cada directorio. Por ejemplo, `src/handlers/mod.vr` posee
`my_project.handlers`.

Un cog anidado tiene su propio árbol de código fuente. Cuando compilas o
ejecutas un proyecto, el compilador parte del archivo de entrada resuelto y deja
de recopilar módulos hermanos al alcanzar un directorio con su propio
`verum.toml` o `Verum.toml`. Puedes mantener un segundo proyecto allí sin añadir
sus funciones ni su `main` al cog padre.

### Montaje de módulos {#mounting-modules}

Comienza con este manifiesto en un directorio vacío.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

En `src/model.vr`, da acceso a otros módulos de este cog al valor de la lectura.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

En `src/main.vr`, monta la función. El tipo de `reading` proviene de su firma
de retorno, por lo que el llamador puede usar el campo sin montar `Reading`
por separado.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Desde el directorio que contiene el manifiesto, ejecuta `verum check` y luego
`verum run --tier interpret`. El programa imprime `42`. Elimina `public(cog)`
de la declaración del campo y vuelve a comprobar. El compilador informa `E202`
en el acceso al campo porque `value` ahora es privado a `my_project.model`.

### Rutas {#paths}

| Raíz | Significado |
|------|-------------|
| `cog` | El módulo raíz del cog actual |
| `self` | El módulo actual |
| `super` | El módulo padre |

:::note{title="`crate` también se analiza actualmente"}
`crate` se tokeniza igual que `cog`, por lo que `crate.types.User` y
`public(crate)` son aceptados. `cog` es el nombre canónico: es como se denomina
la unidad, lo que imprimen los diagnósticos y lo que especifica la gramática.
Escribe `cog`.
:::

### Visibilidad {#visibility}

La visibilidad pertenece a cada declaración. `public` y `pub` son equivalentes;
una declaración sin marca es privada.

El comprobador de acceso de módulos usa estas reglas cuando un elemento lo
alcanza:

| Modificador | Accesible desde |
|-------------|-----------------|
| `pub` | Cualquier módulo. |
| `pub(cog)` o `pub(crate)` | Módulos dentro del mismo cog. |
| `pub(super)` | Solo el módulo padre inmediato. |
| `pub(in net)` | El módulo nombrado y su subárbol. |
| `private` o sin modificador | Solo el módulo definidor. |
| `internal` o `protected` | Solo el módulo definidor en el comprobador actual. |

`internal` es distinto de `pub(cog)`. `protected` no concede acceso a tipos que
implementan ni a submódulos mediante esta comprobación. La extracción de
exportaciones de código fuente puede rechazar declaraciones restringidas antes
de comprobar su ámbito; la carga de proyectos y el acceso cualificado también
tienen limitaciones. Consulta [Módulos → visibilidad](/es/docs/language/modules#visibility)
antes de depender de un modificador para establecer una frontera de importación.

## Puntos de entrada {#entry-points}

Cuando pasas un archivo fuente a `verum run --tier interpret`, el intérprete
busca `main` en el módulo de ese archivo. Un hermano puede aportar declaraciones
para el programa sin asumir el papel de punto de entrada. Para un módulo normal
sin `main`, el comando informa un error. Los scripts ejecutables aún pueden usar
sentencias de nivel superior.

- **Aplicaciones** (`profile = "application"`): compilan `src/main.vr` a un
  ejecutable. El punto de entrada es `fn main()`, que puede ser `async`.
- **Bibliotecas** (`profile = "systems"` o `"research"`): compilan `src/lib.vr`
  a un cog distribuible.
- **Ambos**: un proyecto puede tener ambos archivos — `verum build` produce
  ambos artefactos.

Un `main.vr` mínimo:

```verum
fn main() {
    print("Hello, World!");
}
```

Un `lib.vr` mínimo:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```


## Pruebas {#tests}

Las pruebas viven en `tests/`. Tres estilos, todos descubiertos automáticamente:

```verum
// tests/arith.vr

// Prueba unitaria simple — pasa si y solo si no entra en pánico.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Prueba basada en propiedades — el arnés elige 100 pares aleatorios (Int, Int)
// y reduce cualquier fallo a un contraejemplo mínimo.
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

Cada archivo se compila como un programa independiente de nivel superior;
comparten las dependencias del proyecto pero se ejecutan por separado. Un
archivo con `fn main()` y sin atributos se trata como una única prueba de
archivo completo (código de salida 0 significa éxito).

Consulta **[Herramientas → Pruebas](/es/docs/tooling/testing)** para la guía
completa, o **[Herramientas → Pruebas basadas en propiedades](/es/docs/tooling/property-testing)**
para ver en profundidad el arnés `@property`.

Ejecuta las pruebas:

```bash
verum test
verum test --filter "addition"             # por nombre
verum test --tier integration              # solo integration/
verum test --tier aot                      # ejecutar la suite en nivel 1
```

## Benchmarks {#benchmarks}

Los benchmarks viven en `benches/`:

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // El contexto es `Benchmark`; `Bencher` es lo que te entrega.
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

Ejecución:

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## Ejemplos {#examples}

Los ejemplos ejecutables viven en `examples/`:

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Cada ejemplo es un programa completo en Verum (tiene su propio `fn main`).

## Espacios de trabajo {#workspaces}

Los espacios de trabajo multi-cog comparten un archivo de bloqueo y un
directorio de destino de compilación:

```
my-workspace/
├── verum.toml                 # raíz del espacio de trabajo
├── Verum.lock                 # bloqueo compartido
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

[workspace.dependencies]
# Versiones compartidas de dependencias
serde = "1.4"
http  = "0.8"
```

Los manifiestos individuales de los miembros pueden heredar:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # heredar del espacio de trabajo
http  = { workspace = true }
```

Consulta [tooling/build-system](/es/docs/tooling/build-system) para la
semántica de compilación de espacios de trabajo y
[tooling/cog-packages](/es/docs/tooling/cog-packages) para publicar paquetes.

## Trabajo en tiempo de compilación — no hay script de compilación {#compile-time-work-there-is-no-build-script}

Verum **no tiene `build.vr`**, y las dos tareas que normalmente hace un script
de compilación se gestionan en código fuente ordinario. Esta es una diferencia
deliberada respecto a Cargo: un script de compilación es un segundo programa, en
un segundo lenguaje de convenciones, cuya salida el comprobador de tipos no
puede ver. Ambos reemplazos siguientes los comprueba el mismo compilador que
comprueba el resto del cog.

**Enlazar una biblioteca nativa** es declarativo — `@ffi` nombra la biblioteca,
`extern` declara sus símbolos y la línea del enlazador se deriva de lo que el
módulo usa realmente:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Leer un recurso en tiempo de compilación** es una función `meta`. Se ejecuta
durante la compilación con el contexto `BuildAssets`, que es de solo lectura —
`load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`,
`asset_dirs` — e informa a través de `CompileDiag`, de modo que un recurso
ausente es un error de compilación en un span concreto en lugar de un mensaje en
stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` no puede escribir ni leer fuera de los límites del proyecto: las
rutas que contienen `..` se rechazan. Una función `meta` que necesita emitir
código devuelve un `TokenStream` — consulta
[meta/overview](/es/docs/language/meta/overview).

## El directorio `target/` {#the-target-directory}

`target/` contiene todos los artefactos de compilación. La disposición:

```
target/
├── debug/              # salida de `verum build`
│   ├── my-project      # binario (o my-project.cog para bibliotecas)
│   └── deps/           # archivos objeto por cog
├── release/            # salida de `verum build --release`
├── doc/                # salida de `verum doc` (documentación HTML)
├── proof-cache/        # memorias del solucionador SMT (aceleran la reverificación)
└── expand/             # salidas de `verum expand` (expansiones de macros)
```

`target/` se puede borrar con seguridad; se regenera desde cero. Conviene
conservar `proof-cache/` — guarda resultados SMT en caché que aceleran las
verificaciones posteriores.

## Patrones de ignorado {#ignore-patterns}

Un `.gitignore` mínimo:

```
target/
Verum.lock              # aplicaciones: confirmar  |  bibliotecas: no confirmar
```

Confirma `Verum.lock` en el repositorio para aplicaciones (compilaciones
reproducibles); déjalo fuera para bibliotecas (los llamadores eligen sus
propias versiones de dependencias).

## `verum.toml` mínimo {#verum-toml-minimum}

El mínimo absoluto son cuatro líneas:

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

¿No hay `src/main.vr`? `verum new hello` genera ambos.

## Siguiente {#next}

- **[Hola, mundo](/es/docs/getting-started/hello-world)** — compila un programa
  en funcionamiento.
- **[Recorrido por el lenguaje](/es/docs/getting-started/tour)** — recorre las
  características del lenguaje en 10 minutos.
- **[tooling/build-system](/es/docs/tooling/build-system)** — cómo funciona
  `verum build`, perfiles y objetivos.
- **[tooling/cog-packages](/es/docs/tooling/cog-packages)** — publicar y
  consumir cogs.
- **[reference/verum-toml](/es/docs/reference/verum-toml)** — cada campo del
  manifiesto.
- **[language/modules](/es/docs/language/modules)** — la historia completa de
  módulos y visibilidad.
