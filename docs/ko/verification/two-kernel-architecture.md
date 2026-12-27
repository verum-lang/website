---
sidebar_position: 8
title: 차분 커널 검증
description: "직접 검증과 NbE 증명 검사, 매니페스트 기반 정책 래퍼, 그리고 교차 구현 검증의 범위."
slug: "/ko/docs/verification/two-kernel-architecture"
locale: "ko"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# 차분 커널 검증 {#differential-kernel-verification}

Verum의 레지스트리는 동일한 인증서(certificate)에 대해 여러 검증 메커니즘을
실행합니다. 직접 검사기(direct checker)와 NbE 검사기는 서로 다른 알고리즘을
사용합니다. `kernel_v0` 슬롯은 추가 매니페스트 및 메타이론 정책 검사를 포함하여
직접 검사기를 감쌉니다. 이러한 구분은 비교를 통해 어떤 종류의 공유 결함을
드러낼 수 있는지를 결정합니다.

## 빠른 시작 {#quick-start}

Verum의 치환 검사기와 NbE 검사기 모두가 동일하게 검증하는 닫힌 산술 항등식을 확인해 보십시오:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. 왜 다중 커널인가? {#1-why-multiple-kernels}

독립적인 구현체들은 치환(substitution), 변환(conversion), 타입 부여 또는 우주(universe)
처리 결함으로 인해 서로 다른 판단을 내릴 수 있습니다. 유효한 인증서와 유효하지 않은
인증서 모두에 대해 이들을 비교하면 이러한 불일치를 재현 가능하게 만들 수 있습니다.
판단이 일치한다고 해서 공유된 명세 오류, 공유된 헬퍼 버그 또는 테스트되지 않은 사례가
배제되는 것은 아닙니다.

비교의 단위는 더 넓은 `verum_kernel` 크레이트가 표현하는 모든 기능이 아니라,
지원되는 프래그먼트(fragment) 내의 인증서입니다. 결과에는 참여한 구현체들과
선택된 제한 내에서 검사가 완료되었는지 여부가 명시되어야 합니다.

## 2. 신뢰 기반 커널 — 알고리즘 A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker`는 구현된 수송 제거자(transport eliminator)를 갖춘
의존 함수, 의존 쌍, 우주 레벨 표현식 및 항등 타입(identity type)을 포함하는
드 브루인(de Bruijn) `Term` 언어를 검사합니다. 이 검사기는 명시적인 시프팅(shifting)/치환
및 변환 검사를 수행합니다.

닫힌 `Certificate`는 항(term)과 주장된 타입(claimed type)을 포함합니다.
`Certificate::verify`는 빈 컨텍스트에서 주장된 타입과 항을 검사합니다.
임의의 SMT, 정제(refinement), 입방(cubical) 및 프레임워크 공리 노드는 이 언어에
포함되지 않습니다. [규칙 참조](./trusted-kernel.md)를 확인하십시오.

## 3. NbE 커널 — 알고리즘 B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe`는 평가에 의한 정규화(Normalisation by Evaluation,
NbE)를 사용하여 동일한 항 언어를 검사합니다. 항은 값과 클로저로 평가되며,
인용(quotation)은 비교를 위해 정규형(normal form)을 재구성합니다.

평가 및 바인더 처리 알고리즘은 직접 검사기와 다릅니다. 그러나 두 구현체는
레벨 헬퍼를 포함한 구문, 레벨 표현 및 오류 타입을 공유합니다. 따라서 공유된
우주 정규화의 결함은 양쪽 모두에 영향을 미칠 수 있습니다. “서로 다른 알고리즘”이라는
것은 유용한 공학적 특성이지, 완전한 구현 독립성을 주장하는 것은 아닙니다.

## 4. `kernel_v0` 매니페스트 검증기 — 알고리즘 C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify`는 다음 연산들을 수행합니다:

1. 직접 검사기인 `Certificate::verify`를 호출합니다.
2. 부트스트랩 매니페스트의 해제 상태(discharge-status) 정책을 검사합니다.
3. 선언된 메타이론 요구사항을 설정된 상한(ceiling)과 대조하여 검사합니다.
4. 해당 엄격 내장 함수(strict-intrinsic) 디스패치 결과를 검사합니다.

이 래퍼는 매니페스트 또는 정책의 드리프트(drift)를 탐지할 수 있습니다. 하지만
첫 번째 단계와 이미 공유하고 있는 잘못된 항 판정을 독립적으로 반박할 수는
없습니다. 또한 Verum 언어로 작성된 부트스트랩 코퍼스를 별도의 증명 검사기로
컴파일하여 실행하지도 않습니다. “알고리즘 C”라는 레이블은 변환의 세 번째
독립 구현이 아니라 레지스트리 슬롯을 가리키는 이름입니다.

권위 있는 구현은
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)에서
확인할 수 있습니다.

## 5. 차분 게이트 {#5-the-differential-gate}

의도한 바이너리를 선택한 상태로 Verum 체크아웃에서 다음을 실행합니다:

```bash
verum audit --differential-kernel --format json
```

