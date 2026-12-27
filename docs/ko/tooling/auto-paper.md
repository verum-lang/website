---
sidebar_position: 15
title: 자동 논문 생성기
description: "Verum 문서: 자동 논문 생성기."
locale: "ko"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/ko/docs/tooling/auto-paper"
---

# `verum doc-render` — 자동 논문 문서 생성기 {#verum-doc-render-auto-paper-documentation-generator}

Verum 코퍼스는 형식 증명인 동시에 논문 초안의 역할도 수행합니다.
**`verum doc-render`는 `.vr` 코퍼스를 단일 진실 공급원(single source of truth)으로 만듭니다**:
프로젝트의 모든 `theorem`, `lemma`, `corollary`, `axiom` 선언을 순회하고
(`--public` 사용 시 `public` 선언만 대상), 각 항목을 타입이 지정된
`DocItem`으로 투영하여 `.vr` 파일에서 직접 Markdown, LaTeX 또는 HTML을 출력합니다.

## 빠른 시작 {#quick-start}

`verum doc-render`가 LaTeX, Markdown, HTML 또는 인용 그래프로 직접 투영할 수 있는 `.vr` 파일 내의 자체 완결적 정리 및 실행 가능 도우미 함수입니다:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## 제공 기능 {#what-you-get}

- **LaTeX** — arXiv / Zenodo 템플릿과 호환되는 논문 초안 본문입니다.
  각 선언은 상호 참조 가능한 `\label`이 포함된 표준
  `theorem` / `lemma` / `corollary` / `axiom` 환경을 사용합니다.
  공리(`axiom`)에는 `\begin{proof}`가 출력되지 않습니다.
- **Markdown** — 페이지 상단 목차(TOC), 앵커 ID, 번호가 매겨진
  증명 단계 목록, 그리고 선택적 클로저 해시 콜아웃을 갖춘
  CommonMark 친화적 웹 출력입니다.
- **HTML** — 앵커 ID와 최상위 내비게이션을 포함한 선언별 시맨틱
  `<article class="verum-item verum-{kind}">` 출력입니다.
  정적 사이트 생성기에 바로 삽입할 수 있습니다.
- **DOT / JSON 인용 그래프** — 모든 선언의 인용 에지를 Graphviz
  방향 그래프(또는 에지 목록 JSON)로 출력합니다.
- **깨진 상호 참조 감사** — 코퍼스 인용을 검증하고 끊어진 참조가
  발견되면 0이 아닌 종료 코드로 종료하는 CI 게이트입니다.

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

포맷 별칭:

- `md` → `markdown`
- `tex` → `latex`

`--public`은 코퍼스 범위를 공개 가시성(`public`) 선언으로만
제한합니다(기본값은 프로젝트 내부 보조정리를 포함하여 도달 가능한 모든 선언을 출력합니다).

`--out <PATH>`는 렌더링된 코퍼스를 디스크에 기록합니다. 생략하면
표준 출력(stdout)으로 출력됩니다.

### `render` {#render}

코퍼스 전체를 단일 문서로 렌더링합니다. Markdown 출력 예시:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

동일한 항목에 대한 LaTeX 출력:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

HTML 출력은 `<kind>:<name>`에서 파생된 `id` 속성을 가진 해당
`<article>` 블록을 방출합니다(Markdown은 영숫자가 아닌 문자를
`-`로 정규화하고, LaTeX는 `\label`에서 밑줄을 이스케이프하며,
HTML은 `<kind>:<name>`을 유지합니다).

현재 CLI 투영(`crates/verum_cli/src/commands/doc_render.rs`)에서
시그니처는 `<kind> <name>(...)` 형식으로 포맷되며, `requires` / `ensures`
절과 최대 50줄의 증명 본문이 파싱된 AST에서 투영되고,
`@framework(...)` 어트리뷰트가 프레임워크 인용을 채웁니다.
또한 `verum_verification::doc_render` 라이브러리 API를 통해 `DocItem`에
별도로 제공되지 않는 한 `docstring`, `closure_hash`, `source_line`은
각각 빈 값 / `None` / `1`을 기본값으로 가집니다.

### `graph` {#graph}

인용 그래프: `citing → cited`. 노드는 항목 종류에 따라 색상이 구분됩니다:

- theorem → 연한 파란색(light blue)
- lemma → 연한 초록색(light green)
- corollary → 연한 노란색(light yellow)
- axiom → 연한 회색(light grey)

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

Graphviz로 파이프하여 SVG / PNG를 생성합니다:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON 출력은 에지 목록 형태로, 커스텀 시각화 도구에 유용합니다:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

