---
sidebar_position: 6
title: 프로젝트 구조
description: "Verum 프로젝트의 해부 — 파일, 모듈, 가시성, 그리고 작업 공간."
locale: "ko"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/ko/docs/getting-started/project-structure"
---

# 프로젝트 구조 {#project-structure}

Verum 프로젝트는 **cog**라고 부릅니다. 이 페이지에서는 레이아웃, 매니페스트, 모듈 시스템, 그리고 이 모든 것이 어떻게 함께 작동하는지 다룹니다.

## cog의 해부 {#anatomy-of-a-cog}

`verum new my-project --profile application`을 실행한 후의 디렉터리 구조는 다음과 같습니다.

```
my-project/
├── verum.toml            # 패키지 매니페스트 (Verum.toml도 허용)
├── README.md             # 자동 생성됨
├── .gitignore            # 자동 생성됨
├── src/
│   └── main.vr           # 진입점
├── tests/
│   └── main_test.vr      # 통합 테스트
├── benches/              # 내장 벤치마크 (verum bench)
└── examples/             # 실행 가능한 예제
```

프로젝트가 커지면 `src/`를 `.vr` 파일과 `mod.vr` 디렉터리로 구성된 모듈들로 구성합니다.

```
my-project/src/
├── main.vr
├── lib.vr                # 선택적 라이브러리 루트
├── config.vr             # 모듈: my_project.config
├── handlers/             # 디렉터리 모듈: my_project.handlers
│   ├── mod.vr            #   모듈의 루트
│   ├── user.vr           #   하위 모듈: my_project.handlers.user
│   └── order.vr          #   하위 모듈: my_project.handlers.order
└── protocols.vr          # 모듈: my_project.protocols
```

빌드 시스템이 자동으로 인식하는 선택적 프로젝트 수준 하위 트리는 다음과 같습니다.

| 디렉터리 | 용도 |
|---|---|
| `tests/` | 통합 테스트 — 파일 하나당 바이너리 하나 |
| `benches/` | `verum bench`로 실행 가능한 내장 통계 벤치마크 |
| `examples/` | `verum run examples/<name>.vr`로 실행 가능한 예제 |
| `proofs/` | 정리 인증서를 위한 선택적 디렉터리(`verum elaborate-proof`는 기본적으로 `<source-dir>/elaborated/*.vproof`에 저장하며, `--output-dir`로 재정의 가능; 범용 외부 프로젝트 증명 내보내기는 지원되지 않음) |
| `target/` | 빌드 산출물(gitignore 대상): `debug/`, `release/`, `doc/`, 그리고 `--closure-cache` 사용 시 `target/.verum_cache/closure-hashes/`. 기본 검증 캐시는 `.verum/verify-cache`에 위치합니다(`[verify].cache_dir`로 설정 가능). |
| `verum.lock` | 의존성 잠금 파일(대문자 시작 `Verum.lock`도 인식됨) |

필수 항목은 `verum.toml`, `src/`, 그리고 `src/` 내부의 `main.vr` 또는 `lib.vr` 단 세 가지뿐입니다.

## `verum.toml` — 매니페스트 {#verum-toml-the-manifest}

매니페스트는 cog의 신원과 의존성을 기술합니다. CLI는 `Verum.toml`을 먼저 탐색하고 없으면 `verum.toml`(현재 `verum new`가 생성하는 파일)로 폴백합니다. 프로젝트당 하나의 매니페스트만 유지하세요.

