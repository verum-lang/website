---
sidebar_position: 34
title: 언어 법칙
description: "결함 유형 전체를 표현 불가능하게 만드는 적격성 규칙 — 생성자 가시성 지평과 불리언 동등성 명확성."
locale: "ko"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/ko/docs/language/language-laws"
---

# 언어 법칙 {#language-laws}

Verum의 설계 철학은 가장 가치 있는 보장이 린터가 사후에 잡아내거나 컴파일러가 고쳐 주는 것이 아니라, 언어 차원에서 **위반 자체를 표현 불가능하게** 만드는 데 있다는 것입니다. 이 문서는 문법 위에 얹힌 적격성 규칙인 *언어 법칙(language laws)*을 설명합니다. 법칙은 연산자 우선순위나 파싱을 절대 바꾸지 않으며, 의미가 조용히 의외의 방향으로 해석될 수 있는 프로그램만 거부합니다.

법칙은 세 단계로 도입됩니다. **warn**(기본값 — 위반 시 진단을 출력하며 컴파일됨), **strict**(`VERUM_LANGUAGE_LAWS=strict` — 위반 시 오류로 처리), 그리고 문서화된 레거시 탈출구를 남긴 채 최종적으로 기본 strict 단계로 전환됩니다. `VERUM_LANGUAGE_LAWS=legacy`를 설정하면 이 규칙들을 완전히 끌 수 있습니다.

:::caution{title="모드는 환경 변수로만 제어됩니다"}
`--language-laws` 플래그는 존재하지 않습니다. `verum check --language-laws=strict`를 실행하면 `error: unexpected argument '--language-laws' found`로 종료됩니다. 이 변수는 프로세스당 한 번 읽히므로 명령줄 앞에 환경 변수로 지정하십시오.

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**warn은 프로그램이 여전히 컴파일되며, 문제가 되는 이름 해석도 실제로 일어남을 의미합니다.** 그것이 이 단계의 목적이며, 아래 법칙을 읽기 전에 먼저 확인해 둘 가치가 있습니다. 다음 파일은 아무것도 선언하지 않고 한 번도 마운트하지 않은 표준 라이브러리 타입의 생성자를 참조합니다.

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

strict 모드가 하는 일과 하지 않는 일을 주의해서 보십시오. strict 모드는 지평(horizon) 밖의 해석을 철회하므로 해당 이름에 바인딩할 대상이 사라지고, 거부는 일반 **미바인딩 변수(unbound variable)** 오류로 보고됩니다. `E430`으로 보고되지 않으며, 법칙이 제공하는 "한정자를 붙이거나 마운트하라"는 안내도 포함되지 않습니다. strict 모드에서 이름이 *왜* 미바인딩이 되었는지 알아야 할 때는 warn 단계의 경고 메시지를 확인하십시오.

## 법칙 1 — 생성자 가시성 지평 {#law-1-constructor-visibility-horizon}

수식자 없는(bare) 배리언트 생성자는 그것을 소유한 합 타입이 해당 파일의 *마운트 지평(mount horizon)* 안에 있을 때만 적법합니다.

* 타입이 **같은 파일에 선언**되어 있거나,
* 타입이 파일의 **명시적 `mount`에 의해 지정**되었거나(직접 지정하거나 중괄호 목록을 통해 지정 — 배리언트 이름을 마운트하면 그 소유 타입도 지평에 들어옵니다),
* 타입이 세 가지 **프렐류드 캐리어(prelude carrier)**인 `Maybe`, `Result`, `Ordering` 중 하나인 경우입니다. 이들의 생성자(`Some`, `None`, `Ok`, `Err`, `Less`, `Equal`, `Greater`)는 어디서나 수식자 없이 사용할 수 있습니다.

