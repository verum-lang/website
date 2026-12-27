---
sidebar_position: 22
title: 큐비컬 / HoTT 카탈로그
description: "Verum 문서: 큐비컬 / HoTT 카탈로그."
locale: "ko"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/ko/docs/tooling/cubical"
---

# `verum cubical` — 큐비컬 타입 이론 + HoTT 프리미티브 카탈로그 {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum은 기반 논리에 중립적입니다. 고전 논리, 큐비컬 타입 이론(cubical type theory),
그리고 HoTT(동치형 타입 이론)가 코퍼스별 토글 아래 공존합니다. 이 페이지는
큐비컬 / HoTT 계층을 위한 **타입 지정 프리미티브 인벤토리** — 즉 경로 귀납,
수송(transport), 접착(glue) 또는 단일가성(univalence)이 필요할 때 커널이
검사하고 증명이 인용하는 구성 블록들을 다룹니다.

## 빠른 시작 {#quick-start}

실행 가능한 모듈에서 `core.math.hott`의 `HottPath<T>(x, x)` 타입을 가지는
반사성 증거 `refl(x)`를 구성하세요:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## 개념 모델 {#mental-model}

큐비컬 타입 이론은 명제적 등식(propositional equality)을 **타입 지정 경로(typed path)**로
대체합니다. `A`에서 `x`와 `y` 사이의 경로는 `Path A x y` 타입의 타입 지정 객체입니다.
함수는 경로 위에서 함자적으로 작용하며(`ap`), 경로는 역전(`sym`) 및 합성(`trans`)될 수 있고,
보편 제거자(`J` / 경로 귀납)를 통해 경로에 대한 임의의 동기(motive)를 반사적(reflexive) 경우로
환원할 수 있습니다.

경로 위에서 큐비컬 계층은 다음을 추가합니다:

- **수송(Transport)** (`transp` / `coe` / `subst`) — 타입의 선분을 따라 항을 이동시킵니다. 기본 계산 프리미티브입니다.
- **합성(Composition)** (`hcomp` / `comp`) — 큐브를 채우는 연산으로, 경로가 계산적으로 잘 동작하도록 만드는 칸 피브레이션(Kan-fibrancy) 구조입니다.
- **접착(Glue)** (`Glue` / `unglue`) — 면(face)을 따라 부분 타입을 붙입니다. **단일가성을 구성적으로(constructive) 만드는** 프리미티브입니다.
- **단일가성(Univalence)** (`ua : Equiv A B → Path U A B`) — 동치인 타입은 (`U` 안에서) 같습니다. `Glue`로부터 구성적으로 도출 가능합니다.

Verum은 이들을 단일 타입 지정 카탈로그로 제공하며, IDE / 문서 / CI가 모두 동일한 데이터를 소비합니다.

## 하위 명령 레퍼런스 {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

모든 카탈로그 항목을 한 줄 의미 요약과 함께 나열합니다.
`--category`는 개념 그룹별로 필터링하며, 유효한 값은
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`입니다.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

단일 프리미티브에 대한 전체 구조화 문서(시그니처, 의미론, 표준 예시,
참여하는 계산 규칙 및 안정적인 문서 앵커)를 출력합니다.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

별칭: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe` 등. 알 수 없는 이름은
0이 아닌 종료 코드를 반환합니다.

### `rules` {#rules}

전체 계산 규칙 인벤토리 — 카탈로그가 문서화하는 모든 축약 규칙입니다.
카탈로그는 항등(`path-refl`, `path-J`, `path-J-refl-elim`), 경로 연산(`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), 수송(`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), 합성(`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), 접착(`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), 동치(`equiv-id`, `equiv-trans`, `equiv-sym`),
단일가성(`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`)을 포괄하는
**32개의 표준 규칙**을 문서화합니다.

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

`hcomp` / `comp` / `Glue`를 구동하는 경계 조건인 CCHM 면 공식(face formula)을
파싱하고 검증합니다.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

