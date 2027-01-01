---
sidebar_position: 13
title: "regions — Tofte-Talpin 리전 계산법"
description: "Tofte-Talpin 리전, 수명 환경 및 리전 집합을 모델링하기 위한 대수적 데이터 타입과 이스케이프 검사 함수입니다."
status: partial
status_detail: "Ring 5 (도메인). core-tests/security/regions가 인터프리터에서 통과합니다. 런타임 세대 아레나는 core.mem.arena에 있으며, 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/ko/docs/stdlib/security/regions"
---

# `core.security.regions` — 리전 계산법 {#core-security-regions-region-calculus}

**Ring 5 (`domain`) — 대수적 Tofte-Talpin 리전 계산법 모델**

## 이 모듈의 실제 역할 {#what-is-this-module-really}

이 모듈은 런타임 리전 할당기가 **아니며**, 자동 컴파일러 패스도 **아닙니다**. 이는 Tofte-Talpin 수명, 리전 집합, 수명 환경 및 이스케이프 건전성(soundness) 검사를 프로그래밍 방식으로 *모델링*할 수 있게 해주는 일반 Verum 데이터 타입과 순수 함수로 구성된 독립형 **대수적 툴킷**입니다.

실제 런타임 범프 포인터(bump-pointer) 할당기는 **[`core.mem.arena`](/ko/docs/stdlib/mem)**(`GenerationalArena`)에 있으며, Weft의 요청별 아레나 풀은 [`core.net.weft.arena_pool`](/ko/docs/stdlib/net/weft/overview)(`ArenaPool`)에 있습니다. `core.security.regions`는 리전 집합을 명시적 값으로 추론하는 분석, 테스트, DSL 및 사용자 정의 검증 도구에 유용한 동반 대수적 모델입니다.

### "리전"이라 불리는 두 가지 개념 {#two-things-that-both-get-called-regions}

| 개념 | 위치 | 정체 |
|---|---|---|
| **런타임 세대 아레나** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | 세대 증가를 통해 O(1) 일괄 무효화를 수행하는 실시간 범프 포인터 할당기입니다. 런타임에 사용됩니다. |
| **리전 계산법 모델** | `core.security.regions` (이 모듈) | 일반 런타임 데이터 타입으로 구현된 Tofte-Talpin 대수: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` 및 `check_no_escape`. |

일반 애플리케이션 코드를 작성 중이고 아레나 할당 스코프가 필요하다면, [`core.mem.arena`](/ko/docs/stdlib/mem)의 런타임 할당기나 [Weft의 `arena_pool`](/ko/docs/stdlib/net/weft/overview)을 사용하십시오.

리전 타입이 지정된 값을 모델링하고 이스케이프 조건을 명시적으로 검사하는 정적 분석기, DSL 또는 테스트 하네스를 구축하고 있다면, 이 모듈이 해당 데이터 구조를 제공합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // 호출자 환경은 리전 ρ와 σ로 시작하여 내부 리전 τ로 진입합니다.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // 복합 값은 ρ와 τ 모두에 의존합니다.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // inner_env 내부에서는 안전하지만(τ가 여전히 활성 상태), outer_env로 반환하면 거부됩니다.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin 계산법 — 30초 요약 {#tofte-talpin-calculus-30-second-refresher}

리전 계산법에서는 모든 할당에 *리전* 이름이 태그로 지정되며, 참조는 대상을 소유한 리전보다 오래 살 수 없습니다. 원래 Tofte & Talpin(1997)이 ML을 위해 도입한 고전적 계산법은 세 가지 개념을 중심으로 합니다:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // 여기서 리전 ρ가 할당 해제됨
```

1. **수명(Lifetimes)** — 리전을 나타내는 기호 이름(`ρ`, `σ`, …).
2. **리전 집합(Region sets)** — 타입이 의존하는 리전들.
3. **이스케이프 검사(Escape check)** — 타입이 리전 `ρ`에 의존하는 반환값은 호출자의 환경에 `ρ`가 포함된 경우에만 유효합니다.

`core.security.regions`는 이러한 각 개념을 일반 Verum 타입으로 표현합니다. Verum 자체는 `letregion` 구문이나 컴파일러가 강제하는 `@lifetime` 리전 패스를 노출하지 **않습니다**. `check_no_escape` 호출은 분석 코드가 명시적으로 수행하는 라이브러리 호출입니다.

---

## API {#api}

네 가지 레코드 타입(`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`)과 `EscapeVerdict.Escape`는 모두 필드를 `public`으로 노출하며, 아래와 같은 생성자 및 집합 연산 헬퍼도 함께 제공합니다.

### 수명과 리전 집합 {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// 추상 리전 — 명명된 수명.
public type Lifetime is { public name: Text };

/// 이름으로 수명을 생성합니다.
public fn region(name: Text) -> Lifetime;

/// List<Lifetime>으로 뒷받침되는 리전 집합.
/// `region_set_union`과 `region_env_push`는 삽입 순서를 유지하고 이름으로 중복을 제거합니다.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### 수명 환경 — "현재 스코프에 있는 리전" {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 새 리전을 스코프에 푸시합니다 — 리전 스코프 진입을 모델링합니다.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### 수명이 지정된 값 {#lifetime-typed-values}

