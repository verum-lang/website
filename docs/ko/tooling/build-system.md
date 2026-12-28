---
sidebar_position: 2
title: 빌드 시스템
description: "Verum 문서: 빌드 시스템."
locale: "ko"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/ko/docs/tooling/build-system"
---

# 빌드 시스템 {#build-system}

`verum build`는 증분 실행 및 병렬 실행과 함께 전체 컴파일 파이프라인
([아키텍처](/ko/docs/architecture/compilation-pipeline) 참조)을 실행합니다.

## 빠른 시작 {#quick-start}

`verum run --interp` 또는 `verum build` 환경에서 컴파일 타임 상수(`const`)와 소스 메타데이터(`@file()`)를 사용하는 최소한의 독립 실행형 모듈을 검증해 보겠습니다:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## 프로파일 {#profiles}

세 가지 내장 프로파일:

- **`dev`** (기본값) — 빠른 컴파일, 디버그 정보, CBGR(권한 기반 세대 참조) 활성화, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (기본값), 선택적 LTO(`--lto` / `[linker].lto`), 이스케이프 승격된 CBGR(`--cbgr` / `[cbgr]`).
- **`bench`** — 프로파일링을 위해 디버그 심볼을 유지하는 릴리스 최적화.

### 프로파일 비교 {#profile-comparison}

| 프로파일 | 호출 명령 | 최적화 | 디버그 정보 | CBGR 및 검증 기본값 |
|---|---|---|---|---|
| `dev` | `verum build` | 빠른 컴파일 (`opt_level = 0`) | 활성화 | 전체 CBGR 검사, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (기본값) + `--lto` / `[linker].lto` | 비활성화 | 이스케이프 승격된 CBGR |
| `bench` | `verum bench` | `-O3` | 활성화 (프로파일러용) | 심볼 테이블이 포함된 릴리스 최적화 |

`opt_level = 0`이어도 `verum build --release`는 `[profile.release.linker]`를 사용하고 실행 파일을 `target/release/`에 씁니다. `dev` 프로파일은 `[profile.dev.linker]`와 `target/debug/`를 사용합니다.

전체 매니페스트 스키마(`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`)는 **[`verum.toml` 레퍼런스](/ko/docs/reference/verum-toml)**를 참조하십시오.

`verum.toml`에서 사용자 지정 설정을 구성할 수 있습니다(`Profile`의 `[profile.<name>]` 필드):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # force clean build per change

[profile.release.linker]
lto           = "thin"         # none | thin | fat (active LTO control)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]`은 매니페스트 호환성을 위해 `lto`, `codegen_units`,
`cbgr_checks`도 파싱하지만, 이 세 가지 프로파일 수준 키는 아직
`NewCompilerOptions`에 연결되어 있지 않습니다 — LTO는 `--lto` 또는
`[linker].lto` / `[profile.release.linker].lto`로, CBGR 모드는 `--cbgr` 또는
`[cbgr]`로 구성하십시오.

## 증분 컴파일 {#incremental-compilation}

컴파일 캐시는 `target/` 및 `.verum/` 아래의 전용 디렉터리에 분산 저장됩니다:

- `target/.verum-cache/core/` — 사전 컴파일된 표준 라이브러리 코어 아카이브 캐시.
- `target/.verum-check-cache/v1.bin` — 소스 및 의존성 다이제스트를 키로 사용하는 증분 검사 캐시.
- `target/aot-object-cache/` — 캐시된 AOT 오브젝트 파일.
- `.verum/verify-cache` — 캐시된 SMT 검증 판정 결과.

정확한 무효화 규칙은 **[아키텍처 → 증분 컴파일](/ko/docs/architecture/incremental-compilation)**을 참조하십시오.

## 병렬 처리 {#parallelism}

- **추론**: `rayon`을 통한 모듈별 병렬 처리.
- **VBC 및 LLVM 코드 생성**: 모듈 및 함수 전반에 걸친 병렬 로워링(lowering)과 LLVM 백엔드 패스.
- **SMT 검증**: 증명 의무별 병렬 처리, 공유 캐시 사용.

`verum build -j 16`은 병렬 수준을 명시적으로 지정합니다.

## 크로스 컴파일 {#cross-compilation}

