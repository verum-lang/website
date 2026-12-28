---
sidebar_position: 1
title: 설치
description: "안정 버전 출시 여부를 확인하고, Linux, macOS 또는 Windows용 개발 빌드를 설치하거나, 소스에서 Verum을 빌드합니다."
locale: "ko"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/ko/docs/getting-started/installation"
---

# 설치 {#installation}

Verum은 컴파일러, 바이트코드 인터프리터, LLVM AOT 백엔드, LSP 서버, Studio, 포매터 및 테스트 러너가 모두 포함된 **단일 바이너리**(`verum`)로 배포됩니다.

## 안정 버전 다운로드 {#stable-downloads}

이 페이지에는 아직 검증된 안정 버전 다운로드가 없습니다. [개발 빌드](#quick-install-30-seconds)를 사용하거나 [소스에서 빌드](#build-from-source)하세요.

## 개발 빌드 다운로드 {#quick-install-30-seconds}

[dev 릴리스](https://github.com/verum-lang/verum/releases/tag/dev) 페이지를 엽니다. [지원 플랫폼 표](#supported-platforms)에서 Verum을 실행할 컴퓨터에 맞는 아카이브를 찾으세요. 아카이브와 일치하는 `.sha256` 파일을 빈 폴더에 다운로드합니다. 두 파일의 이름은 변경하지 말고 그대로 유지하세요.

[Linux](#linux-x8664), [macOS](#macos-apple-silicon) 또는 [Windows](#windows-x64)의 검증 단계로 이동하세요. 동일한 단계가 [안정 버전 다운로드](#stable-downloads)에도 적용됩니다.

`dev` 빌드는 매일 06:00 UTC에 예약 실행되며 수동으로도 트리거할 수 있습니다. 특정 플랫폼의 빌드가 실패한 경우 해당 플랫폼 파일이 누락될 수 있습니다. 동일한 태그 아래에서 파일이 교체되므로 설치를 재현해야 한다면 [고정 버전](#versioned-releases-once-tagged)을 사용하세요.

:::tip{title="30초 만에 설치 확인하기"}
`verum`의 압축을 풀거나 빌드한 후 다음 세 가지 명령을 실행해 툴체인, 번들된 SMT 솔버 및 인터프리터가 준비되었는지 확인하세요:

```bash
verum --version              # confirm the active binary version
verum doctor                 # check toolchain, stdlib archive, and environment health
verum run --interp hello.vr  # execute a minimal script (see Hello World)
```

CI에서 경고 발생 시 실패하도록 하려면 `verum doctor --strict`를, 기계 판독 가능한 출력이 필요하면 `verum doctor --json`을 사용하세요.
:::

## 지원 플랫폼 {#supported-platforms}

Linux에서는 `uname -m`을 실행하세요. x64는 `x86_64`를, ARM64는 `aarch64`를 선택합니다. macOS에서는 **이 Mac에 관하여**에서 칩 또는 프로세서를 확인하세요. Windows에서는 **설정 → 시스템 → 정보**에서 **시스템 종류**를 확인하세요. Windows ARM64는 실험적 지원입니다.

| 플랫폼 | 타깃 트리플 | Dev 빌드 |
|---|---|---|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | 매일 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | 매일 |
| macOS Apple Silicon | `aarch64-apple-darwin` | 매일 |
| macOS Intel | `x86_64-apple-darwin` | 매일 |
| Windows x64 | `x86_64-pc-windows-msvc` | 매일 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | 실험적 |
| Linux musl / 기타 | — | 소스에서 빌드 |

이 매트릭스에 없는 환경은 [소스 빌드](#build-from-source)가 필요합니다.

### `verum` 바이너리 자체가 링크하는 대상 {#what-the-verum-binary-itself-links-against}

**호스트 `verum` CLI와 그 인터프리터는 libc 및 기본 시스템 라이브러리를 사용할 수 있습니다.** 배포 요구 사항은 다운로드한 도구가 별도로 설치된 서드파티 라이브러리 없이 문서화된 지원 대상 OS의 클린 설치 환경에서 실행되는 것입니다. 엄격한 zero-libc 계약은 [생성된 AOT 프로그램](#what-programs-compiled-by-verum-build-link-against)에 적용됩니다.

재사용 가능한 [바이너리 빌드 워크플로](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)는 일반적인 Rust GNU/Linux 및 MSVC/Windows 호스트 타깃을 사용합니다. 이 워크플로가 범용 최소 glibc 버전을 보장하거나 클린 시스템 이식성을 증명하는 것은 아닙니다. 의존성은 실제 배포 자산에서 직접 확인해야 합니다.

| 플랫폼 | CLI 호환성 검사 |
|---|---|
| Linux | ELF 인터프리터, `NEEDED` 라이브러리 및 심볼 버전(`readelf -l`, `readelf -d`, `readelf --version-info`)을 지원 배포판 기준선과 비교합니다. |
| macOS | `otool -L` 임포트와 배포 타깃을 확인합니다. 시스템 라이브러리는 사용할 수 있지만 클린 설치 환경에서 외부 Homebrew 경로가 필요해서는 안 됩니다. |
| Windows | 지원되는 Windows 기준선에 대해 PE 임포트(`dumpbin /imports`)를 확인합니다. CLI에서 CRT 사용은 허용되지만 임포트된 각 런타임 구성 요소의 가용성을 검증해야 합니다. |

릴리스별 의존성 조사 결과는 검사된 다운로드를 식별하는 [아티팩트 검사 보고서](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)에 속합니다. 롤링 자산은 변경될 수 있으므로 배포하려는 정확한 바이너리를 확인하세요. 패키징된 실행 파일 하나만으로는 클린 OS와의 호환성이 입증되지 않습니다.

절대 Homebrew 임포트가 포함되면 클린 macOS 요구 사항을 충족하지 못합니다. Linux에서는 필요한 glibc 심볼 버전과 기타 공유 라이브러리를 대상 배포판과 비교하세요. Windows에서는 지원 기준선에서 CRT 가용성을 검증하세요. 별도의 재배포 가능 패키지 설치가 필요하면 배포 요구 사항을 충족하지 못합니다.

소스 빌드에는 [아래](#build-from-source)에 나열된 호스트 도구가 필요하지만, 이러한 빌드 도구는 최종 사용자의 런타임 요구 사항이 아닙니다. [아키텍처 페이지](/ko/docs/architecture/no-libc-architecture)는 CLI 호환성 검사와 엄격한 생성 AOT 검사를 구분합니다.

SMT 백엔드는 바이너리에 번들되어 있으며 기능 프로파일([SMT 라우팅](/ko/docs/verification/smt-routing))을 통해 라우팅되므로 기본 워크플로에는 별도의 솔버 설치가 필요하지 않습니다. `verum audit --external-prover-replay`를 실행할 때는 선택된 외부 증명기를 설치하세요. 기본 선택 항목은 Lean 4, Coq / Rocq 및 Isabelle/HOL입니다. [외부 증명기 검증](/ko/docs/architecture/external-prover-verification)

### `verum build`로 컴파일된 프로그램이 링크하는 대상 {#what-programs-compiled-by-verum-build-link-against}

생성된 AOT 프로그램은 다음의 엄격한 런타임 경계를 준수해야 합니다.

| 타깃 | 필수 런타임 경계 | 진입점 |
|---|---|---|
| Linux | 직접 커널 시스템 콜, libc 없음 | `_start` |
| macOS | `libSystem.B.dylib`; 명시적으로 사용된 GPU 프레임워크가 의존성을 추가함 | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, MSVC CRT / UCRT 없음 | `mainCRTStartup` |
| FreeBSD | 직접 커널 시스템 콜, libc 없음 | `_start` |
| 임베디드 / 베어메탈 | OS 런타임 없음 | 보드 정의(링커 스크립트 `ENTRY` 또는 `[linker].entry_point`) |
| WASM-WASI | WASI 호스트 임포트 | `_start` |

`NoLibcConfig`는 네이티브 링커 구성을 설명하지만, 일부 컴파일러 드라이버 링크는 여전히 기본 라이브러리를 사용할 수 있고 터미널 경로에는 타깃별 마이그레이션 작업이 남아 있습니다. 일반 숫자 출력은 자체 포매터와 공통 타깃 인식 라이터를 사용합니다. 집중적인 생성 코드 검사가 모든 런타임 경로나 게시된 바이너리를 보증하지는 않습니다. 따라서 AOT나 `--static-link`를 선택했다고 해서 libc 비의존(no-libc) 적합성이 증명되는 것은 아닙니다. [검증 절차](/ko/docs/architecture/no-libc-architecture#5-verification-procedure)를 사용해 실제 출력물을 감사하세요. 정적 ELF 주장은 타깃 트리플이나 컴파일 성공에서 외삽할 것이 아니라 생성된 ELF를 직접 검사해야 합니다.

## 아카이브 검증 및 압축 해제 {#dev-builds-rolling-release}

두 파일이 들어 있는 폴더에서 터미널을 엽니다. 사용 중인 시스템에 해당하는 블록을 실행하세요. 아카이브의 SHA-256과 파일 이름을 확인한 뒤 새 `verum-bin` 폴더에 압축을 풀고 해당 복사본을 직접 실행합니다. 이렇게 하면 `PATH`에 있는 이전 복사본을 실수로 테스트하는 일을 방지할 수 있습니다.

체크섬이 일치하지 않으면 중단하고 동일한 릴리스에서 두 파일을 다시 다운로드하세요. 체크섬 일치는 파일 무결성을 확인할 뿐, 누가 파일을 게시했는지는 증명하지 못합니다.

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

### Verum 활성화 및 업데이트 {#staying-current}

안정 버전 아카이브의 경우 `--version`은 앞의 `v`를 제외한 태그(예: `verum X.Y.Z`)를 출력해야 합니다. 어느 디렉터리에서나 `verum`을 사용하려면 `verum-bin`의 절대 경로를 `PATH`에 추가하고 새 터미널을 여세요.

Linux 또는 macOS에서는 `command -v verum`을, PowerShell에서는 `Get-Command verum -All`을 확인하세요. 다른 복사본이 먼저 잡힌다면 `PATH`에서 디렉터리 순서를 바로잡고 `verum --version`을 다시 실행하세요.

업데이트할 때는 새 폴더에서 검사를 반복하고 새 실행 파일이 정상 동작하는 것을 확인한 뒤 `PATH`를 전환하세요.

## 소스에서 빌드 {#build-from-source}

이 경로는 도구 체인을 직접 컴파일합니다. [사전 빌드 매트릭스](#supported-platforms)에 없는 플랫폼이거나, 고정된 안정 레퍼런스가 필요하거나, 컴파일러를 직접 수정하려는 경우에 사용하세요. Verum 컴파일러는 호스트 언어로 작성되었으며 **nightly** 도구 체인이 필요한 불안정(unstable) 기능을 사용합니다. 아래의 호스트 사전 요구 사항을 설치한 후 `cargo build`를 실행하면 컴파일러 빌드와 LLVM 준비가 자동으로 처리됩니다. 이 빌드 자동화가 결과 실행 파일에 공유 라이브러리 의존성이 없음을 의미하지는 않습니다.

### 1. 사전 요구 사항 설치 {#1-install-prerequisites}

Verum 빌드는 Rust 도구 체인과 표준 C/C++ 빌드 필수 도구만 있으면 되며, 첫 빌드 시 `cargo build`가 LLVM 소스 빌드를 포함한 나머지 모든 것을 자동으로 가져옵니다.

| 도구 | 버전 | 비고 |
|---|---|---|
| **Rust nightly** | [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml)에 고정된 정확한 채널 | `cargo`가 툴체인 파일을 읽어 첫 빌드 시 올바른 nightly 버전을 자동으로 다운로드합니다. |
| **C++ 컴파일러** | clang 12+, gcc 9+, 또는 MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 권장 (Make도 동작함) | 빌드 속도가 훨씬 빠릅니다. |
| **Git** | 2.30+ | 서브모듈 가져오기 및 자동 클론되는 네이티브 의존성에 사용됩니다. |
| **디스크** | 약 50 GB 여유 공간 | 대부분은 일시적인 빌드 상태이며, 최종 트리는 약 3 GB 수준으로 자리 잡습니다. |
| **RAM** | 16 GB 권장 | 링크 피크 단계에서 약 12–14 GB가 필요합니다. |

#### 플랫폼별 설치 {#per-platform-install}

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
xcode-select --install        # Apple의 C/C++ 도구 체인
brew install cmake ninja git zstd
```

Apple Command Line Tools가 `clang`, `make`, `ar` 등을 제공하며, 나머지는 Homebrew가 공급합니다. macOS에는 `git`과 `curl`이 이미 포함되어 있습니다.

**Windows:**

저장소 내 네이티브 빌드 스크립트는 네이티브 MSVC 빌드를 지원하지 않습니다. 위의 Linux 설치 방법 중 하나와 함께 **WSL2**를 사용하거나(권장), 다음 패키지를 설치한 **MSYS2 / Git-Bash**를 사용하세요.

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Windows에서 트리 내 LLVM 빌드를 완전히 건너뛰고 싶다면 `VERUM_LLVM_DIR` 환경 변수를 통해 사전 빌드된 LLVM 트리를 지정하세요([문제 해결](#troubleshooting) 참조).

#### rustup + nightly 설치 {#install-rustup-nightly}

아직 `rustup`이 설치되어 있지 않다면 다음을 실행하세요.

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

`rustup`이 설치되면 `cargo`가 저장소 루트의 `rust-toolchain.toml`을 읽어 첫 빌드 시 올바른 nightly 채널을 자동으로 다운로드하므로 수동으로 `rustup default nightly`를 실행할 필요가 없습니다. 또한 툴체인 파일이 적절한 구성 요소(`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`)를 고정하므로 추가 설정 없이도 편집기 통합이 동작합니다.

### 2. 서브모듈과 함께 클론 {#2-clone-with-submodules}

저장소에는 번들 SMT 솔버 소스와 몇 가지 기타 네이티브 구성 요소가 Git 서브모듈로 포함되어 있습니다. 함께 받아오도록 `--recursive`로 클론하세요.

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

이미 `--recursive` 없이 클론했다면 다음을 실행하세요.

```bash
git submodule update --init --recursive
```

### 3. Verum 컴파일러 빌드 및 설치 {#3-build-install-the-verum-compiler}

어느 쪽을 선택해도 동일한 바이너리가 생성되며, `cargo`가 바이너리를 `$PATH`에 자동으로 배치해 주는지 여부만 다릅니다.

**옵션 A — `cargo install` (권장):** 바이너리를 `~/.cargo/bin`(`rustup`이 이미 `$PATH`에 추가해 둠)에 배치합니다.

```bash
cargo install --path crates/verum_cli --force
```

`--force`는 기존 설치를 새로 빌드한 바이너리로 덮어씁니다. 처음 실행하는 경우 이 플래그를 생략할 수 있습니다.

**옵션 B — `cargo build` + 수동 설치:** 바이너리를 `target/release/` 아래에 두고 원하는 위치로 복사할 수 있습니다.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# 또는 sudo 없이 설치:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # 또는 ~/.zshrc
```

어느 경로를 택하든 첫 빌드에서는 동일한 전체 작업이 수행됩니다.

- 번들 SMT 솔버가 컴파일되어 정적으로 링크됩니다.
- 네이티브 LLVM 의존성이 트리 내에 자동으로 빌드 및 설치됩니다(4코어 머신 기준 약 30–60분 소요, cargo `warning:` 줄을 제외하면 조용히 진행).
- 모든 워크스페이스 크레이트가 전체 기본 기능 세트(`default = ["runtime", "embedded-aot", "embedded-studio"]`, 여기서 `runtime`은 `parallel-compilation`, `incremental`, `profiling`, `verification`, `distributed-cache`, `redis-cache`, `ipfs`를 활성화함)와 함께 컴파일됩니다.

번들 SMT 엔진(`verum_smt`), 내장 LLVM AOT 코드 생성(`embedded-aot`), 내장 Verum Studio(`embedded-studio`)를 포함해 사용자에게 노출되는 모든 기능은 기본적으로 켜져 있습니다. `embedded-aot` 또는 `embedded-studio`를 생략하면 내장 AOT 컴파일이나 Studio가 없는 CLI가 빌드되며, 해당 기능이 계속 필요하다면 동반 `verum-aot` / `verum-studio` 바이너리가 필요합니다.

일회성 LLVM 빌드에 더해 Rust 워크스페이스 자체 빌드에 **10–25분** 정도가 소요됩니다. 이후 빌드에서는 변경되지 않은 의존성을 재사용합니다. 컴파일러나 표준 라이브러리를 수정하면 내장 표준 라이브러리 아카이브가 다시 빌드될 수 있으므로 증분 빌드에도 상당한 시간이 걸릴 수 있습니다.

### 4. 확인 {#4-verify}

```bash
verum --version
verum info --all
```

`verum info --all`이 링크된 LLVM 23.1.8 버전과 구성 요소 요약을 출력하는지 확인하세요.

### 사용자 지정 Cargo 기능 빌드 {#custom-cargo-feature-builds}

`verum_cli`는 `default = ["runtime", "embedded-aot", "embedded-studio"]`를 정의하며, 여기서 `runtime`은 `parallel-compilation`, `incremental`, `profiling`, `verification`, `distributed-cache`, `redis-cache`, `ipfs`를 활성화합니다. 정형 검증 엔진(`verum_smt`)은 `verum_cli`의 무조건적인 의존성인 반면, LLVM AOT 코드 생성(`verum_codegen`, `verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`)은 `embedded-aot` 뒤에, Verum Studio(`verum_workbench`)는 `embedded-studio` 뒤에 선택적으로 배치됩니다. `embedded-aot` 또는 `embedded-studio`를 생략하면 내장 AOT 컴파일이나 Studio가 없는 CLI가 빌드됩니다(해당 워크플로를 사용하는 경우 형제 바이너리 `verum-aot` / `verum-studio` 필요).

내장 AOT 코드 생성과 Studio는 유지하면서 선택적 분산 캐시, Redis, IPFS 기능만 제외하려면 `--no-default-features`를 전달하고 원하는 정확한 기능만 활성화하세요.

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

의도적으로 LLVM 없는 인터프리터 전용 호스트 CLI를 원한다면 `embedded-aot`을 제외하고, 트리 내 LLVM 빌드를 건너뛰면서 `embedded-aot`을 유지하려면 `VERUM_LLVM_DIR`로 사전 빌드된 LLVM 23.1.8 설치 경로를 지정하세요.

## 릴리스 선택 {#versioned-releases-once-tagged}

[Verum 릴리스](https://github.com/verum-lang/verum/releases) 페이지를 열고 `vX.Y.Z`와 같은 고정 버전을 선택하세요. `-rc.1` 같은 접미사가 붙은 태그는 프리릴리스를 나타냅니다. `dev` 빌드는 시간이 지남에 따라 바뀝니다. 재현 가능한 설치를 위해서는 정확한 태그, 타깃 트리플 및 아카이브 체크섬을 기록해 두세요.

릴리스에 `downloads.json`이 포함되어 있다면 `channel`이 `stable`이고 `tag`가 선택한 버전과 일치하는지 확인하세요. `downloads`에서 OS와 CPU에 맞는 항목을 선택합니다. `experimental: true`가 표시된 항목은 안정 버전 릴리스에서도 여전히 실험적 지원 상태입니다.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

`filename`에 지정된 파일을 다운로드하세요. 압축을 풀기 전에 해당 파일의 SHA-256을 `sha256` 또는 `SHA256SUMS`와 비교하세요. `stdlib_sha256`은 실행 파일에 내장된 표준 라이브러리를 식별합니다. 패키지 보고서 `<filename>.stdlib.json`은 아카이브 검사, 스크립트 실행 및 유효하지 않은 스크립트에 대한 진단 결과를 기록합니다.

## 설치 확인 {#verify-the-install}

이제 `PATH`에 있는 버전을 압축 해제 후 확인한 버전과 비교하세요. `verum info --all`은 컴파일러 구성 요소, 기능 및 링크된 LLVM 버전을 나열합니다. 더 짧은 보고서를 보려면 `verum info`와 함께 `--features` 또는 `--llvm`을 사용하세요.

```bash
verum --version
verum info --all
```

### 설치 상태 점검 {#check-installation-health}

프로젝트 디렉터리에서 `verum doctor`를 실행하세요. 이 명령은 설치 상태, 캐시, 콘텐츠 저장소 및 권한 문법을 점검합니다. 현재 디렉터리에서만 `verum.lock`을 읽으며, 해당 파일이 없으면 `project_lockfile`은 검사를 건너뛰었다는 메모와 함께 통과로 보고합니다.

```bash
verum doctor
verum doctor --json --strict
```

CI에서는 한 줄당 하나의 JSON 객체를 파싱하세요. 각 점검 항목에는 `id`, `status`, `summary`가 포함되며 `hint`가 포함될 수도 있습니다. 읽을 수 없는 잠금 파일과 같은 경고는 일반적으로 종료 코드를 `0`으로 두지만, `--strict`를 사용하면 `1`이 됩니다. 실패한 점검은 어느 모드에서나 `2`를 반환합니다.

[CLI 상태 점검 및 진단](/ko/docs/tooling/cli#health-diagnostics-verum-doctor)

### 검증 스택 진단 {#diagnose-the-verification-stack}

사용 가능한 엔진, 기능 및 전략을 살펴보려면 `verum smt-info`를 실행하세요. `verum smt-info --json`은 단일 JSON 객체를 반환합니다. 누락된 기능을 조사하기 전에 `engines`와 `capabilities`를 먼저 확인하세요. 이 보고서는 프로젝트의 증명을 검사하거나 타임아웃 설정을 표시하지는 않습니다.

```bash
verum smt-info
verum smt-info --json
```

## 셸 자동 완성 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — $fpath에 있는 디렉터리에 한 번 설치
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions`는 `bash`, `zsh`, `fish`, `powershell`, `elvish` 중 하나를 받습니다. 설치된 바이너리에서 지원하는 선택지를 확인하려면 `verum completions --help`를 실행하세요.

## Verum 프로그램 크로스 컴파일 {#cross-compiling-verum-programs}

프로젝트에서는 `--target`, `--target-cpu`, `--target-features`가 `[llvm]`의 해당 필드를 각각 재정의합니다. `[cross_compile]`은 대상, sysroot 또는 링커를 선택하지 않습니다.

링크 전에 재배치 가능한 오브젝트를 검사하려면 `--emit-obj`를 사용하세요. WASI 예제는 오브젝트 생성 후 종료합니다. 실행 가능한 모듈을 만들려면 적절한 시작 코드와 함께 별도로 링크해야 합니다.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

운영체제 없이 실행하는 정적 ELF에는 보드용 링커 스크립트와 시작 오브젝트 파일이 필요합니다. 자세한 내용은 다음 문서를 참고하세요. [크로스 컴파일](/ko/docs/tooling/build-system#cross-compilation)

## 프로젝트 매니페스트 (`verum.toml`) {#project-manifest-verum-toml}

프로젝트는 `verum.toml` 매니페스트를 사용합니다(대소문자를 구분하는 파일 시스템에서는 대문자 시작 `Verum.toml`도 허용됨). 최상위 섹션은 `[verum]`이 아니라 `[cog]`입니다.

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# 예: http = "1.0"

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

활성 상태인 다른 섹션에는 `[dev_dependencies]`, `[build_dependencies]`, `[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`, `[linker]`(`[linker].lto = "thin" | "full"` 포함), `[types]`, `[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`가 있습니다. 재정의할 필드만 작성하면 되며 기본값은 내장되어 있습니다.

매니페스트 파서는 `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` 및 향후 확장용 `[build]` 키(`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`)도 허용하지만 현재 코드 생성에서는 작동하지 않습니다. 활성 최적화, 타깃 및 LTO 제어를 위해서는 `[profile.*]`, `[llvm].target_triple`(또는 CLI `--target`), 그리고 `[linker].lto`를 사용하세요. `[build]` 내에서는 `strict_codegen`과 `windows_subsystem`이 빌드 파이프라인에 실제로 연결되어 있습니다.

`verum.toml` 내부에서 특정 `verum` 도구 체인 버전을 고정하는 것은 지원되지 않으므로 설치 레이어에서 바이너리를 고정하세요.

## IDE 통합 {#ide-integration}

### VS Code {#vs-code}

마켓플레이스에서 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)를 설치하거나 터미널에서 다음 명령을 실행하세요. 이 확장은 VS Code 1.150 이상이 필요합니다.

```bash
code --install-extension MaximSereda.verum-vscode
```

확장은 `$PATH`에서 `verum`을 자동으로 감지하고 모든 `.vr` 파일에 대해 `verum lsp`를 시작합니다. 전체 기능 목록, 명령, 구성 및 문제 해결 방법은 **[VS Code 확장](/ko/docs/tooling/vscode-extension)**을 참조하세요.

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

## 제거 {#uninstall}

아카이브 설치의 경우 `PATH`에서 `verum-bin` 경로를 제거하세요. 폴더를 삭제하기 전에 압축 해제된 파일만 들어 있는지 확인하세요. Cargo 설치의 경우 `cargo uninstall verum_cli`를 사용하세요. 바이너리를 수동으로 복사했다면 해당 경로를 확인한 뒤 그 복사본만 삭제하세요.

컴파일러를 제거한 뒤에도 사용자 디렉터리 `~/.verum/`은 남아 있습니다. 여기에는 설정, 서명 키, 검증 통계, 캐시(컴파일된 스크립트 실행 파일 포함), 그리고 `verum stdlib install`로 설치한 선택적 표준 라이브러리 소스 SDK가 들어 있을 수 있습니다. 해당 디렉터리를 삭제하기 전에 필요한 설정이나 키를 백업해 두세요. 프로젝트 소스 파일은 각자의 디렉터리에 위치합니다.

## 문제 해결 {#troubleshooting}

### 릴리스 아카이브 URL에서 `404: Not Found` 발생 {#404-not-found-on-the-release-archive-url}

[릴리스 페이지](https://github.com/verum-lang/verum/releases)에서 정확한 태그와 파일 이름을 확인하세요. 태그가 존재하더라도 아카이브가 누락되어 있을 수 있습니다. 사용 중인 플랫폼이 제공되지 않는다면 [소스 빌드](#build-from-source)를 사용하세요.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

저장소의 `rust-toolchain.toml`은 nightly 채널을 고정하고 있으며 첫 빌드 시 `rustup`이 이를 다운로드하려고 시도합니다. 다운로드가 실패하면 다음을 확인하세요.

* `rustup`이 설치되어 있는지 확인합니다(`rustup --version`).
* `rustup`이 `https://static.rust-lang.org`에 연결할 수 있는지 확인합니다(프록시 / 사내 방화벽 문제).
* 수동 설치를 시도합니다: `rustup toolchain install nightly`.

### 네이티브 빌드가 중간에 실패함 {#native-build-fails-partway-through}

첫 `cargo build`는 트리 내 LLVM 빌드를 자동으로 실행합니다. 이 과정에서 실패하면 대개 Verum 버그가 아니라 누락된 사전 요구 사항 때문입니다. 흔한 실패 원인과 설치할 항목은 다음과 같습니다.

* `cmake: command not found` — 1단계의 플랫폼별 안내에 따라 CMake(3.20+)를 설치하세요.
* `ninja: command not found` — Ninja를 설치하세요(또는 `gmake` / `make`를 사용하면 CMake가 폴백합니다).
* `c++: command not found` / `error: invalid C++ compiler` — 플랫폼의 C++ 도구 체인을 설치하세요(Debian 계열은 `build-essential`, macOS는 `xcode-select --install`, Windows는 MSYS2의 `mingw-w64-x86_64-gcc`).
* `No space left on device` — LLVM 빌드에는 약 50 GB의 임시 디스크 공간이 필요하므로 `target/`과 `llvm/build/`를 정리하고 여유 공간을 확보하세요.
* 링크 중 OOM killer로 빌드가 중단됨 — `cargo build` 전에 `CMAKE_BUILD_PARALLEL_LEVEL=2`(또는 더 낮은 값)을 설정해 병렬 링크 단계의 메모리 사용량을 제한하세요.

LLVM 설치가 끝났는데도 빌드가 계속 오류를 내면 다음을 확인하세요.

```bash
ls llvm/install/bin/llvm-config   # 존재해야 함
```

자동 빌드 후 `llvm-config`가 없다면 스크립트가 도중에 종료된 것입니다. `llvm/build.log`에서 원인을 확인하고 문제를 해결한 뒤 `cargo build`를 다시 실행하면 중단된 지점부터 빌드가 재개됩니다.

### 사전 빌드된 LLVM으로 빌드 지정 {#pointing-the-build-at-a-prebuilt-llvm}

(`llvm/llvm.toml`의 project / target / `MinSizeRel` 구성과 일치하는) Verum 호환 LLVM 23.1.8 트리가 이미 있다면 `VERUM_LLVM_DIR`을 내보내 자동 빌드를 건너뛸 수 있습니다.

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

`VERUM_LLVM_DIR`에 절대 설치 경로를 지정하세요. 해당 디렉터리 안의 `bin/llvm-config --version`이 정확히 `23.1.8`을 출력하는지 확인하세요. 헤더, 정적 라이브러리 및 도구는 동일한 릴리스에서 나와야 합니다. 외부 비트코드 파이프라인의 경우 `VERUM_LLVM_BIN_DIR`로 일치하는 `llvm-link`, `opt`, `llc`가 들어 있는 별도 디렉터리를 선택할 수 있습니다.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

이 오류는 다운로드한 호스트 실행 파일의 의존성 문제를 나타냅니다. `readelf --version-info`와 `readelf -d`로 해당 실제 자산을 검사하세요. 모든 롤링 빌드에 대해 확립된 범용 최소 glibc 버전은 없습니다. 호환되는 호스트 빌드를 사용하거나 시스템 도구 체인으로 [소스에서 빌드](#build-from-source)하세요. 현재 릴리스 매트릭스는 별도의 musl 자산 없이 GNU/Linux 트리플만 제공합니다. 호스트 CLI의 libc 의존성은 허용되지만, 그 심볼 버전은 명시된 OS 기준선과 일치해야 합니다. 이는 [생성된 AOT 프로그램에 대한 엄격한 libc 비의존 요구 사항](/ko/docs/architecture/no-libc-architecture)과는 별개입니다.

### macOS: "확인되지 않은 개발자가 배포했기 때문에 열 수 없습니다" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Gatekeeper를 활성화된 상태로 유지하세요. macOS에서 개발자를 확인할 수 없는 경우 [Apple 안내 문서](https://support.apple.com/en-us/102445)를 검토하세요. 출처를 확인할 수 없다면 바이너리를 열지 말고 [소스에서 빌드](#build-from-source)하세요.

### `verum: command not found` {#verum-command-not-found}

로컬 실행 파일인 `./verum-bin/verum --version` 또는 PowerShell에서 `.\verum-bin\verum.exe --version`으로 테스트하세요. 정상 동작한다면 [PATH](#staying-current)를 확인하세요.

### SMT 검증 시간 초과 {#smt-verification-times-out}

매니페스트에서 의무(obligation)별 타임아웃을 늘리세요.

```toml
[verify]
solver_timeout_ms = 10000
```

더 높은 CLI 타임아웃을 초 단위로 전달하거나(`verum verify --timeout 180`, 기본값 `120`초), 단일 함수에 `timeout`(밀리초 단위)으로 어노테이션을 지정할 수 있습니다.

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### 사내 프록시가 다운로드를 차단함 {#corporate-proxy-blocks-the-download}

`curl`은 `https_proxy` / `HTTPS_PROXY`를 따릅니다.

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

`cargo`와 `rustup`도 마찬가지로 크레이트와 도구 체인을 가져올 때 표준 `HTTPS_PROXY` 환경 변수를 따릅니다.

## 다음 단계 {#next-steps}

- **[Hello, World](/ko/docs/getting-started/hello-world)** — 첫 번째 프로그램을 작성하고 실행합니다.
- **[멘탈 모델과 로제타 스톤](/ko/docs/getting-started/mental-model)** — Rust, TypeScript, Go, C++와의 1:1 문법 비교표 및 다섯 가지 핵심 패러다임 전환.
- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 맥락 속에서 살펴보는 주요 기능.
- **[프로젝트 구조](/ko/docs/getting-started/project-structure)** — `verum.toml`, 모듈, cog 패키지, 작업 공간 레이아웃.
- **[CLI 참조](/ko/docs/reference/cli-commands)** — 모든 실제 하위 명령과 플래그.
