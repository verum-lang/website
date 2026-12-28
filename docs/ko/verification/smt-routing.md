---
sidebar_position: 3
title: "SMT 라우팅"
description: "Verum 문서: SMT 라우팅."
locale: "ko"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/ko/docs/verification/smt-routing"
---

# SMT 라우팅 {#smt-routing}

Verum의 검증 계층은 각 검증 의무를 이론별로 분류하고 적합한 백엔드를 선택하는 **기능 라우터(capability router)**를 통해 디스패치합니다. 이 페이지에서는 라우팅 정책을 설명합니다.

:::note{title="구현 세부 사항과 언어 계약"}
언어 자체는 **특정 검증 백엔드에 대해 어떠한 약속도 하지 않습니다**. 현재 릴리스에서는 여러 SMT 백엔드를 라우터 뒤에 함께 묶어 두었는데, 그 조합이 Verum의 검증 계층에 필요한 이론들을 포괄하기 때문입니다. 아래에서 특정 백엔드 프로필이 언급되더라도 이는 현재 구현에 대한 참고 사항으로 받아들이십시오. 실제로 하중을 지탱하는 것은 라우터의 계약입니다. 향후 개정에서는 하부 솔버를 Verum 네이티브 검증기로 완전히 대체할 수도 있으며, 이 페이지 상위의 계약은 변하지 않습니다.
:::

## 빠른 시작 {#quick-start}

SMT 백엔드로 자동 라우팅되는 선형 정수 산술을 사용하여 `@verify(formal)` 아래에서
오버플로우 안전 중간값 계산(`bounded_mid`)을 증명합니다:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## 여러 백엔드를 사용하는 이유 {#why-more-than-one-backend}

단일 결정 절차만으로 모든 이론에서 최선의 성능을 낼 수는 없습니다. 경험적으로 이론들은 기능 프로필(capability profile) 단위로 군집을 이루며, 라우터는 디스패치 전에 검증 의무를 다음 프로필 중 하나로 분류합니다.

| 이론                                      | 기능 프로필 |
|-------------------------------------------|--------------------|
| 선형 정수 산술(LIA)                        | `arith-core` |
| 비트벡터                                   | `bv` |
| 배열                                       | `array` |
| 한정자(일반, MBQI 스타일)                  | `quantifier-mbqi` |
| 문자열                                     | `strings` |
| 비선형 실수 산술                           | `nlra` |
| 유한 모델 탐색                             | `fmf` |
| 합성(SyGuS)                                | `synthesis` |
| 귀추적 추론(Abductive reasoning)           | `abduction` |
| 최적화(MaxSMT)                             | `optimisation` |
| 보간(Interpolation)                        | `interpolation` |

Verum의 **기능 라우터**는 각 검증 의무를 사용하는 이론에 따라 분류하고, 해당 이론들을 포괄하는 프로필을 지닌 백엔드로 디스패치합니다.

## 라우팅 요청 방법 {#how-you-request-routing}

사용자가 백엔드를 직접 선택하지는 않습니다. 기능 라우터가 의무의 이론 조합에 따라 백엔드를 고르고, 사용자는 얼마나 많은 노력을 들일지 *전략*을 선택합니다. SMT 계층에 관여하는 전략들은 다음과 같습니다.

### `@verify(formal)` — 라우터를 통한 단일 백엔드(기본값) {#verify-formal-single-backend-via-the-router-default}

라우터가 각 의무를 검사합니다. 고전 이론(LIA + 비트벡터 + 배열)을 혼합한 의무는 `arith-core` 경로를 따르고, 문자열, 비선형 산술 또는 유한 모델 탐색을 포함하는 의무는 `strings`/`nlra`/`fmf` 경로를 따릅니다. 혼합 의무는 관련된 모든 이론을 포괄하는 프로필로 전달됩니다.

### `@verify(fast)` — 단일 백엔드, 짧은 제한 시간 {#verify-fast-single-backend-tight-timeout}

