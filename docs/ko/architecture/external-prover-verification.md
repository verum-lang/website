---
sidebar_position: 10
title: "외부 증명기 검증"
description: "내보낸 커널 규칙 스키마의 범위, 가정 및 백엔드 지원 범위입니다."
locale: "ko"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/ko/docs/architecture/external-prover-verification"
---

# 외부 증명기 검증 {#external-prover-verification}

Verum은 외부 검토를 위해 추상 타이핑 판단(typing judgment)을 내보냅니다. Lean과 Coq은 해당 판단의 생성자를 적용하여 규칙의 결론이 명시된 전제로부터 도출됨을 검사할 수 있습니다. 예를 들어, 적용(application) 규칙은 함수가 의존 함수 타입을 가지며 인자가 정의역(domain) 타입을 가진다는 근거를 받아들입니다. 그리고 적용 결과가 바인더에 인자가 치환된 공역(codomain) 타입을 가진다고 결론짓습니다.

이 결과는 내보낸 파일 내 타이핑 정의에 관한 것입니다. Rust가 실제로 해당 전제들을 검사함을 보이려면 실행 가능한 검사기에 대한 대응 증명(correspondence proof)이 필요합니다. 또한 판단을 Verum 소스와 연결하려면 파싱 및 정교화(elaboration)에 대한 정당화도 요구됩니다. [검증 파이프라인](./verification-pipeline.md)

## 빠른 시작 {#quick-start}

외부 증명기 감사 배터리를 실행하기 전에, Verum의 SMT 파이프라인을 통해 건전한 단조성(monotonicity) 명제를 로컬에서 검증해 봅니다:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## 규칙 지원 범위 {#rule-coverage}

`core/verify/kernel_soundness/`에 위치한 Rust 규칙 레지스트리와 Verum 인벤토리는 38개의 규칙 식별자를 기술합니다.

| 인벤토리 상태 | 규칙 수 | 의미 |
|---|---:|---|
| `Proved` | 21 | Lean 및 Coq 모델이 전제로부터 선언된 규칙을 유도하는 로컬 도출을 보유합니다. |
| `UnverifiedFrameworkReference` | 7 | 구조적 규칙이 로컬 스키마 도출과 별도의 인용을 가집니다. 인용된 결과의 적용 가능성은 미검증 상태로 남습니다. |
| `Unsupported` | 5 | 실행 커널이 해당 연산을 거부하거나 명시된 추론을 승인하는 규칙이 없습니다. 내보내기에서 추론 규칙이 생략됩니다. |
| `ModelUnavailable` | 5 | 네이티브 검사에 모델에는 없는 정보가 필요합니다. 내보내기에서 추론 규칙이 생략됩니다. |
| `Admitted` | 0 | 내보내기 도구가 미해결 의무의 사유를 기록하고 해당 정리를 생략합니다. |