지평 밖에서는 생성자를 `Type.Variant` 형태로 한정하여 작성하십시오. 글롭 마운트(`mount m.*`)는 타입과 함수를 가져오지만 수식자 없는 생성자 지평을 확장하지는 **않습니다**.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // 지평 내부: 명시적으로 마운트됨
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // 한정된 형태: 항상 적법
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: 타입의 마운트 지평 밖에 있는 비한정 생성자 —
                                // `SomeOtherEnum.StrayCase`로 쓰거나 마운트하십시오.
                                // 기본 단계에서는 경고(WARNING): 이 함수는
                                // 컴파일되며, `StrayCase`는 소유자 해석이
                                // 선택한 대상에 바인딩됩니다.
                                // `VERUM_LANGUAGE_LAWS=strict`에서만 오류입니다.
}
```

### 이유 {#why}

서로 다른 두 라이브러리 모듈이 정당하게 동일한 배리언트 철자를 재사용할 수 있습니다(예: 업데이트 훅 연산으로서의 `UoInsert`와 감사 이벤트로서의 `UoInsert`, 또는 십여 개의 타입이 사용하는 `IoError` 배리언트). 지평 규칙이 없다면 비한정 생성자를 해석할 때 전역 동률 해소(tiebreak) 휴리스틱이 필요해지며, 어떤 휴리스틱이든 때로는 잘못된 소유자를 *조용히* 선택하여 잘못된 타입이나 잘못된 태그의 값을 만들어 낼 수 있습니다. 지평은 소유자를 **파일의 지역적이고 결정론적인 사실**로 만듭니다. 즉, 마운트된 타입 중 정확히 하나만 그 이름을 선언하거나, 프로그램이 소유자를 명시적으로 밝혀야 합니다.

진단 코드: `E430`(지평 밖, 후보 소유자 목록과 함께 혹시 이것을 뜻했는지 안내) 및 `E431`(지평 안의 두 타입이 동일한 생성자를 선언함 — 모호성을 없애기 위해 한정해야 함).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: 비한정 생성자 'Pending'이 가시적 소유자 A, B 사이에서 모호함
let y = A.Pending;    // 명시적 한정: 모호하지 않음
```

`E431`은 선언 순서와 무관하게 발생합니다. `A`와 `B`의 순서를 바꾸어도 하나의 소유자를 조용히 선택하는 대신 똑같은 모호성 진단이 출력됩니다. 기본 **warn** 단계에서 타입 검사기는 `E431`을 보고하며 바이트코드 로워링 단계는 여전히 해석되지 않은 모호한 생성자를 거부합니다. `VERUM_LANGUAGE_LAWS=strict`에서는 `E431`이 하드 에러(hard error)입니다. 기대 소유자 타입(함수 매개변수나 반환 타입 어노테이션 등)을 제공하거나 생성자를 한정(`A.Pending`)하면 깔끔하게 해결됩니다.

## 법칙 2 — 불리언 동등성 명확성 {#law-2-boolean-equality-clarity}

괄호 없는 `&&` / `||` 연쇄 내부에서 **양쪽 피연산자가 모두 `Bool`인** `==` 또는 `!=`는, 이웃한 결합 항(conjunct) 역시 불리언 원자(atom)일 때 반드시 괄호로 감싸야 합니다.

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // 명시적: 문제없음
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: `a && (a == a)`로 파싱되며
                                // 이는 단순히 `a`와 같음 — Bool 피연산자에서는
                                // 두 해석 모두 타입 검사를 통과하므로
                                // 오파싱이 조용히 묻혀 버림
{
    a
}
```

일반 비교 식은 영향을 받지 않습니다. `x == a || x == b` 및 `n >= 0 && flag == true`는 기존 그대로 유지됩니다.

### 이유 {#why-1}

대부분의 언어와 마찬가지로 Verum에서도 `==`는 `&&`보다 우선순위가 높으며, 이는 바뀌지 않습니다. 우선순위를 바꾸면 기존 프로그램이 조용히 다르게 파싱되는데, 이는 어떤 컴파일 오류보다도 위험한 마이그레이션 재앙이기 때문입니다. 문제는 더 좁은 곳에 있습니다. 피연산자가 불리언일 때는 *두* 해석이 모두 타입 검사를 통과하므로, 프로그램이 작성자가 의도한 것과 다른 의미를 갖는다는 사실을 알려 줄 장치가 없습니다. `requires`/`ensures` 절에서 이는 최악의 실패 방식입니다. 잘못 기술된 불리언 법칙이 항진 명제(tautology)가 되어 *공허하게 증명(prove vacuously)*될 수 있기 때문입니다. 이 법칙은 이러한 조용한 괴리를 `E432`로 전환하여, 실제 파싱 결과를 양쪽 괄호 해석과 나란히 출력합니다.

## 법칙 3 — 반박 불가능한 바인딩 {#law-3-irrefutable-binding}

정확히 하나의 값에 대해 정확히 한 번 바인딩하는 세 가지 위치가 있습니다. 따라서 이 위치에 쓰이는 패턴은 매번 반드시 일치해야 합니다. 바로 **함수 매개변수**(호출자가 넘기는 어떤 값과도 일치), 일반 **`let`**, 그리고 **컴프리헨션의 `let` 절**(각 행마다 한 번씩 바인딩)입니다.

```verum
let n = 5;
let 7 = n;                       // E429: 리터럴은 여러 값 중 하나만 일치함
let 1..=9 = n;                   // E429: 범위 패턴도 마찬가지
let 1 | 2 = n;                   // E429: 대안 패턴은 실패할 수 있음

