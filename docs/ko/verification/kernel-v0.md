---
sidebar_position: 6
title: "kernel_v0 — Verum의 부트스트랩 메타 이론"
description: "Verum 측 부트스트랩 규칙 기술, 매니페스트, 그리고 감사 정책과 실행 가능한 자체 호스팅 검사기 사이의 경계를 다룹니다."
slug: "/ko/docs/verification/kernel-v0"
locale: "ko"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — Verum의 부트스트랩 메타 이론 {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0`는 호스트 구현 신뢰 기반 증명 항 검사기의 **Verum 언어** 미러입니다. 이 모듈은 `core/verify/kernel_v0/`에 위치하며, 부트스트랩 매니페스트와 해당 감사에서 사용하는 직접 감사 가능한 10-규칙 기술을 제공합니다. 이 모듈의 존재가 다른 모든 커널 규칙이나 자체 호스팅 검사 구현을 확립하는 것은 아닙니다.

아키텍처 목표는 검증 가능한 부트스트랩 체인을 갖춘 실행 가능한 Verum 검사기입니다. 현재 레지스트리 슬롯은 Rust 래퍼로서 직접 검사기를 호출한 뒤 규칙 매니페스트와 정책을 검사합니다. 자체 호스팅을 달성하려면 추가 구현과 컴파일 신뢰 논증이 필요합니다.

3단계 규칙 계층 아키텍처에 대해서는 [신뢰 커널](./trusted-kernel.md)을 참조하십시오. 세 번째 알고리즘 슬롯으로서 `kernel_v0`를 포함하는 3커널 차분 테스팅에 대해서는 [3커널 아키텍처](./two-kernel-architecture.md)를 참조하십시오.

## 빠른 시작 {#quick-start}

커널 신뢰 경계 아래에서 깔끔하게 검사되는 최소한의 순서 보존 보조정리를 검증합니다:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. 아키텍처 개요 {#1-the-architectural-picture}

```text
Verum 측 규칙 기술 → 부트스트랩 매니페스트 및 인용
                              ↓
.vproof → 직접 Certificate::verify → 매니페스트/정책 검사
                              ↓
                 kernel_v0 레지스트리 슬롯 판정
```

매니페스트는 규칙을 구조적으로 해소됨(structurally discharged), 프레임워크에 귀속됨, 또는 미결 의무를 수반함으로 분류합니다. 미결 IOU 목록이 비어 있다는 것은 해당 분류 체계의 속성일 뿐입니다. 이는 인용된 모든 결과가 로컬 증명으로 리플레이되었거나 구현의 건전성이 해당 목록으로부터 도출됨을 의미하지 않습니다.

## 2. 10개의 최소 규칙 {#2-the-10-minimal-rules}

| 규칙 | 파일 | 상태 | 설명 |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | 컨텍스트 내 변수 조회: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — 레벨 표현식(`Concrete`/`Var`/`Succ`/`Max`)에 대해 다형적인 유니버스 계층화 |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π-타입 형성: `U(max(n,m))` 내의 `(A:U(n)) → (B:U(m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ 도입: 바인더 아래 본문의 타입이 Π 타입을 결정함 |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | 적용 소거 및 치환 |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-축약 `(λx.M) N ⤳ M[N/x]`는 타입을 보존함 |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | `x ∉ FV(f)`일 때 η-동치 `λx.(f x) ≡ f` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | 서브타이핑(유니버스 누적성) |
| K-FwAx | `rules/k_fwax.vr` | Proved | 기초 체계 인식 공리 승인(Prop 전용) |
| K-Pos | `rules/k_pos.vr` | Proved | 양수성 검사(Berardi 1998 — 비양수 ⇒ ⊥) |

10-규칙 부트스트랩 매니페스트는 자체 `DischargeStatus`를 사용합니다. 이는 4개의 규칙을 구조적으로 해소됨으로, 6개의 규칙을 `DischargedByFramework`로 분류합니다. 해당 레이블은 인용을 기록합니다. 별도의 커널 규칙 스키마 목록은 미검증 인용에 대해 `UnverifiedFrameworkReference`를 사용하며 누락된 모델 판단을 명시적으로 추적합니다. [프레임워크 공리](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

감사 게이트 `verum audit --kernel-v0-roster`는 매니페스트를 순회하며 모든 규칙이 대응하는 `.vr` 파일을 가지고 있는지 확인합니다. 매니페스트와 파일 시스템 간의 불일치는 빌드 실패로 처리됩니다.

## 3. 신뢰 기반 — 감사자가 읽는 대상 {#3-trust-base-what-the-auditor-reads}

신뢰 기반은 감사자가 처음부터 끝까지 직접 읽을 수 있을 만큼 작습니다:

| 구성 요소 | 신뢰 기여 |
|---|---|
| `proof_checker` 모듈 | 확장 CoC 검사기(유니버스 다형성을 갖춘 Π/Σ/Id, 1차 인덱스 귀납 타입, 투명한 지역 정의) — 17개 규칙, 양방향 `infer` + `check` |
| `kernel_v0/` Verum 소스 | 직접 감사 가능한 10-규칙 미러; 규칙당 1개 파일 및 건전성 보조정리 |
| 매니페스트 검증기 | 구조적 타입 검사 + 매니페스트 감사 청결성 + 메타 건전성 풋프린트 + 규칙별 엄격한 내장 함수 디스패치 |

Verum 측 기술은 판단과 의무를 언어 내부에서 검사할 수 있게 합니다. 완전한 자체 호스팅을 달성하려면 검사기의 실제 실행, 컴파일러를 통한 보존성 보장, 그리고 명시적인 부트스트랩 신뢰 체인이 추가로 필요합니다. 구현 언어를 바꾸는 것만으로는 그러한 의무가 해소되지 않습니다.

## 4. 차분 커널 역할 {#4-the-differential-kernel-role}

`kernel_v0`는 `verum audit --differential-kernel`의 **세 번째 슬롯**입니다:

| 슬롯 | 구현 | 상태 |
|------|----------------|--------|
| 1 | `proof_checker` (알고리즘 A — 양방향 + WHNF) | 활성 |
| 2 | `proof_checker_nbe` (알고리즘 B — NbE) | 활성 |
| 3 | `KernelV0Kernel` (알고리즘 C — Verum 소스 `kernel_v0/` 매니페스트를 소비하는 매니페스트 기반 검증기) | 활성 |

차분 게이트의 불변성이 강화됩니다: 모든 인증서는 선택된 레지스트리 슬롯 전반에 걸쳐 비교됩니다. 세 번째 슬롯은 첫 번째 슬롯에 의존하며, 불일치가 발생할 경우 항 검사와 정책 결과 모두에 대한 점검이 필요합니다.

## 5. 파일 구조 {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← 아키텍처 개요
├── mod.vr                    ← 모듈 집계기
├── core_term.vr              ← CoreTerm 귀납 타입 (proof_checker::Term 미러)
├── context.vr                ← Context (de Bruijn 인덱스 기반 타입 스택)
├── judgment.vr               ← Γ ⊢ t : T 판단 (적형성)
├── soundness.vr              ← 최상위 건전성 보조정리
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← 보조정리 개요
    ├── mod.vr                ← 보조정리 집계기
    ├── beta.vr               ← β-합류성 (Newman의 보조정리)
    ├── eta.vr                ← η-합류성
    ├── sub.vr                ← 서브타이핑 반사성/추이성
    ├── subst.vr              ← 치환 보조정리
    └── cartesian.vr          ← 컨텍스트의 데카르트 닫힘
```

모든 파일은 사람이 직접 읽을 수 있는 Verum 소스입니다.

## 6. 규칙별 상세 구조 — `K-Var` 실제 사례 {#6-per-rule-verbosity-k-var-worked-example}

대표 파일(`rules/k_var.vr`)은 다음을 제공합니다:

- 판단: 적형(well-formed) 컨텍스트에 대한 `Γ ⊢ Var(n) : Γ[n]`.
- Verum 인코딩 `introduce_var`(`judgment.vr`에 정의되고 `rules/k_var.vr`에서 재내보내기됨): `Maybe<Derivation>`을 반환하며, 조회에 성공하면 변수 도출을, 실패하면 `None`을 반환합니다.
- 산술 인덱스 경계 건전성 정리 `k_var_sound`(`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`): `@verify(formal)` 및 `@kernel_discharge("kernel_var_strict")`로 어노테이션되며 `proof by auto;`를 통해 해소됩니다.

10개의 규칙 파일 각각은 동일한 구조(판단 + 인코딩 + 보조정리 + 해소 또는 허용)를 따릅니다. 감사자는 외부 의존성 없이 파일을 처음부터 끝까지 읽을 수 있습니다.

## 7. 부트스트랩 로스터 읽기 {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json`은 각 매니페스트 항목의 규칙 이름, 보조정리 심볼, 소스 파일 및 부트스트랩 상태를 나열합니다. `discharged_by_framework`로 분류된 행에는 로컬 보조정리 경로, 프레임워크 식별자 및 상위 인용도 포함됩니다. 이 감사는 소스 파일과 대조하여 로스터를 검사합니다. 인용된 증명과 그것이 부트스트랩 규칙에 대응하는지 확인하려면 별도의 증거가 필요합니다.

## 8. 별도의 Verum 측 미러를 두는 이유 {#8-why-a-separate-verum-side-mirror}

이 미러는 의도된 판단, 그 의존성 및 소스 수준의 표현을 드러냅니다. 이는 매니페스트 드리프트 검사를 지원하고 향후 실행 가능한 Verum 검사기를 위한 인터페이스를 제공합니다.

기존 차분 게이트는 직접 알고리즘과 NbE 알고리즘을 비교하며, 부트스트랩 슬롯은 직접 판정을 재사용하면서 미러의 매니페스트에 대한 검사를 추가합니다. 이는 명확한 경계를 지닌 유용한 감사 인프라이지, 두 번째 구현이 이미 Verum으로 실행되고 있다는 증거는 아닙니다.

## 9. 상호 참조 {#9-cross-references}

- [신뢰 커널](./trusted-kernel.md) — 3계층 규칙 아키텍처.
- [3커널 아키텍처](./two-kernel-architecture.md) — `kernel_v0`가 세 번째 알고리즘 슬롯(알고리즘 C)으로 등록된 차분 계층.
- [반사 타워](./reflection-tower.md) — 커널 상위의 메타 건전성 계층.
- [건전성 게이트](./soundness-gates.md) — 술어 수준의 형식화.
- [감사 프로토콜](../architecture-types/audit-protocol.md) — `--kernel-v0-roster` 및 `--soundness-iou` 게이트.
