---
sidebar_position: 4
title: 신뢰 커널
description: "Verum 문서: 신뢰 커널."
locale: "ko"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/ko/docs/verification/trusted-kernel"
---

# 신뢰 커널 {#the-trusted-kernel}

Verum은 동일한 크레이트 내에 소형 증명 항(proof-term) 검사기와 더 넓은
검증 인프라를 갖추고 있습니다. 이 페이지에서는 최소 인증서 계산 체계와
그 주변의 감사 메커니즘을 설명합니다. 수락된 인증서는 해당 진입점이 검사한
형식적 판단(formal judgment)을 확립하며, 이는 그 구현 및 실행 환경에
의존합니다.

| 영역 | 역할 |
|---|---|
| `proof_checker` | 닫힌 의존 타입 및 일반 귀납(ordinary-induction) 인증서의 직접 검사 |
| `proof_checker_nbe` | 동일한 프래그먼트에 대한 대안적 변환 및 검사 알고리즘 |
| `kernel_v0` 및 `KernelRuleId` | 부트스트랩 기술서, 규칙 매니페스트 및 선언된 메타이론 요구사항 |

[아키텍처 경계](../architecture/trusted-kernel.md)는 이들을 더 넓은
`CoreTerm` 계산 체계 및 SMT 증명(attestation)과 구분합니다.
[지식 시스템 프로필](./knowledge-systems.md)은 Noesis에서의 재현 가능한
수용 및 사용을 설명합니다.

---

## 빠른 시작 {#quick-start}

