---
sidebar_position: 9
title: "속성 테스팅"
description: "Verum 문서: 속성 테스팅."
locale: "ko"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/ko/docs/tooling/property-testing"
---

# 속성 기반 테스팅 {#property-based-testing}

Verum은 속성 기반 테스팅(property-based testing)을 일급 기능으로
기본 제공합니다. 함수에 `@property`를 표시하고 타입이 지정된 매개변수를
부여하면 테스트 하네스가 무작위 입력(기본값 256회, `[test].proptest_cases = 256`)을 공급하고 실패 시
통합 축소(integrated shrinking)를 수행합니다. 외부 크레이트도,
`Arbitrary` 상용구(boilerplate)도 필요 없습니다. 정제 타입이 생성기
명세의 역할까지 겸하므로 `Int{ it > 0 && it <= 100 }`는 별도 설정 없이
범위 내에서 생성됩니다.

:::tip{title="이 페이지의 모든 코드 조각은 verum check를 통과합니다"}
이 페이지의 예제는 `verum check` 및 `verum test`가 지원하는 어트리뷰트,
생성기, 단언문(`@property`, `@property(runs = N, seed = 0x…)`,
내장 생성기, 정제 기반 `Int{…}` 범위, `core.base.panic`의 단언문)을
사용합니다. 어느 예제든 `tests/*.vr`에 복사하여 바로 실행할 수 있습니다.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## 빠른 시작 {#quick-start}

`verum test` 아래에서 무작위 `@property` 테스트로 승격하기 전에 `fn main()`에서
직접 대합 속성(`reverse(reverse(xs)) == xs`)을 검증하세요:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## 동작 예제 {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

실행 결과:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

`ok (N.NNms)` 시간은 일반 `@test`에서 보는 것과 마찬가지로 반복당 시간이
아니라 N회 전체 반복에 걸린 누적 실제 시간(wall-clock)입니다.

## 속성 실행 방식 {#how-a-property-is-run}

하네스는 함수의 매개변수 AST 타입을 반영(reflect)하여 매개변수별
생성기를 선택하고, 프로세스 내에서 VBC(Verum 바이트코드) 인터프리터를
구동합니다.

```text
@property 발견         →   AST에서 매개변수 타입 읽기
                       →   매개변수별 Generator 선택
                       →   N회 반복(기본값 256):
                             ├─  반복마다 새로운 SplitMix64 시드 생성
                             ├─  각 매개변수를 독립적으로 샘플링
                             ├─  VBC Value로 인코딩하여 함수 호출
                             └─  Panic / AssertionFailed 포착
                       →   실패 시:
                             ├─  축소(탐욕적, 범위 준수)
                             ├─  리플레이 시드 + 최소 인자 출력
                             └─  target/test/pbt-regressions.json에 시드 기록
```

속성 테스트는 `--aot`를 지정하더라도 항상 Tier 0 인터프리터를 통해
실행됩니다. 반복마다 인자를 주입하려면 프로세스 내부에서 `Value`를
구성해야 하는데, 네이티브 바이너리는 반복마다 전체 프로세스를 다시
실행하지 않고는 이를 제공할 수 없으며 그 오버헤드는 PBT에 필요한
성능 수준을 무너뜨리기 때문입니다.

## 지원 타입(생성기 레지스트리) {#supported-types-generator-registry}

