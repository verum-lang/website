---
id: "page:/ko/blog/ai-agents-tests-and-proofs"
slug: "/ko/blog/ai-agents-tests-and-proofs"
title: "모든 입력 케이스를 통과하는 AI 패치 검토하기"
description: "분기 하나를 수정한 뒤에도 여덟 개의 단언이 모두 통과합니다. 대신 단언 하나를 망가뜨려도 증명은 여전히 통과합니다. Verum에서 두 결과를 모두 재현해 봅니다."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "ko"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# 모든 입력 케이스를 통과하는 AI 패치 검토하기 {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum 엔지니어링 블로그](/ko/blog) · 3 / 3 · *2026-10-28 게시 · Verum Team*

코딩 에이전트와 함께 이 검토 연습을 시도해 보십시오. `if ready && requested`를 `if requested`로 단순화해도 안전한지 물어보십시오. 이를 찬성하는 뻔한 논거는 헬퍼 함수가 결과를 계산할 때 이미 `ready`를 확인하며, 테스트가 세 개의 불리언(Boolean) 입력 조합을 모두 다룬다는 것입니다.

아래 예제에서 수정된 프로그램은 실제로 여덟 개의 단언(assertion)을 모두 통과합니다. 반면 검증기(verifier)는 그중 두 입력에 대해 헬퍼의 계약(contract)을 위반하는 호출을 식별해 냅니다. 우리는 두 결과를 모두 재현한 뒤, 단 하나의 단언만 깨뜨려 실험을 반대로 뒤집어 볼 수 있습니다.

## 반환값의 완전한 진리표 {#the-feedback-loop-can-validate-its-own-misunderstanding}

이 [Verum 예제](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)를 `contracted_transition.vr`로 저장하십시오. 진입점(entry point)은 `publish`에 대한 모든 입력을 한 번씩 실행합니다. 여기서 게시(publication)는 단순한 불리언 결정일 뿐이며, 프로세스 외부로 나가는 메시지는 없습니다.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

한 명령의 실패가 다음 결과를 가리지 않도록 세 명령을 각각 따로 실행하십시오.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

프로그램은 `contracted-transition: all input cases passed`를 출력합니다. [검증 보고서](/ko/docs/architecture/verification-pipeline)에는 세 개의 증명된 함수와 `main: no obligations`가 표시됩니다. 마지막 줄을 기억해 두십시오.

## 가드 하나 제거하기 {#more-execution-is-not-necessarily-more-discrimination}

`publish`에서 이 부분만 변경하고 세 명령을 다시 실행하십시오.

```diff
-    if ready && requested {
+    if requested {
```

`check`는 성공합니다. 인터프리터도 완전히 동일한 메시지를 출력합니다. 검증 보고서에서도 `finish`와 `checked_finish`는 여전히 통과합니다. 실패는 `publish`에서 발생합니다.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

인자가 세 개인 함수의 반례(counterexample)에서 왜 `accepted`가 빠져 있을까요? 검증기가 제시한 두 값을 대입해 봅시다.

| `accepted` | 원래 경로 | 수정된 경로 | 두 경로의 반환값 |
|---|---|---|---|
| `false` | 호출 건너뜀 | `checked_finish(false, false)` | `false` |
| `true` | 호출 건너뜀 | `checked_finish(false, true)` | `false` |

두 호출 모두 `accepted`의 값이 의미를 갖기도 전에 `requires ready`를 위반합니다. 인터프리터 실행에서는 `finish` 내부의 `ready && accepted`를 평가해도 여전히 `false`가 나옵니다. 이는 세 번째와 네 번째 단언이 기대하는 결과와 정확히 일치합니다. 이 표에 행을 아무리 더 추가해도 두 경로를 구별할 수 없습니다.

만약 에이전트가 두 헬퍼 함수에서 `requires ready`를 모두 삭제한다면 어떻게 될까요? 그러면 모든 호출자(caller)가 할 수 있는 일이 달라집니다. 또한 새로운 검증 의무(obligation)가 생깁니다. `finish(false, true)`의 경우 본문은 `false`를 반환하지만 `ensures result == accepted`는 `true`를 요구합니다. 계약에 대한 변경은 그 자체로 별도의 검토가 필요합니다.

## 대신 테스트 깨뜨리기 {#the-evaluator-itself-can-be-wrong}

원래의 분기를 복구하십시오. `main`에서 마지막 단언만 변경하십시오.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

