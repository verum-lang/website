---
title: SMT 실패 디버깅
description: "솔버가 검증 의무를 증명할 수 없을 때 참고하는 진단 플레이북입니다."
locale: "ko"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/ko/docs/cookbook/smt-debug"
---

# SMT 실패 디버깅 {#debugging-smt-failures}

함수에 `@verify(formal)`을 추가했는데 컴파일러가 솔버에서 사후 조건을
증명할 수 없다고 보고하며 그 이유를 알 수 없을 때가 있습니다. 이 문서는
그럴 때 참고하는 플레이북입니다.

## 빠른 시작 {#quick-start}

실패하는 반례와 달리 SMT에서 깔끔하게 증명(discharge)되는 수정된 `@verify(formal)` 사후 조건(`result >= 0`)을 비교해 봅니다:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### 네 가지 상태 {#the-four-states}

| 솔버 응답 | 의미 | 대응 방법 |
|---|---|---|
| `unsat` | 검증 의무가 참임 | 조치 불필요 — 컴파일 계속 진행 |
| `sat` + 반례 | **거짓** — 검증 의무가 위반될 수 있음 | 코드를 수정하거나 계약을 완화 |
| `unknown` | 시간 내 판정 불가 / 너무 어려움 | 검증 의무를 더 단순하게 만듦 |
| timeout | `solver_timeout_ms` 내에 완료되지 않음 | 단순화하거나 시간 예산을 상향 |

### 반례 읽기 {#read-the-counter-example}

`verum verify`는 소스 위치에 고정된 진단 대신 함수별 보고서를 출력합니다.
예를 들어 `fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }`를
검증하면 다음과 같은 출력이 생성됩니다.

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

소스 줄 번호나 캐럿(`^`) 표시는 없으며, 반례는 `Counterexample:` 아래에
바인딩의 평면 목록으로 출력됩니다. 이는 솔버가 함수를 심볼릭하게 검사하여
찾아낸 *가장 약한(weakest)* 위반 입력이며, 반드시 특정 호출 지점과
연결된 값인 것은 아닙니다. `push` 스타일의 검증 의무라면 `result`/`x`
자리에 `self`의 필드와 푸시된 값이 들어간 동일한 형태로 읽을 수 있습니다.

반례는 미처 고려하지 못했던 경계 사례(오버플로, 빈 컬렉션, NaN)를
드러내는 경우가 많습니다.

### 진단 플래그 {#diagnostic-flags}

증명기(prover)에게 수행한 작업을 설명하도록 요청할 수 있습니다.

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

각 줄은 전술(tactic), 마주한 목표(goal), 그리고 결과를 출력합니다. `apply`는
보조정리(lemma)가 어떻게 인스턴스화되었는지도 추가로 보고하며, 실패 시에는
단일화(unification)의 양쪽을 모두 표시합니다. 이를 통해 겉으로는 같아 보이는
두 가지 실패, 즉 목표가 *어려운* 경우와 술어가 리플렉션되지 않아 목표가
*제약되지 않은(unconstrained)* 경우를 구분할 수 있습니다.

오프라인 검사를 위해 생성된 SMT-LIB 쿼리를 저장하려면
`verum verify --dump-smt <DIR>`을, 단일 쿼리를 리플레이하려면
`--check-smt-formula <FILE>`을 사용합니다.

각 검증 의무의 소요 시간을 측정할 수도 있습니다.

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### 플레이북 — "솔버가 참인 검증 의무를 증명하지 못함" {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. 실제로 참인지 확인하기 {#1-is-it-actually-true}

당연하지만 필수적인 단계입니다. 손으로 추적해 보고 속성 테스트를
작성해 봅니다.

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

속성 테스트에서 반례가 발견된다면 해당 주장은 거짓입니다.

#### 2. 누락된 불변식 {#2-missing-invariant}

루프의 경우, `invariant` 절이 종료 조건과 결합되었을 때 사후 조건을
함의해야 합니다. 흔히 누락되는 항목은 다음과 같습니다.

- 루프 변수 범위(`0 <= i && i <= n`).
- 누산기(accumulator) 불변식(`sum == i * (i+1) / 2`).
- 구조적 불변식(`xs.iter().take(i).all(|x| pred(x))`).

루프 이후의 상태를 논리곱(conjunction)으로 작성해 보십시오. 각 논리곱 항마다
불변식으로부터의 명시적인 근거가 필요합니다.

#### 3. 누락된 `decreases` {#3-missing-decreases}

복잡한 루프의 경우 루프 종료가 자동으로 증명되지 않습니다.
명시적인 `decreases measure;` 절을 제공하십시오.

#### 4. 한정자(Quantifier) 문제 {#4-quantifier-trouble}

범위가 제한되지 않은 `forall x: Int. P(x)`는 솔버가 인스턴스화를
합성하도록 강제합니다. 다음과 같이 범위를 제한하십시오.

```verum
forall i in 0..n. P(i)               // 범위 제한 있음
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. 비선형 산술 {#5-nonlinear-arithmetic}

솔버 어댑터마다 비선형 산술 처리 강도가 다릅니다. 기능 라우터가 이미
비선형 목표를 사용 가능한 가장 강력한 어댑터로 라우팅하지만, 그래도
부족하다면 검증 수준을 상향하십시오.

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)`는 형식 SMT 포트폴리오 위에 더 깊은 불변식 합성을
추가하며, `@verify(reliable)`는 여러 어댑터에 걸쳐 솔버 판정을 교차
검증합니다. 그렇지 않다면 추론을 선형화하는 보조정리를 제공하십시오.

#### 6. 헬퍼가 리플렉션되지 않음 {#6-the-helper-never-reflected}

