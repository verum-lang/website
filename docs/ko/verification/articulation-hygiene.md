---
sidebar_position: 18
title: "표현 위생(Articulation Hygiene)"
description: "Verum 문서: 표현 위생(Articulation Hygiene)."
locale: "ko"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/ko/docs/verification/articulation-hygiene"
---

# 표현 위생(Articulation Hygiene) {#articulation-hygiene}

> Verum의 모든 "self-X" 표면은 `(Φ, Φ^κ, t)`로 인수분해됩니다. 여기서
> Φ는 명시적 자기함자(endofunctor), Φ^κ는 그것의 κ-반복, t는 말단 객체
> 또는 고정 객체입니다. 깊이 증거(depth witness)는 역설별 특수 처리 없이
> 컴파일 시점에 Yanofsky 역설 도식을 차단합니다.

표현 위생(Articulation Hygiene)은 커널의 [`K-Refine`](trusted-kernel.md)
깊이 검사에 대응하는 표면 구문 동반자입니다. `K-Refine`이 CoreTerm 수준에서
엄격한 M-반복 깊이 계층화를 강제한다면, 표현 위생은 동일한 규율을 Verum의
표면 구문으로 끌어올립니다. 즉, 모든 재귀 타입, 공재귀(corecursive) 관찰,
HIT 경로 셀(path-cell), 재귀 함수 또는 `self`를 포함하는 프로토콜 본문은
반드시 `(Φ, κ, t)` 인수분해를 허용해야 하며, 여기서 Φ는 명시적 자기함자이고
κ는 깊이 증거입니다.

이 페이지는 [VVA](../architecture/verification-pipeline.md) §13의 규범입니다.

---

## 빠른 시작 {#quick-start}

