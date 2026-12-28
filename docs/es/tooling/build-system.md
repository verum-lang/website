---
sidebar_position: 2
title: Sistema de compilación
description: "Documentación de Verum: Sistema de compilación."
locale: "es"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/es/docs/tooling/build-system"
---

# Sistema de compilación {#build-system}

`verum build` ejecuta la canalización completa de compilación (véase
[arquitectura](/es/docs/architecture/compilation-pipeline)) con ejecución incremental
y en paralelo.

## Inicio rápido {#quick-start}

Verifique un módulo independiente mínimo con constantes en tiempo de compilación (`const`)
y metadatos de origen (`@file()`) tanto con `verum run --interp` como con `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Perfiles {#profiles}

Tres perfiles integrados:

- **`dev`** (predeterminado) — compilación rápida, información de depuración, CBGR activado, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (por defecto), LTO opcional (`--lto` / `[linker].lto`), CBGR promovido por análisis de escape (`--cbgr` / `[cbgr]`).
- **`bench`** — optimizaciones de release conservando símbolos de depuración para perfilado.

### Comparación de perfiles {#profile-comparison}

| Perfil | Invocación | Optimizaciones | Información de depuración | Valores predeterminados de CBGR y verificación |
|---|---|---|---|---|
| `dev` | `verum build` | Compilación rápida (`opt_level = 0`) | Activada | Comprobaciones CBGR completas, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (por defecto) + `--lto` / `[linker].lto` | Desactivada | CBGR promovido por análisis de escape |
| `bench` | `verum bench` | `-O3` | Activada (para perfiladores) | Optimizaciones de release con tablas de símbolos |

Incluso con `opt_level = 0`, `verum build --release` usa `[profile.release.linker]` y escribe el ejecutable en `target/release/`. El perfil `dev` usa `[profile.dev.linker]` y `target/debug/`.

Para consultar el esquema completo del manifiesto (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), véase la **[referencia de `verum.toml`](/es/docs/reference/verum-toml)**.

Personalícelos en `verum.toml` (campos de `[profile.<name>]` de `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # fuerza compilación limpia en cada cambio

[profile.release.linker]
lto           = "thin"         # none | thin | fat (control activo de LTO)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` también analiza `lto`, `codegen_units` y `cbgr_checks` por
compatibilidad con el manifiesto, aunque esas tres claves de nivel de perfil aún no están conectadas
a `NewCompilerOptions` — configure LTO con `--lto` o `[linker].lto` /
`[profile.release.linker].lto`, y el modo CBGR con `--cbgr` o `[cbgr]`.

## Compilación incremental {#incremental-compilation}

Las cachés de compilación residen en directorios dedicados bajo `target/` y
`.verum/`:

- `target/.verum-cache/core/` — caché del archivo precompilado del núcleo de la biblioteca estándar.
- `target/.verum-check-cache/v1.bin` — caché de comprobación incremental basada en
  resúmenes criptográficos del código fuente y las dependencias.
- `target/aot-object-cache/` — archivos objeto AOT en caché.
- `.verum/verify-cache` — veredictos de verificación SMT en caché.

Véase **[Arquitectura → compilación incremental](/es/docs/architecture/incremental-compilation)**
para las reglas exactas de invalidación.

## Paralelismo {#parallelism}

- **Inferencia**: en paralelo por módulo mediante `rayon`.
- **Generación de código VBC y LLVM**: reducción paralela y pasadas del backend de LLVM entre
  módulos/funciones.
- **Verificación SMT**: en paralelo por obligación, con caché compartida.

`verum build -j 16` establece explícitamente el nivel de paralelismo.

## Compilación cruzada {#cross-compilation}

