---
sidebar_position: 36
title: 린터 레시피
description: "Verum 문서: 린터 레시피."
locale: "ko"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/ko/docs/cookbook/linter-recipes"
---

# 린터 레시피 {#linter-recipes}

일상적인 개발 워크플로에 `verum lint`를 바로 적용할 수 있도록 복사해 쓸 수 있는 스니펫 모음입니다. `[lint]` 스키마는 **[레퍼런스 → 린트 설정](/ko/docs/reference/lint-configuration)**을, 개별 규칙의 의미는 **[레퍼런스 → 린트 규칙](/ko/docs/reference/lint-rules)**을 참고하십시오.

## 빠른 시작 {#quick-start}

`verum lint`를 실행하기 전에 명시적 정제(refinement) 타입, 모든 경우를 다루는 분기, 미사용 바인딩이 없는 린트 클린 Verum 모듈부터 시작합니다:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## 로컬에서 "지금 당장 깨진 부분" 확인하기 {#local-what-s-broken-right-now}

```bash
verum lint                        # 기본 심각도로 모든 내장 규칙 실행
verum lint --format human         # 범위 밑줄, 색상, 사람이 읽기 쉬운 형식
verum lint --format json | jq .   # 임시 분석용 NDJSON
verum lint --explain todo-in-code # 단일 규칙의 전체 문서
verum lint --explain todo-in-code --open  # 브라우저에서 문서 페이지 열기
verum lint --list-rules           # 바이너리가 인식하는 모든 규칙
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # 저장 시 다시 린트 (300ms 디바운스)
```

`--format human` 출력 형태는 rust / clippy / ruff 사용자에게 익숙한 형식입니다. 대괄호 안의 규칙 코드, `--> `로 시작하는 파일 경로, 캐럿(`^`) 밑줄이 그어진 소스 줄, 도움말 제안을 출력합니다. CI 로그에서는 `NO_COLOR=1`을 설정하십시오.

## 베이스라인으로 strict 모드 점진적 도입하기 — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

이미 경고가 200개 쌓여 있는 코드베이스에 더 엄격한 린트 프리셋을 켜는 일은 *"좋은 생각이지만 결국 안 하게 되는"* 전형적인 문제입니다. `--write-baseline`은 현재 상태를 JSON 파일로 스냅샷해 저장소에 커밋해 두고, 이후 실행에서는 베이스라인에 *없는* 문제만 실패로 처리합니다.

```bash
# 1. 현재의 N개 문제를 스냅샷합니다. 파일을 커밋하십시오.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. 이제부터 CI는 새로운(NEW) 문제에 대해서만 실패합니다.
#    기존 200개의 경고는 팀이 해결하기 전까지 무시됩니다.
verum lint --severity warn --max-warnings 0
```

누군가 오래된 경고를 수정하면 해당 규칙이 더 이상 발생하지 않으므로, 다음 `--write-baseline` 실행 시 베이스라인에서 제거됩니다(현재 실행에 나타나지 않는 항목은 자동으로 정리됨).

매칭 정책:
- `(rule, file, message_hash)`는 정확히 일치해야 합니다.
- 줄 위치는 ±5줄 범위의 이동이 허용됩니다. TODO 주석을 세 줄 아래로 옮겨도 억제가 풀리지 않습니다. ±5줄을 벗어나면 새로운 발생으로 취급합니다.

CLI 플래그:

| 플래그 | 동작 |
|---|---|
| `--baseline FILE` | FILE에서 억제 목록을 읽습니다(기본값: 존재할 경우 `.verum/lint-baseline.json`). |
| `--no-baseline` | 이번 실행에서 베이스라인 조회를 비활성화합니다. |
| `--write-baseline` | 현재 실행의 문제 집합을 FILE에 스냅샷합니다. 문제가 있어도 종료 코드 0으로 종료합니다. |

기본 베이스라인 경로는 자동으로 감지됩니다. `.verum/lint-baseline.json`이 존재하면 별도 플래그 없이도 사용됩니다. 따라서 베이스라인을 시드한 뒤에는 그냥 `verum lint`만 실행해도 의도대로 동작합니다.

## Pre-commit 훅 {#pre-commit-hook}

복사/붙여넣기 없이 한 번에 설정하는 빠른 방법입니다:

```bash
verum hooks install
```

이 명령은 `verum lint --since HEAD --severity error`와 `verum fmt --check`를 실행하는 `.git/hooks/pre-commit`을 생성합니다. 이 스크립트에는 헤더 마커가 포함되어 있어 `verum hooks uninstall`은 도구가 작성한 훅만 제거하며, 사용자가 직접 작성한 훅은 덮어쓰거나 삭제하지 않습니다.

```bash
verum hooks status      # 훅이 설치되어 있는가? 우리가 관리하는 훅인가?
verum hooks install --force   # 기존 훅 덮어쓰기
verum hooks uninstall   # 제거 (우리가 소유한 경우에만)
```