라우터 결정은 동일하지만 백엔드에는 기본 제한 시간의 30%만 주어지며, 비용이 큰 기법(포트폴리오, 증명 추출)은 건너뜁니다. 빠르게 해결되지 않는 의무는 `unknown`으로 돌아와 런타임 검사로 폴스루(fall through)됩니다.

### `@verify(thorough)` / `@verify(reliable)` — 포트폴리오 {#verify-thorough-verify-reliable-portfolio}

각 의무가 **여러 백엔드**와 전술 기반 증명 탐색에 모두 병렬로 디스패치됩니다. 가장 먼저 `unsat`을 반환하는 쪽이 승리합니다.

- 양쪽 모두 `unsat`: 수락됩니다.
- 양쪽 모두 일치하는 반례와 함께 `sat`: 반례와 함께 거부됩니다.
- 한쪽은 `unsat`, 다른 쪽은 `sat`: **백엔드 불일치(backend disagreement)** — 해당 목표에 플래그가 지정되며 수동 검토가 필요합니다(매우 드문 경우).
- 제한 시간 초과: `[verify]` 정책에 따라 처리됩니다.

제한 시간 배수: 기본값의 2배. 안전 필수(safety-critical) 코드에 권장됩니다.

### `@verify(certified)` — 포트폴리오 및 직교 교차 검증 {#verify-certified-portfolio-plus-orthogonal-cross-validation}

`thorough`를 실행한 뒤 도출된 의무를 직교하는 기법(`solve_cross_validate`)으로
한 번 더 재검사합니다. 불일치가 발생하면 하드 빌드 오류가 됩니다. 닫힌 네이티브
증명 항은 `verum check-proof`(`.vproof` / `verum-native/1`)를 통해 검사됩니다.
`verum export`는 `typed-ir`과 `owl2-fs`를 지원하며, 외부 증명 보조기 형식(Lean,
Coq, Agda, Dedukti, Metamath)은 어떠한 출력도 쓰기 전에 종료 코드 `106`으로
거부합니다([증명 내보내기](./proof-export.md) 참조). 제한 시간 배수: 3배.

### `@verify(synthesize)` — 합성 {#verify-synthesize-synthesis}

의무를 *합성 문제(synthesis problem)*로 취급합니다. 즉, 주어진 항을 검사하는 대신 명세를 만족하는 항을 검증기가 생성하도록 합니다. 라우터는 합성 표면을 포괄하는 기능 프로필의 백엔드로 디스패치합니다. 의무는 반드시 명시적 `SyGuSProblem` 합성 대상 명세를 포함해야 하며, 대상 함수 시그니처가 없는 합성 요청은 충족 가능성(satisfiability) 경로로 조용히 라우팅되지 않고 명확한 오류와 함께 거부됩니다. 불변식 생성, 홀 채우기(hole filling), 전술 탐색에 사용됩니다. 제한 시간 배수: 5배.

## 분류 {#classification}

기능 라우터는 각 의무의 AST를 순회하여 분류합니다.

1. 의무의 AST를 순회합니다.
2. 각 노드에 해당 이론을 태그로 붙입니다.
   - 산술(LIA / NIA)
   - 비트벡터
   - 배열
   - 문자열
   - 시퀀스
   - 데이터타입
   - 한정자
3. 이론들의 합집합을 계산합니다.
4. 기능 테이블에서 `(theory-set, preference) → backend profile`을 조회합니다.

집계된 라우팅 결정과 이론별 통계는 `verum smt-stats`(또는 `verum smt-stats --json`)로
확인합니다:

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## 폴백 {#fallback}

Verum은 보조 백엔드를 "차선책"이 아니라 **상호 보완적인 결정 절차 포트폴리오**로 취급합니다. 서로 다른 백엔드는 겹치지 않는 강점을 가지고 있으므로, 한 백엔드가 어떤 의무에 대해 `unknown`을 반환하더라도 다른 백엔드가 이를 결정하는 경우가 많으며, 그 반대도 마찬가지입니다. 폴백은 자동으로 투명하게 동작하며, 사용자는 백엔드를 수동으로 선택하지 않습니다.

### 2단계 라우팅 {#two-levels-of-routing}

