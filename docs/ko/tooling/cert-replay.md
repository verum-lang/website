---
sidebar_position: 20
title: SMT 인증서 검사
description: "Verum 문서: SMT 인증서 검사."
locale: "ko"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/ko/docs/tooling/cert-replay"
---

# SMT 인증서 검사 {#smt-certificate-inspection}

`verum cert-replay`는 SMT 인증서 형식을 검사하고 어댑터 결과를 수집합니다. 커널 전용(kernel-only) 어댑터는 본문 해시, 인식된 이론, 구문 및 등록된 규칙 이름을 검사합니다. 이 어댑터는 전제로부터 결론으로 이어지는 각 추론의 논리적 타당성을 검증하지는 **않습니다**. 따라서 성공 결과도 `Accepted`가 아니라 `StructuralOnly`입니다.

인증서에 거짓인 결론과 새로 계산되어 완벽히 일치하는 해시가 함께 들어 있을 수도 있습니다. 마찬가지로 `refl`이라는 이름을 인식한다고 해서 결론의 두 항이 실제로 같다는 것이 입증되지는 않습니다. 무결성과 규칙 이름 포함 여부 검사는 유용한 진단 도구이지만, 어느 쪽도 SMT 솔버를 신뢰 컴퓨팅 기반에서 제거하지는 못합니다.

네이티브 증명 항의 경우 두 개의 Verum 네이티브 체커를 모두 사용하여 정확한 명제를 검사하는 [네이티브 판단 리플레이](./native-proof-replay.md)를 사용하십시오.

## 명령어 {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay`와 `cross-check`는 항상 커널 검사 결과를 유지합니다. `--require-consensus`가 없는 `cross-check`를 포함하여 구조적 증거만 사용할 수 있는 경우 두 명령 모두 0이 아닌 종료 상태를 반환합니다. 실패 시에도 보고서는 일반 텍스트, JSON 및 Markdown 형식으로 제공됩니다. 요청된 어댑터나 도구가 누락된 경우에도 성공하지 않으며, `--require-consensus`를 제거하더라도 이러한 요구 사항을 우회할 수 없습니다.

외부 추론 리플레이 어댑터는 구현되어 있지 않습니다. 외부 솔버 리플레이 어댑터를 선택하면 해당 어댑터가 없음을 알리는 `Error`가 발생합니다. 솔버 실행 파일을 설치하더라도 어댑터가 구현되는 것은 아닙니다. 테스트 대역(test double)은 단위 테스트 빌드에만 존재하며 CLI에서 선택할 수 없습니다. 백엔드나 형식이 목록에 나열되어 있다고 해서 의미론적 리플레이가 지원되는 것은 아닙니다.

## 결과 권한 {#result-authority}

| 결과 | 의미 |
| --- | --- |
| `StructuralOnly` | 무결성과 구문을 검사했으나, 추론의 타당성은 확립되지 않음. |
| `Accepted` | 선택한 어댑터가 리플레이 성공을 보고함. 해당 어댑터의 구현과 신뢰 경계를 반드시 식별해야 함. |
| `Rejected` | 검사 또는 리플레이가 산출물을 거부함. 진단 단계를 확인해야 함. |
| `ToolMissing` | 요청된 어댑터를 실행할 수 없음. |
| `Error` | 리플레이가 사용 가능한 결과를 생성하지 못함. |

네이티브 정리 인증에는 정형식화된(well-formed) 명제, 이에 대해 검사된 증명 항, 명시적 가정, 그리고 소스로부터의 충실한 정교화(elaboration)가 필요합니다. 교차 형식 인증에는 이에 더해 명제를 보존하는 번역과 대상 시스템에서의 실제 검사가 필요합니다. 인증서 파일 이름이나 성공적인 내보내기 명령만으로는 이러한 의무가 입증되지 않습니다.
