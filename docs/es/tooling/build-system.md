---
sidebar_position: 2
title: Sistema de compilación
description: "Documentación de Verum: Sistema de compilación."
locale: "es"
canonicalId: "tooling/build-system"
canonicalSha256: "bce2e3bae02ea545"
slug: "/es/docs/tooling/build-system"
---

# Sistema de compilación {#build-system}

`verum build` ejecuta la canalización completa de compilación (véase
[arquitectura](/es/docs/architecture/compilation-pipeline)) con ejecución incremental
y en paralelo.

## Perfiles {#profiles}

Tres perfiles integrados:

- **`dev`** (predeterminado) — compilación rápida, información de depuración, CBGR activado, `@verify(static)`.
- **`release`** — LLVM -O3, LTO, símbolos eliminados, promoción CBGR agresiva.
- **`bench`** — release + pistas guiadas por perfilado, conserva símbolos de depuración.

Personalícelos en `verum.toml`:

```toml
[profile.release]
optimize = "aggressive"        # none | balanced | aggressive
lto      = "thin"              # off | thin | full
codegen-units = 1              # menos = mejor optimización, compilación más lenta
strip    = true
panic    = "abort"             # abort | unwind
debug    = false
incremental = false            # fuerza compilación limpia en cada cambio

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## Compilación incremental {#incremental-compilation}

Huellas por función basadas en los hashes del código fuente y de las dependencias. Una edición
en `src/lib.vr` invalida únicamente las funciones realmente modificadas y
sus dependientes transitivos aguas abajo. Se almacena en `target/.verum-cache/`.

Recompilación típica tras editar una línea: ~200 ms para un proyecto de 50 K LOC.

## Paralelismo {#parallelism}

- **Inferencia**: en paralelo por módulo mediante `rayon`.
- **Optimización MIR**: en paralelo por función.
- **Generación de código**: en paralelo por unidad de traducción, configurable mediante
  `codegen-units`.
- **Verificación SMT**: en paralelo por obligación, con caché compartida.

`verum build -j 16` establece explícitamente el nivel de paralelismo.

## Compilación cruzada {#cross-compilation}

```bash
verum build --target aarch64-linux-gnu
verum build --target wasm32-wasi
verum build --target aarch64-apple-darwin
```

`--target <triple>` se pasa directamente a LLVM: la CLI no
lo valida contra una lista fija, por lo que puede solicitarse cualquier triple que reconozca
el backend de LLVM. Verificado de extremo a extremo (triple del módulo,
cuerpos de tiempo de ejecución por plataforma y un objeto enlazado sin
símbolos libc indefinidos) para `x86_64-unknown-linux-gnu`,
`aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`,
`aarch64-apple-darwin` y `x86_64-pc-windows-msvc`. Se espera que otros triples —
`wasm32-*`, `riscv64gc-*`, los destinos embebidos — funcionen
mediante el mismo mecanismo, pero aún no se han verificado individualmente.

**`verum` no incluye sysroots, enlazadores cruzados ni SDK de plataforma.**
El enlazado final requiere tener instalada por separado la cadena de herramientas propia del destino:
véase [Instalación → Compilación cruzada de programas Verum](/es/docs/getting-started/installation#cross-compiling-verum-programs)
para conocer qué exige esto y qué hace
y qué no hace actualmente `[cross_compile]` en `verum.toml`.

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
verum build --emit-asm      # → target/*.s     (ensamblador específico del destino)
verum build --emit-llvm     # → target/*.ll    (LLVM IR, legible por humanos)
verum build --emit-bc       # → target/*.bc    (bitcode LLVM, para LTO externo)
verum build --emit-types    # → *.vtyp junto al código fuente (instantánea de tipos restringida)
verum build --emit-vbc      # → target/*.vbc.txt (desensamblado VBC)
verum build --keep-temps    # no borra archivos temporales tras compilar
```

`--emit-types` exporta una instantánea opcional `.vtyp` junto al código fuente de entrada.
Su extractor de código fuente admite un conjunto restringido de anotaciones de tipo explícitas.
Informa un error para contratos que no puede preservar, incluidas las declaraciones genéricas o
dependientes de contexto, los tipos de retorno inferidos y las identidades de declaraciones
importadas. El preludio implícito también es una importación, por lo que los módulos ordinarios que lo
usan aún no son compatibles con este exportador. Un error de exportación no debe tratarse
como una instantánea exitosa. Los archivos VBC de la biblioteca estándar y sus metadatos de comprobación
de tipos utilizan formatos separados.

Se puede pasar cualquier combinación; cada bandera es independiente. Estas sustituyen
al binario de salida cuando se especifican (una compilación que solo emite `--emit-llvm`
se detiene antes de la etapa de generación de código nativo).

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
│   ├── myprog            # ejecutable (o myprog.cog para una biblioteca)
│   ├── myprog.vbc        # bytecode
│   └── deps/             # artefactos de dependencias
├── release/
│   └── myprog            # con LTO, sin símbolos
├── bench/drivers/        # controladores sintetizados por `verum bench --aot`
├── test/                 # binarios por prueba + profraw de cobertura
│   ├── pbt-regressions.json  # base de datos de regresiones PBT
│   └── coverage/
└── .verum-cache/         # huellas incrementales
```

## Espacios de trabajo al estilo `cargo` {#cargo-like-workspace}

```toml
# verum.toml en la raíz del espacio de trabajo
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

Los miembros del espacio de trabajo comparten un archivo de bloqueo; las dependencias comunes comparten versiones.

## Véase también {#see-also}

- **[Paquetes cog](/es/docs/tooling/cog-packages)** — distribución.
- **[Referencia de verum.toml](/es/docs/reference/verum-toml)** — esquema del
  manifiesto.
- **[Arquitectura → canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — qué hace realmente `verum build`.
