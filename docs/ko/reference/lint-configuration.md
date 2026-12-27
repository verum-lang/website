---
sidebar_position: 11
title: 린트 설정
description: "Verum 문서: 린트 설정."
locale: "ko"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/ko/docs/reference/lint-configuration"
---

# `[lint]` 설정 {#lint-configuration}

`verum lint`는 `verum.toml`의 `[lint]` 블록에서 정책을 읽어오며, 매니페스트를 깔끔하게 유지하고 싶다면 전용 `.verum/lint.toml` 파일에서 읽어올 수도 있습니다. 스키마는 매니페스트의 다른 섹션(`[verify]`, `[linker]`, `[codegen]`)과 동일한 구조를 따르므로, Verum에서 다른 설정을 구성해 본 적이 있다면 바로 익숙하게 사용할 수 있습니다.

기존 린터와 다른 점은 규칙들이 일반적인 AST 방문자(visitor)로는 불가능한 방식으로 **언어 인지적(language-aware)**이라는 것입니다.

- **정제 인지(Refinement-aware)** — 규칙이 술어 형태(`Int{ x > 0 }`)를 읽고 중복되거나 누락된 제약에 반응할 수 있습니다.
- **역량 인지(Capability-aware)** — `[lint.capability_policy]` 규칙은 명시적
  역량 애노테이션을 위해 구성됩니다(참고: `@cap(...)`은 현재 어트리뷰트
  검증기에 등록되어 있지 않아 `W0400`을 발생시킵니다.
  [어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)를 참고하십시오).
- **컨텍스트 인지(Context-aware)** — `using [Database, Logger]` 절이 일급 규칙 입력으로 사용됩니다.
- **CBGR(권한 기반 세대 참조) 계층 인지(CBGR-tier-aware)** — 관리되는 `&`(~15 ns) 대 `&checked`(0 ns) 대 `&unsafe` 구분이 진단에 표시되며, 예산 규칙이 모듈별 비용 상한을 강제합니다.

아래 레퍼런스는 `verum lint` 설정 스키마 전체를 문서화합니다.

## 빠른 시작 {#quick-start}

기본값은 합리적으로 설정되어 있으며, `[lint]` 블록이 없는 프로젝트는 `recommended` 프리셋을 사용합니다. 사용자 지정하려면 다음과 같이 설정하십시오.

