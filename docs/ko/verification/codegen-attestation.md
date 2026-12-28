---
sidebar_position: 11
title: "코드 생성 증명(Attestation) — CompCert 스타일의 검증된 컴파일"
description: "여섯 가지 코드 생성 패스에 대한 패스별 커널 해소 증명을 설명하며, Discharged, DischargedByFramework, AdmittedWithIou, NotYetAttested 상태를 추적합니다."
slug: "/ko/docs/verification/codegen-attestation"
locale: "ko"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# 코드 생성 증명(Attestation) — CompCert 스타일의 검증된 컴파일 {#codegen-attestation-compcert-style-verified-compilation}

`theorem T`에 대한 증명은 실행 바이너리를 생성한 *컴파일러*가
건전한 만큼만 건전합니다. Verum의 검증 파이프라인은 증명을
`verum_kernel`을 통해 처리하며, 코드 생성 파이프라인(VBC → LLVM →
기계어 코드)은 여섯 개의 표준 패스를 거칩니다. **코드 생성 증명
(Codegen attestation)**은 *패스별로* 해당 패스의 의미 보존 불변식이
커널에서 해소되었는지(kernel-discharged), 공개된 IOU와 함께 허용(admitted)되었는지,
아니면 아직 증명되지 않았는지(`NotYetAttested`)를 추적하는 감사 표면입니다.

이 규율은 각 컴파일러 단계가 관찰 가능한 동작을 보존함을 증명하는
패스별 *시뮬레이션 정리*를 부착하는 **CompCert**(Leroy 2009)를 본뜬
것입니다. `verum_kernel::codegen_attestation`에 있는 Verum의 증명
매니페스트는 각 패스의 불변식, 증명 의무 및 해소 상태를 기록하여,
패스들이 개별적으로 허용된 IOU 상태에서 인용된 프레임워크 증명이나
커널 해소 증명으로 발전할 수 있게 합니다.

이 페이지에서는 여섯 가지 패스 식별자, 네 가지 증명 상태, `PassAttestation`
레코드와 JSON 스키마, 그리고 감사 게이트를 문서화합니다.

## 빠른 시작 {#quick-start}