이번에는 인터프리터가 단언에서 멈춥니다. 검증기는 여전히 세 개의 증명된 함수와 `main: no obligations`를 보고합니다. 단언이 잘못된 답을 요구하고 있기 때문입니다. 세 함수의 계약은 어느 것도 바뀌지 않았습니다.

다음은 결과를 나란히 비교한 것입니다. 각 수정은 원본 파일에서 시작합니다.

| 소스 | `check` | `run --interp` | `verify` |
|---|---|---|---|
| 원본 | 통과 | 여덟 개 모두 통과 | 세 개 증명됨 |
| `ready &&` 제거 | 통과 | 여덟 개 모두 통과 | `publish`의 호출 사전 조건 실패 |
| 마지막 단언 반전 | 통과 | `main`에서 단언 실패 | 세 개 증명됨 |

이 두 가지 작은 수정은 검토 절차 자체를 테스트합니다. 자동화 도구가 둘 중 하나라도 통과시킨다면, 어떤 관측이 누락되었는지 알 수 있습니다.

## 단일 선언에 대한 증거 검사하기 {#the-verum-workflow-we-want-to-make-ordinary}

이 호출을 살펴보는 두 번째 방법이 있습니다. 이를 위해서는 `jq`와 별도의 [네이티브 소스 리플레이 워커(native source replay worker)](/ko/docs/tooling/native-proof-replay)가 필요합니다. 세 개의 보고서를 모두 보존하려면 `contracted_transition.vr`의 각 버전에 대해 별도의 디렉터리에서 다음 블록을 실행하십시오.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

원본 파일의 결과는 `verified`이며 `accepted`는 `true`로 설정됩니다. 선택된 함수에는 여덟 개의 입력 케이스가 있습니다. 보고서에는 다섯 개의 검증 의무가 나열됩니다. 그중 세 개는 `function_contract` 항목입니다. 두 개의 `body_call` 항목은 `publish`에서 `checked_finish`로의 호출과 `checked_finish`에서 `finish`로의 호출을 설명합니다. 이는 소스 내의 두 호출 지점(call site)입니다. 앞선 표의 두 행은 동일한 지점에 도달하는 서로 다른 입력을 나타냅니다.

분기가 변경된 버전은 `rejected`, `accepted` 값 `false`, 그리고 진단 코드 `type_mismatch`를 반환합니다. 메시지에는 `publish` 내의 `BodyCall` 의무가 명시됩니다. 해당 소스는 이미 `verum check`를 통과한 상태였습니다. 여기서의 불일치는 네이티브 체커(native checker)가 증명을 검사하는 동안 발생했습니다.

단언이 반전된 파일은 여전히 `verified`를 반환합니다. 전체 보고서에서 `source.sha256`과 `source.span.sha256`을 확인해 보십시오. 파일 해시는 변경되었지만, 선택된 선언의 해시는 그대로 유지되었습니다. `main`은 `publish`를 호출합니다. `publish`와 그에 연결된 헬퍼 함수들을 검사하는 것만으로는 호출자의 기대치까지 검사하지 못합니다.

## 에이전트에게 요청해야 할 것 {#what-exists-and-what-remains-to-build}

증명을 거부한 경우를 포함해 세 워커 프로세스 모두 종료 코드 0으로 종료되었습니다. 요청과 전체 응답을 정확한 소스, 도구 식별 정보 및 종료 상태와 함께 보관하십시오. 선택된 선언과 판정 결과를 확인하십시오. 부정 테스트(negative test)가 잘못된 호출을 드러내기 위한 것이었다면, 해당 호출에 대한 진단 결과를 반드시 확인하십시오. 지원되지 않는 문법이나 리소스 제한이 걸리면 실험은 미결 상태로 남게 됩니다.

이 패치에 대해서는 가드가 호출 지점에서 `ready`를 어떻게 보장하는지 보여 달라고 에이전트에게 요청하십시오. 원래의 가드는 이를 보장하지만, 제안된 대체 코드는 그렇지 못합니다. 모든 반환값이 일치하더라도 패치를 거부해야 하는 이유를 설명하기에는 위의 표에 있는 어느 한 행만으로도 충분합니다.

[포트 예제](/ko/blog/verum-examined)는 계약이 요구사항 전체를 포착하는지 테스트합니다. [복구 예제](/ko/blog/architecture-as-types)는 두 번의 재시도가 서로 다른 작업을 수행하면서도 어떻게 동일한 버전 번호를 생성할 수 있는지 보여 줍니다.
