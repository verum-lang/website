---
sidebar_position: 6
title: Verum.toml
description: "Verum 문서: Verum.toml."
locale: "ko"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/ko/docs/reference/verum-toml"
---

# `Verum.toml` — 매니페스트 레퍼런스 {#verum-toml-manifest-reference}

표준 프로젝트 매니페스트는 `Verum.toml`입니다. CLI는 레거시 철자인 `verum.toml`도 읽을 수 있으며, 두 파일이 모두 존재하는 경우 표준 파일을 우선합니다. 프로젝트 스캐폴딩 도구는 여전히 소문자 철자로 파일을 생성합니다. 프로젝트당 하나의 매니페스트만 유지하시기 바랍니다.

이 페이지는 호스트 CLI 스키마를 설명합니다. Verum 측의 [`core.cog.manifest` API](/ko/docs/stdlib/cog#manifest)는 별도의 스키마를 가지며 호스트 CLI가 사용하는 파서가 아닙니다.

## 빠른 시작 {#quick-start}

프로젝트의 `Verum.toml` 매니페스트와 함께 Verum 코드에서 dev 및 release 프로파일 설정을 모델링해 보겠습니다:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## 최소 예제 {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — 패키지 식별 정보 {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # 필수
version     = "0.1.0"                # 필수
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

`[cog]` 섹션은 메타데이터 전용입니다. `edition`, `profile`, `rust-min`, `readme`, `documentation`, `verification`은 인식되지 **않는** 필드이며, 이에 해당하는 개념은 아래의 각 섹션에 위치합니다.

## `[language]` — 언어 프로파일 {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| 프로파일 | `unsafe` | 의존 타입 | 대상 사용자 |
|---------|--------|-----------------|-----------------|
| `application` (기본값) | ✗ | 선택적 활성화(opt-in) | 사용자의 ~80% — `unsafe` 없음, 정제 타입 + 런타임 검사 |
| `systems`               | ✓ | ✓ | 할당자, 드라이버, OS 코드 |
| `research`              | ✗ | ✓ + 필수 검증 | 증명 비중이 높은 코드(정형 증명, `unsafe` 없음) |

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

`dev-dependencies`가 아니라 **밑줄(`_`)** 표기인 `dev_dependencies`를 사용한다는 점에 유의하십시오.

세부 의존성 필드는 `version`, `path`, `git`, `branch`, `tag`, `rev`, `features`, `optional`, `default-features`(별칭 `default_features`)입니다. `ipfs`, `registry`, `package`, `workspace`를 포함하여 알 수 없는 필드는 거부됩니다.

소스 배포를 위해서는 `[dependencies]`의 모든 항목에 명시적이고 유효한 버전 요구사항이 필요합니다. 세부 항목은 기능(feature) 목록과 두 불리언 옵션을 모두 보존합니다. 버전이 명시되어 있더라도 소스 필드(`path`, `git`, `branch`, `tag`, `rev`)는 거부되며, 배포 시 이를 다시 쓰지 않습니다. 명시적인 `"*"`는 허용되지만 버전이 누락되면 오류가 됩니다. [Cog 패키지](/ko/docs/tooling/cog-packages#dependencies)를 참조하십시오.

### 버전 요구사항 {#version-requirements}

배포 시 Cargo 호환 버전 요구사항을 허용합니다.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — 정확히 `1.4.2`.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — 명시적 범위.
- `0`과 `^0`은 안정 버전 `0.x`를 허용합니다. `^0.0`은 안정 버전 `0.0.x`를 허용합니다.

단일 와일드카드(`*`, `x` 또는 `X`) 또는 쉼표로 구분된 최대 32개의 비교식을 지정할 수 있습니다. 모든 비교식이 참이어야 합니다. 연산자와 쉼표 앞뒤에 ASCII 공백을 넣을 수 있습니다. 빈 문자열, `||`, `>=1.4 <2.0`은 유효하지 않습니다. [프리릴리스 매칭](/ko/docs/stdlib/base#version-requirements)을 참조하십시오.

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI는 `verum build --features gpu`와 `--all-features`를 허용합니다. 배포 시 기능 선언과 의존성 옵션이 보존됩니다. 소비자에 의한 선택적 의존성 활성화, 기본 기능(default features), 전이적 기능 통합(transitive feature unification)은 아직 완전히 통합되지 않았으므로, 이 필드를 선언하더라도 모든 의존성 간선(edge)이 올바르게 선택된다는 것을 보장하지는 않습니다.

## `[build]` — 기본 빌드 설정 {#build-basic-build-settings}

```toml
[build]
# 활성 설정
windows_subsystem = "console"        # console | gui (Windows PE 전용; CLI --windows-subsystem이 재정의)
strict_codegen    = false            # 버그성 관대한 건너뛰기를 하드 오류로 승격 (--strict-codegen이 재정의)

# 향후 지원 예정 설정 (파싱 및 검증만 수행되며, 아직 빌드 파이프라인에 연결되지 않음)
target            = "native"         # 활성 제어: [llvm].target_triple 또는 CLI --target
opt_level         = 2                # 활성 제어: [profile.<dev|release>].opt_level
incremental       = true             # 향후 지원 예정
lto               = false            # 활성 제어: [linker].lto 또는 CLI --lto
codegen_units     = 16               # 향후 지원 예정
panic             = "unwind"         # 향후 지원 예정 (unwind | abort)
```

:::note{title="활성 [build] 필드와 향후 지원 예정 [build] 필드"}
`[build]` 아래에서 빌드 파이프라인에 실제로 연결된 필드는 `windows_subsystem`과 `strict_codegen`뿐입니다. 나머지 필드(`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`)는 매니페스트 로더가 파싱 및 검증하여 기본값이 아닌 값으로 설정되면 디버그 진단을 내보내지만, 아직 코드 생성에는 영향을 미치지 않습니다. 실제 제어에는 `[llvm].target_triple` / `--target`, `[profile.<dev|release>].opt_level`, `[linker].lto` / `--lto`를 사용하십시오.
:::

`windows_subsystem`은 Windows PE 실행 파일이 시작 시 콘솔 창을 할당할지 여부를 제어하며(`/SUBSYSTEM:CONSOLE` 대 `/SUBSYSTEM:WINDOWS`), 비-Windows 타겟에서는 무시됩니다. 우선순위는 `--windows-subsystem`, `[build].windows_subsystem`, `fn main`의 소스 수준 `@gui` / `@console` 어트리뷰트, 그리고 `console` 순서입니다.

`strict_codegen = true`는 VBC(Verum 바이트코드) 로워링(lowering) 중 발생하는 버그성 관대한 건너뛰기(lenient skip)를 하드 빌드 오류로 승격시키면서, 본질적으로 환원 불가능한 건너뛰기(irreducible skip)는 계속 허용합니다. 우선순위는 `VERUM_STRICT_CODEGEN=1`, `--strict-codegen`, `[build].strict_codegen`, 그리고 `false` 순서입니다.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

프로파일별 재정의 설정입니다. `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]`의 네 가지 하위 테이블이 존재하며, 각각 동일한 10개의 선택적 키를 가집니다.

```toml
[profile.release]
tier             = "1"               # "0" 인터프리터 | "1" AOT (별칭 허용)
verification     = "certified"       # 아래 "검증 수준" 표 참조
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # 생략 시 컴파일러가 선택
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier`는 인터프리터 모드의 경우 `"0"`, `"interpreter"`, `"interp"` 문자열을, AOT 모드의 경우 `"1"`, `"aot"`, `"release"`, `"native"` 문자열을 허용합니다. `cbgr_checks`는 케밥 케이스(kebab-case)이며 [3티어 참조 모델](/ko/docs/language/cbgr)에 대응합니다. `optimized`는 이스케이프 분석이 안전하다고 증명할 수 있는 검사를 생략할 수 있게 하며, `proven`은 증명되지 않은 부분만 검사하고, `audit-points`는 검사를 경계 지점으로만 제한합니다. 모든 키와 하위 테이블은 선택 사항이며, `[profile.release]`가 없으면 컴파일러의 릴리스 기본값으로 대체됩니다.

### 검증 수준 — 13단계 전략 사다리 {#verification-levels-fourteen-strategy-ladder}

모든 `[profile.*]` 하위 테이블의 `verification` 필드는 14개의 소문자 문자열 중 하나를 허용합니다. 이는 문법에서 허용하는 13개의 검증 전략과 도구 측 전용 센티넬인 `none`으로 구성됩니다. 전략들은 엄격하게 단조 증가하는 ν-서수 사다리(ν-ordinal ladder) 상에 정렬되어 있으므로, 승격은 항상 한 방향(완화 → 엄격)으로만 검사됩니다.

`VerificationLevel`은 밑줄 없는 소문자 배리언트 이름으로 역직렬화되므로, `[profile.*].verification`에서는 세 가지 다중 단어 전략을 밑줄 없이(`complexitytyped`, `coherentstatic`, `coherentruntime`) 표기하는 반면, 소스 수준의 `@verify(...)` 어트리뷰트는 문법의 밑줄 표기(`complexity_typed`, `coherent_static`, `coherent_runtime`)를 사용합니다. `[verify].default_strategy`는 아홉 개의 솔버/검증 전략(`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)에 대해서만 유효성을 검증하며, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`는 거부합니다.

| `[profile.*].verification` | `@verify(...)` 표기 | ν-서수 | 전략 | 선택 기준 |
|----------------------------|-------------------------|:---------:|----------|--------------|
| `none` | *(도구 전용)* | — | 검사 안 함 (도구 전용 센티넬 — `@verify(...)` 어트리뷰트에 대응하지 않음) | 자동 선택되지 않으며, 명시적 재정의 시에만 사용합니다. |
| `runtime` | `runtime` | 0 | 런타임 어설션; 정형 증명 없음 | `application` 프로파일의 기본값입니다. |
| `static` | `static` | 1 | 데이터 흐름 + CBGR(권한 기반 세대 참조) | SMT 없이 자명하게 결정 가능한 정제 타입에 사용합니다. |
| `fast` | `fast` | 2 | 단축된 타임아웃(목표당 ≤ 100 ms)을 사용하는 능력 라우터(capability router) | UNKNOWN 허용; 반복 개발 단계에 적합합니다. |
| `complexitytyped` | `complexity_typed` | < ω (n) | 유계 산술 검증(V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); 다항 시간; CI ≤ 30 s | 암호 프로토콜, 실시간, 임베디드 코드에 적합합니다. |
| `formal` | `formal` | ω | 전체 SMT 검증 (기본 전략) | `research` 프로파일의 `dev` 기본값입니다. |
| `proof` | `proof` | ω + 1 | 사용자 전술 블록 + 커널 재검사 (SMT보다 우위; 귀납법 허용) | 정리 및 기초 보조정리에 적합합니다. |
| `thorough` | `thorough` | ω · 2 | 확장된 타임아웃을 사용하는 포트폴리오 경합; 필수 `decreases` / `invariant` / `frame` | 누락된 명세를 탐지합니다. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + 교차 솔버 합의: 두 어댑터가 모두 UNSAT을 반환해야 함 | 불일치 시 UNKNOWN을 반환합니다. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + 인증서 구체화 + 다중 포맷 내보내기 | `research` 프로파일의 `release` 기본값이며, `.verum-cert` 내보내기(Coq / Lean / Dedukti / Metamath)에 필수입니다. |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | 약한 연산적 일관성(operational coherence) — α-인증서 + 심볼릭 ε-주장; `\|P\|·\|φ\|`에 대한 다항 시간; CI ≤ 60 s | 일관성이 요구되는 코드의 프로덕션 대체 옵션입니다. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | 하이브리드 연산적 일관성 — α-인증서 + 런타임 ε-모니터; 트레이스 유계; CI ≤ 5 min | 하이브리드 일관성; 런타임 모니터링이 허용될 때 사용합니다. |
| `coherent` | `coherent` | ω · 2 + 5 | 엄격한 연산적 일관성 — α/ε 양방향 검사; 단일 지수 시간; CI ≤ 30 min | 완전한 연산적 일관성이 필요한 안전 필수 코드에 사용합니다. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | 역방향 증명 탐색(합성); 능력 라우터가 디스패치한 SyGuS 어댑터로 빈칸 채움 | 비용이 무한정 증가할 수 있으므로 선택적 활성화(opt-in) 전용입니다. |

**방향** — `@verify(runtime)` 하에서 컴파일되는 함수에 `@verify(proof)`를 적용하는 것은 항상 허용됩니다(완화 → 엄격, ν-서수 기준 단조 증가). 그 반대는 재증명이 필요하므로 수준 추론 패스(level-inference pass)에서 거부됩니다.

전체 ν-좌표 순서, 능력 라우터 디스패치 표, 전략별 비용 및 완전성 트레이드오프에 대해서는 [점진적 검증](/ko/docs/verification/gradual-verification)을 참조하십시오.

## `[verify]` — 정형 검증 {#verify-formal-verification}

```toml
[verify]
# 기본 동작
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json 작성
persist_stats         = true
fail_on_divergence    = true              # 향후 지원 예정: 파싱 및 검증만 수행되며, 아직 연결되지 않음

# 예산 / 프로파일링 제어 — 워크플로는 `docs/verification/performance.md`와
# `docs/verification/cli-workflow.md`를 참조하십시오.
total_budget            = "120s"          # 이 벽시계 시간 초과 시 빌드 실패
slow_threshold          = "5s"            # 이보다 느린 함수 표시
profile_slow_functions  = true            # --profile 지정 시 프로파일러 활성화
profile_threshold       = "1s"            # 이 시간을 초과하는 함수만 프로파일링

# 디스크 캐시
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # 이 기간보다 오래된 항목 제거

# 공유 CI 캐시 — S3 또는 Redis, 실행 간 증명 읽기 + 쓰기
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# 향후 지원 예정 모듈별 재정의 (파싱 및 검증만 수행되며, 아직 디스패치에 연결되지 않음).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# 이름 지정 프로파일 — `verum verify --verify-profile <name>`으로 선택.
# 활성 상속 순서: CLI 플래그 > 프로파일 > [verify] > 기본값.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="향후 지원 예정 [verify] 필드"}
`[verify.modules."<path>"]`와 `[verify].fail_on_divergence`는 매니페스트 로더에서 파싱 및 검증되며(설정 시 디버그 트레이스 출력), 아직 검증 디스패치 파이프라인에는 연결되어 있지 않습니다. `[verify.profiles.<name>]`의 이름 지정 프로파일, `default_strategy`, `solver_timeout_ms`, `enable_telemetry`, `persist_stats`, 그리고 `[verify.solver.*]`는 활성화되어 있습니다.
:::

전략별 타임아웃 배수는 `fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`입니다.

활성 우선순위(높음 → 낮음):

1. CLI 플래그(`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `--verify-profile <name>`이 설정된 경우 활성화된 `[verify.profiles.<name>]`.
3. 최상위 `[verify]`.
4. 내장 기본값.

*(예약된 `[verify.modules."module.path"]` 테이블은 파싱은 되지만 아직 디스패치 중에 참조되지 않습니다.)*

사람이 읽을 수 있는 기간 단위: `s`, `m`, `h`, `d` 접미사(또는 접미사 없는 정수는 초 단위).

### `[verify.solver]` — 검증 엔진 튜닝 {#verify-solver-verification-engine-tuning}

Verum의 정형 검증 하위 시스템(양화사 제거, 보간, 정적 경계 제거, 양방향 모방, 분리 논리, unsat-core 추출, 최적화, 병렬 포트폴리오, 크로스-빌드 검증 캐시)을 위한 솔버 독립적 구성 테이블입니다. 전체 매트릭스와 매개변수 범위는 [아키텍처 → SMT 통합 → 구성 제어 항목](/ko/docs/architecture/smt-integration#configuration-knobs)을 참조하십시오. 기반 솔버 엔진은 컴파일러 내부 구현이며 벤더별 매니페스트 섹션을 통해 구성하지 않습니다.

:::info{title="여기서 잘못 철자된 키는 무시가 아니라 오류입니다"}
`[verify.solver]` 및 그 하위 테이블은 `deny_unknown_fields`로 역직렬화됩니다. `[verify.solver.sep-logic]`(하이픈)이나 `max_unfoldng_depth`처럼 잘못 적으면 조용히 무시되지 않고 매니페스트 파싱이 실패하며 오류 키의 이름을 알려줍니다.

알아두면 좋은 두 가지 결과가 있습니다:

* **부분 테이블도 허용됩니다.** 모든 필드에는 기본값이 있으므로, `[verify.solver.qe] simplify_level = 0`이라고 쓰면 해당 테이블의 나머지 여섯 개 키와 형제 테이블들은 기존 값 그대로 유지됩니다.
* **값은 초기에 한 번만 읽힙니다.** `verum build`와 `verum verify`는 검증 작업이 시작되기 전에 이 블록을 설치합니다. 검증 계층은 한 구성 요소는 매니페스트 설정으로 실행되고 다른 구성 요소는 기본값으로 실행되는 상황을 막기 위해 이후의 재설치를 거부합니다.
:::

```toml
[verify.solver]
# 전략 디스패치 모드
backend                 = "auto"          # auto | portfolio | capability (별칭: capability-based, smart)

# 양화사 제거
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=건너뜀 | 1=단순화 | 2=+값 전파 | 3=+컨텍스트 단순화
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# 보간(Interpolation)
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # false면 project_onto_shared가 입력을 그대로 반환
max_projection_vars     = 100             # 제거 집합이 이를 초과하면 MBI 중단

# 정적 검증 (경계 제거)
[verify.solver.static]
timeout_ms              = 30_000          # 전역
constraint_timeout_ms   = 100             # 제약 조건별
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# 양방향 모방(Bisimulation)
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# 분리 논리(Separation logic)
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # 잔여 계산을 건너뛰려면 false 설정 (인코더 크기 ~30% 감소)

# Unsat-core 추출
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# 최적화기 (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # false면 push/pop이 아무 동작도 하지 않음(no-op)
max_solutions           = 100             # Pareto-front 상한; 필드가 `Maybe<usize>`이므로
                                          # 음수 센티넬은 파싱할 수 없음 — 무제한이 아닌
                                          # 기본값 100(`unwrap_or(100)`)을 사용하려면
                                          # 이 키를 생략하십시오
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# 병렬 포트폴리오
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # enable_lemma_exchange에 대한 상위 게이트
enable_lemma_exchange   = true            # enable_sharing도 true일 때만 유효
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# 검증 캐시 (크로스-빌드 검증 결과 재사용)
[verify.solver.cache]
max_size                = 2_000           # 항목 수
max_size_bytes          = 524_288_000     # 정수 바이트 (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration 테이블 (30일)
statistics_driven       = true            # 비용이 큰 쿼리만 캐시
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="검증 매개변수 범위 규칙"}
이 섹션의 각 튜닝 항목은 검증 계층 내부의 특정 범위(프로세스 전역, 컨텍스트별 또는 쿼리별)에 연결됩니다. 매핑은 상호 호환되지 않으므로 잘못된 범위에 매개변수를 할당하면 조용히 무효화(no-op)될 수 있습니다. 검증기는 키별로 올바른 범위를 선택하며, [검증 → 솔버 튜닝 → 매개변수 범위 규칙](/ko/docs/verification/solver-tuning#parameter-scope-discipline)의 운영 매뉴얼에 매니페스트가 노출하는 모든 제어 항목이 문서화되어 있습니다.
:::

### 요약: 매니페스트가 검증기에 전달되는 과정 {#recap-how-the-manifest-reaches-the-verifier}

`verum.toml`에서 값을 설정할 때의 전체 흐름은 다음과 같습니다:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← 모든 검증 작업 이전에 단 한 번 실행
    ↓ (verum_smt::config::effective)
하위 시스템 생성자 (QuantifierEliminator::new, StaticVerifier,
                   SeparationLogic::new, SepLogicEncoder::new)
    ↓ (검증기 메서드가 참조)
내부 검증 엔진 구성
    ↓ (각 신규 쿼리 컨텍스트마다 호출별 연결)
쿼리별 검증기 매개변수
```

`Default::default()`는 의도적으로 설치된 구성을 거치지 않도록 설계되었으며, 오직 `new()` 생성자만 이를 참조합니다. 따라서 문자 그대로의 기본값을 요청하는 테스트나 호출자는 다른 곳의 매니페스트 설정과 무관하게 기본값을 그대로 받게 됩니다.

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

`/api/v1`을 제외한 레지스트리의 기본 URL을 지정하십시오. 패키지 명령이 API 경로를 뒤에 붙입니다. `publish`, `search`, `install`은 활성 매니페스트에서 이 설정을 읽습니다. 프로젝트가 없는 경우와 매니페스트가 있는 경우의 기본값이 다르므로 명시적으로 설정하시기 바랍니다. 유효하지 않은 매니페스트는 대체 레지스트리를 선택하는 대신 오류로 보고됩니다. 배포 워크플로와 제한 사항은 [Cog 패키지](/ko/docs/tooling/cog-packages#configure-a-registry)를 참조하십시오.

## 언어 기능 섹션 {#language-feature-sections}

9개의 직교하는 섹션이 각각 하나의 하위 시스템을 제어합니다. 모든 필드는 합리적인 기본값을 가지므로 변경하려는 항목만 포함하면 됩니다.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # 선택적 활성화; 드물며 비용이 큼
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
async_worker_threads = 0             # 0 = 논리 CPU 수
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = OS 기본값
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # @device(GPU) 코드용 MLIR 경로
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

네이티브 빌드에서는 `[codegen]`의 `debug_info`가 선택한 프로필의 `debug`보다 우선합니다. `debug_info`를 생략하면 기본적으로 `dev`는 디버그 정보를 켜고 `release`는 끕니다. `none`을 지정하면 디버그 정보가 꺼집니다. `line`과 `full`은 동일한 LLVM 디버그 정보를 켭니다. `debug_assertions`는 독립적으로 동작합니다.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=런타임, 1=meta fn, 2+=다단계(multi-stage)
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

파일 명령(`check`, `build`, `run`, `verify`)은 소스 파일을 소유한 매니페스트를 사용한 뒤 명시적인 CLI 재정의를 적용합니다. 이 명령들은 모듈 로딩과 동일한 프로젝트 경계(매니페스트의 디렉터리, 직계 하위 디렉터리, `src` 트리)를 사용합니다. 프로젝트 디렉터리에서 명령을 실행하더라도 프로젝트와 무관한 단독 파일은 기본 설정을 사용합니다.

`unsafe_allowed = false`는 클로저, 지연 작업, 중첩 선언 내부에도 적용됩니다. `ffi = false`는 외부 선언을 거부합니다. `ffi_boundary = "strict"`는 `unsafe`가 없는 외부 선언에 대해 경고를 발생시키며, `"lenient"`는 해당 경고를 생략합니다.

상향된 `mls_level`은 선언 및 구성된 컨텍스트 경계에 대한 등급 검사를 활성화합니다. 이는 호출 그래프 전반에 걸친 정보 흐름 보안에 대한 증명이 아니며, 자세한 내용은 [등급 경계](/ko/docs/stdlib/security/capabilities#compiler-classification-annotations)를 참조하십시오.

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC와 LLVM AOT의 결과가 일치해야 함
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # 선택적 64비트 16진수 리플레이 시드 (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

IDE 통합을 위한 DAP(Debug Adapter Protocol) 구성입니다.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = 자동 선택; --transport socket 사용 시 적용
show_erased_proofs = false
```

`dap_enabled = false`일 때는 `verum dap`의 시작이 거부됩니다.

## `[linker]` — 네이티브 링킹 {#linker-native-linking}

전체 링커 제어 설정입니다(`verum_compiler`에서 파싱함):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # 모든 플랫폼에서 기본값 true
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

프로파일 범위 재정의:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM 백엔드 구성 및 향후 지원 예정 네이티브 빌드 섹션입니다. 코드 생성에서는 `[llvm]`만 실제로 소비되며, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`은 매니페스트 로더가 파싱 및 검증하지만 아직 빌드 파이프라인에 연결되지 않았습니다.

```toml
# 활성: LLVM 백엔드에서 소비됨
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM 코드 생성용 타겟 트리플
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # 쉼표로 구분, `+`/`-` 접두사

# 향후 지원 예정: 파싱 및 검증만 수행되며, 아직 코드 생성에 연결되지 않음
[optimization]
level    = 3           # 활성 제어: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # 활성 제어: [linker].lto = "thin" | "full" 또는 --lto
mode    = "thin"

[pgo]
enabled      = true    # 아직 LLVM/MLIR 백엔드에 연결되지 않음
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # 활성 제어: [llvm].target_triple 또는 --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # 아직 연결되지 않음
linker  = "clang"                               # 아직 연결되지 않음
```

:::warning{title="향후 지원 예정 섹션: [optimization], [lto], [pgo], [cross_compile]"}
매니페스트 로더는 `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`을 파싱하고 검증하지만(기본값이 아닌 값이 있을 때 진단 로그를 남김), 이 네 섹션 중 어느 것도 현재 빌드나 링커 파이프라인으로 전달되지 않습니다. 대신 아래의 활성 제어를 사용하십시오:

- **타겟 트리플 / 크로스 컴파일:** `[llvm].target_triple` 또는 `--target <TRIPLE>`([설치 → Verum 프로그램 크로스 컴파일](/ko/docs/getting-started/installation#cross-compiling-verum-programs) 참조).
- **최적화 수준:** `[profile.<dev|release>].opt_level`. 기본값은 `dev`에서 `0`, `release`에서 `3`입니다. `debug_assertions`를 생략하면 레벨 `0`에서만 디버그 어설션이 활성화됩니다.
- **LTO:** `[linker].lto = "thin" | "full"`(또는 `[profile.release.linker].lto`) 또는 `--lto thin|full`.
- **PGO, 사용자 지정 sysroot 및 사용자 지정 링커 드라이버:** `[linker].extra_flags` 또는 시스템 링커에 직접 플랫폼 플래그를 전달하십시오.
:::

활성 매니페스트 제어와 이에 대응하는 CLI 옵션(빌드 시점):

| 활성 TOML 필드 | CLI 플래그 |
|-------------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release`는 이 프로파일을 선택하고 `0`을 포함해 명시한 `opt_level` 값을 유지합니다. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| 아티팩트 출력 | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

현재 빌드에 대해서는 CLI 플래그가 **항상** 활성 매니페스트 제어를 재정의하며, `Verum.toml` 값은 프로젝트 기본 기준선을 정의합니다.

## `[lint]` — 린터 정책 {#lint-linter-policy}

`[lint]` 섹션은 `verum lint`를 제어합니다. 규칙별 심각도, 프로파일, 파일별 재정의, 명명된 아키텍처 계층, 명명 규칙 적용뿐만 아니라 Verum 고유 기능인 정제 타입 / 기능(capability) / 컨텍스트 / CBGR 티어 / 검증 정책을 지원합니다.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

전체 스키마, 모든 제어 항목, 모든 프리셋 및 우선순위 스택은 **[레퍼런스 → 린트 구성](/ko/docs/reference/lint-configuration)**을 참조하십시오.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # CBGR 티어 / 정제 타입 비용을 인라인으로 표시
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

자동으로 생성됩니다. 모든 전이적 의존성의 정확한 버전을 고정합니다. 바이너리 프로젝트에서는 커밋하는 것이 좋으며, 라이브러리에서는 선택 사항입니다.

## CLI 재정의(`-Z`) {#cli-overrides-z}

파일을 수정하지 않고도 명령줄에서 모든 매니페스트 값을 재정의할 수 있습니다:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

우선순위(낮음 → 높음):

1. 내장 기본값
2. `verum.toml` 값
3. 상위 수준 CLI 플래그(`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. `-Z KEY=VALUE` 재정의

유효하지 않은 키를 입력하면 유효한 모든 접두사를 나열하는 설명적 오류가 출력됩니다. 오타가 있는 경우 편집 거리를 기반으로 "혹시 이것을 의미하셨나요(did you mean)" 제안을 표시합니다.

## 검사 및 유효성 검증 {#inspecting-validating}

```bash
verum config show              # 사람이 읽을 수 있는 해석된 기능 집합
verum config show --json       # 기계가 읽을 수 있는 JSON
verum config validate          # 유효하면 종료 코드 0, 그렇지 않으면 진단 메시지와 함께 0이 아닌 종료 코드
```

`verum config show`는 명령줄 옵션을 적용한 뒤 `verum.toml`을 검증합니다. `debug_info`를 명시하면 `-Z codegen.debug_info=<MODE>`로 재정의한 내용까지 반영해 표시합니다. 지정하지 않으면 `[profile.dev].debug`가 `true`일 때 `line`을, `false`일 때 `none`을 표시합니다. JSON 필드는 `features.codegen.debug_info`입니다.

## 관련 문서 {#see-also}

- **[Cog 패키지](/ko/docs/tooling/cog-packages)** — 배포 체계.
- **[빌드 시스템](/ko/docs/tooling/build-system)** — 매니페스트가 컴파일러를 구동하는 방식.
- **[CLI 명령](/ko/docs/reference/cli-commands)** — 이 설정들을 사용하는 `verum` 하위 명령.
