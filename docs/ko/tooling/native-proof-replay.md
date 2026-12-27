---
sidebar_position: 21
title: 네이티브 증명 리플레이
description: "Verum 문서: 네이티브 증명 리플레이."
locale: "ko"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/ko/docs/tooling/native-proof-replay"
---

# 네이티브 증명 리플레이 {#native-proof-replay}

`verum_proof`는 Verum의 네이티브 항 검사기(term checker)에 대한 이식 가능한
구현입니다. 컴파일러 커널이 이 구현을 재내보내기(re-export)하므로 임베디드 통합과
컴파일러 소비자는 동일한 규칙을 사용합니다. 이 패키지는 컴파일러, LLVM 또는 SMT
솔버를 필요로 하지 않습니다.

## 빠른 시작 {#quick-start}

`verum-native/1` 아래에서 `verum_proof`가 검사하는 다형적 항등 판단에 대응하는 실행 가능한 Verum 코드를 실행해 보십시오:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## 정확한 판단 {#exact-judgment}

`verum-native/1` 프로파일은 닫힌 판단(closed judgment) `term : statement`를
허용합니다. 해당 항(term)은 의존 함수, 의존 쌍, 우주(universe), 그리고 제거
규칙(elimination)이 있는 항등 타입(identity type)을 지원합니다. 변수는 드
브루인(de Bruijn) 인덱스를 사용합니다. 명명된 우주 변수는 형식 매개변수이며,
메타데이터에서 임의의 항 공리를 가져오지 않습니다.

판단에는 독립적으로 제공된 `statement`와 `term`, `claimed_type`, 그리고
비활성(inert) `metadata`를 포함한 `certificate`가 들어 있습니다. `statement`는
디코딩된 주장 타입(`claimed_type`)과 정확히 일치해야 합니다. 치환
검사기(substitution checker)와 평가에 의한 정규화(normalization-by-evaluation,
NbE) 검사기 모두가 이를 수락해야 합니다. 검사에는 추론된 타입과의 비교뿐만 아니라
주장된 타입의 적형성(well-formedness) 확인도 포함됩니다.

이 완전한 예제는 첫 번째 우주에 있는 모든 타입이 항등 함수를 가진다는 것을
증명합니다:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

이를 `identity.json`으로 저장한 다음 Verum 소스 트리에서 다음을 실행합니다:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

이 프로세스는 하나의 JSON 보고서를 출력합니다. 성공 보고서에는
`outcome: "accepted"`, `accepted: true`, `diagnostic: null`, 논리 프로파일, 그리고
정확한 검사 소스에서 파생된 식별자가 포함됩니다. 또한 보고서는 선택된 허용
한도(admission limits)를 기록하며, 격리된 리플레이의 경우 요청된 프로세스 정책 및
설치된 OS 상한도 함께 기록합니다. 실패 시에는 0이 아닌 종료 코드로 종료합니다.
검사기 식별자는 재현성을 지원할 뿐, 디지털 서명이나 검사기 건전성(soundness)에
대한 증명은 아닙니다.

## 정의적 동등성 {#definitional-equality}

의존 함수의 경우 변환(conversion)은 동일한 새 바운드 인자에서 양쪽을 비교합니다.
예를 들어 `g c`가 함수라면 `λx. g ((λy. c) x) x`와 `g c`는 정의적으로
동등합니다(definitionally equal). 내부 적용은 `c`로 축약됩니다. 이를 `x`로
치환하면 실제 의존성이 유지되므로 임의의 `g`에 대해 반사성(reflexivity)만으로는
해당 동등성을 확립할 수 없습니다. 내포적(intensional) 프로파일은 반사성에 의해 첫
번째 동등성을 허용합니다.

우주 매개변수는 자연수 범위에서 독립적으로 변합니다. 두 레벨 표현식은 모든
대입(assignment)이 동일한 값을 줄 때 정확히 동등합니다. 예를 들어
`max(u, u + 1)`은 `u + 1`과 같습니다. `max(u, v)`와 `u` 표현식은 `v > u`일 때 서로
다릅니다. 컴팩트 오프셋은 와이어 정수 경계(wire integer boundary)를 넘어서도
수학적 값을 유지합니다.

## 함수 외연성 {#function-extensionality}

별도의 `verum-native-funext/1` 프로파일은 의존 함수 외연성(dependent function
extensionality)을 추가합니다. `FunExt` 항은 `function_type`, `lhs`, `rhs`,
`pointwise`를 제공합니다. 함수 타입 Π(x : A). B(x)에 대해 검사기는 두 함수가 모두
해당 타입을 가지며 모든 x에 대해 Id(B(x), lhs(x), rhs(x))의 증명이 있음을
요구합니다. 그런 다음 Id(Π(x : A). B(x), lhs, rhs)를 생성합니다. 임의의 정의역과
의존 공역 패밀리가 지원되며, 유한한 수의 입력을 테스트하는 것으로는 이 전제를
충족할 수 없습니다.

검증기는 기반(foundation)을 명시적으로 선택해야 하며, 판단은 해당 정확한
프로파일을 명시해야 합니다:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

임베디드 호출자는 `process::replay_with_foundation`을 통해
`Foundation::FunctionExtensionality`를 선택합니다. 기본 리플레이 및 인증서 API는
내포적(intensional)으로 유지됩니다. 메타데이터와 제출된 프로파일 이름만으로는 추가
원리를 활성화할 수 없습니다. 성공 보고서에는 선택된 프로파일이 기록됩니다.

외연성 증명은 불투명(opaque)하게 유지됩니다. 즉, 양 끝점(endpoint)이 동일하더라도
반사성으로 축약되지 않습니다. 이 규칙은 동등성 반영(equality reflection)이나 증명
무관성(proof irrelevance)을 추가하지 않습니다. 두 네이티브 알고리즘과 독립적인
Lean 검사기 모두 의존 전제를 검증합니다. 직접적인 Lean 정식화는 `funext`를
사용하며, 그 기반 감사(foundation audit)는 `Quot.sound`를 보고합니다. 이는
명시적인 기반 가정(foundational assumption)이지, 프로젝트별 공리나 전체 검사기
건전성에 대한 증명이 아닙니다. `verum-source-pi-id/1` 하에서의 소스 정교화(source
elaboration)는 여전히 내포적이며, 이 네이티브 기능은 소스 `funext` 택틱을 추가하지
않습니다.

## 유한 소스 함수 계약 {#finite-source-function-contracts}

명시적 `verum-source-finite/1` 프로파일은 일반 함수 본문을 `requires` 및 `ensures`
절과 연결합니다. 이 프로파일은 불리언(Boolean) 값과 필드가 없는 닫힌 배리언트
타입, 불변 지역 변수, 가드 없는 완전한 `match`, 조건문, 그리고 계약된 헬퍼를
포함한 지역 헬퍼에 대한 비순환(acyclic) 호출을 허용합니다. 생성자는 선언 타입으로
한정되어야 합니다. 이 프로파일의 동등 연산자는 불리언을 비교하며, 배리언트 관계는
패턴 매칭을 사용할 수 있습니다.

예를 들어 `publish`의 분기는 `finish`의 요구 사항을 확립합니다:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

생성자(producer)는 각 실제 함수 본문을 번역하고 계산된 값을 사후 조건의 `result`에
바인딩합니다. 계약된 각 함수에 대해 입력 생성자의 모든 조합에 대해 사전 조건들의
논리곱이 사후 조건들의 논리곱을 함의한다는 증명을 구성합니다. 사전 조건이 있는
헬퍼에 대한 각 호출은 해당 호출이 실행될 때마다 요구 사항이 성립한다는 별도의
증명을 제공합니다. 이러한 의무(obligation)에는 함수 본문의 호출뿐만 아니라 계약
내의 호출도 포함됩니다.

의무는 평가 순서를 따릅니다. `if`, `match`, `&&`, `||`는 자신이 선택하는 분기를
가드하며, 함수 인자와 지역 초기화식은 그 값이 사용되지 않더라도 조급하게(eager)
평가됩니다. 계약 절은 순서가 정해진 단락(short-circuit) 논리곱을 형성합니다. 사전
조건을 평가하는 데 사용되는 호출은 해당 사전 조건이나 이후 절을 가정할 수
없습니다. `requires`가 없는 헬퍼는 호출자가 상수 인자를 제공하더라도 모든 입력에
대해 자체 호출을 정당화해야 합니다.

완전한 의존 귀납법(dependent induction)이 모든 입력 경우를 제공하며, 두 네이티브
검사기는 축약(reduction)을 통해 리프(leaf)를 검증합니다. 헬퍼 계약, 호출 요구
사항, 그리고 선택된 함수의 계약은 하나의 균형 잡힌 의존 쌍(dependent-pair) 증명
번들을 형성합니다. 모든 구성 요소를 검사해야 합니다. 즉, `ensures true`는 유효하지
않은 호출이나 거짓된 헬퍼 약속을 숨길 수 없습니다. 호스트 불리언 결과나 의무 상태
필드 어느 것도 증거를 대체하지 못합니다. 독립적인 Lean 리플레이는 동일한 인증서를
검사하며, 직접 Lean 번역은 출력된 증명 항을 검사합니다.

`"profile": "verum-source-finite/1"` 및 `"declaration": "publish"`를 포함한
요청에서 전체 예제를 `source`로 제출하십시오:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

사전 조건이 어떤 입력이라도 허용하는지 확인하려면, 이 옵션을 지원하는
워커(worker)와 함께 `verum-source-replay --check-requires < request.json`을
사용하십시오. 위 예제에서 `finish`를 선택합니다. 증인(witness)은 `ready = true`를
가져야 합니다. 계약 판정(verdict)과는 별도로
`implementation.requires_evidence.status`를 읽으십시오. `inhabited` 값에는 검사된
인자 튜플이 포함되며, `empty`는 조건을 충족하는 튜플이 없음을 증명하고,
`inconclusive`는 문제를 미결 상태로 둡니다. `publish`를 선택하면 진입 사전 조건이
없으므로 `unconditional`이 반환됩니다.