일곱 개의 참조는 의존 함수 형성, 람다 도입, 적용, 의존 쌍 타입 형성, 쌍 구성(pairing), 그리고 두 개의 투영(projection)에 수반됩니다. 연관된 Lean 및 Coq 규칙 보조정리(lemma)는 로컬 생성자를 사용합니다. 해당 보조정리의 의존성을 나열하는 증명 검사기는 이들이 사용하는 선언을 확인합니다. 프레임워크 식별자와 서지 인용은 신뢰 보고서에서 확인할 수 있습니다. [프레임워크 공리](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

다섯 개의 `Unsupported` 항목은 서로 다른 거부 사유에 해당합니다.

| 규칙 | 생략 사유 |
|---|---|
| `K_HComp`, `K_Glue` | 경계 및 일관성(coherence) 검사를 사용할 수 없기 때문에 네이티브 검사기가 합성(composition) 및 글루잉(gluing)을 거부합니다. |
| `K_Smt` | 불투명(opaque) 솔버 봉투(envelope)는 검사된 재구성(reconstruction)을 제공하지 않습니다. 커널은 솔버 태그를 인식하더라도 이를 거부합니다. |
| `K_Eps_Mu`, `K_Round_Trip` | 실행(enactment)에서 표현(articulation)으로 임의의 타입을 전이하거나 왕복(round-trip) 주장만으로 복구된 타입을 할당하는 것을 승인하는 네이티브 규칙이 없습니다. |

`ModelUnavailable`의 경우, 네이티브 진입점에서 그 구분이 드러납니다. 공리 참조는 공리 레지스트리에서 타입을 얻습니다. 귀납적(inductive) 형성은 선언 레지스트리와 매개변수 검사가 필요합니다. 양수성(positivity)은 생성자 인자에 대한 분석이 필요하며, 제거(elimination)는 등록된 선언과 대조하여 분기를 검사합니다. 오메가(Omega) 정제 형성은 양상 깊이(modal depth)에 대한 순서수 경계(ordinal bound)를 검사합니다. 모델에는 `K_FwAx`, `K_Inductive`, `K_Pos`, `K_Elim`, `K_Refine_Omega`에 대한 이러한 판단이 부재합니다. 추론 규칙을 생략하더라도 내보내기에서는 해당 연산의 항 구문(term syntax)을 기술할 수 있습니다.

## 각 백엔드가 검사하는 항목 {#what-each-backend-checks}

| 백엔드 | 범위 |
|---|---|
| Lean 4 | 지원되는 스키마를 귀납적 `Typing` 관계로 인코딩합니다. 규칙별 보조정리가 해당 생성자를 적용합니다. |
| Coq / Rocq | 지원되는 스키마를 귀납적 `Typing` 관계로 인코딩하고 해당 보조정리의 생성자 증명을 검사합니다. |
| Isabelle/HOL | 변수, 우주(universe), 의존 함수 및 의존 쌍에 대한 아홉 개의 구조적 규칙을 검사합니다. 증명 지원 범위는 해당 단편(fragment)에서 끝납니다. |
| Cubical Agda | 규칙 인벤토리를 표현하고 인용 및 생략 사항을 기록합니다. 규칙별 타이핑 증명은 제공하지 않습니다. |

정제(refinement) 도입의 경우, 선언된 전제에는 제안된 값으로 인스턴스화된 술어의 증거(witness)가 포함됩니다. 몫(quotient) 제거의 경우, 케이스 함수가 관계를 존중한다는 근거가 포함됩니다. 양상 논리곱(modal conjunction)의 경우, 모든 구성 요소가 타이핑 전제를 가지며 결론은 정렬 `Prop`을 가집니다. 치환의 건전성, 이러한 전제와 Rust 간의 대응 관계, 그리고 전체 미적분(calculus)의 무모순성은 별도의 메타이론적 의무입니다.

## 감사 실행하기 {#running-the-audits}

Verum 체크아웃 환경에서 Verum CLI가 경로에 잡힌 상태로 `core/` 프로젝트 디렉터리에서 다음 명령을 실행합니다. 첫 번째 명령은 선언된 지원 범위를 보고하고 `target/audit-reports/kernel-soundness/` 아래에 Lean 및 Coq 파일을 생성합니다. JSON의 `backend_models` 항목은 전체 38개 카탈로그 규칙 대비 타이핑 스키마 도출 개수를 집계합니다. Lean과 Coq은 각각 28개, Isabelle은 9개, Agda는 0개를 다룹니다. 권한 필드에는 `external_replay: "not_run"` 및 `implementation_correspondence: "not_established"`가 기록됩니다. 두 번째 명령은 분류, 인용 및 생략 사유를 나열합니다.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay`는 `target/audit-reports/kernel-soundness/` 아래에 Lean(`KernelSoundness.lean`), Coq(`kernel_soundness.v`), Isabelle(`KernelSoundness.thy`) 파일을 재생성한 다음, `lake build`를 통해 Lean을, `coqc`를 통해 Coq을, `isabelle build`를 통해 Isabelle을 호출합니다. `--backend`는 `lean`, `coq`, `isabelle` 또는 `all`을 받으며, 기본값은 리플레이 가능한 세 백엔드 모두입니다. `--format json`과 함께 사용하면 드라이버가 `target/audit-reports/kernel-soundness/external-prover-replay.json`도 작성합니다. `verification/external/lean/lean-toolchain`에 지정된 Lean 버전을 설치하십시오. `verification/external/agda/KernelSoundness.agda`에 있는 Agda 인벤토리는 이 CLI 리플레이 범위 밖입니다.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON 리플레이 판정 | 해석 |
|---|---|
| `SchemaElaborated` | 도구가 대상의 정의 및 가정 하에서 생성된 스키마를 수락했습니다. |
| `IouOnly` | 리플레이 드라이버가 명시적 승인(admission) 마커를 보고했습니다. |
| `HardError` | 리플레이가 실패했습니다. 보고서에 진단 출력이 포함됩니다. |
| `NotAvailable` | 선택한 도구 또는 해당 프로젝트를 찾을 수 없습니다. `--strict` 옵션을 사용하면 명령이 실패합니다. |

JSON 요약은 `execution_passes`와 `schema_elaboration_complete`를 구분합니다. 예를 들어, 증명기가 누락된 경우 정교화는 미완료 상태로 남으면서 권고(advisory) 수준으로 처리될 수 있습니다. 프로세스 결과와 함께 범위 필드도 함께 확인하십시오. 드라이버는 `axiom_dependencies: "not_inspected"` 및 `implementation_correspondence: "not_established"`를 보고합니다.

인증서 집합에 대해 실행 가능한 결정을 비교하려면 차분(differential) 검사기를 사용하십시오. 이 도구는 배치 내 각 입력에 대해 Rust와 Lean의 수락 또는 거부 여부를 비교합니다. 그 결과는 테스트된 인증서에 대해 적용됩니다. [차분 Lean 검사기](./differential-lean-checker.md)
