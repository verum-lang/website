---
title: "증명 정직성 감사"
sidebar_position: 18
description: "verum audit --proof-honesty로 최상위 axiom, theorem, lemma, corollary 선언을 증명 본문 형태별로 분류합니다."
locale: "ko"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/ko/docs/verification/proof-honesty"
---

# 증명 정직성 감사 {#proof-honesty-audit}

`verum audit --proof-honesty`는 최상위 공리, 정리, 보조정리 및 따름정리를
증명 본문의 형태별로 분류합니다. 누락된 본문, 얕은 래퍼, 집중된 의존성을 찾는 데 도움이 됩니다.
이 명령은 보고된 증명 항을 타입 검사하거나, 형식 명제가 소스 정리를 충실히 표현하는지 입증하지는 않습니다.

긴 본문이 잘못된 명제를 증명할 수도 있고, 한 줄짜리 항이 올바른 명제를 증명할 수도 있습니다.
단계 수는 검토를 체계화하는 데 사용하십시오. 인증서 리플레이는 별도의 검사입니다.

## 동반 감사 {#companion-audits-v2--v3-trusted-boundary-surfaces}

| 플래그 | 관측되는 증거 |
|---|---|
| `--proof-honesty` | 선언 종류 및 구문적 증명 본문 형태. |
| `--kernel-discharged-axioms` | 인트린식 주석, 진단 계산 및 인용. |
| `--apply-graph` | 명명된 의존성 및 해당 해석(resolution). |
| `--reflection-tower` | 선언된 유니버스 풋프린트 및 유한 리플렉션 샘플. |
| `--bridge-admits` | 등록된 브리지 가정 및 그 출처. |
| `--framework-soundness` | 프레임워크 인용 메타데이터 및 그 분류. |
| `--coord-consistency` | 선언 및 그 의존성에 할당된 좌표. |

### 증명 권위가 아닌 증거 {#evidence-not-just-a-count}

`--kernel-discharged-axioms`는 스키마 버전 3을 사용합니다. 이는
`proof_status: "structural_only"`, `discharge_count: 0`, 그리고 별도의 `citation_count`를 보고합니다.
`evidence_breakdown`은 증거의 기원을 보존합니다:

- `computed`: 진단 계산이 실행되었음; 이것만으로는 주석이 달린 정리에 대한 증명 항을 제공하지 않습니다.
- `cited`: 참조가 기록되었음; 인용했다고 해서 그 내용과 형식 변환이 검사된 것은 아닙니다.
- `needs_structural_args`: 디스패처에 진단에 필요한 구조적 입력이 부족함.

이 명령은 이러한 미검증 인트린식 의무나 잘못된 형식의 주석을 만나면 0이 아닌 종료 코드로 종료됩니다.
역사적인 명령 이름이 이 계약을 변경하지는 않습니다.

`--apply-graph` 역시 `dependencies_resolved`를 `proof_status`와 분리하여 보고하고,
`unverified_theorems`를 집계하며, 그러한 의무가 존재할 때 증명 게이트를 실패 처리합니다.
이름이 해석되었다고 해서 적용, 그 인자 또는 그 전제가 검사되는 것은 아닙니다.

공통 커널 판정 `StructuralOnly`는 집계 중에도 이 경계를 보존합니다.
긍정적 샘플과 증명 해소가 유사하게 분리되는 방식에 대해서는 [리플렉션 타워](./reflection-tower.md)를 참고하십시오.

## 표준 라이브러리 증명 범위 {#standard-library-proof-coverage}

`theorem` 선언의 수를 세거나 `axiom` 선언 수를 빼는 방식으로는 건전한 범위(coverage) 추정치를 얻을 수 없습니다.
주장된 각 결과를 수학적 명제, 한정된 객체, 가정 및 실제 증명에 비추어 검토하십시오.
캐리어 접근자, 수치 경계, 인용 연도 또는 선언 마커는 명명된 정리를 증명하지 않고도 유용한 메타데이터를 표현할 수 있습니다.