성공 보고서에는 닫힌 판단, 번역된 함수와 그 타입, 정확한 소스/선언 해시, 그리고
증명에 사용된 헬퍼 및 타입 선언의 해시가 포함됩니다. `implementation.obligations`
항목은 소유자, 종류(kind), 그리고 호출 의무의 경우 정확한 호출 범위와
피호출자(callee)로 각 번들 구성 요소를 식별합니다. 실패한 구성 요소는 진단 소스
범위에서 호출 또는 함수 계약을 식별합니다. 선택된 함수에는 명시적 사후 조건이
있어야 합니다. 지원되지 않는 구문은 사용되지 않는 인자나 도달할 수 없는 분기에서도
거부됩니다. 입력, 증명, 프로세스 또는 출력 예산을 소진하면 결과는
미결(inconclusive)이 되며, 증명이나 반례를 절대 확립하지 않습니다.

자식 프로세스의 경과 시간과 상주 메모리 사용량을 감시하려면 `verum-source-replay --supervised < request.json`을 실행합니다. 사전 조건도 검사하려면 `--supervised --check-requires`를 사용합니다. `verum-source-supervised/1` 형식의 기록에서 `worker.requested`는 요청한 제한을, `worker.installed`는 운영 체제에서 확인한 제한을 나타냅니다. 확인할 수 없으면 `worker.installed`는 `null`입니다.

먼저 전체 판정인 `outcome`을 확인하십시오. 자원 소진은 `resource_exhausted`, 거부는 `rejected`, 미지원은 `unsupported`로 표시됩니다. 계약 자체가 증명되었더라도 사전 조건 검사가 끝나지 않으면 `accepted`가 될 수 없습니다. 직접 검사 결과가 있으면 `report`에 담깁니다. 네이티브 검사는 소스 코드 검사 프로세스 안에서 실행되므로 `report.native.worker`는 `null`입니다. 별도의 네이티브 검사 기록을 얻으려면 `report.judgment`를 `verum-proof`에 전달합니다.

[전이 픽스처](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)는
불변식 보존과 점별 정제(pointwise refinement)를 일반 Verum 함수로 표현합니다.
[계약된 호출 픽스처](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)는
중첩된 헬퍼와 가드된 호출을 추가합니다. 두 픽스처 모두 진입점 사전 조건을 충족하는
모든 입력에 대한 실행 가능한 검사를 포함합니다.

이 증명은 명시적 사전 조건 하에서 번역된 소스 계약을 확립합니다. 해당 사전 조건이
만족 가능하다거나 계약이 의도된 모든 요구 사항을 포착한다는 것을 확립하지는
않습니다. 헬퍼 정의는 번역된 계산에 남아 있으며, 이는 불투명 모듈 증명
재사용(opaque-module proof reuse)이 아닙니다. 소스 정교화기(source elaborator)는
신뢰 경계의 일부이며, 컴파일러 하향 변환(lowering), 실행 가능한 동작, 힙 소유권,
스케줄링 및 활성(liveness)에는 별도의 대응 논증(correspondence argument)이
필요합니다. 이 프로파일은 산술 연산, 변이(mutation), 재귀, 외부 호출, 그리고
속성(attribute)이 있거나 컨텍스트에 의존하는 선언을 거부합니다. 순환 명세는 재귀
본문과 함께 거부됩니다. Studio에서 **Execution options**를 열고 **Proof scope**
아래에서 **Finite function contract**를 선택한 뒤, **Proof declaration** 아래에
함수 이름을 입력하십시오. **Check a declaration**은 해당 정확한 프로파일을
사용하며, **Logical theorem**은 별도의 내포적 정리 프로파일을 선택합니다. 검토된
에이전트 도구들도 동일한 명시적 `proof_profile` 선택을 허용합니다.

## 가역적 관측과 판독 {#reversible-observations-and-readouts}

리플레이 배터리 `verification/certificates/check_adaptive_observation.py`는 소스를
유지하면서 XOR 관측을 추가하고, 리프트(lift)를 두 번 적용하여 원래 상태를
복구하고, 증명된 정제를 통해 판독값(readout)을 전송하는 보편 법칙을 검사합니다.
부분 판독은 부재(absence)를 포함한 완전한 `Option` 값을 보존합니다. 분리된
파이버(separated-fibre) 정리는 서로 다른 대상을 병합하는 관측이 왜 두 대상을 모두
재구성할 수 없는지 증명합니다.

이 증명들은 독립적인 우주 레벨을 가진 임의의 타입과 함수에 대해 전칭
양화(quantify)합니다. 함수 값 리프트 법칙은 명시적 외연성 기반을 사용하며, 다른
법칙들은 내포적 상태로 남습니다. 대조군(control)은 소스 소거, 상수 판독을 통한
임의 비트 재구성, 그리고 필수 증거 누락을 거부합니다. 대응하는 Lean 소스는
`VerumExternalReplay/AdaptiveObservation.lean`입니다. 두 리플레이 모두 런타임
코드의 번역, 유한 물리 레지스터, 실행 비용 또는 통계적 위험 보장을 확립하지는
않습니다.

## 행동 조건부 관측 인자 {#action-conditioned-observational-factors}

Lean 리플레이 모듈
[ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)은
구체적 상태(concrete state)에서 추상적 상태(abstract state)로의 투영(projection)을
검사합니다. 이 모듈의 `Factor` 계약은 의미적 미정의(semantic undefinedness)를
포함하여 모든 행동과 모든 질의의 결과를 보존합니다. 이러한 1단계 법칙은 모든 유한
행동 시퀀스 하에서 동작을 보존합니다. 구체적 상태는 무한할 수 있습니다. 즉,
보편적으로 증명된 카운터 투영도 여전히 유한한 추상 상태 공간을 가질 수 있습니다.

`check_sound`는 구체적 상태, 행동 및 질의에 대한 완전한 커버리지를 요구합니다.
샘플링된 행에 대한 검사가 성공하더라도 그러한 커버리지를 제공하지는 않습니다. 무한
정의역의 경우, 계약에는 보편 증명이나 닫힌 불변식에 대한 정당화된 제한이
필요합니다. 검사기 소진과 자원 중단은 미결 상태로 남으며, 의미적 미정의를 대신할
수 없습니다.

유한 상태 공간이 자율적인 유한 시계(finite clock)를 함의하지는 않습니다. 단일 상태
변환기(transducer)도 경계가 없는 외부 경과 시간(age)을 그대로 되돌려 보낼 수
있습니다. `Separating`은 추가적으로 서로 다른 추상 상태가 구별 가능한 미래 동작을
가져야 함을 요구합니다. 이는 모든 추상 상태의 도달 가능성을 증명하지 않고 투영의
상(image)에서 동작 클래스를 식별합니다. 시계 가분성(clock divisibility)에는 가환
위상 행동(commuting phase action)과 증명된 닫힌 세계 시계(world clock)가
필요합니다. 그 주기를 단위군 위수(unit-group order)와 연관 지으려면 별도의 군 및
구현 대응 논증이 필요합니다.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)는
구체적 상태에 소스 환경을 포함합니다. 증인은 선언된 세계의 커버리지, 완료된 행동과
그 전이의 일치, 그리고 모든 읽기의 보존을 요구합니다. 따라서 항등 행동을 포함한
모든 세계 행동 관계를 관측자에게 전송합니다. 외부 입력에 대한 의존성은 그 입력이
이 계약을 준수할 때 유효할 수 있습니다. 해당 위상을 가진 두 경과 시간의 읽기 값이
서로 다르다면 절대 경과 시간 읽기는 반복되는 위상으로 하강할 수 없습니다. 시계
가분성은 추가로 증명된 위상 증가와 실제 세계 닫힘(closure)을 요구하며, 내부
프로그램 순환만으로는 둘 중 어느 것도 제공하지 못합니다.

이들은 Lean 모델 증명입니다. 임의의 실행 파일, 학습된 표현, 예산 내에서의 획득
또는 외부 세계와의 대응을 인증하지는 않습니다. 또한 추가적인 소스 증명 택틱이나
자동 Rust-to-Verum 검증 패스가 아닙니다.

## 실행 증거 재사용 {#reusing-execution-evidence}

Lean 모듈
[ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)는
기존 유한 기본 연산(primitive)/호출 실행 모델에 대한 전체 보고서 일치를
증명합니다. 코드, 기본 연산 의미론, 한도 및 초기 사용량이 동일할 때, 입력은 모델의
보수적 입력 풋프린트(input footprint)에서만 일치하면 됩니다. 해당 풋프린트에는
조급한 호출과 결과가 사용되지 않는 명령어를 포함하여 모든 명령어의 입력 피연산자가
포함됩니다. 누락된 입력은 존재하는 값과 구별된 상태로 유지됩니다. 이 정리는 선택된
출력뿐만 아니라 중단(stop), 유지된 모든 레지스터, 사용량 및 진단을 보존합니다.

이 모델은 지정된 유계 계측기(bounded meter)를 사용하며 네이티브 분기 또는
폴드(fold) 명령어를 다루지 않습니다. 전체 입력 환경을 기록하는 런타임
추적(trace)은 이 풋프린트가 제공하는 것보다 더 강한 일치를 필요로 합니다. 네이티브
재사용에는 또한 불변의 의미적 소유권, 수신자별 인터페이스 및 수명 주기 검사,
그리고 성공적인 루트 선택이 필요합니다. 과거의 실행 증거를 재사용하는 것은
프로그램을 다시 실행하는 것으로 간주되지 않으며, 어댑터는 실제 공유 실행과 수신자
승인 작업을 별도로 회계 처리해야 합니다. 이러한 증명들은 런타임 캐시를 설치하거나
임의의 외부 어댑터를 인증하지 않습니다.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)는
이 풋프린트를 기존 입력 바인딩 의미론에 연결합니다. 계산된 인증서는 조급하게
실행되는 입력 피연산자가 상태나 선택된 외부 포트를 참조하지 않을 때만 이를 제외할
수 있습니다. 실패할 수 있는 미사용 명령어도 여전히 풋프린트에 기여합니다. 고정된
컷(cut)과 질의에서의 읽기는 제외된 공개 접두사(revealed-prefix) 포트가 변경되는
동안에도 그 값을 유지할 수 있으며, 접두사에 의존하는 읽기는 해당 인증서를 충족하지
못합니다. 생성자에 유효한 바인딩 슬롯과 검사된 입력 너비는 순수 값 모델에서
성공적인 바인딩을 함의하므로 바인딩 성공을 별도로 가정할 필요가 없습니다. 값의
존재 여부를 포함하여 모든 관련 포트가 일치해야 합니다. 동일한 입력 너비, 동일한
인터페이스 및 동일한 시작 예산을 가진 경우, 모델은 또한 거부(refusal)를 포함하여
완전한 승인 결과, 실행 보고서 및 결과 예산을 보존합니다. 그런 다음 성공적인 완료와
선택된 출력은 기존 순수 타입 하향 변환에서 동일한 값을 증명합니다.