:::info{title="Core 표준 라이브러리 vs 외부 의존성"}
`core`(Verum 표준 라이브러리)는 사전 컴파일되어 `verum` 도구 체인 내부에 번들링되어 있으므로 외부 패키지를 다운로드하지 않고도 `mount core.*`를 사용할 수 있습니다. `verum new` 같은 템플릿은 호환성 마커로 `[dependencies]`에 여전히 `stdlib = "0.1"`을 기록할 수 있으며, 서드파티 cog는 레지스트리 버전, 로컬 `path` 항목 또는 `git` 좌표를 통해 해석됩니다.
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
# `strict_codegen`과 `windows_subsystem`은 코드 생성에서 활성화되어 있습니다.
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`은
# 향후 지원 예정입니다(활성 제어: [llvm].target_triple / --target,
# [profile.*], [linker].lto).
target       = "native"        # "native" = host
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

위 예시는 가독성을 위해 다듬은 `verum new --profile application` 실행 후의 대표적인 `verum.toml` 모습입니다. 전체 스키마에는 `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`, `[verify.modules]`용 추가 섹션이 포함됩니다.

`[verify].default_strategy`는 `runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`의 9개 값을 허용합니다(그 외의 값은 매니페스트 유효성 검사에 실패합니다). `[profile.*].verification`은 `none`, 동일한 9개 전략, 그리고 밑줄 없는 소문자 표기인 `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`를 허용합니다(`assume` 프로파일 수준은 없습니다). 밑줄이 포함된 `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent` 표기를 포함한 13가지 전략 모두와 감사 추적되는 `assume` 탈출구는 소스 수준의 `@verify(...)` / `@assume(...)` 어트리뷰트에서 사용할 수 있습니다. (CBGR(권한 기반 세대 참조) 정책의 경우 `[runtime].cbgr_mode`는 `managed`, `checked`, `mixed` 또는 `unsafe`를 허용하는 반면, `[profile.*].cbgr_checks`는 `all`, `optimized`, `proven` 또는 `audit-points`를 허용합니다.) 각 전략의 동작은 [점진적 검증](/ko/docs/verification/gradual-verification)을 참조하세요.

전체 스키마와 모든 설정 가능 필드는 [reference/verum-toml](/ko/docs/reference/verum-toml)을 참조하세요.

### 프로파일 {#profiles}

`[language].profile`은 프로젝트의 기본 언어 기능과 검증 설정을 선택합니다.

| 프로파일 | `unsafe` 블록 | 기본 검증 (`dev` / `release`) | 주요 용도 |
|---|---|---|---|
| `application` (기본값) | 불허 | `runtime` / `runtime` | 서비스, CLI, 웹 API(기본 안전 보장). |
| `systems` | 허용 | `runtime` / `runtime` | 할당자, 드라이버, FFI, OS 및 저수준 코드. |
| `research` | 불허 | `formal` / `certified` | 의존 타입, 정형 증명, SMT 중심 작업. |

`[verify]`, `[safety]`, `[llvm]`, `[linker]` 또는 `[profile.*]`에서 개별 설정을 재정의할 수 있습니다.

## 모듈 시스템 {#the-module-system}

### 모듈 파일 {#module-files}

매니페스트의 cog 이름이 각 모듈 경로의 첫 부분을 결정합니다. 이름이 `my-project`인 cog의 경우, 컴파일러는 `src/main.vr`을 `my_project.main`으로, `src/model.vr`을 `my_project.model`로 등록합니다. 체크아웃 디렉터리의 이름을 바꾸더라도 두 경로는 그대로 유지됩니다. 중첩된 파일은 디렉터리마다 세그먼트를 하나씩 추가합니다. 예를 들어 `src/handlers/mod.vr`은 `my_project.handlers`를 소유합니다.

중첩된 cog는 자체 소스 트리를 가집니다. 프로젝트를 빌드하거나 실행할 때 컴파일러는 해석된 진입 파일에서 시작해 자체 `verum.toml` 또는 `Verum.toml`이 있는 디렉터리에 도달하면 형제 모듈 수집을 중단합니다. 따라서 부모 cog에 함수나 `main`을 추가하지 않고도 그 안에 두 번째 프로젝트를 둘 수 있습니다.

### 모듈 마운트하기 {#mounting-modules}

빈 디렉터리에 다음 매니페스트를 작성하여 시작하세요.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

`src/model.vr`에서 이 cog 내의 다른 모듈이 측정값(reading)의 `value`에 접근할 수 있도록 허용합니다.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

`src/main.vr`에서 해당 함수를 마운트합니다. `reading`의 타입은 반환 시그니처에서 결정되므로 호출자는 `Reading`을 별도로 마운트하지 않고도 필드를 사용할 수 있습니다.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

매니페스트가 있는 디렉터리에서 `verum check`를 실행한 다음 `verum run --tier interpret`를 실행하세요. 프로그램은 `42`를 출력합니다. 필드 선언에서 `public(cog)`를 제거하고 다시 검사하면 `value`가 이제 `my_project.model`에 비공개이므로 컴파일러가 필드 접근 위치에서 `E202`를 보고합니다.

### 경로 {#paths}

| 루트 | 의미 |
|---|---|
| `cog` | 현재 cog의 루트 모듈 |
| `self` | 현재 모듈 |
| `super` | 부모 모듈 |

:::note{title="crate도 현재 파싱됩니다"}
`crate`는 `cog`와 동일한 토큰으로 렉싱되므로 `crate.types.User`와 `public(crate)`도 허용됩니다. 하지만 `cog`가 정규 이름입니다. 단위를 부르는 명칭이자 진단 메시지가 출력하는 이름이며 문법이 명세하는 이름이므로 `cog`를 작성하세요.
:::

### 가시성 {#visibility}

가시성은 각 선언에 속합니다. `public`이 정규 키워드이며(`pub`는 동의어로 허용됨), 표시가 없는 선언은 비공개입니다.

모듈 접근 검사기는 항목이 검사기에 도달할 때 다음 규칙을 사용합니다.

| 수정자 | 접근 가능 범위 |
|---|---|
| `public` | 모든 모듈. |
| `public(cog)` | 동일한 cog 내의 모듈. |
| `public(super)` | 직계 부모 모듈만 가능. |
| `public(in net)` | 지정된 모듈과 그 하위 트리. |
| `private` 또는 수정자 없음 | 정의한 모듈만 가능. |
| `internal` 또는 `protected` | 현재 검사기에서는 정의한 모듈만 가능. |

`internal`은 `public(cog)`와 다릅니다. `protected`는 이 검사를 통해 구현 타입이나 하위 모듈에 대한 접근 권한을 부여하지 않습니다. 소스 내보내기 추출은 범위를 확인하기 전에 제한된 선언을 거부할 수 있으며, 프로젝트 로딩과 한정 접근에도 제한 사항이 있습니다. 임포트 경계를 설정하기 위해 수정자에 의존하기 전에 [모듈 → 가시성](/ko/docs/language/modules#visibility)을 참조하세요.

## 진입점 {#entry-points}

`verum run --tier interpret`에 소스 파일을 전달하면 인터프리터는 해당 파일의 모듈에서 `main`을 찾습니다. 형제 모듈은 진입점을 대신 차지하지 않고 프로그램에 선언을 제공할 수 있습니다. `main`이 없는 일반 모듈의 경우 명령은 오류를 보고합니다. 실행 가능한 스크립트에서는 여전히 최상위 문장을 사용할 수 있습니다.

- **바이너리**(`verum new my-app`, 기본 `--template binary`):
  `src/main.vr`을 실행 파일로 컴파일합니다. 진입점은 `fn main()`이며 `async`일 수 있습니다.
- **라이브러리**(`verum new my-lib --lib` 또는 `--template library`):
  `src/lib.vr`을 재사용 가능한 cog로 컴파일합니다.
- **둘 다**: 하나의 cog에 `src/main.vr`과 `src/lib.vr`을 모두 포함할 수 있습니다.
- **언어 프로파일**(`[language].profile`: `application`, `systems` 또는 `research`)은 바이너리 대 라이브러리 레이아웃과 직교(독립)적입니다.

최소 `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