소스 수준 범위 목록은 미검사 명제, 가정된 명제, 명시적 가정 하에서 검사된 판단,
그리고 소스에 대한 검증된 대응 관계를 갖는 검사된 판단을 구별해야 합니다.
수락된 각 결과에 대해 가정과 검사기 식별자를 확인 가능한 상태로 유지하십시오.

## 빠른 시작 {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

결과를 사용하여 검사할 선언을 선택하십시오. 실제 증명 인증은 별도로 실행하십시오.
이 명령은 이를 암묵적으로 수행하지 않습니다.

### 실행 가능한 실질적 계약 {#runnable-substantive-contract}

증명 정직성 검사기가 동어반복(tautology) 진단 없이 정리를 수락하도록 출력을 입력과 연결하는 비공허(non-vacuous) 사후 조건을 작성하십시오:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## 분류 의미론 {#classification-semantics}

| 종류 | 감사에서 발견한 내용 |
|---|---|
| `axiom-placeholder` | 비공개(private) 선언을 포함한 공리 선언. |
| `theorem-admitted` | 중첩된 택틱 내부를 포함하여 본문에 `admit` 또는 `sorry`가 있음. |
| `theorem-vacuous` | 예를 들어 결론이 전제를 반복하는 등의 이유로 계약 검사가 명제를 플래그 지정함. |
| `theorem-no-proof-body` | 선언에 증명 본문이 없음. |
| `theorem-trivial-true` | 본문에 집계된 단계가 없음. 이 레이블은 명제의 참/거짓에 대해 아무것도 말하지 않습니다. |
| `theorem-axiom-only` | 유일한 증명 헤드가 같은 파일의 공리 선언과 일치함. 같은 이름의 정리 매개변수가 우선함. |
| `theorem-single-application` | 미해결 이름을 포함하여 다른 대상을 가리키는 단일 적용. |
| `theorem-single-step` | 솔버 택틱 또는 단순 가설과 같은 그 외의 단일 단계. |
| `theorem-multi-step` | 둘 이상의 집계된 단계. |

워커(walker)는 증명 항과 `exact` 표현식 내의 중첩된 호출 및 클로저를 집계합니다.
인자를 포함하여 `apply`를 하나의 택틱으로 집계합니다.
특정 실행에서 건너뛸 수 있는 분기라 하더라도 분기들을 방문합니다.
허용(admission)은 다른 모든 본문 분류보다 우선합니다.

헤드는 구문적 단서입니다. 감사는 호출이 임포트된 어떤 선언으로 해석되는지,
또는 인증서가 이행적으로 어떤 공리를 사용하는지 확정할 수 없습니다.
매개변수가 증거를 제공할 수 있으며, `requires` 절이 결과를 조건부로 만들 수 있습니다.
어느 쪽도 증인(witness)의 존재를 입증하지는 않습니다.

## JSON 스키마 (v3) {#json-schema-v3}

| 필드 | 내용 |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | 검사한 파일 수 및 사용 가능한 구문 트리가 있는 파일 수. |
| `parse_errors`, `parse_error_details` | 목록이 읽거나 파싱할 수 없었던 파일 수와 그 경로 및 이유. |
| `rejected_files`, `source_errors`, `source_error_details` | 차단 진단(blocking diagnostic)이 있는 파싱된 파일 수, 진단 수 및 그 세부 정보. 해당 파일의 행들은 계속 표시됩니다. |
| `totals`, `by_lineage` | 종류별 개수. 경로 구성 요소 `msfs`와 `diakrisis`가 두 계보(lineage) 그룹을 정의합니다. |
| `rows` | 파일, 선언 이름, 종류, 단계 수, `parameter_count` 및 `requires_count`. |