이 바인딩 모델은 값을 투영하며 외부 복제(cloning) 코드를 실행하지 않습니다.
네이티브 구현은 사용되지 않는 포트를 포함하여 모든 바인딩 슬롯을 복제할 수
있습니다. 임의의 Rust `Clone` 구현은 패닉을 일으키거나 관측 가능한 상태를 변경할
수 있으며, `Copy` 바운드만으로는 커스텀 `Clone` 구현을 막을 수 없습니다. 따라서
명령어 독립성은 완전한 네이티브 호출 독립성을 확립하지 못합니다. 복제, 인터페이스
비교, 할당 및 캡처된 추적에는 자체적인 구현 대응성이 필요합니다.

이를 통해 서로 다른 관측자 후보 간에 성공적인 읽기 값을 공유하는 것에 대해 추론할
수 있습니다. 각 후보는 자체 갱신 도메인, 컷, 이름, 가격 및 증거를 유지합니다.
동일한 읽기 값이라고 해서 컷 간에 `Reading` 권한(capability)이 이전되지는 않으며,
이후의 갱신 실패는 해당 후보 자체에 귀속됩니다. 자원 거부는 의미적 미정의로 캐시될
수 없습니다. 이 정리는 런타임 캐시나 수신자 승인을 우회할 권한을 제공하지 않으며,
재사용을 구현하려면 여전히 네이티브 소유권 및 회계 대응성이 필요합니다.

## 도메인 서포트와 유지된 스캔 {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)는
일반 서포트(support) 법칙을 유한한 내보내기 메모 전이 모델(exported memo
transition model)로부터 분리합니다. 일반 법칙은 점별 동등한 출력 하에서 서포트를
보존하고, 별도의 케이스 술어들을 논리곱으로 결합하며, 부분적으로 누적된 스캔을
남은 접미사(suffix)와 합성합니다. 재사용하려면 정확한 도메인 키와, 동일한 불변
자식 출력의 서포트를 값으로 가지는 유지된 엔트리가 필요합니다.

**케이스 서포트**(case support)의 교차는 도메인 비트셋의 교차와 다릅니다. 출력
비트셋 `3`은 도메인 `1`과 도메인 `2` 모두와 교차하지만, 그 두 도메인의 교집합은
공집합입니다. 두 개의 서포트 검사를 단일 교차 도메인 검사로 대체하면 유효한
케이스를 버리게 됩니다.

고정된 `synarc-domain-support-native-v1` 리플레이는 캡처된 단항(unary) 메모 단계,
지역 셀 개수 변경, 과금된 거부, 그리고 연속(continuation) 상태를 검사합니다. 이는
해당 내보내기 형식의 범위를 유지할 뿐, 대체 생성자 설계를 인증하지는 않습니다.
기록되지 않은 생성자 레인(lane)의 합계는 실행에서 재구성되는 것이 아니라 산술적
일관성만 검사됩니다. 외부 소유자 대조군은 기존의 평탄화(flatten) 경계에 관한
것입니다. 이러한 유한 관측과 일반 대수 법칙은 스케줄링, 할당 동작 또는 Rust 코드의
보편적 정제를 확립하지 않습니다.

`synarc-domain-incidence-native-v2` 어댑터는 다른 표현, 즉 정확한 인자 도메인으로
키가 지정된 원래 생성자 위치들의 불변 그룹을 검사합니다.
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)는
그룹화가 키가 지정된 모든 위치와 그 중복도(multiplicity)를 보존함을 증명합니다.
캡처된 계획은 소비된 원래 위치들의 순서를 포함하여 정준(canonical) 그룹화와 같아야
합니다. 확장 리플레이는 부분 및 전체 케이스 마스크, 빈 그룹 건너뛰기, 소유된 자식
연속, 과금된 거부 및 지역 유지 셀 변경을 검사합니다.

이 내보내기는 단항 생성자를 설명합니다. 확장 커서와 셀 개수는 기록하지만 Rust가
추가한 슬랩(slab)의 내용은 기록하지 않습니다. 따라서 이러한 관측은
발행(publication) 쓰기, 고차 항수(higher-arity) 동작 또는 대체 생성자 구현을
증명하지 않습니다. 일반 그룹화 법칙과 유한 네이티브 관측은 이러한 별개의 범위를
유지합니다.

## 추가 커밋과 핸드오프 관측 {#append-commitment-and-handoff-observations}

[추가-핸드오프 어댑터](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)는
명시적인 `synarc-causal-constructor-native-v4` 및
`synarc-causal-constructor-native-v5` 관측 형식을 검사합니다. 이 어댑터는 표현식이
전달되기 전에 카탈로그 인덱스가 커밋되는지, 보류 중인 트랜잭션이 자신의 식별자와
일반 스케줄링 커서를 유지하는지, 그리고 거부된 단계가 기록된 모든 스냅샷 필드를
보존하는지 검증합니다. 출력된 소유자와 출력값은 이전에 인덱서가 관측한 동일한
도착(arrival)과 일치해야 합니다. 스냅샷 동등성은 다이제스트 동등성이나 생성자가
제공한 성공 플래그가 아니라 정확한 데이터를 사용합니다.

[일반 핸드오프 법칙](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)은
투영된 핸드오프 함수의 조건을 기술합니다. 이전 형식은 `append_ready` 플래그를
도출하는 데 필요한 커서 없이 해당 플래그만 기록합니다. 새 형식은 원시 웨이크(wake)
커서와 보류 중인 카탈로그 소유자를 모두 내보냅니다. 해당
[웨이크 모델](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)은
보류 중인 인덱스, 커밋된 카탈로그 길이, 그리고 완료된 생성자 순회로부터 준비
상태(readiness)를 도출합니다. 리플레이는 커밋 시점의 커서 재설정, 모든 유료
방문(paid visit) 및 생성자 갱신, 그리고 핸드오프 전의 완전한 순서화된 방문
시퀀스를 검사합니다. 귀납법은 완료된 시퀀스가 건너뛰거나 반복된 방문 없이 정확히
생성자 인덱스들을 순서대로 방문함을 증명합니다.

보류 중인 소유자는 인덱싱된 동일한 도착 및 출력된 소유자와 일치해야 합니다.
인덱싱하는 동안 생성자의 표시된 포스팅(posting)은 커져가는 포스팅 뱅크(posting
bank)에 대한 조회이므로 변경될 수 있습니다. 리플레이는 유지된 생성자 필드와는
별도로 기록된 뱅크에 대해 해당 조회를 검사합니다.

두 형식 모두 유한한 고정 관측을 설명합니다. 리플레이는 소스, 바이너리, 내보내기 및
영수증 식별자를 유지하고 독립적인 변이 대조군을 검사합니다. 이는 네이티브 Verum
인증서를 생성하지도 않고 Rust의 임의 실행을 증명하지도 않습니다. 숨겨진 런타임
상태, 할당 동작, 표현식 의미론 및 보편적인 구현 대응성에는 추가 증거가 필요합니다.
이 유계 내보내기에 대한 성공이 동일한 생성자의 다른 테스트가 통과함을 의미하지는
않습니다. 변경된 생성자 구현은 여전히 별도의 검증 대상입니다.

[소스 파생 병합 증명](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)은
생성자의 실제 `merge` 메서드에 대해 이러한 관측을 넘어섭니다. 이 스크립트는 유지된
네이티브 소스에서 변경되지 않은 메서드와 타입 선언을 컴파일합니다. Rustdoc
메타데이터는 네이티브 MIR 구성으로 컴파일된 전체 필드 및 배리언트 증인(witness)과
대조하여 검사됩니다. 즉, rustdoc의 암묵적인 `cfg(doc)`이 허용된 레이아웃을
변경해서는 안 됩니다. 이러한 증인들이 존재할 때 선택된 메서드의 MIR은 동일하게
유지되어야 합니다. Lean은 임의의 입력과 유지된 필드에 대한 전체 레코드 동등성을
검사합니다. 동일한 웨이크 모델이 임의의 유지된 프레임을 허용하므로, 증명은 활성화
조건(enabling condition)이 성립할 때 구현의 재설정을 모델에 연결합니다. 손대지
않은 필드들이 보존되었다고 가정하는 전제는 없습니다.

탄생 티켓(birth-ticket) 프로파일은 또한 공유된 실제 `idle` 게터(getter)를
추출합니다. 그 결과는 명시적 수면(sleeping) 플래그이며, 단계 이름만으로는 적격성을
확립할 수 없습니다. 증명은 해당 게터를 재설정과 합성하고 완전한 빌딩
티켓(building-ticket), 허용된 티켓(admitted-ticket), 활성 티켓(active-ticket), 힙
및 튜플 프레임을 보존합니다. 이는 방문당 기본 연산 결과입니다. 주변 Rust 웨이크
루프의 완료는 여전히 별도의 대응 의무입니다.

