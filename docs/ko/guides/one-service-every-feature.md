---
sidebar_position: 8
title: 하나의 서비스, 모든 기능
description: 대부분의 언어에는 없지만 Verum에는 있는 기능들로 구축한 패키지 레지스트리입니다 — 각 기능은 실제 규칙 위에서 제 역할을 합니다.
locale: "ko"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/ko/docs/guides/one-service-every-feature"
---

# 하나의 서비스, 모든 기능 {#one-service-every-feature}

패키지 레지스트리는 Verum의 존재 이유를 확인하기에 좋은 예제입니다.
패키지 레지스트리에는 중요하면서도 서술하기 쉬운 규칙들이 있습니다:
배포된 버전은 절대 되돌아가지 않고, 업로드 토큰은 한 번만 소모되며,
서명은 반드시 기록되어야 하고, 시간은 암묵적 배경 사실이 아니라
입력값으로 다뤄집니다. 아래의 모든 규칙은 타입 시스템으로 표현되거나
컴파일러가 증명하며, 각 절에서는 대안 방식을 썼을 때 치렀을 비용을 설명합니다.

여기에 나온 내용은 모두 이상적인 구상이 아니라 — 아래 스니펫은 컴파일되고
실행 가능한 패키지 레지스트리 서비스에서 핵심 발췌한 것으로, 설명하는 기능과
무관한 스토리지 및 헬퍼 상용구(boilerplate)는 생략했습니다.

## 불변식이 타입 안에 살아 있습니다 {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

*정제 타입*은 술어를 스스로 지닙니다. `Component`는 "생성자에서
검증하는 `Int`"가 아니라 음수가 아닌 정수 그 자체이며, 컴파일러는 이 타입이
등장하는 모든 곳에서 그 사실을 알고 있습니다.

대안은 스마트 생성자와 주석을 두는 것뿐인데, 그러면 타입이 불변식을
잊어버리기 때문에 사용하는 지점마다 불변식을 다시 확립해야 합니다.

## 핵심 규칙은 테스트가 아니라 증명됩니다 {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures`는 **모든** 입력에 대해 형식 검증 엔진에 의해 입증(discharge)됩니다.
테스트 스위트는 표본만 검사하지만, 이것은 그렇지 않습니다.

두 함수 모두 증명 경계를 넘어 레코드 수준의 사실을 전달합니다:

- `rank`는 *필드*에 정제 조건이 붙은 레코드를 받습니다(`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). 검증기는 각 필드의 정제 조건을 증명
  컨텍스트로 전파하므로, `requires`에 제약 조건을 반복하지 않고도
  선형 결합이 음수가 아님이 증명됩니다.
- `bump_patch`는 레코드 리터럴을 반환하고 `result`의 필드에 사후 조건을
  명시합니다. 반환된 레코드 리터럴의 명시적 `field: value` 초기화식은
  `result`의 각 필드를 직접 바인딩하므로, `result.patch > v.patch` 역시
  정적으로 증명됩니다.

사후 조건이 성립하지 않으면 컴파일러는 단순히 거부하는 데 그치지 않고
조건을 깨뜨리는 반례 값을 돌려줍니다:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

이것이 바로 "증명이 실패했습니다"와 "여기 반례가 있습니다"의 차이입니다.

## 토큰 소모는 컴파일 타임 속성입니다 {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

배포 토큰을 재전송하는 것은 공급망 공격입니다. `affine`은 두 번째
사용을 **컴파일 오류**로 만들어, 두 번째 요청이 이미 수락된 뒤 네트워크
호출 너머에서 유일성 제약 위반이 발견되는 대신 실수가 작성된 바로 그 자리에서
잡아냅니다.

## 감사 기록의 유실 역시 컴파일 오류입니다 {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum은 대부분의 언어가 하나로 합쳐버리는 두 가지 의무를 분리합니다:

| 수식자 | 의무 | 버리기(drop) |
|---|---|---|
| `affine` | 최대 한 번 | 허용됨 — 클라이언트가 포기한 경우 |
| `linear` | 정확히 한 번 | **거부됨** — 기록이 유실되기 때문 |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rust의 이동(move) 의미론은 표의 첫 번째 행을 제공합니다. 반면 조용히
버려질 수 없는 값인 두 번째 행은 투명성 로그(transparency log)가 필요로 하는
성질이며, 이는 전혀 다른 보장입니다.

## 순수성은 컴파일러가 결정합니다 {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `Divergent`, `FFI`를
포함한 계산 속성은 **본문으로부터 추론**됩니다. `pure`는 컴파일러가
그저 믿고 넘어가는 약속이 아니라, 컴파일러가 검사하는 주장입니다:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

거부되지 *않는* 것에 주목하세요: `pure fn`은 자신의 지역 변수에 값을
대입할 수 있습니다. `let mut acc`에 값을 누적하는 루프는 외부 호출자가
그 상태를 관측할 수 없기 때문에 이를 풀어낸 fold와 똑같이 순수합니다.
계산 속성은 구문적 가변성이 아니라 관측 가능한 부수 효과를 추적합니다.

Haskell에서는 이러한 계층화를 모나드 트랜스포머로 직접 구성합니다. 여기서는
컴파일러가 추론하고, 애너테이션을 그 추론 결과와 대조해 검사합니다.

## 시간은 암묵적 사실이 아닌 입력입니다 {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

`using [Clock]` 절은 시그니처의 일부입니다: 코드를 읽는 사람은 함수가
어떤 주변 기능을 필요로 하는지 바로 알 수 있고, 테스트는 테스트 대상 코드를
건드리지 않고도 고정된 시계를 제공할 수 있습니다.

이는 프레임워크가 아닌 언어 구문으로서의 의존성 주입입니다. 컨테이너도,
전역 변수도, 리플렉션도 없으며 — 요구사항이 타입에 그대로 드러납니다.

## 크기는 타입의 일부입니다 {#a-size-is-part-of-the-type}

레지스트리는 다이제스트(digest)를 저장합니다. 전체 다이제스트는 32바이트이고
화면 표시용 미리보기는 8바이트인데, 둘을 혼동하면 두 패키지가 주소를
공유하게 되는 치명적인 버그로 이어집니다.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

긴 다이제스트가 필요한 곳에 짧은 것을 넘기면 컴파일 오류가 발생하며,
컴파일러는 어떤 너비인지까지 정확히 알려줍니다:

```
error<E400>: Type mismatch: expected '32', found '8'
```

런타임 assert도, 상수 위의 주석도, 코드 리뷰 관례도 아닙니다. C++은
템플릿으로 이에 도달하지만 진단 메시지 품질이라는 대가를 치르며,
대부분의 언어는 아예 도달하지 못합니다.

## 설계에 대한 주장은 하나의 선언입니다 {#a-claim-about-the-design-is-a-declaration}

`requires`와 `ensures`는 한 함수가 약속하는 바를 기술합니다. 하지만 설계
전체가 보장하는 바 — "재배포로 인해 패키지 버전이 절대 뒤로 후퇴할 수 없다"는
주장은 두 연산 사이의 *관계*에 관한 것이므로 단일 함수에 매달 수 없습니다.

대부분의 언어에서는 이런 주장이 설계 문서 속에 있다가 점차 현실과 어긋납니다.
여기서는 컴파일러가 증명하는 선언으로 작성합니다:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

두 번째 선언은 레지스트리가 버전을 정수 하나에 패킹할 때 공간을 너무 좁게
잡아 자주 저지르는 실수를 막는 규칙입니다: `1.2.1000`은 `1.3.0`을 앞질러서는
안 됩니다. `theorem`으로 작성하면 필드 너비는 상수 옆의 주석이 아니라
인코딩의 *증명된* 속성이 됩니다 — `rank` 안의 `1000`을 바꾸면 빌드가
즉시 멈춥니다.

실패할 수 없는 증명은 아무것도 증명하지 못하므로 대조군도 확인해 봅시다.
상한을 `patch < 2000`으로 넓히면 `patch = 1500`이 허용되어 주장이
더 이상 성립하지 않게 되고, 정리는 거부됩니다:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

정리는 컴파일 타임에 증명됩니다. 런타임에 정리를 실행하는 코드는 없으며,
실행되는 것은 그 정리가 확립한 사실에 의존하는 일반 코드뿐입니다.

## 사용처별로 선택하는 3단계 참조 {#three-tiers-of-reference-chosen-per-use}

레지스트리 미러는 패키지 바이트를 전달합니다. 요청마다 복사하는 것은 낭비이고,
원시 포인터를 넘기는 것은 미러가 CVE 취약점을 떠안는 지름길입니다.
대부분의 언어는 프로그램 전체에 대해 단 한 번 답을 내립니다:

- 가비지 컬렉터 — 안전하지만 모든 할당마다 영구적으로 비용을 지불합니다.
- C — 비용은 무료지만 안전성 논거는 코드 리뷰 관례에만 머무릅니다.
- Rust — 무료이고 안전하지만 모든 단계에서 수명이 증명 가능해야 하므로
  증명할 수 없는 형태는 표현할 수 없습니다.

Verum은 안전한 기본값을 둔 채 참조마다 선택할 수 있게 합니다:

```verum
type Blob is { name: Text, size: Int };

// Tier 0 — 아무것도 쓰지 않아도 참조에 대해 세대 검사가 수행됨
pure fn describe(b: &Blob) -> Text { b.name }

// Tier 1 — 증명을 통해 검사가 제거된 동일한 접근
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| 티어 | 구문 | 비용 | 논거를 책임지는 주체 |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` 예산 | 런타임 — 역참조 시 세대 비교 |
| 1 | `&checked T` | 0 | 컴파일러 — 이스케이프 분석이 증명함 |
| 2 | `&unsafe T` | 0 | 개발자 본인(문서로 명시함) |

`&checked`는 `&T`보다 약한 주장이 아니라 더 강한 주장입니다: 컴파일러가
증명할 수 없는 참조는 **아예 그렇게 표기할 수조차 없습니다**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

티어 집합도 닫혀 있습니다 — `&totallyfake T`는 조용히 무시되는 알 수 없는
수식자가 아니라 파싱 오류입니다.

중요한 것은 증명 부담의 방향입니다. 아무것도 적지 않으면 Tier 0을 얻게 되므로
미처 고려하지 못한 경우가 기본적으로 안전하며, 더 저렴한 티어로 내리는 선택은
의도적이고 국소적이며 코드를 읽는 사람에게 명확히 드러납니다.

## 이 모든 것이 모여 만들어내는 결과 {#what-this-adds-up-to}

위의 각 기능은 무언가를 대체했습니다: 유효성 검사 주석, 표본만 검사하는 테스트,
데이터베이스 제약 조건, 코드 리뷰 관례, 모킹 프레임워크, 전역 변수.
요점은 언어가 기능을 많이 가졌다는 것이 아니라, 각 기능이 기존의 대안이
서툴게 처리하던 일을 대신 맡아 제대로 해낸다는 것입니다.