| 타입 | 생성기 | 경계값 편향 |
|------|-----------|----------------|
| `Bool` | 공정한 동전 던지기 | — |
| `Int`, `Int64`, `ISize` | 작은 크기 쪽에 편향, 바깥쪽으로 지수 분포 | 15% 확률로 `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` |
| `Int8`, `Int16`, `Int32` (및 `I8`, `I16`, `I32`) | 해당 부호 있는 비트 폭의 정확한 전체 범위에서 균등 분포 | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (및 `U8`, `U16`, `U32`) | 해당 부호 없는 비트 폭의 정확한 전체 범위에서 균등 분포 | — |
| `UInt64`, `U64`, `USize`, `Nat` | 음이 아닌 부호 있는 64비트 범위 `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (또는 `> 0`, `< N` 등) | 범위 내 균등 분포 | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | 15% 확률로 `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` |
| `Text` | 길이 ∈ `[0..32]`, 80% ASCII 인쇄 가능 문자, 20% 특수 문자(NUL, DEL, 결합 문자, CJK, 이모지, 보충 평면) | 빈 문자열이 비용이 낮은 축소 목표 |
| `Ordering` | `Less`, `Equal`, `Greater` 중 균등 분포 | `Equal` 쪽으로 축소 |
| `Unit` / `()` | 유닛 값 `()` | — |
| `Maybe<T>` | `None` 또는 `Some(gen(T))` | `Some(v)`를 `None` 쪽으로 축소하고 내부 값 축소 |
| `Result<T, E>` | `Ok(gen(T))` 또는 `Err(gen(E))` | 내부 페이로드 축소 |
| `List<T>` | 길이 ∈ `[0..8]`, 원소는 `gen(T)`에서 생성 | 원소 제거, 길이 절반 축소, 원소 축소 |
| `(T1, T2, …)` | 각 구성 요소의 생성기에서 원소별 튜플 생성 | 각 위치를 독립적으로 축소 |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | `gen(T)` 위의 투명 래퍼 | 내부 축소 동작 상속 |

이 레지스트리 밖의 타입(사용자 정의 레코드 타입이나 사용자 정의 합 타입 등)은
경고를 로깅하고 구조적 필드를 합성하는 대신 유닛 값 `()`으로 폴백합니다.

## 정제 기반 생성기 {#refinement-driven-generators}

Verum의 정제 타입은 타입 수준에서 유효한 도메인을 기술합니다.
PBT 하네스는 해당 술어를 읽어 별도의 전략 작성 없이도 오직 범위
내의 값만 생성합니다.

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // 모든 호출은 예외 없이 1 ≤ x ≤ 100인 x를 전달받습니다.
    assert(x * x >= 1);
}
```

내부적으로 `extract_bounds`는 술어 AST를 순회하며 암묵적 `it` 바인더에
대한 단순 정수 비교를 수집합니다. 인식되는 형태는 다음과 같습니다.

| 형태 | 해석 |
|------|----------------|
| `it == N` | 정확한 동등성 — 생성기가 매번 `N`을 방출 |
| `it < N`, `it <= N` | 상한 |
| `it > N`, `it >= N` | 하한 |
| `N < it`, `N <= it`, `N > it`, `N >= it` | 동일(역방향) |
| `P1 && P2 && …` | 위 조건들의 교집합 |

이보다 복잡한 형태(`it` 외의 바인딩, 함수 호출, 시그마 타입)는 해당 기반
타입의 비제한 생성기로 폴백합니다. 이는 의도된 설계로, Verum의 정제
표면이 PBT 하네스가 유용하게 이산화할 수 있는 범위의 상위 집합이기
때문에 폴백을 통해 예측 가능한 동작을 유지합니다.

## 통합 축소(Hedgehog 스타일) {#integrated-shrinking-hedgehog-style}

속성이 실패하면 하네스는 최소 반례를 찾기 위해 탐욕적 축소(greedy
shrinking)를 수행합니다. 생성된 각 값은 생성 시 적용된 범위 정보를
**포함해** 자체 축소 레시피를 지니고 있으므로, 축소 결과가 정제
도메인을 벗어나는 일이 절대 없습니다.

- `Int { value, lo, hi }`는 절반 축소와 인접 값을 거쳐 0 쪽으로 축소하되
  `[lo, hi]` 밖의 후보는 건너뜁니다.
- `Text { value, max_len }`은 문자를 제거하고 길이를 절반으로 줄이며
  `max_len`을 준수합니다.
