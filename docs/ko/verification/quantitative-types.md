---
sidebar_position: 22
title: "양적 타입(Atkey QTT)"
description: "Verum 문서: 양적 타입(Atkey QTT)."
locale: "ko"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/ko/docs/verification/quantitative-types"
---

# 양적 타입 — Verum의 Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum의 모든 바인더는 본문이 바인딩된 변수를 몇 번 사용할 수 있는지 제어하는 **수량(quantity)** `q ∈ {0, 1, ω}`를 선언할 수 있습니다. *소거됨(erased)* (0), *선형(linear)* (1), *무제한(unrestricted)* (ω)의 세 수준은 팬텀 인덱스, 기능(capability) 추적, 파일 핸들 선형성, 무비용 고스트(ghost) 상태를 하나의 타입 시스템으로 포괄합니다.


---

## 빠른 시작 {#quick-start}

값을 소비하여 새로운 영수증(receipt)을 반환하는 함수로 값을 이동시켜 단일 소비 자원 소유권을 모델링하십시오:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. 세 가지 수량 {#1-the-three-quantities}

Atkey 2018 / McBride 2016 양적 타입 이론(Quantitative Type Theory)은 바인더를 세 가지 **자원 클래스(resource class)**로 구분합니다.

| 수량 | 표면 형식 | 사용 횟수 | 런타임 존재 여부 | 사용 사례 |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | 정확히 0번 | 소거됨 | 팬텀 인덱스, 고스트 상태, 명세 전용 매개변수 |
| `One` | `@quantity(1)` | 정확히 1번 | 런타임에 존재 | 파일 핸들, 뮤텍스, 기능(capability), 트랜잭션 |
| `Many` | `@quantity(omega)` | 임의 횟수(≥0) | 런타임에 존재 | 표준 함수형 프로그래밍 기본값 |

Verum의 커널 기본값은 `Many`입니다. 명시적인 수량 애노테이션이 없으면 바인더는 무제한으로 취급되므로 기존 코드는 모두 그대로 동작합니다. 수량은 *선택적(opt-in)*이며, 선형성이 필요하지 않은 사용자는 인체공학적 비용을 전혀 치르지 않습니다.

---

## 2. 표면 형식 {#2-surface-forms}

### 2.1 `@quantity(...)` 타입 지정 어트리뷰트 {#2-1-quantity-typed-attribute}

정규 형식은 매개변수 앞에 부착되는 `@quantity(...)` 어트리뷰트입니다.

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

`@quantity` 어트리뷰트 파서가 허용하는 세 가지 표면 형태는 다음과 같습니다.

| 형식 | 예시 | 로어링(Lowering) |
|---|---|---|
| 정수 리터럴 | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| 경로 식별자 | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | `Quantity.parse`로 파싱 |
| 문자열 리터럴 | `@quantity("omega")` | `Quantity.parse`로 파싱 |

`Quantity.parse`가 인식하는 별칭은 다음과 같습니다.

| 표기 | 해석 결과 |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

알 수 없는 표기(`@quantity(2)`, `@quantity(affine)`, `@quantity(infinity)`)는 다른 수량으로 암묵적으로 강제 변환되지 않고 `QuantityAttr::from_attribute`에 의해 **거부**됩니다(`Maybe.None` 반환).

### 2.2 거부 경로 {#2-2-reject-paths}

| 입력 | 결과 |
|---|---|
| `@quantity(2)` | 거부됨 — `2`는 `{0, 1, omega}`에 속하지 않음 |
| `@quantity(affine)` | 거부됨 — `affine`은 *타입 수준* 수정자(§6 참조)이며 Atkey QTT의 바인더 수량이 아님 |
| `@quantity` (인수 없음) | 거부됨 — 필수 인수 누락 |
| `@quantity(0, 1)` | 거부됨 — 정확히 하나의 인수가 필요함 |
| `@inline(0)` | 무효(inert) — 어트리뷰트 이름이 `quantity`가 아니므로 `from_attribute`가 `Maybe.None`을 반환함 |

위의 모든 거부 경로는 컴파일러의 어트리뷰트 처리 테스트 스위트에 있는 파서 테스트 픽스처로 검증되므로, 새 별칭을 추가하거나 새 형태를 허용하려면 코드 변경과 함께 대응하는 테스트도 추가해야 합니다.

---

## 3. 실습 예제 {#3-worked-examples}

### 3.1 파일 핸들 선형성(q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f를 정확히 한 번 사용 — 유효(VALID)
    bytes
}

// QTT 사용량 검사기(`ViolationKind::OverUse`)가 탐지:
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f를 두 번 사용함
    (a, b)
}