`DocCorpus::validate_cross_refs`를 사용하여 코퍼스 전체의 상호 참조를
검증합니다. 다른 코퍼스 항목과 일치하지 않는 인용 대상이 있으면
깨진 참조로 보고하고 0이 아닌 종료 코드로 종료합니다.
CLI가 `.vr` 파일로부터 코퍼스를 구축할 때는 2패스 AST 수집기가
투영된 코퍼스 허용 목록(allowlist)을 기준으로 증명 인용을 필터링하며,
`verum_verification::doc_render`를 통해 `DocCorpus`를 직접 생성하거나
역직렬화하는 호출자는 임의의 인용 목록도 검증할 수 있습니다.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON 출력:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## 재현성 엔벨로프 {#reproducibility-envelope}

모든 `DocItem`은 선택적인 **클로저 해시**(`closure_hash`)를 포함합니다.
이는 [`verum cache-closure`](/ko/docs/tooling/incremental-cache)에서 사용하는 것과 동일한 해시 형식입니다.
렌더링된 항목에 이 해시가 채워져 있으면, 렌더링된 논문의 독자는 다음 명령을 실행하여:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

로컬 클로저 캐시와 대조하여 명제를 재확인할 수 있습니다. CLI의
`verum doc-render render` 투영은 현재 `closure_hash`를 비워 둡니다(`None`).
렌더링된 출력에 클로저 해시를 포함하려면 `verum_verification::doc_render`를
통해 `DocItem.closure_hash`를 채워야 합니다.

## 인용 추출 {#citation-extraction}

인용 추출은 파싱된 AST에 대해 두 번의 패스로 실행됩니다:

1. **허용 목록 구축** (`build_citation_allowlist`) — 코퍼스에 있는
   투영된 모든 `theorem`, `lemma`, `corollary`, `axiom`의 단순 이름을
   수집합니다(`--public`이 활성화된 경우 해당 항목만 수집).
2. **AST 증명 순회** (`collect_proof_citations`) — 택틱 위치(`apply`,
   `rewrite`, `exact`, `simp`, `auto with [...]`, `unfold`, 구조화된
   `have`/`show`/`suffices`/`calc`/`cases` 단계 및 표현식) 전반에
   걸쳐 각 증명 본문을 방문하고, 한정된 경로(qualified path)를 마지막
   세그먼트로 투영한 뒤 코퍼스 허용 목록으로 필터링하고 자기 인용을 제외합니다.

추출이 식별자 명명 휴리스틱이 아닌 타입이 지정된 AST에서 동작하므로,
선언이 인용 그래프에 나타나기 위해 특별한 접두사나 접미사를 사용할 필요가 없습니다.

## 가시성 필터링 {#visibility-filtering}

`--public`은 출력을 `public`으로 표시된 선언으로 제한합니다.
프로젝트 내부 보조정리는 코퍼스에 남아 있으므로 IDE에서는 여전히 볼 수 있지만,
출판된 논문에는 나타나지 않습니다.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// 내부 헬퍼이며, --public 전달 시 제외됩니다.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## 일반적인 CI 워크플로 {#typical-ci-workflow}

```bash
# 병합 전 게이트: 깨진 인용이 있으면 빌드가 실패합니다.
verum doc-render check-refs

# 릴리스 시: 논문 산출물을 다시 생성합니다.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

릴리스 워크플로는 `verum verify --closure-cache`를 실행하는 동일한 작업에
연결하여, 모든 CI 실행이 렌더링된 출력을 다시 생성하기 전에 코퍼스를 검증하도록 할 수 있습니다.

## 상호 참조 {#cross-references}

- **[택틱 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 증명 본문 내부에서
  사용되는 택틱 콤비네이터 레퍼런스입니다(기본 렌더러는 증명 단계를 일반 코드 항목으로 출력합니다).
- **[증분 캐시](/ko/docs/tooling/incremental-cache)** — 재현성 엔벨로프를
  구동하는 클로저 해시입니다.
- **[검증 → 증명 코퍼스](/ko/docs/verification/proof-corpora)**
  — 코퍼스 수준 규칙(파일 레이아웃, 프레임워크 귀속, 증명 정직성)입니다.
- **[검증 → 증명 내보내기](/ko/docs/verification/proof-export)**
  — 내보내기 상태 및 아티팩트 경계(`verum export`는 현재 `typed-ir`과
  `owl2-fs`를 활성화하고 Coq, Lean, Dedukti, Agda, Metamath 같은 외부
  증명 타깃은 쓰기 전에 거부함; 검사된 네이티브 증명 항에는
  [네이티브 증명 리플레이](/ko/docs/tooling/native-proof-replay)를 사용).
