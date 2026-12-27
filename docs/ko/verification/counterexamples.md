---
sidebar_position: 8
title: "반례"
description: "Verum 문서: 반례."
locale: "ko"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/ko/docs/verification/counterexamples"
---

# 반례 {#counterexamples}

> 솔버가 의무를 증명할 수 없으면, 부정된 목표(negated goal)에 대해 `sat`을
> 반환합니다 — 즉 주장을 위반하는 구체적인 값의 할당입니다. Verum은 이러한
> 원시 모델을 사용자 코드의 실제 값을 가리키는 **실행 가능한 반례**로
> 변환합니다.

반례는 증명 시스템에서 기록된 입력과 함께 발생한 테스트 실패에 해당합니다.
반례에 무엇이 담겨 있는지, 어떻게 추출되는지, 어떻게 최소화되는지를 이해하면
원시 솔버 모델 덤프를 보며 오전 내내 눈을 찌푸리는 대신 빠르게 문제를
해결할 수 있습니다.

---

## 빠른 시작 {#quick-start}

`@verify(formal)`로 음이 아닌 차이 함수(`non_negative_diff`)를 검증하여
`ensures result >= 0`에 대한 반례가 존재하지 않음을 보입니다:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. 반례가 출력되는 시점 {#1-when-a-counterexample-is-emitted}

다음 전략들은 실패 시 반례를 생성합니다.

| 전략 | 실패 시 솔버 반례 출력 여부 |
|---|---|
| `runtime` | 아니오 — 런타임 단언이 실행 중 위반된 값과 함께 패닉을 일으킵니다. |
| `static` | SMT 모델 없음 — 솔버를 호출하지 않고 구문/데이터플로우 진단만 보고합니다. |
| `fast` / `complexity_typed` / `formal` | 예 — 솔버가 부정된 목표에 대해 `sat`을 반환하면 `verum verify`가 추출된 반례를 보고합니다. |
| `proof` | 전술이 SMT에 위임하지 않는 한 SMT 모델 없음. 전술 실패는 실패한 전술과 잔여 목표를 보고합니다. |
| `thorough` / `reliable` / `certified` | 예 — `sat`일 때 추출된 반례를 보고합니다(교차 검증 불일치도 함께 표시). |
| `coherent_static` / `coherent_runtime` / `coherent` | SMT로 해소되는 α-의무에 대해서는 예. ε-모니터 / 정합성 실패는 자체 정합성 진단을 보고합니다. |
| `synthesize` | 반례 모델 없음. 합성은 명세를 만족하는 후보 본문이 없을 때 이를 보고합니다. |

`unknown`을 반환한 의무(솔버 시간 초과 또는 리소스 제한 도달)는 반례를
생성하지 **않습니다** — 솔버가 결정하지 못했으므로 위반 사례가 구성되지
않은 것입니다. `unknown` 결과는 `sat`과 구별되는 진단 메시지와 함께 별도로
보고됩니다.

---

## 2. 반례의 구조 {#2-anatomy-of-a-counterexample}

`verum verify`가 반증 가능한 계약이나 안전성 의무를 만나면, 추출된 모델을
`CounterExample::format_with_suggestions`를 통해 다음과 같이 렌더링합니다:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

렌더링된 각 반례는 최대 세 개의 블록을 가집니다:

1. **변수 할당** (`Counterexample:`) — 솔버 모델에서 추출된 정렬된
   `name = value` 쌍(위반된 의무가 상수만 포함하는 경우 생략됨).
2. **위반된 제약 조건** (`Violates:`) — 모델이 반증하는 의무 텍스트.
3. **제안 사항** (`Suggestions:`) — 위반된 제약 조건과 할당에서 도출된
   선택적 평문 수정 제안.

---

## 3. CLI 및 JSON 보고 {#3-cli-and-json-reporting}

`verum verify`는 실패 시 터미널 보고서에 반례를 직접 출력합니다(종료 코드
`105`). CI 대시보드나 편집기 통합을 위해 동일한 결과를 기계 판독 가능한
JSON으로 캡처하려면 파일 검증 시 `--export <PATH>`를 전달하십시오:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

`results[]`의 각 실패 항목은 렌더링된 모델을 `counterexample` 텍스트 필드에
담아 전달합니다:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

`inconclusive` 또는 `timeout` 항목은 솔버가 반증 모델을 생성하지 않았으므로
반례를 포함하지 않습니다. 전체 `--export` 보고서 스키마는
[CLI 워크플로](./cli-workflow.md)를 참고하십시오.

Rust 라이브러리 계층(`verum_smt::counterexample`)에서 호출자는
`CounterExample`의 구조화된 필드(`assignments: Map<Text, CounterExampleValue>`,
`description: Text`, `violated_constraint: Text`)를 직접 검사하고
`FailureCategory::meta()`를 통해 런타임 안전성 위반을 분류할 수 있습니다.

---

## 4. 추출 파이프라인 {#4-extraction-pipeline}

반례는 `verum_smt::counterexample` 내부에서 다섯 단계로 구축됩니다.

### 4.1 모델 추출 및 이름 매핑 {#4-1-model-extraction-and-naming}

SMT 계층이 `sat`을 반환하면 `CounterExampleExtractor::new`가 솔버의 모델을
받아 `extract(var_names, constraint)`를 통해 모델을 한 번 순회하면서 요청된
변수 중 하나와 선언 이름이 일치하는 상수를 유지하고, 각 해석을
`CounterExampleValue`(`Int`, `Bool`, `Float`, `Text`, `Array`, `Record`, 또는
`Unknown`)로 변환합니다.

추출과 이름 매핑은 두 단계가 아니라 **동일한 패스**입니다. `extract_value`는
모델의 선언에서 **Verum 이름으로** 상수를 찾으므로, 원시 단계에서 다시
역변환할 별도의 단계가 없습니다.

구현: `verum_smt::counterexample::CounterExampleExtractor` — `new(&model)` 후
`extract(&var_names, constraint)`.

### 4.2 설명 포매팅 {#4-2-description-formatting}

`CounterExample::new`는 할당과 위반된 제약 조건으로부터 `description`을
도출합니다. 빈 할당 맵은 `Constraint '<c>' is always false`를 생성하고,
그렇지 않으면 정렬된 순서의 `name = value` 쌍을 제약 조건과 함께 나열합니다.

이는 모델에 대한 포맷팅 단계이지 목표에 대한 추상 해석이 아닙니다.

구현: `CounterExample::new`(비공개 `generate_description`); 사용자에게
표시할 때는 `CounterExample::format_with_suggestions`가 렌더링합니다.

### 4.3 최소화 {#4-3-minimization}

Verum은 두 단계로 최소화를 적용합니다 — 하나는 순수 패스이고, 다른 하나는
솔버 기반 패스입니다.

**1단계: 구문적 최소화** (항상 적용됨). 콜백 없는 순수 패스(`CounterExample::minimize_syntactic`)로,
위반된 제약 조건 문자열에 변수 이름이 나타나지 않는 모든 할당을 제거합니다.
SMT 솔버는 사용자가 작성하지 않은 보조 술어 상수를 보고하는 경우가 잦으며,
구문적 패스는 이를 제거하여 반례가 위반이 실제로 의존하는 변수만 언급하도록
합니다.

단어 경계 매칭: 제약 조건에 `x`가 완전한 식별자 토큰으로 포함될 때만 `x`를
유지합니다 — `xyz` 안의 부분 문자열 일치는 포함되지 **않습니다**. 이는
위음성에 대해 프루너를 보수적으로 유지합니다(위양성은 비용이 저렴하여
미사용 변수를 남기는 데 그치지만, 위음성은 버그로서 관련 변수를 숨기게
됩니다).

**2단계: 델타-디버깅 최소화** (`CounterExampleAnalyzer::minimize`를 통해
도달하는 `CounterExampleMinimizer::minimize`). 호출자가 제공한 `is_failing`
술어를 받아 한 번에 하나씩 할당을 제거하며, 제거했을 때 의무 실패가 멈추는
변수만 유지합니다. 재해소(re-solve)가 일어나는 곳이 바로 이 술어이므로,
비용과 질의별 타임아웃은 `CounterExampleMinimizer` 자체가 아니라 호출자에게
귀속됩니다.

파이프라인 구성: `extract → minimize_syntactic → minimize`. 구문적 패스는
델타-디버깅 패스의 입력 도메인을 축소하며, 술어를 제공하지 않는 호출자는
구문적 패스만 실행합니다(재해소 비용 없음).

축소는 **할당 단위**(변수를 제거하고 재테스트)로 이루어집니다. 변수 내부의
값 좁히기 — 정수를 0 쪽으로 이진 탐색하거나 `List<T>`를 원소별로 축소하는 것 —
는 구현되어 있지 않으며, 최소화 패스 자체에 내장된 별도의 타임아웃도 없습니다.

### 4.4 제안 사항 {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)`는
**제약 조건 텍스트**와 할당을 읽고 평이한 언어의 조언을 생성합니다. 현재
보유한 규칙은 다음과 같습니다.

- 반례가 위반하는 수치 비교 — 제약 조건에서 취한 변수 이름과 경계를 명시하여
  "사전 조건 추가: `x > 0` 요구";
- `/`를 포함하는 제약 조건 — 0으로 나누기 확인;
- `length` 또는 `size`를 언급하는 제약 조건 — 인덱스가 범위 내에 있는지 확인;
- 그 외의 경우 단일 폴백: "이 경우를 배제하기 위해 더 강한 사전 조건 추가".

출력은 `CounterExample::format_with_suggestions`로 렌더링됩니다.

규칙 기반은 플러그인 표면이나 AST 기반이 아니라 제약 조건 문자열에 대한
고정된 `if`-연쇄이므로 확장할 규칙 모듈은 없습니다.

### 4.5 실패 범주 분류 {#4-5-failure-category-classification}

모든 반례에는 런타임 안전성 실패 모드를 분류하는 구조화된 `FailureCategory`
태그가 포함됩니다. 이 범주는 IDE 빠른 수정(quick-fix) 디스패치, 텔레메트리
카운터 및 문서 링크를 구동하며, 소비자는 사람이 읽는 모순 문자열을 파싱하는
대신 이 범주에 따라 분기합니다.

분류 체계는 **닫혀 있으며**(6개 태그, 추가는 언어 버전 이벤트임) 분류기
플래그를 통해 세 개의 직교 축으로 분할됩니다. 전체 표는 다음과 같습니다.

| 범주                   | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|------------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`       | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`   | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`     |                         | ✓                   | ✓                      |                |
| `NullDereference`      |                         | ✓                   | ✓                      |                |
| `NegativeValue`        | ✓                       |                     | ✓                      |                |
| `Other`                |                         |                     |                        | ✓              |

두 가지 횡단 불변식은 `verum_smt::counterexample`의
`meta_pin_failure_category_round_trip_and_partitions` 드리프트 테스트에 의해
고정되며, 서로 어긋나면 테스트 실패로 표면화됩니다.

* **산술 ⊕ 메모리** — 범주는 산술이거나, 메모리이거나, 둘 다 아니거나(포괄
  항목)이지, 절대 둘 다일 수 없습니다. 향후 하이브리드 범주(예: "포인터
  산술 오버플로")가 등장할 때 명시적인 재분류를 강제하도록 고정되어 있습니다.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — 정확히 동치입니다. 명명된
  모든 범주에는 IDE가 제공할 수 있는 구조화된 가드(`DivisionByZero`에 대한
  `x != 0`, `IndexOutOfBounds`에 대한 경계 검사 등)가 있으며, 포괄 항목인
  `Other`만 그렇지 않습니다. 빠른 수정 패턴이 없는 새로운 명명된 범주를
  추가하면 여기서 드러납니다.

각 배리언트에는 JSON 와이어와 사람용 출력기가 공유하는 `display_name`
필드(예: `"Division by Zero"`, `"Index Out of Bounds"`)가 있어, 사람이
읽을 수 있는 범주 레이블에 대한 단일 진실 공급원 역할을 합니다. 이전에
여섯 개의 표시 문자열을 인라인으로 하드코딩하던 레거시 `Display` 구현은 이제
`FailureCategory::meta()` 테이블에서 읽는 한 줄로 축소됩니다.

범주는 배리언트별 플래그 집합과 함께 JSON 와이어에서 `category` 필드로
노출됩니다.

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

"메모리 안전성 실패만 표시" 필터를 렌더링하려는 IDE 플러그인이나 산술 도메인
회귀를 별도로 집계하려는 CI 대시보드는 배리언트 이름을 열거하는 대신 분류기
플래그에 따라 분기합니다. 새로운 범주는 `core_metadata` 스타일의 팩트 팩
테이블에 분류기 플래그 응답이 미리 결정된 상태로 출시되므로, 소비자는 "알 수
없는 범주" 폴백 경로를 처리할 필요가 없습니다 — 런타임이 방출하는 모든
`FailureCategory` 값에는 완전한 팩트 팩이 존재합니다.

---

## 5. 전칭·존재 양화 의무에 대한 반례 {#5-counterexamples-for-quantified-obligations}

전칭 주장(`forall x in domain. P(x)`)에는 특별한 처리가 필요합니다. 솔버는
`P`를 반증하는 단일 `x`를 반환하며, 반례 프레임워크가 이를 상세화합니다.

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

존재 주장(`exists x. P(x)`)은 사용된 탐색 깊이와 함께 "탐색 깊이 내에서
증거를 찾지 못함"을 보고합니다. 주장은 그 깊이를 넘어서는 참일 수 있으며,
보고서는 이를 명시적으로 밝힙니다.

---

## 6. 반례와 프레임워크 공리 {#6-counterexamples-and-framework-axioms}

증명에서 `@framework(id, "citation")` 공리를 사용하고 증명이 실패하면,
진단 메시지에 프레임워크 의존성이 나열됩니다.

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

이를 통해 사용자는 "단계가 빠졌음"과 "잘못된 공리를 인용함"을 구별할 수
있습니다.

[프레임워크 공리](./framework-axioms.md)를 참고하십시오.

---

## 7. 솔버가 `unknown`을 반환할 때 {#7-when-the-solver-returns-unknown}

반례가 아닙니다. 솔버가 결정할 수 없었던 경우입니다. 대표적인 원인과 진단
대응 방법은 다음과 같습니다.

| 원인                                 | 완화 방법                                                         |
|--------------------------------------|-------------------------------------------------------------------|
| 시간 초과                            | `--timeout 120`(또는 `Thorough` 전략).                            |
| 비선형 산술 폭발                     | `--solver portfolio` 또는 `--mode thorough`로 전환하거나 수동으로 분해. |
| 비유계 양화사 인스턴스화             | 양화사 도메인을 제한(`forall i in 0..n`)하거나, 자동 패턴 추출이 비해석(non-interpreted) 헤드를 생성하도록 순수 리플렉션 헬퍼 함수로 식을 감싸거나, `have` 단계로 수동 분해. |
| 술어가 반영되지 않음                 | 반영 경고를 확인 — 건너뛴 항목이 리프를 명시합니다.               |
| 어려운 경계에서의 이론 결합          | `Certified` 전략을 사용하여 양쪽 백엔드를 경합 실행.              |

`unknown`에 대한 진단은 반례와 구별됩니다 — 주장이 거짓이라고 단정하지
**않으며**, 단지 솔버가 어느 쪽으로도 결론지을 수 없었음을 알립니다.

---

## 8. 대화형 반례 탐색 {#8-interactive-counterexample-exploration}

`verum verify --interactive`는 프로젝트를 스캔하고 검증 문제가 있는 파일
목록을 나열한 뒤 간단한 프롬프트를 제공합니다.

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

따라서 이 루프는 더 긴 예산으로 **파일 단위** 재검증을 수행하고 전술
안내를 제공하는 형태입니다. 반례에 대한 의무별 대화형 하위 명령(`show failed`,
`explain <n>`, `reduce <var>`, `trace`)은 구현되어 있지 않습니다.

구현: `verum_cli::commands::verify::execute_interactive`.

---

## 9. 반례가 아닌 것 {#9-what-counterexamples-are-not}

- **테스트가 아닙니다.** 반례 값으로 함수를 실행하면 충돌할 수도 있고
  하지 않을 수도 있습니다. 반례는 반드시 런타임 충돌이 아니라 *명세*에
  대한 논리적 반례입니다.
- **최소성이 보장되지 않습니다.** 구문적 최소화는 참조되지 않는 변수만
  제거하며, 할당 단위 델타-디버깅은 개별 스칼라나 리스트 값을 0 쪽으로
  축소하지 않습니다(재해소는 모두 호출자의 `--timeout`에 따름). 규모가
  큰 의무의 경우 보고된 값을 더 축소할 수 있을 수도 있습니다.
- **다른 모든 `x`에 대한 `P(x)`의 증명이 아닙니다.** 반례는 `¬∀ P`, 즉
  하나의 반증 사례가 존재함을 증명합니다. "거의 모든 입력이 반증한다"는
  의미가 **아닙니다**.
- **솔버 버전에 걸쳐 안정적이지 않습니다.** 서로 다른 솔버 어댑터는 동일한
  반증 가능한(`sat`) 쿼리에 대해 서로 다른 모델을 선택할 수 있습니다.
  보고되는 반례는 포트폴리오 경합에서 가장 먼저 도착한 모델입니다.

---

## 10. 확장 방향 {#10-extensions}

- **AST 수준에서의 델타-디버깅**: 입력뿐만 아니라 프로그램 자체를 최소화하여
  모순을 격리합니다.
- **반례 비교(diffing)**: 증명이 실패하기 시작할 때 새 반례를 마지막으로
  알려진 정상 상태와 비교합니다.
- **반례 리플레이**: 반례를 속성 테스트 시드로 취급하여 `verum run`에
  연결해 실제 머신에서 실행해 봅니다.
- **양화사가 많은 목표에 대한 반례**: Skolemization 보고를 개선하여
  "exists x" 실패 시 합성 Skolem 상수 대신 양화사 바운드 이름을 표시합니다.
- **IDE 통합**: VS Code의 인라인 호버 툴팁으로 반례 제공
  ([LSP](../tooling/lsp.md) 참고).

---

## 참고 {#see-also}

- [SMT 라우팅](./smt-routing.md) — 어떤 백엔드가 `sat` 판정을 생성했는지.
- [증명](./proofs.md) — 증명을 작성할 때 대신 표시되는 실패 전술과 잔여 목표.
- [성능 튜닝](./performance.md) — 검증 프로파일링 및 가속화 방법.
- [CLI 워크플로](./cli-workflow.md) — 맥락 속의 반례 플래그.