최소 `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## 테스트 {#tests}

테스트는 `tests/`에 위치합니다. 세 가지 스타일 모두 자동으로 검색됩니다.

```verum
// tests/arith.vr

// 일반 단위 테스트 — 패닉이 없으면 통과합니다.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// 속성 기반 테스트 — 하네스가 기본적으로 무작위 List<Int> 입력 256개를 생성하고
// 실패가 발생하면 최소 반례로 축소(shrink)합니다.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// 매개변수화된 테이블 기반 테스트 — add[0]..add[2]로 확장됩니다.
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

각 파일은 별도의 최상위 프로그램으로 컴파일됩니다. 프로젝트의 의존성은 공유하지만 독립적으로 실행됩니다. 속성 없이 `fn main()`이 있는 파일은 단일 전체 파일 테스트로 취급됩니다(종료 코드 0이면 통과).

전체 가이드는 **[도구 → 테스트](/ko/docs/tooling/testing)**를, `@property` 하네스에 대한 심층 내용은 **[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing)**를 참조하세요.

테스트 실행:

```bash
verum test
verum test --filter "addition"             # 이름 기준 부분 문자열 일치
verum test --interp                        # Tier 0 인터프리터 (--tier interpret)
verum test --aot                           # Tier 1 네이티브 AOT (--tier aot, 기본값)
```

## 벤치마크 {#benchmarks}

Verum은 워밍업 예산, 적응형 샘플링, 이상치 보고 및 저장된 기준선(baseline)을 갖춘 내장 통계 벤치마크 하네스(`verum bench`)를 포함합니다. 벤치마크는 `benches/`에 위치합니다.

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench`는 인자가 없는 `@bench` 함수를 자동으로 탐색하여 직접 시간을 측정합니다(`--interp` 사용 시 Tier 0 인프로세스로, 기본값인 Tier 1 AOT에서는 합성된 드라이버 바이너리를 통해 실행).

실행:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tier 0 인프로세스 (--tier interpret)
```

## 예제 {#examples}

실행 가능한 예제는 `examples/`에 위치합니다.

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

각 예제는 완전한 Verum 프로그램입니다(자체 `fn main`을 가짐).

## 작업 공간 {#workspaces}

다중 cog 작업 공간은 잠금 파일과 빌드 타깃을 공유합니다.

