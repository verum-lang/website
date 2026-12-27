---
sidebar_position: 35
title: 강제 변환 마커
description: 타입이 컴파일러의 교차 타입 강제 변환에 참여하는 방법 — 그리고 컨테이너가 절대 참여해서는 안 되는 이유.
locale: "ko"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/ko/docs/language/coercion-markers"
---

# 강제 변환 마커 {#coercion-markers}

Verum의 단일화기(unifier)는 사용자의 타입 중 어떤 것이 다른 타입을 대신할 수 있는지
**추측하지 않습니다**. 타입은 `core/base/coercion.vr`의 마커 프로토콜을 구현함으로써
명시적으로 참여합니다. 마커는 메서드도 없고 런타임 비용도 없는 빈 프로토콜이므로,
강제 변환의 표면은 컴파일러 내부에 묻힌 표가 아니라 **읽을 수 있는 선언**이 됩니다.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // 이제 Fd가 Int를 대신할 수 있습니다

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

마커는 표준 라이브러리의 타입뿐만 아니라 사용자 정의 타입에도 동작합니다.

## 빠른 시작 {#quick-start}

`implement IntCoercible for CustomFd {}`를 사용하여 사용자 정의 뉴타입(`CustomFd`)을 정수 강제 변환에 명시적으로 참여시킵니다:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## 마커 목록 {#the-markers}

