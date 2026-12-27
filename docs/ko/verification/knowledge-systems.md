---
sidebar_position: 5
title: "지식 시스템 검증 프로파일"
description: "재현 가능한 증명 항 프로파일과 이론, 가정 및 검증 증거를 관리하는 Noesis 및 기타 시스템을 위한 명시적 통합 계약을 정의합니다."
locale: "ko"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/ko/docs/verification/knowledge-systems"
---

# 지식 시스템 검증 프로파일 {#knowledge-system-verification-profile}

지식 시스템에는 불리언 "verified" 필드 이상의 것이 필요합니다. 무엇이,
어떤 가정 아래에서, 어떤 메커니즘으로 검사되었는지, 그리고 그 검사가
완료되었는지를 보존해야 합니다. 이 문서는 좁고 재현 가능한 Verum 프로파일과
이를 Noesis에서 사용하기 위한 인터페이스 요구사항을 정의합니다. 이식 가능한
네이티브 검사기와 스코프 소스 정교화기(scoped source elaborator)를 사용할
수 있습니다. Noesis는 경계가 지정된 워커를 통해 이들을 통합하며, 저장된
성공 플래그가 정확한 아티팩트의 리플레이를 대체하는 일은 결코 없습니다.

## 빠른 시작 {#quick-start}

닫힌 증명 항 명제를 검증할 때 반환되는 구조화된 `Accepted` / `Rejected` 보고서를 모델링합니다:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## 최소 증명 항 프로파일 {#the-minimal-proof-term-profile}

입력은 `term`과 `claimed_type`을 포함하는 닫힌 `.vproof` JSON 인증서입니다.
권한은 `verum check-proof`를 통해 노출되는
`verum_proof::proof_checker::Certificate::verify`(`verum_kernel`에서
재내보내기됨)가 가집니다. 이 계산 체계는 완전한 기반 항등식 귀납(based
identity induction)을 갖춘 의존 함수, 의존 쌍 및 항등 타입을 포함합니다.
임의의 공리나 솔버 증거(solver-witness) 생성자는 포함하지 않습니다.

증명 항 수준에서 지원되는 가정은 조건부 정리의 명시적 Π 바인더가 될 수
있습니다. 지원되지 않는 기초 체계나 구성은 별도로 선언된 다른 검사기
프로파일을 필요로 하며, 기초 체계 태그가 현재 프로파일의 추론 규칙을
확장할 수는 없습니다.

### 정확한 Verum 소스 프로파일 {#exact-verum-source-profile}

`verum_source_proof`는 프로덕션 FastParser와 명시적 논리 해석
`verum-source-pi-id/1`을 사용합니다. 이는 네이티브 de Bruijn 항으로
하강하기 전에 안정적인 식별자를 가진 순서 있는 타입 지정 바인더
컨텍스트를 유지합니다. 타입, 값, 명시적 전제 및 유니버스 이름은 구별된
상태로 유지됩니다. 닫힌 명제는 **모든** 매개변수를 포함합니다:
`Π(h : P). P`를 수락하더라도 `h` 없이 `P`가 성립하는 것은 아닙니다.

전송 형식은 `profile`, `source`(실제 Verum UTF-8 텍스트), 그리고
`declaration`(선택된 최상위 선언)을 포함하는 엄격한 JSON 봉투입니다.
이는 두 번째 정리 언어가 아니라 소스 운반체입니다. 간단한 예시는
다음과 같습니다:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

이 **논리 프로파일**에서 함수 타입은 전함수(total dependent function)를
나타냅니다. 이는 임의의 실행 가능 함수의 종료성이나 계약을 인증하지
않습니다. 지원되는 단편에는 명시적 타입/유니버스, 의존 함수 패밀리, 메타
전용 rank-2 의존 법칙 가설(`fn<i: meta X>() -> E(...)`, 더미 런타임 인자
없이 명시적 항 적용 `law(j)`를 통해 직접 인스턴스화되며 `forall i: X. ...`와
동일한 의존 곱으로 정교화됨), 함수 적용, 동치/항등 타입 및 지원되는 증명
생성자가 포함됩니다. 예를 들면 다음과 같습니다:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

