---
sidebar_position: 9
title: "증명 내보내기"
description: "Verum 문서: 증명 내보내기."
locale: "ko"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/ko/docs/verification/proof-export"
---

# 증명 내보내기 {#proof-export}

`verum export`는 현재 출력 파일을 생성하기 전에 Lean, Coq, Dedukti, Metamath 및 Agda
증명 대상을 **거부**합니다. 프로젝트 내보내기는 아직 정확한 타입 지정 소스 명제를
이러한 렌더러로 전달하지 못합니다. `axiom name : Prop`, `sorry`, `Admitted` 또는
알 수 없는 증명 본문을 출력하는 것은 해당 명제를 입증하지 못합니다. 소스 인용이나
출처 사이드카(provenance sidecar) 역시 누락된 변환을 복구할 수 없습니다.

이 거부는 사용자가 선택한 기존 출력을 보존하고 명시적인 미지원 진단을 방출합니다.
명령을 반복 실행해도 이전 아티팩트를 덮어쓰거나 스캐폴드로 조용히 대체하지 않습니다.
기존 스캐폴드는 이전에 저장된 위치에 미완료 마이그레이션 입력으로 남아 있습니다.

## 구별되는 아티팩트 {#distinct-artifacts}

| 아티팩트 | 의미 |
|---|---|
| `verum-native/1` 판단(judgment) | 이식 가능한 검사기로 리플레이되는 정확한 네이티브 명제 및 인증서 |
| `verum-native-funext/1` 판단 | 명시적으로 선택된 의존 함수 외연성 하에서의 네이티브 리플레이 |
| `verum-source-pi-id/1` 캐리어 | 명시적 논리 프로필 하에서 정교화(elaborate)된 실제 소스 및 선택된 선언 |
| `verum-source-finite/1` 캐리어 | 전체 입력 네이티브 판단으로 정교화된 실제 유한 함수 본문 및 계약 |
| `.vproof` | 자체 입력 계약 하에서 `check-proof`가 수락하는 최소 닫힌 인증서 |
| `SmtCertificate` | 별도의 리플레이 신뢰 경계를 갖는 솔버 엔벨로프; 구조적 리플레이는 증명 권위가 아님 |
| Typed IR | 프로그램 표현이며, 외부 정리 증명이 아님 |
| OWL 2 출력 | 온톨로지 표현이며, 자동으로 소스 계약의 증명이 되지 않음 |
| 과거 출처 사이드카 | 소스 귀속 정보이며, 정리 인증서가 아님 |

유지되고 있는 외부 렌더러들은 구현 구성 요소일 뿐, 활성화된 프로젝트 증명 승인 경로가 아닙니다.
지원되는 적용(application)은 모든 명시적 인자를 보존합니다. 렌더러는 충실히 변환할 수 없는
중간 명제, 스코프 바인딩 또는 제네릭 인스턴스화를 거부하며, 이러한 단계를 생략하고 최종 결론만
증명할 수 없습니다. 서식 지정 테스트만으로는 대상 검사기의 수락 여부를 입증하지 못합니다.
표적 독립 Lean 대조군은 실제로 렌더링된 적용을 검사하고 잘못된 인자를 가진 동일한 적용을 거부합니다.
이것이 일반적인 변환 건전성(soundness)을 입증하는 것은 아닙니다. 오늘날 소스/네이티브 검사를 위해서는
[지식 시스템 프로필](./knowledge-systems.md) 또는 명시적인
[유한 소스-함수 프로필](../tooling/native-proof-replay.md#finite-source-function-contracts)을 사용하십시오.

## 증명 대상 활성화를 위한 조건 {#conditions-for-enabling-a-proof-target}

완전한 변환은 바인더, 유니버스, 의존 타입, 전제, 정의 및 허용된 공리를 포함한 전체 소스 명제를
보존해야 합니다. 증명 항은 변환된 명제에 거주(inhabit)해야 하며, 명제 자체가 그 명제의 증명이 아닙니다.
대상 검사기는 선언되지 않은 가정이나 허용된 구멍(admitted hole) 없이 해당 항을 리플레이해야 합니다.
소스/대상 식별자와 검사기 결과는 보존되어야 합니다.

증명 보존은 기초들의 보존성(conservativity), 충실성(faithfulness) 또는 동등성(equivalence)보다 약한 속성입니다.
이러한 속성들은 각각 고유한 증명이 필요하며, 단일 프레임워크 레이블로는 그중 어느 것도 입증할 수 없습니다.

프로젝트 승인 게이트는
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)에 있습니다.
독립 소스 정교화기(elaborator)는
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)에 있습니다.
