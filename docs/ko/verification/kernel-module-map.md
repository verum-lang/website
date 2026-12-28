---
sidebar_position: 5
title: "커널 모듈 맵 — 신뢰 인프라 목록"
description: "verum_kernel 크레이트의 모든 모듈, 각 모듈의 역할, 부여되는 신뢰 수준, 그리고 감사 게이트에서의 활용 방식을 설명합니다."
slug: "/ko/docs/verification/kernel-module-map"
locale: "ko"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# 커널 모듈 맵 {#kernel-module-map}

`verum_kernel` 크레이트는 증명 검사기, 추론 장치, 메타데이터 레지스트리, 진단 감사 도구를 포함합니다. 이 크레이트에 속해 있다고 해서 모든 모듈이 증명 권한을 갖는 것은 아닙니다. 본 문서는 각 모듈의 역할을 구분하며, 신뢰성 검토는 반드시 특정 인증서가 사용하는 구체적인 승인 경로를 따라 수행되어야 합니다.

계층형 아키텍처의 전체 개요는 [신뢰 커널](./trusted-kernel.md)을 참조하십시오. 이러한 모듈을 소비하는 감사 게이트에 대해서는 [감사 프로토콜](../architecture-types/audit-protocol.md)을 참조하십시오.

---

## 빠른 시작 {#quick-start}