알 수 없는 이름은 거부되며, 임포트 및 관련 없는 최상위 공리는 선택된
정리의 컨텍스트에 암묵적으로 승인되지 않습니다. 라이브러리 임포트, 이펙트,
재귀 정의 및 지원되지 않는 구문에는 별도의 검사된 확장이 필요합니다.

### 동치성 수송 및 스코프 택틱 {#equality-transport-and-scoped-tactics}

이 프로파일은 `intro`, `rewrite`, 항등식 `cases` 및 `induction`, `exact`,
`assumption`, `reflexivity`, 그리고 `;`를 사용한 순차 합성을 지원합니다.
성공한 각 증명은 치환 및 평가에 의한 정규화(NbE) 양쪽 모두로 검사된 일반
네이티브 인증서를 생성합니다. 예를 들어 두 인덱스의 동치성은 의존 패밀리
내 대응 타입 간에 값을 수송합니다:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)`는 목표에서 `h`의 왼쪽 끝점 출현을 오른쪽 끝점으로 치환하며,
`rewrite < h`는 이 방향을 반전합니다. 매칭은 식별자 텍스트가 아니라 바인더
식별자를 포함한 스코프 항 구조를 사용합니다. `intro(name)`은 하나의 의존
함수 바인더를 도입하고, `intro(x, y)`는 두 개를 도입합니다. 이름 없는
`intro`는 `assumption`으로 사용할 수 있는 익명 바인더를 하나 생성합니다.
중첩된 시퀀스는 이 스코프를 보존합니다. 증명은 남은 목표를 반드시 닫아야
하며, 완료되지 않은 시퀀스와 완료된 증명 뒤의 택틱은 거부됩니다.

한정자 어노테이션은 의존 패밀리와 항등 타입을 포함하여 일반 타입 파서를
공유합니다. 이를 통해 증명은 한정된 명제로부터 직접 동치 가설을 도입할 수
있습니다:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

타입에 수식된(qualified) 이름이 포함된 경우 바인딩을 괄호로 묶으십시오.
그 괄호 바깥에서 첫 번째 마침표는 어노테이션을 끝내고 한정된 본문을
시작합니다. 구분된 타입 인자 내부의 마침표는 해당 수식된 이름의 일부로
남습니다.

재작성은 타입 패밀리를 구성하고 네이티브 항등 소거자(identity
eliminator)를 통해 증거를 수송합니다. 역방향 경로는 대칭성 공리 없이 동일한
규칙을 사용하여 도출됩니다. 구성된 패밀리 자체가 적형(well typed)이어야
합니다: 인덱스를 변경한다고 해서 원래 인덱스에 의존하는 지역 값의 타입이
암묵적으로 재지정될 수는 없습니다. `at`을 사용한 가설 재작성과 변환에 의한
암묵적 매칭은 이 프로파일의 범위 밖입니다. 최종 커널 검사는 여전히 정의적
동치성(definitional equality)을 사용합니다.

### 증명 의존적 항등식 귀납 {#proof-dependent-identity-induction}

동치성 증명은 증명하려는 속성 내부에 등장할 수 있습니다. 경로
`path: Path<a>(x, y)`에 대해, 기반 항등식 귀납은 끝점 `y`와 경로 자체
모두에 의존하는 패밀리를 검사합니다. 반사성과 함께 기준점에서의 증거는
모든 끝점과 경로로 확장됩니다:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)`는 이 논리 프로파일에서 `Path<a>(x, x)`의 반사성 증명을
구성하며, 어떠한 가정도 도입하지 않습니다. `induction path`는 목표에서
경로와 그 오른쪽 끝점을 추상화하고 남은 의무를 반사 사례로 환원합니다.
여기서 `exact(base)`가 그 증거를 제공합니다. `cases path`는 항등식 증명에
대해 동등하게 동작하며, 둘 다 `intro` 및 기타 지원되는 택틱과 합성됩니다.
동일한 규칙은 서로 다른 명시적 유니버스에 있는 패밀리도 지원합니다.

