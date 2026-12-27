---
sidebar_position: 13
title: "증명 복구"
description: "Verum 문서: 증명 복구."
locale: "ko"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/ko/docs/tooling/proof-repair"
---

# `verum proof-repair` — 구조화된 복구 제안 {#verum-proof-repair-structured-repair-suggestions}

커널이 항(term)을 거부하거나 타입 검사기가 증명 의무(obligation)에서
실패할 때, 후속 도구(IDE / REPL / CLI)에는 단순한 오류 메시지 이상의
것이 필요합니다. 가능성 순으로 순위가 매겨지고, 관련 정리 힌트, 심층
링크 문서, 그리고 IDE 코드 액션에 적합한 구조화된 필드를 갖춘
**조치 가능한 복구 제안**이 필요합니다.

`verum proof-repair`는 해당 엔진을 위한 CLI 인터페이스입니다.

## 빠른 시작 {#quick-start}

뺄셈 계약이 검증에 실패했을 때 `verum proof-repair`가 제안하는 강화된 사전 조건을 보여주는 검증된 함수입니다:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## 멘탈 모델 {#mental-model}

증명 또는 커널 실패는 다음 아홉 가지 타입화된 **실패 유형(failure kinds)** 중
하나로 분류됩니다.

| 유형 | 원인 |
|---|---|
| `refine-depth`  | K-Refine 거부: 깊이 엄격 조건(depth-strict comprehension)이 `dp(P) < dp(A) + 1`을 만족하지 못함. |
| `positivity`    | K-Pos 거부: 귀납적 타입에서 엄격 양수성(strict positivity) 위반. |
| `universe`      | K-Univ 거부: 우주 레벨(universe-level) 불일치. |
| `fwax-not-prop` | K-FwAx 거부: 프레임워크 공리 본문이 `Prop`에 속하지 않음. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit 거부: 왕복(round-trip) 항등 실패. |
| `type-mismatch` | 타입 단일화 실패. |
| `unbound-name`  | 바인딩되지 않은 이름 참조. |
| `apply-mismatch`| 적용 대상의 시그니처가 목표와 일치하지 않음. |
| `tactic-open`   | 전술이 `Open`을 반환함 — 증명 의무를 닫지 못함. |

엔진은 각 실패 유형마다 순위가 매겨진 1–4개의 **복구 제안(repair suggestions)**을
출력합니다. 각 제안에는 다음 항목이 포함됩니다.

- `snippet` — 바로 삽입할 수 있는 코드 조각(IDE가 코드 액션으로 적용).
- `rationale` — 한 줄 설명 근거.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — `[0, 1]` 범위의 적합 가능성 점수.
- `doc_link` — 선택적 기호 참조 URI(생략 시 `null`).

## 하위 명령 {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field`는 여러 번 반복 지정할 수 있습니다. 각 실패 유형별 필수 필드는
사전에 검증되며, 누락된 키가 있으면 오류 메시지에 해당 키 이름이 표시됩니다.

### 실패 유형별 필드 스키마 {#field-schema-per-kind}

| 유형 | 필수 `--field` 키 |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (`unit` 또는 `counit`이어야 함) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### 예제 {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="자리 표시자 doc_link URI"}
`DefaultRepairEngine`이 방출하는 `doc_link` 문자열(예:
`https://docs.verum.lang/kernel/k-refine`)은 이 사이트의 실제 웹 URL이 아니라
기호 규칙 참조 URI입니다. Verum 커널 규칙에 대한 실제 문서는
[검증 → 신뢰 커널](/ko/docs/verification/trusted-kernel)을 참고하십시오.
:::

## 검증 계약 — `verum proof-repair` {#validation-contract}