단일 명명된 단계의 경우 `head`는 이름을 제공하고 `head_origin`은 일치하는 선언 또는 매개변수를 설명합니다.
일치하지 않는 이름의 출처는 `unresolved`입니다. 단일한 단순 이름이 없을 때 두 필드는 null입니다.
`review_required` 플래그는 얕거나 누락된 본문, 허용, 계약 발견 사항 및 공리 선언을 강조합니다.
false 값이라고 해서 증명이 검증된 것은 아닙니다.

JSON 목록에 행이 포함되어 있더라도 파일 검사에 실패하면 0이 아닌 종료 상태가 생성됩니다.
집계치를 사용하기 전에 종료 상태와 진단 배열을 모두 확인하십시오.

## CI 게이트 패턴 {#ci-gate-pattern}

프로젝트는 누락된 증명 본문이나 예기치 않은 공리 선언을 거부하기 위해 이 목록을 사용할 수 있습니다.
이러한 검사는 소스 위생(hygiene)을 강제합니다. 정확성의 대용 지표로 더 많은 증명 단계를 요구하지 마십시오.
이는 항을 무관한 중간 바인딩으로 쪼개는 행위에 보상을 줄 뿐입니다.

증명 승인을 위해서는 일치하는 형식 명제, 명시적 가정, 그리고 성공적인 인증서 리플레이를 요구하십시오.
결론, 전제 또는 바운드 변수를 변경하고 거부를 요구하는 부정 대조군을 추가하십시오.
구문적 목록과 인증서 게이트는 서로 다른 목적을 수행합니다.

## `axiom`을 `theorem`으로 승격하기 {#promoting-axiom-to-theorem}

1. 원래의 수학적 주장을 전체 스코프 및 가정과 함께 서술하십시오.
2. 그 표현들에 형식적 의미를 부여하는 캐리어와 관계를 정의하십시오.
3. 해당 정확한 명제의 증명 항을 구성하십시오. 남아 있는 모든 전제는
   결과 조건부 정리의 일부이며 계속 가시적으로 남아 있어야 합니다.
4. 항을 검사하고, 소스 대응 관계를 보존하며, 실질적으로 변경된 결론이 거부되는지 검증하십시오.

단언문을 `true`를 반환하는 접근자로 대체하거나, 결론을 가정하거나, `apply` 단계를 추가하는 것으로는
이 과정이 완료되지 않습니다. 유용한 추상 정리는 인터페이스에 대해 한정할 수 있지만,
이를 구체적 모델에 적용하려면 여전히 해당 인터페이스의 조건들을 입증해야 합니다.

## `core.math`에 제공되는 캐리어 프로토콜 {#carrier-protocols-shipped-in-core-math}

`core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` 및
`core.math.diakrisis_primitive`와 같은 모듈은 캐리어 인터페이스를 제공합니다.
그 이름과 불리언 접근자는 해당 수학적 결과를 인증하지 않습니다.
예를 들어, 음이 아닌 폐포 깊이(closure-depth) 필드는 표현 증명과 폐포 증명 없이
의미적 폐포 클래스에 속함을 입증하지 않습니다.

## 집계기 `theorem` 선언 {#aggregator-theorem-declarations}

명명된 결과들을 결합하려면 그 적용의 정확한 타입과 전제를 검사해야 합니다.
`apply` 그래프에서 모든 의존성을 해석하는 것은 유용하지만, 집계된 결론을 증명하지는 않습니다.
일부 의존성이 이미 유효한 네이티브 인증서를 가지고 있는 경우에도 동일한 규칙이 적용됩니다.
즉, 그 판단들은 집계 증명에서 사용되는 명제들과 일치해야 합니다.

## 관련 인터페이스 {#related-surfaces}

- [증명 내보내기](./proof-export.md): 허용된 형식 및 소스 연결 인증.
- [프레임워크 공리](./framework-axioms.md): 명시적 신뢰 목록.
- [커널 모듈 맵](./kernel-module-map.md): 검사기 및 진단 모듈.
- [감사 프로토콜](../architecture-types/audit-protocol.md): 게이트별 증거 및 종료 동작.