네이티브 인증서는 `IdElim(motive, base, path)`를 포함합니다. 그 동기(motive)는
`Π(y : A). Π(p : Id(A, x, y)). Type(v)` 타입을 가지며, 기저(base)는
`motive(x, Refl(x))` 타입을, 결과는 `motive(y, path)` 타입을 가집니다.
이는 경로가 반사성으로 축약될 때만 기저로 계산됩니다. 단순히 끝점이 같다고
해서 중립(neutral) 증명이 반사적이 되는 것은 아니며, 이 규칙은 한
동치성의 모든 증명이 일치한다고 주장하지 않습니다. 기존의 `J` 인증서
생성자는 끝점 의존적 수송 의미를 유지합니다.

### 의존적 지역 가설 {#dependent-local-hypotheses}

항등식 귀납은 끝점이나 동치성 증명에 의존하는 지역 가설과 그 가설에
의존하는 추가 지역 변수들을 자동으로 일반화합니다. 이는 의존적 값이
매개변수 목록에서 경로보다 먼저 등장하는 경우에도 선언 매개변수와
`intro`로 도입된 지역 변수 모두에 대해 동작합니다:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

귀납 동기는 각 끝점에서 `value`를 한정합니다. 반사 분기에서 `value`는
`p(x)` 타입을 가지므로 `exact(value)`가 해당 분기를 완료합니다. 생성된
인증서는 람다로 분기 값을 추상화하고, 항등식 귀납을 수행하며, 결과 함수에
원래의 `value: p(y)`를 적용합니다. 정리는 원래의 모든 매개변수와 가정을
유지하며, 기존 값이 다른 타입으로 캐스팅되는 일은 없습니다.

일반화는 의존 순서, 어휘적 가림(lexical shadowing) 및 명시적 유니버스
매개변수를 보존합니다. 또한 타입이 동치성 증명 자체를 언급하는 가설도
처리하며, 추가적인 항등식 귀납과 합성됩니다. 지역 이름은 재도입된 분기 값을
가리킵니다. 끝점과 경로 매개변수 자체는 원래 타입을 유지한 채 사용
가능하며, 분기 항에서 반사적 끝점과 증명을 표현할 때는 `x`와
`@builtin_refl(x)`를 사용하십시오.

경로의 운반체(carrier), 고정된 원점 및 이들이 필요로 하는 매개변수는 고정된
상태로 유지됩니다. 목표 추상화는 스코프 구조 매칭을 사용하며 임의의 끝점과
경로에 대해 적형 패밀리를 생성해야 합니다. 비적형 패밀리는 거부되며,
일반화가 고정 루프(fixed-loop) 소거를 정당화하거나 임의의 증명들을
동일시하지는 않습니다. `rewrite ... at ...`로 명명된 가설을 재작성하는
것은 이 프로파일에서 여전히 별개의 지원되지 않는 연산입니다. 네이티브
검사기와 독립적인 Lean 인증서 리플레이 모두 기존 규칙을 사용하여 생성된
의존 함수와 항등 소거자를 검증합니다.

LLVM 없이 독립 실행형 호스트 워커를 빌드하십시오:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

리포지토리에 구성된 Rust 툴체인이 필요합니다. 신뢰할 수 있는 호스트는 공유
`verum_proof::process::run_worker` 수퍼바이저를 통해 표준 입력으로 소스
봉투를 전달하며 `verum-source-replay --worker`를 실행합니다. 워커
실행에는 입출력, 경과 시간(wall time), CPU, 스택 및 메모리 제한이
적용됩니다. 워커의 직접 사용은 저수준 인터페이스이며, 호스트 수퍼바이저가
경과 시간 상한을 제공합니다.