**1단계 — 최상위 기능 라우터.** 의무의 이론 조합을 검사하고 처음부터 *선호* 백엔드 프로필을 선택합니다. `@verify(formal)`이 사용하는 방식이 바로 이것으로, 이론 분류(위 표 참조)에 따라 의무당 하나의 백엔드가 결정됩니다.

**2단계 — 증명 경로 해소 폴백.** 정리 증명 파이프라인(`proof by auto`, `proof by smt`, 전술 수준의 SMT 디스패치) 내부에서 작동합니다. 파이프라인은 먼저 주 백엔드에 목표를 제출합니다. `Unknown`이 반환되면 폴백이 *동일한 의무*를 다른 결정 절차를 가진 보완 백엔드에 다시 제출합니다. 결과는 다음과 같습니다.

- 어느 백엔드에서든 `Unsat` 반환 → 목표는 유효하며, 증명 기록은 어느 백엔드 프로필이 이를 결정했는지 기록합니다.
- `Sat` → 반례가 존재하므로 거부합니다.
- 모두 `Unknown` → `SmtTimeout`이 되며, 다음 전술로 넘어가거나 미증명으로 보고됩니다.

원격 측정 및 봉투 메타데이터에는 결정한 백엔드 태그가 보존되므로 감사자가 어떤 결정 절차가 의무를 해소했는지 파악할 수 있습니다.

### 폴백 트리거 {#fallback-triggers}

```
주 백엔드 Unknown    →  보완 백엔드 (동일한 의무, 새로운 컨텍스트)
보완 백엔드 Tmo      →  주 백엔드 (대칭적 — 실제 사례에서는 드묾)
```

`verum.toml`에서 설정할 수 있습니다(`[verify.modules."..."]`는 향후 제공 예정인 모듈별 재정의 키로 매니페스트 스키마에서 파싱됩니다):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## 캐싱 {#caching}

모든 의무는 SMT-LIB 지문(fingerprint)을 가집니다. 증명 결과는(출처 정보는 무시하고) 빌드를 넘어 캐시됩니다. 캐시는 다음과 같이 동작합니다.

- 프로젝트별로 관리됩니다(`.verum/verify-cache`, `[verify].cache_dir`로 설정 가능).
- 의무의 SMT-LIB가 동일하다면 백엔드 업그레이드 이후에도 유지됩니다.
- 패치된 이론이나 새로운 결정 절차처럼 의미론을 바꿀 수 있는 방식으로 백엔드 버전이 변경되면 무효화됩니다.

라우팅 통계를 확인하거나 캐시된 판정 결과를 초기화합니다.

```bash
$ verum smt-stats              # 집계된 라우팅 통계 출력
$ verum smt-stats --reset      # .verum/state/smt-stats.json 원격 측정 데이터 초기화
$ rm -rf .verum/verify-cache   # 전체 재검증을 강제 실행하기 위해 캐시된 SMT 판정 결과 삭제
```

## 원격 측정(Telemetry) {#telemetry}

`verum build --smt-stats`를 사용하거나 `verum.toml`에서
`[verify].enable_telemetry = true` / `[verify].persist_stats = true`를 설정해
지속적인 라우팅 통계를 활성화할 수 있습니다. 집계된 횟수와 소요 시간은
`.verum/state/smt-stats.json`(또는 `$VERUM_STATE_DIR/smt-stats.json`)에 기록되며
`verum smt-stats [--json] [--reset]`으로 확인할 수 있습니다.

## 솔버 친화적인 검증 의무 작성법 {#writing-solver-friendly-obligations}

- **가능하면 비유계 한정자(unbounded quantifier)를 피하십시오.** `forall i: Int. P(i)`는 최후의 수단이며, 대개는 `forall i in 0..n. P(i)`로 충분합니다.
- **비선형성은 국소적으로 유지하십시오.** `a * b * c`는 괜찮지만, `(a * b * c) / (d * e * f)`는 속도 저하를 유발하기 쉽습니다.
- **인라인 논리식보다(리플렉션을 통한) 이름 있는 술어를 선호하십시오.** 검증기가 증명 단편을 재사용할 수 있습니다.