set{ y for x in xs let 7 = x }   // E429: 이 절은 행마다 한 번씩 바인딩됨
```

반박 가능한(refutable) 경우에는 고유한 문법 생성 규칙인 `let … else { … }`를 사용하며, 컴프리헨션은 바인딩 *전에* `if` 절로 걸러 냅니다.

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### 이유 {#why-2}

일치하지 않는 패턴은 아무것도 바인딩하지 않으며, 이를 알려 주는 장치도 없습니다. 매개변수 사례가 먼저 발견되었습니다. `fn handle(Event.Keypress(code): Event)`를 `Event.Click(999)`로 호출하자 `Int`를 반환하도록 선언된 함수가 원시 배리언트 핸들을 반환했습니다. 패닉도, 페이로드도 아닌, 잘못된 타입의 잘못된 값이 나온 것입니다. 컴프리헨션 사례는 더 심각합니다. 로워링 시 일치 검사 없이 무조건 바인딩하므로, 바인딩이 미검사 페이로드 슬롯을 갖게 되어 첫 번째 필드 읽기에서 곧바로 널 역참조가 발생합니다.

법칙 1, 2와 달리 이 법칙은 단계적 적용이 없습니다. E429는 warn 모드 없이 세 위치 모두에서 즉시 오류로 처리됩니다. 이 프로그램이 의도대로 동작할 수 있는 해석이 전혀 없기 때문입니다.

:::caution{title="배리언트 절반은 아직 강제되지 않았습니다"}
`else` 없는 `let Maybe.Some(x) = v;`는 여전히 허용되며 여전히 미검사 페이로드를 바인딩합니다. 배리언트의 반박 가능성을 판정하려면 해석된 타입이 필요하지만(단일 배리언트 뉴타입에 대한 `let UserId(n) = id;`는 항상 일치하므로 적법하게 유지되어야 합니다), E429를 발생시키는 검사는 패턴의 구문만 읽습니다. 소스 트리에는 `else`가 없는 한정된 `let Type.Variant(…)` 구문이 전혀 없으며, 이를 구조 분해하는 다섯 곳 모두 이미 `let … else`를 사용하고 있습니다. 확인 명령은 한 줄이며, 출력되는 숫자가 핵심입니다.

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

표준 오류로 다섯 줄이 출력되고 `0`이 나옵니다. 즉 `else` 없는 경우는 없습니다. 타입에 배리언트가 둘 이상이면 언제나 이 방식으로 작성하십시오.
:::

## 검증과의 상호작용 {#interaction-with-verification}

법칙 1과 2는 무엇보다 증명 표면을 위해 존재합니다. 공허한 `ensures`는 실패하는 `ensures`보다 나쁘고, 잘못된 소유자에게 바인딩된 생성자는 잘못된 타입에 대한 증명 의무를 만듭니다. `@verify(thorough)` 및 결정론적 프로파일에서는 이 법칙들의 strict 모드가 암묵적으로 적용됩니다. 법칙 3은 단계적 도입이 필요하지 않습니다. 성립하지 않은 바인딩은 자기 자신의 값에 대한 증명 의무를 지닐 수 없기 때문입니다.