소유권을 지닌 필드는 빈 컨테이너 대체물이 아니라 임의의 값으로 유지됩니다.
프론트엔드는 해석되지 않은 필드에 대한 연산을 거부하고 확인된 산술
패닉(checked-arithmetic panic) 이전의 쓰기를 유지합니다. 컴파일된 의미적 변이는
반례를 생성해야 합니다. 이 기본 연산 증명은 유효한 배타적 참조(exclusive
reference)를 가정하며, 네이티브 메타데이터 검사를 포함하여 검토된 소스 선택, Rust
컴파일러 및 MIR 번역기를 신뢰합니다. 이 실험적 추출 어댑터는 외부 검증 도구이지
Verum의 증명 커널이나 네이티브 Verum 인증서가 아닙니다. 이는 아직 주변의 힙
인덱싱, 참조 카운팅, 웨이크 루프, 스케줄러 또는 기계어를 증명하지 않습니다.
네이티브 할당 검사는 별도의 유한 대조군이며, 그러한 보편적 주장을 확립하지
않습니다.

## 외부 내보내기의 공유 값 {#shared-values-in-foreign-exports}

[획득 관측자 코덱](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)은
과거의 값 트리와 명시적인 `synarc.value-dag.v1` 그래프 형식을 허용합니다.
`ValueDag`는 루트 0과 비어 있지 않은 노드 테이블을 가집니다. 쌍(pair) 자식은 지역
정수 노드 인덱스를 참조하며, 다른 노드는 기존의 엄격한 리프 코덱을 사용합니다.
모든 노드에 도달할 수 있어야 합니다. 순환, 외부 인덱스, 불리언 인덱스, 중첩된
그래프 노드 및 예기치 않은 필드는 거부됩니다. 그래프가 비순환일 때 전방 참조와
후방 참조는 유효합니다.

추출은 반복 순회(iterative traversal)를 사용하여 노드당 하나의 공유 Lean 바인딩을
출력함으로써 기하급수적으로 커지는 트리로 확장되는 것을 방지합니다. 노드 인덱스와
할당 공유는 의미적 동일성이 아닙니다. 즉, 하나의 리프를 공유하는 것과 두 개의
동일한 리프를 할당하는 것은 같은 값을 나타낼 수 있습니다. 값 동등성은 JSON
동등성에서 추론되는 것이 아니라 Lean 모델에서 검사됩니다. 컴팩트 추출이 후속
정규화나 동등성 증명의 비용을 제한하지는 않습니다. 특히, 깊게 공유된 그래프는
구조적 검증을 통과하더라도 출력된 Lean 정의가 재귀 또는 메모리 예산을 초과할 수
있습니다. 이러한 리플레이는 미결(inconclusive)입니다. 구조적 수락, 바이트 단위로
동일한 재내보내기 및 더 작은 성공적인 동등성 증명은 완료되지 않은 의미적 검사를
대체할 수 없습니다.

주기적 현직(incumbent) 경계 검사기는 경계와 소유권 투영을 검사하는 동안 각
컷(cut)의 값 인코딩을 검증합니다. 이는 VM의 값 전이를 리플레이하지 않습니다.
따라서 성공적인 구조적 검사는 해당 전이나 전체 네이티브 구현에 대한 증명을
제공하지 않습니다.

## 정확한 카운트 뱅크 연속 {#exact-count-bank-continuation}

Lean 모듈
[CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)은
허용된 행을 추가하는 것이 레이블이 지정된 카운트 뱅크(count bank)를 더하는 것과
일치함을 증명합니다. 이는 해당 뱅크를 기존 범주형 점수 계산기(categorical
scorer)에 연결하므로, 병합된 카운트의 점수를 계산하는 것은 연결된 행의 점수를
계산하는 것과 일치합니다. 전체 셀 센서스(cell census)의 순서는 바뀔 수 있지만,
레이블, 중복도 및 선언된 알파벳은 정확히 유지되어야 합니다. 고유 셀
서포트(distinct-cell support)는 기수(cardinality)를 더하는 것이 아니라 집합
합집합으로 결합됩니다.

최종 비율만으로는 연속 계산에 충분하지 않습니다. 동일한 점수를 가진 두 접두사가
동일한 다음 관측 이후에 서로 다르게 점수가 매겨질 수 있습니다. 이 모델에는 손실된
셀 식별자, 중복된 증거, 그리고 독립적으로 재설정된 예측기에 대한 반례가 포함되어
있습니다. 성공 단계 대응 정리는 조회-갱신 법칙(lookup-update law)을 증명하는 모든
저장 표현을 허용합니다.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)은
물리적 관측 구간의 요약에 대한 검사된 조인(checked join)을 추가합니다. 두 요약은
불변 입력 원장(ledger)과 호환되는 분할/분류기 리비전을 식별하는 동일한 소유자를
가져야 합니다. 양쪽 입력 내에 이미 존재하는 구간을 포함하여 모든 구간은
서로소(disjoint)여야 합니다. 비어 있지 않은 동일한 접두사를 포함하는 두 분기는
거부되며, 서로 다른 물리적 위치에서의 동일한 값은 여전히 별도로 기여합니다. 검사된
분할은 원래 구간 외부의 컷을 거부하며, 유효한 접두사/델타 뱅크를 조인하면 분할되지
않은 뱅크가 복구됩니다.

허용된 조인 정리는 입력 요약이 해당 원장 및 분류기에 대응할 때 정확한 카운트와
물리적 관측 중복도를 보존합니다. 조인은 제공된 구간 순서를 유지하며, 카운트 테이블
동등성은 물리적 이벤트의 순서를 재정렬하거나 리플레이를 원래 실행으로 취급하는
것을 허용하지 않습니다. 외부 어댑터는 실제 소유자 식별자, 입력 대응성, 유한 카운터
오버플로 처리, 할당 및 거부 우선순위, 그리고 증거 수명을 확립해야 합니다. 보류
중인 실행 상태는 별도의 의무로 남습니다. 이들은 Lean 리플레이 법칙이지 추가적인
Verum 소스 증명 택틱이나 런타임 캐시가 아닙니다.