`--target <triple>`은 코드 생성 대상을 지정하며 `Verum.toml`의 `[llvm].target_triple`보다 우선합니다. 둘 다 생략하면 호스트 플랫폼을 사용합니다. `[linker].target`만으로는 코드 생성 대상을 변경할 수 없습니다. 실행 파일을 만들려면 대상 플랫폼을 지원하는 링커도 필요합니다. 코드를 살펴보거나 보드 제조사의 링커를 쓰려면 링크 전에 빌드를 종료하세요.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

`verum build --target thumbv7em-none-eabi`로 정적 ELF 펌웨어 이미지를 링크하려면 `Verum.toml`에 보드용 파일 두 개를 모두 지정하세요. 상대 경로의 기준은 매니페스트 디렉터리입니다.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld`는 메모리 배치를 정의합니다. 재배치 가능한 `startup.o`는 대상과 일치해야 하고, 리셋 핸들러를 내보내고 실행 가능한 섹션에서 `verum_main`을 참조해야 합니다. 핸들러는 `entry_point`에 지정하거나 스크립트에서 `ENTRY(Reset_Handler)`로 지정하세요. Thumb에서는 진입 주소의 비트 0이 1이어야 합니다.

내장 ELF 링커 LLD를 사용하고 환경 변수 `VERUM_USE_SYSTEM_LINKER`를 해제하세요. 라이브러리, 검색 경로, 심벌 내보내기, `extra_flags`, 링크 시점 최적화(LTO), `--strip`은 제외하세요. 링크 시 ELF 구조를 검사합니다. 부팅과 메모리 초기화는 실제 보드에서 테스트하세요.

[설치 → Verum 프로그램 크로스 컴파일](/ko/docs/getting-started/installation#cross-compiling-verum-programs)

## 빌드 스크립트 — 의도적으로 제공하지 않음 {#build-scripts-there-are-none-on-purpose}

Verum에는 `build.vr`도 없고 빌드 스크립트 단계도 없습니다. 빌드 스크립트는
타입 체커가 볼 수 없는 별도의 프로그램으로서 stdout 규약을 통해 빌드와 통신합니다.
대신 빌드 스크립트가 보통 담당하던 두 가지 역할은 여기에서 일급 언어 구문으로 제공됩니다.

**네이티브 라이브러리**는 사용하는 위치에 선언되며, 링크 라인은 그 선언으로부터 도출됩니다:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**컴파일 타임 애셋 읽기 및 코드 생성**은 `meta` 함수로 처리되며, 컴파일 중에 실행되고
다른 모든 함수와 동일하게 타입 검사를 받습니다. `BuildAssets`는 읽기 전용이며
프로젝트 디렉터리로 제한되고, `CompileDiag`는 누락된 입력을 프로세스 실패 대신
실제 진단 메시지로 변환합니다:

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

`meta` 함수가 실행되는 시점은 [meta/staging](/ko/docs/language/meta/staging)을,
데이터를 읽는 대신 코드를 생성하는 방법은 [meta/token-api](/ko/docs/language/meta/token-api)를 참조하십시오.

## 피처 {#features}

Cargo 스타일의 피처 플래그:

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

## 링킹 {#linking}

일반적인 경우는 CLI 플래그로 처리하며, 플랫폼별 재정의는 `[linker]` 매니페스트
섹션에서 다룹니다.

**빠른 전환 옵션** (CLI 플래그와 1대1로 매핑됨):

```bash
verum build --lto thin            # link-time optimisation
verum build --lto full            # max wins, longer link
verum build --static-link         # request static linking; inspect the output
verum build --strip               # strip all symbols
verum build --strip-debug         # strip only debug info, keep names
```

**매니페스트 섹션**:

```toml
[linker]
# Global defaults
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Per-platform overrides — merged with the global defaults on the
# matching target.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

명시적으로 요청된 외부 라이브러리는 프로그램의 의존성으로 남습니다.
`--static-link`나 외부 라이브러리의 정적 포함만으로는
[libc 비의존 적합성](/ko/docs/architecture/no-libc-architecture)이 입증되지 않습니다.

프로파일 범위 재정의(프로덕션 최적화는 `release`에서만 적용됨):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

주어진 빌드의 우선순위: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## 중간 산출물 내보내기 {#emitting-intermediate-artefacts}