- `Float(x)`는 0, `trunc(x)`, `x/2` 순으로 축소합니다.
- `Bool(true)`는 `false`로 축소하며 `false`가 최소값입니다.
- `Ordering`은 `Less`와 `Greater`를 `Equal`로 축소합니다.
- `Maybe<T>`, `Result<T, E>`, `List<T>` 및 튜플은 구조적으로 축소(`None`이나
  더 짧은 리스트 선호)한 뒤 내부 값을 재귀적으로 축소합니다.

축소기(shrinker)는 각 입력 위치를 독립적으로 순회하며 후보를 시도하고,
여전히 실패하는 첫 번째 후보를 채택합니다. 어떤 위치를 더 이상 축소할 수
없으면 다음으로 넘어가며, 실패한 속성당 최대 500회 축소 시도라는 고정
예산 내에서 동작합니다.

병리적 예제 — 의도적으로 잘못된 항등식입니다.

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // x != ∞이면 항상 거짓
}
```

첫 실행 결과는 다음과 같습니다.

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

하네스는 단 한 번의 축소 단계만으로 거대한 임의 정수를 여전히 속성을
깨뜨리는 최소값 `0`으로 줄였습니다.

## 결정론적 리플레이 및 회귀 DB {#deterministic-replay-the-regression-db}

실패한 모든 시드는 `target/test/pbt-regressions.json`에 기록됩니다.

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

이후 모든 `verum test` 실행에서는 이 시드들이 `pinned_seed = true, runs = 1`로
**가장 먼저 리플레이**됩니다. 이에 따라 세 가지 결과가 따릅니다.

1. **백만 분의 일 확률의 실패도 영구적으로 보존됩니다.** 러너가 잘못된
   시드를 한 번이라도 발견하면 버그를 수정하기 전까지 영구히 기록됩니다.
2. **수정 시 자동으로 정리됩니다.** 리플레이된 시드가 이제 통과하면 해당
   시드가 포착했던 버그가 사라진 것이므로 항목이 DB에서 즉시 제거됩니다.
3. **DB를 커밋해도 안전합니다.** 파일 크기가 작고 사람이 읽을 수 있으며
   릴리스 간에 안정적입니다(`schema: verum-pbt-regressions/v1`).

이 DB를 커밋해 두세요. 새로 클론한 환경에서도 CI가 무작위 테스트 전에
과거의 모든 실패 시드를 먼저 재실행하므로 테스트 스위트가 과거 버그를
*기억*합니다.

## `@property` 어트리뷰트 {#the-property-attribute}

이 어트리뷰트는 이름 있는 인자를 받습니다.

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| 키 | 타입 | 기본값 | 의미 |
|-----|------|---------|---------|
| `runs` | `Int` | `256` | 양의 정수인 반복 횟수. 해당 속성 하나에 적용되는 속성별 재정의 값입니다(기본값 `[test].proptest_cases`). |
| `seed` | `Int` | 무작위 | 실행을 단일 시드로 고정합니다. 이를 설정하면 하네스가 정확히 1회만 반복하므로 사실상 하드코딩된 입력을 갖는 `@test`처럼 동작합니다. CI 회귀 고정용으로 사용됩니다. |

일반 `@test`와 마찬가지로 속성을 건너뛰려면 `@ignore`를 붙입니다.

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## 레시피 {#recipes}

### 인코더-디코더 왕복 테스트 {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### 교환법칙, 결합법칙, 항등원 {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### 참조 모델과의 비교 {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // 표준 라이브러리 — 신뢰 대상
    assert_eq(mine, ref_);
}
```

*"내 코드를 참조 모델과 비교 테스트"*하는 방식은 단위 테스트가 놓치는
버그를 잡아냅니다. 모델이 명세를 담당하고 생성기가 입력 공간을 담당하며,
둘 사이의 불일치가 곧 버그가 됩니다.

