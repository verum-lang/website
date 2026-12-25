---
sidebar_position: 7
title: "파생 프로토콜 구현"
description: "Verum 타입의 필드로부터 검사된 Clone, 동등성, 해싱, 순서, 기본값 및 타입 지정 데이터베이스 행 구현을 생성합니다."
locale: "ko"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/ko/docs/language/meta/derives"
---

# 파생 프로토콜 구현 {#derived-protocol-implementations}

타입의 동작이 저장된 필드에서 직접 도출될 때 `@derive`를 사용합니다. 컴파일러는 일반 타입 검사기를 통과하는 일반 `implement` 블록을 생성하므로, 제네릭 호출자는 시그니처에서 해당 프로토콜 바운드를 요구할 수 있습니다.

| 속성 | 대상 | 동작 |
| --- | --- | --- |
| `@derive(Clone)` | 명목 레코드 또는 합 타입 | 필드로부터 레코드 또는 활성 배리언트를 재구성합니다. |
| `@clone(copy)` | `Clone`을 파생하는 타입의 명명된 필드 | 저장된 값을 직접 복사합니다. 해당 캐리어에 `Copy`가 필요하며 필드에 선언된 정제를 보존합니다. |
| `@derive(PartialEq)` | 명목 레코드 또는 합 타입 | 선언된 동등성 연산을 통해 대응하는 필드를 비교합니다. 서로 다른 배리언트는 같지 않음으로 비교됩니다. |
| `@derive(Eq)` | 명목 레코드 또는 합 타입 | 구조적 비교를 생성하며 구성 요소에 반사적 동등성(`Eq`)을 요구합니다. |
| `@derive(Hash)` | 명목 레코드 또는 합 타입 | 선언 순서대로 필드를 해싱합니다. 합 타입은 활성 배리언트의 판별자도 함께 해싱합니다. |
| `@derive(Ord)` | 비어 있지 않은 프로젝트 레코드 | 선언 순서대로 사전식 비교를 생성합니다. 표준 라이브러리는 `Ord`에 대한 포괄 구현(blanket implementation)을 통해 `PartialOrd`를 제공합니다. |
| `@derive(Default)` | 비어 있지 않은 프로젝트 레코드 | 각 필드 타입의 `Default.default()`를 호출하여 레코드를 구성합니다. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | 데이터베이스 행 레코드 | PostgreSQL/SQLite 또는 MySQL 결과 행에 대한 타입 지정 SQL 행 디코딩 구현을 생성합니다. |

## Clone {#clone}

생성된 메서드는 원본을 대여합니다. 각 일반 필드에 대해서는 저장된 정확한 타입의 `Clone` 구현을 호출합니다. 사용자 정의 구현은 메모리를 할당하거나, 저장소를 공유하거나, 새 값을 계산할 수 있으며 컨테이너는 이러한 선택을 그대로 따릅니다. 합 타입은 판별자를 보존하고 선택된 배리언트의 페이로드만 방문합니다.

명명된 필드는 `@clone(copy)`를 사용하여 명시적으로 정확한 값 복사를 요청할 수 있습니다. 필드의 캐리어는 반드시 `Copy`를 구현해야 합니다. 정제된 필드의 경우 컴파일러는 선언된 전체 타입으로 원래 값을 읽어 술어를 보존합니다. 임의의 캐리어의 `clone`을 호출하는 방식은 이러한 보장을 제공하지 않습니다.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

여기서 `sequence`는 변경 없이 복사되고 `value`는 자체 `Clone` 구현을 사용합니다. `Sample<T>`를 사용하는 호출자는 `T: Clone`에 대한 증거를 제공해야 합니다. 타입에 `clone`이라는 이름의 고유 메서드를 부여하는 것은 해당 메서드만 제공할 뿐이며, 프로토콜 바운드를 충족하려면 프로토콜 구현이 필요합니다.

복사가 필드 간의 불변성에 의존하거나 필드가 불변성을 유지하기 위해 도메인별 연산이 필요한 경우 수동으로 `implement Clone for T`를 사용합니다. 구현은 완전한 값을 구성해야 합니다. 할당 및 소유 저장소 시맨틱스에 대해서는 [값 복사 계약](/ko/docs/language/memory-model#copy-depth)을 참조하십시오.

## 동등성 및 해싱 {#equality-and-hashing}

반사적이지 않은 값(예: 부동소수점 `NaN`)을 허용하는 관계에는 `PartialEq`를 사용합니다. 저장된 모든 구성 요소가 반사적 동등성을 지원하는 경우에만 `Eq`를 선택합니다.

키에 대한 동등성이나 해싱을 수동으로 정의할 때는 동일한 키가 해셔에 동일한 데이터를 전달하도록 해야 합니다. 파생된 합 타입의 경우 활성 배리언트 판별자가 동등성과 해싱 모두에 기여합니다.

## 순서 및 기본값 {#ordering-and-defaults}

프로젝트 빌드에서 컴파일러는 비어 있지 않은 레코드에 대해 `Ord`와 `Default`를 생성합니다:

- 파생된 `Ord`는 선언 순서대로 `self.<field>.cmp(&other.<field>)`를 `Ordering.then`으로 연결합니다. 표준 라이브러리는 `implement<T: Ord> PartialOrd for T` 포괄 구현을 통해 `PartialOrd`를 제공합니다.
- 파생된 `Default`는 각 필드에 대해 `<FieldType>.default()`를 호출하여 레코드를 구성합니다.

## 지원되지 않는 파생 {#unsupported-derives}

프로젝트 소스에서 적용되지 않은 `@derive(...)` 요청은 `W0507` 경고를 생성합니다. 여기에는 사용자 정의 파생 이름과 일반 소스 생성기가 없는 프로토콜(`Copy`, `Debug`, `Display`, `Serialize`, `Deserialize`, `Builder` 등)이 포함됩니다. 이러한 프로토콜에는 명시적인 `implement Proto for T` 블록을 제공하십시오. 전체 파생 표는 [속성 레지스트리](/ko/docs/reference/attribute-registry#derive)를 참조하십시오.