| 마커 | 구현 시 얻는 기능 | 구현 대상 |
|---|---|---|
| `IntCoercible` | 타입이 양방향으로 `Int`와 단일화됩니다. | 런타임 표현이 **실제로** 정수인 뉴타입: `FileDesc`, `Port`, `Duration`(나노초), `MachPort`, `VmAddress`. |
| `SizedNumeric` | 크기 지정 숫자 타입들이 서로 교차 강제 변환됩니다(`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | `Duration`, `Instant` 같은 크기 지정 숫자 스칼라 래퍼. 사용자 코드에서는 거의 필요하지 않습니다. |
| `TensorLike` | 산술 연산에서 `Float ↔ Tensor<Float>`가 가능해져 `tensor + 1.0`에 리프팅(lift)이 필요 없습니다. | 텐서 형태 값: `DynTensor`, `Vector`. |
| `RangeLike` | 타입이 `(start, end)` 튜플과 단일화되어 슬라이스 표기법과 조합됩니다. | 구간 형태를 나타내는 타입: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | 배열 리터럴(`[1, 2, 3]`)이 사용 지점에서 해당 타입과 단일화됩니다. | 시퀀스 컨테이너: `List`, `Deque`. |
| `BytewiseFfi` | FFI를 위해 타입이 `[Byte]` / `[UInt8]`과 단일화됩니다. | 메모리 내 레이아웃이 패킹된 C 구조체 바이트 미러 그 자체인 타입: `Sockaddr`, `SockaddrIn`. `SocketStream` 같은 상위 래퍼에는 절대 사용하지 마십시오. |

`ArrayCoercible`은 타입 호환성을 확립합니다. 이를 구현한다고 해서 컨테이너에 대한
런타임 변환이 제공되거나 기존 값의 저장소가 변경되지는 않습니다. 지원되는
[배열-리스트 반환 변환](./types.md#returning-an-array-as-a-list)은 함수나 클로저의
반환 경계에서 할당 및 복사를 수행합니다. 그 외의 사용 지점에서는 각자에 맞는
변환 지원이 필요합니다.

`Indexable` 역시 `core/base/coercion.vr`에 존재하지만 **선언적 마커일 뿐**입니다 —
단일화기가 이를 읽지 않으며, 구현하더라도 컴파일러의 강제 변환 동작이 유발되지
않습니다. 인덱싱(`xs[i]`)은 이 마커 없이도 동작합니다.

## 마커를 구현하지 말아야 하는 경우 {#when-not-to-implement}

| 시나리오 | 권장 조치 | 이유 |
|---|---|---|
| 실수로 섞이는 것을 방지해야 하는 도메인 래퍼 (`UserId` vs `OrderId`) | `IntCoercible`을 구현하지 **않음** | `Int`로 다시 합쳐지는 대신 타입 수준의 구분을 유지합니다 |
| 고수준 네트워크 또는 I/O 핸들 (`TcpStream`, `File`) | `BytewiseFfi`를 구현하지 **않음** | 평탄하게 패킹된 C 구조체 바이트 미러만 `[Byte]`와 단일화할 수 있습니다 |
| 런타임 변환이 필요한 제네릭 컨테이너 | `ArrayCoercible` 대신 `From` / `Into` 구현 | 마커는 단일화를 안내할 뿐 런타임 변환 로직을 합성하지 않습니다 |

## 중요한 규칙 {#the-rule-that-matters}

> 강제 변환 대상과 **본질적으로 동일한 것인** 타입에만 마커를 구현하십시오.

`IntCoercible`은 "이 타입의 값은 `Int`가 선언된 곳에서 사용할 수 있고, 그 반대도
가능하다"는 뜻입니다. 파일 디스크립터는 여기에 해당합니다. 반면 `Maybe`, `List`,
또는 범위(range)는 해당하지 않습니다 — 그것들은 무언가를 *담는* 컨테이너이지
정수가 아닙니다.

이 구분은 스타일의 문제가 아닙니다. 컨테이너에 마커를 붙이면 해당 타입의 모든 값에
대한 타입 검사가 무력화되며, 실패는 조용히 일어납니다:

```verum
// 만약 Maybe<T>가 IntCoercible이었다면:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // 허용됨 — 아무것도 변환되지 않습니다
print(z + 1);          // 매 실행마다 달라지는 큰 숫자가 출력됩니다
```

`z`는 `Maybe`의 원시 표현을 담고 있으며, `z + 1`은 포인터에 1을 더합니다. 패닉도
없고 경고도 없으며 종료 상태도 0입니다. 이 코드를 *실행*만 하는 테스트는 통과하며,
출력을 검사하는 테스트만 이를 잡아낼 수 있습니다.

리스트에 대한 `let y: Int = xs;`나 생성자 인자에서도 같은 현상이 벌어집니다.
`Maybe.Some(xs.first())`는 `Maybe<Int>`가 약속된 자리에 `Maybe<Maybe<Int>>`를
생성합니다.

이 세 가지 모두 타입 검사기에 의해 거부됩니다:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## 인덱싱에는 강제 변환이 필요하지 않습니다 {#indexing-does-not-need-a-coercion}

자주 저지르는 실수는 "`xs[i]`가 크기 지정 정수를 산출하므로 컨테이너가 `Int`와
강제 변환되어야 한다"고 추론하는 것입니다. 그렇지 않습니다. 인덱스 표현식은
**원소**를 생성하며, 원소가 `USize`일 때의 `slice[i] + 1` 같은 원소-대-`Int`
확장은 이미 원소 타입에서 `IntCoercible`과 `SizedNumeric`이 처리합니다.
컨테이너는 비교 대상에 포함되지 않습니다:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // 원소이므로 컨테이너 강제 변환이 개입하지 않음
let n: Int = xs.len();
for i in 0..3 { ... }    // 범위도 마찬가지
```

## 마커 체크리스트 {#marker-checklist}

`implement <Marker> for MyType {}`를 추가하기 전에 다음 질문에 답해 보십시오:

1. **런타임 표현이 실제로 동일한가?** `Int`를 감싼 뉴타입은 `IntCoercible`의
   자격이 있지만, 다른 필드들과 함께 `Int`를 보유한 레코드는 해당하지 않습니다.
2. **사용 지점에 런타임 변환이 필요한가?** 마커만으로는 변환이 제공되지 않습니다.
   해당 사용 지점에서 컴파일러나 구체적 메서드가 필요한 변환을 제공하는지 확인하십시오.
   타입 호환성만으로는 충분하지 않습니다.
3. **메서드가 더 명확하지 않은가?** `fd.as_int()`는 호출 한 번의 비용만 들며
   실수로 적용될 일이 없습니다. 강제 변환이 정체성(identity)이 아니라 편의를 위한
   것이라면 메서드를 선호하십시오.

## 참고 {#see-also}

- [타입](./types.md) — 선언 형태, 뉴타입, 별칭
- [제네릭](./generics.md) — 타입 매개변수의 단일화 방식
- [FFI](./ffi.md) — `BytewiseFfi`와 바이트 버퍼 경계
