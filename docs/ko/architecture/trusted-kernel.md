---
sidebar_position: 9
title: "커널 신뢰 경계"
description: "독립 실행형 verum_proof 이중 검사기(verum-native/1), verum_source_proof 프로세스 외부 경계, 포괄적인 verum_kernel CoreTerm 인프라, 그리고 인증서 리플레이, 솔버 증명 및 감사 레지스트리의 정확한 보장을 설명합니다."
locale: "ko"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/ko/docs/architecture/trusted-kernel"
---

# 커널 신뢰 경계 {#kernel-trust-boundaries}

Verum은 증명 구성과 증명 검사를 분리합니다. 이 경계는 하나의 실행 가능한
계약입니다: 특정 검사기가 특정 타입에서 특정 항을 수락합니다. 검사 스택은
세 개의 구별된 크레이트 — `verum_proof`, `verum_source_proof`, `verum_kernel` — 로
구성되며, 크레이트 이름만 언급해서는 어떤 신뢰 계약이 실행되었는지 식별할 수 없습니다.

아키텍처의 목표는 증명, 실행 가능한 프로그램 및 명시적 가정이 서로 연결된
시스템 언어를 구현하는 것입니다. 신뢰할 수 있는 연결을 위해서는 다음 인터페이스들을
구별해야 합니다.

| 인터페이스 | 크레이트 | 입력 및 권한 | 수락이 확립하는 내용 |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | 엄격한 JSON `Judgment`(`profile`, `statement`, `certificate`), `proof_checker`(치환 + WHNF)와 `proof_checker_nbe`(NbE) **모두**에 의해 검사됨 | 선택된 기반(`Intensional` 또는 옵트인 `FunctionExtensionality`) 아래에서 두 알고리즘 모두 `statement == claimed_type`에서 닫힌 `Term`을 수락함 |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | OS `setrlimit` 상한 및 월클록 감시가 적용된 격리 자식 프로세스에서의 동일한 `verum-native/1` 판정 | 동일한 이중 검사기 판정과 함께, 신뢰할 수 없는 입력을 호스트 프로세스로부터 격리하는 검증된 `WorkerReceipt` 제공 |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | 엄격한 `SourceRequest`(`verum-source-pi-id/1` 또는 `verum-source-finite/1`), 격리된 워커에서 `verum_fast_parser`로 파싱되어 `verum-native/1` 판정으로 정교화됨 | 정확한 UTF-8 소스 바이트와 스팬이 SHA-256 바인딩과 일치하고, 제한된 디코딩이 JSON 엔벨로프 및 `AdmissionLimits` 예산을 강제하며, 정교화된 판정이 `verum_proof`를 통과함; 컴파일러 로어링이나 네이티브 실행을 보증하지는 **않음** |
| `proof_checker::Certificate::verify` 및 `proof_checker_nbe::verify_certificate` | `verum_proof`(`verum_kernel`에서 재내보냄) | 닫힌 `Term` 및 `claimed_type` | 의존 함수, 쌍, 항등 타입, 1차/인덱스 데이터 타입 및 지역 정의에 대한 직접 단일 알고리즘 검사 |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | 더 넓은 이름 기반 `CoreTerm`, 컨텍스트 및 공리/귀납 레지스트리 | 해당 API의 규칙 및 등록된 가정 하에서의 수락 |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` 엔벨로프 및 예상 의무(obligation) 해시 | 엔벨로프 검사 및 목표 연결을 수행한 뒤, 규칙별 검증된 재구성이 가능해질 때까지 명시적 거부(`KernelError::UnsupportedSmtCertificate`) 반환 |
| 감사 레지스트리 및 `VerificationVerdict::StructuralOnly` | `verum_kernel` | 규칙 매니페스트, 인용 및 선언된 요구사항 | `Discharged` 정리 리플레이와 구별되는 구조적 검사 및 출처 기록(`StructuralOnly`) |

출처:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## 빠른 시작 {#quick-start}

외부 공리 없이 검증되는 닫힌 산술 정리를 실행 가능한 `main`과 함께 실행해 봅니다:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## 커널의 위치 {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum 소스 선언"] --> SP["verum_source_proof<br/>(격리 워커: pi-id/1 또는 finite/1)"]
    SP --> C["닫힌 verum-native/1 Judgment"]
    P["직접 인증서 생성기"] --> C
    C --> ADM["verum_proof::admission<br/>(엄격 디코딩 + 구조적 경계)"]
    ADM --> A["proof_checker (치환 + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(둘 다 일치해야 함)"]
    B --> V
    S["SMT 솔버 결과 + SmtCertificate"] --> R["verum_kernel 엔벨로프 + 해시 검사"]
    R --> W["거부됨: UnsupportedSmtCertificate"]
    F["프레임워크 선언 및 매니페스트"] --> T["VerificationVerdict::StructuralOnly"]
```