```toml
# verum.toml
[lint]
extends = "recommended"           # 또는 "minimal" | "strict" | "relaxed"

# 규칙별 심각도 조정
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# 규칙별 세부 설정
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# 파일별 재정의
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

이것으로 충분합니다. 나머지 섹션에서는 사용 가능한 모든 설정 옵션을 다룹니다.

### 실행 가능한 린트 클린 예제 {#runnable-lint-clean-example}

다음 파일을 저장하고 `verum run`과 함께 `verum lint`를 실행하여 정제 타입, 대여 매개변수, 명시적 단언(assertion)이 `recommended` 및 `strict` 프리셋을 깔끔하게 통과하는지 확인하십시오:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## 최상위 `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # 기본 프리셋 (§ 프리셋)
disabled = []                     # 끌 규칙 목록 (동의어: severity = "off")
denied   = ["deprecated-syntax"]  # error 심각도로 강제할 규칙
allowed  = []                     # 끌 규칙 목록 ("allow" 린트 계열 동사)
warned   = []                     # warn으로 강제할 규칙

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| 키 | 타입 | 기본값 | 의미 |
|-----|------|---------|---------|
| `extends` | 문자열 | `"recommended"` | 상속받을 내장 프리셋입니다. [§ 프리셋](#presets)을 참고하십시오. |
| `disabled` | 문자열 목록 | `[]` | 완전히 비활성화할 규칙입니다. `severity.<rule> = "off"`와 동일한 효과를 냅니다. |
| `denied` | 문자열 목록 | `[]` | 심각도를 `error`로 강제합니다. |
| `warned` | 문자열 목록 | `[]` | 심각도를 `warn`으로 강제합니다. |
| `allowed` | 문자열 목록 | `[]` | 규칙을 끕니다(`disabled`의 동의어, libtest 관례). |
| `include` | glob 목록 | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | 린터가 순회할 파일 목록입니다. |
| `exclude` | glob 목록 | `["target/**", "vendor/**"]` | `include`에서 제외할 파일 목록입니다. |

## 규칙별 심각도 {#per-rule-severity}

규칙을 비활성화하지 않고 기본 수준만 재정의할 수 있습니다.

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # disabled = ["todo-in-code"]와 동일
```

허용되는 값: `error | warn | info | hint | off`.

규칙 이름 목록은 로드 시점에 검증되며, 오타가 있으면 `error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`와 같은 오류가 출력됩니다.

## 규칙별 설정 {#per-rule-configuration}

매개변수를 받는 규칙은 `[lint.rules.<rule_name>]` 아래에 정의합니다.

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # TODO 형식 요구

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # 아무것도 일치하지 않는 `mount foo.*` 보고

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

각 규칙의 옵션은 `verum lint --explain <rule>`에서 문서화되어 있습니다. 알려진 규칙 섹션 내부에 알 수 없는 키가 있으면 오류가 발생합니다.

## 파일별 재정의 {#per-file-overrides}

상대 경로에 대한 glob(또는 부분 문자열) 일치를 사용합니다.

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

각 재정의 항목은 최상위와 동일한 키를 받습니다: `allow`, `deny`, `warn`, `disable`, `include`(상위 설정 대체), `exclude`.

## 프로파일 {#profiles}

이름이 지정된 프로파일은 `verum lint --profile <name>`(또는 `VERUM_LINT_PROFILE` 환경 변수)을 통해 선택합니다. 프로파일은 기본적으로 상위 설정을 상속받으며 모든 최상위 키를 재정의할 수 있습니다.

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

이는 `[verify.profiles.<name>]`과 동일한 구조입니다.

## 아키텍처 / 계층화 {#architecture-layering}

계층화(layering) 및 금지 목록은 모듈 임포트 제약을 기계적으로 강제되는 규칙으로 전환합니다.

```toml
[lint.architecture]
strict_layering = true                 # 금지된 임포트 발생 시 오류
report_metrics  = true                 # fan-in / fan-out 힌트 출력

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# 방향 인지: "X는 Y에서 임포트할 수 없음"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

해석 방식: 모든 `mount X.Y.Z`는 임포트하는 파일이 속한 계층의 규칙 및 명시적 금지 목록과 대조됩니다. 위반 시 `architecture-violation` 린트 항목으로 보고됩니다.

## 명명 규칙 {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # 외부 관례와 일치하는 FFI 타입
```

인식되는 값: `snake_case`, `kebab-case`, `PascalCase`, `camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`. 인식되지 않는 값은 설정 로드 오류를 일으킵니다.

## Verum 고유 정책 블록 {#verum-unique-policy-blocks}

이 블록들은 린터의 핵심 강점입니다. 다른 어떤 언어도 타입 수준에서 정제 타입, 컨텍스트 시스템, 역량(capability), 계층형 메모리 모델을 노출하지 않기 때문에 이러한 정책을 제공할 수 없습니다.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # 공개 함수: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # 정제된 매개변수는 @verify 암시
disallow_redundant_refinements    = true   # `Int{ true }` 등 금지
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="향후 제공 예정인 @cap(...) 어트리뷰트 상태"}
아래 `[lint.capability_policy]` 스키마 키들은 `verum.toml`에서 파싱되지만,
`@cap(...)`은 아직 컴파일러의 어트리뷰트 검증기에 등록되어 있지 않습니다(현재
`@cap(...)`을 사용하면 `W0400`이 발생합니다.
[레퍼런스 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)를 참고하십시오).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap 선언 필요
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

`forbid`, `allow`, `forbid_all` 키는 VPN 스타일의 명시적 허용/차단 목록과 유사합니다. 해석은 매니페스트 섹션 glob 우선순위(더 구체적인 경로가 우선함)를 따릅니다.

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe 필수
```

`cbgr-budget-exceeded` 규칙이 이 설정을 읽습니다. `measurements`를 통해 유효한 프로파일 파일이 구성되면 린터는 기록된 `deref_ns_p99` 값을 예산과 비교하며, 그렇지 않으면 역참조당 정적 15 ns 추정치로 폴백합니다.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ @verify(...) 필수
default_strategy_for_lint     = "fast"     # 자동 제안에 사용되는 모드
```

## 문서화 정책 {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # 부담이 크므로 선택적으로 활성화
example_must_compile      = true           # /// @example 블록이 `verum check`를 통과해야 함
```

## 명명 규칙 이외의 스타일 정책 {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## 심각도 / 출력 / 수정 정책 {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # 오타 방지 장치

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

`auto_fix` 수준:

- `off` — 수정을 적용하지 않고 출력으로 제안만 합니다.
- `safe-only`(기본값) — 의미를 변경하지 않음이 형식적으로 입증된 규칙(공백 정리, 중복 복제 제거, glob 임포트의 명시적 변환)만 적용합니다.
- `all` — `suggestion` 필드가 있는 모든 규칙을 적용합니다. 가독성을 위해 서식이 다시 지정될 수 있으므로 diff를 검토하십시오.
- `manual` — 사용자가 직접 적용할 수 있도록 통합 diff를 `target/lint/fixes.diff`에 출력합니다.

## 출력 스키마 {#output-schemas}

각 `--format`은 안정적이고 문서화된 스트림을 생성하므로, CI 스크립트와 대시보드는 패치 릴리스 간에도 출력 형태가 동일하게 유지된다고 신뢰할 수 있습니다.

### `--format human` — 범위 밑줄 진단 {#format-human-span-underlined-diagnostics}

모든 Rust / Python / JS 개발자에게 익숙한 형태입니다. 대괄호 안의 규칙 코드, `--> `가 붙은 파일 경로, 문제가 되는 소스 줄, 문제가 가리키는 열 아래의 캐럿(`^`) 밑줄, 그리고 규칙이 제안을 제공하는 경우 도움말 줄이 표시됩니다. `Box::new(5)`의 경우 할당 진단은 13열에 나타납니다. 두 번째 진단은 16열의 `::` 구분자를 가리킵니다.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

캐럿 길이는 해당 열에서 시작하는 식별자 유사 토큰을 따라가며, 지나치게 긴 줄이 화면을 가득 채우지 않도록 최대 80자로 제한됩니다. ANSI 색상은 기존의 `--color` 인식 경로를 통해 추가되며, `NO_COLOR=1`을 설정하면 ANSI를 제거하는 CI 로그에 유용한 흑백 버전으로 동일한 진단을 출력합니다.

이 형식은 사람이 읽기에 권장되는 기본 형식입니다. 기존 출력 파싱 스크립트와의 호환성을 위해 `pretty` 형식도 계속 제공됩니다(그리고 기본값으로 유지됩니다).

### `--format json` — 줄바꿈 구분 JSON {#format-json-newline-delimited-json}

줄당 하나의 이슈를 출력합니다. 모든 줄에는 `schema_version`이 포함되어 소비자가 필드를 파싱하기 전에 형식을 이해할 수 있는지 확인할 수 있습니다. 새 필드를 추가하는 것은 하위 호환성을 깨뜨리지 않으며, 필드를 이름 변경하거나 제거하면 버전이 올라갑니다. 아래의 할당 진단은 가독성을 위해 줄바꿈하여 표시한 예시입니다.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| 필드 | 타입 | 참고 |
|-------|------|-------|
| `event` | 문자열 | 진단 줄의 경우 항상 `"lint"` |
| `schema_version` | 정수 | `1` |
| `rule` | 문자열 | 케밥 케이스(kebab-case) 규칙 이름 |
| `level` | 문자열 | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | 문자열 | 실행 디렉터리 기준 상대 경로 |
| `line` | 정수 | 1부터 시작(1-indexed) |
| `column` | 정수 | 1부터 시작(1-indexed) |
| `message` | 문자열 | 사람이 읽을 수 있는 요약 |
| `fixable` | 불리언 | `--fix`가 이 이슈를 복구하는 방법을 알고 있으면 `true` |
| `suggestion` | 문자열 | 대체 / 힌트 텍스트. `fixable`이 `true`일 때 포함되며, 수정 불가능한 이슈에서도 수동 조치 힌트로 나타날 수 있음 |
| `fix.edits` | 배열 | 자동 수정이 가능할 때 제공되는 LSP 스타일의 구조화된 편집 목록. 정밀한 대체가 있는 `fixable` 이슈에만 포함됨. 각 요소: `{start_line, start_column, end_line, end_column, new_text}`, 모두 1부터 시작(1-indexed). 이 필드의 추가는 비파괴적(non-breaking)이며 `schema_version`은 1로 유지되고, `fix`를 이해하지 못하는 소비자는 이를 무시함 |

#### 스트리밍 및 정렬 {#streaming-ordering}

`--format json`은 실행에 `--baseline`(읽기 또는 `--write-baseline`)과 `--fix`가 모두 사용되지 않을 때 **스트리밍 모드**로 동작합니다. 진단은 각 파일의 파일별 단계가 완료되는 즉시 stdout으로 플러시되며, 파일 간(cross-file) 진단 결과는 파일 간 단계가 끝날 때 출력됩니다. 최초 바이트 출력 시간(Time-to-first-byte)이 "전체 코퍼스 지연 시간"에서 "단일 파일 지연 시간"으로 줄어들므로, 이후 파일들이 분석되는 동안 첫 번째 이슈를 먼저 렌더링하려는 IDE / CI 소비자에게 유용합니다.

결과적으로 **출력 순서는 파일별로 정렬되지 않습니다**. 스트리밍 순서는 작업자 스레드의 완료 순서를 따르므로 rayon 병렬 처리 하에서 비결정적입니다. 진단의 스키마상 안정적인 식별자는 `(rule, file, line, column)`이므로, 정렬된 목록이 필요한 소비자는 사후에 해당 키를 기준으로 정렬해야 합니다.

`--baseline` / `--write-baseline` / `--fix` 중 하나라도 활성화되면 실행기는 비스트리밍 경로로 폴백합니다. 즉, 모든 진단이 버퍼링, 정렬, 필터링된 후 단일 블록으로 출력됩니다. 스키마와 필드 집합은 동일하며 순서만 달라집니다.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

실행당 하나의 JSON 문서를 출력하며 OASIS SARIF 2.1.0 스키마를 준수합니다. GitHub Code Scanning, Azure DevOps 및 대부분의 정적 분석 애그리게이터에서 사용됩니다. 수준 어휘는 다음과 같이 매핑됩니다.

| Verum 수준 | SARIF 수준 |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (생략됨) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` 다음에 `1..N` 플랜이 오고 이슈당 하나의 `ok` / `not ok` 줄이 출력됩니다. 오류와 경고는 `not ok`를 출력하고, info와 hint는 엄격한 TAP 소비자가 비차단 이슈로 인해 실패하지 않도록 `ok ... # SKIP info`를 출력합니다. 각 `not ok`에는 규칙, 수준, 파일, 줄, 열을 담은 YAML 진단 블록이 포함됩니다.

### `--format github-actions` {#format-github-actions}

이슈당 하나의 워크플로 어노테이션 줄을 출력합니다: `::error file=path,line=N,col=M,title=<rule><message>`. 메시지의 줄바꿈은 GitHub의 줄 단위 어노테이션 파서에서 손상되지 않도록 `%0A`로 인코딩됩니다.

## 소스 내 속성 {#in-source-attributes}

`verum.toml`을 건드리지 않고 단일 항목에 대해 재정의할 수 있습니다. 케밥 케이스(kebab-case) 규칙 이름은 반드시 문자열 리터럴로 따옴표 처리해야 합니다(따옴표가 없으면 `unused-import`가 뺄셈 `unused - import`로 파싱됩니다).

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`require_allow_reason = true`(`strict` 프리셋의 기본값)일 때는 `reason = "..."`이 필수입니다. 해당 사유는 `--format json` 출력에 포함되어 리뷰어가 린트가 꺼진 *이유*를 확인할 수 있습니다.

속성 적용 범위:

- `fn`에 지정 → 해당 함수의 소스 범위(span)에 적용
- `type`에 지정 → 해당 타입 선언의 소스 범위에 적용
- `theorem`, `lemma`, `corollary` 또는 `axiom`에 지정 → 해당 선언의 소스 범위에 적용
- 모듈(파일) 수준에 지정 → 파일 내 모든 줄에 적용

## 규칙 지원 중단 및 마이그레이션 {#rule-deprecations-migration}

규칙 이름이 변경되거나 제거될 예정일 때 즉시 사라지지는 않습니다. 그렇게 하면 해당 규칙을 참조하는 모든 설정이 깨지기 때문입니다. 대신 규칙은 *Deprecated(지원 중단됨)* 상태로 전환됩니다. 더 이상 자체 진단을 발생시키지는 않지만, 해당 규칙에 대한 참조(`[lint.severity]`, `@allow / @deny / @warn`, CLI 플래그)는 한 번의 마이너 릴리스 동안 계속 동작하며 대체 규칙을 안내하는 힌트를 출력합니다.

지원 중단(deprecation) 주기는 다음과 같습니다.

1. **지원 중단 표시.** 규칙이 `since: "<version>"` 및 `replacement: Some(...)`와 함께 `DEPRECATED_RULES` 보조 맵으로 이동합니다. `--list-rules`는 `[DEPRECATED — use new-name]`으로 주석을 달아 표시합니다.
2. **한 릴리스 유예.** 이 기간 동안 두 이름이 모두 동작하며, 이전 이름의 억제 설정은 새 이름이 발생시키는 진단에도 계속 적용됩니다.
3. **제거.** 다음 마이너 릴리스에서 카탈로그와 지원 중단 맵 모두에서 해당 항목이 삭제됩니다. 여전히 이전 이름을 참조하는 설정은 `--validate-config`에서 실패합니다.

이 지원 중단 워크플로를 통해 규칙 이름이 변경되거나 폐기될 때까지 지원 중단 규칙 목록은 비어 있습니다.

## 린트 그룹 {#lint-groups}

`extends`는 4개의 내장 프리셋과 함께 선택적(opt-in) 규칙 패밀리를 위한 `verum::<group>` 핸들도 허용합니다. `[lint.severity]`에 각 이름을 일일이 나열하지 않고 명명된 규칙 묶음을 한꺼번에 켜고 싶을 때 그룹을 사용하십시오.

```toml
[lint]
extends = "verum::strict"
```

사용 가능한 그룹:

| 그룹 | 구성원 |
|-------|---------|
| `verum::correctness` | 모든 오류(error) 수준 규칙. 실제 버그를 잡아내는 최소한의 필수 게이트입니다. |
| `verum::strict` | 모든 안전성(safety) + 검증(verification) 규칙과 모든 오류 수준 규칙. CI 등급입니다. |
| `verum::pedantic` | 모든 힌트(hint) 수준 규칙. 코드베이스 리팩터링 모드입니다. |
| `verum::nursery` | 실험적 규칙(`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). 다른 모든 프리셋에서는 기본적으로 꺼져 있습니다. |
| `verum::deprecated` | 제거 예정인 규칙. 지원 중단된 규칙이 없을 때는 비어 있습니다. |

`verum lint --list-groups`를 실행하면 각 그룹과 현재 속한 규칙 목록을 출력합니다. 레지스트리가 단일 진실 공급원(source of truth)이므로 이 명령은 바이너리가 실제로 적용하는 규칙과 항상 일치합니다.

## 사용자 정의 규칙 {#custom-rules}

두 가지 형태가 있습니다. **정규식(regex)** 규칙(텍스트 스캔 — 빠르고 유연하며 TODO 형식 같은 문자열 관례를 잡는 데 유용함)과 **AST 패턴(AST-pattern)** 규칙(AST 인지 — 훨씬 더 정밀하며, 파싱된 모듈을 순회하므로 문자열 리터럴이나 주석 내부의 부분 문자열에는 반응하지 않음)입니다. 각 규칙은 `pattern` 또는 `[lint.custom.ast_match]` 중 정확히 하나만 제공해야 합니다.

### 정규식 규칙 {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # 자동 수정 대체 텍스트 (선택 사항)
```

### AST 패턴 규칙 {#ast-pattern-rules}

```toml
# 1. 메서드 호출 일치: 모든 `.method(...)` 호출.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. 자유 함수 호출 일치: 점으로 구분된 경로 피호출자.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. 속성 일치: 해당 @attribute를 가진 모든 항목.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. unsafe 블록 일치: 모든 `unsafe { ... }` 블록.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

네 가지 `kind` 값은 팀에서 가장 필요로 하는 AST 형태(메서드 호출, 자유 함수 호출, 속성 검사, `unsafe` 블록)를 빠짐없이 다룹니다. 각 규칙은 `verum_ast.Visitor`를 통해 파싱된 모듈을 순회하며 자신의 `name` 아래로 진단을 내보내므로, 내장 규칙이 사용하는 것과 동일한 `[lint.severity]`, 파일별 재정의, `@allow(...)` 속성 및 `--severity` 필터가 사용자 정의 규칙에도 일관되게 적용됩니다.

| 필드 | 필수 여부 | 의미 |
|-------|----------|---------|
| `name` | 예 | 규칙 이름(케밥 케이스, 내장 규칙과 충돌 불가) |
| `pattern` | pattern / ast_match 중 하나 | PCRE 계열 정규식 |
| `ast_match.kind` | pattern / ast_match 중 하나 | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | `method_call`인 경우 | 메서드 이름(예: `"unwrap"`). 비어 있으면 모든 메서드와 일치 |
| `ast_match.path` | `call`인 경우 | 점으로 구분된 피호출자 경로(예: `"core.unsafe.from_raw"`). 비어 있으면 모든 자유 호출과 일치 |
| `ast_match.name` | `attribute`인 경우 | `@`를 제외한 속성 이름(예: `"deprecated"`) |
| `message` / `description` | 예 | 표시할 메시지 |
| `level` / `severity` | 아니오 | `error \| warn \| info \| hint`; 기본값 `warn` |
| `paths` | 아니오 | 포함할 glob 패턴 |
| `exclude` | 아니오 | 제외할 glob 패턴 |
| `suggestion` | 아니오 | `--fix`용 대체 텍스트(정규식 규칙 전용) |

## 프리셋 {#presets}

내장 `extends` 값입니다. 각 프리셋은 아래 표에 따라 심각도 맵을 채우며, 명시적인 `[lint.severity]` 항목이 항상 프리셋 선택보다 우선합니다. 따라서 `extends = "strict"`와 `severity.deprecated-syntax = "warn"`을 함께 지정하면 해당 단일 규칙만 제외하고 나머지는 모두 `strict`를 유지합니다.

| 프리셋 | 동작 |
|--------|-----------|
| `minimal` | `Error` 수준 규칙만 error로 유지되고 나머지는 모두 `Off`가 됩니다. 경고 홍수 없이 레거시 코드를 Verum으로 포팅할 때 유용합니다. |
| `recommended` *(기본값)* | 각 규칙이 내장 기본 수준을 유지합니다. 프리셋을 지정하지 않았을 때의 기본 동작입니다. |
| `strict` | 모든 error는 error로 유지되고, **Safety(안전성)** 및 **Verification(검증)** 경고는 *error로 승격*되며, 나머지는 기존 수준을 유지합니다. CI 등급입니다. |
| `relaxed` | error는 error로 유지되고, warning → info, info → hint로 낮아집니다. 빌드를 깨뜨리지 않는 IDE 전용 "제안 모드"로 유용합니다. |

다음 표는 프리셋이 주요 규칙에 미치는 영향을 보여줍니다. 전체 카탈로그는 `verum lint --list-rules`를 사용하십시오.

| 규칙 | 범주 | 기본값 | minimal | recommended | strict | relaxed |
|------|---------|---------|---------|------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

구현 세부 사항: `lint` 모듈의 `LintPreset.level_for`를 참고하십시오.

## 우선순위 스택 {#precedence-stack}

`verum lint`가 `(rule, file, item)`에 대한 유효 심각도를 결정할 때는 다음 순서(높은 우선순위부터)로 규칙을 적용합니다.

1. **소스 내 속성** — 해당 항목 또는 둘러싼 파일의 `@allow("rule")`, `@deny("rule")`, `@warn("rule")`(일치하는 가장 작은 줄 범위가 우선함). `@allow`는 설정 심각도 조회가 실행되기 전에 일치하는 진단을 제거하며, `@deny`와 `@warn`은 파일 또는 규칙 설정 항목으로 재정의되지 않는 한 해당 항목의 진단 수준을 설정합니다.
2. **활성 프로파일** — `--profile <name>` 또는 `$VERUM_LINT_PROFILE`(`[lint.profiles.<name>]`)로 선택되며 기본 설정 위에 병합됩니다.
3. **파일별 재정의** — `[lint.per_file_overrides]`(가장 긴 일치 glob 패턴이 우선함).
4. **규칙별 심각도** — `[lint.severity]`.
5. **허용 / 거부 / 경고 / 비활성화 목록** — 최상위 `[lint]`(`disabled`, `allowed`, `denied`, `warned`).
6. **확장 프리셋 또는 그룹** — `recommended` / `strict` / `minimal` / `relaxed` 또는 `verum::<group>`.
7. **내장 기본값** — 규칙 고유의 수준.

비어 있거나 설정되지 않은 항목은 다음 계층으로 넘어갑니다. 명시적인 `off`(또는 `allow` / `disable`)는 해당 계층에서 규칙을 억제합니다. 규칙별 심각도가 결정된 후에는 CLI 런타임 옵션이 적용됩니다. `--severity <level>`은 해당 임곗값 이상의 진단으로 출력을 필터링하고, `--baseline`은 기준선(baseline)에 등록된 이슈를 침묵시키며, `--deny-warnings` / `--max-warnings <N>`은 종료 상태를 제어합니다.

## CLI 인터페이스 {#cli-surface}

`--fix` 및 `--deny-warnings` 외에 다음 옵션을 지원합니다.

```bash
verum lint --profile ci                  # 활성 프로파일
verum lint --explain unused-import       # 규칙에 대한 문서 및 예제
verum lint --list-rules                  # 알려진 모든 규칙 및 범주
verum lint --list-groups                 # 모든 린트 그룹 및 소속 규칙
verum lint --validate-config             # 설정만 검증 후 0/non-0으로 종료
verum lint --since origin/main           # 참조 대비 변경된 파일만 검사
verum lint --new-only-since origin/main  # 참조 대비 새로 도입된 이슈만 검사
verum lint --severity error              # 해당 수준 이상만 보고
verum lint --format human                # 범위 밑줄이 포함된 사람용 출력
verum lint --format sarif > x.sarif      # 기계 판독용 출력
verum lint --format github-actions       # ::warning file=…::msg 어노테이션
verum lint --max-warnings 50             # 경고가 예산을 초과하면 실패
verum lint --no-cache                    # 파일별 다이제스트 캐시 우회
verum lint --clean-cache                 # target/lint-cache/ 삭제 후 종료
verum lint --watch                       # 변경 감시, 저장 시 재린트
verum lint --threads 4                   # 워커 수 (0 = 순차 실행)
```

`verum lint`는 `-D`, `-W`, `-A`, `-F` 플래그를 **받지 않습니다**. 해당 플래그는 `verum build`에서 컴파일러 빌드 린트(`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity` 등)용으로 사용됩니다. 개별 `verum lint` 규칙을 조정하려면 `[lint.severity]`, `[lint.per_file_overrides]`, `[lint.profiles.*]`, 또는 소스 내 `@allow` / `@deny` / `@warn` 속성을 사용하십시오.

### `--max-warnings N` 예산 — `verum lint` {#--max-warnings-n-budget}

모든 필터(`severity_map`, 파일별 재정의, `--severity`, 베이스라인, `@allow`)를 적용한 뒤 방출된 경고가 N개를 초과하면 실행을 실패 처리합니다. 오류(error)는 N과 무관하게 항상 실패하며, 이 예산은 경고(warning) 범주에만 적용됩니다.

| 호출 | 효과 |
|------------|--------|
| `--max-warnings 0` | 경고가 하나라도 있으면 실패합니다. `--deny-warnings`와 동일합니다. |
| `--max-warnings 50` | 경고가 50개 이하이면 통과, 50개를 초과하면 실패합니다. |
| (생략됨) | 상한이 없습니다. 설정된 경우 `--deny-warnings` 시맨틱이 적용됩니다. |

점진적 코드 정리 중에 사용하는 전형적인 CI 게이트입니다.

```bash
verum lint --severity warn --max-warnings 50
```

팀이 경고를 수정해 나가면서 예산을 낮춥니다. 누군가 51번째 경고를 추가하는 순간 빌드가 실패하므로 기준선이 후퇴하는 것을 막을 수 있습니다.

## 유효성 검사 {#validation}

설정 오류는 친절해야 합니다. 로더는 다음 순서로 검증합니다.

1. **스키마** — 모든 키가 인식되는지 확인하며, 알 수 없는 키가 있으면 `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`를 출력합니다.
2. **규칙 이름** — 참조된 모든 규칙은 알려진 규칙이어야 합니다. 오타에는 수정 제안이 포함됩니다.
3. **임계값 범위** — 음수이거나 범위를 벗어난 값은 거부됩니다.
4. **프로파일 순환** — 프로파일 간 `extends` 순환이 발생하면 순환 추적 정보와 함께 감지합니다.
5. **계층 참조** — 선언되지 않은 계층을 참조하는 금지 목록(ban)은 경고를 출력합니다.

`verum lint --validate-config`는 검증기만 실행합니다. 종료 코드는 0 또는 0이 아닌 값이므로 pre-commit 훅과 CI에서 사용할 수 있습니다.

## 설정 예시 {#sample-configs}

### 소규모 라이브러리 — 최소 의례 {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### 프로덕션 애플리케이션 — 엄격 모드 {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # 핫 경로는 반드시 계층 승격되어야 함

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### 연구용 코드베이스 — IDE 전용 제안 {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## 참고 항목 {#see-also}

- **[레퍼런스 → CLI 명령어 → verum lint](/ko/docs/reference/cli-commands#verum-lint)** — 모든 플래그 안내.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml)** — 전체 매니페스트 스키마.
- **[레퍼런스 → 속성 레지스트리](/ko/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[도구 → CLI](/ko/docs/tooling/cli)** — 빠른 레퍼런스.
