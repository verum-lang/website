---
sidebar_position: 10
title: 행 다형성
description: 열린 레코드 타입 문법, 함수형 레코드 업데이트, 그리고 현재 타입 검사 제한 사항.
locale: "ko"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/ko/docs/language/row-polymorphism"
---

# 행 다형성 {#row-polymorphism}

> **요약.** 열린 레코드 **타입** `{ x: Int | r }` — "최소한 `x: Int`를 가지며, `r`이 나머지를 나타내는 레코드" — 은 문법의 일부이며 타입 위치에서 파싱됩니다. 타입 검사기는 아직 행 제약 조건을 강제하지 **않습니다**: `x`가 없는 레코드도 `x`가 요구되는 위치에서 허용됩니다. 표현식 수준의 절반(익명 레코드 리터럴, 파이프 스플랫(pipe-splat) 업데이트, 결여 술어(lacks predicate))은 아직 구현되지 않았습니다.

:::warning{title="현재 타입 검사 제한 사항"}
아래 표의 각 제한 사항은 이 페이지에 있는 해당 코드 조각에 대해 `verum check`를 실행하여 직접 재현할 수 있습니다. 구조적 안전성을 위해 열린 레코드 타입에 의존하기 전에 먼저 상태 표를 확인하시기 바랍니다.
:::

## 빠른 시작 {#quick-start}

행 다형성 열린 레코드가 성숙하는 동안에는, 좁은 프로토콜 투영(projection)을 사용하여 공통 필드를 노출하는 모든 레코드를 받아들일 수 있습니다:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## 아이디어 {#the-idea}

닫힌 레코드 타입 `{ x: Int, y: Int }`는 정확히 두 개의 필드를 지정합니다. **열린** 레코드 타입 `{ x: Int | r }`는 "최소한 `x: Int`가 있고, `r`이 그 밖의 모든 필드를 포착한다"라는 뜻을 나타내며, 이를 통해 하나의 함수가 실제로 읽는 필드를 보유한 모든 레코드를 처리할 수 있도록 설계되었습니다:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

이것이 설계 의도입니다. 아래에서는 현재 구현 수준을 설명합니다.

## 파싱되고 동작하는 기능 {#what-parses-and-works}

**시그니처에서의 열린 레코드 타입.** `grammar/verum.ebnf`(`record_type` 생성 규칙)는 다음과 같이 정의되어 있습니다.

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

따라서 `{ x: Float, y: Float | r }`는 모든 타입 위치에서 문법적으로 올바르며, 파서가 이를 생성합니다(`TypeKind::Record { fields, row_var }`). 이 방식으로 선언된 함수는 컴파일되며, 해당 함수에 `Point`를 전달하는 것도 허용됩니다.

문법은 목록이 아니라 **하나의** 행 변수만 허용한다는 점에 유의하십시오: `{ x: Int | r, s }`는 언어 문법에 속하지 않습니다.

**쉼표 표기법을 사용한 레코드 업데이트.** 함수형 업데이트는 지원됩니다 — `field_inits`는 선택적인 `'..' , expression`으로 끝납니다:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // 정상: b는 base에서 가져옴
```

이 구문은 앞에 **이름이 있는 타입**이 와야 하며 `..` 앞에 **쉼표**가 필요합니다.

## 현재 제한 사항 {#current-limitations}

**열린 레코드 타입은 아무것도 제약하지 않습니다.** 아래 두 호출 모두 허용됩니다:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // 허용됨 — 정상
dist(Only { z: 1.0 });            // 역시 허용됨 — 아직 거부되지 않음
```

두 번째 호출은 `x`도 `y`도 없는 레코드를 전달합니다. 현재 행 타입은 검사 없는 문법이므로, 제약 조건을 강제하기보다는 의도를 문서화하는 역할만 합니다.

**익명 레코드 리터럴은 존재하지 않습니다.** `record_expr = path , '{' , field_inits , '}'`는 이름이 있는 타입을 요구하므로, 다음 코드는 오류를 발생시킵니다.

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

중괄호는 **블록**으로 파싱되고, `a`는 표현식으로 파싱됩니다.

**파이프 스플랫(pipe-splat) 문법은 레코드 업데이트가 아닙니다.** 앞에 이름이 있는 타입을 두고 `{ a: 5 | ..base }`를 작성하면 `5`와 *범위(range)* `..base`의 *비트 OR(bitwise or)* 연산으로 파싱됩니다:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

위에서 보인 쉼표 표기법(`P { a: 5, ..base }`)을 사용하십시오.

**결여 술어(lacks predicate)는 파싱 오류를 일으킵니다.** `where r # y`는 문법과 파서에 포함되어 있지 않습니다:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## 상태 {#status}

| 기능 | 상태 | 동작 |
|---|---|---|
| 열린 레코드 타입 파싱 (`{ x: T \| r }`) | **동작함** | 타입 시그니처에서 허용됨 |
| 열린 레코드 타입 *검사* | **구현되지 않음** | 지정된 필드가 없는 레코드도 허용됨 |
| 레코드 업데이트 `P { a: 5, ..base }` | **동작함** | 오류 0개로 컴파일됨 |
| 익명 레코드 리터럴 `{ a: 1 }` | **구현되지 않음** | `E100` — 블록으로 파싱됨 |
| 파이프 스플랫 `{ a: 5 \| ..base }` | **구현되지 않음** | 범위와의 비트 OR로 파싱됨 |
| 결여 술어 `where r # y` | **구현되지 않음** | `E032` 파싱 오류 |
| 두 개의 행 변수 `{ x: T \| r, s }` | **문법에 없음** | 하나의 행 변수만 허용 |
| 행 기반 프로토콜 디스패치 | **구현되지 않음** | — |

## 참고 자료 {#see-also}

- [타입](./types.md) — 레코드와 닫힌 레코드 형태.
- [제네릭](./generics.md) — 타입 매개변수.
- [문법 레퍼런스 — 타입](../reference/grammar-ebnf.md#2-7-types) — 여기서의 기준이 되는 공식 `record_type` 생성 규칙.