성공한 보고서에는 전체 소스 SHA-256, 선언 바이트 스팬 및 다이제스트,
정교화기 식별자, 순서 있는 텔레스코프(telescope), 스코프 결론, 유니버스
대응 및 네이티브 판단이 포함됩니다. 정교화기 식별자는 파서와 번역 구현을
포괄하며, 네이티브 검사기는 별도의 식별자를 가집니다. 치환 및 평가에 의한
정규화 리플레이 양쪽 모두(`verum-native/1` 또는 명시적으로 선택된
`verum-native-funext/1` 아래에서) 반드시 일치해야 합니다. 소비자는
`SourceReport::decode_bounded` 또는 `SourceReport::decode_for`를 통해 워커
출력을 디코딩하며, 이는 일반 스레드 스택에서도 128개의 JSON 컨테이너보다
깊은 유효한 증명 보고서가 깔끔하게 디코딩되도록 `AdmissionLimits` 구조
경계와 함께 반복적 `O(1)`-스택 JSON 컨테이너 봉투
검사(`REPORT_JSON_NESTING_LIMIT`)를 적용합니다. 소스 해싱은 입력을 식별할
뿐 번역의 정확성을 증명하지는 않습니다. 독립적인 명제/항 오라클과 적대적
스코프 테스트가 그 추가 경계를 검증합니다.

Noesis는 이 운반체를 `application/vnd.verum.source+json`으로 승인합니다.
신뢰할 수 있는 시작 구성만이 `--verum-source-checker /absolute/path`를
선택하며, 코퍼스 콘텐츠와 원격 요청은 프로그램을 선택할 수 없습니다.
엔진은 소스 및 스팬 식별자를 검사하고, 텔레스코프로부터 전체 명제를
재구성하며, 인증서의 주장된 타입(claimed type)과의 동치성을 검사한 뒤 자체
설치된 검사기를 사용하여 네이티브 리플레이를 반복합니다. 정교화기와
네이티브 검사기 간의 불일치는 판정 불가(inconclusive)로 처리됩니다.

정확한 소스 의존성은 논문 인용과 개정판을 보존합니다. 이는 산문과 형식화
사이의 의미적 동등성을 인증하지 **않습니다**. 아카이브 복원은 해당 바이트와
링크를 보존하며 검증을 다시 실행합니다. 한 개정판에 대한 보고서가 변경된
증명이나 향후 개정판을 과거 스냅샷을 통해 인증할 수는 없습니다.

### 소스 오류 위치 지정 {#locating-source-errors}

실패한 소스 보고서에는 `diagnostic_span`이 포함될 수 있습니다:
반개방(half-open) UTF-8 바이트 범위와 해당 정확한 조각의 SHA-256입니다.
전체 소스 해시와 선택된 선언이 그 컨텍스트를 바인딩합니다. 이 범위는 선택된
선언 스팬과 독립적이므로 모듈 파싱 오류는 해당 선언 외부에서 발생할 수
있습니다. 빈 범위는 입력의 끝을 포함한 삽입 지점을 표시합니다.

소비자는 하이라이트하기 전에 범위, UTF-8 경계 및 두 해시를 모두 검사합니다.
텍스트 영역(textarea)은 UTF-16 좌표를 사용하며 CRLF를 LF로 정규화할 수
있으므로, 탐색은 저장된 소스를 변경하지 않으면서 해당 투영을 고려해야
합니다. 텍스트, 선언 또는 투영이 더 이상 일치하지 않으면 클라이언트는 다른
곳에서 유사한 단어를 찾는 대신 새로운 검사를 요청합니다. 그래프 검사기는
정확히 검사된 개정판을 읽으며, 최신 개정판으로 몰래 대체하지 않습니다.

보고서는 기본 파서 진단 또는 알려진 가장 안쪽의 정교화 범위를 유지합니다.
이는 완전한 오류 목록이 아닙니다. 이 선택적 필드가 없는 과거 보고서도 여전히
읽을 수 있으며, 성공한 보고서에서는 이 필드가 생략됩니다. 좌표는 증명
권한을 부여하지 않습니다. 괄호는 논리 규칙을 추가하지 않고 표현식을
그룹화할 뿐이며, 괄호로 묶인 항은 동일한 네이티브 검사를 통과해야 합니다.

### 소스 대 목표 경계 {#source-to-goal-boundary}

소스 선언과 올바르게 타입이 지정된 커널 항은 서로 다른 입력입니다. 이전
컴파일러/택틱 브리지는 위의 스코프 소스 프로파일과는 다른 API입니다. 그 승인
한계는 그대로 유지됩니다:

| 진입점 | 수락되는 입력 또는 명시적 거부 |
|---|---|
| `from_theorem_decl` | 지원되는 명제 어휘 내의 매개변수 및 전제 없는 정리/보조정리 명제; 제네릭 매개변수, 값 매개변수 및 `requires` 절은 `UnsupportedExpression`을 반환함 |
| `elaborate_theorem` | 동일한 목표 변환을 사용하며 지원되는 증명 본문을 요구함; 지원되지 않는 목표 변환은 인증서를 생성하지 않음 |
| `from_fn_decl` | 소스 함수 계약 변환은 `UnsupportedExpression`을 반환함; 시그니처, 결과, 본문 관계 및 연결어 의미론은 이 브리지에서 제공되지 않음 |
| `from_refined_type` | 소스 정제 변환은 `UnsupportedExpression`을 반환함; 실제 기반 타입과 바인더가 `Universe(0)`으로 대체되지 않음 |
| `VerificationGoal` / `from_refinement` | 명시적 형식 목표 구성은 계속 사용 가능함; `from_refinement`는 호출자가 제공한 기반 타입용 커널 `Term`과 지원되는 술어/컨텍스트를 요구함 |

저수준 API는 올바르게 스코프가 지정된 형식 입력을 요구합니다. 이들은 임의의
소스 선언에 대한 번역을 확립하지 않으며, 목표를 구성한다고 해서 그 목표가
증명되는 것은 아닙니다. 컴파일러 대면 런타임 및 SMT 계약 검사는 자체적인
증거와 신뢰 경계를 가진 별도의 경로입니다.

불리언 리터럴 명제는 소스 번역기가 지원하는 인코딩 범위 밖에 있습니다.
CLI는 지원되지 않는 정교화를 `Skipped`로 보고하며, `--allow-empty`가
요청되지 않는 한 모든 정리가 건너뛰어진 실행은 실패합니다. 승인 프로파일은
증명 커버리지를 주장하기 위해 해당 재정의(override)를 사용해서는 안 됩니다.

자유 명제 원자(atom)는 불투명한 형식 매개변수로 일반화될 수 있으며, 이는
선언된 소스 매개변수의 타입을 번역하는 것과는 다릅니다. Noesis는 정확한
형식적 `claimed_type`을 의도된 명제에 바인딩해야 합니다. 생성자의
"verified" 레이블이 그러한 대응 관계를 확립하지는 않습니다.
[외부 증명 내보내기 도구](./proof-export.md)는 정확한 타입 지정 소스 명제를
보존할 수 있을 때까지 증명 대상을 거부합니다.

소스 경계는
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
및 [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs)에
구현되어 있습니다.

논리적 수락을 위해 `Certificate.metadata`를 검사하지는 않습니다. 거기에
기록된 정리 이름, 소스 경로, 기초 체계 레이블 또는 주장된 리소스 횟수는
소비자에게 권한을 부여해서는 안 됩니다.

## 수락 및 거부 재현하기 {#reproduce-acceptance-and-rejection}

Verum 언어 체크아웃에서 바이너리를 명시적으로 선택하십시오:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

항등 인증서는 수락되어야 합니다. 자유 변수 인증서는
미결합 변수(unbound-variable) 진단과 함께 거부되어야 합니다. 설치, 파싱
또는 프로세스 실패는 예상되는 부정적 결과가 아닙니다. 새로 빌드된 검사기를
평가할 때는 `VERUM_BIN`을 해당 정확한 바이너리로 설정하십시오; 전역으로
설치된 실행 파일에는 소스 변경 사항이 포함되어 있지 않을 수 있습니다.

체크인된 인증서 컬렉션 및 비교 메커니즘의 경우:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

