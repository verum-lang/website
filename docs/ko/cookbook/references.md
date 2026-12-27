---
title: "&checked T vs &T vs &unsafe T 사용 시점"
description: 세 가지 참조 티어, 하나의 결정 기준입니다.
locale: "ko"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/ko/docs/cookbook/references"
---

# 참조 티어 — 의사결정 흐름도 {#reference-tiers-a-decision-flowchart}

**순서대로 스스로에게 물어보십시오:**

### 1. 역참조당 1.2–1.7 ns가 중요한가? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **아니오** → `&T`를 사용하십시오. 코드의 90% 이상에서 기본 선택지입니다.
- **예** → 다음으로 계속합니다.

### 2. 컴파일러가 참조가 대상보다 오래 살지 않음을 증명할 수 있는가? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **예, 자동으로 가능** — 이스케이프 분석이 `&T`를 `&checked T`로 승격합니다. 비용: 0 ns. 아무것도 할 필요가 없습니다.
- **예, 그리고 이를 보장받고 싶음** — `&checked T`를 명시적으로 요청하십시오. 이스케이프 분석이 비이스케이프를 증명하지 못하면 컴파일러는 런타임 검사로 조용히 폴백하지 않고 승격을 거부합니다.
- **아니오, 그리고 직접 안전성을 증명할 의향이 있음** → `&unsafe T`.

### 3. 그 외의 경우 {#3-otherwise}

`&T`. **1.2–1.7 ns**(15 ns 목표치 이내) 수준에서는 거의 모든 코드에서 검사 비용이 드러나지 않습니다.

## 빠른 시작 {#quick-start}

일반적인 API에는 기본 `&T` 참조를 사용하고, 컴파일 타임 이스케이프 검증을 통해 제로 오버헤드를 보장받고 싶은 곳에는 명시적 `&checked T`를 사용하십시오:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## 3단계 티어 비교 {#three-tier-comparison}

| 티어 | 구문 | 역참조당 비용 | 안전성 보장 주체 | 일반적 트리거 / 사용 사례 |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | ~1.2–1.7 ns (목표 &lt; 15 ns) | 런타임 CBGR 세대 + 에포크 검사 | 코드의 90% 이상에 대한 기본값; 컬렉션에 저장되거나, 반환되거나, 불투명한 경계를 넘는 참조 |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | 컴파일 타임 이스케이프 분석 | 대여가 실수로 탈출할 때 컴파일 오류를 받고 싶은 핫 내부 루프 및 수치 커널 |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | 호출자가 문서화한 `// SAFETY:` 증명 | FFI 경계, `core.mem`의 사용자 정의 할당자 및 검증된 락프리(lock-free) 자료구조 |

---

## 기본 사례 {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // CBGR로 검사되는 역참조
}
```

95%의 경우 이 형태가 적합합니다. AOT 컴파일 중 이스케이프 분석이 일반적으로 이 검사를 제거합니다.

---

## 명시적 `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

다음 경우에 `&checked T`를 사용하십시오:

- 함수가 성능 임계 경로에 있는 경우(프로파일로 확인된 경우).
- 런타임 검사가 필요한 코드를 컴파일러가 거부하도록 만들고 싶은 경우.
- 호출자가 호출 기간 동안 자연스럽게 참조를 보유하는 경우(스택 지역 변수, 중간 저장 없음).

이스케이프 분석이 `&checked T` 참조가 대상의 수명 안에 머문다는 사실을 입증하지 못할 때 — 예를 들어 가변 필드에 저장되거나, 스코프를 벗어나거나, 불투명한 경계를 넘는 경우 — 컴파일러는 승격을 거부합니다. 그런 위치에서는 `&T`를 유지하거나, 대여가 탈출하지 않도록 코드를 재구성하거나, 명시적인 안전성 논거와 함께 `&unsafe T`를 사용하십시오. 컴파일러 진단이 표시되는 방식은 [도구 → LSP](/ko/docs/tooling/lsp#diagnostics)를 참고하십시오.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: 호출자는 dst.len() >= src.len()이고
    // 두 영역이 겹치지 않음을 보장합니다.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

다음 경우에 `&unsafe T`를 사용하십시오:

- FFI 래퍼 작성 시 — 포인터가 C 코드에서 전달되는 경우.
- `core.mem`의 원시 연산 구현 시.
- 비용 0이 필요하고, 컴파일러가 안전성을 증명할 수 없으며, 안전한 이유를 주석으로 명확히 설명할 수 있는 경우.

모든 `&unsafe T` 사용에는 반드시 정당화 근거가 있어야 합니다. 관례는 다음과 같습니다:

```verum
// SAFETY: <의존하는 불변식과 그 불변식이 보장되는 방식>.
let out: &unsafe T = ...;
```

---

## 승격 검사 {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = 런타임 CBGR(권한 기반 세대 참조) 검사를 수행하는 `&T`.
- **Tier 1** = `&checked T` (명시적 또는 자동 승격).
- **Tier 2** = `&unsafe T`.

자주 호출되는 함수에서 승격률이 낮다면 컴파일러가 검사를 유지해야 했다는 뜻입니다. 원인을 조사해 보십시오. `--escape`가 보고하는 흔한 이유는 다음과 같습니다:

- 참조가 스코프를 벗어나거나 가변 필드에 저장됨.
- async/await 또는 예외 처리 경계를 넘음.
- 외부 함수나 불투명한 경계(클로저, 프로토콜 객체)로 전달됨.
- 할당이 모든 사용 지점을 지배(dominate)하지 못하거나 신뢰도가 승격 임계값 미만임.

---

## 관용적 패턴 {#idioms}

### 루프 내의 짧은 수명 대여 {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item은 &Item이며 승격됨
    process(item);
}
```

거의 항상 비용 0의 `&checked`로 처리됩니다.

### 저장된 참조 → 대신 소유하기 {#stored-reference-own-it-instead}

```verum
// 파싱은 되지만 `'a`는 버려집니다 — 아무것도 보장하지 않습니다
type Cache<'a> is { data: &'a Map<Key, Value> };

// 의도를 명확히 표현하십시오: 레코드가 카운팅된 핸들을 소유합니다
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>`는 참조 카운팅된 힙 핸들을 저장하며, `&T`는 16바이트 `ThinRef`(포인터 + 세대 + 에포크/권한) 또는 32바이트 `FatRef`를 담습니다. 수명이 긴 레코드에서는 `Shared<T>`를 소유하는 편이 소유권 경계를 깔끔하게 표현하고 참조가 Tier 0에 머무는 것을 피할 수 있습니다.

### 연쇄 메서드 호출 {#chained-methods}

```verum
user.address.city.name       // 승격되지 않으면 각 `.` 역참조마다 1.2–1.7 ns 소요
```

최적화기는 일반적으로 인접한 CBGR 검사를 체인의 시작 지점에서 단일 검증으로 통합합니다.

---

## 관련 문서 {#see-also}

- **[언어 → CBGR](/ko/docs/language/cbgr)** — 검사가 동작하는 방식.
- **[아키텍처 → CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 자료구조, 이스케이프 분석, 승격 알고리즘.
- **[성능](/ko/docs/guides/performance)** — 1.2–1.7 ns조차 중요해지는 경우.
