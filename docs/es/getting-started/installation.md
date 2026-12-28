---
sidebar_position: 1
title: Instalación
description: "Consulta la disponibilidad de la versión estable, instala una compilación dev para Linux, macOS o Windows o compila Verum desde el código fuente."
locale: "es"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/es/docs/getting-started/installation"
---

# Instalación {#installation}

Verum se distribuye como un **único binario** —`verum`— que contiene el
compilador, el intérprete de bytecode, el backend AOT de LLVM, el servidor
LSP, Studio, el formateador y el ejecutor de pruebas.

## Versión estable {#stable-downloads}

Todavía no hay descargas verificadas de una versión estable en esta página. Puedes instalar una [compilación dev](#quick-install-30-seconds) o [compilar desde el código fuente](#build-from-source).

## Descargar una versión de desarrollo {#quick-install-30-seconds}

Abre la [versión dev](https://github.com/verum-lang/verum/releases/tag/dev). Consulta la [tabla de plataformas](#supported-platforms) y elige el paquete para el equipo donde ejecutarás Verum. Descarga el paquete y su archivo con el sufijo `.sha256` en una carpeta vacía. Conserva los nombres originales.

Sigue las instrucciones de verificación para [Linux](#linux-x8664), [macOS](#macos-apple-silicon) o [Windows](#windows-x64). Los mismos comandos sirven para las [versiones estables](#stable-downloads).

La compilación `dev` se programa a diario a las 06:00 UTC y también puede iniciarse manualmente. Si falla para una plataforma, puede faltar su paquete. Los archivos de esta etiqueta cambian. Para reproducir una instalación, elige una [versión fija](#versioned-releases-once-tagged).

:::tip{title="Verifica tu instalación en 30 segundos"}
Una vez que hayas extraído o compilado `verum`, ejecuta estos tres comandos para confirmar que la cadena de herramientas, el solucionador SMT integrado y el intérprete están listos:

```bash
verum --version              # confirma la versión activa del binario
verum doctor                 # comprueba la cadena de herramientas, el archivo stdlib y el estado del entorno
verum run --interp hello.vr  # ejecuta un script mínimo (consulta Hola mundo)
```

Usa `verum doctor --strict` en CI para fallar ante advertencias, o `verum doctor --json` para obtener salida legible por máquina.
:::

## Plataformas compatibles {#supported-platforms}

En Linux, ejecuta `uname -m`. Elige `x86_64` para x64 y `aarch64` para ARM64. En macOS, consulta el chip o el procesador en **Acerca de este Mac**. En Windows, consulta el tipo de sistema en **Configuración → Sistema → Acerca de**. La compatibilidad con Windows ARM64 es experimental.

| Plataforma | Triple de destino | Compilación dev |
|------------|-------------------|-----------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Diaria |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Diaria |
| macOS Apple Silicon | `aarch64-apple-darwin` | Diaria |
| macOS Intel | `x86_64-apple-darwin` | Diaria |
| Windows x64 | `x86_64-pc-windows-msvc` | Diaria |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Experimental |
| Linux musl / otros | — | Compilar desde el código fuente |

Cualquier plataforma fuera de esta matriz requiere una
[compilación desde el código fuente](#build-from-source).

### Con qué enlaza el propio binario `verum` {#what-the-verum-binary-itself-links-against}

La **CLI de host `verum` y su intérprete pueden usar libc y bibliotecas
base del sistema**. El requisito de despliegue es que la herramienta
descargada se ejecute en una instalación limpia de su sistema operativo
compatible documentado, sin bibliotecas de terceros instaladas por
separado. El contrato estricto sin libc se aplica a los
[programas AOT generados](#what-programs-compiled-by-verum-build-link-against).

El [flujo de trabajo reutilizable de compilación de binarios](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
usa objetivos de host GNU/Linux y MSVC/Windows ordinarios de Rust. No
establece una versión mínima universal de glibc ni demuestra
portabilidad en sistemas limpios. Las dependencias deben comprobarse
sobre el artefacto exacto:

| Plataforma | Comprobación de compatibilidad de la CLI |
|------------|------------------------------------------|
| Linux | Comparar el intérprete ELF, las bibliotecas `NEEDED` y las versiones de símbolos (`readelf -l`, `readelf -d`, `readelf --version-info`) con la línea base de la distribución compatible. |
| macOS | Comprobar las importaciones de `otool -L` y el objetivo de despliegue. Se pueden usar bibliotecas del sistema; no se deben requerir rutas externas de Homebrew en una instalación limpia. |
| Windows | Comprobar las importaciones PE (`dumpbin /imports`) frente a la línea base de Windows compatible. Se permite el uso del CRT para la CLI, pero debe verificarse la disponibilidad de cada componente de ejecución importado. |

Los hallazgos de dependencias específicos de cada lanzamiento pertenecen al
[informe de inspección de artefactos](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
que identifica las descargas inspeccionadas. Los artefactos continuos
pueden cambiar; comprueba el binario exacto que vas a distribuir. Un
ejecutable empaquetado por sí solo no demuestra compatibilidad con un
sistema operativo limpio.

Las importaciones absolutas de Homebrew incumplen el requisito de macOS
limpio. En Linux, compara las versiones de símbolos glibc requeridas y
otras bibliotecas compartidas con la distribución objetivo. En Windows,
verifica la disponibilidad del CRT en la línea base compatible; exigir la
instalación de un paquete redistribuible separado incumple el requisito
de despliegue.

Las compilaciones desde el código fuente requieren las herramientas de
host enumeradas [más abajo](#build-from-source); esas herramientas de
compilación no son un requisito de ejecución para el usuario final. La
[página de arquitectura](/es/docs/architecture/no-libc-architecture)
separa las comprobaciones de compatibilidad de la CLI de las
comprobaciones estrictas sobre los programas AOT generados.

El backend SMT viene incluido en el propio binario y se enruta mediante
perfiles de capacidad ([enrutamiento SMT](/es/docs/verification/smt-routing));
no se requiere instalar ningún solucionador aparte para los flujos de
trabajo predeterminados. Instala los demostradores externos seleccionados
cuando ejecutes `verum audit --external-prover-replay`. Su selección
predeterminada es Lean 4, Coq / Rocq e Isabelle/HOL.
[Verificación con demostradores externos](/es/docs/architecture/external-prover-verification)

### Con qué enlazan los programas compilados por `verum build` {#what-programs-compiled-by-verum-build-link-against}

Los programas AOT generados deben obedecer estos límites estrictos de
tiempo de ejecución:

| Objetivo | Límite de tiempo de ejecución requerido | Punto de entrada |
|----------|-----------------------------------------|------------------|
| Linux | Llamadas al sistema directas del kernel, sin libc | `_start` |
| macOS | `libSystem.B.dylib`; los frameworks de GPU usados explícitamente añaden dependencias | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, sin MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Llamadas al sistema directas del kernel, sin libc | `_start` |
| Embebido / bare-metal | Sin tiempo de ejecución del SO | Definido por la placa (`ENTRY` del script de enlace o `[linker].entry_point`) |
| WASM-WASI | Importaciones del host WASI | `_start` |

`NoLibcConfig` describe la configuración del enlazador nativo, pero
algunos enlaces mediante el controlador del compilador aún pueden usar
bibliotecas predeterminadas, y las rutas terminales conservan trabajo de
migración específico por objetivo. La impresión numérica ordinaria usa
un formateador propio y un escritor común consciente del objetivo;
las comprobaciones focalizadas sobre código generado no certifican cada
ruta de ejecución ni cada binario publicado. Por lo tanto, seleccionar
AOT o `--static-link` no demuestra conformidad sin libc. Audita la salida
real mediante el [procedimiento de verificación](/es/docs/architecture/no-libc-architecture#5-verification-procedure).
Una afirmación de ELF estático exige inspeccionar el ELF producido, no
extrapolar a partir de un triple de destino o de una compilación exitosa.

## Verificar y extraer el paquete {#dev-builds-rolling-release}

Abre una terminal en la carpeta con los dos archivos y ejecuta el bloque para tu sistema. Los comandos comprueban el SHA-256 y el nombre del archivo, lo extraen en una carpeta nueva `verum-bin` y ejecutan esa copia directamente. Así evitas comprobar por accidente una copia anterior de `PATH`.

Si la suma no coincide, detente. Descarga de nuevo ambos archivos de la misma versión. La coincidencia confirma la integridad del archivo. Por sí sola no demuestra quién lo publicó.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Configurar PATH y actualizar Verum {#staying-current}

En una versión estable, `--version` muestra la etiqueta sin la `v` inicial, por ejemplo `verum X.Y.Z`. Para ejecutar `verum` desde cualquier carpeta, añade la ruta absoluta de `verum-bin` a `PATH` y abre otra terminal.

Ejecuta `command -v verum` en Linux o macOS, o `Get-Command verum -All` en PowerShell. Si aparece otra copia en primer lugar, corrige el orden de los directorios en `PATH` y vuelve a ejecutar `verum --version`.

Para actualizar, repite la comprobación en una carpeta nueva. Cambia `PATH` después de confirmar que la nueva versión funciona.

## Compilar desde el código fuente {#build-from-source}

Esta ruta compila la cadena de herramientas por tu cuenta. Úsala para
plataformas fuera de la [matriz precompilada](#supported-platforms), para
tener una referencia estable fijada o para modificar el compilador. El
compilador de Verum está escrito en el lenguaje anfitrión y usa
características inestables que requieren la cadena de herramientas
**nightly**. Después de instalar los requisitos previos de host más
abajo, `cargo build` gestiona la compilación del compilador y la
preparación de LLVM. Esta automatización de la compilación no implica
que el ejecutable resultante carezca de dependencias de bibliotecas
compartidas.

### 1. Instalar los requisitos previos {#1-install-prerequisites}

La compilación de Verum solo necesita una cadena de herramientas de Rust
y las herramientas esenciales estándar de compilación C/C++: `cargo build`
descargará todo lo demás (incluida la compilación de LLVM desde el
código fuente) automáticamente la primera vez.

| Herramienta | Versión | Notas |
|-------------|---------|-------|
| **Rust nightly** | El canal exacto fijado en [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` lee el archivo de cadena de herramientas y descarga automáticamente la nightly correcta la primera vez que compilas. |
| **Compilador de C++** | clang 12+, gcc 9+ o MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | recomendado (Make también funciona) | Compilaciones significativamente más rápidas. |
| **Git** | 2.30+ | Usado para obtener submódulos y las dependencias nativas autoclonadas. |
| **Disco** | ~50 GB libres | La mayor parte corresponde a estado transitorio de compilación; el árbol final queda en torno a ~3 GB. |
| **RAM** | 16 GB recomendados | El paso pico de enlazado necesita ~12–14 GB. |

#### Instalación por plataforma {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Cadena de herramientas C/C++ de Apple
brew install cmake ninja git zstd
```

Las Command Line Tools de Apple proporcionan `clang`, `make`, `ar`, etc.;
Homebrew suministra el resto. macOS ya incluye `git` y `curl`.

**Windows:**

Las compilaciones nativas con MSVC no son compatibles con los scripts de
compilación nativos incluidos en el repositorio. Usa **WSL2** con una de
las recetas de Linux anteriores (recomendado) o **MSYS2 / Git-Bash** con
estos paquetes:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Si quieres evitar por completo la compilación de LLVM incluida en el
árbol en Windows, apunta la compilación hacia un árbol de LLVM
precompilado mediante la variable de entorno `VERUM_LLVM_DIR` (consulta
[resolución de problemas](#troubleshooting)).

#### Instalar rustup + nightly {#install-rustup-nightly}

Si todavía no tienes `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Una vez instalado `rustup`, `cargo` lee `rust-toolchain.toml` desde la
raíz del repositorio y descarga automáticamente el canal nightly
correcto la primera vez que compilas: no hace falta ejecutar manualmente
`rustup default nightly`. El archivo de cadena de herramientas también
fija los componentes adecuados (`rustfmt`, `clippy`, `rust-src`,
`rust-analyzer`) para que la integración con editores funcione sin
configuración adicional.

### 2. Clonar con submódulos {#2-clone-with-submodules}

El repositorio incluye fuentes de solucionadores SMT y otras
dependencias nativas como submódulos de Git. Clona con `--recursive` para
incluirlos:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Si ya clonaste sin `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Compilar e instalar el compilador de Verum {#3-build-install-the-verum-compiler}

Elige cualquiera de las dos vías: producen el mismo binario y solo
difieren en si `cargo` lo coloca en tu `$PATH` por ti.

**Opción A — `cargo install` (recomendada):** coloca el binario en
`~/.cargo/bin` (que `rustup` ya añade a tu `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` sobrescribe una instalación previa con el binario recién
compilado; omite la bandera si es tu primera ejecución.

**Opción B — `cargo build` + instalación manual:** deja el binario bajo
`target/release/` y te permite copiarlo donde quieras.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# O variante sin sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # o ~/.zshrc
```

Cualquiera de las dos vías realiza el mismo trabajo completo de extremo a
extremo la primera vez:

- los solucionadores SMT incluidos se compilan y enlazan estáticamente;
- la dependencia nativa de LLVM se compila e instala automáticamente en
  el árbol (~30–60 min en un equipo de 4 núcleos, completamente silenciosa
  salvo por líneas `warning:` de cargo);
- cada crate del espacio de trabajo se compila con el conjunto completo
  de características predeterminadas (`default = ["runtime", "embedded-aot",
  "embedded-studio"]`, donde `runtime` habilita `parallel-compilation`,
  `incremental`, `profiling`, `verification`, `distributed-cache`,
  `redis-cache` e `ipfs`).

Toda capacidad visible para el usuario —incluidos el motor SMT incluido
(`verum_smt`), la generación de código LLVM AOT incrustada (`embedded-aot`)
y Verum Studio incrustado (`embedded-studio`)— está ACTIVADA por defecto.
Omitir `embedded-aot` o `embedded-studio` compila una CLI sin compilación AOT
o Studio integrados, por lo que se requerirán los binarios complementarios
`verum-aot` / `verum-studio` si aun así necesitas esas funciones.

Cuenta con **10–25 minutos** para el espacio de trabajo de Rust en sí,
además de la compilación única de LLVM. Las compilaciones posteriores
reutilizan las dependencias sin cambios. Los cambios en el compilador o
en la biblioteca estándar pueden recompilar el archivo integrado de la
biblioteca estándar, por lo que una compilación incremental puede seguir
llevando un tiempo considerable.

### 4. Verificar {#4-verify}

```bash
verum --version
verum info --all
```

Comprueba que `verum info --all` imprime la versión enlazada de LLVM 23.1.8 y
el resumen de componentes.

### Compilaciones personalizadas con características de Cargo {#custom-cargo-feature-builds}

`verum_cli` define `default = ["runtime", "embedded-aot", "embedded-studio"]`,
donde `runtime` habilita `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` e `ipfs`. El motor de
verificación formal (`verum_smt`) es una dependencia incondicional de
`verum_cli`, mientras que la generación de código LLVM AOT (`verum_codegen`,
`verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`) es opcional tras
`embedded-aot` y Verum Studio (`verum_workbench`) es opcional tras
`embedded-studio`. Omitir `embedded-aot` o `embedded-studio` compila una CLI
sin compilación AOT ni Studio integrados (lo que requiere los binarios
hermanos `verum-aot` / `verum-studio` si usas esos flujos de trabajo).

Para omitir las características opcionales de caché distribuida, Redis e IPFS
manteniendo la generación de código AOT y Studio integrados, pasa
`--no-default-features` y habilita exactamente las características que quieras:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Prescinde de `embedded-aot` si buscas intencionadamente una CLI de host
únicamente con intérprete sin LLVM, o mantén `embedded-aot` y apunta
`VERUM_LLVM_DIR` a una instalación precompilada de LLVM 23.1.8 para omitir
la compilación de LLVM incluida en el árbol.

## Elegir una versión {#versioned-releases-once-tagged}

Abra las [versiones de Verum](https://github.com/verum-lang/verum/releases) y elija una versión fija con el formato `vX.Y.Z`. Un sufijo como `-rc.1` identifica una versión preliminar. La compilación `dev` cambia con el tiempo. Para reproducir la instalación, guarde la etiqueta exacta, la tripleta de destino y la suma de comprobación del archivo.

Si la versión incluye `downloads.json`, compruebe que `channel` sea `stable` y que `tag` coincida con la versión elegida. Busque en `downloads` su sistema operativo y la arquitectura de su procesador. Si aparece `experimental: true`, la compatibilidad con esa plataforma sigue siendo experimental incluso en una versión estable.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Descargue el archivo indicado por `filename`. Antes de extraerlo, compare su SHA-256 con `sha256` o `SHA256SUMS`. El campo `stdlib_sha256` identifica la biblioteca estándar integrada en el ejecutable. El informe `<filename>.stdlib.json` recoge las comprobaciones del archivo, la ejecución de un script y el diagnóstico de un script con errores.

## Verificar la instalación {#verify-the-install}

Compara la versión de `PATH` con la que comprobaste tras la extracción. `verum info --all` muestra los componentes del compilador, sus funciones y la versión de LLVM enlazada. Para obtener un informe más breve, ejecuta `verum info --features` o `verum info --llvm`.

```bash
verum --version
verum info --all
```

### Comprobar el estado de la instalación {#check-installation-health}

Ejecuta `verum doctor` en el directorio del proyecto. Comprueba la instalación, las cachés, el almacén de contenido y la sintaxis de permisos. Solo busca `verum.lock` en el directorio actual. Si falta el archivo, `project_lockfile` indica `pass` y explica que se omitió la comprobación.

```bash
verum doctor
verum doctor --json --strict
```

En CI, interpreta cada línea como un objeto JSON independiente. Cada comprobación incluye `id`, `status` y `summary`, y a veces `hint`. Ante una advertencia, por ejemplo si no se puede leer `verum.lock`, el código de salida habitual es `0` y con `--strict` es `1`. Si falla alguna comprobación, ambos modos devuelven `2`.

[Estado y diagnósticos de la CLI](/es/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnosticar la pila de verificación {#diagnose-the-verification-stack}

`verum smt-info` muestra los motores disponibles, sus capacidades y las estrategias. `verum smt-info --json` devuelve un único objeto JSON. Si falta alguna función, revisa primero `engines` y `capabilities`. Este comando no comprueba las demostraciones del proyecto ni muestra sus tiempos de espera.

```bash
verum smt-info
verum smt-info --json
```

## Autocompletado de shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — instala una vez en cualquier directorio de $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` acepta cualquiera de `bash`, `zsh`, `fish`,
`powershell` y `elvish`. Ejecuta `verum completions --help` para
comprobar las opciones compatibles con tu binario instalado.

## Compilación cruzada de programas Verum {#cross-compiling-verum-programs}

En los proyectos, `--target`, `--target-cpu` y `--target-features` sustituyen por separado los campos correspondientes de `[llvm]`. La sección `[cross_compile]` no selecciona el destino, el sysroot ni el enlazador.

Usa `--emit-obj` para examinar un objeto reubicable antes del enlace. El ejemplo de WASI termina al generar el objeto. Para obtener un módulo ejecutable, enlázalo por separado con el código de arranque adecuado.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Un ELF estático sin sistema operativo requiere un script de enlace y un archivo objeto de arranque específicos de la placa. Consulta [Compilación cruzada](/es/docs/tooling/build-system#cross-compilation).

## Manifiesto del proyecto (`verum.toml`) {#project-manifest-verum-toml}

Los proyectos usan un manifiesto `verum.toml` (también se acepta
`Verum.toml` con mayúscula inicial en sistemas de archivos sensibles a
mayúsculas). La sección de nivel superior es `[cog]`, no `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# example: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Otras secciones activas incluyen `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (incluido `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` y `[debug]`. Solo necesitan estar presentes los
campos que sobrescribas; los valores predeterminados vienen integrados.

El analizador del manifiesto también acepta `[optimization]`, `[lto]`,
`[pgo]`, `[cross_compile]` y claves previstas para el futuro en `[build]`
(`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`),
que actualmente son inertes en la generación de código: usa `[profile.*]`,
`[llvm].target_triple` (o la opción `--target` de la CLI) y `[linker].lto`
para los controles activos de optimización, destino y LTO. Dentro de
`[build]`, `strict_codegen` y `windows_subsystem` están conectados
activamente al pipeline de compilación.

Fijar una versión específica de la cadena de herramientas `verum` dentro de
`verum.toml` no está soportado: fija el binario en la capa de instalación.

## Integración con IDEs {#ide-integration}

### VS Code {#vs-code}

Instala [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) desde Marketplace o ejecuta el siguiente comando en la terminal. Necesitas VS Code 1.150 o posterior.

```bash
code --install-extension MaximSereda.verum-vscode
```

La extensión detecta automáticamente `verum` en `$PATH` e inicia
`verum lsp` en cualquier archivo `.vr`. Consulta **[Extensión de VS Code](/es/docs/tooling/vscode-extension)**
para ver la lista completa de funciones, comandos, configuración y
resolución de problemas.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## Desinstalación {#uninstall}

Si extrajiste un paquete, quita la ruta de `verum-bin` de `PATH`. Antes de eliminar la carpeta, comprueba que solo contiene los archivos extraídos. Para una instalación con Cargo, ejecuta `cargo uninstall verum_cli`. Si copiaste el binario manualmente, comprueba la ruta y elimina solo esa copia.

El directorio de usuario `~/.verum/` permanece tras eliminar el
compilador. Puede contener configuraciones, claves de firma,
estadísticas de verificación, cachés (incluidos ejecutables compilados
de scripts) y SDK opcionales con el código fuente de la biblioteca
estándar instalados con `verum stdlib install`. Conserva cualquier
configuración o clave que necesites antes de borrar ese directorio. Los
archivos fuente de tus proyectos viven en sus propios directorios.

## Resolución de problemas {#troubleshooting}

### `404: Not Found` en la URL del archivo de publicación {#404-not-found-on-the-release-archive-url}

Comprueba la etiqueta y el nombre completo del archivo en la [página de versiones](https://github.com/verum-lang/verum/releases). Aunque exista la etiqueta, puede faltar el paquete. Si tu plataforma no está disponible, [compila Verum desde el código fuente](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

El archivo `rust-toolchain.toml` del repositorio fija el canal nightly y
`rustup` intentará descargarlo en la primera compilación. Si la descarga
falla:

* Confirma que `rustup` está instalado (`rustup --version`).
* Confirma que `rustup` puede acceder a `https://static.rust-lang.org`
  (posible bloqueo de proxy o cortafuegos corporativo).
* Prueba una instalación manual: `rustup toolchain install nightly`.

### La compilación nativa falla a mitad de camino {#native-build-fails-partway-through}

La primera ejecución de `cargo build` lanza automáticamente una
compilación de LLVM en el árbol. Si falla, normalmente indica que falta
un requisito previo, no un error de Verum. Fallos habituales y qué
instalar:

* `cmake: command not found` — instala CMake (3.20+) según la receta
  para tu plataforma del paso 1.
* `ninja: command not found` — instala Ninja (o usa `gmake` / `make`;
  CMake recurrirá a ellos).
* `c++: command not found` / `error: invalid C++ compiler` — instala la
  cadena de herramientas de C++ de la plataforma (`build-essential` en
  derivados de Debian, `xcode-select --install` en macOS,
  `mingw-w64-x86_64-gcc` de MSYS2 en Windows).
* `No space left on device` — la compilación de LLVM necesita ~50 GB de
  espacio temporal en disco; limpia `target/` y `llvm/build/` y libera
  espacio.
* La compilación muere durante el enlazado por el OOM killer —
  establece `CMAKE_BUILD_PARALLEL_LEVEL=2` (o un valor menor) antes de
  `cargo build` para limitar la memoria del paso paralelo de enlazado.

Si LLVM terminó de instalarse pero la compilación sigue quejándose:

```bash
ls llvm/install/bin/llvm-config   # debería existir
```

La ausencia de `llvm-config` tras la autocompilación significa que el
script terminó antes de tiempo. Inspecciona `llvm/build.log` para ver el
motivo y vuelve a ejecutar `cargo build` una vez solucionado; la
compilación reanuda desde donde se detuvo.

### Apuntar la compilación a un LLVM precompilado {#pointing-the-build-at-a-prebuilt-llvm}

Si ya tienes un árbol de LLVM 23.1.8 compatible con Verum (que coincida con
la configuración de proyecto / objetivo / `MinSizeRel` de `llvm/llvm.toml`),
omite la autocompilación exportando `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Asigna a `VERUM_LLVM_DIR` la ruta absoluta de instalación. Comprueba que `bin/llvm-config --version` devuelve exactamente `23.1.8` desde ese directorio. Las cabeceras, las bibliotecas estáticas y las herramientas deben proceder de la misma versión. Para procesar bitcode con herramientas externas, puedes indicar en `VERUM_LLVM_BIN_DIR` un directorio separado con las versiones correspondientes de `llvm-link`, `opt` y `llc`.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Este error identifica una dependencia del ejecutable anfitrión
descargado. Inspecciona ese artefacto exacto con `readelf --version-info`
y `readelf -d`; no existe un mínimo universal de glibc establecido para
todas las compilaciones continuas. Usa una compilación anfitriona
compatible o [compila desde el código fuente](#build-from-source) con la
cadena de herramientas de tu sistema. La matriz de publicación actual
tiene triples GNU/Linux, no un artefacto musl separado. Se permite una
dependencia de libc en la CLI anfitriona; sus versiones de símbolos deben
coincidir con la línea base del sistema operativo anunciada. Esto es
independiente del [requisito estricto sin libc para programas AOT generados](/es/docs/architecture/no-libc-architecture).

### macOS: «no se puede abrir porque no se puede verificar el desarrollador» {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Mantén Gatekeeper activado. Si macOS no puede verificar al desarrollador, consulta la [guía de Apple](https://support.apple.com/en-us/102445). Si dudas de la procedencia del archivo, no lo abras y [compila Verum desde el código fuente](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Prueba el archivo local con `./verum-bin/verum --version` o con `.\verum-bin\verum.exe --version` en PowerShell. Si funciona, comprueba la [configuración de PATH](#staying-current).

### La verificación SMT agota el tiempo de espera {#smt-verification-times-out}

Aumenta el tiempo límite por obligación en tu manifiesto:

```toml
[verify]
solver_timeout_ms = 10000
```

pasa un tiempo límite mayor en segundos en la CLI (`verum verify --timeout 180`,
valor predeterminado `120` s), o anota una sola función con `timeout` (en
milisegundos):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Un proxy corporativo bloquea la descarga {#corporate-proxy-blocks-the-download}

`curl` respeta `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Lo mismo se aplica a `cargo` / `rustup`: ambos respetan la variable de
entorno estándar `HTTPS_PROXY` para descargar crates y cadenas de
herramientas.

## Siguientes pasos {#next-steps}

- **[Hola, mundo](/es/docs/getting-started/hello-world)** — escribe y
  ejecuta tu primer programa.
- **[Modelo mental y piedra de Rosetta](/es/docs/getting-started/mental-model)** —
  mapa de sintaxis lado a lado desde Rust, TypeScript, Go y C++ más los
  cinco cambios de paradigma principales.
- **[Recorrido por el lenguaje](/es/docs/getting-started/tour)** — las
  principales características en contexto.
- **[Estructura del proyecto](/es/docs/getting-started/project-structure)** —
  `verum.toml`, módulos, paquetes cog, disposición del espacio de trabajo.
- **[Referencia de la CLI](/es/docs/reference/cli-commands)** — cada
  subcomando y bandera real.
