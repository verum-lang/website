---
sidebar_position: 9
title: "리플렉션 타워 — 구조적 진단"
description: "선언된 유니버스 풋프린트와 유한 리플렉션 샘플을 검사하되, 이를 검증된 수학적 증명으로 오인하지 않도록 구분합니다."
slug: "/ko/docs/verification/reflection-tower"
locale: "ko"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# 리플렉션 타워 {#reflection-tower}

`verum audit --reflection-tower`는 선언된 규칙 풋프린트와 유한 리플렉션 샘플을 검사합니다. 이 명령은 무모순성, 메타 분류 안정화, 기수(cardinal) 상계, 또는 공(empty) 절대 계층에 대한 증명을 리플레이하지 않습니다. 관측된 모든 구조적 조건이 성립하더라도 그 증명 상태는 `structural_only`입니다.

이 구분이 보고서의 활용 방식을 결정합니다. 이 보고서는 메타데이터의 불일치나 샘플링된 계산의 드리프트를 드러낼 수는 있습니다. 그러나 유한한 인덱스 집합으로부터 보편 정리를 확립하거나, 인용을 증명으로 바꾸거나, 괴델의 불완전성 정리를 우회할 수는 없습니다.

## 각 단계가 설명하는 내용 {#what-the-stages-describe}

보고서는 리플렉션 모델의 이름 있는 네 단계를 유지합니다.

| 생성자 | 검사 대상 데이터 | 입증되지 않는 사항 |
|---|---|---|
| `Base` | 선언된 규칙별 공리 및 도달 불가능 기수(inaccessible-cardinal) 풋프린트. | 해당 규칙이 그 가정들로부터 도출 가능하다는 점. |
| `StableUnderUniverseAscent` | 선택된 유니버스 인덱스에서 샘플링된 증인 플래그. | 모든 인덱스에서의 안정화 또는 기반 이론들의 동치성. |
| `BoundedByOneInaccessible` | 선언된 기수 인덱스와 설정된 상한(ceiling)의 비교. | 전체 리플렉션 타워에 대한 상대적 무모순성 정리. |
| `AbsoluteBoundaryEmpty` | 모델에 기록된 경계 조건 및 문헌 인용. | 원 명제를 만족하는 수학적 대상의 부재. |

`ConstructiveMetaStabilisationWitness`와 같은 이름이나 `discharge`를 포함하는 레거시 필드는 모델 API에 속합니다. 이들의 불리언 값은 모델이 명명한 명제의 거주자(inhabitant)가 아니라 관측값일 뿐입니다. 권위 있는 증명 상태가 항상 이 값들과 함께 명시됩니다.

## 진단 실행하기 {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

이 명령은 `target/audit-reports/reflection-tower.json`을 생성합니다. 보고서에 검증되지 않은 증명 의무가 포함되어 있으므로 0이 아닌 종료 코드로 종료됩니다. 긍정적인 구조적 관측이 나왔다고 해서 증명 게이트가 통과되는 것은 아닙니다.

보고서는 `schema_version: 4`를 사용하며 다음 필드들을 구분합니다.

| 필드 | 의미 |
|---|---|
| `proof_status` | `structural_only`: 이 감사에서는 수학적 증명이 리플레이되지 않았습니다. |
| `load_bearing` | `false`: 구조적 진단은 명시된 의무를 해소하지 못합니다. |
| `structurally_consistent` | 검사된 구조적 조건들이 서로 일치하는지 여부. |
| `structurally_positive_stage_count` | 긍정적 진단을 받은 단계의 수. |
| `structurally_positive_sample_count` | 긍정적 진단을 받은 샘플 인덱스의 수. |
| `discharged_stage_count` | 0; 긍정적 단계 수의 별칭이 아닙니다. |
| `constructive_discharged_count` | 0; 긍정적 샘플 수의 별칭이 아닙니다. |
| `base_footprint.declared_footprint_within_ceiling` | 선언된 풋프린트가 설정된 상한 내에 들어오는지 여부. |

`stages`의 각 항목에는 `diagnostic_holds`, `proof_status: "structural_only"`, `discharges: false`가 포함됩니다. 레거시 `constructive_discharges_at_sampled_indices` 배열의 항목도 동일하게 분리되어 있습니다. 서지 참조와 소스 경로는 의도된 수학적 내용을 식별할 뿐, 그 번역이나 증명을 인증하지는 않습니다.

## 신뢰 경계 {#trust-boundary}

`VerificationVerdict::StructuralOnly`는 집계가 긍정적 진단을 증명으로 취급하는 것을 방지합니다. 다른 명제에 대해 수락된 인증서로 이 남은 의무들을 해소할 수 없습니다.

이러한 수학적 주장 중 하나를 확립하려면 정확한 형식 명제, 모든 가정, 그리고 그 명제에 대해 검사된 증명 항을 제공해야 합니다. 네이티브 증명 경로는 `verum_proof`의 치환 및 정규화 검사기를 사용하여 판단을 리플레이합니다. 소스 수준 인증에는 선택된 소스 선언의 충실한 정교화(elaboration)도 필요합니다. 두 경로 모두 리플렉션 모델의 플래그로부터 외부 정리를 도출하지는 않습니다.

구현은 `crates/verum_kernel/src/reflection_tower.rs`에 있으며, CLI 직렬화 및 종료 동작은 `crates/verum_cli/src/commands/audit.rs`에 있습니다.

## 관련 문서 {#related-documentation}

- [증명 정직성 감사](./proof-honesty.md): 증명 본문 형태 및 근거 목록.
- [증명 내보내기](./proof-export.md): 소스 대응 관계 및 인증서 경계.
- [커널 모듈 맵](./kernel-module-map.md): 서로 구분되는 검증 및 감사 표면.
- [감사 프로토콜](../architecture-types/audit-protocol.md): 게이트별 보고서 해석 방법.