```
my-workspace/
├── verum.toml                 # 작업 공간 루트
├── verum.lock                 # 공유 잠금 파일 (Verum.lock도 인식됨)
├── target/                    # 공유 빌드 타깃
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

작업 공간 매니페스트:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

개별 멤버 매니페스트는 `path`를 통해 로컬 형제 cog를 참조하고 외부 버전을 명시적으로 선언합니다.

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

작업 공간 빌드 시맨틱은 [tooling/build-system](/ko/docs/tooling/build-system)을, 배포는 [tooling/cog-packages](/ko/docs/tooling/cog-packages)를 참조하세요.

## 컴파일 타임 작업 — 빌드 스크립트가 없는 이유 {#compile-time-work-there-is-no-build-script}

Verum에는 **`build.vr`이 없으며**, 일반적으로 빌드 스크립트가 수행하던 두 가지 작업은 일반 소스 코드에서 직접 처리됩니다. 이는 Cargo와 의도적으로 다르게 설계한 부분입니다. 빌드 스크립트는 또 다른 관습의 언어로 작성된 별개의 프로그램이며, 그 출력을 타입 검사기가 볼 수 없기 때문입니다. 아래의 두 가지 대체 방식은 모두 cog의 나머지 부분을 검사하는 동일한 컴파일러에 의해 검사됩니다.

**네이티브 라이브러리 링크**는 선언적으로 이루어집니다. `@ffi`가 라이브러리 이름을 지정하고 `extern`이 심볼을 선언하면, 모듈이 실제로 사용하는 항목으로부터 링커 명령줄이 도출됩니다.

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**컴파일 타임에 애셋 읽기**는 `meta` 함수로 처리합니다. 컴파일 도중 읽기 전용 컨텍스트인 `BuildAssets`(`load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs`)와 함께 실행되며, `CompileDiag`를 통해 진단 정보를 보고하므로 누락된 애셋은 stderr 메시지가 아니라 소스 위치(span)가 포함된 컴파일 오류로 나타납니다.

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

`BuildAssets`는 쓰기가 불가능하며 프로젝트 경계 밖을 읽을 수도 없습니다. `..`가 포함된 경로는 거부됩니다. 코드를 생성해야 하는 `meta` 함수는 `TokenStream`을 반환합니다. [meta/overview](/ko/docs/language/meta/overview)를 참조하세요.

## `target/` 디렉터리 {#the-target-directory}

`target/`은 모든 빌드 산출물을 보관합니다. 레이아웃은 다음과 같습니다.

```
target/
├── debug/                      # `verum build` 출력
│   ├── my-project              # 컴파일된 바이너리 (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # cog별 오브젝트 파일
├── release/                    # `verum build --release` 출력
├── cog-vbca/                   # `verum cog precompile` 아카이브 (`.vbca`)
├── doc/                        # `verum doc` 출력 (HTML 문서)
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` 증분 캐시
```

`target/`은 삭제해도 안전하며 처음부터 다시 생성됩니다. 기본 디스크 검증 캐시는 `target/` 바깥의 `.verum/verify-cache`에 위치하며(`[verify].cache_dir`로 설정 가능), 이를 유지하면 후속 검증 속도가 빨라집니다.

## 무시 패턴 {#ignore-patterns}

최소 `.gitignore` 구성:

```
target/
verum.lock              # 애플리케이션: 커밋  |  라이브러리: 커밋하지 않음
```

애플리케이션에서는 빌드의 재현성을 유지하기 위해 `verum.lock`(또는 `Verum.lock`)을 커밋하고, 라이브러리에서는 소비자가 각자의 의존성 버전을 해석할 수 있도록 제외하세요. CLI는 `Verum.lock`을 먼저 찾고 없으면 `verum.lock`으로 폴백합니다.

## 최소 verum.toml 구성 {#verum-toml-minimum}

최소 프로젝트 매니페스트는 cog의 신원과 언어 프로파일을 선언합니다.

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

`src/main.vr`이 없나요? `verum new hello`가 둘 다 생성해 줍니다.

## 다음 단계 {#next}

- **[Hello, World](/ko/docs/getting-started/hello-world)** — 실행되는 프로그램을 빌드합니다.
- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 10분 만에 언어의 핵심 기능을 살펴봅니다.
- **[tooling/build-system](/ko/docs/tooling/build-system)** — `verum build`의 동작 방식, 프로파일, 타깃.
- **[tooling/cog-packages](/ko/docs/tooling/cog-packages)** — cog 배포 및 소비.
- **[reference/verum-toml](/ko/docs/reference/verum-toml)** — 모든 매니페스트 필드.
- **[language/modules](/ko/docs/language/modules)** — 모듈과 가시성에 대한 전체 설명.