증명 의무 파이프라인을 통해 유계 중간값 보조정리와 이에 대응하는 실행 가능한 함수를 실행하십시오:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. 왜 LCF인가, 그리고 왜 이토록 작은가 {#1-why-lcf-and-why-so-small}

증명 항 경로는 LCF 스타일 시스템과 현대의 증명 보조기에서도 핵심이 되는
소형 신뢰 검사기(small-trusted-checker) 원칙을 따릅니다. 증명 구성은
복잡할 수 있지만, 수락 여부는 명시적인 검사 규칙에 의해 결정됩니다.

1. 고정된 계산 체계가 항, 판단 및 변환 규칙을 명세합니다.
2. 택틱(tactic)이나 다른 생성기가 해당 계산 체계의 항을 제안합니다.
3. 검사기는 주장된 전체 타입에 대해 각 항을 검증합니다.

조건부 논증은 정밀합니다. 즉, 이러한 검사 규칙이 건전하고 그 구현 및 실행이
이를 보존한다면, 수락된 항은 명시된 가정 아래 형식적 판단을 확립합니다. 이
논증은 소스 변환을 인증하거나 솔버 증인(witness)을 네이티브 유도로 대체하지는
않습니다. 더 넓은 SMT 및 레지스트리 경로에는 [커널 경계 참조](../architecture/trusted-kernel.md)에
설명된 추가 신뢰 의존성이 있습니다.

최소 검사기는 의도적으로 더 넓은 컴파일러보다 작은 언어를 지원합니다. 이로써
계약을 검토하기가 더 쉬워지지만, 다른 증명 보조기에 비해 크기나 건전성 면에서
우위를 점한다는 것을 입증하는 것은 아닙니다. 정제, 입방, 양상(modal) 및
SMT 공리 항은 단순히 구현체가 `verum_kernel` 크레이트를 공유한다고 해서
허용 가능해지지 않습니다.

---

## 2. 레이어 A — `kernel_v0` (Verum 측 부트스트랩, 10개 규칙) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0`은 신뢰 기반 검사기의 **Verum 언어** 미러입니다.
`core/verify/kernel_v0/`에 위치하며 다음을 포함합니다:

- 표준 10개 규칙 매니페스트(`rules/` 아래 규칙당 하나의 `.vr` 파일).
- `lemmas/` 아래의 건전성 보조정리(파생된 구조적 보조정리당 하나의 파일:
  `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- `judgment.vr` 내의 규칙별 판단 형식(`context.vr` 및 `core_term.vr`과 함께
  최상위에 위치).

열 개의 규칙은 다음과 같습니다:

| 파일 | 규칙 | 역할 |
|------|------|--------------|
| `rules/k_var.vr` | `K-Var` | 변수 조회 `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | 우주 형성 `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Π-타입 형성 `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | λ-추상화 도입 |
| `rules/k_app_elim.vr` | `K-App-Elim` | 적용 제거 |
| `rules/k_sub.vr` | `K-Sub` | 우주 누적성(Universe cumulativity) |
| `rules/k_beta.vr` | `K-Beta` | β-변환 `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-동치 `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | 엄격 양의성(Strict positivity, Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | 프레임워크 공리 허용 |

소스 모델은 `core_term`을 통해 원시 대상 언어(object-language) 항을 노출합니다.
`judgment` 모듈은 `Derivation`의 비공개 페이로드를 소유합니다. 규칙 함수는
결과를 구성하기 전에 전제의 컨텍스트와 타입을 검사합니다. 항이 타입인 유도에
대해 `extend_context`를 사용합니다. 변수 조회는 저장된 바인더 타입을 현재
컨텍스트로 리프팅(lifting)합니다. 우주 도입은 다음 우주 레벨이 `Int.MAX`를
초과하면 `None`을 반환합니다. 적용은 공역(codomain)의 바인더를 인수로
치환하고 표현할 수 없는 인덱스를 거부합니다. 변환은 원래 유도가 전달하는 타입에
대해 방향성 있는 증인 단계를 리플레이합니다.

`term_of`와 `type_of`는 선택적(optional) 값을 반환합니다. 양의성 증인은
생성자 선언을 기술하며 항도 타입도 가지지 않습니다. 전방 공리(forward axiom)는
선언된 타입을 가지며 봉인된(sealed), 컨텍스트에 결합된 권한 부여를 요구합니다.
소스 라이브러리에는 그러한 권한 부여를 위한 공개 발급자가 없습니다. 네이티브
증명 검사기와 매니페스트 감사는 이러한 소스 모듈을 타입 검사하는 것과는 별개의
증거를 제공합니다.

감사 게이트 `verum audit --kernel-v0-roster`는 매니페스트를 순회하며 모든
규칙에 해당하는 `.vr` 파일이 있는지 확인합니다. 매니페스트와 파일시스템 간의
불일치는 빌드 실패로 이어집니다.

`kernel_v0`은 호스트 구현 언어가 아니라 의도적으로 Verum 소스로 작성되었습니다.
`core/verify/kernel_v0/` 아래에 작성된 매니페스트는
[차분 커널 게이트](./two-kernel-architecture.md)의 매니페스트 기반 래퍼 슬롯인
`KernelV0Kernel`에서 소비됩니다. 이 슬롯은 구조적 타입 검사, 매니페스트 감사
무결성(audit-cleanness), 메타 건전성 풋프린트 및 규칙별 엄격 내장 함수 디스패치를
고정합니다. 향후 리비전에서는 Verum 매니페스트 자체를 자체 호스팅 검사기로
추가 컴파일할 수 있습니다.

---

## 3. 레이어 B — `proof_checker` (신뢰 기반) {#3-layer-b-proofchecker-the-trusted-base}

신뢰 기반은 `proof_checker` 모듈에 위치하며 확장된 구성의 계산 체계(Calculus of
Constructions)를 구현합니다: 우주 다형적(universe-polymorphic) 레벨 표현식을
갖춘 의존 함수(Π), 의존 쌍(Σ), 내포적 항등 타입(intensional identity type, Id),
1차 귀납 타입 및 투명한 지역 정의(transparent local definition).

검사 규칙은 다음과 같습니다:

| # | 규칙 | 시그니처 (비형식적) |
|---|------|---------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | 인덱스 도메인과 생성자 필드가 올바른 형식임; 필드는 선언된 우주 내에 있음; 재귀 및 결과 인덱스는 인덱스 텔레스코프에 대해 검사됨 |
| 15 | T-Construct | 생성자가 완전한 선언에 속함; 그 인수는 의존 필드에 대해 검사되고 결과 인덱스를 결정함 |
| 16 | T-Induct | 모티브(motive)가 모든 인덱스와 인덱싱된 값에 걸쳐 있음; 모든 분기는 재귀적으로 인덱싱된 가설을 포함하여 생성된 텔레스코프에 대해 검사됨 |
| 17 | T-Let | 값을 검사한 다음, 스코프 내에 해당 투명한 정의를 두고 본문을 검사함 |

정의적 동등성(Definitional equality, T-Conv)은 `α + β + η + level-eq + ι`를
검사하며, 여기서 `ι`는 경로 귀납(path induction)의 β-규칙 `J(_, h, refl) → h`와
β-투영 `fst(a, _) → a` / `snd(_, b) → b`입니다. 일반 귀납은 생성자에서 축약되며,
선언된 재귀 필드에만 재귀 호출을 삽입합니다. 지역 정의는 포획 안전한 치환
(capture-safe substitution)을 통해 펼쳐집니다. 의존 쌍 η는 검사된 공통 타입에서
`(fst(p), snd(p))`를 `p`와 동일시하지만, 서로 바뀌거나 중복된 구성 요소는
동일시하지 않습니다.

`Term` 언어는 다음 배리언트를 포함합니다:

| 배리언트 | 보유 데이터 | 역할 |
|---|---|---|
| `Var(i)` | 드 브루인 인덱스 `i` | 바인딩된 변수 조회 |
| `Universe(l)` | 레벨 표현식 `l` | 우주; `Universe(succ l)`에 속함 |
| `Pi(A, B)` | 정의역 + 공역 | 의존 함수 타입 `Π x:A. B` |
| `Lam(A, b)` | 타입 주석이 달린 본문 | 타입이 지정된 λ-추상화 |
| `App(f, x)` | 함수 + 인수 | 적용 |
| `Sigma(A, B)` | 정의역 + 공역 | 의존 쌍 타입 `Σ x:A. B` |
| `Pair(a, b)` | 두 구성 요소 | 쌍 생성자 `(a, b)` |
| `Fst(p)` | 쌍 | 첫 번째 투영 |
| `Snd(p)` | 쌍 | 두 번째 투영 |
| `Id { ty, lhs, rhs }` | 캐리어 + 끝점 | 항등 타입 `Id(A, a, b)` |
| `Refl(value)` | 값 | 반사성(reflexivity) 증명 `refl a` |
| `J { motive, base, scrutinee }` | 술어 + 기저 사례 + 경로 | 끝점 의존 등식 수송(endpoint-dependent equality transport) |
| `IdElim { motive, base, scrutinee }` | 경로 의존 모티브 + 기저 사례 + 경로 | 기저 항등 귀납(`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | 완전한 선언 및 인덱스 텔레스코프 | 인덱싱된 데이터 타입 식별 |
| `Construct { data, constructor, args }` | 선언 + 생성자 인덱스 + 필드 | 소유된 생성자 적용 |
| `Induct { scrutinee, motive, cases }` | 값 + 결과 패밀리 + 분기 | 일반 의존 귀납 |
| `Let { value, body }` | 검사된 값 + 인덱스 0을 바인딩하는 본문 | 투명한 지역 정의 |

데이터 타입 식별에는 이름뿐만 아니라 완전한 선언이 포함됩니다.
생성자 필드는 `Value(type)`, `Dependent(type)`, `Recursive` 또는
`RecursiveAt(indices)`입니다.
`Value` 타입은 주변 컨텍스트를 사용하며, `Dependent` 타입은 앞선 각 필드에 대해
하나의 바인더를 추가로 보고 가장 최근 필드를 인덱스 0으로 둡니다.
`Recursive`는 동일한 비인덱싱 선언을 나타내며, `RecursiveAt`은 앞선 필드
컨텍스트의 인덱스에 둘러싸는 패밀리를 적용합니다. 각 생성자는 또한 모든 필드의
컨텍스트에서 결과 인덱스를 제공합니다. 인덱스 도메인은 이전 인덱스에 의존할 수
있습니다. 생성(Construction)은 각 인수를 검사하고 해당 인덱스로부터 결과를
도출하며, 주장된 결과 인덱스를 신뢰하지 않습니다. 모든 필드 타입은 선언의 우주
내에서 올바른 형식(well formed)이어야 합니다. 분기(branch)는 선언 순서대로 각
필드를 바인딩하며, 필드가 재귀적일 때는 그 직후에 귀납 가설을 바인딩합니다.
이후의 의존 필드는 삽입된 가설이 아니라 필드 값을 참조합니다. 이 표현은 구성에
의해 양의성을 검사하며 전방 이름 별칭(forward-name alias)을 허용하지 않습니다.

투명한 지역 정의는 검사된 타입을 유지합니다. 정의를 재사용할 때는 본문을 고려하기
전에 해당 타입과의 변환을 검사합니다. 예상되는 의존 쌍 패밀리는 여전히 원래
도입의 검사를 요구할 수 있습니다. 치환 검사기는 비순환 정의와 그 타입을 원래
바인더 프레임 내에서 공유 상태로 유지합니다. 약두부 축약(Weak-head reduction)은
값이 필요할 때만 정의를 펼치며, 변환은 각 추가 텔레스코프 바인더를 추적합니다.
이는 어휘적 스코프와 기존 축약 예산을 유지하면서 전체 증명 라이브러리를 모든
사용처로 확장하는 것을 방지합니다. 정규화 검사기는 참조된 환경 슬롯만 포획하여
지역 텔레스코프 바인더를 보존합니다. 람다 추론은 각 정의역을 순서대로 검사하고
최종 의존 시그니처를 한 번 정규화하여 각 주변 바인더에서의 반복적인 정규화를
피합니다.

네이티브 허용(admission)은 물리적 JSON 중첩과 별도로 입력 크기, 논리 노드 및
바인더 깊이를 제한합니다. 격리된 워커는 또한 CPU 및 실제 경과 시간(wall-clock)
예산과 메모리 종료 임계값을 강제합니다. 리소스 예산을 초과하면 수락된 증명이나
반례가 아니라 불확실한 거부(inconclusive refusal)로 처리됩니다.

### 3.0 우주 다형성 — 레벨 표현식 {#3-0-universe-polymorphism-level-expressions}

우주는 평면적인 32비트 사다리가 아닙니다. 캐리어는 우주 다형적 스키마를 지원하는
구조화된 `Level` 표현식입니다. 레벨은 다음 형식을 가집니다:

- **`Concrete(n)`** — 임의의 자연수 `n`에 대한 닫힌 레벨 `Type@n`.
- **`Var(u)`** — 다형적 스키마에서 사용되는 레벨 변수 `Type@u`.
- **`Succ(l)`** — 후자(successor) `l + 1`.
- **`Max(a, b)`** — 두 레벨의 이음(join) `max(a, b)`.
- **`Offset(l, n)`** — 단위당 하나의 후자 노드를 할당하는 대신 간결하게 저장되는
  정확한 덧셈 `l + n`.

레벨에 대한 동등성은 후자와 최댓값의 대수적 정규화를 사용합니다.
값이 구체적 캐리어에 들어맞는 닫힌 표현식은 `Concrete` 레벨로 축약될 수
있습니다. 해당 캐리어를 초과하는 후자는 정확한 기호 구조를 유지해야 합니다.
가장 큰 구체적 레벨로 포화(saturate)시키면 서로 다른 우주를 동일시하게 됩니다.
직접 검사기와 NbE 검사기는 이 레벨 대수를 공유하므로, 둘 사이의 비교만으로는
그 안에 있는 모든 결함을 탐지할 수 없습니다. 독립적인 Lean 참조 검사기 역시
간결한 `Offset` 표현식을 디코딩하고 정규화합니다. 그 리플레이 제어는 크고 중첩된
시프트, 공통 접두사 인수분해, 구체적 오버플로 및 변경된 레벨 경계를 포괄합니다.
두 와이어 디코더 모두 범위를 벗어난 정수 필드와 모호한 생성자 객체를 거부합니다.
간결한 표현은 수치 시프트에 비례하는 작업을 피하며, 동등성은 기호적으로 다른
표현식에 대해 보수적으로 유지됩니다.

구체적 우주 추론은 유계(bounded) API로 표현할 수 없는 후자를 여전히 거부할 수
있습니다. 정확한 기호 정규화가 임의의 큰 레벨에 대한 완전성을 확립하거나 리소스
제한을 제거하지는 않습니다. 디코더는 레거시 수치 레벨과 지원되는 구조화된 형식을
수용합니다. `Offset`을 구현하지 않은 소비자는 해당 생성자를 거부해야 하며, 이를
포화된 구체적 레벨로 재해석해서는 안 됩니다. 검사기 및 인증서 형식 식별자는
검증 프로필에 속합니다.

다형적 스키마 `λ(A : Type@u). λ(x : A). x`는 모든 레벨 변수 `u`에 대해
`Π(A : Type@u). Π(_ : A). A`로 타입 검사되며, 커널은 `u`를 인스턴스화할 필요가
전혀 없습니다.

최대로 포화된 `Concrete(MAX)`에는 표현 가능한 구체적 후자가 없으므로,
`Universe(Concrete(MAX))`는 `Universe(Concrete(0))`으로 래핑(wrapping)되는 대신
`UniverseOverflow`로 거부되어 엄격한 우주 계층화를 보존합니다.

커널은 양방향 API를 노출합니다. `infer`는 컨텍스트에서 항의 타입을 합성하고,
`check`는 항이 주어진 타입을 가지는지 검증합니다. 이 둘은 함께 17개 규칙의 전체
타입 검사 규율을 구현합니다.

### 3.1 이 레이어가 수행하지 않는 작업 {#3-1-what-this-layer-does-not-do}

의도적인 범위 제한입니다. 신뢰 기반은 다음 작업을 수행하지 **않습니다**:

- 정제 타입(`Int { p }`)에 대한 타입 검사(SMT가 필요하므로 신뢰 기반이 아닌
  더 넓은 인프라에서 처리됩니다).
- 구현된 변환 규칙을 넘어서는 임의의 명제나 동등성 판정.
- 입방 프리미티브(HComp / Transp / Glue)에 대한 타입 검사 — 이들은 더 넓은
  커널의 규칙 집합을 통해 신뢰 기반 위에 계층화됩니다.
- `@framework`로 인용된 공리의 검사(이들은 적용 그래프 감사가 처리하는 리프
  노드입니다).
- 상호 재귀 데이터 타입, 그리고 중첩되거나 함수 값을 가지는 재귀 필드.
  길이로 인덱싱된 벡터를 포함한 1차 데이터 타입과 인덱싱된 패밀리는 직접
  지원됩니다.
  `kernel_v0` 공리는 `proof_checker::Term`을 확장하지 않습니다.

이러한 절충은 의도적인 것입니다. 더 넓은 커널은 더 많은 프로그램을 직접 허용하지만,
더 좁은 커널은 *검토자가 감사해야 하는 표면*을 더 작게 만듭니다. Verum은
Π / Σ / Id와 1차 구조적 귀납을 포함함으로써 이 균형을 맞춥니다. 입방 연산,
정제 및 더 풍부한 데이터 타입 시그니처는 이 이식 가능한 인증서 프래그먼트와
분리되어 유지됩니다. 규칙 매니페스트나 감사 레이블 모두 누락된 증거를 제공하지는
않습니다.

### 3.1a 신뢰 기반에서의 파생 구성 {#3-1a-derived-constructions-in-the-trusted-base}

Π / Σ / Id를 모두 커널에서 검사할 수 있으므로, 추가 규칙을 더하지 않고도 다음
구성들을 파생할 수 있습니다:

- 비의존 Σ인 `Σ x:A. B`로서의 **논리곱(Conjunction)**
- 의존 Σ인 `Σ x:A. P x`로서의 **존재 양화사(Existential)**
- 등식의 **대칭성(Symmetry)**: `p : Id(A, a, b)`가 주어졌을 때
  `J(λx. Id(A, x, a), refl_a, p)`는 타입 `Id(A, b, a)`를 가집니다
- 중첩된 `J`로서의 **추이성(Transitivity)**
- 경로를 따른 **수송(Transport)**: `J(λx. P x, h, p)`는 `h : P a`를 타입
  `P b`의 값으로 옮깁니다
- `f`의 **합동성(Congruence)**: 모티브 `λx. Id(B, f(a), f(x))`가
  `refl_(f(a))`에서의 `J`에 의해 해제됩니다

사용자가 이러한 파생 구성을 명명하면 커널이 이를 검사합니다. 신뢰 기반이 이를
구문적으로 인식할 필요는 없습니다.

함수 외연성(Function extensionality)은 별도로 명시적으로 선택되는 기반입니다.
[`verum-native-funext/1` 프로필](/ko/docs/tooling/native-proof-replay#function-extensionality)은
의존 함수의 등식을 구성하기 전에 보편적 점별(pointwise) 증명을 검사합니다.
기본 내포적(intensional) 프로필과 `Certificate::verify`는 해당 추가 규칙을
거부합니다. 그 증명 항은 불투명(opaque)하게 유지되며, 등식 반사(equality reflection)나
증명 무관성(proof irrelevance)을 도입하지 않습니다.

### 3.2 이 레이어에서의 `Certificate` 수명 주기 {#3-2-the-certificate-lifecycle-at-this-layer}

`Certificate`는 신뢰 기반이 소비하는 구조화된 증인입니다. 즉, `term`이 증명
항이고 `claimed_type`이 그 항이 거주한다고 주장되는 타입인 쌍 `(term, claimed_type)`입니다.

`verum check-proof file.vproof`는 닫힌 JSON 인증서에 대해 `Certificate::verify`를
호출합니다. 그 `metadata`는 진단용이며 추가 공리의 출처가 아닙니다.
`verum audit --proof-term-library`는 거부 대조군을 포함하여 체크인된 인증서
컬렉션을 실행합니다.

소스 정교화(elaboration)는 더 좁은 인터페이스입니다. `from_theorem_decl`은
제네릭/값 매개변수와 `requires` 절을 거부하며, `from_fn_decl`과 `from_refined_type`은
해당 소스 형식을 거부합니다. 이는 충실한 AST 변환을 주장하지 않으면서도 명시적인
형식 목표 구성과 증명 항 검사를 사용할 수 있게 합니다. [소스-목표 경계](./knowledge-systems.md#source-to-goal-boundary)를
참조하십시오.

`verum audit --kernel-recheck`는 다른 경로입니다. 이는 프로젝트 모듈을 스캔하고
선택된 정제, 우주 및 일관성 검사를 위해 더 넓은 `KernelRecheck` 파사드를 호출합니다.
이는 해당 모듈들의 모든 정리가 이 최소 계산 체계로 변환되었다는 주장이 아닙니다.
건너뛴 파일과 각 보고서에 명시된 실제 검사기를 확인하십시오.

---

## 4. 레이어 C — `KernelRuleId` 감사 레지스트리 (7개 규칙) {#4-layer-c-kernelruleid-audit-registry-7-rules}

세 번째 레이어는 검사기가 *아니라*, 메타 건전성 풋프린트 열거를 위한
**감사 레지스트리**입니다. `zfc_self_recognition` 모듈에 위치합니다. 일곱 개의
표준 규칙은 명시적인 ZFC + 도달 불가능 기수(inaccessible) 분해를 가집니다:

| 태그 | 목적 |
|---|---|
| `K-Refine` | 깊이 엄격(depth-strict) 분류 공리 |
| `K-Univ` | 우주 일관성 |
| `K-Pos` | 엄격 양의성 (Berardi 1998) |
| `K-Norm` | 강정규화(strong normalisation) |
| `K-FwAx` | 프레임워크 공리 허용 (Prop 전용) |
| `K-Adj-Unit` | α ⊣ ε 단위 항등식 (Diakrisis 108.T) |
| `K-Adj-Counit` | α ⊣ ε 여단위(counit) 항등식 |

각 규칙의 `required_meta_theory()`는 해당 규칙이 의존하는 선언된 ZFC
공리(`ZfcAxiom::full_list()`의 9개 중)와 도달 불가능 기수(`InaccessibleLevel = { Kappa1, Kappa2 }` 중)를
반환합니다:

| 규칙 | ZFC 공리 | 도달 불가능 기수 | 인용 |
|------|-----------|---------------|----------|
| K-Refine | 분리(Separation), 치환(Replacement), 정칙(Foundation) | — | 분류 공리에 대한 깊이 계층화 (Yanofsky 2003) |
| K-Univ | 치환(Replacement), 짝(Pairing), 합집합(Union), 멱집합(PowerSet) | κ_1 + κ_2 | Grothendieck-우주 모델: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (∞-범주 분류자의 호스트) |
| K-Pos | 정칙(Foundation), 분리(Separation) | — | Berardi 1998: 비양성 재귀 ⇒ ⊥; 차단 증명은 ∈-귀납법(정칙 공리)을 사용 |
| K-Norm | 정칙(Foundation), 치환(Replacement), 분리(Separation) | κ_1 | Huber 2019 + K-FwAx 부가 조건; 초한 SN 모델은 U_κ_1에 존재 |
| K-FwAx | 짝(Pairing), 합집합(Union), 분리(Separation) | — | Prop 전용 허용; 짝+합집합은 공리 집합을 구성하고, 분리는 본문 타입을 게이팅 |
| K-Adj-Unit | 치환(Replacement), 짝(Pairing), 합집합(Union) | κ_1 | α ⊣ ε 단위 (Diakrisis 108.T); U_κ_1에서 모델링된 (∞,1)-범주적 수반(adjunction) |
| K-Adj-Counit | 치환(Replacement), 짝(Pairing), 합집합(Union) | κ_1 | α ⊣ ε 여단위 (Diakrisis 108.T); Unit과 동일한 수반 형태 |

일곱 개 규칙 전체의 합집합을 취하면, 커널은 **9개 ZFC 공리 중 6개**(짝, 합집합,
분리, 치환, 정칙, 멱집합)와 **2개의 강 도달 불가능 기수**(κ_1 및 κ_2)에
도달합니다. 외연성(Extensionality), 무한(Infinity) 및 선택(Choice) 공리는
현재의 어떤 커널 규칙에서도 사용되지 않습니다. 따라서 일곱 개 규칙의 합집합은
표준 “ZFC + 2개 도달 불가능 기수” 기반의 진부분집합(strict subset)이며, 이것이
메타 건전성 판정([§4.1](#4-1-the-kernel-meta-soundness-predicate) 참조)이 성립할
수 있게 하는 근거입니다.

### 4.1 커널 메타 건전성 술어 {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition`은 모든 커널 규칙의 `required_meta_theory()`를 순회하고
각 요구사항이 ZFC + 2개 도달 불가능 기수에 의해 **상한이 정해지는지(bounded by)**
(등식이 아닌 집합 포함 관계) 확인하는 `kernel_meta_soundness_holds()` 술어를
노출합니다. 전체 9개 공리 + 2개 도달 불가능 기수 기반은 커널이 약속하는
여유분(headroom)이며, 실제 6개 공리 + 2개 도달 불가능 기수 풋프린트가 감사
누산기가 보고하는 내용입니다.

이는 선언된 요구사항 테이블에 대한 정책 검사입니다. 해당 테이블로부터 정규화,
무모순성 또는 의미론적 건전성을 도출하지는 않습니다. 구현은 이를
[반사 타워](./reflection-tower.md)의 `REF^0` 단계에 대한 기본 감사 조건으로
사용합니다. [MSFS 정리 9.6 / 8.2 / 5.1](./reflection-tower.md) 레이어는 이를
상위 단계로 확장합니다.

---

## 5. 다중 커널 차분 레이어 {#5-the-multi-kernel-differential-layer}

레이어 B에는 `proof_checker_nbe`의 대안 알고리즘과 `KernelV0Kernel`의 매니페스트 기반
래퍼가 있습니다. 후자는 먼저 `Certificate::verify`를 호출한 다음 부트스트랩 선언과
정책을 검사합니다. 따라서 직접 검사기의 항 판정을 공유하며, 치환이나 변환의
독립적인 제3의 구현체가 아닙니다. 직접 구현체와 NbE 구현체 또한 `Term`, `Level` 및
오류 표현을 공유하므로, 독립성은 알고리즘적이며 명시된 범위를 가집니다.

차분 레이어는 [3-커널 아키텍처](./two-kernel-architecture.md)에 자세히
문서화되어 있습니다. 요약하면 다음과 같습니다:

- `verum audit --differential-kernel` — 세 커널 모두를 통해 표준 인증서
  배터리(`CanonicalCert::accept` / `CanonicalCert::reject` 항목으로 구성된
  `verum_kernel::canonical_battery::canonical_battery()`)를 실행합니다.
- `verum audit --differential-kernel-fuzz` — 퍼즈 시드 목록(표준 배터리의
  수락 경로 인증서 + K-콤비네이터 심층 시드;
  `verum_kernel::differential_fuzz::seed_certificates` 참조)에 대해 반복당
  1~3개의 변이를 연쇄적으로 적용하고, 탐욕적(greedy) 1-요소 제거를 통해 모든
  불일치를 최소 실패 사례로 자동 축소하며, 변이별/시드별/연쇄 길이별 커버리지
  계측을 표출합니다. [속성 퍼징](../architecture/property-fuzz.md)을 참조하십시오.
- `verum audit --differential-lean-checker` — Rust 커널과 Lean ReferenceChecker
  실행 파일을 통해 동일한 표준 배터리를 실행하며, 판정별 일치를 단언합니다.
- *합성 항상 수락(synthetic always-accept)* 슬롯이 활성 핀으로 등록됩니다.
  합성 슬롯은 거부된 인증서에서 실제 커널들과 의견이 *달라야* 하므로, 차분
  검사가 공허하지 않음(non-vacuous)을 보장합니다.

일치는 테스트된 프래그먼트에 대한 유용한 회귀 증거입니다. 그러나 공유 결함을
배제하거나 모든 입력에 대한 완전성을 확립하지는 않습니다.

---

## 6. 커널 레지스트리 패턴 {#6-the-kernel-registry-pattern}

세 개의 규칙 레이어 + 차분 레이어 + 향후의 Verum 자체 호스팅 커널은
**커널 레지스트리**(`kernel_registry` 모듈)를 통해 협력합니다. 레지스트리는
균일한 `KernelChecker` 트레이트(`name()` + `description()` +
`verify(cert) -> Result<(), CheckError>`)를 노출하여, 감사 파이프라인이
각각이 무엇인지 신경 쓰지 않고 등록된 모든 커널에 질의할 수 있도록 합니다.

커널별 판정은 `Result<(), CheckError>`(수락 = `Ok`, 거부 = 타입이 지정된
`CheckError`를 포함한 `Err`)입니다. 차분 게이트는
`KernelRegistry::verify_all(cert)`를 호출하며, 이는
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`를
반환합니다. 여기서 `AgreementVerdict`는 네 가지 배리언트를 가집니다:
`Unanimous`(모든 커널 수락), `UnanimousReject`(모든 커널 거부),
`Disagreement { accepting, rejecting }`(커널 간 의견 불일치), 또는
`Incomplete`(완전한 만장일치 결정 없음).
불일치는 조사의 신호입니다. 이는 구현 버그, 정책 불일치 또는 서로 다른 완료
제한을 드러낼 수 있으며, 보고서는 모든 비수락을 거짓으로 병합하지 않고 그 이유를
보존해야 합니다.

따라서 새로운 커널을 추가하는 것은 가산적(additive)입니다. 예를 들어 Verum 자체
호스팅 커널을 실행할 수 있게 될 때 감사 파이프라인을 변경할 필요가 없으며,
레지스트리 등록만 변경하면 됩니다.

---

## 7. 프레임워크 공리 레이어 {#7-the-framework-axiom-layer}

프레임워크 공리 선언은 가정을 출처와 연결합니다. `verum audit --framework-axioms`
명령은 프로젝트 선언을 스캔하고 프레임워크 귀속(attribution)을 보고합니다. 그
커버리지는 스캔된 입력에 국한되며, 완전한 전이적 의존성 커버리지는 별도로
확인해야 합니다.

인용은 다른 코퍼스의 정리를 식별할 수 있지만, 그 자체로 해당 정리의 형식적
증명이나 Verum의 계산 체계로의 해석을 제공하지는 않습니다. 소비자는 인용과
증거 종류를 모두 유지해야 합니다. 최소 인증서 언어에는 프레임워크 공리 생성자가
없으므로, 가정은 형식적 진술에 명시적으로 포함되거나 다른 프로필을 사용해야 합니다.

---

## 8. 코드 생성 증명(attestation) 레이어 {#8-the-codegen-attestation-layer}

소스 수준 프로그램에 대한 증명과 컴파일된 바이너리가 동일한 동작을 보존한다는
증명은 서로 다른 의무입니다.
`codegen_attestation`은 컴파일러 패스와 선언된 시뮬레이션 불변식을 기록합니다.
그 `DischargeStatus`는 구조적 증명, 프레임워크 귀속, 명명된 미결 의무 및 증명
없음을 구분합니다.

CompCert나 Vellvm에 대한 참조는 Verum의 구현에 대해 그들의 결과를 인스턴스화하지
않습니다. 완성된 보존 주장에는 실제 소스/타겟 의미론, 구현된 변환, 그리고 이들을
연결하는 검사된 시뮬레이션 정리가 필요합니다. 감사 정책은 인용된 상태를 수락할
수 있지만, 지식 시스템 소비자는 이를 로컬에서 리플레이된 증명과 별개로 유지해야
합니다.

---

## 9. 신뢰 위임 요약 {#9-the-trust-delegation-summary}

닫힌 최소 인증서는 구현된 계산 체계, 그 디코더 및 실행 환경에 대해 검사됩니다.
또한 그 형식적 진술은 의도한 주장과 일치해야 합니다. 이것이 바로 해당 특정 경로의
의존성입니다. MSFS 분류 결과와 프레임워크 서지는 단순히 크레이트의 다른 곳에
나타난다는 이유만으로 추가 증명 전제가 되지 않습니다.

더 넓은 검증 경로는 각자의 등록된 가정과 솔버/변환 의존성을 유지합니다. 요구되는
것은 모든 경로가 공유하는 보편적인 “검증됨(verified)” 레이블이 아니라 명시적인
출처(provenance)입니다. 해당하는 영수증 계약은
[Noesis 통합 프로필](./knowledge-systems.md)을 참조하십시오.

---

## 10. 상호 참조 {#10-cross-references}

- [3-커널 아키텍처](./two-kernel-architecture.md) — `proof_checker_nbe`에 대해
  레이어 B를 실행하는 차분 레이어.
- [반사 타워](./reflection-tower.md) — 레이어 C 위의 MSFS 기반 메타 건전성
  레이어.
- [프레임워크 공리](./framework-axioms.md) — 인용 목록.
- [건전성 게이트](./soundness-gates.md) — 모든 감사 게이트의 술어 수준
  형식화.
- [감사 프로토콜](../architecture-types/audit-protocol.md) — 전체 52개
  게이트 감사 카탈로그(`--no-coord` 및 `--docker` 수정자 포함;
  `AuditGateRegistry::with_builtin_gates`에 등록된 28개의 내장 `AuditGate`
  트레이트 구현).
- [아키텍처 → 신뢰 커널](../architecture/trusted-kernel.md) — 구별되는 계산
  체계, 솔버 및 가정 경계.
- [아키텍처 → SMT 통합](../architecture/smt-integration.md) — 백엔드 교체를
  위한 통합 지점.