`--target <triple>` selecciona el destino de la generación de código y tiene prioridad sobre `[llvm].target_triple` en `Verum.toml`. El ajuste `[linker].target` por sí solo no cambia el destino de la generación de código. Por defecto se usa la plataforma anfitriona. Para crear un ejecutable también se necesita un enlazador compatible. Si quieres inspeccionar el código o usar el enlazador del fabricante de la placa, detén la compilación antes del enlace.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Para enlazar una imagen de firmware ELF estática con `verum build --target thumbv7em-none-eabi`, especifica ambos archivos de la placa en `Verum.toml`. Las rutas relativas parten del directorio del manifiesto.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` define el mapa de memoria. El objeto reubicable `startup.o` debe corresponder al destino, exportar el controlador de reinicio y referenciar `verum_main` desde una sección ejecutable. Indica el controlador en `entry_point` o usa `ENTRY(Reset_Handler)` en el script. En Thumb, el bit 0 de la dirección de entrada debe valer 1.

Usa el enlazador ELF LLD integrado y elimina la variable de entorno `VERUM_USE_SYSTEM_LINKER`. Omite las bibliotecas, las rutas de búsqueda, las exportaciones, `extra_flags`, LTO durante el enlace y `--strip`. El enlace comprueba la estructura ELF. Prueba el arranque y la inicialización de la memoria en la placa.

[Instalación → Compilación cruzada de programas Verum](/es/docs/getting-started/installation#cross-compiling-verum-programs)

## Scripts de compilación — no existen, a propósito {#build-scripts-there-are-none-on-purpose}

Verum no tiene `build.vr` ni fase de scripts de compilación. Un script de compilación
es un segundo programa que el comprobador de tipos no puede ver, comunicándose con
la compilación mediante convenciones de stdout; las dos tareas para las que suele
usarse aquí son construcciones de lenguaje de primera clase.

**Las bibliotecas nativas** se declaran donde se utilizan, y la línea de
enlazado se deduce de la declaración:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**La lectura de recursos y la generación de código en tiempo de compilación** son funciones
`meta`, que se ejecutan durante la compilación y reciben comprobación de tipos como
cualquier otra función. `BuildAssets` es de solo lectura y está confinado al
directorio del proyecto; `CompileDiag` convierte una entrada faltante en un diagnóstico
real en lugar de un proceso fallido:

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

Véase [meta/staging](/es/docs/language/meta/staging) para saber cuándo se ejecuta una
función `meta`, y [meta/token-api](/es/docs/language/meta/token-api)
para generar código en lugar de leer datos.

## Características {#features}

Banderas de características al estilo Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Enlazado {#linking}

Las banderas de la CLI cubren los casos habituales; la sección `[linker]` del manifiesto
cubre las anulaciones por plataforma.

**Conmutadores rápidos** (correspondencia 1 a 1 con banderas de la CLI):

```bash
verum build --lto thin            # optimización en tiempo de enlazado
verum build --lto full            # máxima ganancia, enlazado más lento
verum build --static-link         # solicita enlazado estático; inspeccionar la salida
verum build --strip               # elimina todos los símbolos
verum build --strip-debug         # elimina solo info de depuración, conserva nombres
```

**Sección del manifiesto**:

```toml
[linker]
# Valores predeterminados globales
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Anulaciones por plataforma — se fusionan con los valores globales en el
# destino correspondiente.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Las bibliotecas externas solicitadas explícitamente siguen siendo dependencias del programa.
Ni `--static-link` ni la inclusión estática de una biblioteca externa demuestran
[conformidad sin libc](/es/docs/architecture/no-libc-architecture).