## 한계 {#limitations}

- 백엔드 업그레이드는 전체 VCS 적합성 스위트에 대해 테스트되지만, 버전 간 백엔드 동작이 비트 단위로 재현되지는 않습니다.
- 라우터는 벤치마크 세트를 기준으로 튜닝되어 있으므로 특이한 워크로드에서는 라우팅이 최적이 아닐 수 있습니다. 백엔드를 강제하는 대신 전략을 상향(`@verify(thorough)`)하십시오. 충분한 시간이 주어지면 라우터는 항상 올바른 선택을 합니다.

## 라우터, 커널, 그리고 TCB {#the-router-the-kernel-and-the-tcb}

기능 라우터는 *어느* 백엔드로 디스패치할지를 선택할 뿐, 최소 증명 커널 내부로
솔버 결과를 받아들이지는 않습니다. `SmtCertificate` 봉투는 불투명한 솔버
트레이스 바이트, 백엔드 태그, 규칙 태그, 그리고 의무 해시를 담고 있습니다.
`verum_kernel` 내부에서 `replay_smt_cert`는 이러한 봉투 필드(스키마 버전,
알려진 백엔드, 비어 있지 않은 트레이스, 규칙 태그 및 의무 해시)를 검증한 뒤
무조건 `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다 — SMT 솔버
트레이스는 증명 커널에 의해 독립적으로 재구성되거나 신뢰되지 **않습니다**.

따라서 SMT로 해소된 의무는 라우팅된 솔버 백엔드와 `verum_smt::translate`
번역 계층에 대한 신뢰를 유지합니다(`@verify(reliable)` / `@verify(certified)`에서의
교차 검증은 커널에서 솔버 단계를 리플레이하는 대신 독립적인 합의를 요구함으로써
단일 솔버 결함을 완화합니다). 독립적인 커널 승인은 `verum check-proof`와
`verum_proof`가 검사하는 닫힌 네이티브 증명 항(`.vproof` / `verum-native/1`)에
적용됩니다. 전체 신뢰 경계 회계는 **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)**을
참조하십시오.

## `SolverChoice` 결정 표면 {#the-solverchoice-decision-surface}

내부적으로 `verum_smt::capability_router::SolverChoice`는 모든 디스패치
결과를 네 가지 라우팅 범주로 분류합니다:

| 범주 | 라우터가 선택하는 경우 |
|---|---|
| 단일 주 백엔드 (`confidence`, `reason`) | 주 백엔드가 효율적으로 처리하는 프로필(LIA, 비트벡터, 배열, MaxSMT, 보간)에 의무가 부합할 때 |
| 단일 보완 백엔드 (`confidence`, `reason`) | 문자열, 시퀀스, 유한 모델 탐색, 합성, 귀추적 추론 또는 한정자가 포함된 비선형 연산처럼 보완 백엔드가 선호되는 경우 |
| `Portfolio { timeout_ms, tie_breaker }` | 두 백엔드를 병렬로 실행해 첫 번째 확정 답변이 승리하며, 동시 반환 시 `tie_breaker`(`TieBreaker`)로 순서를 정할 때 |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` 및 `@verify(certified)` — 두 백엔드가 `CrossValidationStrictness`(`ResultOnly`, `WithModel`, 또는 `WithProof`)에 따라 독립적으로 합의해야 할 때 |

`confidence`(`[0.0, 1.0]`)와 `reason` 필드는 라우팅 진단 및 로깅을 위해
내부 `SolverChoice` 구조체에 기록됩니다. CLI에서는 `verum smt-stats`와
`verum smt-stats --json`으로 집계된 라우팅 횟수(단일 엔진, 병렬 포트폴리오,
교차 검증)와 이론별 통계를 확인하고 `verum smt-stats --reset`으로 초기화합니다.

## 범용 풀을 넘어선 특화 백엔드 {#specialised-backends-beyond-the-general-purpose-pool}

세 개의 추가 백엔드가 등록되어 있습니다.