전체 결과 히스토그램을 보존하는 분할에 대한 정확한 최댓값은
[고정 카운트 KT 최댓값](../architecture/verification-pipeline.md#fixed-count-kt-maximum)을
참조하십시오. 해당 보편 네이티브 인증서와 독립적인 Lean 항 리플레이는 유한 고정
내보내기 검사 및 외부 구현에 대한 증명과 구별됩니다.

## 온라인 정확한 점수 갱신 {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)는
기존 유한 범주형 점수 계산기로부터 직접 증분 갱신을 증명합니다. 크기가 `K`인 고정
알파벳, 이전 컨텍스트 총합 `N`, 그리고 이전 선택된 기호 카운트 `n`에 대해 KT
승수(multiplier)는 `(2n + 1) / (2N + K)`입니다. 경험적 부모
우도(parent-likelihood) 승수는 `0^0 = 1`일 때
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`입니다. 결과적으로 첫 번째
관측의 부모 우도 승수는 1이고 KT 승수는 `1 / K`입니다.

동일한 승수는 `(n + 1) / (N + 1)` 곱하기 `((n + 1) / n)^n` 곱하기
`(N / (N + 1))^N`으로 인수분해할 수 있습니다. 각 단계의 정확한 등식과 양수성이
증명됩니다. 지수가 0이면 밑을 구성하기 전에 해당 단계를 건너뜁니다. 그렇지 않으면
`n = 0`은 분모 0을 만들고, `N = 0`은 양수 비율 커서가 거부해야 하는 분자 0을
만들게 됩니다. 이 인수분해는 산술 작업량이나 저장 공간 상한이 아니라 값을
지정합니다.

두 점수 모두 분자에 자식 KT를 유지합니다. 압축(compression)은 선택된 자식의 KT
인자를 부모의 KT 인자로 나눈 값을 곱하며, 예측(predictive) 점수는 대신 부모 우도
인자로 나눕니다. 선택된 카운트는 증가시키기 전에 읽힙니다. 전체 뱅크 정리는 다른
모든 셀을 보존하며, 새로 할당된 빈 자식은 첫 번째 관측 전에 1을 기여합니다. 다중
행 법칙은 양수 분모를 보존하면서 기존 허용 갱신을 통해 대응성을 전송합니다. 거부는
공유된 연속 의미론을 통해 지속(sticky)되며, 거부된 행을 버리더라도 성공적인 점수를
생성할 수 없습니다.

이러한 정확한 유리수 법칙을 통해 네이티브 구현은 단순히 점수를 다시 계산하기 위해
전체 뱅크를 복사하는 것을 피할 수 있습니다. 그러나 유지된 카운트를 제거하거나,
메모리 상한을 확립하거나, 네이티브 마이그레이션을 인증하지는 않습니다. 어댑터는
고정된 알파벳, 자식-부모 연관, 이전 카운트, 샘플 중복도 및 승인 동작을 보존해야
합니다. 기계 정수 오버플로, 임의 크기 산술 비용, 중단 및 할당은 별도의 의무로
남습니다. 유한 비교기(finite comparator)는 여전히 독립적인 검증 오라클(oracle)로
남습니다.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)는
완전한 인자 중복도를 정확한 유리수 거듭제곱으로 그룹화할 수 있음을 증명합니다.
재그룹화는 원래의 모든 인자와 그 중복도를 보존해야 합니다. 공유 인자가 엄격히
양수일 때 몫에서 공통 지수를 소거할 수 있으며, 절대 확률은 별도로 남습니다. 이러한
법칙은 계산 전반에 걸쳐 하나의 고정 모델을 가정합니다. 동일한 확률 인자가 관측
위치를 교환 가능하게 만들지는 않으며, 카운트 뱅크 갱신은 여전히 전체 키를 유지해야
합니다. 네이티브 열거, 정수 한도, 실행 비용 및 성공적 완료 후의 발행에는 별도의
대응 검사가 필요합니다.

## 프로그램 번역과 자원 예산 {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py`는 부분 프로그램 의미론 간의
정확한 번역을 검사합니다. 프로그램, 입력 및 출력 임베딩은 독립적인 타입을
가집니다. 합성은 의미적 부재와 성공적인 결과를 보존하며, 특정 성공 값을 반영하려면
단사(injective) 출력 임베딩이 필요합니다. 의미적 부재는 작동 중단(operational
suspension)과 구별됩니다.

단조(monotone) 예산 맵은 명시적 비용 상한을 전송합니다. 스칼라 예산 맵은 두 계약이
주장된 번역, 검색, 라이브러리 획득 및 실행 비용을 포함하여 동일한 누적 비용
의미론을 사용할 때만 합성됩니다. 축소 맵(shrinking map)은 이미 지불된 작업을
버리는 것을 정당화할 수 없습니다.

별도의 지불 작업(paid-work) 모델은 이미 지불된 획득 작업과 남은 실행 예산을
나타내는 쌍 `(A, B)`를 전달합니다. 오버헤드 `a`, `b`와 실행 맵 `f`, `g`를 가진
연속 단계는 `(A + a + b, g(f(B)))`를 생성합니다. 지불된 작업은 절대 감소하지
않으며, 최종 예산 내에서의 실행은 `A + a + b + g(f(B))`의 수명 상한(lifetime
bound)을 제공합니다. 이 가법적 회계 처리는 최대 메모리를 설명하지 않으며, 각 자원
차원에는 고유한 합성 법칙이 필요합니다.

네이티브 검사기와 독립적인 Lean 리플레이 모두 항을 검사합니다. 대응하는 소스는
`VerumExternalReplay/ResourceTransfer.lean`입니다. 점별 손실 전송(pointwise loss
transport)에는 정확한 종결 결과에 대한 호환 가능한 손실이 필요합니다. 해당
손실들의 고정된 집계는 명시적 함수 외연성 기반 하에서 보존됩니다. 이러한 계약은
런타임 비용 측정, 최적 검색, 확률적 근사 또는 통계적 타당성을 확립하지 않습니다.
손상 대조군은 소거된 오버헤드, 버려진 지불 작업 및 부재를 성공으로 대체하는 것을
거부합니다.

## 공유 할당 소유권 {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean`은 공유 할당 회계에 대한 외부 Lean
모델입니다. 슬롯은 하나의 할당을 나타내며, 별칭(alias)은 바이트 비용을 중복하지
않고 참조 카운트를 변경합니다. 최종 해제는 비용을 제거합니다. 대체 저장소는 해제될
때까지 이전 할당과 공존하므로 롤백은 기록된 최댓값(peak)을 보존합니다.
포이즈닝(poison)은 기존 별칭 및 해제 권한을 유지하면서 새로운 승인을 차단합니다.
재개(resumption)는 계정 및 용량 조건이 성립할 때 제공된 계산 식별자를 보존합니다.

`VerumExternalReplay/ResourceWake.lean`은 재개된 작업 전에 적격 대기(eligible
wait)를 소비하는 것을 모델링합니다. 이후의 용량 변경은 소비된 해당 게이트를 다시
활성화할 수 없습니다. 여전히 차단된 할당 대기와 변경되지 않은 증거 전용 경계는
차단된 상태로 유지됩니다. 준비 상태는 용량을 예약하거나 진행을 보장하지 않습니다.
즉, 다른 소유자나 재개된 연속이 용량을 소비할 수 있으며, 이 경우 새로운 거부가
필요하게 됩니다.

`VerumExternalReplay/AdmissionRound.lean`은 대기 중인 방문을 활성 슬롯과
분리합니다. 그 정확한 수학적 부채(debt)는 저장된 카운터를 래핑(wrap)하지 않고 기계
워드(machine word)보다 1만큼 더 클 수 있습니다. 증명은 방문 회계와 검사된 진단
합계를 확립하며, FIFO 소유자 커버리지는 별도의 호출자 의무로 남습니다.

`VerumExternalReplay/PaidPrefix.lean`은 추가 전용(append-only) 멤버들의 고정
접두사에서 다음 정확한 식별자를 추적합니다. 완료는 캡처된 모든 식별자에 대한 양수
지불 방문(positive-paid visit)을 함의합니다. 미지불, 중복 및 순서가 어긋난 방문은
방문되지 않은 식별자를 해소(discharge)할 수 없습니다. 네이티브 호출자는 해당
식별자를 보존하고 실제 유료 디스패치를 제공해야 하며, 이 증명은 의미적 진행이나
스케줄러가 결국 각 멤버를 디스패치할 것임을 함의하지 않습니다.

이 모델은 표현 가능한 바이트 최댓값을 명시적으로 유지합니다. 네이티브 내보내기
어댑터 `verification/external/lean/check_resource_ledger_export.py`는 고정된 계정
스냅샷을 증명된 예약, 승인, 별칭 및 해제 연산과 비교합니다. 이 어댑터는 정확한
부호 없는 64비트 최댓값을 유지하면서 할당량, 보유 바이트, 최댓값, 클래스 비용 및
예약 개수를 검사합니다. 회귀 게이트는 모델을 격리된 환경에서 다시 컴파일하고 정리
공리를 감사하며 변경된 관측에 대한 의미적 거부를 요구합니다. 검사기 소진은 거부된
거짓 주장으로 간주되지 않습니다.

이들은 모델 법칙과 유한 대응 검사이지, 이식 가능한 네이티브 Verum 인증서나 전체
외부 구현에 대한 증명이 아닙니다. 진단 거부 카운터, 할당자 메타데이터, 중첩
페이로드 저장소, 전체 프로세스 메모리 및 스케줄러 활성은 이 회계 투영 밖에
있습니다. 언박싱(unboxing)은 준비 술어가 반환된 후의 페이로드를 설명하며, 콜백
순수성을 가정하지 않습니다. 새로운 런타임 변경 사항에는 대응성을 주장하기 전에
소스 바인딩된 새 내보내기가 필요합니다.

## 유한 이진 분할에서의 정보량 경계 {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean`은 정확한 유리수 확률로 고정 이진
Krichevsky–Trofimov 예측을 모델링합니다. 관측의 임의의 유한 분할에 대해 조건부
우도를 부모 우도로 나눈 값은 최대 이항 계수 `C(n, k)`임을 증명하며, 여기서 `n`은
모든 관측 횟수이고 `k`는 긍정적 결과 횟수입니다. 결과를 순수 셀로 분리하면 이
상한에 도달합니다. 이 모델은 또한 예측 점화식과 부모 확률의 양수성을 증명합니다.

긍정적 결과만으로는 정보 이득의 경계를 정할 수 없습니다. 네 번의 긍정적 관측과 네
번의 부정적 관측을 순수 셀로 분할하면 우도비는 70이 되며, 동일한 카운트를 두 개의
균형 잡힌 셀로 섞으면 18/35가 됩니다. 명명 비용은 여전히 비교의 일부입니다. 즉,
가격 인자 20에 8개의 이름을 곱하면 70보다 커집니다. 정확한 반례와 의미적 거부
대조군은 부동 소수점 로그 없이 이러한 구분을 검사합니다.

이들은 Lean으로 검사된 유한 수학 모델 증명입니다. 임의 시점(anytime) 통계적 보장,
네이티브 점수 계산기와의 대응성, 또는 실제 카운트가 내보내지지 않은 런타임
추적으로부터의 성공적인 획득을 증명하지는 않습니다. 네이티브 실행과 이식 가능한
Verum 증명 항에는 별도의 증거 요구 사항이 있습니다.

## 리터럴 없이 숫자 구성 {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py`는 부분 반복(partial
iteration)을 검사합니다. 즉, 0회 반복은 초기 결과를 보존하고, 추가 반복은 부분
후속자(partial successor)를 적용하며, 미정의 결과는 미정의 상태로 남습니다.
귀납법은 0 다음에 후속자가 이어지는 구조가 모든 수학적 자연수를 표현함을
증명합니다. 네이티브 검사기와 독립적인 Lean 리플레이 모두 이 구조적 핵심을
검사합니다.

`VerumExternalReplay/NumeralPrograms.lean`은 이 결과를 기존의 본질적으로 타입이
지정된(intrinsically typed) 레지스터 프로그램 및 그 합성 정리에 연결합니다. 닫힌
프로그램에는 입력이 없으며 리터럴 타입이 비어 있습니다. 별도의 유계 해석은 선언된
범위에 맞을 때만 숫자를 정확히 반환하며, 최댓값에서의 후속자는 미정의입니다. 부호
없는 64비트 범위의 경우 이는 오버플로 시 0으로 래핑되거나 경계가 없는 값을
생성하는 대신 거부됨을 의미합니다. 타입이 지정된 프로그램 연결과 유계 산술은 Lean
정리이지 추가적인 네이티브 기본 연산이나 런타임 열거자가 유한한 시간 또는 메모리
내에 그러한 모든 프로그램을 출력한다는 증명이 아닙니다.
`VerumExternalReplay/CheckedNumerals.lean`은 오버플로 분류, 항수 및 타입 오류를
포함하여 관측자 VM 모델의 검사된 후속자를 해당 유계 해석에 연결합니다. 확장된
런타임 내보내기 디코더는 이 명령어를 명시적으로 허용하며, 레거시 디코더는 원래
어휘를 유지합니다.

`verification/external/lean/check_numeral_export.py`는 고정된 네이티브 숫자
프로그램, 중첩 호출 및 경계 실행 보고서를 VM 모델과 대조하여 검사합니다. 비교
대상에는 유지된 모든 레지스터, 디스패치 및 호출 카운터, 완료 또는 거부, 그리고
정확한 중단 위치와 이유가 포함됩니다. 또한 내보내진 원래 프로그램 트리와 디코딩된
프로그램 트리가 일치하는지도 검사합니다. 고정된 예제는 닫힌 숫자, 표현 가능한 최대
후속자, 오버플로, 잘못된 항수 및 잘못된 인자 타입을 다루며, 변경된 보고서는 커널
검사에 실패해야 합니다. 이들은 유한 대응 검사입니다. 이식 가능한 바이트 디코딩,
바인딩 및 구문 셀 회계, 할당 동작 및 런타임 열거의 완전성에는 별도의 증거가
필요합니다.