Verum의 표준 코드 생성 패스 전반에 걸쳐 기록되는 패스별 증명 상태를 모델링합니다:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. 여섯 가지 표준 코드 생성 패스 {#1-the-six-canonical-codegen-passes}

Verum의 AOT 코드 생성 파이프라인은 여섯 개의 표준 패스를 거칩니다.

```text
   VBC bytecode
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  generic regalloc invariant
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  linear-scan allocator
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR final shape
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM black-box boundary
   └──────────────────────────┘
        ↓
   native binary
```

`CodegenPassId`의 각 항목은 패스가 관찰 가능한 동작을 보존함을 단언하는
*시뮬레이션 불변식*을 지니며, 이는 `kernel_<pass_tag>_preserves_semantics`라는
이름의 커널 해소 내장 함수(intrinsic) 및 `core/verify/codegen_soundness/<pass_tag>.vr`
아래의 인용 모듈과 짝을 이룹니다.

| 패스 | 태그 | 구현 | 커널 내장 함수 |
|------|-----|----------------|------------------|
| VBC 하향 변환 | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA 구성 | `ssa_construction` | LLVM `mem2reg` (위임됨) | `kernel_ssa_construction_preserves_semantics` |
| 레지스터 할당 | `register_allocation` | 일반 불변식 | `kernel_register_allocation_preserves_semantics` |
| 선형 스캔 레지스터 할당 | `linear_scan_regalloc` | 기본 할당기 | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR 생성 | `llvm_emission` | AOT 파이프라인의 끝부분 | `kernel_llvm_emission_preserves_semantics` |
| 기계어 코드 생성 | `machine_code_emission` | LLVM 백엔드 (블랙박스) | `kernel_machine_code_emission_preserves_semantics` |

`MachineCodeEmission` 경계는 *신뢰 전이(trust transition)* 지점입니다.
이 지점을 지나면 작업이 Verum의 TCB(신뢰 컴퓨팅 기반) 외부에 있는
LLVM 내부에서 수행됩니다. 따라서 이 패스에서의 증명은 내부 해소 증명이
아니라 *경계 마커*(그 페이로드는 "이 지점에서 LLVM을 신뢰한다"는 뜻)입니다.

## 2. 네 가지 증명 상태 {#2-the-four-attestation-statuses}

`AttestationStatus`는 `kernel_v0` 매니페스트와 공유되는 표준
[`DischargeStatus`](./trusted-kernel.md) 열거형의 타입 별칭입니다. 이는
건전성 해소를 추적하는 모든 Verum 매니페스트 전반의 단일 진실 공급원입니다.

`DischargeStatus`에는 네 가지 생성자가 있습니다.

| 상태                  | 페이로드 | 의미 |
|-------------------------|---------|---------|
| `Discharged`            | —       | 커널에 의해 내부적으로 증명됨. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — 예: `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | 등록된 상위 프레임워크에 의해 해결됨. |
| `AdmittedWithIou`       | `{ iou }` — 이름 붙었으나 미해결 상태인 의무의 식별자. | 명시적으로 허용된 공백; 감사 청정(audit-clean) 상태가 아님. |
| `NotYetAttested`        | —       | 기록된 증명 없음; 코드 리뷰로만 신뢰됨. |

| 상태 | 감사 청정 | 의미 |
|--------|:-----------:|---------|
| `Discharged` | 예 | 패스가 *커널 해소된* 시뮬레이션 증명을 지닙니다. 연관된 증명 의무가 기계화되었으며 신뢰 기반을 통해 재검사되었습니다. |
| `DischargedByFramework` | 예 | 패스의 IOU가 등록된 프레임워크(CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy)의 검증된 상위 증명에 의해 **해결**되었습니다. 인용 삼중쌍 `(lemma_path, framework, citation)`은 리뷰어가 독립적으로 검증할 수 있는 특정 상위 아티팩트를 고정합니다. **L4 허용 가능.** |
| `AdmittedWithIou { iou }` | 아니오 | 패스가 *이름 붙었으나 미해결 상태인* 구조적 속성 IOU와 함께 허용되었습니다. `iou` 페이로드는 누락된 보조정리의 이름을 명시하여 공백을 투명하게 드러내며, 고정된 상위 인용이나 커널 증명 없이는 L4에서 허용되지 않습니다. |
| `NotYetAttested` | 아니오 | 패스에 증명이 *없으며*, 코드 리뷰로만 신뢰됩니다. |

### 2.1 해소(Discharge) 수명 주기 {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (no proof)         (named but           (resolved by cited        (proven,
                       unresolved IOU)      upstream proof)            kernel-checked)
   trusted by         honest gap with      L4-acceptable trust       load-bearing
   code review        missing lemma        delegation                CompCert parity
```

각 전이는 신뢰 확장 표면을 한 단계씩 줄입니다. `is_audit_clean()`
술어는 가장 오른쪽 두 상태에 대해 참을 반환하며, 두 상태 모두 감사 게이트의
*청정(clean)* 판정에 대해 L4에서 허용 가능합니다.

`verum_kernel::codegen_attestation::manifest()`의 모든 패스는 구체적인
문헌 IOU(CompCert §5.2, Beringer-Stark 2002 §3, George-Appel 1996 §6,
Poletto-Sarkar 1999 §3, Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5,
Wang-Wilke-Leroy POPL 2020 §6)와 대응하는 `core/verify/codegen_soundness/<tag>.vr`
선언을 갖는 `AdmittedWithIou`를 지닙니다. `DischargedByFramework`로
승격하려면 각 상위 인용을 구조화된 `(lemma_path, framework, citation)`
삼중쌍으로 고정해야 합니다.

`DischargedByFramework` 항목의 구체적인 예로, `kernel_v0` 매니페스트는
여섯 개의 프레임워크 해소 규칙(`K-Pi-Form`, `K-Lam-Intro`, `K-App-Elim`,
`K-Beta`, `K-Eta`, `K-Sub`)을 `mathlib4` / `lean4_stdlib` 인용과 함께
기록합니다. [kernel_v0](./kernel-v0.md) §7을 참조하십시오.

## 3. PassAttestation 레코드 {#3-the-passattestation-record}

`verum_kernel::codegen_attestation::manifest()`의 각 항목은 네 개의
필드를 지닌 `PassAttestation`입니다(`kernel_intrinsic`은 `pass.kernel_intrinsic_name()`을
통해 도출되어 JSON 감사 보고서에 포함됩니다).

| 필드               | 역할 |
|---------------------|------|
| `pass`              | 증명 중인 코드 생성 패스의 `CodegenPassId` 식별자 (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| 해당 패스가 보존하는 관찰 가능 동작에 대한 한 줄 진술. |
| `proof_obligation`  | 불변식을 해소하는 데 필요한 구체적인 시뮬레이션 정리 또는 경계 의무. |
| `status`            | 증명 상태 (`AttestationStatus`, `DischargeStatus`의 별칭). |

`proof_obligation`은 감사 보고서에 정형 시뮬레이션 목표를 원문 그대로
명시합니다.

- **VBC 하향 변환**: 모든 잘 타입화된(well-typed) AST 항 `e`와 평가
  컨텍스트 `K`에 대해, VBC 연산 의미론에서 `K[e] ⇓ v`인 것은
  `lower(K)[lower(e)] ⇓ lower(v)`인 것과 필요충분조건입니다.
- **SSA 구성**: SSA 값 `v`로 승격된 모든 `alloca` 지점 `a`에 대해,
  `a`의 정의 저장(defining store)에 지배되는 로드(load)는 `mem2reg`
  이후 `store(v)`로 평가됩니다.
- **레지스터 할당**: 모든 가상 레지스터의 활성 범위/구간(live-range/interval)
  피복은 모든 프로그램 지점에서 입력 데이터플로우와 일치합니다.

감사자가 번역 없이 직접 검사할 수 있도록 불변식과 의무는 감사 출력에
원문 그대로 표시됩니다.

## 4. 감사 게이트 — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation`은 `verum_kernel::codegen_attestation::manifest()`를
읽고, 대기(pending) 상태가 아닌 모든 항목이 대응하는 `core/verify/codegen_soundness/<tag>.vr`
인용 파일과 등록된 `kernel_<tag>_preserves_semantics` 내장 함수 디스패처를
모두 갖추었는지 교차 검사한 뒤, 일반 텍스트 또는 JSON 요약(`--format plain|json`)을
출력하고 `target/audit-reports/codegen-attestation.json`(`schema_version: 2`)을
기록합니다.

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON 보고서는 `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed`, 그리고 패스별 전체 배열
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`)을 기록합니다. `.vr` 인용이나 커널
디스패처가 누락되면 교차 검사가 실패합니다.

## 5. 신뢰 위임 다이어그램 {#5-the-trust-delegation-diagram}

코드 생성 증명 계층은 `theorem T`의 커널 측 증명과 실행 중인 바이너리
*사이*에 위치합니다.

```text
   theorem T ─[ kernel re-check ]─────► proof admitted
                                              │
                                              │ user invokes verum build
                                              ▼
   VBC bytecode of T's program
                │
                │  six codegen passes, each carrying a
                │  semantic-preservation attestation
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → kernel proof│
                │  DischargedByFramework → cited proof │
                │  AdmittedWithIou       → IOU named   │
                │  NotYetAttested        → review-only │
                └──────────────────────────────────────┘
                │
                ▼
   running binary that operationally satisfies T
```

바이너리는 *모든* 패스가 해소되었을 때만 완전히 검증됩니다. 그렇지 않은
경우 감사 연대기(audit chronicle)는 어느 패스가 해소되었고, 어느 패스가
인용된 프레임워크에 위임되었으며, 어느 패스가 IOU를 지니고 있고, 어느
패스가 리뷰 전용인지 공백을 명시적으로 기록하여 신뢰 경계를 열거 가능한
상태로 유지합니다.

## 6. 실무에서 중요한 이유 {#6-why-this-matters-in-practice}

코드 생성 증명이 없다면 "커널이 `T`를 허용했지만 LLVM이 잘못 컴파일할 수
있다"는 공백이 감사 연대기에서 보이지 않게 됩니다. 예를 들어 SSA 구성의
버그는 `verum verify`가 성공을 보고하더라도 `T`를 위반하는 바이너리를
조용히 생성할 수 있습니다.

CompCert는 현실적인 C 컴파일러에서 이 공백을 패스별로 추적하고 메울 수
있음을 입증했습니다. Verum은 동일한 패스별 증명 규율을 VBC → LLVM →
기계어 코드 파이프라인에 적용합니다.

감사 게이트의 역할은 신뢰 경계의 명시적 회계 처리입니다. Verum으로 빌드된
바이너리의 연대기를 읽는 감사자는 어떤 패스가 해소된 증명을 가지고 있고,
어떤 패스가 이름 붙은 IOU를 지니며, 어떤 패스가 코드 리뷰에 의존하는지
한눈에 확인할 수 있습니다.

## 7. 관련 기계화 감사 게이트 {#7-the-mechanisation-roadmap}

영역별 기계화 추적은 `verum_kernel::mechanisation_roadmap`과
`verum_kernel::codegen_attestation`에 있으며, 세 가지 감사 플래그를 통해
표면화됩니다.

- `verum audit --htt-roadmap` — Lurie 고차 토포스 이론(Higher Topos Theory)
  기계화 커버리지 표(`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — Adámek-Rosický 국소 표현 가능 범주
  (locally presentable category) 기계화 커버리지 표.
- `verum audit --codegen-attestation` — 패스별 코드 생성 증명 추적기
  (이 게이트).

## 8. 상호 참조 {#8-cross-references}

- [신뢰 커널](./trusted-kernel.md) — 코드 생성 증명이 기반으로 삼는
  커널 해소 계층.
- [3-커널 아키텍처](./two-kernel-architecture.md) — 커널에 대한 차분 검사.
- [반영 타워](./reflection-tower.md) — 메타-건전성 계층.
- [건전성 게이트](./soundness-gates.md) — 술어 수준의 정형화.
- [감사 프로토콜](../architecture-types/audit-protocol.md) — 전체 감사
  게이트 카탈로그.
- [아키텍처 → 코드 생성](../architecture/codegen.md) — 구현 수준의 코드 생성
  파이프라인.
- [아키텍처 → VBC 바이트코드](../architecture/vbc-bytecode.md) — VbcLowering의
  입력.