Anulaciones con alcance de perfil (las mejoras de producción solo se aplican en `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Precedencia para una compilación dada: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Emisión de artefactos intermedios {#emitting-intermediate-artefacts}

Cuando necesite inspeccionar paso a paso la salida del compilador:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, legible por humanos)
verum build --emit-bc       # → *.bc    (bitcode LLVM, para LTO externo)
verum build --emit-types    # → *.vtyp junto al código fuente (instantánea de tipos restringida)
verum build --emit-vbc      # → *.vbc.txt (desensamblado VBC)
verum build --keep-temps    # no borra archivos temporales tras compilar
```

Sin `-o` ni `--output`, se genera el archivo `.o` o `.s` junto al archivo fuente individual. En los proyectos, `--emit-obj` genera `target/debug/<cog>.o` o `target/release/<cog>.o` y `--emit-asm` crea `src.s` junto al directorio `src/`.

`--emit-obj` y `--emit-asm` detienen la compilación antes del enlace. Usa `--emit-obj` por separado de `--emit-asm`, `--emit-llvm`, `--emit-bc` y `--emit-vbc`. Con `--emit-llvm` o `--emit-bc` la compilación puede continuar hasta el enlace.

`--emit-types` exporta una instantánea opcional `.vtyp` junto al código fuente de entrada.
Su extractor de código fuente admite un conjunto restringido de anotaciones de tipo explícitas.
Informa un error para contratos que no puede preservar, incluidas las declaraciones genéricas o
dependientes de contexto, los tipos de retorno inferidos y las identidades de declaraciones
importadas. El preludio implícito también es una importación, por lo que los módulos ordinarios que lo
usan aún no son compatibles con este exportador. Un error de exportación no debe tratarse
como una instantánea exitosa. Los archivos VBC de la biblioteca estándar y sus metadatos de comprobación
de tipos utilizan formatos separados.

## La degradación es un error de compilación {#degradation-is-a-build-error}

Cuando el compilador no puede completar un trabajo correctamente se detiene, en lugar de
producir algo que enlace y luego se comporte de manera anómala. Dos ejemplos:
una monomorfización que falla deja los sitios de llamada genéricos resolviendo hacia el
cuerpo borrado, y una colisión de firmas deja una función declarada
sin su cuerpo — el binario enlaza, la llamada encuentra basura. Ambos hacen fallar
la compilación, y el mensaje nombra el sitio.

Si necesita el comportamiento permisivo anterior — al hacer bisección de un cambio aguas
arriba o al publicar una compilación donde un punto degradado se comprende
y es aceptable — solicítelo explícitamente:

```bash
verum build --lenient          # los sitios degradados advierten en lugar de fallar
```

La bandera aplica a todo el proceso y es deliberada: prefiera corregir el
sitio reportado y reserve `--lenient` para el caso en que haya decidido que la
degradación es aceptable por esta vez.

## Salida {#output}

```
target/
├── debug/
│   ├── myprog                     # ejecutable
│   └── deps/                      # artefactos de dependencias
├── release/
│   └── myprog                     # binario nativo optimizado
├── bench/drivers/                 # controladores sintetizados por `verum bench --aot`
├── test/
│   └── pbt-regressions.json       # base de datos de regresiones PBT
├── aot-object-cache/              # caché de archivos objeto AOT
├── .verum-cache/core/             # caché precompilada del núcleo de la biblioteca estándar
└── .verum-check-cache/v1.bin      # caché de comprobación incremental
```

`verum test --coverage` recopila contadores de ramas y líneas en memoria mediante
`__verum_coverage_counters` en lugar de emitir archivos LLVM `.profraw` / `.profdata`
en `target/test/coverage/`.

## Espacios de trabajo al estilo `cargo` {#cargo-like-workspace}

```toml
# verum.toml en la raíz del espacio de trabajo
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) lee actualmente `members` y `exclude`.
Claves como `default-members` y `[workspace.dependencies]` aún no están conectadas
en `Config::load`. Los miembros del espacio de trabajo comparten un archivo de bloqueo.

## Véase también {#see-also}

- **[Paquetes cog](/es/docs/tooling/cog-packages)** — distribución.
- **[Referencia de verum.toml](/es/docs/reference/verum-toml)** — esquema del
  manifiesto.
- **[Arquitectura → canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — qué hace realmente `verum build`.