감사는 `verum_kernel::canonical_battery`의 표준 배터리를 사용합니다.
레지스트리는 만장일치 수락, 만장일치 거부 또는 참여한 검사기들의 진단 정보와
함께 불일치를 보고합니다. 배터리에는 예상되는 거부 사례가 포함되어 있습니다.
모든 입력을 수락하는 것은 성공적인 감사가 아니라 결함입니다.

`verum check-proof file.vproof`는 직접 검사기를 사용하며, 전체 레지스트리를
암묵적으로 실행하지 않습니다. 다중 검사가 필요한 소비자는 선택한 비교 프로필을
호출하고 그 결과를 보존해야 합니다.

한 검사기에서 발생한 오류는 지원되지 않는 입력, 리소스 제한 또는 정책 제한을
반영할 수 있습니다. 다른 검사기가 유효하지 않은 정리를 수락했다고 주장하기 전에
구체적인 결과를 조사하십시오. 잘못된 형식의 인증서와 거짓인 수학적 명제 또한
서로 다른 주장입니다.

## 6. 변이 퍼징 레이어 {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

변이(mutation) 감사는 시드 인증서에 대한 변경 사항을 탐색하고 일치에 대한
반례를 보존합니다. 커버리지는 시드 코퍼스, 변이 연산 및 예산에 따라 달라집니다.
최소화된 불일치는 유용한 회귀(regression) 증거이지만, 불일치가 없다고 해서
계산 체계나 그 구현체가 철저하게 검증되었다는 뜻은 아닙니다.

교차 언어 비교를 위해서는 다음을 실행합니다:

```bash
verum audit --differential-lean-checker --format json
```

이는 Lean으로 작성된 실행 가능한 Verum 참조 검사기를 실행합니다. 이는
Lean에서 검사기의 건전성을 증명하는 것과는 다르며, 각 Verum 증명을 Lean 자체의
타입 이론에서의 유도(derivation)로 내보내는 것과도 다릅니다.
[Lean 비교 프로토콜](../architecture/differential-lean-checker.md)을 참조하십시오.

## 7. 활성 핀(Liveness pin) — 감사의 자체 검사 {#7-liveness-pin-the-audit-s-own-check}

의도적으로 항상 수락(always-accept)하는 검사기는 유용한 테스트 대역(test double)입니다.
이는 거부 대조군에서 반드시 불일치를 일으켜야 합니다. 이를 통해 하네스가 실제
결과를 비교하고 있는지 확인합니다. 긍정 대조군은 또한 망가진 항상 거부(always-reject)
구현이 성공한 것처럼 보이는 것을 방지합니다.

이러한 대조군은 프로덕션 권한과 분리하여 유지하십시오. 테스트 대역은 감사를
수행할 수 있지만, 정리를 승인하는 투표에 절대로 기여해서는 안 됩니다.

## 8. 실무에서 이것이 중요한 이유 {#8-why-this-matters-in-practice}

이론 관리 시스템에서 비교 영수증(receipt)은 아티팩트, 이를 검사한 메커니즘,
그 결과 및 불일치 여부를 식별합니다. 이는 정밀한 회귀 보고와 검사기 업데이트 후의
재검사를 지원합니다.
[Noesis 프로필](./knowledge-systems.md)은 이 증거를 기반 가정 및 변환 주장과
분리하여 유지합니다.

이 기법에는 선례가 있습니다. Lean 자체의 문서에도 독립적인 검사기 구현이
설명되어 있습니다. Verum의 기여는 다른 시스템에 독립적인 검사가 결여되어
있다는 주장이 아니라, 구현된 커버리지와 실질적인 통합을 기준으로 판단되어야 합니다.
[Lean 커널 문서](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. 신뢰 위임 {#9-the-trust-delegation}

수락된 각 인증서는 여전히 선택된 검사기의 정확성, 디코더 및 실행 환경에
조건부로 의존합니다. 알고리즘을 비교하면 일부 구현 실수에 대한 노출을 줄일 수
있습니다. 그러나 공유 코드, 컴파일러 또는 하드웨어 의존성을 제거하지는 못하며,
형식적 진술과 의도된 외부 주장 간의 대응 관계를 증명하지도 않습니다.

매니페스트 항목과 프레임워크 인용은 추가 가정을 문서화하며, 누락된 유도를
대신할 수 없습니다. 증명 검사, 가정 목록 및 컴파일 보존 증거를 서로 구분하여
유지하십시오.

## 10. 자체 호스팅 계약 {#10-self-hosting-contract}

자체 호스팅 검사기에는 Verum으로 작성된 실행 가능한 구현체, 고정된 부트스트랩/컴파일러
경로, 그리고 동일한 인증서 언어에 대한 비교 테스트가 필요합니다. 자체 컴파일과
메타이론에도 여전히 명시적인 신뢰 논증이 요구됩니다. 기존의 매니페스트 래퍼는
Verum으로 작성된 선언을 읽는 것만으로 이러한 속성을 확립하지 않습니다.

## 11. 상호 참조 {#11-cross-references}

- [증명 항 규칙](./trusted-kernel.md)
- [커널 신뢰 경계](../architecture/trusted-kernel.md)
- [프로세스 내 차분 프로토콜](../architecture/three-kernel-differential.md)
- [외부 증명기 리플레이](../architecture/external-prover-verification.md)
- [지식 시스템 검증 프로필](./knowledge-systems.md)
