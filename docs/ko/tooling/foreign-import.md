---
sidebar_position: 16
title: 외부 시스템 가져오기
description: "Verum 문서: 외부 시스템 가져오기."
locale: "ko"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/ko/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean4 / Mizar / Isabelle 정리 읽기 {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import`는 **교차 포맷 내보내기의 역연산**입니다.
Coq / Lean4 / Mizar / Isabelle 소스 파일을 읽어 가져온 정리마다
`@axiom` 본문을 갖는 선언 하나씩을 생성하고,
`@framework(<system>, "<source>:<line>")`를 통해 원본 소스로의 출처를
표시한 Verum `.vr` 뼈대 파일을 출력합니다.

그런 다음 사용자 또는 LLM-tactic이 Verum 전술(tactic)로 증명 본문을 채우거나,
`@axiom`을 그대로 유지하여 외부 시스템을 신뢰 경계로 취급합니다. 어느 쪽이든
**인용 체인은 보존**되며, `verum audit --framework-axioms`는
코퍼스 내에서 외부 시스템 출처가 부여된 모든 정리를 표시합니다.

## 사고 모델 {#mental-model}

Verum 코퍼스와 외부 코퍼스는 서로 다른 기초론적 관점에서 동일한 정리를
서술합니다. 가져오기를 수행하면 외부 코퍼스에 **Verum 소스에서 접근할 수 있게** 됩니다.
예를 들어 Lean4의 `Mathlib.Algebra.Group.Basic` 파일은 Lean 정리당 하나의
Verum 정리 뼈대를 가진 `.vr` 파일이 되며, (a) Verum 전술로 증명(discharge)하거나
(b) Lean을 신뢰 경계로 유지한 채 `@axiom`으로 인정(admit)할 수 있는 상태가 됩니다.

## 하위 명령 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 시스템 태그 {#from-system-tag}

정규 이름 및 별칭:

| 정규 이름 | 별칭 | 소스 확장자 |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| 포맷 | 출력 |
|---|---|
| `skeleton` (기본값) | 프로젝트에 바로 복사해 넣을 수 있는 완전한 `.vr` 소스입니다. |
| `json` | 도구 연동을 위한 구조화된 페이로드로, 가져온 모든 정리가 `name`, `kind`, `line`, `statement`, `framework_citation`과 함께 나열됩니다. |
| `summary` | 사람이 읽기 쉬운 개수 및 이름 목록입니다. |

### `--out` {#out}

`--out`을 지정하지 않으면 stdout으로 출력됩니다. `--out <PATH>`를 지정하면
디스크에 파일로 기록됩니다.

## 예제 {#examples}

### Coq 파일 가져오기 {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

그다음 주석으로 보존된 원래 Coq 명제를 Verum 명제로 번역하고,
`proof by axiom`을 Verum 전술 본문으로 교체합니다.

### Lean4 / Mathlib 파일 가져오기 {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# 이제 imports/algebra-group-basic.vr 파일에는 Mathlib 정리마다
# 원래 줄 번호로 출처가 표시된 `@axiom` 본문의 Verum 선언 하나씩이 들어 있습니다.
```

### 도구용 JSON 출력 {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### 요약 출력 {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## 시스템별 추출 규약 {#per-system-extraction-contract}

임포터는 **명제(시그니처 + 명제)**를 추출하며, 증명 본문은 `@axiom`으로 인정됩니다.
명제 수준 추출은 외부 정리 목록으로 Verum 코퍼스를 채워 주며,
완전한 증명 항(proof-term) 번역은 아직 구현되지 않았습니다.

### Coq {#coq}

최상위 키워드 `Theorem` / `Lemma` / `Corollary` / `Axiom` / `Definition`을 인식합니다.
명제는 이름 뒤의 `:`부터 종료 기호인 `.`(Coq의 문장 종결자)까지 이어집니다.
`(* ... *)` 주석은 추출 전에 제거됩니다.

### Lean 4 {#lean-4}

`theorem` / `lemma` / `axiom` / `def`를 인식합니다. 명제는 이름 뒤의 `:`부터
`:=`(증명 구분자)까지 이어집니다. `:=`가 없는 경우(공리 등)에는 줄 끝에서 멈춥니다.
`-- ...` 한 줄 주석은 추출 전에 제거됩니다.

### Mizar {#mizar}

`theorem` / `definition`을 인식합니다. 명제는 다음 `;`(Mizar의 문장 종결자)까지
이어집니다. `:: ...` 한 줄 주석은 추출 전에 제거됩니다.

### Isabelle/HOL {#isabelle-hol}

`theorem` / `lemma` / `axiomatization`을 인식합니다. 명제는 다음 `proof` /
`by` / `apply` 키워드(증명 본문이 시작되는 지점)까지 이어집니다.
`(* ... *)` 블록 주석은 추출 전에 제거됩니다.

## 검증 규약 — `verum foreign-import` {#validation-contract}

| 규칙 | 오류 |
|---|---|
| `--from`이 정규 이름 / 별칭 목록에 없음 | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format`이 `skeleton`/`json`/`summary`가 아님 | `--format must be 'skeleton', 'json', or 'summary'` |
| 소스 파일이 존재하지 않음 | stderr로 I/O 오류를 보고하고 0이 아닌 종료 코드를 반환합니다. |

## 재현성 범위 {#reproducibility-envelope}

`@framework(<system>, "<source>:<line>")` 출처 정보는 Verum의 감사 파이프라인까지
그대로 전달됩니다. `verum audit --framework-axioms`는 가져온 모든 정리를
원본 시스템별로 묶어 나열하므로, 검토자는 Verum이 어떤 정리를 어느 외부 기초에
위임하고 있는지 정확히 확인할 수 있습니다. 자동 논문 생성기(auto-paper generator)와
함께 사용하면, 출판되는 아티팩트에서도 외부 시스템 소스를 일급 신뢰 경계로 인용합니다.

## 양방향 재현성 {#bidirectional-reproducibility}

`verum export`와 함께 이 명령은 기초 중립적(foundation-neutral) 순환 고리를 완성합니다:

```text
   외부 소스                       Verum 코퍼스                   외부 대상
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum 측 증명 본문
                                      │  (또는 @axiom으로 유지)
```

Verum에서 증명한 정리는 Lean으로 내보낼 수 있고, Lean에서 증명한 정리는
Verum으로 가져와 Verum의 커널로 (재)증명할 수 있습니다. 어느 단계에서든 불일치가
발생하면 체인 어딘가에 버그가 있다는 뜻이며, **교차 시스템 일관성 검사**는
이러한 왕복 항등성을 이용해 양쪽 시스템 커널의 버그를 찾아냅니다.

## CI 사용법 {#ci-usage}

```bash
# 일일 Mathlib 가져오기: 최신 Mathlib을 pull하고 Verum 공리 뼈대를 다시 생성한 뒤,
# `verum audit --framework-axioms`를 실행해 전날 가져오기와의 차이를 확인합니다.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## 상호 참조 {#cross-references}

- **[검증 → 증명 내보내기](/ko/docs/verification/proof-export)**
  — 역방향(Verum → 외부 시스템)을 다룹니다.
- **[검증 → 프레임워크 공리](/ko/docs/verification/framework-axioms)**
  — `@framework(...)` 출처 표시의 의미와 감사 도구가 이를 소비하는 방식을 설명합니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 가져온 모든 정리는
  원본 시스템 출처와 함께 렌더링된 논문에 표시됩니다.
- **[검증 → 증명 코퍼스](/ko/docs/verification/proof-corpora)**
  — 코퍼스 수준 규약(파일 레이아웃, 출처 표시, 위생 관리)을 다룹니다.
