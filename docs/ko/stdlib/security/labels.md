---
sidebar_position: 12
title: "labels — 런타임 분류 태그"
description: "레이블 값, 명시적 흐름 비교 및 Labeled 래퍼 API."
status: partial
status_detail: "Ring 5 (도메인). core-tests/security/labels는 Label 배리언트, Labeled 생성, flows_to 순서 및 join을 다루며 인터프리터에서 통과합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/ko/docs/stdlib/security/labels"
---

# `core.security.labels` — 런타임 분류 태그 {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — 런타임 정보 흐름 분류 태그**

`core.security.labels`는 값에 분류 태그를 쌍으로 연결하고 해당 태그를
비교하거나 결합하는 함수를 제공합니다. 레이블은 런타임 값입니다.
즉, `Secret`을 가진 `Labeled<Text>`와 `Public`을 가진 `Labeled<Text>`는
동일한 타입을 가집니다. 이 래퍼는 정보가 로그, 응답 또는 기타 출력에
도달하는 것을 자동으로 방지하지 않습니다.

## 빠른 시작 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API 요약 {#api-summary}

| 심볼 | 시그니처 | 역할 |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | 런타임 분류 태그 부착 (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | 표준 순서(`Public <= Internal <= Secret <= TopSecret`) 또는 동일한 `Custom { name }` 검사 |
| `join` | `fn(a: Label, b: Label) -> Label` | 표준 레이블의 최소 상계(비교 불가능한 사용자 정의 레이블은 `TopSecret`으로 폴백) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | 페이로드에 `op`를 적용하고 결과에 `join(a.label, b.label)` 태그를 지정 |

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
    | Custom { public name: Text };
```

`Label`은 `PartialEq`, `Eq`, `Clone`, `Display` 및 `Debug`를 구현합니다.
`flows_to(lo, hi)`는 다음 표준 순서에 따라 `Bool`을 반환합니다:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

이 함수는 태그를 비교할 뿐이며, 그 결과를 어떻게 활용할지는 호출자가
결정합니다. 예를 들어 `Secret`에서 `Public`으로의 비교는 `false`를
반환하는 반면, 역방향 비교는 `true`를 반환합니다.

사용자 정의(custom) 레이블은 동일한 이름을 가진 사용자 정의 레이블로만
흐를 수 있습니다. `Public`과 `TopSecret`을 포함한 어떠한 표준 레이블과도
상호 간에 흐르지 않습니다. 이 모듈에는 추가적인 순서 관계를 선언하는
API가 없습니다. 애플리케이션에 다른 순서가 필요하다면 해당 정책을 별도로
구현하고 적용해야 합니다.

## `Labeled<T>` 래퍼 {#the-labeled-wrapper}

`Labeled<T>`는 두 개의 공개 필드 `public label: Label`과 `public value: T`를 노출합니다(`Label.Custom` 역시 `public name: Text`를 노출합니다). 태그된 값을 생성할 때는 `labeled` 팩토리를, 이항 연산에서 레이블을 전파할 때는 `combine`을 사용하십시오. 적절한 경우 외부 코드에서 `x.label`과 `x.value`를 직접 조회할 수 있습니다:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled`는 값이 어떻게 얻어졌는지 검증하지 않고 제공된 태그를 부착합니다.
`combine`은 두 원시 값으로 `op`를 호출한 다음, `join`으로 결합된 태그와
함께 그 결과를 반환합니다. 콜백이 `T`를 반환하므로 `combine`은
`Labeled<T>`에서 `Labeled<U>`로의 일반적인 변환은 아닙니다.

콜백은 일반 함수입니다. 레이블 전파는 콜백의 부수 효과를 제한하거나
인자가 노출되는 것을 막지 못합니다. 기밀성이 중요한 모든 곳에서는 콜백의
동작과 출력 연산을 검토하십시오. 런타임 레이블은 컴파일 타임 정보 흐름
격리가 아니라 명시적인 분류 메타데이터를 전달합니다.

## 태그 비교 및 결합 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 입력 | `join` 결과 |
|---|---|
| 두 표준 레이블 | 표준 순서에서 더 높은 레이블 |
| 같은 이름의 사용자 정의 레이블 | 해당 사용자 정의 레이블 |
| 서로 다른 사용자 정의 레이블, 또는 사용자 정의 레이블과 표준 레이블 | `TopSecret` |

표준 레이블의 경우 `join`은 최소 상계(least upper bound)를 계산합니다.
비교 불가능한 사용자 정의 레이블에 대한 `TopSecret` 폴백은 단지 반환값일
뿐이며, `flows_to`는 여전히 사용자 정의 레이블에서 `TopSecret`으로의
흐름을 거부합니다. 이 폴백을 두 입력이 모두 사용자 정의 정책 하에서
결과로 흐를 수 있다는 증명으로 취급하지 마십시오.

## 애플리케이션에서 레이블 사용하기 {#using-labels-in-an-application}

애플리케이션이 관련 태그를 보유한 지점에서 명시적 분류 결정을 내릴 때
`Label`과 `flows_to`를 사용하십시오. 정책을 강제하려는 연산을 수행하기
전에 결과를 확인하십시오. 이 모듈에는 내장 검사 로깅이나 직렬화 어댑터가
포함되어 있지 않으므로, 정책 강제는 호출 지점에서 명시적으로 처리해야 합니다.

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

로그와 공개 응답에서 비밀을 차단하는 것은 그러한 출력을 생성하는
애플리케이션 코드의 책임입니다. `Labeled<T>`를 생성한다고 해서 로거가
태그를 추적하게 되지는 않으며, 일반 `Text`가 이 래퍼를 거쳤다고 해서
정적으로 제한된 타입이 되지도 않습니다.

이 모듈은 `declassify(Labeled<T>)` 연산, 자동 레이블 하향 감사 또는
`verum analyze --label-lattice` 명령을 제공하지 않습니다. 컴파일러
분류 어노테이션은 별도의 메커니즘이며, 런타임 `Label` 필드가 이를
구성하지 않습니다. 어노테이션이 연산을 인가하는 데 의존하기 전에
[캐퍼빌리티 제한 사항](/ko/docs/stdlib/security/capabilities)을 참조하십시오.

## 소스 및 관련 안내 {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — 위 함수들의 선언과 구현.
- [보안 가이드](/ko/docs/guides/security) — 애플리케이션 보안 실무.
- [리전](/ko/docs/stdlib/security/regions) — 메모리 리전 API 및 제한 사항.
