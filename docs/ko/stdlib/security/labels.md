---
sidebar_position: 12
title: labels — 런타임 분류 태그
description: 레이블 값, 명시적 흐름 비교 및 Labeled 래퍼 API.
locale: "ko"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/ko/docs/stdlib/security/labels"
---

# `core.security.labels` — 런타임 분류 태그 {#core-security-labels-runtime-classification-tags}

`core.security.labels`는 값에 분류 태그를 쌍으로 연결하고 해당 태그를
비교하고 결합하기 위한 함수를 제공합니다. 레이블은 런타임 값입니다.
즉, `Secret`을 가진 `Labeled<Text>`와 `Public`을 가진 `Labeled<Text>`는
동일한 타입입니다. 이 래퍼는 정보가 로그, 응답 또는 기타 출력에
도달하는 것을 자동으로 방지하지 않습니다.

## 레이블과 순서 {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)`는 다음의 표준(canonical) 순서에 따라 `Bool`을 반환합니다:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

이 함수는 태그를 비교하며, 그 결과를 어떻게 사용할지는 호출자가 결정합니다.
예를 들어, `Secret`에서 `Public`으로의 비교는 `false`를 반환하는 반면,
역방향 비교는 `true`를 반환합니다.

사용자 정의 레이블(`Custom`)은 동일한 이름을 가진 사용자 정의 레이블로만
흐를 수 있습니다. `Public`과 `TopSecret`을 포함한 어떠한 표준 레이블과도
서로 흐르지 않습니다. 이 모듈에는 추가적인 순서 관계를 선언하는 API가 없습니다.
애플리케이션에 다른 순서가 필요하다면 해당 정책을 별도로 구현하고
적용해야 합니다.

## `Labeled<T>` 래퍼 {#the-labeled-wrapper}

`Labeled<T>`는 `label: Label`과 `value: T`를 저장합니다. 두 필드는 모두
선언에서 비공개(private)입니다. 공개 API는 `labeled` 팩토리와 `combine`을
제공하며, 필드 접근자, 추출 메서드 또는 `map` 함수는 제공하지 않습니다.
외부 코드는 레코드를 직접 생성하거나 필드를 직접 읽는 대신 내보낸 연산을
사용해야 합니다.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled`는 값이 어떻게 얻어졌는지 검증하지 않고 전달받은 태그를 부착합니다.
`combine`은 두 원시 값으로 `op`를 호출한 다음, `join`으로 결합된 태그와 함께
결과를 반환합니다. 콜백은 `T`를 반환하므로, `combine`은 `Labeled<T>`에서
`Labeled<U>`로의 일반적인 변환이 아닙니다.

콜백은 일반 함수입니다. 레이블 전파는 콜백의 부수 효과를 제한하거나
인수를 노출하는 것을 방지하지 않습니다. 기밀성이 중요한 모든 곳에서
콜백 동작과 출력 연산을 검토하십시오. 비공개 필드만으로는 정보 흐름 제어가
확립되지 않습니다.

## 태그 비교 및 결합 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 입력 | `join` 결과 |
|---|---|
| 두 표준 레이블 | 표준 순서에서 더 높은 레이블 |
| 이름이 같은 사용자 정의 레이블 | 해당 사용자 정의 레이블 |
| 서로 다른 사용자 정의 레이블, 또는 사용자 정의와 표준 레이블 | `TopSecret` |

표준 레이블의 경우 `join`은 최소 상계(least upper bound)를 계산합니다.
비교 불가능한 사용자 정의 레이블에 대한 `TopSecret` 폴백은 반환 값일 뿐이며,
`flows_to`는 여전히 사용자 정의 레이블에서 `TopSecret`으로의 흐름을 거부합니다.
이 폴백을 두 입력이 사용자 정의 정책 하에서 결과로 흐를 수 있다는 증명으로
취급하지 마십시오.

## 애플리케이션에서 레이블 사용하기 {#using-labels-in-an-application}

애플리케이션이 관련 태그를 보유한 위치에서 명시적인 분류 결정을 내릴 때
`Label`과 `flows_to`를 사용하십시오. 정책을 강제하려는 연산을 수행하기 전에
결과를 확인하십시오. 이 래퍼에는 공개 검사 API가 없으므로, 공개 인터페이스를 통해
범용적인 검사된 로깅 또는 직렬화 어댑터를 제공하지 않습니다.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

비밀이 로그와 공개 응답에 포함되지 않도록 해당 출력을 생성하는 애플리케이션
코드를 통해 차단하십시오. `Labeled<T>`를 생성한다고 해서 로거가 해당 태그를
추적하게 되지는 않으며, 일반 `Text`가 이 래퍼를 거쳤다고 해서 정적으로
제한된 타입이 되지도 않습니다.

이 모듈은 `declassify(Labeled<T>)` 연산, 자동 레이블 하향 감사 또는
`verum analyze --label-lattice` 명령을 제공하지 않습니다. 컴파일러 분류
애너테이션은 별개의 메커니즘이며, 런타임 `Label` 필드는 이를 구성하지 않습니다.
연산을 인가하기 위해 애너테이션에 의존하기 전에
[역량 제한 사항](/ko/docs/stdlib/security/capabilities)을 참조하십시오.

## 소스 및 관련 안내 {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — 위 함수들의 선언 및 구현.
- [보안 가이드](/ko/docs/guides/security) — 애플리케이션 보안 모범 사례.
- [Regions](/ko/docs/stdlib/security/regions) — 메모리 영역 API 및 제한 사항.