환원 불가능한 핵심 커널과 차분 감사 계층 사이의 Verum 계층형 신뢰 경계를 분류합니다:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Verum에서 타이핑 컨텍스트 검사하기 {#inspecting-a-typing-context-in-verum}

표준 라이브러리에서 `core.verify.kernel_soundness.judgment.Context`는 이름과 타입 바인딩의 순서 있는 시퀀스를 소유합니다. `Context.new()`로 빈 컨텍스트를 생성하고 `bind`로 확장합니다. 두 바인딩이 동일한 이름을 공유할 때 `context_lookup`은 가장 최근의 타입을 빌려옵니다. 존재하지 않는 이름은 `Maybe.None`을 반환합니다. `context_length`는 가려진(shadowed) 바인딩을 포함하여 모든 바인딩의 수를 셉니다. 컨텍스트가 페이로드를 유지하는 동안 빌려온 항의 외부 형태를 검사하려면 `core_term_head`를 사용하십시오.

## 1. 신뢰 계층 A — 환원 불가능한 핵심 코어 {#1-trust-layer-a-the-irreducible-core}

건전성을 위해 반드시 신뢰해야 하는 최소 범위입니다:

| 모듈 | 역할 |
|--------|------|
| `proof_checker` | 치환 기반 Π/Σ/Id, 1차 인덱스 귀납(indexed-inductive), 투명한 `Let` 검사기(17개 규칙): 양방향 `infer` / `check`, 유니버스 처리, fuel로 제한된 `whnf`, 그리고 변수 포획 회피 치환(capture-avoiding substitution). |
| `proof_checker_nbe` | 클로저와 레벨 인덱스 인용(level-indexed quotation)을 사용하는 평가에 의한 정규화(NbE) 검사기. 제공된 판단에 대한 일치성 검사는 [차분 테스팅](./two-kernel-architecture.md)을 참조하십시오. |
| `proof_checker_meta` | `shift_universes`와 `shift_universes_in_context`를 포함한 유니버스 승격 연산. 항 변환 자체는 자기 일관성 정리를 확립하지 않습니다. |
| `support` | 공유 `CoreTerm` 정규화기 제품군(`NORMALIZE_STEP_LIMIT`으로 제한된 드라이버 상의 `normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives`), 포획 회피 `substitute`, `definitional_eq` / `definitional_eq_with_axioms`, 그리고 fail-closed `replay_smt_cert` / `replay_smt_cert_with_obligation` 엔벨로프 검증기(엔벨로프 스키마/해시를 검증한 뒤 `Err(KernelError::UnsupportedSmtCertificate)` 반환). 여파이버화(cofibration) 및 구간(interval) 연산은 `cofibration.rs`와 `interval.rs`에 별도로 위치합니다. |
| `term` | `CoreTerm` 데이터 타입 — 증명 항 표현. `Var` / `Constructor` / `Universe` / Π / Σ + 입방체(`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + 정제 + 몫(`Quotient` / `QuotIntro` / `QuotElim`) + 귀납(`Inductive` / `Elim`) + SMT 엔벨로프(`SmtProof`) + 프레임워크 공리 + Diakrisis(`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`)를 포괄하는 32개 생성자. |
| `ctx` | 타이핑 컨텍스트(`Context`) + 프레임워크 공리 귀속(`FrameworkId`). 인터페이스: `extend` / `lookup` / `depth`; 등록된 모든 공리는 `FrameworkId`를 보유하므로 `verum audit --framework-axioms`가 전체 외부 신뢰 집합을 열거할 수 있습니다. |
| `errors` | `CheckError` / `KernelError` — 커널의 오류 인터페이스. |
| `verdict` | `StructuralOnly`를 포함한 정규 `VerificationVerdict`. 집계(Aggregation)는 구조적 의무를 보존하며, 무관한 수락된 판단과 결합하더라도 이 의무가 해소된 증명으로 전환될 수는 없습니다. |
| `canonical_battery` | 24개 인증서로 구성된 정규 테스트 묶음 — `verum audit --differential-kernel`(인프로세스 N-커널)과 `--differential-lean-checker`(Rust ↔ Lean)가 공유하는 단일 진실 공급원. 각 `CanonicalCert`는 자체 `expected_outcome`을 포함합니다(병렬 조회 테이블 없음). |
| `equivalence` | 이름 있는 `CoreTerm` 구문의 알파 동치성(alpha-equivalence) — 자유 이름 정체성은 보존하면서 어휘적 섀도잉을 포함한 바인더 위치 기준으로 바운드 이름을 비교합니다. |
| `antichain` | 구간 및 여파이버화 대수에 사용되는 유한 분배 격자 정규형을 위한 공유 정규화(`minimal`). |
| `record_telescope` | 순서 있는 치환과 부분 쓰기 계획을 통해 커널의 일반 Σ 규칙으로 정교화되는 이름 있는 레코드 연산. |

`verum_proof`의 이식 가능한 네이티브 승인 경로는 정확한 판단을 위해 치환 기반 검사기와 정규화 검사기를 사용합니다. 소스 인증은 해당 경로에 파서와 스코프 정교화기(scoped elaborator)를 추가합니다. 다른 `CoreTerm` 규칙, 솔버 어댑터 및 부트스트랩 매니페스트는 별도의 신뢰 의무를 지닙니다. 네이티브 검사기를 인용한다고 해서 그러한 어댑터의 정확성이 확립되는 것은 아닙니다.

---

## 2. 신뢰 계층 B — 차분 및 레지스트리 계층 {#2-trust-layer-b-the-differential-and-registry-layer}

| 모듈 | 역할 |
|--------|------|
| `differential` | 차분 커널 테스트 하네스 — 등록된 모든 커널을 통해 모든 인증서를 실행합니다. |
| `differential_fuzz` | 커널 레지스트리 전반에 걸친 속성 기반 변이 퍼저(11개 변이 문법). |
| `kernel_registry` | N-커널 레지스트리 트레이트 `KernelChecker`(`name` + `description` + `verify`) + `KernelV0Kernel`(알고리즘 C) + `AgreementVerdict`를 생성하는 `verify_all` 집계기. |

이 모듈들은 감사 시점(`verum audit --differential-kernel{,-fuzz}`)에 *커널 구현* 신뢰도를 드러냅니다.

---

## 3. 신뢰 계층 C — 감사 레지스트리 및 메타 건전성 {#3-trust-layer-c-the-audit-registry-meta-soundness}

| 모듈 | 역할 |
|--------|------|
| `zfc_self_recognition` | 7개 규칙 `KernelRuleId` 감사 레지스트리 + 규칙별 ZFC 및 도달 불가능 기수(inaccessible) 분해. |
| `reflection_tower` | 선언된 풋프린트 및 유한 반사 진단; `StructuralOnly`, 증명 해소 없음([반사 타워](./reflection-tower.md)). |
| `reflection` | 메타 수준 반사 기본 연산(괴델 부호화, 항 반사). |
| `godel_coding` | 메타 수준 증명 조작을 위한 괴델 수 매기기(Gödel-numbering). |

이 모듈들은 의도된 메타 이론과 그 진단을 체계화합니다. 유한 표본, 선언된 기수 풋프린트 또는 문헌 항목은 명명된 수학적 정리의 증명이 아닙니다. 특히 이 레지스트리는 괴델의 불완전성 정리를 우회하는 수단을 제공하지 않습니다.

---

## 4. 아키텍처 타입 시스템(ATS-V) {#4-architectural-type-system-ats-v}

| 모듈 | 역할 |
|--------|------|
| `arch` | 여섯 가지 최상위 아키텍처 기본 요소 — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape`(합성 관계는 `arch_composition`에, MSFS 계층 분류는 `MsfsStratum`에 위치함). |
| `arch_parse` | `@arch_module(...)` 이름 지정 인자 → `Shape` 파서. |
| `arch_phase` | 아키텍처 타입 검사 단계 — 컴파일러 파이프라인에 연결된 아키텍처 타입 검사 단계. |
| `arch_anti_pattern` | 구조적 아키텍처, MTAC, 분절 위생 및 증명 정직성을 포괄하는 안정적인 오류 코드를 갖춘 46개 패턴의 안티패턴 카탈로그(`ATS-V-AP-001`..`ATS-V-AP-046`). |
| `arch_composition` | 합성 대수 `Shape ⊗ Shape`. |
| `arch_corpus` | 크로스 코그(cog) 코퍼스 불변성(순환 탐지, 추이적 생명주기 회귀). |
| `arch_mtac` | 양상-시간 아키텍처 계산(Modal-Temporal Architectural Calculus) 기본 요소(Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | 실행 가능한 반례 프로브 — 안티패턴 로스터 코드당 하나의 반증 가능한 `Shape` + `DiagnosticContext` 프로브. |
| `arch_rows` | 추론 우선 역량 행(capability-row) 대수(최상원 `⊤` 없는 격자, 출처 곱, `carry(T)` 합성 및 도메인 흐름 검사). |
| `arch_counterfactual` | 반사실적 추론 엔진 + 메트릭 추출. |
| `arch_adjunction` | 리팩토링을 위한 수반(Adjunction) 분석기(4개의 정규 수반). |
| `arch_yoneda` | ATS-V 명세 §20.7에 따른 요네다 동치 검사기. |
| `arch_capability_inference` | 역량 온톨로지 — 기본 연산 호출 → `PhaseInputs.inferred_used_capabilities`에 공급하는 `Capability` 해석기(AP-001 CapabilityEscalation). |
| `arch_transitive` | 다중 홉 ATS-V 검사를 위한 추이적 피어 그래프 순회(AP-019 FoundationDowngrade 등). |

표면 문서는 [타입으로서의 아키텍처](../architecture-types/index.md)를 참조하십시오.

---

## 5. 검증 목표 및 디스패처 {#5-verification-goals-dispatchers}

| 모듈 | 역할 |
|--------|------|
| `verification_goal` | 통합 `VerificationGoal` 타입 — 함수 계약, 정리 명제 및 정제 타입 술어를 포괄하는 단일 검증 인터페이스. |
| `separation_logic` | 힙 인식 분리 논리 기본 요소 — 상태 기반 프로그램을 위한 검증 인터페이스([분리 논리](./separation-logic.md)). |
| `cert` | 비신뢰 `SmtCertificate` 솔버 엔벨로프(스키마 버전 관리됨, 불투명한 추적 바이트와 의무 해시를 운반). `replay_smt_cert`는 불투명한 솔버 추적에 검사된 증명 재구성이 없으므로 엔벨로프 메타데이터를 검증한 뒤 인식된 모든 엔벨로프를 `KernelError::UnsupportedSmtCertificate`로 거부합니다. 자동화 솔버는 이 엔벨로프에 의해 TCB에서 제거되지 않습니다. |
| `intrinsic_dispatch` | 내장 함수 진단 디스패치. 계산된 플래그와 인용은 구조적 증거를 생성하지만, 어노테이션이 지칭하는 정리를 증명하지는 않습니다. |
| `inductive` | 귀납 타입 등록 + 엄격 양수성 검사기(`K-Pos`). |
| `infer` | 확장 커널 인터페이스를 위한 타입 추론 장치. |

---

## 6. 범주론적 및 입방체(큐비컬) 인프라 {#6-categorical-and-cubical-infrastructure}

커널의 상당 부분은 증명 코퍼스에서 사용하는 ∞-범주론적 및 입방체 기본 연산을 제공합니다. 각 모듈은 명명된 수학적 구조에 대응합니다:

| 모듈 | 수학적 구조 |
|--------|----------------------|
| `adjoint_functor` | 수반 함자 정리(HTT 5.5.2.9 / 특수 AFT) — 해 집합(solution-set) 조건으로부터 수반 쌍 L ⊣ R을 구성하는 V0 알고리즘 커널 규칙. |
| `cartesian_fibration` | 데카르트 / 여데카르트 파이버화(HTT 3.1) + 직선화 / 비직선화(HTT 3.2.0.1) — 알고리즘 커널 규칙. |
| `cofibration` | 입방체 여파이버화(cofibration) 계산 — 구간 포섭 및 면 공식 대수. |
| `factorisation` | (∞,1)-범주 상의 분해 체계(Factorisation systems) — V0 알고리즘 커널 규칙(HTT 5.2.8). |
| `grothendieck` | ∞-그로텐디크 구성(HTT 5.1.4) — 알고리즘 커널 규칙. |
| `infinity_category` | 네이티브 (∞,n)-범주론적 커널 인프라. |
| `infinity_topos` | (∞,1)-토포스 인프라 — 알고리즘 커널 규칙(Lurie HTT 6.1). |
| `interval` | 자유 드 모르간 구간 대수(`IntervalLiteral` / `IntervalExpr`) — 끝점 여파이버화 및 파이버런트 유니버스 항과 구별됨. |
| `limits_colimits` | (∞,1)-범주에서의 극한과 여극한 — 알고리즘 커널 규칙(HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Pronk의 분수 이범주(bicategory of fractions)(Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | 반사적 부분범주(HTT 5.2.7) — 알고리즘 커널 규칙. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | 특수화된 `Equiv<T, A>` 필드 투영 및 단일 좌표 구간 치환을 포함하여 전체 면 또는 유한 부분 덮개(`GlueCover`) 위에서 도출된 엄격한 `Glue` 규칙. |
| `truncation` | (∞,1)-범주를 위한 n-절단(truncation) τ_{≤n} — V0 알고리즘 커널 규칙(HTT 5.5.6). |
| `universe_ascent` | 범주론적 일관성 `K-Universe-Ascent` 커널 규칙 + `UniverseTier` — 메타 분류자 적용 `M_stack(α)`가 유니버스 계층을 건전하게 상승하는지 검증합니다. |
| `whitehead` | (∞,n)-동치에 대한 화이트헤드 판정법 — V0 알고리즘 커널 규칙(일반화된 HTT 1.2.4.3). |
| `yoneda` | 요네다 매장 + ∞-칸 확장 — 알고리즘 커널 규칙. |

이 모듈들은 출판된 수학 문헌을 인용하며, 그 내용은 [프레임워크 공리 감사](./framework-axioms.md)에 표시되는 `@framework(...)` 마커 아래에서 승인됩니다.

---

## 7. 건전성 어댑터 {#7-soundness-adapters}

| 모듈 | 역할 |
|--------|------|
| `axiom` | `CoreTerm::Axiom` 생성자 — 외부 인용에서 커널 검사 가능 항으로 들어오는 유일한 경로. |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` 데이터 계층 + 매니페스트 수집기. |
| `accessibility` | Adámek-Rosický 1.26 — κ-접근 가능 범주의 알고리즘적 λ-여과 여극한 닫힘(HTT 5.1.4 그로텐디크 구성 다음의 두 번째 MSFS 핵심 지점; MSFS §6.1 β-파트 4단계 및 AR-AFT 기반 보조정리 10.3 (ι, r) 구성을 가능하게 함). |
| `foundation_profile` | `FoundationProfile` 열거형 — ZFC 계열(`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), MLTT 계열(`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical`, `Cic`에 걸친 10개 배리언트. 코퍼스별 기초 체계 분류 + 감사 필터링을 구동합니다. |
| `foreign_system` | `ForeignSystem` 열거형 — Verum이 내보내기/재검사를 수행하는 7개의 외부 증명 시스템(`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`)에 대한 단일 진실 공급원. |
| `diakrisis_bridge` | 왕복 변환 및 일관성 헬퍼의 소비자를 위해 명시적으로 가정된 브리지 결과를 `BridgeAudit`에 기록합니다. |
| `eps_mu` | 제공된 분절(articulation) 및 실행(enactment) 항에 대한 조건을 검사합니다. 일반 τ-증거(witness)는 여전히 브리지 가정으로 남아 있습니다. 따라서 스키마 목록에서는 일반 `K_Eps_Mu` 타이핑 규칙을 제외합니다. |
| `depth` | 정제(refinement) 제품군을 위한 M-반복 깊이 증거 — `m_depth`(유한 값, Diakrisis T-2f*, 기본 `K-Refine`에서 사용)와 `m_depth_omega`(ε₀ 미만의 칸토어 정규형 접두사를 통한 서수 값, 정리 136.T 초한 계층화, `K-Refine-omega`에서 사용) 모두 포함. |

### 7a. `soundness/` 하위 모듈 {#7a-the-soundness-submodule}

`soundness/` 하위 모듈은 외부 증명 보조기를 위한 규칙 모델 방출기(emitter)를 포함합니다. 이는 네이티브 소스 인증과는 별개입니다. 생성된 모델은 자체 타이핑 규칙을 가정하거나, 결과를 공리로 설정하거나, 단순화된 표현에 대한 주장을 증명할 수 있습니다. 외부 증명기의 수락만으로는 Verum 구현의 건전성이나 원래 코퍼스 정리와의 대응성이 확립되지 않습니다. 포함되는 모듈은 다음과 같습니다:

| 모듈 | 역할 |
|--------|------|
| `soundness::mod` | 정규 규칙 상태 목록, 등록된 IOU 가정 및 드리프트 검사를 소유합니다. 네이티브 거부와 누락된 모델 판단을 별도로 기록합니다. |
| `soundness::lean` | 지원되는 추상 `Typing` 스키마와 그 생성자 증명을 Lean으로 방출합니다. |
| `soundness::coq` | 지원되는 추상 `Typing` 스키마와 그 생성자 증명을 Coq으로 방출합니다. |
| `soundness::isabelle` | 변수, 유니버스, 의존 함수 및 의존 쌍을 포괄하는 구조적 단편에 대한 증명을 방출합니다. |
| `soundness::agda` | Cubical Agda로 규칙 목록을 방출합니다. 이 아티팩트는 인용과 생략 사항을 기록하며 타이핑 증명은 제공하지 않습니다. |
| `soundness::discharge_status` | 부트스트랩 및 코드 생성 증명 매니페스트에서 사용하는 별도의 `DischargeStatus`를 정의합니다. |
| `soundness::kernel_v0_manifest` | `kernel_v0` 매니페스트 검증기 테이블(10개 부트스트랩 규칙: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | 의존성 해결 순회기. `dependencies_resolved`를 `proof_status` 및 `unverified_theorems`와 별도로 보고하며, 증명 적용의 타입 검사는 수행하지 않습니다. |
| `soundness::corpus_export` | 기초 체계별 코퍼스 직렬화기. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → 기초 체계별 표현식 / 택틱 스크립트 변환기. |

`verum audit --trust-extension-report`는 `canonical_rules()`의 규칙들을 `Proved`, `UnverifiedFrameworkReference`, `Admitted`, `Unsupported` 또는 `ModelUnavailable`로 분류합니다. `Proved` 분류는 추상 규칙 스키마에 관한 것입니다. [프레임워크 공리](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. 코드 생성 증명 {#8-codegen-attestation}

| 모듈 | 역할 |
|--------|------|
| `codegen_attestation` | 패스별 코드 생성 커널 해소 매니페스트(CompCert 스타일 시뮬레이션 정리). |

감사 게이트 `verum audit --codegen-attestation`은 모든 코드 생성 패스의 패스별 불변성을 순회합니다.

---

## 9. 택틱 및 증명 인프라 {#9-tactic-proof-infrastructure}

| 모듈 | 역할 |
|--------|------|
| `tactic_elaborator` | 택틱 대 증명 항 정교화 — `CoreTerm`을 통해 Verum 증명 본문(`proof { ... }` 블록)을 커널 검사 가능한 `Certificate` 값에 연결합니다. |
| `tactics_industrial` | 산업용 등급 택틱 인프라 — SMT 위임이 **아니라** 결정 절차 또는 구조적 귀납을 통해 하위 목표를 닫는 프로덕션 택틱(`lia` / `decide` / `induction` / `congruence` / `eauto` / …). |
| `proof_tree` | `KernelProofNode` + Verum 네이티브, 정규 및 ALETHE 증명 형식 소비를 위한 증명 트리 리플레이 기반. |
| `proof_view` | 대화형 증명 상태 탐색기 — 커널의 추론 트리를 단계별로 탐색하기 위한 현재 인터페이스. |
| `mechanisation_roadmap` | HTT + Adámek-Rosický 기계화 로드맵 매니페스트 — 인용된 허용(admit)에서 완전히 커널 검사된 해소로의 궤적을 고정하는 V0 알고리즘 커널 규칙. |

---

## 10. 왕복 변환 및 교차 형식 {#10-round-trip-cross-format}

| 모듈 | 역할 |
|--------|------|
| `round_trip` | 구조적 연산과 정규형 연산을 통해 제공된 항을 비교합니다. `check_round_trip_v2`는 사용하는 브리지 가정을 기록합니다. 스키마 목록에서는 일반 `K_Round_Trip` 타이핑 규칙을 제외합니다. |
| `cross_format_gate` | 교차 형식 CI 하드 게이트 — 어떤 증명이 어떤 증명기로 내보내지는지 추적하는 커버리지 매트릭스로, 누락 사항을 감사 파이프라인에 보고합니다. |

이 모듈들은 변환 및 커버리지 검사를 기록합니다. 공개 [증명 내보내기](./proof-export.md) 승인 경계는 별도로 유지됩니다: 손실이 발생하는 외부 정리 내보내기는 인증서로 방출되지 않고 거부됩니다.

---

## 11. 성능 및 캐싱 {#11-performance-caching}

| 모듈 | 역할 |
|--------|------|
| `normalize_cache` | `NormalizeCache` — 안정적인 구조 해시를 키로 사용하는 `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives`용 DashMap 메모이제이션; `definitional_eq` 고속 경로. |
| `ordinal` | 커널용 네이티브 서수 산술 — 큰 기수(large-cardinal) 확장을 포함한 칸토어 정규형; 양상 깊이 장치(`depth::m_depth_omega`)와 반사 타워에서 소비됩니다. |

---

## 12. 라이브러리 진입점 {#12-the-library-entry-point}

| 모듈 | 역할 |
|--------|------|
| `lib` | 크레이트의 `lib.rs` — 공개 API 및 통합 코드(`KERNEL_RULE_NAMES` 상수, 공개 API `KernelProofNode` 재내보내기, `record_inference` 헬퍼 등)를 다시 내보냅니다. |

---

## 13. 모듈 수 요약 {#13-module-count-summary}

```text
계층 A — 환원 불가능한 핵심 코어 및 핵심 구문 : 12개 파일
계층 B — 차분 / 레지스트리                 :  3개 파일 (kernel_registry.rs의 KernelV0Kernel 포함)
계층 C — 메타 건전성                       :  4개 파일
ATS-V                                      : 14개 파일 (arch_probe, arch_rows, arch_capability_inference, arch_transitive 포함)
검증 목표 / 디스패처                       :  6개 파일
범주론적 및 입방체 인프라                  : 19개 파일 (최상위 16개 + total_glue/ 하위 3개)
건전성 어댑터                              : 20개 파일 (최상위 8개 + soundness/ 하위 12개)
코드 생성 증명                             :  1개 파일
택틱 / 증명 트리                           :  5개 파일
왕복 변환 / 교차 형식                      :  2개 파일
성능 / 캐싱                                :  2개 파일
라이브러리 진입점                          :  1개 파일 (lib.rs)
                                           ──────────
                                             총 89개 .rs 파일
```

계층 A의 환원 불가능한 핵심 코어(`proof_checker.rs` 및 정규화와 정의적 동치성을 위해 모든 커널 규칙이 소비하는 지원 `support.rs` 드라이버)는 감사자가 직접 읽을 수 있는 신뢰 기반입니다. 그 외 모든 요소는 계층 A를 인용하거나 그 출력을 소비합니다. `cargo test -p verum_kernel --lib`은 이 경계에 대해 광범위한 라이브러리 테스트 스위트와 통합 테스트를 고정합니다.

---

## 14. 상호 참조 {#14-cross-references}

- [신뢰 커널](./trusted-kernel.md) — 3계층 규칙 아키텍처.
- [3커널 아키텍처](./two-kernel-architecture.md) — 계층 B.
- [반사 타워](./reflection-tower.md) — 계층 C.
- [분리 논리](./separation-logic.md) — `separation_logic` 모듈의 사용자 인터페이스.
- [프레임워크 공리](./framework-axioms.md) — `framework_citation`을 소비하는 인용 목록.
- [타입으로서의 아키텍처](../architecture-types/index.md) — `arch_*` 모듈.
- [감사 프로토콜](../architecture-types/audit-protocol.md) — 위의 모든 모듈을 소비하는 게이트.