이들은 서로 다른 검사입니다. 라이브러리 감사는 보존된 인증서들을
실행합니다. 인프로세스 비교에는 직접 알고리즘, NbE 알고리즘, 그리고 직접
알고리즘을 감싼 매니페스트 기반 래퍼가 포함됩니다. Lean 비교는 Lean으로
작성된 Verum의 참조 검사기를 실행하는 것이며, Lean 자체의 대상 논리에서
모든 Verum 정리를 증명하는 것은 아닙니다. 누락된 외부 도구, 건너뛴 입력
및 검사기 불일치는 보고서에 계속 표시되어야 합니다. Noesis는 수락 영수증을
발행하기 전에 선택한 검사가 완료되도록 요구해야 합니다.

소스 및 테스트 소유권에 대해서는
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
및 [정규 예시](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples)를
참조하십시오.

## 진단 정보로부터의 재구성 한계 {#limits-of-reconstruction-from-diagnostics}

두 이력이 동일한 보존된 진단 정보를 생성하지만 이력 질의에 대해 서로 다른
답을 요구한다면, 해당 진단 정보의 어떠한 전함수 디코더도 두 경우 모두에 대해
올바르게 답할 수 없습니다. 이는 **전체** 보존 표현의 동치성을 요구하며,
선택된 일부 필드의 동치성만으로는 불충분합니다. 일반 결과는
`VerumExternalReplay.DiagnosticFactorization`에서 증명되며
`verification/certificates/check_diagnostic_fibres.py`에 의해 이식 가능한
인증서로 검사됩니다. 이를 저장소나 병합 구현에 적용하려면 투영 충돌과
서로 다른 답에 대한 별도의 증거가 필요합니다. 이것이 해당 구현을 인증하는
것은 아닙니다.

## Noesis가 보존해야 하는 증거 {#evidence-that-noesis-must-retain}

다음은 현재 `.vproof` 유선 형식과는 별개인 소비자 계약입니다. 이는
SYNARC에 의존하지 않고도 구현할 수 있습니다.

| 기록 항목 | 필수 의미 |
|---|---|
| 명제(Statement) | 정확한 형식 명제, 그 인코딩, 그리고 사람이 읽을 수 있는 주장에 대한 안정적인 링크 |
| 환경(Environment) | 가정, 정의, 임포트 및 그 콘텐츠 식별자; 선택된 논리적 기초 체계 |
| 아티팩트(Artifact) | 정확한 인증서 바이트 및 콘텐츠 해시; 생성자의 출처 |
| 검사기 프로파일(Checker profile) | 실행 파일 식별자, 검사기/계산 체계 버전, 디코딩 정책 및 호출 방식 |
| 리소스 정책(Resource policy) | 선언된 제한, 가용한 경우 관측된 사용량, 시간 초과 또는 소진 결과 |
| 결과(Result) | 이 프로파일에 의한 수락, 거부된 인증서, 또는 진단 정보를 포함한 미완료/사용 불가 검사 |
| 번역(Translation) | 소스/대상 명제와 의도된 의미가 서로 대응한다는 증거 |

거부된 인증서가 주장된 정리의 부정을 증명하는 것은 아닙니다. 미완료 검사는
정리도 그 부정도 증명하지 못합니다. 성공한 검사는 프로파일의 가정 아래에서
형식 판단을 증명할 뿐이며, 자연어 해설이나 세계에 대한 경험적 주장을
검증하지는 않습니다.

모든 의존성 변경은 새로운 검증 컨텍스트를 생성합니다. 결과는 전체 명제,
환경 및 정책 식별자가 여전히 일치하거나 검사된 수송이 필요한 보존성을
확립할 때만 재사용할 수 있습니다. 동일한 정리 제목이나 인용 문자열만으로는
충분하지 않습니다. 과거 영수증의 의미를 몰래 다시 쓰는 대신 해당 과거
컨텍스트를 위해 보존하십시오.

## 기초 체계와 번역 {#foundations-and-translations}

`foundation_profile::FoundationDistribution`은 선언된 프레임워크 인용을
분류하고, 해석되지 않은 이름을 보고하며, 알려진 유한 비호환성 집합을
검사합니다. 특히 UIP/단가성(univalence) 충돌은 동일한 타입/유니버스
스코프에서 해석되어야 합니다: 제한된 집합 패밀리에 대한 UIP는 단가성
유니버스 내 모든 타입에 대해 UIP를 주장하는 것과 다릅니다. 범주 레이블만으로는
그러한 구분을 결정지을 수 없습니다.