| 백엔드 | 목적 |
|---------|---------|
| `dependent_backend` | 일반 SMT 계층이 직접 해소할 수 없는 Π/Σ 검증 의무 |
| `exhaustiveness_backend` | 패턴 매칭 망라성(exhaustiveness) 증명 |
| `refinement_backend` | 정제 타입 포섭(subsumption) 검사 |

라우터는 각 의무를 이를 결정할 수 있는 *가장 좁은* 백엔드로 분류합니다. 특화된 백엔드가 거부할 때만 더 넓은 범용 백엔드가 폴백으로 동작합니다. 이를 통해 빠르고 특화된 경로는 계속 빠르게 유지하고, 느린 범용 경로는 필요할 때만 사용합니다.

## 도메인 특화 디스패처 {#domain-specific-dispatchers}

범용 백엔드 외에도 Verum은 검증 수준의 결정 절차를 갖춘 각 Verum 언어 개념마다 특화된 *디스패처(dispatcher)*를 제공합니다. 각 디스패처는 기존의 기능 라우터 인프라를 재사용하며(새로운 FFI 표면 없음), 검증기가 진단 수준에 매핑하는 구조화된 결과를 생성합니다.

| 디스패처 | 목적 |
|---|---|
| `count_o_dispatch` | 주변 정제 타입에 기수(cardinality) 상계가 있을 때 OWL 2 `count_o_unbounded` → 유한 모델 탐색(Finite Model Finding)으로 연결합니다. [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity)를 참조하십시오. |
| `count_o_recognizer` | `RefinementVerifier::verify_refinement`에서 호출되는 AST 순회 사전 패스입니다. 정형 논리곱 형태의 `count_o_unbounded`를 감지해 `CountOQuery`를 구성하고 위 디스패처로 라우팅하여, 확장 프레임워크가 독립적인 부가 기능이 아니라 실제로 하중을 지탱하도록 만듭니다. |

`count_o_dispatch` 예시는 이 패턴을 잘 보여 줍니다.

1. Verum 측 정제 검사가 `{x : Int | x ≤ K ∧ x = count_o(_, P)}`와 같은 문맥에서 `count_o_unbounded(None, P)`를 만납니다.
2. 디스패처가 `CountOQuery`(SMT-LIB 형식의 술어 본문, 개체 정렬 이름, 기수 상계)를 구성합니다.
3. 기능 라우터 플래그가 "유한 모델 탐색 필요"를 표시하여 질의를 FMF를 지원하는 프로필의 백엔드로 라우팅합니다.
4. 디스패처는 기수 ≤ K인 미해석 정렬에 대해 `FmfQuery`를 방출하고 FMF 백엔드를 호출하여 발견된 모델에서 개수를 추출합니다.
5. 4가지 배리언트로 이루어진 `CountOResult`(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`)는 진단 수준에 따라 오류 승격 / 조용한 폴백 / 소프트 실패로 매핑됩니다.

스텁 모드(FMF 백엔드가 링크되지 않은 경우)에서는 디스패처가 `Unsupported`를 반환하고 호출자의 V1 `Maybe.None` 폴백이 실행되므로, 특정 외부 솔버에 강하게 의존하지 않으면서도 빌드 경로를 열어 둘 수 있습니다.

## 참고 항목 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification)** — 13가지 전략 표면과 2계층 디스패치 아키텍처입니다.
- **[정제 리플렉션](/ko/docs/verification/refinement-reflection)** — 리플렉션된 술어가 TCB를 확장하지 않고도 검증기의 어휘를 넓히는 방식입니다.
- **[프레임워크 공리](/ko/docs/verification/framework-axioms)** — 어떤 SMT 백엔드도 해소할 수 없는 결과들을 위한 명시적 가정(Lurie HTT, Connes, Petz 등)입니다.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — 컴파일러 내부의 검증 의무 처리 방식입니다.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)** — 네이티브 증명 항 검사와 SMT 봉투 검증(`Err(KernelError.UnsupportedSmtCertificate)`)을 분리하는 신뢰 경계입니다.
