---
sidebar_position: 1
title: Instalación
description: "Instala Verum: obtén una compilación diaria precompilada de desarrollo para Linux, macOS o Windows, o compila desde el código fuente."
locale: "es"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/es/docs/getting-started/installation"
---

# Instalación {#installation}

Verum se distribuye como un **único binario** —`verum`— que contiene el
compilador, el intérprete de bytecode, el backend AOT de LLVM, el servidor
LSP, Studio, el formateador y el ejecutor de pruebas.

## Instalación rápida (30 segundos) {#quick-install-30-seconds}

Descarga un binario diario precompilado desde la publicación continua
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) y verifica
`verum --version`:

**macOS (Apple Silicon):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

¿Necesitas **Windows PowerShell**, **Linux ARM64**, **macOS Intel** o
comandos de verificación SHA-256? Ve a
**[Compilaciones dev (publicación continua)](#dev-builds-rolling-release)**.
¿Quieres compilar la cadena de herramientas tú mismo? Ve a
**[Compilar desde el código fuente](#build-from-source)**. Para conocer
los requisitos de bibliotecas compartidas en instalaciones limpias del
sistema operativo, consulta
**[estado de dependencias](#what-the-verum-binary-itself-links-against)**.

:::info{title="Prelanzamiento, pero precompilado diariamente"}

Verum aún no ha etiquetado una versión `0.1.0` versionada: el lenguaje
sigue en desarrollo activo. En su lugar, un trabajo de integración
continua publica una **versión `dev` continua**: la matriz completa de
plataformas se recompila diariamente de forma programada y la única
etiqueta [`dev`](https://github.com/verum-lang/verum/releases/tag/dev)
se mueve a la fuerza al commit recién compilado, por lo que sus
artefactos siempre reflejan un commit reciente de `main`. Son
compilaciones de vanguardia; espera cambios rápidos entre días. Consulta
**[Compilaciones dev](#dev-builds-rolling-release)** más abajo.

Los archivos versionados (`verum-v0.1.0-<triple>.tar.gz`) se distribuirán
desde el [flujo de trabajo de publicación](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
cuando llegue la primera etiqueta `v*`; la sección
[Versiones etiquetadas](#versioned-releases-once-tagged) se mantiene
como referencia anticipada para ese flujo.
:::

## Plataformas compatibles {#supported-platforms}

La publicación continua `dev` compila **seis** triples de destino cada
día. Cinco no son experimentales; Windows sobre ARM se compila bajo
mejor esfuerzo y puede faltar ocasionalmente en los artefactos de un día
concreto.

| Plataforma | Triple de destino | Compilación dev |
|------------|-------------------|-----------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ diaria |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ diaria |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ diaria |
| macOS Intel | `x86_64-apple-darwin` | ✅ diaria |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ diaria |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ experimental |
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
| Embebido / bare-metal | Sin tiempo de ejecución del SO | `Reset_Handler` |
| WASM-WASI | Importaciones del host WASI | `_start` |

`NoLibcConfig` describe la configuración del enlazador nativo, pero
algunos enlaces mediante el controlador del compilador aún pueden usar
bibliotecas predeterminadas, y las rutas terminales conservan trabajo de
migración específico por objetivo. La impresión numérica ordinaria usa
ahora un formateador propio y un escritor común consciente del objetivo;
las comprobaciones focalizadas sobre código generado no certifican cada
ruta de ejecución ni cada binario publicado. Por lo tanto, seleccionar
AOT o `--static-link` no demuestra conformidad sin libc. Audita la salida
real mediante el [procedimiento de verificación](/es/docs/architecture/no-libc-architecture#5-verification-procedure).
Una afirmación de ELF estático exige inspeccionar el ELF producido, no
extrapolar a partir de un triple de destino o de una compilación exitosa.

## Compilaciones dev (publicación continua) {#dev-builds-rolling-release}

La forma más rápida de ejecutar Verum hoy: descarga un binario
precompilado desde la publicación continua
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev). No
necesitas compilar LLVM ni Verum para usar un artefacto descargado, pero
sus [requisitos de bibliotecas compartidas](#what-the-verum-binary-itself-links-against)
siguen aplicándose.

**Cómo funciona la publicación `dev`.** Un trabajo de GitHub Actions
recompila la matriz completa de seis triples **una vez al día (06:00 UTC)**
—y bajo demanda tras una corrección importante—, luego mueve a la fuerza
la única etiqueta `dev` al commit compilado y reemplaza cada artefacto.
La publicación contiene por tanto exactamente los binarios de un commit
reciente de `main`, actualizados a diario. No se acumulan nuevos objetos
de publicación mientras el lenguaje sea anterior a `0.1.0`.

:::caution{title="Son instantáneas de desarrollo"}
Los binarios `dev` siguen la punta de `main` y pueden cambiar de
comportamiento día a día. Son ideales para probar el lenguaje y seguir su
progreso, pero fija una compilación desde el código fuente si necesitas
un punto de referencia estable para un proyecto. Todavía no existe
garantía de compatibilidad hacia atrás entre compilaciones dev.
:::

Cada ejecución publica, por triple, un archivo `verum-dev-<triple>.tar.gz`
(Linux / macOS) o `verum-dev-<triple>.zip` (Windows) además de su
`.sha256` correspondiente. El binario interior es la cadena de
herramientas `verum` descrita [arriba](#what-the-verum-binary-itself-links-against).

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Para Linux ARM64, cambia `x86_64-unknown-linux-gnu` →
`aarch64-unknown-linux-gnu` en todas las URL.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper pone en cuarentena los binarios descargados; limpia el xattr:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Para macOS Intel, cambia `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Descarga `verum-dev-x86_64-pc-windows-msvc.zip` y su `.sha256` desde la
[publicación `dev`](https://github.com/verum-lang/verum/releases/tag/dev),
verifica y coloca `verum.exe` en tu `PATH`:

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Verifica (compara los dos hashes):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Añade $env:USERPROFILE\verum a tu PATH y luego:
verum --version
```

Windows sobre ARM (`aarch64-pc-windows-msvc`) se compila bajo mejor
esfuerzo y puede faltar algunos días; recurre a una compilación desde
el código fuente (mediante WSL2) si el artefacto no está disponible.

### Mantenerse actualizado {#staying-current}

No existe ningún comando `verum upgrade`. Para pasar a la última
compilación dev, vuelve a descargar el archivo de tu plataforma y
reemplaza el binario en su sitio: las URL `dev` anteriores siempre
resuelven a la compilación diaria más reciente. Los procesos que ya estén
en ejecución mantienen abierto su inodo anterior hasta que se reinicien.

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
  de características predeterminadas (`verification`,
  `parallel-compilation`, `incremental`, `profiling`,
  `distributed-cache`, `redis-cache`, `ipfs`).

Toda capacidad visible para el usuario está ACTIVADA por defecto: no hay
que recordar ningún `--features verification`. Desactiva características
individuales solo si tienes una razón específica para distribuir un
binario restringido (p. ej., `--no-default-features --features
parallel-compilation` para una compilación sin verificación).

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

Deberías ver la versión `0.1.0` y la línea LLVM-linked-21.x en la salida
de `verum info --all`.

### Compilaciones reducidas (omitir características seleccionadas) {#stripped-builds-omit-selected-features}

La compilación predeterminada incluye todas las capacidades visibles para
el usuario. Si tienes una razón específica para omitir alguna
(contenedores de CI sin solucionadores SMT, cadenas de herramientas
embebidas, etc.), pasa `--no-default-features` y vuelve a habilitar el
subconjunto que realmente necesites:

```bash
# Compilación sin verificación — omite `verum verify` y la comprobación
# de refinamientos. `verum run` / `check` / `test` / REPL siguen funcionando.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM siempre se enlaza (el backend de generación de código no está
detrás de una bandera de característica); para omitir por completo la
compilación de LLVM actualmente necesitas apuntar a un LLVM precompilado
mediante `VERUM_LLVM_DIR` o esperar a las etiquetas de binarios
precompilados.

## Versiones etiquetadas (una vez publicadas) {#versioned-releases-once-tagged}

Cuando se envíe la primera etiqueta `v*`, el
[flujo de trabajo de publicación](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
publicará una versión normal (no preliminar) en GitHub con notas
generadas y un archivo por triple, usando la misma matriz de seis
plataformas y el mismo empaquetado que las compilaciones dev; solo
cambia la cadena de versión en el nombre:

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, e.g. verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Cada archivo incluye un `.sha256` correspondiente, y la publicación
lleva además un archivo combinado `SHA256SUMS`. La instalación es idéntica
a los [pasos de compilación dev](#dev-builds-rolling-release)
anteriores: sustituye la URL de `dev` por la URL versionada
(`.../releases/download/<tag>/verum-<tag>-<triple>...`). Hasta que
llegue esa primera etiqueta, usa una compilación dev o una compilación
desde el código fuente; las URL versionadas devuelven 404.

## Verificar la instalación {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Para ver todos los detalles de compilación, backend y características,
usa `verum info --all`:

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: 0.1.0
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns overhead)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Status: linked against LLVM 21.x

Components:
  Lexer:        verum_lexer v0.1.0
  Parser:       verum_parser + verum_fast_parser v0.1.0
  Type Checker: verum_types v0.1.0
  Kernel:       verum_kernel v0.1.0   (LCF-style trusted checker)
  SMT Solver:   solver-adapter pool (via verum_smt capability router)
  CBGR Runtime: verum_cbgr v0.1.0

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  Verification: verum verify, verum audit --framework-axioms
  For help: verum --help
```

`verum info --features` y `verum info --llvm` acotan la salida a una
sola sección si lo necesitas.

### Comprobar el estado de la instalación {#check-installation-health}

```bash
verum doctor
```

Esto comprueba la versión del compilador, el directorio de usuario, las
cachés, el almacén de contenido, la gramática de permisos y el archivo de
bloqueo del proyecto cuando está presente. Usa `verum doctor --json` para
obtener un informe legible por máquina. Consulta
[Estado y diagnósticos de la CLI](/es/docs/tooling/cli#health-diagnostics-verum-doctor).

### Diagnosticar la pila de verificación {#diagnose-the-verification-stack}

Usa **`verum smt-info`** para obtener diagnósticos del solucionador:

```bash
verum smt-info
```

Informa la disponibilidad de solucionadores SMT, el enrutamiento de
respaldo y la configuración actual de tiempo de espera por módulo. Si la
validación de refinamientos o las obligaciones `@verify(formal)` fallan
o se comportan de forma inesperada, empieza por aquí.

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

El compilador acepta una bandera `--target <triple>` en `verum build`
que pasa el triple directamente al generador de código LLVM:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Actualmente **no existen los comandos `verum target list`**,
**`verum target add`** ni **`verum sdk install`**. En la práctica, esto
significa que:

- La CLI no valida la cadena del triple: recibirás errores de LLVM si
  pasas un triple que el backend no conoce.
- El enlazado final requiere herramientas de plataforma (`ld`, `lld` o
  el enlazador de la plataforma) y cualquier SDK/sysroot que ese objetivo
  necesite. Estos no los proporciona `verum`; instálalos mediante el
  gestor de paquetes de tu sistema o la configuración habitual de
  compilación cruzada.
- Para embebido / WASM, configura `[cross_compile]` y `[llvm]` en tu
  `verum.toml` (ver más abajo) para fijar la CPU y las características
  de destino.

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # opcional — anula el host
target_cpu     = "native"
target_features = []

[build]
# ajustes en tiempo de compilación
```

Otras secciones reales: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`. Solo necesitan estar presentes los
campos que sobrescribas; los valores predeterminados vienen integrados.

Fijar una versión específica de `verum` dentro del manifiesto todavía no
está implementado: fija el binario en la capa de instalación.

## Integración con IDEs {#ide-integration}

### VS Code {#vs-code}

Instala la extensión **Verum Language Support**:

```
ext install verum-lang.verum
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

Elimina el compilador usando el mismo método con el que lo instalaste:

```bash
# Instalado con cargo install:
cargo uninstall verum_cli

# Copiado en /usr/local/bin:
sudo rm /usr/local/bin/verum
```

El directorio de usuario `~/.verum/` permanece tras eliminar el
compilador. Puede contener configuraciones, claves de firma,
estadísticas de verificación, cachés (incluidos ejecutables compilados
de scripts) y SDK opcionales con el código fuente de la biblioteca
estándar instalados con `verum stdlib install`. Conserva cualquier
configuración o clave que necesites antes de borrar ese directorio. Los
archivos fuente de tus proyectos viven en sus propios directorios.

## Resolución de problemas {#troubleshooting}

### `404: Not Found` en la URL del archivo de publicación {#404-not-found-on-the-release-archive-url}

Si una URL **versionada** (`.../releases/download/v0.1.0/...`) devuelve
404, todavía no existe esa etiqueta: no se ha publicado ninguna versión
`v*`. Usa en su lugar una **[compilación dev](#dev-builds-rolling-release)**
o una **[compilación desde el código fuente](#build-from-source)**.

Si una URL **dev** (`.../releases/download/dev/verum-dev-<triple>...`)
devuelve 404, comprueba que el triple en el nombre del archivo coincida
exactamente con tu plataforma (p. ej., `x86_64-unknown-linux-gnu`, no
`linux-x86_64`); los nombres de los artefactos usan triples de destino
completos de LLVM. El artefacto experimental `aarch64-pc-windows-msvc`
también puede faltar de forma legítima algún día si falló su rama de
compilación; recurre a una compilación desde el código fuente.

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

Si ya tienes un árbol de LLVM 21 compatible con Verum (que coincida con
la configuración de proyecto / objetivo / `MinSizeRel` de `llvm/llvm.toml`),
omite la autocompilación exportando `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

El directorio debe contener `bin/llvm-config`; la compilación verifica
la versión principal al inicio y rechaza cualquier versión anterior a
la 21.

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

(Una vez que se publiquen archivos precompilados.) Gatekeeper bloquea el
binario descargado. Limpia el atributo de cuarentena:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

El binario no está en `$PATH`. O bien reinstálalo en `/usr/local/bin`
(que está en el `$PATH` predeterminado tanto en Linux como en macOS) o
añade el directorio que hayas utilizado:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### La verificación SMT agota el tiempo de espera {#smt-verification-times-out}

Aumenta el tiempo límite por obligación en tu manifiesto:

```toml
[verify]
solver_timeout_ms = 10000
```

o en una sola función:

```verum
@verify(formal, timeout_ms = 10000)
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
