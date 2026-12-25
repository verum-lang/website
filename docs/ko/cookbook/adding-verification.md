---
title: "기존 함수에 `@verify(formal)` 추가하기"
description: "일반 함수를 검증 사다리 위로 단계적으로 끌어올립니다."
locale: "ko"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/ko/docs/cookbook/adding-verification"
---

# `@verify(formal)` 추가하기 {#adding-verify-formal}

기존 코드에는 이미 `@verify(static)` — 데이터플로우 + CBGR(권한 기반 세대 참조) + 기본 정제 타입 검증 — 이 적용되어 있습니다. 이제 함수 하나를 SMT 단계까지 끌어올리는 방법을 살펴봅니다.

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

빌드합니다:

```
[verify] clamp   ✓ (formal, 6 ms)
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

### 포트폴리오 검증으로 승격하기 {#graduating-to-portfolio}

코드에서 가장 중요한 1%를 위한 설정입니다:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

여러 솔버 어댑터를 병렬로 실행하여 결과가 일치하는지 확인합니다. 해당 함수 하나에 대해 약 2배의 컴파일 비용이 듭니다. 결과가 불일치하면 상세한 진단 정보와 함께 CI 실패로 이어집니다.

### SMT가 실패할 때 {#when-smt-fails}

자주 발생하는 실패 유형과 해결 방법은 다음과 같습니다:

**"Timed out after 5000 ms"**: 비유계(unbounded) 한정자, 복잡한 비선형성, 또는 솔버가 분해할 수 없는 술어가 원인입니다.

- 중간 단언문을 추가합니다: `assert(helper_lemma());` — 증명을 분할합니다.
- 복잡한 술어는 솔버가 재사용할 수 있도록 이름이 있는 reflected 함수로 분리합니다.
- `@verify(thorough)`로 상향합니다 — 사용 가능한 솔버 어댑터와 전술 기반 증명 탐색을 병렬로 경합시킵니다. 어댑터마다 비선형 산술과 문자열 처리에 대한 강점이 다르므로, 병렬 경합이 까다로운 목표를 풀어주는 경우가 많습니다.
- 한정자의 범위를 제한합니다: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: 솔버가 계약을 위반하는 입력을 찾았습니다.

- 반례를 주의 깊게 읽으십시오. 때로는 코드가 아니라 계약 자체가 잘못된 경우가 있습니다.
- 또는 미처 고려하지 못한 경우에 대해 코드가 잘못되었을 수 있습니다.

**"Cannot prove termination"**: `decreases`가 누락되었거나 잘못되었습니다.

- 정초(well-founded) 척도라면 무엇이든 사용할 수 있습니다: `n - i`, `xs.len()`, 사전식 쌍 순서 `(xs.len(), ys.len())`.
- 특이한 재귀의 경우에는 `decreases measure_fn(&inputs)`를 직접 제공합니다.

### 워크플로 팁 {#workflow-tip}

엄격하게 시작해서 필요에 따라 완화하십시오:

```
@verify(runtime)      →   프로토타입; 단언문(assert)만 검사
@verify(static)       →   기본값; 비용 없음
@verify(formal)       →   불변식 주석 작성; SMT 계층이 증명
@verify(thorough)     →   안전 필수(safety-critical); 다중 어댑터 사용
@verify(certified)    →   커널 등급; 증명 항(proof term) 필요
```

코드가 성숙해짐에 따라 항목을 목록 아래쪽으로 옮겨 가십시오.

### 참고 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification)**
- **[SMT 라우팅](/ko/docs/verification/smt-routing)** — 솔버 어댑터가 선택되는 방식.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)**
  — 루프 불변식을 포함한 전체 실습 안내.
