---
title: "기존 함수에 @verify(formal) 추가하기"
description: "일반 함수를 검증 사다리 위로 단계적으로 끌어올립니다."
locale: "ko"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/ko/docs/cookbook/adding-verification"
---

# `@verify(formal)` 추가하기 {#adding-verify-formal}

기존 코드에는 이미 `@verify(static)` — 데이터플로우 + CBGR(권한 기반 세대 참조) + 기본 정제 타입 검증 — 이 적용되어 있습니다. 이제 함수 하나를 SMT 단계까지 끌어올리는 방법을 살펴봅니다.

## 빠른 시작 {#quick-start}

`clamp` 도우미 함수에 매개변수 정제 타입(`hi: Int { self >= lo }`)과 사후 조건 절(`where ensures ...`)을 추가해 `@verify(formal)` 단계로 끌어올립니다:

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## 검증 수준 및 루프 절 {#verification-levels-summary}

| 어노테이션 / 절 | 검사 대상 | 일반적 비용 | 사용 시점 |
|---|---|---|---|
| `@verify(runtime)` | 런타임 어설션만 생성 (SMT 호출 없음) | 컴파일 0 ms | 초기 프로토타이핑 및 동적 경계 |
| `@verify(static)` | 데이터플로우, CBGR 및 구조적 타입 검사 | &lt; 1 ms | 일상적인 함수 (기본 고속 경로) |
| `@verify(fast)` | 짧은 제한 시간을 둔 기능 라우팅 SMT (unknown은 차단하지 않음) | ~1–10 ms | 즉각적 피드백이 필요한 빠른 반복 편집 |
| `@verify(formal)` | `requires`, `ensures` 및 정제에 대한 전체 SMT 증명 | ~5–100 ms | 프로덕션 불변식 및 비즈니스 로직 |
| `@verify(thorough)` / `reliable` / `certified` | 포트폴리오 경합, 교차 솔버 합의 및 커널 검증 인증서 | 50 ms – 수 초 | 보안 핵심 파서, 암호화 및 할당자 |
| `invariant <pred>` / `decreases <expr>` | 루프 귀납적 불변식 + 엄격한 종료 측도 | `@verify(formal)` 이상과 함께 증명 | 형식 검증되는 함수 내부의 모든 루프 |

### 시작 지점 {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 1단계 — 매개변수 간 불변식 명시하기 {#step-1-state-the-cross-parameter-invariant}

`clamp`가 의미를 가지려면 `hi >= lo`가 성립해야 합니다. 이를 타입으로 인코딩합니다:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

이제 `hi >= lo`를 증명할 수 없는 호출자는 컴파일 오류를 받게 됩니다.

### 2단계 — 사후 조건 추가하기 {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 3단계 — SMT 켜기 {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

빌드하고 검증합니다:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

완료되었습니다. 기능 라우터(capability router)가 SMT 계층으로 디스패치했고 모든 분기에 걸쳐 사후 조건이 증명되었습니다.

### 루프 승격하기 — 불변식 추가하기 {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

세 가지 핵심 요소:

- **`invariant`**: 루프 진입 시점과 각 반복 이후에 성립합니다.
- **`decreases`**: 각 반복마다 엄격하게 감소하며 종료성을 증명합니다.
- 불변식과 루프 탈출 조건 `!(i < n)`의 조합이 사후 조건을 함의합니다.

### 철저한 검증 및 교차 솔버 검증으로 승격하기 {#graduating-to-thorough-and-cross-solver-verification}

코드에서 가장 중요한 1%에 대해서는 `@verify(formal)`을 넘어 다음 단계로 올라서십시오:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`**는 완전한 SMT 검증과 더 깊은 루프 및 타입 불변식 검사를
  결합합니다.
- **`@verify(reliable)`**는 여러 솔버 어댑터에서 검증 의무를 확인하고 결과가
  일치할 것을 요구합니다. 불일치가 발생하면 진단 정보와 함께 검증이 실패합니다.

### SMT가 실패할 때 {#when-smt-fails}

자주 발생하는 실패 유형과 해결 방법은 다음과 같습니다:

**"Timeout after 10000ms (limit 10000ms)"** (기본 제한 시간은 `10_000` ms입니다): 비유계(unbounded) 한정자, 복잡한 비선형성, 또는 솔버가 분해할 수 없는 술어가 원인입니다.

- 중간 단언문을 추가합니다: `assert(helper_lemma());` — 증명을 분할합니다.
- 복잡한 술어는 솔버가 재사용할 수 있도록 이름이 있는 리플렉션(reflected) 함수로 분리합니다.
- `@verify(thorough)`(형식 검증 + 전체 불변식 검사) 또는 `@verify(reliable)`(교차 솔버 일치)로
  상향하거나, `@verify(proof)`를 통해 명시적 `lemma` 힌트와 전술 증명을 제공하십시오.
- 한정자의 범위를 제한합니다: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: 솔버가 계약을 위반하는 입력을 찾았습니다.

- 반례를 주의 깊게 읽으십시오. 때로는 코드가 아니라 계약 자체가 잘못된 경우가 있습니다.
- 또는 미처 고려하지 못한 경우에 대해 코드가 잘못되었을 수 있습니다.

**"Cannot prove termination"**: `decreases`가 누락되었거나 잘못되었습니다.

- 정초(well-founded) 척도라면 무엇이든 사용할 수 있습니다: `n - i`, `xs.len()`, 또는 쉼표로 구분된 사전식 척도(`decreases xs.len(), ys.len()`).
- 특이한 재귀의 경우에는 `decreases measure_fn(&inputs)`를 직접 제공합니다.

### 워크플로 팁 {#workflow-tip}

엄격하게 시작해서 필요에 따라 완화하십시오:

```
@verify(runtime)      →   프로토타입; 런타임 단언문(assert)만 검사
@verify(static)       →   기본값; 보수적 데이터플로우 분석
@verify(fast)         →   유계 SMT
@verify(formal)       →   전체 SMT 포트폴리오
@verify(proof)        →   사용자 전술 증명
@verify(thorough)     →   형식 검증 + 전체 불변식
@verify(reliable)     →   교차 솔버 일치 검증
@verify(certified)    →   커널에서 재검사하는 증명 인증서
```

코드가 성숙해짐에 따라 항목을 목록 아래쪽으로 옮겨 가십시오.

### 참고 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification)**
- **[SMT 라우팅](/ko/docs/verification/smt-routing)** — 솔버 어댑터가 선택되는 방식.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)**
  — 루프 불변식을 포함한 전체 실습 안내.