## 물리적 이력과 스케줄링 {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py`는 물리적 관측이 상태를
갱신하고 서비스 이벤트는 상태를 변경하지 않는 상태 기계에 대한 보편 법칙을
검사합니다. 서비스 이벤트를 소거해도 완전한 최종 상태가 보존됩니다. 따라서 동일한
상태에서 시작하여 순서화된 물리적 관측이 동일한 두 이력은 동일한 결과를
생성합니다. 관측 페이로드는 소스 식별자와 물리적 이벤트 식별자를 유지할 수 있으며,
순서나 페이로드 식별자 어느 것도 버려지지 않습니다.

항들은 독립적인 우주 레벨에서 임의의 상태, 관측 및 서비스 타입에 대해 전칭
양화합니다. 네이티브 검사기와 독립적인 Lean 리플레이 모두 귀납적 증명을
검증합니다. 대조군은 서비스 도중 상태 변경, 관측 소거 및 관측 교환을 거부합니다.
대응하는 소스는 `VerumExternalReplay/PhysicalTransducers.lean`입니다. 서비스
스터터링(service stuttering)은 이 수학적 모델의 일부입니다. 이 정리를 런타임에
적용하려면 용량, 오버플로 및 거부 동작을 포함하여 실제 전이에 대한 별도의 증거가
필요합니다. 이는 보정 알고리즘이나 통계적 보장을 인증하지 않습니다.

## 소유된 물리 시간과 재시작 {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean`은 준비(ready), 진행 중(in-flight) 및 종결
보류(pending-terminal) 단계를 가진 디스패치 시계(dispatch clock)를 모델링합니다.
영수증은 시계의 기원(origin), 에피소드(episode) 및 동작 전 경과 시간(pre-action
age)과 일치해야 합니다. 관측된 단계 또는 거부는 경과 시간을 1회 진행시키며,
종결(terminal)은 종결 닫힘(terminal closure) 때까지 이전 에피소드를 유지하면서
경과 시간을 재설정합니다. 알 수 없는 전달은 소유권을 보류 상태로 남겨 둡니다.
저널(journal) 항목을 발행하더라도 커밋되지 않은 시간 영수증이 처분 가능해지지는
않으며, 추적되지 않은 디스패치도 보류 중에는 여전히 재시작을 차단합니다. 거부된
재시작은 시계와 호출자의 에피소드 지역 상태를 보존합니다. 검사된 에피소드 소진은
절대 0으로 래핑되지 않습니다.

`verification/external/lean/check_physical_clock_export.py`는 고정된 네이티브
핸드오프를 이러한 연산과 비교합니다. 이 스크립트는 상태 연속성, 유지된 영수증,
소비, 새로운 재시작 기원 및 투영된 재시작 상태를 검사합니다. 유지된
코퍼스(corpus)에는 일반 실행과 정확한 부호 없는 64비트 한계에서 명시적으로
레이블이 지정되어 주입된 산술 경계가 포함됩니다. 증명 회귀는 공리를 감사하고
변경된 관측에 대한 의미적 거부를 요구합니다.

Lean 내보내기 도구는 유한한 네이티브 대응 증거를 제공합니다. 보완적인 소스 바인딩
Rust 검사는 기호 전폭(symbolic full-width) 정수와 실제 표준 라이브러리 `Arc`
식별자를 사용하여 [Kani](https://model-checking.github.io/kani/usage.html)를 통해
프로덕션 시계 메서드를 실행합니다. 이들은 하네스(harness)가 허용하는 입력 전반에
걸쳐 기본 연산 소유권, 거부된 재시작 보존, 새로운 기원, 유지된 거부 영수증 및 종결
오버플로를 검사합니다. 필수 도달 가능성(reachability) 케이스는 산술 경계와 거부
분기를 테스트하며, 의도적으로 손상된 가드, 기원 검사 및 오버플로 동작은 반례를
생성해야 합니다.

실행 가능한
[네이티브 시계 회귀](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)는
또한 성공적인 소비가 `Applied`에서 정확한 에지(edge)를 유지하는지, 종결 증거가 틱
후속자(tick successor)를 생성할 수 없는지, 그리고 허용된 재시작이 이전 기원에서
유지된 지점을 무효화하는지 검사합니다. 그 프로덕션 소스 바이트는 추적 코퍼스가
사용한 것과 동일한 네이티브 빌드 영수증과 매칭됩니다.

`verification/external/kani/rust_replay.py`는 정확한 소스 바이트, 명시적 소스
선택, 하네스, 툴체인 식별자 및 원시 검증 결과를 유지합니다. 누락된 의무, 도달할 수
없는 계약 단언(assertion) 및 충족되지 않은 필수 커버(cover)를 거부합니다. 이 외부
기호 실행 결과는 Verum 또는 Lean 커널 인증서와는 별개입니다. 소스 선택 및 하네스
가정은 여전히 계약의 검토 가능한 부분으로 남으며, 소스 해시가 명세의 적절성을
증명하지는 않습니다.

이러한 기본 연산 검사는 순차적 Rust 의미론을 사용하며 컴파일러, 표준
라이브러리/할당자 모델 및 솔버를 신뢰합니다. 동시 인터리빙(concurrent
interleaving), 완전한 유기체(organism) 호출자 합성 또는 캡처 진위성을 검증하지는
않습니다. 비공개 영수증 API의 아핀(affine) 규율은 Rust의 타입 검사기에 의해
강제됩니다. 선언된 새 실행(new run)이 외부 세계가 재설정되었음을 인증하지는
않으며, 이러한 법칙들은 해당 세계의 유한 주기나 유한 인자 표현을 확립하지도
않습니다.

## 물리적 전이 전반에 걸친 관측자 순환 {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)은
관측자 소유권 모델과 물리적 시계 모델을 연결합니다. 유한 위상 인자(phase factor)는
불변식 내의 모든 허용된 갱신에서 진행해야 하며 모든 질의에 대한 읽기를 결정해야
합니다. 외부 질의 경과 시간을 그대로 되돌려 보내는 것은 이 자율성 계약을 충족하지
못합니다. 인자가 최소 주기를 가지거나 가능한 모든 입력을 허용할 필요는 없습니다.

쌍을 이룬 단계(paired step)는 두 영수증을 하나의 유지된 디스패치 식별자, 실제
입력, 정확한 관측자 컷 및 커밋된 물리적 전이에 바인딩합니다. 틱(tick)은
앵커(anchor)의 유지된 상태 및 경과 시간으로부터의 상대적 위상 오프셋을 보존합니다.
물리적 경과 시간이 주기를 법(modulo)으로 한 관측자 위상과 같을 필요는 없습니다.
종결 단계는 여전히 관측자 갱신을 커밋한 다음 경과 시간 앵커를 무효화합니다. 허용된
새 실행은 관측자 상태를 유지하면서 시계 기원을 변경하고 해당 앵커를 무효화하며,
거부된 재시작은 둘 다를 보존합니다. 재앵커링(re-anchoring)은 유지된 상태의 실제
위상을 사용하며 위상 0을 임의로 만들어 낼 수 없습니다.

이들은 위조된 후속자, 외부 디스패치, 오래된(stale) 할당 및 조작된 재설정에 대한
의미적 거부 대조군을 갖춘 보편적 조건부 모델 법칙입니다. 네이티브 어댑터는 비공개
디스패치 식별자가 두 영수증과 그 입력을 인증하고 실제 관측자 평가가 위상 인자를
구현함을 확립해야 합니다. 고정된 예제만으로는 이러한 의무를 해소할 수 없습니다. 이
법칙들은 물리적 세계의 주기나 적합한 인자의 자동 발견을 확립하지 않습니다.

`verification/external/lean/check_source_cycle_export.py`는 네이티브 VM 준비 및
커밋 영수증을 캡처된 디스패치, 소비된 물리적 영수증 및 적용된 시계 전이와
조인합니다. 이 스크립트는 완전한 캐리어(carrier) 값과 실행 보고서, 정확한 할당
식별자, 공개 검사(public inspection), 보류 중인 절반(pending halves), 그리고
재시작 보존을 검사합니다. 자율적 갱신이 동일한 후속자 값을 생성한다는 이유만으로
잘못된 행동이 유효한 쌍이 될 수는 없습니다.

지원되는 기본 연산 및 어휘적 호출(lexical-call) 프로그램의 경우, 어댑터는 전체
조급한 입력 풋프린트를 독립적으로 검사하고 제외된 외부 입력의 변경 하에서도 실행
일치를 증명합니다. 사용되지 않는 외부 읽기조차도 여전히 이 인증서를 방해합니다.
내보내진 자율성 플래그만으로는 어떠한 증명도 제공되지 않습니다. 이 논증은 고정된
기본 연산 의미론과 독립적으로 유효한 바인딩을 사용하며, 외부 효과, 캡처 진위성 및
완전한 호출자 커버리지는 여전히 구현 의무로 남습니다.

지연된 멤버십 리플레이(delayed membership replay)는 기록된 커밋 체인에서 경과된
갱신을 도출하고 그 유계 요약과 최종 캐리어 인덱스를 검사합니다. 요약으로부터
이력을 추론하지는 않습니다. 네이티브 작업 영수증은 그 승인을 보존해야 하며, 실행
보고서는 네이티브 자원 차감을 재구성한다고 주장하지 않고 명시적 검증 예산을
사용합니다. 생략된 접두사와 합성 대조군은 명시적인 증거 범위로 남습니다.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)는
지연된 멤버십 결과가 초기 경로와 반복 주기를 가진 닫힌 결정론적 전이 그래프를
어떻게 따를 수 있는지 증명합니다. 최종 상태가 인덱스 `c`로 돌아가는 크기 `N`의
캐리어에 대해, 이는 `min(k, N)` 및 `k mod (N - c)`를 사용하여 임의의 횟수 `k`의
갱신을 표현합니다. 전송 법칙은 주기 나머지를 적용하기 전에 초기 경로를 보존하고,
모든 캐리어 인덱스에서 작동하며, 정확한 증분 합성을 증명합니다. 가드된 산술은
저장된 값의 경계를 정하고 두 개의 전폭 나머지(full-width residue)를 더하는 것을
피합니다.

