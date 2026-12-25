---
id: "page:/ko/blog/verum-examined"
slug: "/ko/blog/verum-examined"
title: "Verum이 한 곳에서는 0번 포트를 허용하고 다른 곳에서는 거부하는 이유"
description: "두 표준 라이브러리 호출을 비교해 보고, 65535에서 발생하는 실수를 잡아내며, 검증기가 모든 포트를 거부하는 함수를 어떻게 통과시킬 수 있는지 살펴봅니다."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "ko"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Verum이 한 곳에서는 0번 포트를 허용하고 다른 곳에서는 거부하는 이유 {#verum-examined-making-program-intent-checkable}

[Verum 엔지니어링 블로그](/ko/blog) · 1 / 3 · *게시일 2026-04-17 · Verum Team*

0이라는 값은 Verum 표준 라이브러리의 한 부분에서는 정상 동작하지만 다른 부분에서는 실패합니다. 포트 0으로 IPv4 소켓 주소를 생성하면 0을 그대로 다시 읽어 올 수 있습니다. 반면 같은 정수를 셸 설정 파서에 전달하면 오류가 발생합니다. 검증 로직은 어느 쪽을 따라야 할까요?

우리가 원하는 것은 **고정 포트(fixed port)**를 지정하는 설정 필드입니다. 여기에는 명확한 규칙이 따릅니다. 1부터 65535까지의 모든 정수는 허용하고 그 외의 값은 모두 거부하는 것입니다. 간단한 구현을 표준 라이브러리와 비교해 보고, 숫자 한 자리 오류를 심어 본 다음, 검증기가 올바르다고 증명할 수 있는 훨씬 더 잘못된 구현을 작성해 보겠습니다.

## 어느 연산이 0을 허용할까요? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr)는 주소를 생성하며 허용 범위에 0이 포함됩니다. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr)는 정수를 받아 `Result`를 반환하며 하한값은 1입니다. 소켓을 열지 않고도 두 함수를 모두 호출해 볼 수 있습니다.

다음 내용을 `ports.vr`로 저장합니다. 첫 번째 줄이 파일을 [스크립트 모드](/ko/docs/getting-started/script-mode)로 설정하므로 함수 선언과 나란히 호출문을 둘 수 있습니다.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

주소 단언(assertion)은 통과합니다. 인터프리터는 다음과 같은 행을 출력하고 정상 종료합니다.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

이미 비교할 두 구현이 있는데 왜 `expected`를 따로 전달할까요? 만약 두 구현이 우연히 모두 0을 허용한다면 서로 일치하는 것처럼 보이면서도 설정 규칙을 위반하게 됩니다. 각 단언문은 테스트 케이스에 명시된 판정 기준과 각각의 결과를 비교합니다.

## 단언 실패 직전의 마지막 줄 {#verification-results-have-different-meanings}

다른 부분은 그대로 두고 `valid_port`에서만 `n < 65536`을 `n < 65535`로 바꾼 뒤 같은 명령을 실행해 봅니다. 두 표현식 모두 타입이 `Bool`이므로 `check`는 여전히 성공합니다. 인터프리터는 다음 두 줄까지 출력을 진행합니다.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

`sample`의 두 번째 단언이 실패하고 프로세스는 종료 코드 1로 종료됩니다. 테스트 리포트를 읽을 때 65536에 대한 행이 빠진 것은 중요합니다. 해당 테스트 케이스가 파일에 들어 있기는 하지만 이번 실행에서는 그 지점에 도달조차 하지 못한 것입니다. 원래의 비교식으로 되돌립니다.

## 규칙을 깨뜨리는 입력 찾아내기 {#types-and-contracts-make-requirements-inspectable}

술어 함수를 별도 파일 `policy.vr`로 분리합니다. 요구사항의 포함 범위(양 끝값 포함)를 사용해 [사후 조건](/ko/docs/verification/contracts)을 작성하고, 본문에는 미만 조건의 상한을 그대로 둡니다.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

검증 리포트에는 `1 proved`가 표시됩니다. 위반 사례를 찾으려면 검증기가 본문과 사후 조건의 결과가 어긋나는 정수를 찾아야 합니다. 정수 범위에서 65536보다 엄밀히 작은 가장 큰 값은 65535이고, 반대쪽 끝에서 0보다 큰 가장 작은 정수는 1입니다. 두 표현식은 허용 범위 안팎 모든 값에서 일치합니다.

`ensures`는 건드리지 않은 채 `policy.vr`의 본문만 아까와 같이 수정해 봅니다. 이번에는 `verify`가 실패로 종료되며 다음과 같은 반례를 제시합니다.

```text
n = 65535
result = false
```

검증기는 샘플 포트 목록을 전혀 받지 않았습니다. 입력으로 받은 것은 함수 자체와 그 반환값에 대한 명제뿐입니다. 시간 초과가 발생하거나 검증 의무(obligation)가 없는 리포트가 나왔다면 이 명제는 미해결 상태로 남았을 것입니다.

## 모든 포트를 거부하면서도 검증을 통과하는 함수 {#packages-and-foundations-need-an-auditable-trust-boundary}

코드 리뷰에서 “허용되는 모든 포트가 범위 안에 있는지 확인하세요” 같은 그럴듯한 코멘트가 달릴 수 있습니다. 바로 그 요구사항을 `weak.vr`에 그대로 적어 보겠습니다.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

리포트에는 다시 `1 proved`가 출력됩니다. `!result || …`를 왼쪽에서 오른쪽으로 읽어 보십시오. 함수가 포트를 거부할 때마다 첫 번째 항이 이미 참이 됩니다. 두 번째 항이 실제로 역할을 해야 하는 입력은 하나도 없습니다.

`!result ||` 부분만 `result ==`로 바꾸고 파일을 다시 검증합니다. 양방향 동치 규칙을 적용해 실행하면 `n = 1`, `result = false` 반례가 발견됩니다. 허용 범위 안의 어떤 정수를 택하더라도 동일한 결함이 드러납니다.

## 테스트 스위트에 남겨 둘 것들 {#dependencies-computation-and-architecture-answer-different-questions}

두 라이브러리 호출 옆에 0 케이스를 남겨 두십시오. 이는 어떤 API가 이 설정 필드의 의도와 일치하는지를 기록해 줍니다. 65535 케이스 역시 두 가지 상한 조건을 구별해 주므로 유지해야 합니다. 또한 새 계약(contract)을 검토할 때는 함수 본문을 상수로 바꿔 보십시오. 그래도 증명이 통과한다면 요구사항의 어느 방향만을 작성했는지 점검해야 합니다.

`policy.vr`의 증명은 정수 술어 함수만을 다룹니다. 스크립트는 일곱 개의 입력으로 파서를 확인합니다. 두 예제 모두 설정 문자열을 파싱하거나 주소 바인딩을 시도하지는 않습니다. 배포 단계의 점검에서는 여전히 실제 바인딩을 시도하고 이미 사용 중인 포트 상황을 처리해야 합니다.

[다음 글](/ko/blog/architecture-as-types)에서는 작성기(writer)가 언제 변경 사항을 승인(acknowledge)할 수 있는지를 다룹니다. [세 번째 글](/ko/blog/ai-agents-tests-and-proofs)에서는 모든 출력값은 그대로 유지하면서 호출 조건을 깨뜨리는 변경을 살펴봅니다.
