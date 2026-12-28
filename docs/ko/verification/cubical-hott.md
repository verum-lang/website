---
sidebar_position: 6
title: "큐비컬과 HoTT"
description: "Verum 문서: 큐비컬과 HoTT."
locale: "ko"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/ko/docs/verification/cubical-hott"
---

# 큐비컬 타입 이론과 HoTT {#cubical-type-theory-and-hott}

Verum의 타입 시스템에는 경로 타입(path type), 고차 귀납적 타입(HIT), 그리고
계산적 일가성(computational univalence)을 포함하는 **큐비컬(cubical)**
단편이 내장되어 있습니다. 이를 통해 일반 SMT로는 표현할 수 없는 등식적
추론이 가능합니다.

:::caution{title="경로 연산 실행 시 주의사항"}

바이트코드 인터프리터는 어느 구간 끝점에서든 반사적 경로(reflexive path)를
평가합니다. 정수 점에 대해 다음 함수는 `54`를 반환합니다.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

점이 함수 자체인 경우, 인터프리터에서 경로 적용 결과를 호출하면
`callable ownership requires a declared function carrier` 오류가 발생합니다.
네이티브 AOT 로어링(`crates/verum_codegen/src/llvm/instruction.rs`)에서는
`CubicalSubOpcode::PathRefl`이 네이티브 IR(`lower_value_identity`)로 직접
로어링되는 반면, `CubicalSubOpcode::PathApp`은 미해결 링크 심볼을 방출하는
대신 LLVM 로어링 도중 `LlvmLoweringError::unsupported`와 함께 명시적으로
실패합니다.

소스 검사기는 클로저 본문을 포함하여 `@builtin_*` 표현식의 피연산자를
검사합니다. 결과가 호출자 밖으로 내보낼 수 있는 차용을 추적합니다. 예를 들어
지역 변수 `x`에 대한 참조로 `@builtin_refl(&x)`를 반환하는 것은 거부됩니다.

소스 검사기는 여전히 `HottPath<Int>(2, 5)` 타입의 입력을 `HottPath<Int>(5, 2)`
타입의 결과로 받아들일 수 있습니다. 대칭성 증명을 위해서는 경로를 뒤집어야
합니다.
:::

함수 `core.math.hott.happly<A: Copy, B>(f, g, p, x)`는 두 함수 사이의 경로를
받아 `A` 타입의 점 `x`에 적용합니다. 경로를 평가할 때 해당 점을 반복해서
사용할 수 있습니다. `Copy` 바운드는 결과를 통해 배타적 참조가 복제되는 것을
방지합니다.

`core.math.cubical.Square<A>`의 인수는 네 모서리 `a00, a01, a10, a11`로
시작합니다. 위쪽 변은 `a00`에서 `a01`로, 아래쪽 변은 `a10`에서 `a11`로,
왼쪽 변은 `a00`에서 `a10`으로, 오른쪽 변은 `a01`에서 `a11`로 향합니다.
소스 검사기는 이 경계에서 뒤집힌 변을 허용합니다.

## 빠른 시작 {#quick-start}

`core.math.hott`에서 `HottPath<T>(x, x)`를 증명(witness)하는 반사 경로(`refl(x)`)를 구성합니다:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## 왜 큐비컬인가 {#why-cubical}

전통적인 동등성(equality)은 다음 둘 중 하나입니다.
- **명제적 동등성(Propositional)**: `a == b`는 명제이며, 증명은 별도의
  우주(universe)에 존재합니다.
- **정의적 동등성(Definitional)**: `a ≡ b`는 동일한 정규형으로 축약되는
  경우로, 지나치게 거칩니다.

**경로 동등성(Path equality)** 이 더 낫습니다. `HottPath<A>(a, b)`는 타입
`A` 안에서 `a`에서 `b`로 이어지는 _연속적인 경로_입니다. 경로는 합성하고,
역전시키고, 값을 수송(transport)할 수 있으며, 계산적입니다 — 즉
`transport refl x`가 실제로 `x`로 축약됩니다.

## 경로 타입 {#path-types}