이 요약은 고유한 이력이나 커밋 횟수가 아니라 전이 함수를 나타냅니다. 즉, 완전한
주기 회전은 동일한 요약을 가질 수 있습니다. 실제 소유권 및 리비전 검사는 여전히
커밋된 갱신당 1회 증가를 강제해야 합니다. 이 증명은 지연된 분석을 전송하기 위한
산술 계약을 제공할 뿐, 네이티브 스케줄링 진행, 구현 대응성 또는 물리적 세계의
순환을 확립하지는 않습니다.

[컴파일러 지원 산술 리플레이](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)는
고정된 네이티브 전송 구현을 이 모델에 연결합니다. 이는 선택된 실제 Rust 소스를
MIR로 컴파일하고, 지원되는 부호 없는 연산 및 제어 흐름을 번역한 뒤, 결과 산술을
Lean으로 검사합니다. 이 증명은 라쏘(lasso) 불변식을 충족하는 모든 64비트 상태와
임의의 논리적 경과 횟수를 다룹니다. 오버플로 가드, 0으로 나누기 검사 및 원래
멤버십 실패는 명시적으로 유지됩니다. 네이티브 경계 검사와 별도로 컴파일된 의미적
변이가 보편 증명을 보완합니다.

이 어댑터는 제한된 비순환 스칼라 부분 집합을 지원하며 지원되지 않는 명령어를
거부합니다. Rust 컴파일러, 검토된 소스 선택 및 MIR 번역기는 여전히 신뢰되는
프론트엔드 구성 요소로 남으며, Lean 커널이 번역된 증명을 검사합니다. 이 보충
결과에는 아직 네이티브 Verum 인증서가 없습니다. 이는 Rust 기계어, 일반 외부
프로그램 또는 요약을 진행시키고 소비하는 호출자를 인증하지 않습니다. 타임아웃 및
도구 실패는 미결로 남으며, 의미적 거부 대조군을 충족할 수 없습니다.

## 정준 구성 분할 {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean`은 자식 도착 ID의 비어 있지 않은 모든 유한
튜플을 최대 ID와 해당 최댓값에 도달하는 첫 번째 위치로 분할합니다. 앵커 이전의
위치는 엄격하게 최댓값 미만의 범위를 가지며, 그 이후의 위치는 최댓값과 같을 수
있습니다. 구성적 선택자(constructive selector)는 반복된 최댓값을 포함하여 임의의
항수에 대한 완전한 커버리지와 서로소임(disjointness)을 증명합니다.

트리 크기 상한과 같은 정확한 승인 술어는 허용된 튜플에 대해 이 고유한 분할을
보존합니다. 이를 통해 전체 크기 계층을 먼저 요구하지 않고도 유한 데카르트
영역(Cartesian region)을 점진적으로 스케줄링할 수 있습니다. 이 법칙들은 불변 ID와
수학적 분할에 관한 것이며, 네이티브 오버플로 처리, 스케줄러 공정성, 자원 상한 또는
생성된 프로그램의 정확성을 확립하지는 않습니다. 빈 튜플에는 별도의 영항
생성자(nullary-constructor) 케이스가 필요합니다.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)는
순서화된 대안(alternative) 블록과 데카르트 명령어 워드에 대한 순위(rank)를
증명합니다. 하나의 대안은 `pool^arity × product(child cardinalities)`개의 이름을
차지합니다. 기본 연산 및 이미 캡처된 호출 대안은 자식 가중치 1을 가지며, 빈 자식
패밀리는 전체 대안 블록을 비어 있게 만듭니다. 평면(flat) 부분 집합만 선택하더라도
원래 카탈로그의 전체 가중 기수(weighted radix)가 보존됩니다.

이 법칙들은 커버리지, 단사성 및 순위 상한, 산술 단계
`rank′ = rank × radix + digit`, 그리고 출력 선택을 포함한 서로소 누적 길이 블록을
확립합니다. 선행 주소를 열거할 필요는 없습니다. 자식 개수는 정확해야 합니다. 즉,
포화된 하한(saturated lower bound)은 서수(ordinal)를 결정하지 않습니다. 이러한
법칙을 런타임에 적용하려면 네이티브 열거 및 인코딩과 동일한 불변 카탈로그, 인자
소유권 및 순서 지정이 추가로 필요합니다.

## 재개 가능한 작업을 갖춘 FIFO 서비스 {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean`은 보류된 헤드 미세 단계(held-head
microstep)로 공유 FIFO 서비스 모델을 확장합니다. 선택된 소유자가 헤드에 남아 있는
동안 도착 항목들이 뒤에 추가되며, 완료된 퀀텀(quantum)은 해당 소유자를 제거하거나
이미 허용된 도착 항목들 뒤로 다시 큐에 넣습니다. 작업 또는 저장 공간 거부는 큐를
보존하며 완료된 서비스로 간주되지 않습니다.

유한 큐에 이미 들어 있는 소유자는 개입하는 각 퀀텀에 유한 완료 증인이 있는 경우
초기 선행자당 1 퀀텀에 자신의 퀀텀을 더한 시간 내에 완료된 서비스를 받습니다. 이
전제를 적용하려면 유지된 저장 공간, 결국 사용 가능한 작업 및 저장 공간 승인, 유한
고정 입력, 그리고 종료되는 기본 연산 콜백이 필요합니다. 임의의 일시 중지 접두사는
서비스 보장을 제공하지 않습니다. 이 상한은 완료된 퀀텀 수를 세는 것이지, 고정된
지연 시간, 보장된 후보 수락, 고정 메모리 내 무제한 유지 또는 Rust 정제를
제공하지는 않습니다.

`VerumExternalReplay/WorkDrain.lean`은 콜백의 기존 작업 승인을 사용하는 외부
서비스 방문에 대한 회계를 증명합니다. 양수 승인은 변경 없이 콜백에 전달되며, 남은
작업은 증가해서는 안 됩니다. 콜백이 아무것도 소비하지 않으면 핸드오프가 1단위를
소비합니다. 그렇지 않으면 추가 비용이 없습니다. 정확한 방문 비용은
`max(1, native work spent)`이며, 엄격히 더 작고 음이 아닌 나머지가 남습니다. 이
외부 요금은 콜백 내부의 미지불 단계 변경에 중복 과금하지 않습니다.

허용된 모든 유한 시퀀스에 대해 방문 비용과 최종 나머지의 합은 원래 승인과
같습니다. 이들의 합과 방문 횟수 모두 해당 승인으로 상한이 제한되며, 인접 라운드를
결합해도 등식이 보존됩니다. 0인 승인은 방문을 허용하지 않습니다. 관리 오버헤드는
승인 분할에 따라 달라질 수 있습니다. 이러한 산술 법칙은 콜백 종료, 소유권 보존
또는 네이티브 구현 대응성을 확립하지 않습니다.

## 계산 전 증거 예약 {#reserving-evidence-before-computation}

지연된 계산은 증거 예산을 결정한 선언을 유지해야 합니다.
`verification/certificates/check_predeclared_evidence.py`는 증가하는 단사적 예약
인덱스, 완료 시 변경되지 않은 예약, 그리고 인덱스 환불 없는 거부에 대한 모델
법칙을 검사합니다. 선언은 불변 값으로, 소스, 기원, 보정 종료, 서명, 패밀리 주소 및
기준을 포함할 수 있습니다. 계산을 다른 순서로 완료하더라도 새로운 예약 인덱스가
할당되지 않습니다.

순서화된 버퍼는 예약과 정확한 행 시퀀스를 유지합니다. 배치를 추가하는 것은
연결(concatenation)로 합성되며, 일시 중지는 접두사를 변경하지 않고 유지하며,
전송은 해당 접두사를 보존합니다. 별도의 검증 버퍼는 제공된 선택 경계에서 비어 있는
상태로 시작합니다. 이러한 구조적 법칙은 네이티브 검사기와 독립적인 Lean 리플레이
모두에 의해 검사되는 이식 가능한 증명 항을 가집니다.

`VerumExternalReplay/PredeclaredEvidence.lean`은 또한 정확한 승인 및 위험
회계(risk-accounting) 법칙을 증명합니다. 소스 바인딩 전이는 외부 소스,
비증가(non-increasing) 행 서수 및 소진된 용량을 거부합니다. 보정(calibration)은
마지막으로 소비된 행을 기록하므로 시행 행은 엄격히 더 큰 서수를 가져야 합니다.
선택(selection)은 다음 물리적 서수를 기록합니다. 즉, 검증은 동일한 소스, 순서 및
용량 검사를 유지하면서 해당 서수와 그 이후의 서수를 허용합니다. 유리수 할당
`1 / ((j + 1) * (j + 2))`는 건너뛴 예약이 있는 접두사를 포함하여 전체 유한 접두사
질량(finite-prefix mass)이 최대 1입니다. 이러한 산술 및 승인 확장은 Lean 증명이지
네이티브 항 검사기의 추가적인 산술 기본 연산이 아닙니다.

`verification/external/lean/check_predeclared_export.py`는 고정된 선언 및 선택
스냅샷을 이러한 법칙과 대조하여 검사합니다. 이 스크립트는 선언 식별자, 네이티브
지불 서수, 유지된 소스 및 기원, 순서화된 샘플 접두사, 용량, 캐시된 입력 대
독립적으로 도출된 입력, 그리고 검증 승인을 비교합니다. 거부된 사전
선택(preselection) 행에 대해서는 일반 소스, 순서 및 용량 가드는 이를 허용하지만
선택 프론티어(frontier)는 이를 거부하고 버퍼를 보존함을 검사합니다. 첫 번째 새
행(fresh row)은 프론티어가 적용된 상태에서 동일한 가드를 통과해야 합니다. 누락된
서명은 누락된 상태로 유지되며, 일치하는 null 필드로 서명을 확립할 수 없습니다.
보고서에는 거부 진단 텍스트, 에포크 간(cross-epoch) 대체 소스, 기준 의미론 및
정확한 문법 기수를 포함한 미검증 의무가 나열됩니다.