독립적인 계층을 원시 정수로 축약하는 대신, 고유한 명목 래퍼 타입을 사용하여 개념적 경계를 유지하십시오:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. 원칙 (NO-19) {#1-principle-no-19}

위생 원칙은 하나의 단일 재작성 법칙입니다.

> **NO-19.** 자신을 재귀적으로 지칭하는 모든 Verum 표면 형식(`Self`,
> `This`, `Same`, `Own`, 생성자 인자 내 타입 자신의 이름, `@recursive` /
> `@corecursive` 마커, HIT의 경로 셀 배리언트, 메타 내 인용(quote) 구문)은
> 다음을 만족하는 삼중쌍 `(Φ, Φ^κ, t)`로 환원 가능해야 합니다.
>
> - **Φ**는 전달자 범주(carrier category) 위의 *명시적* 자기함자입니다.
> - **Φ^κ**는 확정된 순서수 κ(1, ω, ω^op, …)에 대한 Φ의 κ-반복입니다.
> - **t**는 반복에 의해 도달하는 *이름 붙은* 말단 또는 고정 객체입니다.

이 삼중쌍은 하나의 *깊이 증거*입니다. `(Φ, κ, t)`가 존재한다는 것은
자기 참조가 확정된 수의 M-반복 단계를 거친다는 뜻이며, 커널은
`dp(self) ≥ dp(carrier) + 1`을 강제하는 모든 재귀적 사용을 거부할 수
있습니다. 이는 정확히 [Yanofsky 2003](https://arxiv.org/abs/math/0305282)이
보편 역설 도식에 필요하다고 보인 부등식이며, 이를 표면에서 차단하면
Russell, Curry, Cantor, Burali-Forti, Tarski, Lawvere, Girard,
Gödel 스타일 대각선 논법, Löb, Grelling–Nelson 역설이 한꺼번에 닫힙니다.

여기서 Verum은 두 극단 사이에 위치합니다.

- **Coq / Lean / Agda**: 귀납 생성자에 대한 엄격한 양수성 검사(strict
  positivity check)로 비서술성(impredicativity)을 금지한 뒤, 남은
  문제들을 사례별로 보완합니다(Coq의 `Set` 비서술적-Prop 토글, Lean의
  몫 공리 건전성 증명, Agda의 `--without-K`). 각 시스템은 서로 *다른*
  역설 차단 장치 집합을 내재화합니다.
- **Haskell / OCaml**: 역설을 전혀 차단하지 않습니다(System F는
  `forall a. a`가 원소를 가지면 Russell 타이핑을 허용하며, 건전성은
  런타임에서 확보됩니다).

Verum의 입장은 다음과 같습니다. 하나의 단일 규칙(`K-Refine` + 그 표면
상승인 표현 위생)이 모든 역설 도식을 동시에 닫으며, 구현 비용은 §13.2
인수분해 표의 크기인 여덟 행으로 제한됩니다.

---

## 2. 위생 표 (§13.2) {#2-the-hygiene-table-13-2}

| 표면 형식 | 인수분해 `(Φ, κ, t)` |
|---|---|
| `Self` (프로토콜 본문 내) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| 가변 `&mut self` | `(Id_via_write, 1, current)` |
| `type T is Base \| Rec(T)`의 귀납적 `Rec(...)` | `(T_succ, ω, least_fp)` |
| 공귀납적 `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| `Loop() = Base..Base`를 갖는 HIT `S1` | `(loop_action, ω, base)` |
| 인용 `quote { expr }` (메타) | `(Meta_lift, 1, expr_ast)` |

**삼중쌍 읽기.** 각 삼중쌍은 다음과 같이 읽습니다: 해당 표면 형식은
t에 Φ를 κ번 반복 적용한 결과를 나타냅니다.

- `(Id, 1, receiver_object)` — 자명한 인수분해: 프로토콜 본문의 `self`는
  항등 함자를 한 번 적용한 뒤의 수신 객체입니다.
- `(T_succ, ω, least_fp)` — 귀납 타입은 *후자 함자(successor functor)*
  `T_succ(X) = Base + Rec(X)`의 최소 고정점(least fixed-point)으로,
  `Base`로부터 ω번 반복하여 도달합니다.
- `(T_prod_A, ω^op, greatest_fp)` — 공귀납 타입은 `T_prod_A(X) = A × X`의
  *최대* 고정점(ω^op = 역극한 구성)입니다.
- `(loop_action, ω, base)` — HIT 경로 셀 배리언트 `Loop() = Base..Base`는
  ω번 반복 후 루프 `Loop : base = base`의 작용을 나타냅니다.
- `(Meta_lift, 1, expr_ast)` — 메타 시스템에서 표현식을 인용하는 것은
  구문-대-AST 승격 함자 `Meta_lift`를 한 번 적용하는 것입니다.

이 인수분해는 두 곳에서 중요합니다. **문서로서** 독자가 각 구문의
범주론적 구조를 이해하게 해 주며, **컴파일러 규율로서** 커널이
`K-Refine`의 `dp` 계산에 대입할 확정된 κ를 제공합니다.

---

## 3. 컴파일러 강제 적용 {#3-compiler-enforcement}

위생 검사는 두 계층 — 말뭉치의 프로파일을 드러내는 *리포터*와 인수분해할 수
없는 자기 참조를 컴파일 타임 오류로 전환하는 구속력 있는 *커널 패스* — 으로
단계화되어 있습니다.

### 3.1 감사 리포터 {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # CI 친화적
```

리포터는 현재 프로젝트 매니페스트 디렉터리 아래의 모든 `.vr` 파일을
순회하며(위치 경로 인자는 받지 않음), 타입 및 함수 선언을 검사하고 각 자기
참조적 표면 형식을 §13.2 표에 따라 분류합니다. 이는 비구속적이며, 작성자가
검토할 수 있도록 말뭉치의 위생 프로파일을 드러내는 것이 목적입니다.

인식되는 표면은 다음과 같습니다.

| 탐지된 표면 | 위생 클래스 | 인수분해 |
|---|---|---|
| `type T is Base \| Rec(T)` (경로 자기 참조) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (제네릭 자기 참조) | `inductive` | 위와 동일 |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (경로 셀 배리언트) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (뉴타입 본문) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

재귀 워커(walker)는 의도적으로 보수적입니다. 중첩된 타입 위치를 통한
재귀를 탐지하기 위해 `TypeKind::{Path, Generic, Tuple, Array, Slice,
Function, Reference, DependentApp, PathType}` 내부로 내려가지만, 타입
별칭(type alias)은 따라가지 않습니다. 이 방향의 보수성(거짓 음성)은
허용 가능하지만, 반대 방향(과도한 경고)은 유효한 코드를 차단하게 됩니다.

**출력 예시:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

JSON 출력은 결정론적 CI 소비를 위해 `schema_version: 1`과 함께 동일한
데이터를 반영합니다.

### 3.2 엄격한 위생 게이트 {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

엄격한 게이트는 위생 검사를 권고용 보고에서 구속력 있는 CI 실패 조건으로
격상시킵니다. 이 게이트는 프로젝트 매니페스트 디렉터리 아래의 모든 `.vr`
파일을 순회하며 함수 본문을 검사합니다:

1. `self` 수신자 매개변수를 가진 메서드(`self`와 `Self.Item` 또는 `&mut self`
   같은 연관 투영이 둘러싼 선언에 의해 적법하게 바인딩되는 경우)는 허용됩니다.
2. 자유 함수는 표현식 트리 전반에 걸쳐 인수분해되지 않은 원시 `self` 출현이
   있는지 재귀적으로 검사합니다.
3. 자유 함수 본문 내의 모든 원시 `self`는 `E_HYGIENE_UNFACTORED_SELF` 코드로
   보고되며, 이로 인해 `verum audit --hygiene-strict`가 0이 아닌 종료 코드로
   종료됩니다.

CI에서 엄격한 위생 검사가 활성화되면 인수분해되지 않은 `self` 참조가 빌드를
기계적으로 실패시키며, `--hygiene`는 귀납, 공귀납, HIT, 뉴타입, 재귀 및
공재귀 표면 전반에 대한 동반 권고 프로파일을 제공합니다.

---

## 4. 실전 예제 {#4-worked-examples}

### 4.1 `Nat` — 표준 귀납 타입 {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

리포터 분류: `inductive`, 인수분해 `(T_succ, ω, least_fp)`. 후자 함자
`T_succ(X) = 1 + X`는 `Zero`로부터 ω번 반복되는 지점에 최소 고정점을
가지며, 이는 maybe-모나드의 초기 대수(initial algebra)로서 ℕ을 구성하는
잘 알려진 방법입니다.

`K-Refine` 관점에서는 `dp(Nat) = 1`(생성자 우주보다 M-반복 한 단계 위)이므로
`Nat` 위의 모든 술어는 `dp(P) < 2`, 즉 `P`가 우주 ≤ 1에 위치해야 합니다.
`Nat.eq` 같은 술어는 우주 0에 위치하여 부등식을 만족하지만, 대각선 술어
`λ n. ¬(P_n n)`(Russell 스타일)은 `dp(P)`를 임계값 밖으로 밀어내므로
거부됩니다.

### 4.2 `Stream<A>` — 표준 공귀납 타입 {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

리포터 분류: `coinductive`, 인수분해 `(T_prod, ω^op, greatest_fp)`.
함자 `T_prod_A(X) = A × X`는 귀납적 경우의 범주론적 쌍대인 역극한으로서
최대 고정점을 가집니다. 생산성(각 관찰 단계가 종료됨)은 `K-Refine`의
공재귀 측면입니다.

### 4.3 `S1` — 원(HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

리포터 분류: `higher-inductive`, 인수분해 `(path_action, ω, base)`.
경로 셀 배리언트 `Loop() = Base..Base`는 전달자 내 루프의 작용 — 즉,
HIT를 일반 귀납 타입과 구별 짓는 호모토피 이론적 내용 — 을 나타냅니다.
인수분해 κ = ω는 루프 작용의 임의 횟수 반복이 허용됨을 나타냅니다
(호모토피에서 `Loop ∘ Loop ∘ Loop = Loop`).

### 4.4 `@recursive` 및 `@corecursive` 함수 {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive`는 `(unfold_f, ω, fix_f)` — 즉 고정점까지 함수를 명시적으로
전개하는 것 — 로 인수분해됩니다. `@corecursive`는 쌍대적으로 `(corec_g,
ω^op, fix_g)`로 인수분해됩니다. 이 속성은 리포터가 분류하는 표면 마커이며,
커널 패스는 본문 내부의 종료성 / 생산성도 추가로 검사합니다.

---

## 5. 다른 시스템과의 관계 {#5-relation-to-other-systems}

| 시스템 | Yanofsky 역설 도식을 차단하는 방식 |
|---|---|
| Coq | `Inductive`에 대한 엄격한 양수성 검사; 비서술적-`Prop` 토글; 공리별 건전성 검토(정초 재귀를 위한 `Acc`). |
| Lean 4 | 엄격한 양수성 검사; 커널에 내장된 몫 공리 건전성; 비서술적 `Type` 없음. |
| Agda | `--without-K` 플래그; 양수성 검사기; 비서술성 없음; 선택적 크기 지정 타입(sized types). |
| Idris 2 | 양적 타입 이론(Quantitative Type Theory); 전성 검사기가 비생산적 공재귀를 거부. |
| F* | SMT 해소를 동반한 정제 서브타입; 내장 HIT 지원 없음. |
| Verum (현재 방식) | 단일 커널 규칙 `K-Refine` (`dp(P) < dp(A) + 1`) + 그 표면 상승인 표현 위생. §13.2 표는 자기 참조적 표면 형식의 *완전한* 열거이며, 모든 형식은 커널이 깊이 검사에 대입할 수 있는 삼중쌍으로 매핑됩니다. |

Verum이 택한 트레이드오프는 *넓이보다 일관성(uniformity over breadth)*입니다.
단일 규칙으로 모든 역설 형태를 포괄하는 대신, 모든 자기 참조적 구문은
§13.2 항목을 가져야 합니다. 새로운 자기 참조 구문이 표면 구문으로 적법해지려면
먼저 위생 표 확장이 필요합니다.

---

## 6. 코드베이스 위치 안내 {#6-where-to-look-in-the-codebase}

| 표면 | 소스 |
|---------|--------|
| 리포터 — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| 엄격한 게이트 — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), `crates/verum_cli/src/commands/audit_gate.rs`를 통해 관문 제어 |
| `E_HYGIENE_UNFACTORED_SELF` 진단 | `crates/verum_cli/src/commands/audit.rs` |
| 표면 형식 회귀 테스트 스위트 | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| 커널 측 원시 요소 | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. 구현 표면 — 커널 측 원시 요소 {#7-implementation-surface-the-kernel-side-primitives}

표현 위생 규율은 세 개의 커널 모듈에 구현되어 있습니다([커널 모듈 맵](./kernel-module-map.md)에 목록화됨).

| 모듈 | 역할 |
|--------|------|
| `verum_kernel::factorisation` | `FactorisationSystem` + `Factorisation` 데이터 타입, `is_orthogonal` 결정 가능 술어, `factorise` 알고리즘 빌더, `build_epi_mono_factorisation`(HTT 5.2.8.4), `build_n_truncation_factorisation`(HTT 5.2.8.16), `build_localisation_factorisation`(HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | 유한 M-반복 깊이용 `m_depth(term)`(Diakrisis T-2f*); 순서수 값 양상 깊이용 `m_depth_omega(term) -> OrdinalDepth`(정리 136.T 초한 계층화); `md^ω(P) < md^ω(A) + 1` 조건으로 정제 타입 형성을 관문 제어하는 `check_refine_omega` 커널 규칙 진입점 |
| `verum_kernel::truncation` | `(loop_action, ω, base)` HIT 경로 셀 인수분해에 사용되는 n-절단(n-truncation) `τ_{≤n}`(Lurie HTT 5.5.6) |

§1의 `(Φ, κ, t)` 삼중쌍은 다음과 직접 대응합니다.
- `Φ` ↔ `FactorisationSystem.left_class_name` / `Factorisation.left_factor` 클래스 생성자
- `κ` ↔ `OrdinalDepth` 칸토어 정규형 값
- `t` ↔ `truncation::Truncation` 레코드(`level: Ordinal`을 담음)

CLI의 `verum audit --hygiene` 및 `--hygiene-strict` 패스는 프로젝트 선언을
순회하는 AST 워커(walker)로서, 인수분해되지 않은 원시 `self` 참조를
`E_HYGIENE_UNFACTORED_SELF`로 거부합니다(커널 내부의
`verum_kernel::{factorisation, depth, truncation}` 원시 요소와는 별개).

## 8. 더 읽을거리 {#8-further-reading}

- [커널 모듈 맵](./kernel-module-map.md) — 이 규율에서 사용하는 커널 모듈의
  전체 목록.
- [신뢰 커널](./trusted-kernel.md) — `K-Refine` 규칙과 그 메타이론.
- [Cubical / HoTT 입문](./cubical-hott.md) — `(loop_action, ω, base)`
  인수분해의 출처인 HIT 경로 셀.
- [프레임워크 공리](./framework-axioms.md) — 공리에 묶인 표면이 위생 검사와
  상호작용하는 방식.
- [반영 타워](./reflection-tower.md) — 위생 규율이 속한 MSFS 기반
  메타-건전성 계층.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