| 규칙 | 오류 메시지 |
|---|---|
| 알 수 없는 `--kind` | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| 필수 `--field` 누락 | `--kind X requires --field <key>=<value>` |
| `--field` 형식 오류(`=` 없음) | `--field must be 'key=value', got '...'` |
| `--field`의 키가 비어 있음 | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format`이 `plain`/`json`이 아님 | `--format must be 'plain' or 'json'` |

## 순위 지정 계약 {#ranking-contract}

제안은 점수의 내림차순으로 정렬되며, 동점인 경우 소스 순서로 결정됩니다.
IDE 소비자가 빈 목록을 받지 않도록 모든 실패 유형은 최소 1개 이상의 제안을
생성합니다.

## 실패 유형별 제안 카탈로그 {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine은 술어(predicate)의 모달 깊이가 기반 타입(carrier-type)의
깊이 + 1보다 엄격하게 작지 않을 때 깊이 엄격 정제(depth-strict refinement)를
거부합니다. 복구 제안은 다음을 제공합니다.

1. **술어 깊이 줄이기** (점수 0.85, `has_placeholders`) — 원칙적인
   수정 방법입니다. 술어가 `dp(P) < dp(A) + 1`을 만족하도록 재구성합니다.
2. **K-Refine-omega 선택 활성화** (점수 0.45, `speculative`) — 유한
   깊이 정제가 실제로 지나치게 제한적일 때 `@require_extension(vfe_7)`를
   통해 서수 값 깊이 규칙(ordinal-valued depth rule)을 요청합니다.

### `positivity` {#positivity}

K-Pos는 비엄격 양수(non-strictly-positive) 재귀를 거부합니다(Berardi 1998은
어떠한 음수 출현에서도 `False`를 유도할 수 있음을 보였습니다).

1. **재귀 참조 위치 옮기기** (점수 0.9, `has_placeholders`) — 재귀 타입을
   엄격한 양수 위치(모든 화살표의 오른쪽, 함수 타입 인자 내부가 아닌 곳)로
   이동합니다.
2. **공귀납(coinductive) 타입으로 선언하기** (점수 0.35, `speculative`) — 정초(well-founded)
   자기 참조 대신 생산적(productive) 자기 참조가 필요하다면 귀납 선언 대신
   `coinductive` 키워드(`type T is coinductive { ... };`)를 사용하십시오.

### `universe` {#universe}

K-Univ는 소스 우주가 기대 우주 이하(≤)여야 함을 요구합니다.

1. **명시적 우주 상승 추가하기** (점수 0.8) — `Lift<T>(_)`로 감싸거나
   타입 어노테이션을 추가해 우주 레벨을 올립니다.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx는 `Prop` 타입의 프레임워크 공리 본문만 허용합니다. 그 외의 것을
허용하면 사용자가 임의의 계산 가능한 함수를 공리로 가정할 수 있게 됩니다.

1. **`Prop` 값을 갖는 술어로 재구성**, 또는
2. 계산 가능한 정의가 필요하다면 `axiom` 선언 대신 **일반 정의적 바인딩**(`fn`,
   `const`, 또는 `type`)을 사용하십시오. (참고: `DefaultRepairEngine`이 방출하는
   원시 주석 스니펫은 `@def`를 축약 표현으로 사용하지만, Verum에는 `@def`
   어트리뷰트가 없습니다.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit은 α ⊣ ε 왕복 항등식(round-trip identity)을
강제합니다.

1. **왕복 항등식 확인** (점수 0.7) — 게이지 동치(gauge equivalence) 하에서
   `alpha_of(epsilon(α)) ≡ α` (또는 counit 측의 쌍대식)가 성립하는지
   검증합니다.

### `type-mismatch` {#type-mismatch}

추론된 타입과 기대된 타입이 서로 다릅니다.

1. **명시적 변환 / 강제 변환 추가** (점수 0.75) 또는 주변 항을 수정합니다.

### `unbound-name` {#unbound-name}

인용된 식별자가 현재 스코프에서 해석되지 않습니다.

1. **`mount` 추가** (점수 0.8) — `mount <module>.{name};`.
2. **`verum proof-draft` 질의** (점수 0.5, `speculative`) —
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`를
   사용해 순위가 매겨진 보조정리/전술 후보를 조회합니다(참고: `DefaultRepairEngine`이
   방출하는 원시 주석 스니펫은 자리 표시자 `verum proof-draft --suggest` 힌트를
   출력하지만, 이는 유효한 CLI 플래그가 아닙니다. [증명 초안 작성](/ko/docs/tooling/proof-drafting)을
   참고하십시오).

### `apply-mismatch` {#apply-mismatch}

적용된 보조정리의 결론이 현재 목표와 단일화되지 않습니다.

1. **명시적 인자로 보조정리 인스턴스화** (점수 0.78, `has_placeholders`) —
   `apply X with [a, b]`를 참고하세요.
2. **`apply auto;`로 폴백** (점수 0.35, `maybe_incorrect`) — 포트폴리오
   SMT 검색이 목표를 자동으로 해결할 수도 있습니다.

### `tactic-open` {#tactic-open}

전술이 목표를 닫지 못했습니다. 대안을 체이닝하거나 수동 증명으로
단계별 진행을 하세요.

1. **더 엄격한 전략 체이닝** (점수 0.55, `speculative`) —
   `apply <tactic> || apply auto || apply lia`.

## 일반적인 IDE 통합 {#typical-ide-integration}

```bash
# 검증 실행이 커널 규칙 거부로 실패하면 IDE가 구조화된 실패 데이터를
# 전달해 외부 호출하고 상위 제안을 코드 액션으로 렌더링합니다.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

각 제안은 IDE 코드 액션 렌더링을 위해 `snippet`, `rationale`, `applicability`,
`score`와 함께 `doc_link` 필드(`null` 또는 기호 규칙 참조 URI)를 전달합니다.

## 사용자 정의 복구 엔진 구성하기 {#composing-custom-repair-engines}

프로젝트 로컬 엔진은 기본 카탈로그와 함께 플러그인으로 연결됩니다(예:
LLM 복구 어댑터, MSFS 코퍼스 인식 어댑터, 프로젝트 로컬 단축 카탈로그).
CLI 인터페이스는 동일하게 유지되며, 병합된 제안은 점수순으로 재정렬되고
동점 시 소스 순서로 결정됩니다.

## 호출 범위 {#future-integration}

`verum proof-repair`는 명령줄에서 `--kind`와 구조화된 `--field key=value`
입력을 명시적으로 받아 순위별 복구 제안을 일반 텍스트 또는 버전이 지정된
JSON(`schema_version: 1`) 형식으로 출력합니다. IDE 통합과 자동화
스크립트는 `verum verify` 내부의 자동 인라인 투영 대신, 컴파일러나 검증
진단에서 추출한 실패 메타데이터를 사용해 이 명령을 직접 호출합니다.

## 상호 참조 {#cross-references}

- **[검증 → 반례](/ko/docs/verification/counterexamples)** — SMT가 SAT를
  반환할 때 모델은 실패 상세 정보이며, 이 복구 엔진은 그에 대한 *구성적(constructive)*
  보완 수단입니다.
- **[전술 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 많은 복구 스니펫이
  전술 호출(`apply auto;`, `mount X;`)을 인용하며, 이 카탈로그는 전술
  형태의 단일 진실 공급원입니다.
- **[레퍼런스 → 용어집](/ko/docs/reference/glossary)** — 오류 코드 설명으로
  연결되는 상호 참조입니다.