```verum
/// 자신이 의존하는 리전 집합과 쌍을 이룬 타입.
/// `payload`는 출력 가능한 표현("List<Int>", "Tree")으로,
/// 모델이 분석 대상 타입 시스템에 구애받지 않도록 Text로 유지됩니다.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### 이스케이프 검사 — 건전성 게이트 {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// 타입이 의존하는 모든 리전이 호출자의 환경에 있을 때만 Ok를 반환합니다.
/// Escape는 문제가 된 리전과 이를 스코프 밖으로 반출하려는 타입을 보고합니다.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

`region_env_push`와 `region_set_union`을 결합하여([빠른 시작](#quick-start)에 표시된 것처럼) 중첩 스코프의 진입과 이탈을 모델링하거나, 곱 타입(product type)의 리전 집합을 구성 요소 리전 집합들의 합집합으로 계산할 수 있습니다.

---

## 언제 이것을 직접 사용합니까? {#when-do-i-use-this-directly}

애플리케이션 코드가 `core.security.regions`를 직접 호출하는 경우는 드뭅니다. 타당한 직접 사용 사례는 다음과 같습니다:

- **리전 이스케이프를 모델링하는 분석 또는 검증 도구 작성** — `LifetimeType` 값을 계산하고 `check_no_escape`를 질의합니다.
- 사용자 공간에서 추상 리전 스코프를 추적하는 **DSL 구현**.
- **교육 또는 정형 기법 작업** — Verum에서 Tofte-Talpin 이스케이프 술어 실험.

일상적인 아레나 기반 스코프 할당에는 [`core.mem.arena`](/ko/docs/stdlib/mem)(`GenerationalArena`) 또는 [`core.net.weft.arena_pool`](/ko/docs/stdlib/net/weft/overview)(`ArenaPool`)을 사용하십시오.

---

## CBGR 및 메모리 아레나와의 관계 {#relationship-to-cbgr-and-memory-arenas}

Verum의 실시간 메모리 안전성 규율은 이 대수적 모듈과는 별개로 CBGR(권한 기반 세대 참조)의 세 가지 참조 티어와 런타임 세대 아레나로 구성됩니다:

| 메커니즘 | 역참조당 비용 | 보장 |
|---|---|---|
| 기본 [CBGR](/ko/docs/language/cbgr) (`&T`) | < 15 ns 설계 예산 (일반적으로 1–2 ns) | 임의의 수명에 걸친 런타임 세대+에포크 안전성 |
| 승격된 `&checked T` | 0 ns | 이스케이프 분석으로 증명된 컴파일 타임 비이스케이프 |
| 원시 `&unsafe T` | 0 ns | 호출자가 보장하는 안전성; 명시적 탈출구 |
| `core.mem.arena.GenerationalArena` | O(1) 일괄 초기화 | 런타임에 세대 검사가 수행되는 범프 포인터 아레나 |
| `core.security.regions` (이 모듈) | 명시적 호출 | 라이브러리 수준의 Tofte-Talpin 데이터 모델; 컴파일러가 암묵적으로 강제하지 않음 |

`'a`와 같은 수명 토큰은 가독성이나 마이그레이션을 위해 함수 시그니처에서 파싱되지만, 컴파일러에 의해 폐기되며 리전 검사를 트리거하지 않습니다. 댕글링 참조를 방지하기 위해 수명 구문이나 `core.security.regions` 타입에만 의존하지 마십시오 — `&T`, `&checked T` 및 세대 아레나에 의존하십시오.

---

## 보안 관점 — 리전이 `core.security`에 있는 이유 {#security-angle-why-regions-live-in-core-security}

스코프가 지정된 아레나와 이스케이프 추론은 반복적으로 발생하는 메모리 재사용 누출 문제를 다룹니다:

1. **스코프 단위 초기화.** 요청별 `GenerationalArena`를 초기화하면 세대가 증가하므로, 오래된 핸들은 다른 요청의 메모리를 읽는 대신 세대 검사에 실패하게 됩니다.
2. **명시적 이스케이프 모델링.** `core.security.regions` 위에 구축된 도구는 요청 스코프 리전이 태그된 값이 흐름을 허용하기 전에 더 오래 지속되는 환경으로 넘어가는지 검사할 수 있습니다.
3. **명확한 관심사 분리.** 런타임 아레나는 할당과 무효화를 수행하며, `core.security.regions`는 [`core.security.labels`](/ko/docs/stdlib/security/labels)와 함께 추상 이스케이프 술어를 제공합니다.

---

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 대수적 모델 (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## 관련 모듈 {#related-modules}

- [`core.mem.arena`](/ko/docs/stdlib/mem) — 런타임 범프 포인터 할당기 (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/ko/docs/stdlib/net/weft/overview) — `GenerationalArena` 위에 구축된 요청별 아레나 풀.
- [`labels`](/ko/docs/stdlib/security/labels) — 메모리 리전과는 별개인 런타임 분류 태그 및 명시적 흐름 비교.
- [`language/cbgr`](/ko/docs/language/cbgr) — 3티어 참조 안전성 모델.

## 참고 문헌 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — 원 논문.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — Cyclone의 리전 시스템.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004).