표준 라이브러리의 `core/math/hott.vr`은 이 타입과 도입/제거 형식을
선언합니다. 다음은 정식 시그니처입니다 — 컴파일러는
`verum_vbc::codegen::expressions::try_compile_builtin`의 `@builtin_refl` /
`@builtin_transport` / `@builtin_sym` / `@builtin_trans` 분기를 통해 각
`@builtin_*`을 `CubicalExtended` VBC(Verum 바이트코드) 하위 연산에
바인딩합니다.

```verum
// Path in type A from a to b. Conceptually a function from the
// interval [0, 1] to A such that p(i0) = a and p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexivity
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverse (symmetry)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenation (transitivity)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

`@builtin_path` 선언은 하나의 운반 타입(carrier type)과 두 끝점을
바인딩합니다. 두 끝점 타입은 모두 선언 모듈에서 해당 운반 타입으로 귀결되어야
합니다. 투명한 타입 별칭(transparent type alias)이 운반 타입을 명명할 수
있습니다.

두 형식 모두 해당 코드 생성 분기에 도달하여 대응하는 `CubicalExtended` 하위
연산을 방출합니다. 타입 검사기는 `builtin_` 네임스페이스를 허용하며,
로어링(lowering)은 선택된 연산을 보존해야 합니다.

## 구간 `I` {#the-interval-i}

`core.math.hott`는 두 닫힌 끝점 `i0`과 `i1`을 제공합니다. 반전(`rev`)은 두
끝점을 맞바꿉니다. 만남(`meet`)은 더 낮은 끝점을 선택하고, 이음(`join`)은 더
높은 끝점을 선택합니다. 이 연산들은 모두 `I` 타입의 좌표를 받습니다.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq`는 두 끝점을 비교하여 `Bool`을 반환합니다.

## 수송(Transport) {#transport}

수송은 타입 수준의 경로를 따라 값을 이동시킵니다.

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

핵심 성질: `transport(refl(A), x) ≡ x`는 정의적으로 축약됩니다. `refl`이
아닌 경로를 따른 수송은 경로에 인코딩된 계산을 수행하며, 일가성(univalence)
경로의 경우 이는 동치 함수(equivalence function)입니다.

## 고차 귀납적 타입(HIT) {#higher-inductive-types}

HIT는 경로 생성자(path constructor)를 허용합니다.