파서는 표준 유니코드 문법(`∧` / `∨` / `⊤` / `⊥`)과 ASCII 대안
(`/\` / `\/` / `top` / `bot` / `and` / `or`)을 모두 허용합니다.
우선순위: `∧`가 `∨`보다 강하게 결합하며, 괄호로 재정의할 수 있습니다.
상수: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

JSON 출력은 파싱된 AST + 표준 렌더링 + 자유 변수를 포함하므로,
큐브 경계 구조를 프로그래밍 방식으로 검사해야 하는 IDE 통합에 유용합니다.

## 17가지 표준 프리미티브 {#the-17-canonical-primitives}

### 항등 (3) {#identity-3}

- **`path`** — 타입 지정 등식. `Path A x y`는 `A`에서 `x`로부터 `y`로 가는 경로의 타입입니다.
- **`path_over`** — 기저 경로 위의 이질 경로(heterogeneous path). 의존 함자성에 사용됩니다.
- **`refl`** — 반사율. `refl A x : Path A x x`.

### 경로 연산 (4) {#path-operations-4}

- **`sym`** — 경로 대칭. 대합(involutive): `sym (sym p) ≡ p`.
- **`trans`** — 경로 연결. 결합법칙을 만족하며, 좌·우 항등원은 `refl`입니다.
- **`ap`** — 경로에 대한 함자적 작용.
- **`apd`** — 의존 함자적 작용.

### 귀납 (1) {#induction-1}

- **`j_rule`** (별칭: `j`, `path_induction`) — J-규칙.
  경로 귀납으로, `refl`에 대한 제거자를 기본 경우로 축약합니다.

### 수송 (3) {#transport-3}

- **`transp`** (별칭: `transport`) — 타입의 선분을 따라 수송. HoTT 프리미티브입니다.
- **`coe`** (별칭: `coercion`) — 경로를 가로질러 강제 변환. `transp`로 정의 가능합니다.
- **`subst`** — 경로를 따라 치환.

### 합성 (2) {#composition-2}

- **`hcomp`** — 동차 합성(homogeneous composition). 칸 피브레이션을 구동하는 CCHM 프리미티브입니다.
- **`comp`** — 이질 합성(heterogeneous composition). 변화하는 타입 선분 위로 `hcomp`를 일반화한 연산입니다.

### 접착 (2) {#glue-2}

- **`glue`** — 면을 따라 부분 타입을 접착. 단일가성을 가능하게 하는 프리미티브입니다.
- **`unglue`** — 접착 항의 소멸자(destructor).

### 우주 (2) {#universe-2}

- **`equiv`** — 타입 지정 동치(equivalence)의 타입.
- **`univalence`** (별칭: `ua`) — `Equiv A B → Path U A B`.
  `Glue`로부터 구성적으로 도출 가능합니다. `ua-unique`는 표준 경로까지의 유일성을 강제합니다.

## 구현 경계 {#implementation-boundaries}

CLI는 프리미티브 카탈로그, 명명된 계산 규칙, 그리고 유니코드 및 ASCII 구문,
우선순위, 괄호 및 자유 변수 추적을 지원하는 면 공식 파서를 제공합니다.
면 공식을 파싱하고 렌더링하는 것만으로는 큐비컬 증명이 인증되지 않습니다.

라이브러리 소비자는 `verum_verification::cubical`의 `FaceFormula::lower_scoped`를
사용하여 명시적 차원 범위를 검사하고 커널의 표준 면 대수로 로어링할 수 있습니다.
알 수 없는 차원은 단순화 전에 거부됩니다. 정규화는 두 끝점 면과 전체 구간 사이의
구분을 보존합니다.

명명된 커널은 일반 경로 수송과 의존 경로 형성을 지원합니다. 일반적인 `CoreTerm::HComp`,
임의의 `CoreTerm::Glue` 및 고차 귀납적 제거(higher inductive elimination)는
전체 경계 및 정합성 판단(coherence judgment)이 구현될 때까지 `verum_kernel::infer`에서
거부되며, `verum_kernel::total_glue`는 전체 면과 유한 부분 덮개에 대해 도출된
엄격 동형 접착 규칙(`TotalGlue`, `PartialGlue`, `GlueCover`)을 제공합니다.
카탈로그의 수학적 규칙은 완전한 큐비컬 연산을 기술하는 것이지, 모든 연산이
일반적으로 구현되었음을 입증하는 것은 아닙니다.
[큐비컬 증명 경계](/ko/docs/verification/cubical-hott#computational-univalence)를 참조하십시오.

## CI 활용 {#ci-usage}

하위 소비자를 업데이트하지 않고 프리미티브를 추가하거나 제거하는 커밋이
실패하도록 카탈로그의 형태를 고정합니다:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## 상호 참조 {#cross-references}

- **[택틱 카탈로그](/ko/docs/tooling/tactic-catalogue)** — 증명 본문을 구동하는
  콤비네이터 인터페이스입니다. 큐비컬 프리미티브는 택틱이 조작하는 커널 수준 연산입니다.
- **[검증 → cubical-hott](/ko/docs/verification/cubical-hott)**
  — 검증 측 통합: 큐비컬 프리미티브가 `@verify(formal)`에 참여하는 방식입니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 모든 프리미티브의
  `doc_anchor`는 렌더링된 논문에서 안정적인 교차 형식 하이퍼링크를 위해 소비됩니다.
