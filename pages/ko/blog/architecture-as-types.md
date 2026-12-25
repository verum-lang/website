---
id: "page:/ko/blog/architecture-as-types"
slug: "/ko/blog/architecture-as-types"
title: "캐시에는 42가 들어 있습니다. 재시작 후에는 무엇이 남을까요?"
description: "Verum 테스트에서 한 줄만 옮겨 쓰기 응답을 너무 일찍 반환해 봅니다. 그런 다음 요청 키만 유실했을 때 재시도가 왜 버전 43을 생성하는지 살펴봅니다."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "ko"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# 캐시에는 42가 들어 있습니다. 재시작 후에는 무엇이 남을까요? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum 엔지니어링 블로그](/ko/blog) · 2 / 3 · *2026-04-25 발행 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

이 줄은 실패한 Verum 테스트에서 나온 출력입니다. 클라이언트는 버전 42에 대한 확인 응답을 받았습니다. 캐시를 통해 읽으면 42가 반환됩니다. 반면 커밋된 행(row)에만 접근할 수 있는 리더(reader)는 41을 얻게 됩니다.

이러한 불일치를 만드는 데는 코드 한 줄이면 충분합니다. 먼저 응답 확인 위치를 커밋 이전으로 옮겨 보고, 이어서 문서는 보존하지만 재시도를 처리하는 데 필요한 정보는 잃어버리는 두 번째 변경을 시도해 보겠습니다. 실험은 전적으로 메모리 내에서 실행됩니다. 각 중단 지점에서 어떤 상태가 살아남을지는 우리가 직접 결정합니다.

## 클라이언트는 무엇을 약속받았는가? {#start-with-questions-the-system-must-answer}

문서 하나와 라이터(writer) 하나를 가정해 보겠습니다. 버전 41에는 `"red"`가 들어 있습니다. 키 7을 가진 요청이 이를 `"blue"`로 교체해 달라고 요청합니다. 그 이후의 편집은 없습니다. 여기서 우리가 원하는 것은 세 가지입니다.

- 클라이언트가 성공 응답을 받은 후에는, 복구 시 반드시 본문 `"blue"`를 가진 버전 42가 반환되어야 합니다.
- 클라이언트가 응답을 놓친 경우, 이미 커밋된 요청을 동일한 키와 본문으로 재시도하면 버전 42를 재사용해야 합니다. 같은 키에 다른 내용이 들어오면 충돌(conflict)이 발생해야 합니다.
- 중단 없는 정상 경로에서는 클라이언트가 실제로 응답을 받아야 합니다. 아무 응답도 하지 않으면 첫 번째 조건이 너무 쉽게 충족되어 버리기 때문입니다.

버전, 키, 본문의 단일 원자적 커밋을 모델링해 보겠습니다. 캐시는 제안된 행을 보관합니다. 시뮬레이션된 중단 상황에서는 오직 `saved`만 살아남습니다. 클라이언트는 자체 관측 상태인 `ack`를 유지하므로, 라이터의 장애가 이미 클라이언트에 전달된 약속을 지울 수는 없습니다.

## 쓰기 과정의 세 지점에서 멈춰 보기 {#architectural-analysis-has-a-model-boundary}

빈 디렉터리에 `tests/recovery.vr` 파일을 만듭니다. `probe`를 호출할 때마다 쓰기 작업이 그 지점에서 멈췄다면 두 리더가 무엇을 보게 될지 확인합니다. 그런 다음 실행을 계속 이어가 같은 실행 안에서 다음 중단 지점까지 다룹니다. 재시도 함수는 살아남은 행과 들어온 요청만 전달받습니다. 그 반환값은 다음에 무엇을 해야 하는지를 나타냅니다.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

인터프리터는 세 줄을 출력하고 정상 종료됩니다.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

처음 두 줄을 살펴봅시다. 응답을 기다리는 클라이언트는 두 경우 모두 동일한 상황을 봅니다. 캐시를 사용하는 리더도 마찬가지입니다. 하지만 재시도는 서로 다른 작업을 수행해야 합니다. 커밋 전에는 버전 42를 새로 추가(append)해야 하고, 커밋 후에는 42를 재사용(reuse)해야 합니다. 재시도가 반환하는 숫자만 검사하는 테스트는 이러한 차이를 놓칠 수 있습니다. 단언문(assertion)에서 배리언트와 그 페이로드인 `Append(42)` 또는 `Reuse(42)`를 함께 확인하는 이유가 바로 여기에 있습니다.

## 캐시 읽기가 거짓 안도감을 주게 만들기 {#three-axes-three-different-obligations}

`main`의 끝에 있던 `ack = true;`를 `probe("queued", cache, saved, ack);` 바로 앞으로 옮깁니다. 그 뒤에 있는 두 프로브는 그대로 두고 명령을 다시 실행합니다.

소스는 여전히 `check`를 통과합니다. 인터프리터는 이 글 맨 위에 나온 줄을 출력하고 종료 코드 1로 종료합니다. `warm`에 대한 단언문은 성공합니다. 반면 `cold`가 아직 41이기 때문에 `if ack` 내부의 첫 번째 단언문은 실패합니다. 바로 이 구간이 성공 응답이 자신이 가리키는 데이터보다 더 오래 살아남아 버릴 수 있는 정확한 지점입니다.