추가 검사나 프로젝트 전용 게이트가 포함된 사용자 지정 훅이 필요한 경우 수동 레시피를 사용하십시오:

```bash
#!/usr/bin/env bash
set -euo pipefail

# 변경된 .vr 파일이 없으면 빠르게 종료 코드 0으로 종료
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. 스키마 검증 — 잘못된 verum.toml에 대해 즉시 실패
verum lint --validate-config

# 2. 오류(error) 심각도로만 린터 실행 — 경고/정보는 커밋을 막지 않지만
#    에디터에는 계속 표시됩니다.
verum lint --severity error

# 3. 선택 사항: 점진적 정리를 위한 경고 예산
verum lint --severity warn --max-warnings 50
```

`.git/hooks/pre-commit`으로 저장하고 `chmod +x`를 실행하십시오.

## 프로젝트를 "strict" 모드로 고정하기 {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# 알려진 패턴에 대해서는 소수의 예외를 허용합니다.
[lint.severity]
todo-in-code = "warn"        # TODO 때문에 CI가 실패하지 않도록 함

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"`는 모든 안전성 / 검증 경고를 오류(error)로 승격합니다. 오버라이드는 `tests/`와 `benches/`를 예외 처리하여 테스트 전용 패턴이 빌드를 깨뜨리지 않게 합니다.

## PR 전용 문제 보고 {#pr-only-issue-reporting}

`--since GIT_REF`는 REF 이후 변경된 파일만 린트하지만, 해당 파일의 *모든* 문제를 보고하므로 기존 문제도 함께 나타납니다. *"이 PR만 깨끗하게 유지"*하는 게이트에서는 보통 diff로 새로 유입된(NEW) 문제만 원할 것입니다. `--new-only-since`가 바로 그 역할을 합니다:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

동작 방식:

1. HEAD(PR 브랜치)를 린트합니다 → 집합 A.
2. 임시 디렉터리에 `git worktree add --detach <REF>`를 생성하고 린트합니다 → 집합 B.
3. A − B(규칙, 파일, 줄, 메시지 해시 기준으로 매칭)를 보고합니다.
4. worktree를 정리합니다.

worktree 방식은 사용자의 인덱스나 스테이징 영역을 전혀 건드리지 않으며, 실제 작업 트리에서 동시에 편집이 일어나더라도 실행 도중 결과가 바뀌지 않습니다. `--since`와는 함께 사용할 수 없습니다.

## CI 게이트 (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions`는 `::error file=…,line=N,col=M,title=<rule>::<msg>` 주석을 출력하여 GitHub UI의 *PR diff에 인라인으로* 바로 표시되므로 별도의 리포터 단계가 필요 없습니다.

## CI 게이트 (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## 종합 CI 레시피 (프로덕션) {#comprehensive-ci-recipe-production}

다음 파이프라인은 본격적인 프로덕션 CI를 위해 모든 안정적인 플래그를 권장 순서대로 결합합니다:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

각 단계가 제공하는 이점은 다음과 같습니다:

- **validate-config** — 잘못 구성된 `verum.toml`에서 빠르게 실패합니다. 비용이 거의 들지 않습니다.
- **--new-only-since** — 기존 레거시 잡음이 모든 변경을 막지 않도록 PR에서는 NEW 문제에 대해서만 실패합니다.
- **--max-warnings + --baseline** — PR 게이트 이후 전체 코드베이스를 검사합니다. 베이스라인은 기존의 200개 경고를 억제하고, 경고 예산은 팀이 더 많은 경고를 추가하지 않도록 방지합니다.
- **SARIF upload** — 실패 시에도(`if: always()`) 실행되므로 빌드 결과와 무관하게 GitHub Code Scanning에 보고서가 전달됩니다.

## 레거시 코드베이스 마이그레이션 {#migrating-a-legacy-codebase}

1단계 — 명확한 오류만 표시되도록 `minimal`에서 시작합니다:

```toml
[lint]
extends = "minimal"
```

2단계 — 규칙을 하나씩 켭니다:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # 임포트 정리가 준비되면 추가
deprecated-syntax     = "error"       # minimal에서도 이미 error였음
empty-refinement-bound = "error"      # AST 기반, 오탐(false positive) 없음
```

3단계 — 코드베이스가 깨끗해지면 `recommended`로 전환합니다:

```toml
[lint]
extends = "recommended"
```

## 간단한 수정 사항 자동 적용하기 {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # 자동 수정 가능한 모든 규칙의 제안 적용
verum lint --fix && git diff      # 결과 검토
```

예를 들어 `--fix`는 `Vec<T>`를 `List<T>`로 바꿀 수 있습니다. Rust 스타일 `Box::new(x)` 호출의 경우 `deprecated-syntax` 진단은 `Heap.new(x)`로 수동 수정하도록 제안합니다.

