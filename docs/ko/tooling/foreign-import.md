---
sidebar_position: 16
title: 외부 시스템 가져오기
description: "Verum 문서: 외부 시스템 가져오기."
locale: "ko"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/ko/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean 4 / Mizar / Isabelle 정리 읽기 {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import`는 Coq, Lean 4, Mizar 또는 Isabelle 소스 파일을 읽어
추출된 각 명제에 대한 Verum `.vr` 선언 뼈대를 생성하며,
`@framework(<tag>, "<source>:<line>")`를 통해 원본 소스 파일 및 줄 번호로
출처를 표시합니다.

정리(theorem), 보조정리(lemma), 따름정리(corollary) 뼈대는 자리 표시자
`proof by axiom;` 본문과 함께 생성됩니다. 그런 다음(주석으로 보존된)
각 외부 명제를 Verum 명제로 번역하고 `proof by axiom;`을 Verum 증명으로
교체하거나, 선언을 인정(admit)된 상태로 두어 외부 시스템을 신뢰 경계로
취급합니다. 어느 쪽이든 **인용 체인은 보존**되며,
`verum audit --framework-axioms`는 코퍼스 내에서 외부 시스템 출처가 부여된
모든 선언을 표면화합니다.

## 빠른 시작 {#quick-start}

고정 너비 부호 없는 필드(`UInt32`)를 가진 C-ABI 호환 `@repr(C)` 헤더 구조체를
정의하고 Verum에서 직접 레이아웃 값을 검증하세요:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## 사고 모델 {#mental-model}

Verum 코퍼스와 외부 코퍼스는 서로 다른 기초론적 관점에서 동일한 정리를
서술합니다. 가져오기를 수행하면 외부 정리 목록에 **Verum 소스에서 접근할 수 있게** 됩니다.
예를 들어 Lean 4의 `Mathlib.Algebra.Group.Basic` 파일은 추출된 Lean 정리당 하나의
Verum 선언 뼈대를 가진 `.vr` 파일이 되며, (a) 번역하여 Verum 증명으로
해소(discharge)하거나 (b) Lean을 명시적 신뢰 경계로 유지한 채 외부 출처 인정
선언으로 유지할 수 있는 상태가 됩니다.

## 하위 명령 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 시스템 태그 {#from-system-tag}

정규 이름, 허용되는 별칭, 그리고 생성되는 `@framework` 태그:

| 정규 이름 | 별칭 | 소스 확장자 | 생성되는 `@framework` 태그 |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

이 네 가지 시스템에 대해서만 명제 임포터가 제공됩니다(`verum foreign-import`는
Agda, Dedukti 또는 Metamath 소스 파일은 가져오지 않습니다).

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="가져온 공리(axiom) 선언 편집"}
Verum 문법(`axiom_decl`)에서 `axiom` 선언은 `;`로 직접 끝나며
`proof by` 절을 갖지 **않습니다**(`theorem`, `lemma`, `corollary` 선언만
증명 본문을 갖습니다). 현재 뼈대 생성기는 `public axiom` 뼈대를 포함해
생성되는 모든 선언 뒤에 일괄적으로 `proof by axiom;`을 붙이며, 생성된
헤더 주석에서 `@axiom`을 언급합니다(Verum에는 `@axiom` 속성이 없으며
`axiom`은 단독 선언 키워드입니다). `public axiom` 항목을 포함하는
가져온 파일을 컴파일할 때는 각 `axiom`이 `;`로 끝나도록 후행 `proof by axiom;`
절을 제거하십시오.
:::

그다음 주석으로 보존된 원래 Coq 명제를 Verum 명제로 번역하고,
정리와 보조정리에 붙은 `proof by axiom;`을 Verum 전술 본문으로 교체합니다.

### Lean 4 / Mathlib 파일 가져오기 {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# 이제 imports/algebra-group-basic.vr 파일에는 추출된 Mathlib 항목마다
# @framework(lean_mathlib4, "<source>:<line>")로 출처가 표시된
# Verum 선언 뼈대 하나씩이 들어 있습니다.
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

임포터는 **명제(선언 종류, 이름, 스코프 경로, 소스 줄 번호 및 원문 외부 명제 텍스트)**를
추출하며, 증명 본문은 번역하지 않고 `proof by axiom;` 자리 표시자로 생성합니다
(`Definition` / `def` 항목은 불투명한 `axiom` 뼈대로 매핑됩니다).
명제 수준 추출은 외부 정리 목록으로 Verum 코퍼스를 채워 주며,
완전한 증명 항(proof-term) 번역은 구현되어 있지 않습니다.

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

## `verum export`와의 관계 {#relationship-to-verum-export}

`verum foreign-import`는 외부 Coq, Lean 4, Mizar 및 Isabelle 파일에서
Verum `.vr` 뼈대로 가져오는 **단방향 명제 가져오기 워크플로**입니다:

```text
   외부 소스                       Verum 코퍼스                     Verum 네이티브 검사
   (Coq / Lean 4 /                (@framework 출처가 표시된        (verum verify /
    Mizar / Isabelle)              .vr 뼈대)                       네이티브 증명 재생)
       │                              │                                │
       │  verum foreign-import        │  명제 번역 및                  │
       └────────────────────────────► │  `proof by axiom;` 교체 ─────► │
```

현재로서는 `verum export`와 양방향 왕복 루프를 형성하지 **않습니다**.
`verum export`는 `typed-ir`과 `owl2-fs`를 활성화하며, 외부 증명 대상
(`coq`, `lean`, `dedukti`, `agda`, `metamath`)으로의 정확한 명제 보존
증명 번역이 아직 구현되지 않았기 때문에 출력 파일을 생성하기 전에 해당
대상들을 **거부**합니다. 내보내기 경계에 대해서는
**[검증 → 증명 내보내기](/ko/docs/verification/proof-export)**를,
번역된 증명을 Verum에서 네이티브로 재검사하는 방법은
**[네이티브 증명 재생](/ko/docs/tooling/native-proof-replay)**을 참고하십시오.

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
  — 현재의 내보내기 경계(`verum export`는 `typed-ir`과 `owl2-fs`를
  활성화하며, 쓰기 전에 외부 증명 대상 `coq`, `lean`, `dedukti`, `agda`,
  `metamath`를 거부합니다).
- **[검증 → 프레임워크 공리](/ko/docs/verification/framework-axioms)**
  — `@framework(...)` 출처 표시의 의미와 감사 도구가 이를 소비하는 방식을 설명합니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 가져온 모든 정리는
  원본 시스템 출처와 함께 렌더링된 논문에 표시됩니다.
- **[검증 → 증명 코퍼스](/ko/docs/verification/proof-corpora)**
  — 코퍼스 수준 규약(파일 레이아웃, 출처 표시, 위생 관리)을 다룹니다.