이 모델을 프로그램에 적용하려면 실제 고정 선언, 행 출처(provenance), 자원 거부 및
선택 경계에 대한 내보내진 증인이 필요합니다. 이 모델만으로는 런타임 자원의 단일
소비, 통계적 독립성 또는 물리적 선택 이후에 검증이 시작되었음을 확립하지 못합니다.

## 신뢰할 수 없는 입력과 한도 {#untrusted-inputs-and-limits}

신뢰할 수 없는 아티팩트에는 프로세스 어댑터를 사용하십시오. 이 어댑터는 항을
파싱하기 전에 새 자식 프로세스를 시작하고, 상속된 환경 변수를 지우며, 완료, 오류
또는 타임아웃 시 자식 프로세스를 회수(reap)합니다. 부모 프로세스는 워커의 논리
프로파일, 검사기 식별자, 자원 정책 및 결과 일관성을 검증합니다. 증명 메타데이터는
검증기의 예산을 선택하거나 확대할 수 없습니다.

기본 승인 정책은 1 MiB의 입력, 65,536개의 항 및 우주 노드, 그리고 논리적 구조 깊이
128을 허용합니다. 반복적 JSON 엔벨로프(envelope) 검사는 디코딩 전에 물리적 중첩의
경계를 정하며, 논리적 경계는 별도로 검사됩니다. `verum_source_proof`는
`SourceReport::decode_bounded` 및 `SourceReport::decode_for`에서 `AdmissionLimits`
구조적 경계와 함께 동일한 반복적 `O(1)`-스택 JSON 엔벨로프
검사(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`)를 적용하므로,
128개 JSON 컨테이너보다 깊은 유효한 직렬화 증명 보고서와 영구 저장된 Studio
영수증이 고정된 128-컨테이너 파서 상한에 걸리지 않고 일반 스택에서 깔끔하게
디코딩됩니다. 기본 워커 정책은 벽시계 시간(wall time) 5초, CPU 시간 3초, 16 MiB
스택, 64 KiB 출력 및 512 MiB 메모리 종료 임계값을 허용합니다. 이들은 검증기의
기본값이지 수학적 정리의 크기에 대한 제한이 아닙니다.

호출자는 정책을 명시적으로 선택합니다. 위의 항등 예제의 경우:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI는 또한 `--max-bytes`, `--max-depth`, `--cpu-seconds`, `--memory-bytes`,
`--stack-bytes` 및 `--output-bytes`를 허용합니다. 임베디드 통합은
`limits::ReplayLimits` 값과 함께 `process::replay_with_limits`를 사용합니다. 직접
신뢰 리플레이는 `limits::AdmissionLimits`와 함께 `admission::replay_with_limits`를
사용합니다. 명시적 정책은 조용히 기본값으로 고정(clamp)되지 않습니다. 상속된 OS
한도는 더 엄격한 상한을 부과할 수 있으며 워커가 이를 기록합니다. 지원되지 않는
프로세스 한도 구성은 무제한 리플레이로 폴백(fallback)되지 않습니다.

보고서는 `accepted`, `rejected`, `unsupported`, `resource_exhausted` 및
`inconclusive`를 구분합니다. 구조적 예산 또는 알려진 프로세스 예산 소진은
`resource_exhausted`이며, 사용할 수 없는 워커, 크래시 또는 유효하지 않은 워커
응답은 `inconclusive`입니다. 종료 코드는 수락 시 0, 거부 시 1, 지원되지 않는 요청
또는 사용 오류 시 2, 자원 소진 시 3, 미결 결과 시 4입니다. 소진이나 미결 결과 어느
것도 정리가 거짓임을 확립하지 않습니다. 예산을 늘리면 더 많은 검사 작업이 승인될
뿐 누락된 증명 증거가 제공되지는 않습니다.

주소 공간 한도를 지원하는 Unix 시스템은 선택된 상한을 강제합니다. macOS는 샘플링된
상주 메모리(resident-memory) 모니터링을 사용하므로 샘플 사이에 임계값이 초과될 수
있으며 즉각적인 할당 보장이 아닙니다. 엄격한 총 메모리 경계가 필요한 배포
환경에서는 OS 또는 컨테이너 수준에서 워커 서비스를 추가로 제한해야 합니다.

네이티브 리플레이는 먼저 명시적 치환으로 판단을 검사한 다음 평가에 의한 정규화로
검사합니다. 각 알고리즘은 명시적 작업 스택에서 여전히 확립해야 하는 타이핑
전제(typing premise)를 추적합니다. 도출(derivation)이 전제 예산을 소진하면
보고서는 진단 코드 `derivation_limit`와 함께 `resource_exhausted`를 포함합니다.
치환 검사기는 약한 헤드 축약(weak-head reduction)의 단계가 소진될 때 별도로
`normalization_limit`를 보고합니다. 두 결과 모두 판단을 미결 상태로 남겨 둡니다.

독립적인 Lean 리플레이는 자체 타이핑 규칙을 실행하고 자체 자원 한도를 보고합니다.
그 재귀 깊이 예산과 네이티브 검사기의 전제 및 축약 예산은 서로 다른 연산을
계산합니다. 신뢰할 수 없는 입력에 대해서는 CPU 시간과 메모리도 제한하기 위해
격리된 리플레이를 사용하십시오.

이식 가능한 인증서 대조군은 네이티브 검사 및 독립 검사로부터 완료된 의미적 판정을
요구합니다. 빈 배터리, 지원되지 않는 결과, 소진된 검사 및 일관되지 않은 보고서는
게이트에 실패합니다. 차등(differential) 캠페인에는 또한 비어 있지 않은 작업과 최소
두 개의 구별된 등록 검사기가 필요합니다. 알고리즘 간의 일치는 회귀 증거이지 커널
건전성에 대한 증명이 아닙니다.

이식 가능한 리플레이 영수증은 새로운 호출 UUID를 정확한 배터리, 예상 결과, 기반,
생성자 소스 및 검사기 실행 파일 해시에 바인딩합니다. 자동화된 워크플로에는
호출자가 생성한 새 UUID와 함께 `--run-id`를 사용하십시오. 재시도 시 절대
재사용하지 마십시오. 발행은 원자적 교체(atomic replacement)를 사용합니다. 중단된
작업은 `running` 또는 `failed` 상태로 남으며, 실행별 영수증은 `.runs` 디렉터리의
보고서 옆에 위치합니다. 소비자는 예상 실행 ID, 요청 매니페스트 및 프로세스 종료
코드와 함께 `certificate_runner.require_replay_report`를 사용합니다. 요청 비교는
모든 깊이에서 정확한 JSON 값을 보존하므로 `true`, `1`, `1.0`은 서로 대체될 수
없습니다. 경로, 이전 영수증 또는 종료 코드만으로는 요청된 리플레이가 완료되었음을
확립할 수 없습니다.

레거시 CLI 감사 아티팩트에는 이러한 입력/실행 바인딩이 없습니다.
`verum audit --bundle`은 현재 게이트 실행 상태와 실행 파일 식별자를 기록하며 해당
파일들을 증거로 로드하지 않습니다. 그 `checks_passed` 필드는 구성된 게이트 실행을
설명하며 `l4_load_bearing`은 거짓입니다. 독립적인 증명 승인에는 여전히 정확한
명제(statement), 가정 및 검사된 인증서가 필요합니다.

우주 레벨은 컴팩트 직렬화를 위해 유계 정수를 사용하고 더 큰 값에 대해서는 구조화된
후속자(structured successor)를 사용합니다. 정수 너비가 우주 계층 구조를 제한하지는
않습니다. 네이티브 알고리즘과 독립적인 Lean 리플레이 모두 오버플로 예외 없이
주장된 타입의 카인드(kind)를 포함하여 이러한 레벨에서의 일반 형성(formation)을
검사합니다. Lean 후속자 정리는 정확한 증가와 엄격한 성장을 증명합니다. 실제 컴팩트
오프셋 구현은 구조적으로 전함수(total)이며, Lean은 선언된 와이어 도메인 조건
하에서 정확한 지시 대상(denotation), 유계 와이어 리터럴의 보존, 그리고 공통
오프셋의 소거를 증명합니다. 접두사 추출 및 제거 역시 구조적으로 전함수입니다.
Lean은 사용 가능한 접두사를 제거하면 정확히 그 양만큼 빼지고, 유효한 와이어
리터럴이 보존되며, 접두사를 다시 더하면 원래 지시 대상이 복원됨을 증명합니다. 사용
가능성 조건은 필수적이며, 과도한 제거는 절단된(truncated) 자연수 뺄셈으로
정당화되지 않습니다. 최댓값 평탄화 및 재조립은 Lean 검사기에서 전함수입니다. 그
증명들은 빈 입력과 0 제거를 포함하여 완전한 유한 최댓값을 보존하고 유효한 입력
조건 하에서 유효한 와이어 구문을 유지합니다. 이러한 법칙들은 전체 레벨 정규화기나
타입 검사기의 건전성을 확립하지 않습니다.

## 증거의 범위 {#scope-of-the-evidence}

수락은 제공된 형식적 판단에 대해서만 정확히 성립합니다. 이는 산문(prose) 정리가
올바르게 번역되었다거나, 런타임 프로그램이 수학적 모델을 구현한다거나, 또는 외부
인용과 그래프 에지가 유효한 전제라는 것을 인증하지 않습니다. 소스 정교화와 가져온
이론에는 별도의 계약과 증거가 필요합니다.

지식 시스템은 리플레이 결과를 정확한 소스 아티팩트, 리비전 및 검사기에 바인딩해야
합니다. 바이트가 변경되면 다시 리플레이해야 합니다. 성공적인 검증을 주장하는
가져온 JSON을 검사기 실행 대신 신뢰해서는 안 됩니다. 의존성 최신성(currency)과
증명 유효성은 별개의 속성이므로, 하나의 정확한 명제에 대한 증명이 편집된 명제를
정당화하지는 않습니다.