## 단일 문제 억제하기 {#suppressing-one-issue}

억제 이유가 멀리 떨어진 설정 파일이 아니라 *설명하는 코드 바로 옆*에 있어야 하는 호출 지점에서는 소스 내 `@allow / @deny / @warn`을 사용하십시오:

```verum
@allow("unused-import", reason = "derive 매크로가 볼 수 있어야 함")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

첫 번째 인자는 **문자열 리터럴**입니다(규칙 이름은 kebab-case를 사용하므로 Verum 식별자로 파싱할 수 없습니다). 억제 범위는 해당 항목의 소스 스팬이며, 겹칠 경우 가장 구체적인(가장 작은) 매칭이 우선합니다. 소스 내 속성은 항상 `[lint.severity]` 및 CLI 플래그보다 우선합니다. 자세한 내용은 **[레퍼런스 → 속성 레지스트리 → 린트 억제](/ko/docs/reference/attribute-registry#lint-suppression-promotion)**를 참고하십시오.

설정을 통해 규칙 수준에서 억제할 수도 있습니다:

```toml
[lint.severity]
unused-import = "off"       # 전역 비활성화
```

또는 잡음이 특정 경로 집합(레거시 모듈, 생성된 글루 코드, 통합 테스트)에 집중되어 있다면 파일별로 지정할 수 있습니다:

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

글롭(glob) 패턴은 `**`, `**/`, `/**`, `*`(단일 세그먼트) 및 일반 부분 문자열 `*`를 인식합니다. 여러 패턴이 같은 파일에 매칭되면 가장 구체적인(가장 긴) 패턴이 우선합니다.

## 정제 타입 함정 포착하기 {#catching-refinement-type-traps}

두 가지 AST 기반 규칙이 다른 린터가 찾지 못하는 버그를 잡아냅니다:

```verum
type Always is Int{ true };                  // 힌트: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // 오류: empty-refinement-bound
//                                              범위 `101..=49`가 비어 있음
```

`Empty`는 생성할 수 없는 타입이므로 `Empty` 값을 가진다고 가정한 모든 호출 지점은 죽은 코드(dead code)입니다. 이를 런타임보다 린트 단계에서 포착하는 편이 훨씬 저렴합니다.

## 프로젝트 전용 AST 규칙 작성하기 {#author-a-project-local-ast-rule}

Rust 패스를 작성하지 않고 프로덕션 코드에서 `.unwrap()`을 금지하고 싶으십니까? `[lint.custom.ast_match]`는 AST 형태를 선언적으로 기술합니다:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "unwrap() 대신 `?` 또는 `expect(\"이유\")`를 사용하십시오"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

기본으로 제공되는 다른 매칭 형태도 있습니다:

```toml
# 모든 직접 `panic(...)` 호출을 금지합니다.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "패닉은 정제 타입으로 검증된 사전조건 뒤에서만 허용됩니다"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 모든 `@deprecated` 항목을 드러냅니다 — 릴리스 분기 전 유용합니다.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated 항목은 릴리스 전에 제거되어야 합니다"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 애플리케이션 계층에서 모든 `unsafe { ... }` 블록을 금지합니다.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe는 런타임 / FFI 브리지 전용입니다"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST 패턴 규칙은 정규표현식 규칙보다 훨씬 정밀합니다 —
`verum_ast::visitor::Visitor`를 통해 파싱된 모듈을 순회하므로 문자열
리터럴이나 주석 내부의 텍스트에는 반응하지 않습니다. 글롭 패턴을 사용하는
`[lint.per_file_overrides]`와 달리, `[[lint.custom]]`의 `paths`와
`exclude`는 리터럴 경로 부분 문자열(`"src/"` 또는 `"src/legacy/"` 등)과
일치한다는 점에 유의하십시오. 사용자 지정 규칙은 `[lint.severity]`, 파일별
오버라이드, `@allow(...)`에 내장 규칙과 동일하게 참여합니다.

## 린트 출력을 프로그래밍 방식으로 읽기 {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # 오류 개수
```

JSON 스키마는 릴리스 간에 안정적으로 유지됩니다. 자세한 내용은 [린트 설정 § 출력 형식](/ko/docs/reference/lint-configuration#severity-output-fix-policy) 절을 참고하십시오.

## 관련 문서 {#see-also}

- **[레퍼런스 → 린트 설정](/ko/docs/reference/lint-configuration)** — 전체 스키마.
- **[레퍼런스 → 린트 규칙](/ko/docs/reference/lint-rules)** — 모든 규칙과 예제.
- **[아키텍처 → 린트 엔진](/ko/docs/architecture/lint-engine)** — 내부 동작(텍스트 스캔 + AST).
- **[도구 → CLI](/ko/docs/tooling/cli)** — `verum lint` 빠른 레퍼런스.
