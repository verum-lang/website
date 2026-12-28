---
sidebar_position: 1
title: Installation
description: "Check stable release availability, install a dev build for Linux, macOS or Windows, or build Verum from source."
---

# Installation

Verum ships as a **single binary** — `verum` — that contains the
compiler, bytecode interpreter, LLVM AOT backend, LSP server, Studio,
formatter, and test runner.

## Stable downloads {#stable-downloads}

No verified stable download is listed here yet. Try a [dev build](#quick-install-30-seconds) or [build from source](#build-from-source).

## Download a development build {#quick-install-30-seconds}

Open the [dev release](https://github.com/verum-lang/verum/releases/tag/dev). Use the [platform table](#supported-platforms) to find the archive for the computer that will run Verum. Download the archive and its matching `.sha256` file into an empty folder. Keep both filenames unchanged.

Go to the verification steps for [Linux](#linux-x8664), [macOS](#macos-apple-silicon) or [Windows](#windows-x64). The same steps work for [stable downloads](#stable-downloads).

The `dev` build is scheduled daily at 06:00 UTC and can also be triggered manually. A platform may be missing if its build failed. The files change under the same tag, so use a [fixed version](#versioned-releases-once-tagged) if you need to reproduce the installation.

:::tip{title="Verify your installation in 30 seconds"}
Once `verum` is extracted or built, run these three commands to confirm your toolchain, bundled SMT solver, and interpreter are ready:

```bash
verum --version              # confirm the active binary version
verum doctor                 # check toolchain, stdlib archive, and environment health
verum run --interp hello.vr  # execute a minimal script (see Hello World)
```

Use `verum doctor --strict` in CI to fail on warnings, or `verum doctor --json` for machine-readable output.
:::

## Supported platforms

On Linux, run `uname -m`. Choose `x86_64` for x64 and `aarch64` for ARM64. On macOS, check the chip or processor in **About This Mac**. On Windows, check **System type** in **Settings → System → About**. Windows ARM64 is experimental.

| Platform | Target triple | Dev build |
|----------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Daily |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Daily |
| macOS Apple Silicon | `aarch64-apple-darwin` | Daily |
| macOS Intel | `x86_64-apple-darwin` | Daily |
| Windows x64 | `x86_64-pc-windows-msvc` | Daily |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Experimental |
| Linux musl / other | — | Build from source |

Anything outside this matrix requires a [source build](#build-from-source).

### What the `verum` binary itself links against

The **host `verum` CLI and its interpreter may use libc and baseline system
libraries**. The deployment requirement is that the downloaded tool run on
a clean installation of its documented supported target OS, without
separately installed third-party libraries. The strict no-libc contract
applies to [generated AOT programs](#what-programs-compiled-by-verum-build-link-against).

The reusable [binary build workflow](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
uses ordinary Rust GNU/Linux and MSVC/Windows host targets. It does not
establish a universal minimum glibc version or prove clean-system
portability. Dependencies must be checked on the exact asset:

| Platform | CLI compatibility check |
|----------|-------------------------|
| Linux | Compare the ELF interpreter, `NEEDED` libraries and symbol versions (`readelf -l`, `readelf -d`, `readelf --version-info`) with the supported distribution baseline. |
| macOS | Check `otool -L` imports and the deployment target. System libraries may be used; external Homebrew paths must not be required on a clean installation. |
| Windows | Check PE imports (`dumpbin /imports`) against the supported Windows baseline. CRT use is allowed for the CLI, but availability of each imported runtime component must be verified. |

Release-specific dependency findings belong to the
[artifact inspection report](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
which identifies the inspected downloads. Rolling assets can change;
check the exact binary you intend to distribute. A packaged executable
alone does not establish compatibility with a clean OS.

Absolute Homebrew imports fail the clean-macOS requirement. On Linux,
compare required glibc symbol versions and other shared libraries with
the target distribution. On Windows, verify CRT availability on the
supported baseline; requiring a separate redistributable installation
fails the deployment requirement.

Source builds require the host tools listed [below](#build-from-source);
those build tools are not an end-user runtime requirement. The
[architecture page](/docs/architecture/no-libc-architecture) separates
CLI compatibility checks from strict generated AOT checks.

The SMT backend is bundled in-binary and routed via capability profiles
([SMT routing](/docs/verification/smt-routing)); no separate solver install
is required for default workflows. Install the selected external provers when running
`verum audit --external-prover-replay`. Its default selection is Lean 4,
Coq / Rocq and Isabelle/HOL. [External-prover verification](/docs/architecture/external-prover-verification)

### What programs compiled by `verum build` link against

Generated AOT programs must obey these strict runtime boundaries:

| Target | Required runtime boundary | Entry point |
|--------|---------------------------|-------------|
| Linux | Direct kernel syscalls, no libc | `_start` |
| macOS | `libSystem.B.dylib`; explicitly used GPU frameworks add dependencies | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, no MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Direct kernel syscalls, no libc | `_start` |
| Embedded / bare-metal | No OS runtime | Board-defined (linker script `ENTRY` or `[linker].entry_point`) |
| WASM-WASI | WASI host imports | `_start` |

`NoLibcConfig` describes the native linker configuration, but some
compiler-driver links can still use default libraries, and terminal paths
retain target-specific migration work. Ordinary numeric print uses an
owned formatter and a common target-aware writer; focused generated-code
checks do not certify every runtime path or published binary. Selecting AOT
or `--static-link` therefore does not prove no-libc conformance. Audit the
actual output using the [verification procedure](/docs/architecture/no-libc-architecture#5-verification-procedure).
A static ELF claim requires inspecting the produced ELF, not extrapolating
from a target triple or a successful compilation.

## Verify and extract the archive {#dev-builds-rolling-release}

Open a terminal in the folder containing the two files. Run the block for your system. It checks the archive’s SHA-256 and filename, extracts into a new `verum-bin` folder and runs that copy directly. This avoids accidentally testing an older copy on `PATH`.

If the checksum fails, stop. Download both files again from the same release. A matching checksum checks file integrity. It cannot establish who published the files.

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

### Activate and update Verum {#staying-current}

For a stable archive, `--version` should print the tag without the leading `v`, for example `verum X.Y.Z`. To use `verum` from any directory, add the absolute path of `verum-bin` to `PATH` and open a new terminal.

Check `command -v verum` on Linux or macOS, or `Get-Command verum -All` in PowerShell. If a different copy comes first, correct the order of directories on `PATH` and run `verum --version` again.

To update, repeat the checks in a new folder and switch `PATH` after the new executable works.

## Build from source

This path compiles the toolchain yourself. Use it for platforms outside
the [prebuilt matrix](#supported-platforms), for a stable pinned
reference, or to hack on the compiler. The Verum compiler is
written in the host language and uses unstable features that require the
**nightly** toolchain. After installing the host prerequisites below,
`cargo build` manages the compiler build and LLVM preparation. This build
automation does not imply that the resulting executable has no shared-library
dependencies.

### 1. Install prerequisites

The Verum build only needs a Rust toolchain and the standard
C/C++ build essentials — `cargo build` will pull in everything else
(including the LLVM source build) automatically the first time.

| Tool | Version | Notes |
|------|---------|-------|
| **Rust nightly** | The exact channel pinned in [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` reads the toolchain file and downloads the correct nightly automatically the first time you build. |
| **C++ compiler** | clang 12+, gcc 9+, or MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | recommended (Make also works) | Significantly faster builds. |
| **Git** | 2.30+ | Used for submodule fetch and the auto-cloned native dependencies. |
| **Disk** | ~50 GB free | Most of this is transient build state; the final tree settles around ~3 GB. |
| **RAM** | 16 GB recommended | Peak link step needs ~12–14 GB. |

#### Per-platform install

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
xcode-select --install        # Apple's C/C++ toolchain
brew install cmake ninja git zstd
```

The Apple Command Line Tools provide `clang`, `make`, `ar`, etc.;
Homebrew supplies the rest. macOS ships `git` and `curl` already.

**Windows:**

Native MSVC builds are not supported by the in-repo native build
scripts. Use **WSL2** with one of the Linux recipes above (recommended)
or **MSYS2 / Git-Bash** with these packages:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

If you want to avoid the in-tree LLVM build on Windows entirely,
point the build at a prebuilt LLVM tree via the `VERUM_LLVM_DIR`
environment variable (see [troubleshooting](#troubleshooting)).

#### Install rustup + nightly

If you don't already have `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Once `rustup` is installed, `cargo` reads `rust-toolchain.toml` from
the repo root and downloads the correct nightly channel
automatically the first time you build — no manual
`rustup default nightly` step is needed. The toolchain file also
pins the right components (`rustfmt`, `clippy`, `rust-src`,
`rust-analyzer`) so editor integration works without extra setup.

### 2. Clone with submodules

The repository carries bundled SMT-solver sources and a few other
natives as Git submodules. Clone with `--recursive` so they come along:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

If you already cloned without `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Build & install the Verum compiler

Pick either path — they produce the same binary, just differ in
whether `cargo` puts it on your `$PATH` for you.

**Option A — `cargo install` (recommended):** drops the binary
into `~/.cargo/bin` (which `rustup` already adds to your `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` overwrites a previous install with the freshly-built
binary; drop the flag if this is your first run.

**Option B — `cargo build` + manual install:** keeps the binary
under `target/release/` and lets you copy it where you want.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Or, no-sudo variant:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # or ~/.zshrc
```

Either path does the same end-to-end work the first time:

- bundled SMT solvers compile and link statically;
- the native LLVM dependency builds and installs in-tree
  automatically (~30–60 min on a 4-core box, fully silent except
  for cargo `warning:` lines);
- every workspace crate compiles with the full default feature
  set (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  where `runtime` enables `parallel-compilation`, `incremental`,
  `profiling`, `verification`, `distributed-cache`, `redis-cache`,
  and `ipfs`).

Every user-visible capability — including the bundled SMT engine
(`verum_smt`), embedded LLVM AOT codegen (`embedded-aot`), and embedded
Verum Studio (`embedded-studio`) — is ON by default. Omitting
`embedded-aot` or `embedded-studio` builds a CLI without built-in AOT
compilation or Studio, requiring companion `verum-aot` / `verum-studio`
binaries if you still need those features.

Expect **10–25 minutes** for the Rust workspace itself, on top of
the one-time LLVM build. Later builds reuse unchanged dependencies.
Changes to the compiler or standard library can rebuild the embedded standard-library archive, so
an incremental build can still take substantial time.

### 4. Verify

```bash
verum --version
verum info --all
```

Check that `verum info --all` prints the linked LLVM 23.1.8 version and
component summary.

### Custom Cargo feature builds

`verum_cli` defines `default = ["runtime", "embedded-aot", "embedded-studio"]`,
where `runtime` enables `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache`, and `ipfs`. The formal
verification engine (`verum_smt`) is an unconditional dependency of
`verum_cli`, whereas LLVM AOT codegen (`verum_codegen`, `verum_llvm`,
`verum_llvm_sys`, `verum_compiler/aot`) is optional behind `embedded-aot`
and Verum Studio (`verum_workbench`) is optional behind `embedded-studio`.
Omitting `embedded-aot` or `embedded-studio` builds a CLI without built-in
AOT compilation or Studio (requiring sibling `verum-aot` / `verum-studio`
binaries if you use those workflows).

To omit optional distributed-cache, Redis, and IPFS features while keeping
built-in AOT codegen and Studio, pass `--no-default-features` and enable
the exact features you want:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Drop `embedded-aot` if you intentionally want an interpreter-only host CLI
without LLVM, or keep `embedded-aot` and point `VERUM_LLVM_DIR` at a
prebuilt LLVM 23.1.8 installation to skip the in-tree LLVM build.

## Choose a release {#versioned-releases-once-tagged}

Open [Verum releases](https://github.com/verum-lang/verum/releases) and select a fixed version such as `vX.Y.Z`. Tags with a suffix such as `-rc.1` identify prereleases. The `dev` build changes over time. For a reproducible installation, record the exact tag, target triple and archive checksum.

When the release includes `downloads.json`, check that `channel` is `stable` and `tag` matches the selected version. In `downloads`, choose the entry for your OS and CPU. An entry with `experimental: true` still has experimental support, even in a stable release.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Download the file named by `filename`. Compare its SHA-256 with `sha256` or `SHA256SUMS` before extracting it. `stdlib_sha256` identifies the standard library embedded in the executable. The package report `<filename>.stdlib.json` records the archive checks, script execution and the diagnostic for an invalid script.

## Verify the install

Compare the version now on `PATH` with the one you checked after extraction. `verum info --all` lists the compiler components, features and linked LLVM version. Use `--features` or `--llvm` with `verum info` for a shorter report.

```bash
verum --version
verum info --all
```

### Check installation health

Run `verum doctor` in the project directory. It checks the installation, caches, content store and permission syntax. It reads `verum.lock` only in the current directory. Without that file, `project_lockfile` reports a pass with a note that the check was skipped.

```bash
verum doctor
verum doctor --json --strict
```

For CI, parse one JSON object per line. Each check has `id`, `status` and `summary`, and may include a `hint`. A warning such as an unreadable lockfile normally leaves the exit code at `0`. With `--strict` it becomes `1`. A failed check returns `2` in either mode.

[CLI health and diagnostics](/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnose the verification stack

Run `verum smt-info` to inspect available engines, capabilities and strategies. `verum smt-info --json` returns a single JSON object. Check `engines` and `capabilities` before investigating a missing feature. This report does not check a project’s proofs or show its timeout settings.

```bash
verum smt-info
verum smt-info --json
```

## Shell completions

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — install once into any directory on $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` accepts any of `bash`, `zsh`, `fish`,
`powershell`, and `elvish`. Run `verum completions --help` to check
the choices supported by your installed binary.

## Cross-compiling Verum programs

For projects, `--target`, `--target-cpu` and `--target-features` override the corresponding `[llvm]` fields independently. `[cross_compile]` does not select a target, sysroot or linker.

Use `--emit-obj` to inspect a relocatable object before linking. The WASI example stops at object emission. A runnable module requires a separate link step with the appropriate startup code.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

A static bare-metal ELF requires a board linker script and a startup object. See [Cross-compilation](/docs/tooling/build-system#cross-compilation).

## Project manifest (`verum.toml`)

Projects use a `verum.toml` manifest (capitalised `Verum.toml` is
also accepted on case-sensitive filesystems). The top-level section
is `[cog]`, not `[verum]`:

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

Other active sections include `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (including `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, and `[debug]`. Only the fields you override need
to be present; defaults are built in.

The manifest parser also accepts `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]`, and forward-looking `[build]` keys (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), which are
currently inert in codegen — use `[profile.*]`, `[llvm].target_triple`
(or CLI `--target`), and `[linker].lto` for active optimization, target,
and LTO controls. Within `[build]`, `strict_codegen` and
`windows_subsystem` are actively wired into the build pipeline.

Pinning a specific `verum` toolchain version inside `verum.toml` is not
supported — pin the binary at the installation layer instead.

## IDE integration

### VS Code

Install [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) from the Marketplace or run the following command in a terminal. The extension requires VS Code 1.150 or later.

```bash
code --install-extension MaximSereda.verum-vscode
```

The extension auto-detects `verum` on `$PATH` and starts `verum lsp`
on any `.vr` file. See **[VS Code Extension](/docs/tooling/vscode-extension)**
for the full feature list, commands, configuration, and
troubleshooting.

### Neovim (nvim-lspconfig)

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

### Emacs (lsp-mode)

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix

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

## Uninstall

For an archive installation, remove the path to `verum-bin` from `PATH`. Check that the folder contains only the extracted files before deleting it. For a Cargo installation, use `cargo uninstall verum_cli`. If you copied the binary manually, check its path and remove only that copy.

The user directory `~/.verum/` remains after removing the compiler.
It can contain settings, signing keys, verification statistics, caches
(including compiled script executables), and optional standard-library
source SDKs installed with `verum stdlib install`. Keep any settings or
keys you need before deleting that directory. Project source files live
in their own directories.

## Troubleshooting

### `404: Not Found` on the release archive URL

Check the exact tag and filename on the [release page](https://github.com/verum-lang/verum/releases). An archive may be missing even if the tag exists. If your platform is unavailable, use a [source build](#build-from-source).

### `error: failed to download \`rustc nightly-...\``

The repo's `rust-toolchain.toml` pins the nightly channel and
`rustup` will try to download it on first build. If the download
fails:

* Confirm `rustup` is installed (`rustup --version`).
* Confirm `rustup` can reach `https://static.rust-lang.org` (proxy
  / corporate firewall friction).
* Try a manual install: `rustup toolchain install nightly`.

### Native build fails partway through

The first `cargo build` runs an in-tree LLVM build automatically.
If it fails it usually points at a missing prerequisite, not at a
Verum bug. Common failures and what to install:

* `cmake: command not found` — install CMake (3.20+) per the
  per-platform recipe in step 1.
* `ninja: command not found` — install Ninja (or use `gmake`
  / `make`; CMake will fall back).
* `c++: command not found` / `error: invalid C++ compiler` — install
  the platform's C++ toolchain (`build-essential` on Debian-likes,
  `xcode-select --install` on macOS, MSYS2's `mingw-w64-x86_64-gcc`
  on Windows).
* `No space left on device` — the LLVM build needs ~50 GB of
  transient disk; clean `target/` and `llvm/build/` and free space.
* The build dies during link with the OOM killer — set
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (or lower) before `cargo build` to
  cap the parallel link step's memory.

If LLVM finished installing but the build still complains:

```bash
ls llvm/install/bin/llvm-config   # should exist
```

A missing `llvm-config` after the auto-build means the script
exited early. Inspect `llvm/build.log` for the reason and rerun
`cargo build` once you've fixed it; the build resumes from where
it stopped.

### Pointing the build at a prebuilt LLVM

If you already have a Verum-compatible LLVM 23.1.8 tree (matching
`llvm/llvm.toml`'s project / target / `MinSizeRel` configuration),
skip the auto-build by exporting `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Set `VERUM_LLVM_DIR` to the absolute installation path. Check that `bin/llvm-config --version` in that directory reports exactly `23.1.8`. The headers, static libraries and tools must come from the same release. For an external bitcode pipeline, `VERUM_LLVM_BIN_DIR` can select a separate directory containing the matching `llvm-link`, `opt` and `llc`.

### Linux: `GLIBC_2.xx not found`

This error identifies a dependency of the downloaded host executable.
Inspect that exact asset with `readelf --version-info` and `readelf -d`;
there is no established universal glibc minimum for all rolling builds.
Use a compatible host build or [build from source](#build-from-source)
with your system toolchain. The current release matrix has GNU/Linux
triples, not a separate musl asset. A host CLI libc dependency is permitted;
its symbol versions must match the advertised OS baseline. This is separate
from the [strict no-libc requirement for generated AOT programs](/docs/architecture/no-libc-architecture).

### macOS: "cannot be opened because the developer cannot be verified"

Leave Gatekeeper enabled. If macOS cannot verify the developer, review the [Apple guidance](https://support.apple.com/en-us/102445). If you cannot confirm the source, leave the binary unopened and [build from source](#build-from-source).

### `verum: command not found`

Test the local executable with `./verum-bin/verum --version` or `.\verum-bin\verum.exe --version` in PowerShell. If that works, check your [PATH](#staying-current).

### SMT verification times out

Raise the per-obligation timeout in your manifest:

```toml
[verify]
solver_timeout_ms = 10000
```

pass a higher CLI timeout in seconds (`verum verify --timeout 180`,
default `120` s), or annotate a single function with `timeout` (in
milliseconds):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Corporate proxy blocks the download

`curl` respects `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

The same applies to `cargo` / `rustup` — both honour the standard
`HTTPS_PROXY` environment variable for fetching crates and toolchains.

## Next steps

- **[Hello, World](/docs/getting-started/hello-world)** — write and
  run your first program.
- **[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)** —
  side-by-side syntax map from Rust, TypeScript, Go, and C++ plus the
  five core paradigm shifts.
- **[Language Tour](/docs/getting-started/tour)** — the major
  features in context.
- **[Project Structure](/docs/getting-started/project-structure)** —
  `verum.toml`, modules, cog packages, workspace layout.
- **[CLI Reference](/docs/reference/cli-commands)** — every real
  subcommand and flag.
