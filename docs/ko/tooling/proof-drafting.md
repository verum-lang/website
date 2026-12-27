---
sidebar_position: 12
title: "증명 초안 작성"
description: "Verum 문서: 증명 초안 작성."
locale: "ko"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/ko/docs/tooling/proof-drafting"
---

# `verum proof-draft` — 마찰 없는 증명 초안 작성 {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft`는 Verum의 **순위 기반 전술 제안 엔진**을 위한
IDE / REPL / CI 인터페이스입니다. 정리 이름, 포커스된 목표(goal) 설명,
사용 가능한 보조정리(lemma) 목록을 입력하면 근거, 점수, 범주가 포함된
순위별 다음 단계 전술 제안을 출력합니다. 이는 IDE에서 미해결 증명 목표
위에 마우스를 올렸을 때 표시되는 것과 정확히 동일한 데이터입니다.

## 빠른 시작 {#quick-start}

미해결 목표를 `verum proof-draft`에 직접 전달할 수 있는 유계(bounded) 보조정리와 정리를 담은 실행 가능한 파일입니다:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## 멘탈 모델 {#mental-model}

포커스된 증명 상태는 다음 세 가지로 구성됩니다.

- **목표(goal)** — 지금 증명하려는 명제입니다.
- **정리 이름(theorem name)** — 진단 귀속에 사용되는 증명 본문의 소유자입니다.
- 스코프 내 **사용 가능한 보조정리(available lemmas)** 집합 — 각각 이름,
  시그니처, 계보(`core` / `corpus` / 프로젝트 로컬)를 가집니다.

제안 엔진은 이 상태를 순위가 매겨진 **제안(suggestions)** 목록으로
투영합니다. 각 제안에는 다음 정보가 포함됩니다.

- `snippet` — 바로 삽입할 수 있는 전술 호출(예: `apply succ_pos`).
- `rationale` — 한 줄 설명 근거.
- `score` — `[0, 1]` 범위의 적합 가능성 점수.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI는 전송 계층 역할을 하며, 에디터, 빌드 스크립트, 셸에서 외부 호출로
실행해 구조화된 출력을 읽을 수 있습니다. 동일한 제안이 IDE 호버 패널,
코드 액션 목록, 자동 완성 항목에도 표시됩니다.

## 하위 명령 {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

`--lemma` 플래그는 여러 번 반복 지정할 수 있으며, 식별자·타입 및
일반적인 셸 메타문자와의 충돌을 피하기 위해 다중 구성 요소 구분자로
`:::`를 사용합니다.

```text
--lemma name:::signature[:::lineage]

  name      — 안정적 식별자 (`apply name`으로 인용할 이름)
  signature — 보기 좋게 출력된 타입 / 명제 표현
  lineage   — 출처 태그, 생략 시 기본값은 "corpus"
```

예제:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max`는 순위 목록의 최대 개수를 제한합니다(기본값 5). `--format json`은
IDE 통합에 적합한 구조화된 페이로드를 출력합니다.

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## 순위 지정 계약 {#ranking-contract}

기본 엔진은 다음 세 가지 규칙을 따릅니다.

1. **직접 단일화가 최우선입니다.** 결론이 목표와 구조적으로 일치하는
   보조정리는 1.0점을 받아 최상위에 배치됩니다.
2. **Π-형태의 목표는 `intro`를 제안합니다.** 목표가 한정자(quantifier)나
   함의(implication)이면 엔진은 0.6 이상의 점수로 해당 탐색 단계(`intro h`,
   `witness e` 등)를 제시합니다.
3. **항상 기본 폴백을 제공합니다.** 직접 일치하는 항목이 없더라도
   사용자가 빈 목록을 마주하지 않도록 폴백 전술 후보(`apply auto;` 0.20,
   `apply lia;` 0.18, `apply decide;` 0.16)를 출력합니다.

점수가 0인 제안은 필터링됩니다. 시그니처가 목표와 어떤 구조적 요소도
공유하지 않는 보조정리는 제외되므로 `apply unrelated_lemma;` 같은
불필요한 항목이 섞이지 않습니다.

## 검증 계약 — `verum proof-draft` {#validation-contract}

핸들러는 입력을 사전에 검증하고 조치 가능한 오류를 반환합니다.

| 규칙 | 오류 메시지 |
|---|---|
| `--theorem`이 비어 있음 | `--theorem must be non-empty` |
| `--goal`이 비어 있음 | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format`이 `plain` / `json`이 아님 | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 형식 오류(`:::` 없음) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma`의 `name`이 비어 있음 | `--lemma name component must be non-empty` |
| `--lemma`의 `signature`가 비어 있음 | `--lemma signature component must be non-empty` |

각 규칙 위반 시 0이 아닌 종료 코드를 반환하므로 CI 파이프라인에서
이 계약을 신뢰하고 사용할 수 있습니다.

## 일반적인 IDE 통합 {#typical-ide-integration}

에디터의 "제안 보기" 훅에서 호출하는 간단한 셸 루프 예시입니다.

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

IDE별 캐싱은 소비자 측의 몫이며, CLI 자체는 무상태(stateless)로
동작합니다.

## 증명에서 제안 활용하기 {#using-suggestions-in-your-proofs}

IDE가 순위별 목록을 반환하면, 최상위 제안을 미해결 증명 본문에 적용하고
이 과정을 반복하는 것이 자연스러운 워크플로입니다.

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // 제안 #1: apply succ_pos;
        apply succ_pos
    };
```

제안 #1로 목표가 닫히지 않으면 엔진이 **원래** 상태에서 실행된 것이므로,
부분 증명이 생성한 새 목표에 대해 `verum proof-draft`를 다시 호출합니다.
대부분의 IDE 통합은 키 입력마다 자동으로 새로 고침합니다.

## 사용자 정의 제안 엔진 구성하기 {#composing-custom-suggestion-engines}

`verum proof-draft` CLI는 `DefaultSuggestionEngine`을 실행합니다.
라이브러리 및 IDE 통합에서는 제안 어댑터나 레지스트리 검색 퍼지 매처 같은
추가 `verum_verification::proof_drafting::SuggestionEngine` 백엔드를
구현하고 조합하여, 사용자에게 표시하기 전에 각 `Suggestion` 목록을
병합하고 점수순으로 재정렬할 수 있습니다.

## 상호 참조 {#cross-references}

- **[전술 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 모든 제안의
  기반이 되는 기반 조합기(combinator) 인터페이스입니다.
- **[증명 복구](/ko/docs/tooling/proof-repair)** — 목표가 *실패*했을 때
  복구 엔진에 순위별 구조화 수정 방안을 요청합니다.
- **[검증 → 전술 DSL](/ko/docs/verification/tactic-dsl)** — 제안이
  컴파일되어 생성되는 증명 스크립트 문법입니다.
- **[검증 → 증명](/ko/docs/verification/proofs)** — 전체 증명 본문 문법과
  실행 모델입니다.