최소 인증서 경로에서는 전술(tactic) 탐색과 정교화(elaboration)가 올바른 타입의
항을 생성한다고 신뢰할 필요가 없습니다: 결과는 다시 검사됩니다.
그러나 항을 검사한다고 해서 그 주장 타입(`claimed_type`)이 사용자가 의도한
명제라는 것이 확립되지는 않습니다. 소스 명제, 임포트된 정의 및 인증서를
연결하는 것은 생성자와 소비자의 별도 의무입니다.

AST-to-minimal-goal 브리지는 정리 매개변수와 `requires` 절, 소스 함수 계약 및
소스 정제 타입을 명시적으로 거부합니다. 이러한 경로는 커널 목표를 구성하기 전에
`UnsupportedExpression`을 반환합니다. 명시적인 형식적 `VerificationGoal` 입력은
별도의 API로 남아 있습니다. 수락되는 단편과 거부 결과는
[소스-목표 경계](../verification/knowledge-systems.md#source-to-goal-boundary)를 참조하십시오.

## `verum_proof`와 `verum-native/1` 이중 검사기 {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof`(`#![forbid(unsafe_code)]`)는 독립 실행형 이식 가능
증명 항 검사기 크레이트이며, `verum_kernel::proof_checker`와
`verum_kernel::proof_checker_nbe`는 해당 모듈의 얇은 재내보내기입니다.

허용 진입점 `verum_proof::admission::replay`는 **`verum-native/1`** 프로파일에 대해
엄격한 다단계 파이프라인을 강제합니다(내포적(intensional); 검증기는 함수 외연성을 위해
`verum-native-funext/1`에 명시적으로 옵트인할 수도 있으며, 제출된 아티팩트는 선택된
프로파일을 조용히 강화할 수 없습니다).

1. **엄격한 디코딩 및 구조적 경계(`AdmissionLimits`)**: 재귀적 역직렬화 오버플로 없이
   최대 입력 바이트, 반복적 JSON 컨테이너 중첩 깊이, 노드 수 및 항 깊이를 강제하고,
   알 수 없거나 중복된 JSON 필드를 거부합니다.
2. **스코프 및 명제 바인딩**: 모든 드 브루인(de Bruijn) 변수가 해당 바인더 내에서 닫혀
   있는지, 그리고 `judgment.statement == judgment.certificate.claimed_type`인지를 검사합니다.
3. **이중 독립 항 검사**: 치환/WHNF 검사기(`Certificate::verify_with_foundation`)와
   평가에 의한 정규화 검사기(`proof_checker_nbe::verify_certificate_with_foundation`)
   **모두**를 실행합니다. `ReplayOutcome::Accepted`가 되려면 둘 다 성공해야 합니다.
4. **타입이 지정된 운영 결과 및 검사기 식별자**: 모든 실패는 명시적 `ReplayOutcome`
   (`Accepted`, `Rejected`, `Unsupported`, `ResourceExhausted`, `Inconclusive`)으로
   매핑되므로 정규화 연료(fuel)나 구조적 한계가 의미적 거부로 위장하지 않습니다.
   모든 `Report`는 허용 정책, 프로파일 및 검사기 소스에 대한 BLAKE3 `checker_identity()`
   다이제스트를 포함합니다.

신뢰할 수 없는 입력의 경우 `verum_proof::process`(및 `verum-proof` 바이너리)는
OS `setrlimit` 상한(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0`,
비-macOS Unix에서는 `RLIMIT_AS`)과 부모 월클록 감시가 적용된 격리 자식 프로세스에서
리플레이를 실행하고, 판정을 수락하기 전에 반환된 `WorkerReceipt`를 검증합니다.

## `verum_source_proof` 프로세스 외부 소스 경계 {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof`는 프로덕션 파서(`verum_fast_parser`)와 `verum_proof` 위에
옵트인 방식의 정확한 소스 정교화를 제공합니다.

- **두 가지 명시적 프로파일**: `verum-source-pi-id/1`은 선택된 최상위 `theorem`,
  `lemma` 또는 `corollary` 선언(예: `forall`로 작성된 의존 곱이나 명시적 항 적용
  `law(j)`를 통해 인스턴스화되는 메타 전용 랭크-2 의존 법칙 가설 `fn<i: meta X>() -> E(...)`
  포함; 단, 명시적 의미론이 필요한 속성이 있는 선언은 거부)을 정교화하며,
  `verum-source-finite/1`은 전칭 유한(total finite) 소스 단편의 계약을 검사합니다.
- **정확한 소스 바인딩**: 모든 `SourceReport`는 전체 소스 바이트의 SHA-256 다이제스트,
  정확한 UTF-8 선언 스팬, 정교화기 식별자 및 내장된 `verum-native/1` `Report`와
  `Judgment`(`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`)를 바인딩합니다.
- **프로세스 외부 격리 및 제한된 보고서 디코딩**: 신뢰할 수 없는 소스 요청은 서버나
  IDE 내부의 인프로세스가 아니라 제한된 워커 프로세스(`WORKER_LIMITS`, `verum-source-replay`
  바이너리)에서 실행됩니다. 호출자는 `SourceReport::decode_for(&bytes, &request)`
  (또는 `SourceReport::decode_bounded` + `validate_for`)를 통해 워커 출력을 디코딩하고
  검증합니다. 이 함수는 반복적 `O(1)`-스택 JSON 엔벨로프 검사(`REPORT_JSON_NESTING_LIMIT`)를
  수행하고 `AdmissionLimits` 구조적 경계를 강제하여 — 일반 스택에서도 128개보다 깊은
  JSON 컨테이너를 가진 유효한 증명 보고서를 처리하며 — 그 후 프로파일, 선언, 소스/스팬 해시,
  정교화기 식별자 및 네이티브 검사기 일관성을 검증합니다.
- **범위 제한**: 두 소스 프로파일 모두 컴파일러 로어링, 바이트코드 실행 또는 네이티브
  코드 생성을 보증하지 않습니다.

Pi/Id 증명 그래프에서 `verum-source-replay --modules-review` 명령은 검토할 목표를 제안합니다. 승인한 목표는 입력과 별도로 보관하세요. `verum-source-replay --modules-replay approved.json` 명령은 전체 가져오기 그래프를 이 목표와 대조하고 각 닫힌 판단을 같은 디렉터리의 `verum-proof` 프로그램에 전달합니다. 목표를 제안하는 것만으로는 정리가 검증되지 않습니다.

## CoreTerm 계산체계 {#the-coreterm-calculus}

두 항 언어는 서로 다른 역할을 합니다.

- **`proof_checker::Term`**은 드 브루인 인덱스, 우주 레벨 표현식, 의존 함수 및 쌍,
  항등 타입, 반사성(reflexivity) 및 끝점 인덱스 전송 제거자(endpoint-indexed transport eliminator)를
  사용합니다. 또한 의존 필드와 인덱스, 소유 생성자, 인덱스 귀납 및 검사된 지역 정의를 갖춘
  완전한 1차 데이터 타입 선언도 포함합니다. 임의의 `Axiom`, SMT, 정제 또는 큐비컬(cubical)
  생성자는 없습니다.
- **`term::CoreTerm`**은 정교화 및 검증 인프라에서 사용하는 더 넓은 이름 기반 바인더(named-binder)
  표현입니다. 여기에는 정제, 큐비컬 연산, 몫(quotient), 귀납 타입, 양상(modality) 및 등록된 공리도
  포함됩니다. 생성자가 존재한다고 해서 모든 표면 언어 사용이 최소 인증서 언어로 로어링된다는
  증명이 되지는 않습니다.

수락되는 단편에 대해서는 [증명 항 규칙 참조](../verification/trusted-kernel.md)를
참조하십시오. 소비자는 저장된 아티팩트가 어떤 계산체계를 사용하는지 명시해야 하며,
포맷 레이블을 변경하는 것만으로 두 가지를 상호 교환할 수 없습니다.

## 타이핑 규칙 {#typing-rules}

최소 인증서 검사기는 빈 컨텍스트에서 시작합니다. 주장 타입(`claimed_type`)을
검증하고, 증명 항의 타입을 추론한 다음, 변환(conversion)을 검사합니다. 우주 레벨과
의존 치환은 이 검사의 일부입니다. 수락된 열린 컨텍스트(open-context) 판정은 해당
컨텍스트를 조건으로 하며, 가정이 해소(discharge)되거나 추상화될 때까지 닫힌
정리가 아닙니다.

이름 기반 `verify_full`은 공리 레지스트리를 받고, `verify_with_inductives`는 귀납
레지스트리도 받습니다. 이들의 신뢰 경계에는 해당 경로에서 사용된 검사된 선언과 명시적
가정이 포함됩니다. 레지스트리 감사가 성공했다고 해서 전체 명제에 대해 특정 증명을
검사하는 것을 대체할 수는 없습니다.

이름 기반 `CoreTerm::Refine`의 경우, 형성(formation)에는 우주 내의 기반 타입과
정제 바인더로 확장된 컨텍스트 내에서 `Prop` 타입을 가지는 열린 술어가 필요합니다.
검사기는 추론된 술어 타입을 정규화하고 깊이 제한을 독립적으로 강제합니다. 일반 불리언,
데이터 값, 타입 또는 다른 명제의 증명이 명제 자체를 대체할 수 없습니다. 불리언 소스 술어는
이 경계 이전에 명제로의 검사된 반영(reflection)을 거쳐야 합니다. 형성은 정제가 하나의
타입임을 확립할 뿐, 그 거주자(inhabitant)를 제공하거나 술어의 인스턴스를 증명하지는 않습니다.
이 규칙은 별도의 이식 가능 인증서 계산체계를 정제 생성자로 확장하지 않습니다.

## substitute 함수 {#the-substitute-function}

최소 검사기는 드 브루인 시프팅 및 치환을 통해 변수 포획 회피(capture avoidance)를
구현합니다. 더 넓은 `CoreTerm` 구현은 이름 기반 바인더와 새로운 이름 생성(fresh-name generation)을
사용합니다. 두 알고리즘은 서로 다른 캐리어에서 동작하며 별도로 테스트됩니다.

치환 테스트는 구체적인 구현 결함을 탐지할 수 있습니다. 완전한 메타이론적 보존 정리는
추가로 허용 가능한 모든 입력, 컨텍스트 및 축약을 관련짓습니다. 이들은 서로 다른 형태의
증거입니다.

## 정의적 동등성 {#definitional-equality}

변환은 선택된 검사기와 사용 가능한 환경에 따라 달라집니다. 더 넓은 정규화기(normalizer)는
레지스트리가 제공될 때 투명한 레지스트리 정의를 펼칠 수 있지만, 불투명한 공리는 불투명하게
남습니다. 따라서 레지스트리를 추가하면 레지스트리 없는 호출에서는 확립할 수 없는 동등성을
성립시킬 수 있습니다. 정규화 코드를 공유한다고 해서 진입점들이 상호 교환 가능해지는 것은
아닙니다.

제한된 검사기는 변환을 완료하지 못할 수 있습니다. 소비자는 명제가 거짓이라고 추론하기보다
그 리소스 결과를 그대로 유지해야 합니다. 저장된 검증 증거에서 이 구별을 유지하는 방법은
[지식 시스템 프로파일](../verification/knowledge-systems.md)에 명시되어 있습니다.

## `AxiomRegistry` {#axiomregistry}

레지스트리는 이름 기반 선언, 선언된 타입 및 프레임워크 출처를 기록합니다.
투명한 정의와 불투명한 가정은 서로 다른 역할을 합니다: 정의에는 검사할 본문이 있고,
공준(postulate)은 가정할 수 있는 범위를 확장합니다. 서지 참조는 가정의 출처를
설명할 뿐, 그 가정을 확립하는 증명 항이 아닙니다.

기반 프로파일 분류는 선언된 비호환성과 미해결 인용을 드러낼 수 있습니다.
그러나 임의의 기반들 사이의 상대적 무모순성을 증명하거나 충실한 해석을 구성하지는
않습니다.

## SMT 인증서 {#the-smt-certificate}

`SmtCertificate`는 엔벨로프 버전, 백엔드 식별자, 트레이스 바이트, 의무 해시 및
진단 메타데이터를 포함합니다. 실행 가능한 커널은 `UnsupportedSmtCertificate`를 보고하기 전에
엔벨로프를 검증합니다: 불투명한 솔버 출력에는 검사된 재구성이 없으며 공리 증인이나
증명을 생성할 수 없습니다. 잘못된 형식의 엔벨로프는 해당 특정 검증 오류를 유지합니다.

`replay_smt_cert_with_obligation`은 추가로 지원되지 않는 증거를 거부하기 전에
전달된 예상 해시를 비교합니다. 이는 다른 의무에 대한 엔벨로프를 탐지합니다; 해시가
일치하더라도 그것은 증명이 아니며 솔버의 결과를 수락할 권한을 부여하지도 않습니다.
예상 해시는 인증서 자체가 아니라 소비하는 목표에서 와야 합니다.

수락을 위해서는 정확한 의무에 적용된 규칙별 검사된 재구성 또는 검증된 결정 절차가
필요합니다. 솔버 진단 정보와 트레이스는 조사를 위한 유용한 증거로 남지만 최소 `.vproof`
도출은 아닙니다. 추상 규칙 목록은 `K_Smt`를 `Unsupported`로 기록하며 내보낸 추론 규칙과
정리 집계에서 제외합니다. `verum_kernel::verdict`에서 구조적 검사, 매니페스트 감사 및
인용 검사는 `VerificationVerdict::Discharged`와 명시적으로 분리된
`VerificationVerdict::StructuralOnly`를 보고하므로, 진단 관찰이 절대 정리 해소(discharge)
권한을 부여하지 않도록 합니다.

## TCB 열거 {#tcb-enumeration}

닫힌 최소 인증서의 경우 실행 경계에는 선택된 검사기, 인증서 디코더, 호스트
툴체인/런타임 및 머신이 포함됩니다. 의미 경계에는 추가로 `claimed_type`과
사용자가 의도한 명제 간의 대응 관계가 포함됩니다.

더 넓은 경로는 레지스트리, 솔버 증명, 외부 증명 가정 또는 컴파일 의미론 등 자체
가정을 추가합니다. 이러한 의존성을 결과에 계속 첨부하십시오. 자체 호스팅(self-hosting)은
구현 언어를 바꿀 뿐, 그 자체로 컴파일러 신뢰를 제거하거나 무모순성을 확립하지는 않습니다.

`KernelV0Kernel`은 부트스트랩 매니페스트와 선언된 메타이론 요구사항을 검사하기 전에
직접 인증서 검사기를 호출합니다. 따라서 독립적인 제3의 항 검사 알고리즘이 아니라
정책 검사를 추가합니다. [차분 검증](../verification/two-kernel-architecture.md)을 참조하십시오.

## 테스트 커버리지 {#test-coverage}

Verum 언어 체크아웃에서 다음을 실행합니다.

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

감사 명령은 선택된 경로의 `verum` 바이너리를 사용합니다. 해당 바이너리의 식별자를
기록하고 긍정 제어 및 거부 제어를 보고서와 함께 보관하십시오. 테스트 스위트 통과는
실행된 사례에 대한 증거를 제공하지만, 깨끗한 매니페스트나 검사기 간의 일치가 전체 구현의
건전성에 대한 증명은 아닙니다.

## 함께 보기 {#see-also}

- [지식 시스템 검증 프로파일](../verification/knowledge-systems.md)
  — 재현 가능한 검사 및 Noesis 통합 계약.
- [신뢰 증명 항 검사기](../verification/trusted-kernel.md)
  — 규칙, 인증서 언어 및 한계.
- [외부 증명기 검증](./external-prover-verification.md)
  — 외부 도구 수락이 확립하는 내용.
- [검증 파이프라인](./verification-pipeline.md)
  — 컴파일러 측 통합.
