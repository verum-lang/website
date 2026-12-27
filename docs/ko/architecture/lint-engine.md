---
sidebar_position: 19
title: "린트 엔진"
description: "verum lint가 파싱 오류 허용 텍스트 스캔 엔진과 verum_fast_parser AST 패스 엔진을 선언적 사용자 정의 규칙 및 파일별 다이제스트 캐싱과 결합하는 방식입니다."
locale: "ko"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/ko/docs/architecture/lint-engine"
---

# 린트 엔진 아키텍처 {#lint-engine-architecture}

`verum lint`는 단일 바이너리 내에 **협력하는 두 개의 엔진**을 탑재하고 있으며,
둘 다 `commands::lint::lint_file`에서 호출됩니다:

1. **텍스트 스캔 엔진** — 빠르고 줄 기반이며 비용이 적게 듭니다.
   "Rust식 관용구(rust-ism)" 유형(`Box::new`, `Vec`, `String`, …)과
   정규표현식 형태가 근거가 되는 모든 규칙을 포착합니다. `lint`
   모듈 내에 인라인으로 구현되어 있습니다.
2. **AST 엔진** — `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`)를 통해 파일을 컴파일러 AST
   (`verum_ast::Module`)로 직접 파싱한 뒤, 결과 `Module`을 프로덕션
   `verum_ast::Visitor` 트레이트로 순회합니다. 정제 술어(refinement
   predicate), 속성 목록, `using [...]` 절, 마운트 경로 및 타입
   시그니처 등 구조적 지식이 필요한 모든 규칙에서 사용됩니다.
   `lint_engine` 모듈에 구현되어 있습니다.

   무손실 레드-그린 구문 트리(`verum_parser` / `verum_syntax`)는
   IDE/LSP 전용(`verum_lsp`)이며 `verum lint`나 컴파일러 파이프라인에서는
   사용되지 않습니다.

두 엔진은 직교적입니다. 텍스트 스캔 규칙에는 AST가 없고, AST 규칙에는
문자열 뷰가 없습니다. 각 엔진은 파일마다 독립적으로 실행되며 진단을
`LintConfig::effective_level`로 필터링된 단일 이슈 목록으로 병합합니다.

## 빠른 시작 {#quick-start}

빠른 구문 린트 패스와 의미 정제/CBGR 린트 패스를 모두 통과하는 간결한 정제 함수를 실행해 봅니다:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## 왜 두 개의 엔진인가 {#why-two-engines}

텍스트 스캔이 유리한 영역:

- 정규표현식 패턴 매칭(`\.unwrap\(\)`),
- 속도(파싱 없는 단일 패스, 줄 기반),
- 아직 파싱되지 않는 파일(편집 중인 IDE 상태)에서의 동작.

AST가 유리한 영역:

- 속성 검사(`@verify` 또는 `@hot` 존재 여부),
- 타입 형태 검사(`TypeKind::Refined { predicate, .. }`),
- 이름의 *바인딩 스코프* 파악(사용된/미사용 임포트, 섀도잉 감지,
  정제 술어 내 `it` 해석),
- 오탐(false-positive) 방지(문자열 리터럴 안의 `TODO`는 AST에서
  TODO 주석이 *아님*).

두 가지를 모두 최고 수준으로 처리하는 단일 통합 엔진을 만들려면 파서
허용형 텍스트 스캐너를 다시 구축하거나(clippy의 선택이며 clippy는
rustc 내부에 존재함) 텍스트 스캔의 복원력을 포기해야 합니다. Verum의
이중 엔진 분리는 각 엔진을 최선의 상태로 유지합니다.

## 린트 패스 인터페이스 {#the-lint-pass-interface}

모든 AST 규칙은 하나의 *패스(pass)*입니다. 패스는 자신에 대한 다섯
가지 정보와 실행을 위한 단일 진입점을 노출하는 작은 단위입니다:

| 항목            | 역할 |
|-----------------|------|
| `name`          | `[lint]` 구성에서 참조되는 안정적인 식별자. |
| `description`   | `verum lint --explain`에서 표시되는 한 줄짜리 사용자용 요약. |
| `default_level` | 사용자가 재정의하지 않았을 때 패스가 방출하는 심각도. |
| `category`      | 프리셋에서 사용되는 분류(`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | 파일별 컨텍스트에 대해 패스를 실행하고 원시 발견 사항(raw findings)을 반환. |

패스 집합은 **정적 레지스트리**입니다. 엔진은 컴파일 시점에 사용
가능한 모든 패스를 내장하며 플러그인 로더는 없습니다. 규칙을 추가한다는
것은 레지스트리에 항목 하나를 추가하고 규칙 테이블에 서술자 하나를
추가하는 것을 의미합니다 — 빌드 스크립트나 등록 매크로가 필요 없습니다.

패스는 일반적으로 무상태(stateless)입니다. 호출별 상태는 패스가 `check`
내부에서 생성하는 새로운 비지터(visitor) 안에 유지됩니다. 비지터는
`verum_ast`가 내보내는 프로덕션 AST 비지터이며, 린트 엔진은 별도의
병렬 워커(walker)를 유지하지 않습니다. 새 패스는 관심 있는 방문
메서드만 재정의하며, 다른 모든 노드는 기본적으로 자동 순회됩니다.

## 린트 컨텍스트 {#the-lint-context}

각 패스는 세 개의 필드를 가진 파일별 컨텍스트를 전달받습니다:

| 필드     | 역할 |
|----------|------|
| `file`   | 진단 위치 표시에 사용되는 검사 대상 경로. |
| `source` | 바이트 수준 조회가 필요한 패스에서 사용하는 원본 소스 텍스트. |
| `module` | 이미 파싱된 AST. |

패스는 항상 **이미 파싱된** 모듈을 받습니다. 파일 I/O와 파싱은 패스마다가
아니라 파일당 한 번만 수행됩니다. 새로운 패스를 추가하는 비용은 사실상
없습니다.

## Span → (line, column) {#span-line-column}

Verum 스팬(span)은 바이트 범위입니다. 린트 진단은 편집기를 위해 `(line,
column)`을 필요로 하므로, 엔진은 호출당 한 번 소스를 순회하는(파일
크기에 선형 비례) 헬퍼를 제공합니다. 일반적인 린트 이슈 빈도(파일당
수십 건)에서 이 비용은 무시할 수 있는 수준입니다.

## 엔진 통합 {#engine-integration}

`lint_file`은 두 엔진을 순서대로 실행합니다:

1. 파일을 한 번 **읽습니다**.
2. 단일 소스 패스에서 생성된 경량 줄 기반 서술자를 사용하여 원시 텍스트에
   대해 **텍스트 스캔 규칙**을 실행합니다. 이 단계는 파싱 오류를 허용하며
   항상 실행됩니다.
3. 파일이 오류 없이 파싱된 경우에만 **AST 패스**를 실행합니다. 파싱된
   모듈은 린트 컨텍스트를 통해 모든 패스와 공유됩니다.
4. 결과 이슈 목록을 **집계**하여 호출자에게 반환합니다.

파싱에 실패하면 AST 패스는 단순히 실행되지 않으며, 텍스트 스캔 결과는
여전히 보고됩니다. 이를 통해 린터는 반쯤 작성된 파일에 대해 IDE가
기대하는 것과 동일한 견고성을 제공합니다.

## 심각도 해석 {#severity-resolution}

두 엔진 모두 각 규칙의 *기본(default)* 수준으로 이슈를 방출합니다.
필터링은 수집 **이후**에 수행됩니다. 모든 원시 이슈에 대해 우선순위
스택을 순회하여 유효 수준을 계산하고, 해석된 수준으로 이슈를 방출하거나
규칙이 꺼져 있는 경우 폐기합니다.

우선순위 스택은
[린트 구성 → 우선순위 스택](/ko/docs/reference/lint-configuration#precedence-stack)에
문서화되어 있습니다:
`severity_map` → 프리셋 → 비활성화(disabled) / 거부(denied) /
허용(allowed) / 경고(warned) → 기본값(default).

## 차용한 교훈 {#lessons-borrowed}

| 출처 | 차용한 설계 |
|--------|--------------|
| **rustc / clippy** (`LateLintPass`) | "패스가 AST를 순회한다"는 관용구와 비지터 기본 순회 패턴. Verum은 MIR에 해당하는 단계가 없고 모든 패스가 단일 단계 AST라는 점에서 다릅니다. |
| **scalafix** (규칙 검색) | 플러그인 로더 대신 정적 레지스트리 모델. 규칙 추가 = 슬라이스에 추가; 빌드 스크립트나 등록 매크로 불필요. |
| **biome / oxc** (JS/TS) | 결과 집계 — 패스는 원시 결과를 방출하고 엔진이 다운스트림에서 심각도별로 필터링. `LintLevel::Off` 단락(short-circuit) 평가와 일관됨. |
| **golangci-lint** | *공유 파일 상태로 여러 린터를 실행*하는 개념. Verum의 이중 엔진 분리가 이를 반영하며, 각 패스는 규칙마다 다시 파싱하지 않고 파싱된 `Module`을 공유함. |

## 새 규칙 추가하기 {#adding-a-new-rule}

1. `lint_engine` 모듈에 `LintPass` 구현이 하나 있는 구조체를 추가합니다.
2. `--list-rules`, `--explain`, `--validate-config`에서 인식할 수 있도록
   `lint.rs`의 `LINT_RULES` 상수에 `LintRule { name, level, description, category }`
   항목을 추가합니다.
3. `lint_engine::passes()`의 `PASSES` 슬라이스에 구조체를 추가합니다.
4. [린트 규칙 → 카테고리](/ko/docs/reference/lint-rules) 아래에 문서화합니다.

이것으로 끝입니다 — 다른 파일을 수정할 필요가 없습니다. CLI, JSON / GitHub
Actions 포매터, severity-map / 프리셋 / `--validate-config` 연결이 모두
자동으로 작동합니다.

## 사용자 작성 AST 규칙 {#user-authored-ast-rules}

내장 패스만이 구조적 린트를 추가하는 유일한 방법은 아닙니다 —
`[[lint.custom]]`은 AST 형태를 선언적으로 기술하는 `[lint.custom.ast_match]`
블록을 허용합니다. `CustomAstRulesPass`는 로드된 `LintConfig`에서 각
사용자 규칙을 읽고 파일당 파싱된 모듈에 대해 소형 `Visitor`를 실행합니다.

규칙마다 별도의 패스를 두지 않고 *모든* 사용자 AST 규칙에 단일 패스를
사용하는 이유:

- 사용자 규칙 이름은 정적 `PASSES` 레지스트리가 아니라 `LintConfig`에
  존재합니다 — 컴파일 시점이 아니라 런타임에 발견됩니다.
- 각 사용자 규칙의 매처는 네 가지 고정 형태 중 하나입니다 — 사용자 제공
  로직은 없고 데이터만 존재합니다. 따라서 하나의 패스와 `spec.kind`에
  대한 하나의 `match`가 모든 경우를 포괄합니다.
- 파일당 하나의 비지터에 모든 규칙을 통합함으로써, 사용자 규칙이 몇 개
  정의되든 AST를 정확히 한 번만 순회합니다.

사용자 AST 규칙은 정확히 네 가지 `kind` 값을 지원하며, 각각은 잘 정의된
하나의 AST 형태와 매칭됩니다:

| `kind`         | 매칭 대상 |
|----------------|-----------|
| `method_call`  | 메서드 호출 표현식(`receiver.name(args)`). |
| `call`         | 함수 호출 표현식. |
| `attribute`    | 모듈 수준 항목에 부착된 속성. |
| `unsafe_block` | `unsafe { ... }` 표현식 블록. |

사용자 규칙은 코드가 아니라 데이터입니다. 매처는 위의 네 가지 형태 중
하나이며 엔진은 오직 `kind` 필드에 따라 분기합니다. 각 사용자 규칙의
진단에는 규칙에 구성된 `name` 태그가 붙으며, 모든 다운스트림 포매터가
이를 자동으로 수집합니다.

사용자 규칙은 모든 다운스트림 기능에 추가 비용 없이 참여합니다:
`[lint.severity]`, 파일별 재정의, `@allow(...)` 속성, `--severity`
필터링, `--format sarif|tap|json|github-actions`.

## 파일별 다이제스트 캐시 {#per-file-digest-cache}

린트 진단은 주어진 `(source, LintConfig, verum_cli version)`에 대해
결정론적이므로, 린터는 파일별 결과를 최상위 `index.json`과 함께
`target/lint-cache/<config-hash>/<source-hash>.json`에 영구 저장합니다
(`commands::lint_cache`에 구현됨). `[lint]` 설정, 프리셋, 사용자
정의 규칙 또는 `verum_cli` 버전이 변경되면 새로운 `<config-hash>`
디렉터리가 생성됩니다. 파일별 키는 파일 경로와 소스 바이트를 모두
결합하므로 경로에 민감한 규칙도 정확하게 무효화됩니다.

별도의 컴파일 및 검증 캐시 디렉터리에 대해서는
**[증분 컴파일](/ko/docs/architecture/incremental-compilation)**을 참조하십시오.

## 성능 계약 {#performance-contract}

린터는 대화형 단일 파일 실행과 병렬 저장소 스캔 모두에 대해 예측 가능한
지연 시간 예산을 중심으로 설계되었습니다:

| 시나리오 | 목표 | 비용 프로파일 |
|----------|------|---------------|
| 단일 파일 (약 1,000줄, 모든 규칙 활성화) | `< 5 ms` | 단일 소스 읽기, 줄 단위 1회 패스, 그리고 등록된 모든 패스에 걸친 1회 공유 AST 순회 |
| 100개 파일 콜드 저장소 스캔 (8스레드) | `< 500 ms` | 공유 가변 AST 상태 없이 워커 스레드 간 파일별 작업 분산 |
| 100개 파일 웜 캐시 저장소 스캔 (8스레드) | `< 50 ms` | 설정 및 소스 다이제스트 검사 후 `target/lint-cache/`에서 제공 |
| 다중 파일 병렬 확장성 (200개 파일) | 순차 실행 대비 `>= 1.5x` 속도 향상 | 파일 수에 비례하는 선형 확장성, 우발적 이차(quadratic) 스캔 방지 |

CI는 단일 파일 및 다중 파일 워크로드 전반에서 이러한 예산을 지속적으로 회귀
테스트하므로 우발적인 `O(n²)` 회귀가 릴리스 전에 실패 처리됩니다.

## 함께 보기 {#see-also}

- **[레퍼런스 → 린트 규칙](/ko/docs/reference/lint-rules)** — 린터가 현재 검사하는 모든 규칙.
- **[레퍼런스 → 린트 구성](/ko/docs/reference/lint-configuration)** — `[lint]` 스키마.
- `lint_engine` 모듈 — AST 엔진 소스.
- `lint` 모듈 — 텍스트 스캔 엔진 + `LintConfig` + 프리셋.