Noesis는 이론 환경을 분리하여 유지하고 해석을 명시적으로 만들어야 합니다.
이론 `A`에서 이론 `B`로의 번역 `T`에 대해, 증명 보존은 번역된 가정이 기록된
상태에서 승인된 각 소스 도출 `A ⊢ p : P`로부터 대상 도출 `B ⊢ T(p) : T(P)`로의
정당화된 사상을 요구합니다. 충실성(Faithfulness), 보존적 확장성(conservativity)
및 동치성은 더 강한 속성이므로 자체적인 논증이 필요합니다. `T(P)`를 공리로
도입하는 대상 파일은 소스 증명을 수송한 것이 아니라 가정을 기록한 것입니다.

따라서 [증명 내보내기](./proof-export.md)와
[외부 증명기 리플레이](../architecture/external-prover-verification.md)는
실제로 검사하는 아티팩트에 따라 분류되어야 합니다: 명제 스캐폴드, 형식 도출
및 조건부 메타 이론 내보내기는 서로 다른 증거력을 지닙니다.

## 리소스 규율 {#resource-discipline}

네이티브 인증서 승인은 구조적 순회 중에 바인더 스코프를 검사합니다.
스코프를 벗어난 변수는 폐기된 인자, 데이터 타입 필드 및 귀납 분기에서의
출현을 포함하여 `admission` 단계에서 `unbound_variable`을 발생시킵니다.
스코프 검증의 성공이 타입 검사의 성공을 의미하지는 않습니다.

증명 서비스는 신뢰할 수 없는 아티팩트를 수락합니다. 제한은 디코딩, 항 크기
및 깊이, 변환, 메모리 할당 및 외부 프로세스를 포괄해야 합니다. 단일 축약
루틴의 fuel 카운터가 전체 검증 트랜잭션이나 최대 RAM 사용량을 제한하지는
않습니다. 선택한 검사기가 그러한 보장을 제공하지 않는 경우에는 프로세스
격리와 외부 리소스 제한을 사용하십시오.

의도된 계약은 증거에 대해 단조적입니다: 예산을 소진하더라도 새로운 논리적
권한이 부여되지는 않습니다. 서비스는 명제와 환경을 유지한 채 더 큰 예산으로
재시도할 수 있습니다. 영수증은 제한된 시도와 완료된 거부를 구별해야 하며,
잘린(truncated) 정규형을 단언된 정규형으로 바꾸어서는 안 됩니다.

## 이 아키텍처가 가능하게 하는 것 {#what-this-architecture-makes-possible}

Verum의 유용한 방향성은 실행 가능한 코드, 증명 항 및 이론 의존성 사이의
공통적이고 검사 가능한 인터페이스입니다. Noesis의 경우 이는 몇 가지 구체적인
역량을 지원합니다:

- **가정 인식 지식 재사용:** 기초 체계, 정의 또는 임포트된 정리가 변경될 때
  어떤 결과가 계속 유효한지 보존합니다.
- **검사된 교차 이론 작업:** 어휘 번역을 증명 보존 해석과 분리하고 각
  브리지의 의무를 보존합니다.
- **다중 증명 생성자:** 사람, 택틱, 솔버 및 인지 에이전트가 동일한 승인
  인터페이스를 통해 아티팩트를 제안할 수 있습니다. 생성자의 정체가 증명
  요구사항을 변경하지는 않습니다.
- **경계가 지정된 수정 가능 검증:** 미완료 작업을 실행 가능하고 재현 가능하며
  확립된 주장과 구별되는 상태로 유지합니다.

이들은 테스트 가능한 인터페이스를 갖춘 아키텍처 요구사항입니다. 완료란 실제
어댑터가 임포트, 검사, 저장 및 검색 전반에 걸쳐 이러한 구분을 보존함을
의미합니다. 이 프로파일은 일반 일관성 결정기, 보편적 기초 체계 또는 자동
증명 번역을 전제하지 않습니다.