### 범위가 제한된 데이터 {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

정제 범위 기반 생성기가 유효한 크기 범위만 테스트하도록 보장하므로 별도의
`gen_len_in_range(0, 8192)` 도우미 함수를 작성할 필요가 없습니다.

## 설계 근거 {#design-rationale}

Verum의 PBT 구현은 수십 년간 축적된 선행 연구를 바탕으로 설계되었습니다.

| 프레임워크 | 차용한 개념 |
|-----------|------------------|
| **QuickCheck** (Haskell, 2000) | 핵심 아이디어: 속성 + 무작위 입력 + 축소. |
| **Hypothesis** (Python) | 회귀 데이터베이스, 리플레이 우선 시맨틱, 경계값 편향, 수정 시 자동 정리. |
| **Hedgehog** (Haskell/F#) | 통합 축소 — 별도의 `Shrink` 타입클래스가 아니라 생성된 값의 일부로 축소를 내장해 "축소기가 생성기와 어긋나는" 버그 부류를 제거. |
| **PropTest** (Rust) | 파일 기반 회귀 DB 관례, 노이즈 임계값 기반 회귀 탐지. |
| **FastCheck** (JS) | 짧은 문자열을 통한 리플레이 — Verum의 `-Z test.property_seed=0x…` 리플레이 플래그. |

표의 각 항목은 Verum 사용자가 *별도 비용 없이* 그대로 누릴 수 있는
기능입니다. 생성기 하위 시스템, 회귀 DB, 실패 리플레이 편의 기능은
덧붙인 라이브러리가 아니라 `verum test` 자체에 내장되어 있습니다.

## 주의사항 {#gotchas}

- **PBT 러너 내부에서는 인터프리터의 1억 연산 제한(100M-op cap)이 비활성화됩니다.**
  그렇지 않으면 촘촘한 내부 루프를 도는 벤치마크나 속성이 Tier 0 안전
  제한에 걸리게 됩니다. CLI 러너는 `verum bench`와 `@property` 실행 모두에
  대해 이 제한을 해제합니다.
- **`@property`는 항상 인터프리터를 사용합니다.** CLI에 `--aot`를 지정해도
  달라지지 않습니다. 네이티브 바이너리는 재실행 없이 반복별 인자 주입을
  수용할 수 없기 때문입니다. 같은 파일에 `@property`와 `@test`를 함께
  두어도 무방하며, `@test`는 정상적으로 `--tier`를 따릅니다.
- **AST에서 확인 가능한 범위만 지원됩니다.** 이름 있는 상수 `N`을 사용한
  `Int{ it > 0 && it <= N }`는 파싱 중에 해당 상수가 인라인되는 경우에만
  동작하며, 그렇지 않으면 하네스가 비제한 생성기로 폴백합니다. `@property`에
  사용되는 정제에는 인라인 리터럴을 사용하는 것이 좋습니다.
- **축소는 최적(optimal)이 아니라 탐욕적(greedy)입니다.** 입력 트리가
  매우 큰 경우 탐욕적 탐색은 진정한 최소 사례보다 두 단계 정도 덜 줄어든
  지역 최솟값에서 멈출 수 있습니다. 축소 예산은 실패한 속성당 500회
  시도로 고정되어 있으며, `verum test`는 이를 재정의하는 CLI 플래그를
  받지 않습니다.

## 관련 문서 {#related}

- **[도구 → 테스팅](/ko/docs/tooling/testing)** — 전반적인 테스팅 가이드.
- **[언어 → 정제 타입](/ko/docs/language/refinement-types)** — 생성기가 읽어 들이는 타입.
- **[레퍼런스 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)** — `@property`를 포함한 전체 어트리뷰트 시맨틱.
- **[레퍼런스 → CLI 명령](/ko/docs/reference/cli-commands)** — `verum test`의 모든 플래그.