```verum
// Circle: one point and one non-trivial loop.
type Circle is
    | Base
    | Loop() = Base..Base;

// Interval: two endpoints and one path between them.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Propositional truncation: any two elements are path-equal.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

HIT에 대한 패턴 매칭은 값 생성자와 경로 생성자를 모두 처리해야 하며,
컴파일러는 일관성(coherence)을 검사합니다.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## 계산적 일가성(Computational univalence) {#computational-univalence}

일가성 공리(univalence axiom)는 _타입 동치가 타입 동등성을 함의한다_고
말합니다. Verum의 큐비컬 정규화기(normaliser)는 이를 계산적으로 구현합니다.
`ua`는 `core/math/hott.vr`에 Verum 공리로 선언되어 있습니다.

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

`ua`는 `core/math/hott.vr`에 `@framework(...)` 속성 없이 선언되어 있으므로,
(`@framework` 어노테이션이 붙은 선언을 열거하는) `verum audit --framework-axioms`에
의해 보고되지 않습니다. 구체적인 동치가 주어지면 `ua(e)`를 따른 수송은
큐비컬 정규화기의 규칙(`verum_smt/src/cubical_tactic.rs`에 구현됨)에 의해
축약됩니다.

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

명명된 커널은 `crates/verum_kernel/src/support.rs::normalize_core`에서
반사성에 대한 일반 `Transport`와 반사적 `PathOver` 축약을 구현합니다.
이 규칙들은 완전한 Kan-파이브레이션(Kan-fibrancy) 의무를 확립하지는
않습니다.

원시 명명된 `CoreTerm::HComp`와 `CoreTerm::Glue`는 `UnsupportedCubical`
오류와 함께 거부됩니다. 그 구문은 진단을 위해 유지되지만, 타입 검사도
정규화도 변수 이름을 면 증거(face evidence)로 해석하거나 임의의
`CoreTerm::HComp` 또는 `CoreTerm::Glue` 항에 일반 규칙을 할당하지 않습니다.
추상적으로 내보내진 규칙 스키마나 카탈로그 항목이 명명된 커널의 승인을
입증하지는 않습니다.

`crates/verum_kernel/src/cofibration.rs`의 면 대수(face algebra)는
정규적인 유한 이음(join), 만남(meet), 함의 및 끝점 제한을 제공합니다.
그 불변 정규형은 모순, 중복 절 및 흡수된 절을 제거합니다. 검증 파서는
단순화 과정에서 출현이 사라지는 차원을 포함하여 언급된 모든 차원을
명시적 스코프에 대조해 검사한 후에만 이 공유 대수로 로어링합니다. 이는
면 공식을 검사할 뿐, 큐비컬 항의 나머지 의무를 해소하지는 않습니다. 특히
`(i = 0) ∨ (i = 1)`은 전체 구간이 아닙니다.

`crates/verum_kernel/src/interval.rs`는 별도의 드 모르간(De Morgan) 구간
대수(끝점, 차원, 만남, 이음, 대합 및 대입)를 제공합니다. 정규 표현식은
`i ∧ ~i ≠ 0`과 `i ∨ ~i ≠ 1`을 보존합니다. 구간을 불리언 값으로 취급하면
큐비컬 추론이 무효화됩니다. 끝점 사영(endpoint projection)은 구간 표현식을
공유 면 대수로 사상합니다. `crates/verum_kernel/src/ctx.rs`의
`Context::extend_dimension`과 `Context::check_interval`은 별도의 차원
네임스페이스를 검사합니다. `Context::assume_face`는 스코프 지정된 면 가정을
추가하며, `entails_face`는 커버리지를 검사하고 `intervals_equal`은 가정의
모든 선언지(disjunct) 아래에서 구간 동등성을 검사합니다. 자유 차원은
완전한 드 모르간 구조를 유지하므로, 끝점에서의 일치만으로는 충분하지
않습니다. 스코프 오류는 모순된 가정 아래에서도 거부됩니다. 면에 대한
일반 구간 대입은 끝점 사영과 가환합니다.

원시 `CoreTerm::Glue`와 별도로, `crates/verum_kernel/src/total_glue.rs`는
유계 `Pi`/`Sigma`/`Path` 단편(입력당 최대 AST 노드 256개, 중첩 깊이 16,
빈 공리 레지스트리, 일치하는 닫힌 우주 수준)에 대해 **파생된 strict-Glue
규칙**을 제공합니다.

- **전체 면(`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce`는 비모순적인
  `Context` 내 함의된 면 위에서 엄격 동형사상(`f : T → A`, `g : A → T`,
  정의적 단면(section), 수축(retraction) 및 삼각 일관성)을 검사하여,
  `TotalGlue::unglue`와 `GlueIndex::unglue_function`이 일반
  `Pi`/`Sigma`/`Path` 판단을 통해 리플레이되는 검사된 `Sigma`-그래프 증거를
  반환합니다. `GlueIndex::unglue_from_equivalence`는 `T → A`를 도출하기 전에
  특수화된 `GlueEquivalence`의 모든 필드(`forward`, `backward`, `fwd`, `bwd`,
  중첩된 `GlueHalfAdjoint` `proof`)를 엄격한 정의적 경로에 대해 검증합니다.
- **유한 부분 덮개(`GlueCover` / `PartialGlue`):** `GlueCover::introduce`는
  스코프 지정된 면을 덮는 유한 벽(wall) 시스템(전체 최대 8개 절, 절당 최대
  16개 리터럴)을 가진 전역 운반 타입과 기저를 검사하고, 정확한 벽 커버리지와
  비어 있지 않은 모든 벽 교차 영역에 걸친 파이버, 두 사상, 점에서의 쌍별
  겹침 일치를 검증하며, 리플레이 가능한 `GlueAgreement` 경로와 함께 전역
  사영(`project`), 단일 벽 제한(`restrict`), 구간 재색인(`reindex`),
  매개변수 추상화(`unglue_function`) 및 항 인스턴스화(`instantiate`)를
  지원합니다.

구간 표현식은 파이브레이션 우주(fibrant universe)의 일반 항이 아닙니다.
이 파생된 strict-Glue 규칙들은 유계 `Pi`/`Sigma`/`Path` 단편에서의 엄격
동형사상만 다루며, 일반적인 큐비컬 경로 바인더, 일반 `HComp` Kan 합성,
임의의 의존 동치, 또는 원시 `CoreTerm::Glue`나 VBC(Verum 바이트코드) 런타임
값에 대한 타입 지정 및 축약 규칙을 제공하지 않습니다.

명명된 항 `Transport(p, x)`는 `p : Path(Type(u), A, B)`와 `x : A`를
요구하며 `B` 타입의 항을 반환합니다. 이는 `p`가 `Refl(A)`로 정규화될 때만
`x`로 축약됩니다. 중립 경로(neutral path)는 명시적인 상태로 남습니다.
`i1`, `true`, `1`과 같은 지역 이름은 계산적 권한을 갖지 않습니다. 직렬화된
명명된 항은 `path` 및 `value` 필드를 가진 `Transport` 태그를 사용하며,
정규성(regularity) 인수를 가진 레거시 `Transp` 페이로드는 거부됩니다.

이 연산은 일반화된 큐비컬 `transp`를 구현하지 않습니다. 그 연산은
[Cubical Agda 수송 규칙](https://agda.readthedocs.io/en/latest/language/cubical.html#transport)에
설명된 대로 지정된 면 위에서의 타입 지정 구간과 상수성 판단을 요구합니다.
명명된 커널은 그러한 판단을 제공하지 않습니다. 이 반사성 규칙은 일반
항등 제거(identity elimination)에 속하며 Cubical Agda의 정의적 동등성으로
제시되어서는 안 됩니다.

`PathOver(M, p, x, y)`의 경우, 명명된 커널은 증거 `p : Path(B, a, b)`,
가족 `M : B → U`, 그리고 끝점 `x : M(a)`와 `y : M(b)`를 요구합니다.
경로 타입 어노테이션은 경로 증거를 대체할 수 없습니다.
`PathOver(M, Refl(a), x, y)`는 동차 경로 `Path(M(a), x, y)`로 축약됩니다.
그렇지 않은 중립 루프의 일치하는 끝점은 이 축약을 승인하지 않습니다. 이는
[합성 호모토피 타입 이론에 대한 큐비컬 접근법](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf)에
설명된 의존 경로의 반사적 경우입니다. 고차 귀납적 제거는 해당 경로-일관성
증거가 검사될 때까지 계속 거부됩니다. [현재 한계](/ko/docs/architecture/verification-pipeline#current-limitations)를
참고하십시오.

## Cubical Agda 목록 {#cubical-agda-inventory}

내보내진 `verification/external/agda/KernelSoundness.agda`는 구문을 설명하고
지원되는 규칙 이름과 생략된 항목을 나열합니다. Agda의 큐비컬 모드는 이
선언들을 검사할 수 있습니다. 이 아티팩트에는 Verum 검사기를 위한 수송,
합성 또는 접합(gluing)의 도출이 포함되어 있지 않습니다. 네이티브 검사기는
경계 증거가 필요한 곳에서 `HComp`와 `Glue`를 거부합니다. CLI 리플레이는
Lean, Coq 및 Isabelle을 실행합니다. [외부 증명기 검증](/ko/docs/architecture/external-prover-verification)

응용 분야:
- **몫 타입(Quotient type)**: `Q = A / R`을 HIT로 표현하고 보편 성질을
  증명한 뒤 계산적으로 사용합니다.
- **이펙트 인코딩**: 프로그램 단편 간의 동치로서의 자유 모나드와 이펙트
  핸들러.
- **수학 형식화**: "동치"와 "동등"이 갈라져서는 안 되는 군, 환, 범주.

## 증명 소거(Proof erasure) {#proof-erasure}

큐비컬 장치는 VBC(Verum 바이트코드) 코드 생성(`verum_compiler::phases::proof_erasure`)
중에 **소거**됩니다. 경로, 수송 및 HIT 경로 경우는 항등 / 통과(passthrough)
연산으로 컴파일됩니다. 코드는 최대 속도로 실행되며, 타입은 컴파일 타임
도구입니다.

## `Equiv<A, B>` {#equiv}

동치는 양방향 역함수와 완전한 HoTT 일관성 패키지가 짝을 이룬 함수
`A → B`입니다. 표준 라이브러리의 `core/math/hott.vr`은 이 타입을 다음과 같이
선언합니다.

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

이 레코드는 네 개의 별도 순수 함수 값을 저장합니다. `core.math.hott` 내부에서
`(e.forward)(a)`는 `e.forward`에 저장된 함수를 `a`에 적용합니다. 이를
가져오는 모듈은 이러한 비공개 필드를 읽을 수 없습니다. `proof` 필드는
준역원 증거 `IsEquiv<A, B>`를 담고 있습니다.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT coherence — the two ways of showing
                   f(g(f(a))) = f(a) agree */
};
```