컴파일러의 출력을 단계별로 검사해야 할 때 사용합니다:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, human-readable)
verum build --emit-bc       # → *.bc    (LLVM bitcode, for external LTO)
verum build --emit-types    # → source-adjacent *.vtyp (restricted type snapshot)
verum build --emit-vbc      # → *.vbc.txt (VBC disassembly)
verum build --keep-temps    # don't delete scratch files after build
```

`-o` 또는 `--output`을 생략하면 개별 소스 파일 옆에 `.o` 또는 `.s`가 생성됩니다. 프로젝트에서 `--emit-obj`는 `target/debug/<cog>.o` 또는 `target/release/<cog>.o`를 생성하며 `--emit-asm`은 `src/` 디렉터리와 같은 위치에 `src.s`를 생성합니다.

`--emit-obj`와 `--emit-asm`은 각각 링크 전에 빌드를 종료합니다. `--emit-obj`는 `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-vbc`와 별도로 실행하세요. `--emit-llvm`이나 `--emit-bc`를 사용하면 링크 단계까지 진행할 수 있습니다.

`--emit-types`는 입력 소스 옆에 선택적 `.vtyp` 스냅샷을 내보냅니다.
이 소스 추출기는 제한된 명시적 타입 주석 집합만 지원합니다.
제네릭 또는 컨텍스트 의존 선언, 추론된 반환 타입, 임포트된 선언 식별자 등
보존할 수 없는 계약에 대해서는 오류를 보고합니다. 암묵적 프렐류드(prelude)도
임포트에 해당하므로, 이를 사용하는 일반 모듈은 아직 이 내보내기 도구에서 지원되지 않습니다.
내보내기 오류를 성공적인 스냅샷으로 간주해서는 안 됩니다. 표준 라이브러리
VBC(Verum 바이트코드) 아카이브와 그 타입 검사 메타데이터는 별도의 형식을 사용합니다.

## 품질 저하 시 빌드 오류 처리 {#degradation-is-a-build-error}

컴파일러가 작업을 제대로 수행할 수 없을 때는 링크된 뒤 이상하게 동작하는
결과물을 만드는 대신 즉시 중단합니다. 두 가지 예를 들면, 단형화(monomorphisation)가
실패하면 제네릭 호출 지점이 소거된 본문으로 해석되고, 시그니처 충돌이 발생하면
함수가 본문 없이 선언만 남게 됩니다. 그러면 바이너리는 링크되지만 호출 시
쓰레기 값을 만나게 됩니다. 두 경우 모두 빌드가 실패하며 메시지에 해당 위치가 표시됩니다.

상위 변경 사항을 이분 탐색(bisect)하거나, 한 부분의 저하를 이해하고 허용한 상태로
빌드를 출하해야 하는 등 기존의 관대한 동작이 필요하다면 명시적으로 요청하십시오:

```bash
verum build --lenient          # degraded sites warn instead of failing
```

이 플래그는 프로세스 전역에 적용되는 의도적인 선택입니다. 가능한 한 보고된
위치를 수정하는 것을 권장하며, `--lenient`는 이번 한 번만 품질 저하를
허용하기로 결정한 경우에만 사용하십시오.

## 출력 {#output}

```
target/
├── debug/
│   ├── myprog                     # executable
│   └── deps/                      # dependency artefacts
├── release/
│   └── myprog                     # optimised native binary
├── bench/drivers/                 # `verum bench --aot` synthesised drivers
├── test/
│   └── pbt-regressions.json       # PBT regression database
├── aot-object-cache/              # AOT object-file cache
├── .verum-cache/core/             # precompiled stdlib core cache
└── .verum-check-cache/v1.bin      # incremental check cache
```

`verum test --coverage`는 `target/test/coverage/` 아래에 LLVM `.profraw` /
`.profdata` 파일을 방출하는 대신 `__verum_coverage_counters`를 통해 메모리에서
분기(branch) 및 라인(line) 카운터를 수집합니다.

## `cargo` 스타일 워크스페이스 {#cargo-like-workspace}

```toml
# verum.toml at workspace root
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig`(`verum workspace`)는 현재 `members`와 `exclude`를 읽습니다.
`default-members` 및 `[workspace.dependencies]` 같은 키는 아직 `Config::load`에
연결되어 있지 않습니다. 워크스페이스 멤버들은 하나의 락파일을 공유합니다.

## 참고 {#see-also}

- **[Cog 패키지](/ko/docs/tooling/cog-packages)** — 배포.
- **[verum.toml 레퍼런스](/ko/docs/reference/verum-toml)** — 매니페스트 스키마.
- **[아키텍처 → 컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)**
  — `verum build`가 실제로 수행하는 작업.