// QTT 사용량 검사기(`ViolationKind::UnderUse`)가 탐지:
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f를 전혀 참조하지 않음
}
```

### 3.2 팬텀 너비(q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width는 컴파일 타임 `meta` 매개변수(자동으로 Quantity::Zero)입니다 —
    // 타입에서는 사용되며 생성된 코드에서 완전히 소거됩니다.
    sha256_of(buf)
}

// QTT 사용량 검사기(`ViolationKind::ErasedUsedAtRuntime`)가 탐지:
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width는 q=0이므로
                                   // 값 수준(계산적) 위치에
                                   // 나타날 수 없습니다.
}
```

### 3.3 기본값(q=ω) {#3-3-default-q-ω}

```verum
// 무제한 — 애노테이션이 없는 것과 동일합니다.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// 기본값(애노테이션 없음) 역시 q=ω입니다. 기존 함수들은 계속 적법합니다.
public fn id<T>(x: T) -> T { x }    // x는 암묵적으로 q=ω를 가짐
```

### 3.4 혼합 수량 {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // 소거됨
    @quantity(1) capability:      Capability, // 선형
    @quantity(omega) message:     Message,    // 무제한
) -> NewState {
    consume(capability);                       // 선형: 한 번만 사용
    log(message);                              // ω: 임의 횟수 사용 가능
    log(message);                              // (여전히 적법)
    next(message)                              // (마찬가지로 적법)
}
```

---

## 4. 강제 규칙과 프런트엔드 동작 {#4-enforcement-current-behavior-and-design}

:::warning{title="프런트엔드 등록 및 권고성 사용량 검사"}

`@quantity`는 파서의 알려진 어트리뷰트 테이블(`crates/verum_fast_parser/src/attr_validation.rs`)에 등록되어 있으므로 `@quantity(...)`는 알 수 없는 어트리뷰트 경고(`W0400`)를 발생시키지 않습니다. 강제 경계는 다음과 같습니다.

- **`attr_validation.rs`에서는 배치 대상이 제한되지 않습니다.** 매개변수가 아닌 항목에 `@quantity(...)`를 배치하더라도 어트리뷰트 검증 단계에서 거부되지 않습니다.
- **인식되지 않는 인수는 `Quantity::Omega`로 폴백됩니다.** `QuantityAttr::from_attribute`(`crates/verum_ast/src/attr/typed.rs`)는 알 수 없는 표기나 잘못된 인자 개수에 대해 `Maybe::None`을 반환합니다. 타입 추론이 `extract_quantity_from_attrs`(`crates/verum_types/src/infer/helpers.rs`)를 호출할 때 유효하게 파싱된 `@quantity(...)`가 없는 매개변수는 컴파일을 중단하지 않고 기본값인 무제한(`Quantity::Omega`)으로 설정됩니다.
- **단독 숫자 형식은 파싱되지 않습니다.** `@0`과 `@1`은 파서에서 `error<E013>: invalid attribute: missing attribute name after @` 오류로 실패합니다. 반드시 `@quantity(...)` 어트리뷰트 형식을 사용해야 합니다.
- **본문 사용량 검사는 권고성 경고를 발생시킵니다.** 함수 본문의 타입 추론(`crates/verum_types/src/infer/modules/function_scope.rs`) 이후, 컴파일러는 `meta` 제네릭 매개변수를 `Quantity::Zero`로, 일반 매개변수를 `@quantity(...)`에 따라 등록한 뒤 문장과 꼬리 표현식(`walk_stmt_for_qtt_usage` 및 `qtt_walker::walk_expr`)을 순회하며 `verum_types::qtt_usage::check_usage`로 사용량을 검증합니다. 위반 사항(`OverUse`, `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`)은 하드 컴파일 오류가 아니라 권고성 추적 경고로 출력됩니다.
:::

내부적으로 `verum_types::ty::Quantity`는 `Type::Quantified { inner, quantity }`와 함께 `Zero`, `One`, `Omega`, `AtMost(n)`, `Graded(n)`을 표현합니다. `crates/verum_types/src/qtt_usage.rs`의 독립 실행형 사용량 추적기는 McBride 2016을 따릅니다. 즉, 순차 합성은 관측된 런타임 사용 횟수를 더하고, 분기 합성(`if` / `match`)은 각 분기(arm) 중 최악의 최댓값을 취하며, `assert_branches_agree`는 선형(`One`) 바인딩이 모든 분기에서 동일한 횟수로 소비되는지 검사합니다.

---

## 5. 다른 타입 시스템 기능과의 상호작용 {#5-interaction-with-other-type-system-features}

### 5.1 정제 서브타입 {#5-1-refinement-subtypes}

수량은 정제 서브타입과 직교적으로 합성됩니다. 수량은 *사용 횟수*를 추적하고 정제 타입은 *값 술어*를 추적합니다. 두 가지 모두 동일한 바인더에 부착할 수 있습니다.

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

정제 검사(`verum_kernel`의 `K-Refine`)와 QTT 사용량 순회(`verum_types::qtt_usage`)는 상호 간섭 없이 동일한 AST 노드에서 동작합니다.

### 5.2 선형 기능의 정제 {#5-2-refinement-of-the-linear-capability}

정제가 붙은 `q=1` 기능은 사용 지점을 한층 더 좁혀 줍니다.

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

선형 규율은 트랜잭션이 *정확히 한 번* 소비되도록 보장하고(이중 지불 방지), 정제는 진입 시 상태가 `TxState.Open`이고 종료 시 상태가 `TxState.Closed`임을 보장합니다. Verum의 조합은 F\*와 Liquid Haskell이 각각 따로 수행하던 기능을 한 번에 제공합니다.

### 5.3 CBGR(권한 기반 세대 참조) 메모리 안전성 {#5-3-cbgr-memory-safety}

양적 타입은 다른 계층에서 CBGR(권한 기반 세대 참조)을 보완합니다. CBGR은 *시간적(temporal)* 메모리 안전성(해제 후 사용 방지)을 강제하고, 수량은 *자원* 규율(정확히 한 번 사용)을 강제합니다. 함수는 CBGR 참조와 선형 값을 동시에 받을 수 있습니다.

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 컨텍스트 시스템 {#5-4-context-system}

수량은 `using [...]` 컨텍스트 시스템과 **독립적**입니다. 선형 바인더는 컨텍스트에 바인딩된 함수 호출로부터 생성될 수도 있습니다.

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

런타임 컨텍스트 그래프는 바인더 선형성 그래프와 완전히 분리되어 있습니다.

---

## 6. `affine` / `linear` 타입 수준 수정자와의 차이 {#6-difference-from-affine-linear-type-level-modifiers}

Verum에는 혼동하기 쉬운 *두 가지* 선형성 관련 표면이 존재합니다.

| 표면 | 계층 | 세분화 수준 | 추적 대상 |
|---|---|---|---|
| `type affine Foo is { ... };` (또는 `type linear`) | 타입 선언 | 타입별 | `Foo` 타입의 값이 최대 한 번 / 정확히 한 번 소비 가능함 |
| `fn f(@quantity(1) x: T)` | 바인더별 | 매개변수별 | 이 특정 `x` 바인딩이 정확히 한 번 사용됨 |

타입 수준 수정자(`type affine Foo` 또는 `type linear Foo`)는 *타입의 소멸 계약*을 제약합니다. 즉, 아핀 타입의 모든 값은 수명 전체에 걸쳐 동일한 "최대 한 번" 규칙을 지닙니다.

이 페이지에서 다루는 바인더 수준 수량(`@quantity(N)`)은 *이 특정 사용 지점*을 제약합니다. 동일한 함수의 서로 다른 매개변수는 타입이 같더라도 서로 다른 수량을 가질 수 있습니다.

두 표면은 **직교적**입니다. 함수는 아핀 타입 인수를 `q=ω`로 받을 수도 있고(함수는 값을 자유롭게 사용하되, *호출자*가 여전히 전역적인 최대 한 번 규칙을 만족해야 함), 비아핀 타입을 `q=1`로 받을 수도 있습니다(이 함수의 이 특정 출현만 선형이며, 해당 타입 값의 다른 호출 지점은 제약받지 않음).

---

## 7. CLI 워크플로우 {#7-cli-workflow}

```bash
verum check                          # @quantity(...)를 파싱하고 추론 후 QTT 사용량 순회를 실행합니다
verum verify                         # 프로젝트의 계약 및 정제 타입에 대한 정형 검증을 실행합니다
verum verify src/main.vr             # 단일 .vr 파일을 검증합니다
verum audit --epsilon                # @enact(Actic)는 수량과 독립적입니다
```

`verum audit --kernel-rules`는 `verum_kernel`이 구현하는 38개의 추론 규칙을 열거합니다. 수량 사용량 검사는 별도의 커널 추론 규칙이 아니라 `verum_types::qtt_usage`의 타입 검사기 패스로 동작합니다.

---

## 8. 참고 문헌 {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.* LICS 2018. — Verum의 표면 형식이 따르는 QTT 계산법입니다.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — 본문 수준의 선형성 강제에 사용된 `q ∈ {0, 1, ω}`의 연산적 처리 및 패턴 바인딩 규칙입니다.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.* — 의존 타입과의 상호작용을 다룹니다.
- Mai, Y. 2017. *On Strict Linearity.* — Verum이 기본적으로 채택한 엄격한 선형성 규율(아핀으로 완화하지 않고 엄격히 q=1 유지)입니다.

---

## 9. Verum 추가 자료 {#9-further-verum-reading}

- [신뢰 커널](trusted-kernel.md) — 본문 수준 수량 검사와 통합되는 커널 수준 불변식 계층입니다.
- [정제 리플렉션](refinement-reflection.md) — 정제 서브타입은 수량과 직교적으로 결합됩니다.
- [CBGR](../language/cbgr.md) — 런타임 메모리 안전성으로, 다른 계층에서 수량을 보완합니다.
