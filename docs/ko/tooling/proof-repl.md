---
sidebar_position: 18
title: "증명 REPL"
description: "Verum 문서: 증명 REPL."
locale: "ko"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/ko/docs/tooling/proof-repl"
---

# `verum proof-repl` — 단계별 피드백을 제공하는 라이브 증명 REPL {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl`은 증명 REPL 상태 머신을 위한 비대화형 배치(batch)
드라이버입니다. 전술 적용, 실행 취소(undo) / 다시 실행(redo) 탐색, 힌트
요청, 그리고 결과 증명 트리의 Graphviz DOT 출력을 모두 셸에서 수행하며,
매 단계마다 커널 수준의 완전한 피드백을 받을 수 있습니다.

이 도구는 세 가지 대상을 위해 설계되었습니다.

- **수학자**: 스크립트 파일에서 증명을 단계별로 작성하고 결정론적으로
  리플레이하려는 사용자.
- **IDE / TUI 통합**: 동일한 상태 머신을 내장하여 패널 형태로 제공하는
  실제 프로덕션 소비자.
- **CI 스크립트**: 증명 트랜스크립트를 회귀 테스트로 고정해 검증하려는
  자동화 환경.

## 빠른 시작 {#quick-start}

`verum proof-repl`에서 단계별로 실행해 볼 수 있는 작은 산술 보조정리와 실행 가능한 검사 코드입니다:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## 멘탈 모델 {#mental-model}

REPL 세션은 세 가지 요소로 이루어집니다.

1. **정리(theorem)**(이름 + 포커스된 명제)와 커널 검사기가 `apply NAME`
   단계를 검증할 때 사용하는 **보조정리 스코프(lemma scope)**.
2. 수락된 전술들의 **이력 스택(history stack)** — 성공할 때마다 `apply`가
   스택에 푸시됩니다. `undo`는 최상위 항목을 다시 실행 스택으로 꺼내며,
   `undo` 후 새로운 `apply`를 실행하면 다시 실행 스택은 비워집니다.
3. **증명 트리(proof tree)** — Graphviz DOT으로 시각화하기에 적합한,
   수락된 단계들의 방향성 비순환 그래프(DAG).

모든 명령은 새 상태의 스냅샷과 단계 판정 결과(Accepted / 원인이 포함된
Rejected / NoOp / Hints / Tree)를 담은 타입화된 응답을 반환합니다.
거부된 단계는 **상태를 변경하지 않으며**, LCF 실패 폐쇄(fail-closed)
계약이 그대로 유지됩니다.

배치 CLI 세션(`DefaultReplSession`)은 `PatternKernelChecker`를 통해 각
전술 단계를 검증합니다(표준 전술 형태를 확인하고 `--lemma`로 제공된
스코프에 대해 `apply NAME`을 해석합니다). 전체 의미론적 증명 해소는
`verum verify`와 `verum elaborate-proof`에서 수행됩니다.

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

일련의 REPL 명령을 비대화형으로 실행합니다. 명령은 파일(`--commands`)
및/또는 반복된 `--cmd` 플래그에서 가져오며, 두 스트림은 CLI 순서대로
(파일 우선, 그다음 인라인) 연결됩니다.

#### 명령 스크립트 문법 {#command-script-syntax}

한 줄에 하나의 명령을 작성합니다. 빈 줄과 `#` 주석은 건너뜁니다.

| 줄 | 명령 |
|---|---|
| `apply <tactic>` (또는 `<tactic>`만 단독 표기) | 전술을 적용합니다. |
| `undo` | 마지막으로 수락된 단계를 실행 취소합니다. |
| `redo` | 가장 최근에 실행 취소한 단계를 다시 적용합니다. |
| `status` | 미해결 목표 스냅샷을 출력합니다. |
| `show-goals` | `status`와 동일합니다(별칭). |
| `show-context` | `status`와 동일합니다(스코프 내 가설 + 보조정리). |
| `visualise` (또는 `visualize`) | 현재 증명 트리를 DOT 형식으로 렌더링합니다. |
| `hint` | 순위별 다음 단계 제안 최대 5개를 표시합니다. |
| `hint <N>` | 최대 `N`개의 제안을 표시합니다. |
| `# anything` | 주석, 건너뜁니다. |

키워드와 일치하지 않는 단독 줄은 사용 편의성을 위해 `apply <line>`으로
처리됩니다. 즉, `intro`와 `apply intro`는 동일합니다.

#### 일반 텍스트 출력 {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON 출력 {#json-output}

구조화된 페이로드는 IDE 및 CI 소비에 적합합니다.

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### 종료 코드 {#exit-code}