`core.math.hott` 내부의 생성은 네 가지 함수와 증명 레코드를 모두 제공합니다.
필드 타입은 네 함수를 독립적으로 제공할 수 있도록 허용합니다.

## 큐비컬용 전술 {#tactics-for-cubical}

문법은 `tactic_name` 생성 규칙에 세 가지 큐비컬 전용 전술인 `cubical`,
`category_simp`, `category_law`와 하강 검증기 `descent_check`를 노출합니다.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical`은 `CubicalNorm`에 대한 `lhs == rhs` 동등성을 정규화하는 큐비컬
정규화기(`verum_smt::cubical_tactic`)로 디스패치되며, 이는 경로 축약(위의
8가지 규칙)과 `refl` / `ua(e)` / `sym(ua(e))`를 따른 수송 정규화를 다룹니다.
일반적인 HIT 경로-경우 일관성 검사와 `Glue` / `Unglue` 축약은
`verum_smt::cubical_tactic`에 구현되어 있지 않습니다(엄격한 파생 Glue
규칙은 `verum_kernel::total_glue`에 별도로 위치합니다).

라우팅에 대해서는 `verum_smt/src/cubical_tactic.rs`를 참고하십시오.

## 한계 {#limitations}

- 큐비컬 단편에서의 **결정 가능 동등성(Decidable equality)** 은 보편적이지
  않습니다. 일부 경로 목표에는 `by auto`가 아닌 증명 항이 필요합니다.
- **HIT 패턴 매칭**은 경로 생성자 분기에 대한 일관성 증명을 요구합니다 —
  컴파일러는 의무가 구문적일 때 이를 방출하며, 그렇지 않으면 사용자에게
  요청합니다.
- **성능**: 몫 타입이 많이 사용된 코드에서는 큐비컬 축약이 컴파일 타임에
  큰 비용이 들 수 있습니다. 캐싱이 이를 완화합니다.
- **배포된 표준 라이브러리 표면이 `Unit`을 보고합니다.** 위의 선언들은
  직접 작성할 때는 작동합니다 — 로컬 `type MyPath<A>(a, b) is @builtin_path;`와
  해당 `@builtin_refl` 생성자는 컴파일되고 실행됩니다. 하지만 아카이브된
  선언을 호출하면 작동하지 않습니다: `mount core.math.hott.{refl}; let x: Int = refl(7);`은
  `expected 'Int', found 'Unit'`을 반환하므로, 아카이브가 `refl`의 선언된
  반환 타입을 보존하지 않았습니다. 이 페이지의 나머지 모든 요소 — 공리,
  정규화기, 하위 연산 — 는 존재하며 검사됩니다.

## 사용 시기 {#when-to-use}

- 대수적 구조(군, 모노이드, 환)의 형식화.
- 실제로 계산되어야 하는 몫 타입.
- 재작성 규칙으로 사용하고자 하는 이펙트 / 프로그램 동치.
- 연구 — 해당 도메인에서의 HoTT 응용.

대부분의 Verum 코드(CRUD, 프로토콜, 시스템 로직)에서는 정제 타입과 의존
타입만으로 충분합니다. 큐비컬은 필요할 때 사용할 수 있습니다.

## 참고 {#see-also}

- **[의존 타입](/ko/docs/language/dependent-types)** — 표면 수준에서의 Σ, Π,
  경로 및 이들이 언어의 나머지 부분과 맞물리는 방식.
- **[증명](/ko/docs/verification/proofs)** — 전술 DSL과 모든 큐비컬 증명
  항을 재검사하는 커널의 역할.
- **[프레임워크 공리](/ko/docs/verification/framework-axioms)** — 기계화가
  범위 밖인 외부 HoTT 인접 결과(Lurie HTT ∞-토포스, Baez–Dolan 일관성,
  Schreiber DCCT 초응집성) 공준화.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — 큐비컬
  전술 디스패치.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)** — 지원되는
  경로 규칙과 네이티브 증명 승인의 경계.