술어가 헬퍼를 호출한다면, 해당 헬퍼는 리플렉션 요건(순수 함수, 단일
표현식, 매개변수화)을 충족해야 합니다. 그렇지 않으면 솔버는 이를 펼칠
수 없는 미해석 함수(uninterpreted function)로 보게 되며, 목표는 어렵다기보다
제약되지 않은 상태가 됩니다. 리플렉션 경고는 실패한 리프(leaf)의 이름을
알려 줍니다.

자세한 내용은 [논리 함수](/ko/docs/cookbook/logic-functions)를 참고하십시오.

#### 7. 한 함수에 너무 많은 검증 의무가 있음 {#7-too-many-obligations-in-one-function}

함수를 분할하십시오. 각 검증 의무는 독립적으로 해결되므로 목표가 작을수록
증명하기 쉬워집니다.

### 플레이북 — "솔버 시간 초과" {#playbook-solver-times-out}

1. **시간 예산 상향** (하드 리밋 문제인지 확인하기 위해 일시적으로
   조정합니다):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **본문 단순화**. 중간 계산을 자체 계약을 가진 헬퍼 함수로 추출하고,
   논리곱 형태의 사후 조건을 분리하십시오.

3. **전략 상향**:

   ```verum
   @verify(thorough)    // 형식 SMT 포트폴리오 + 전체 불변식 검사
   @verify(reliable)    // 여러 어댑터 간 교차 솔버 합의
   @verify(certified)   // 증명 커널에 의해 재검사되는 증명 인증서
   ```

   기능 라우터가 이미 비선형 / 문자열 / 유한 모델 탐색 목표는 가장 강력한
   어댑터로, LIA / 비트벡터 / 배열 목표는 가장 비용이 낮은 어댑터로
   라우팅하므로 백엔드를 고정할 필요가 없습니다. 전략을 상향하는 것이
   올바른 수단입니다.

4. **귀납 힌트 제공**:

   ```verum
   // 보조정리를 별도로 증명하고, 주 증명 내부에서 사용합니다.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **최후의 `unsafe` 전제로만 `assume`을 사용하십시오**(가능할 때마다
   증명된 `lemma`나 검사된 `assert(...)`를 우선 사용하십시오 — 거짓인
   `assume`은 런타임에 미정의 동작을 일으킵니다):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: 호출자 불변식이 여기서 `condition_that_holds`를 보장합니다.
   unsafe { assume(condition_that_holds); }
   // ... 함수의 나머지 부분 ...
   ```

### 플레이북 — "반례가 이상함" {#playbook-counter-example-is-weird}

"이상한" 반례는 대개 다음 중 하나를 의미합니다.

- **정수 오버플로**: `Int`는 64비트이므로 반례에 `Int.MAX` 부근의 값이
  포함될 수 있습니다. 명시적인 범위를 추가하십시오.
- **NaN / 무한대**: 부동소수점 타입은 자기 자신과도 같지 않은(`!=`) `NaN`을
  허용합니다. `is_finite()` 가드를 사용하십시오.
- **빈 컬렉션**: 크기가 0인 경우 많은 불변식이 깨집니다.
  `self.len() > 0` 정제를 추가하거나 빈 경우를 처리하십시오.
- **고스트 필드**: 값이 제약되지 않은 필드입니다. 관찰 가능한 상태와
  연결하는 불변식을 추가하십시오.

### 플레이북 — "솔버 불일치" {#playbook-solver-disagreement}

`@verify(reliable)`를 사용하면 여러 솔버 어댑터가 동일한 검증 의무를
검사하며 반드시 합의해야 합니다. 두 어댑터가 서로 상충하는 판정을 반환한다면
이는 코드의 결함이라기보다 잠재적인 솔버 버그입니다. 대응 방법은 다음과 같습니다.

1. **`verum verify --dump-smt <DIR>` 및 `verum verify --solver-protocol`로
   원시 쿼리와 프로토콜 추적을 검사합니다.**
2. **시간 초과 여부를 확인합니다** — 리소스 제한 아래에서 `unknown`이
   어댑터마다 다르게 표면화되는 경우가 있습니다.
3. **최소 재현 코드와 함께 버그를 제보합니다** — Verum과 업스트림 솔버
   관리자 양쪽 모두에 제보하십시오.

### 일반 팁 {#general-tips}

- **작게 시작하기**: 프로젝트 전체에 `@verify(formal)`을 추가하기 전에
  짧은 함수 하나부터 완전히 검증하십시오.
- **점진적 증명**: 주요 정리가 `apply`할 수 있도록 하위 주장들을 이름 붙은
  `lemma`로 증명하십시오.
- **캐시 인지**: 본문만 수정했는데 솔버가 갑자기 오류를 낸다면
  `verum smt-stats --reset`을 시도해 보십시오.
- **디버그 정보 출력**: 전술 탐색 추적에는
  `VERUM_TRACE_PROOFS=1 verum verify <file>`을 실행하고, stderr에 모든 솔버
  명령과 응답(`[→]` / `[←]`)을 기록하려면 `verum verify --solver-protocol <file>`을,
  한 함수의 각 계약 절 소요 시간을 측정하려면
  `verum verify --profile-obligation --function <name> <file>`을 사용하십시오.

### 관련 문서 {#see-also}

- **[검증 → SMT 라우팅](/ko/docs/verification/smt-routing)** — 어떤 솔버가
  무엇을 처리하는지 설명합니다.
- **[검증 → 증명](/ko/docs/verification/proofs)** — SMT만으로 충분하지 않을 때
  증명을 작성하는 방법을 다룹니다.
- **[아키텍처 → 검증 파이프라인](/ko/docs/architecture/verification-pipeline)** —
  SMT 검증 하위 시스템의 내부 아키텍처를 설명합니다.