`batch`는 **어떤 커널 거부라도 발생하면** 0이 아닌 종료 코드로 종료합니다.
이는 CI 친화적인 계약으로, 이전에 수락(Accepted)되었던 트랜스크립트를
깨뜨리는 회귀가 발생하면 빌드를 실패시킵니다.

### `tree` {#tree}

`--apply <STEP>` 플래그 시퀀스를 적용하고 결과 증명 트리를 Graphviz
DOT 형식으로 출력합니다. 모든 명령이 `apply`이고 마지막에 `visualise`를
실행하는 `batch`와 취지는 같지만, 트랜스크립트나 요약 없이 DOT만 출력합니다.
Graphviz로 파이프해 사용할 수 있습니다.

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

커널 거부가 발생하면 0이 아닌 코드로 종료합니다.

## 검증 계약 — `verum proof-repl batch` {#validation-contract}

| 규칙 | 오류 |
|---|---|
| `--theorem`이 비어 있음 | `--theorem must be non-empty` |
| `--goal`이 비어 있음 | `--goal must be non-empty` |
| `--format`이 `plain`/`json`이 아님 | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 형식 오류(`:::` 없음) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma`의 이름 또는 시그니처가 비어 있음 | `--lemma name + signature must be non-empty` |
| 전술 없이 단독 `apply` 사용 | `line <N>: apply: tactic must be non-empty` |
| 명령 스크립트 문법 오류 | `line <N>: <error>` |
| `batch` 도중 거부 발생 | 0이 아닌 종료 코드, ``REPL rejected `<tactic>`: <reason>`` |
| `tree` 도중 거부 발생 | 0이 아닌 종료 코드, ``tree: kernel rejected `<tactic>`: <reason>`` |

## 보조정리 스코프 {#lemma-scope}

`--lemma name:::signature[:::lineage]` 플래그는
**[증명 초안 작성](/ko/docs/tooling/proof-drafting)** 인터페이스와 동일합니다.
스코프 내 각 보조정리는 커널 검사기가 유효한 `apply NAME` 대상으로
인식합니다. `lineage`의 기본값은 `repl`입니다.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## 증명 트리 DOT 형식 {#the-proof-tree-dot-format}

수락된 모든 단계는 노드가 되며, 간선은 후속 단계들을 연결합니다.

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

시각화하려면 `dot -Tsvg` / `dot -Tpng`으로 파이프하세요. 렌더링된
그래프는 자동 논문 생성기 출력에 임베드할 수 있습니다
(**[자동 논문 생성기](/ko/docs/tooling/auto-paper)** 참고).

## CI 활용 {#ci-usage}

증명 트랜스크립트를 고정해 두면 향후 코퍼스 변경으로 인한 영향을 즉시
감지할 수 있습니다.

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

커널 수준 회귀나 `apply` 대상 이름 변경이 발생하면 0이 아닌 종료 코드가
반환되어 빌드가 실패합니다. `.repl` 파일은 사람이 읽을 수 있는 증명
스크립트이므로 diff와 리뷰가 쉽습니다.

## 멘탈 모델 요약 {#mental-model-summary}

- REPL 세션은 한 번에 하나씩 `apply`를 실행하며 초기 정리에서 빈 스택에
  이를 때까지 미해결 목표 스택을 순회합니다.
- 모든 명령은 타입화된 응답(Accepted / Rejected / Undone / Redone /
  NoOp / Hints / Tree / Status / Error)을 생성합니다.
- redo를 지원하는 이력 스택 덕분에 잘못된 단계를 되돌리고 다른 시도를
  해보는 대화형 탐색 비용이 낮습니다.
- 증명 트리는 시각화와 문서화를 위해 수락된 모든 단계를 기록합니다.
- `batch`는 비대화형 드라이버이며, 대화형 TUI는 동일한 상태 머신을
  사용하는 별도의 소비자입니다.

## 상호 참조 {#cross-references}

- **[전술 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 모든 전술이
  준수해야 하는 조합기 인터페이스입니다.
- **[증명 초안 작성](/ko/docs/tooling/proof-drafting)** — 목표에서 막혔을 때
  REPL의 `hint` 명령은 동일한 제안 엔진을 사용합니다.
- **[증명 복구](/ko/docs/tooling/proof-repair)** — 단계가 실패했을 때
  복구 엔진이 순위별 구조화 수정 방안을 생성합니다.
- **[LLM 전술 프로토콜](/ko/docs/tooling/llm-tactic)** — LLM이 전술을
  제안할 수 있게 하는 LCF 스타일 실패 폐쇄 루프입니다. REPL 커널 검사기와
  동일한 인터페이스를 사용합니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 렌더링된 모든
  정리는 논문 초안에 증명 트리(DOT)를 임베드할 수 있습니다.