이를 [프로젝트 테스트](/ko/docs/tooling/testing)로 유지하려면 `tests` 디렉터리와 같은 위치에 `Verum.toml`이라는 파일을 추가합니다.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

테스트 러너는 전체 파일 테스트 하나를 찾습니다. 조기 응답 상태에서는 `probe`에서 실패를 보고합니다. 해당 줄을 원래 위치로 되돌리고 테스트를 다시 실행하면 1건 통과가 보고되어야 합니다. 매니페스트가 없으면 프로그램이 실행되기도 전에 테스트 탐색이 중단됩니다.

## 키만 유실해 보기 {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

통과하는 버전에서 시작해 `saved = cache;`를 `saved = Row { version: 42, key: 6, body: "blue" };`로 바꿉니다. 인터프리터를 다시 실행합니다. 출력되는 처음 두 줄은 통과했을 때의 실행 결과와 완전히 똑같이 보입니다. 하지만 이제 `Reuse(42)`를 기대하는 단언문이 실패합니다.

살아남은 행이 이전 요청의 키를 담고 있기 때문입니다. 키 7이 다시 도착하면 `retry`는 첫 번째 분기를 타서 `Append(43)`을 제안합니다. 버전과 본문을 확인하는 새로운 리더라도 유실된 키는 놓쳤을 것입니다. 이것이 바로 요청 기록을 그 결과와 함께 커밋해야 하는 이유입니다.

대입문을 원래대로 복원하고 이번에는 `ack = true;`를 아예 제거해 봅니다. `probe` 호출 세 번은 모두 완료됩니다. 마지막 `assert(ack)`가 실패합니다. 이 마지막 단언문은 이 프로그램에서 특정 성공 경로가 실제로 실행되는지를 검사합니다. 실제 클라이언트가 기다려야 하는 시간의 상한을 검증하려면 별도의 테스트가 필요합니다.

## 아키텍처 선언은 무엇을 확립하는가? {#what-the-compiler-actually-checks}

앞선 두 가지 변경은 연산의 순서와 행의 내용에 관한 것입니다. 쓰기 권한을 완전히 동일하게 유지한 채로도 두 가지 변경을 모두 가할 수 있습니다. [아키텍처 타입](/ko/docs/architecture-types/primitives)의 범위를 확인하려면 다음 선언을 별도의 `publisher.vr` 파일로 저장해 봅니다.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

`modules` 배열에서 `example.publisher`를 찾습니다. 이 모듈의 `annotated` 플래그는 참(true)이며, `shape.requires`에는 `versions`라는 데이터베이스에 대한 쓰기 접근 권한이 기록되어 있습니다. 이 파일은 라이터 구현이 전혀 없어도 검사를 통과합니다.

`Lifecycle.Definition`을 `Lifecycle.Theorem("1.0")`으로 바꾸고 명령을 다시 실행합니다. 체커는 `CveIncomplete`를 보고합니다. 해당 수명 주기에는 구성적 증거(constructive witness), 검증 전략, 그리고 실행 가능한 아티팩트가 필요합니다. 레이블만 바꾸어서는 그중 어느 것도 제공되지 않습니다. 여전히 증거가 입증해야 할 라이터의 속성이 무엇인지 명시해야 합니다.

## 실제 라이터를 어디서 중단해야 하는가? {#the-direction-less-annotation-stronger-correspondence}

이 모델에서는 단일 대입문 하나로 행 전체가 복구 가능해집니다. 실제 스토리지 테스트에서는 다루고자 하는 장애 유형에 대해 해당 결과를 약속하는 계약이 걸린 연산을 식별해야 합니다. 그 연산의 앞뒤에서 라이터를 멈춰 세우십시오. 라이터 외부에 모든 응답을 기록한 뒤 라이터를 중단하고, 새 리더를 열어 버전, 내용, 재시도 결정을 확인합니다. 커밋 후 응답을 유실하는 실행 시나리오도 포함해야 합니다.

이 예제는 `fsync`를 호출하거나 파일을 쓰지 않습니다. 프로세스를 재시작하더라도 운영체제의 캐시된 쓰기 내용은 그대로 남을 수 있습니다. 전원 차단에 관한 주장을 입증하려면 플러시되지 않은 쓰기를 폐기할 수 있는 테스트 환경이 필요합니다. 또한 후속 편집이 허용되기 시작하면, 가장 최근 요청 키 하나만 보관하는 것으로는 오래된 재시도를 식별하기에 충분하지 않게 됩니다.

[포트 예제](/ko/blog/verum-examined)에서는 겉보기에 합리적인 계약이 어떻게 쓸모없는 함수를 통과시킬 수 있는지 보여 줍니다. [다음 글](/ko/blog/ai-agents-tests-and-proofs)에서는 모든 반환값을 확인한 뒤에도 리뷰어가 무엇을 놓칠 수 있는지 살펴봅니다.
