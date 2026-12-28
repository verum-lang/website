---
sidebar_position: 12
title: "성능 튜닝"
description: "Verum 문서: 성능 튜닝."
locale: "ko"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/ko/docs/verification/performance"
---

# 검증 성능 {#verification-performance}

> 검증 시간은 컴파일 시간이나 런타임과는 근본적으로 다른 자원입니다.
> 이 페이지는 "증명이 너무 느립니다"라는 문제에 대한 트러블슈팅 가이드로,
> 이론 분류별 비용, 리플렉션 전개 비용, 한정자 인스턴스화 트리거,
> 캐시 정책, 그리고 구체적인 해결 패턴을 다룹니다.

`verum verify` 실행이 몇 초 안에 끝난다면 아직 이 페이지를 볼 필요가 없습니다.
하지만 몇 분, 몇 시간이 걸리거나 완료되지 못한다면 여기에서 시작하십시오.

:::note{title="이 페이지의 CLI 플래그"}
이 페이지에서 참조하는 모든 플래그(`--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats`)는
정식 출시된 CLI 인터페이스의 일부입니다.
:::

---

## 빠른 시작 {#quick-start}

솔버가 비선형 폭발(blowup) 없이 불변식을 빠르게 증명할 수 있도록 검증에 중요한 검사를 작은 선형 헬퍼 함수로 분리하십시오:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. 검증 시간이 소모되는 지점 {#1-where-verification-time-goes}

모든 검증 의무는 다섯 단계를 거칩니다:

1. **방출(Emission)** — `verum_types`에서의 IR 수준 의무 생성. 비용이 저렴합니다. O(함수 본문 크기).
2. **변환(Translation)** — `verum_smt::translate`를 통한 IR → SMT-LIB 변환.
   명제 크기에 선형 비례하며, 명제가 도달하는 리플렉션된 함수당 정의 공리 1개가 추가됩니다.
3. **라우팅(Routing)** — 기능(capability) 분류. 변환된 수식의 이론 조합에 대해 O(1)로 저렴합니다.
4. **해결(Solving)** — 대부분의 의무에서 지배적인 비용을 차지합니다.
   수식 크기에 대해 비선형적이며, 최악의 경우 지수 시간(exponential)이 소요됩니다.
5. **교차 검증 및 커널 검사(Cross-validation and kernel checks)** — `Certified`에서
   직교하는 검증 기법을 실행하면 솔버 실제 경과 시간(wall-clock time)이 증가합니다.
   `verum_kernel`에서 닫힌 네이티브 증명 항(`.vproof` / `verum-native/1`)을 검사하는
   작업은 항 크기에 선형 비례합니다(`replay_smt_cert`는 불투명한 솔버 추적을
   리플레이하는 대신 엔벨로프 필드를 검증하고 `Err(KernelError.UnsupportedSmtCertificate)`를
   반환한다는 점에 유의하십시오).

가장 느린 상위 10개 의무를 확인하려면 `verum verify FILE --profile-obligation`을 사용하고,
집계 라우팅 및 이론별 통계를 확인하려면 `verum smt-stats` / `verum smt-stats --json`을
사용하십시오.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. 이론 분류별 비용 프로필 {#2-theory-taxonomy-cost-profile}

`--solver auto` 설정에서 라우터는 각 이론 클래스에 대해 가장 비용이 적은 백엔드를 선택합니다.
이론 클래스별 의무당 전형적인 솔버 예산은 다음과 같습니다:

| 이론                       | 의무당 전형적 시간 | 백엔드              | 에스컬레이션 비용                    |
|----------------------------|--------------------|---------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms            | 기본 어댑터         | 드묾; 발생 시 리플렉션을 적용합니다. |
| LRA (선형 실수)            | 5–30 ms            | 기본 어댑터         | 비선형 증가.                         |
| 비트벡터 (< 64비트)        | 5–20 ms            | 기본 어댑터         | 256비트 이상에서 비트 폭 폭발.       |
| 배열 + LIA                 | 10–50 ms           | 기본 어댑터         | 외연성(Extensionality) ~ 200 ms.     |
| 문자열 (기본)              | 20–200 ms          | 문자열 지원 어댑터  | 한정된 문자열은 수 초에 이를 수 있음.|
| 비선형 산술                | 50–5,000 ms        | NLA 지원 어댑터     | 차수에 크게 의존함.                  |
| FMF 한정자                 | 100–10,000 ms      | FMF 지원 어댑터     | 도메인 범위를 제한하거나 순수 헬퍼를 사용하면 종종 10× 단축됨. |
| 혼합 + 한정자              | 500+ ms            | Portfolio           | 리플렉션 힌트에서 가장 큰 이득을 얻음.|

의무가 위 표의 상위 두 행에 해당한다면 이미 빠른 편입니다.
하위 두 행에 해당한다면 §5의 해결 패턴이 적용됩니다.

---

## 3. 리플렉션 비용 {#3-what-reflection-costs}

리플렉션(Reflection)은 자동으로 수행됩니다. 본문이 변환 가능한 프래그먼트(fragment) 안에 들어가는
순수 단일 표현식 매개변수화 함수는 하나의 `declare-fun`과 하나의 전칭 한정된 정의 공리로 변환됩니다.
재귀 인코딩이 존재하지 않기 때문에 조정할 전개(unfolding) 노브는 없으며, 자기 자신을 호출하는 함수는
단순히 리플렉션되지 않습니다.

리플렉션된 함수당 비용:

- **하나의 정의.** 솔버가 필요에 따라 인스턴스화하는 전칭 한정 등식입니다. 그 자체로는 무시할 수준입니다.
- **선언들.** 본문이 사용하는 불투명 매개변수 정렬(sort)과 모든 필드 또는 메서드 투영은
  `declare-sort` / `declare-fun` 줄을 추가하며, 모듈 전체에서 중복 제거됩니다.
- **호출자들.** 합성 술어는 복사가 아니라 호출입니다. 즉, `a() && b()`의 비용은
  인라인된 본문이 아니라 두 개의 정의에 하나를 더한 비용입니다.

실제로 비용이 커지는 쪽은 목표(goal) 측 — 즉, 술어 본문 안의 한정자와 그 아래에 있는 비선형 산술입니다.

**해결 패턴**:

1. 리프(leaf)를 작고 비한정(non-quantified) 상태로 유지하십시오. 필드 투영이나 비교는 무료이지만,
   본문 안의 `forall`은 그렇지 않습니다.
2. 술어가 반드시 재귀적이어야 하는 경우, 리플렉션하지 않은 채로 두고 보장하는 바를
   명시적인 `requires` / `ensures`로 서술하십시오. 의무가 조용히 무제약 상태로 남는 대신 가시화됩니다.
3. 목표가 닫히지 않으면 무언가를 튜닝하기 전에 먼저 `VERUM_TRACE_PROOFS=1`로 실행하십시오.
   리플렉션되지 않은 술어 때문에 증명되지 않는 목표는 어려운 의무 때문에 실패하는 목표와 겉보기에 똑같지만,
   해결책은 정반대입니다.

프래그먼트, 정렬, 방출되는 SMT-LIB에 대해서는 [정제 리플렉션](./refinement-reflection.md)을 참고하십시오.

---

## 4. 한정자 트리거 비용 {#4-quantifier-trigger-costs}

전칭 한정자(`forall x. P(x)`)는 솔버 폭주의 가장 큰 단일 원인입니다.
SMT 솔버는 이를 *인스턴스화(instantiation)*를 통해 처리합니다. 즉, 솔버가 트리거 패턴과
일치하는 항(term)을 찾을 때마다 그 항에서 한정자를 인스턴스화합니다.

Verum의 변환기(`verum_smt::translate`의 내부 `PatternExtractor`가 공개
`TriggerDiagnostic` 레코드를 표면화함)는 한정자 본문에서
트리거를 자동으로 추출하며, 표면 구문에는 수동 트리거 어트리뷰트가 없습니다.
한정자 본문에 해석된 연산자나 중첩된 비유계 바인더만 포함되어 있으면, 자동 트리거
추출이 적절한 패턴을 찾지 못하거나 과도한 인스턴스화로 증명 탐색 폭발을 일으킬 수
있습니다.

**진단**: `verum smt-stats`를 실행하거나(`verum smt-stats --json`에서 `per_theory`
확인) 이론별 목표 개수와 평균 해결 시간을 확인하십시오.

**해결 패턴**:

```verum
// 가능하면 비유계 한정자보다 유계 도메인을 우선 사용하십시오:
ensures forall i in 0..xs.len(). xs[i] >= 0

// 자동 패턴 추출이 인스턴스화 대상으로 삼을 수 있는 비해석 함수 헤드를 갖도록
// 해석된 산술 표현식을 순수 리플렉션 헬퍼로 감쌉니다:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// 중첩된 비유계 한정자(`forall x: Int. forall y: Int. ...`)는 피하고,
// 대신 보조정리나 명시적 귀납법으로 분해하십시오.
```

### 4.1 트리거 진단 (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum은 추출된 모든 한정자 트리거에 대해 구조적 유효성 검사(`verum_smt::translate::TriggerDiagnostic`)를 적용합니다.
트리거는 SMT-LIB / Simplify 문헌에서 "트리거가 조용히 발화(fire)에 실패함"으로 경고하는
세 가지 형태 수준 결함에 대해 검사됩니다:

| 코드  | 결함                                          | 해결 방법                                                |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | 바운드 변수 참조 없음                         | 트리거가 한정자 변수를 전혀 언급하지 않아 절대 발화하지 않습니다. 하위 항이 바운드 변수를 참조하도록 한정자 본문을 재구성하십시오. |
| W503  | 바운드 변수 누락                              | 부분 적용 — 일부 바운드 변수가 추출된 패턴에서 다뤄지지 않았습니다. 모든 바운드 변수를 포괄하는 헬퍼 술어를 도입하거나 한정자를 분할하십시오. |
| W504  | 해석된 헤드(Interpreted head)                 | 트리거의 가장 바깥쪽 헤드가 `+` / `<=` / `=` / 불리언 결합자입니다. SMT 솔버는 해석된 헤드에서 절대 인스턴스화하지 않으므로 피연산자를 순수 리플렉션 헬퍼 함수로 감싸거나 도메인을 제한하십시오. |

이 유효성 검사는 추출된 모든 트리거에 대해 무조건 실행되므로, 수천 개의 트리거를 방출하는
프로젝트에서도 구조적 결함을 즉시 발견할 수 있습니다. W-코드 진단은 CLI / LSP 렌더러에서
소비할 수 있도록 `tag()` + `summary()`를 포함합니다.

`W504` 안티패턴의 예:

```verum
// 해석된 헤드 `+`: `+`가 해석된 연산자이므로 `x + y`에 대한 자동 패턴 추출은
// W504를 유발합니다.
ensures forall x: Int, y: Int. x + y == y + x
```

재작성 예:

```verum
// 추출된 패턴이 비해석 함수 헤드(`sum(x, y)`)를 갖도록 보조 순수
// 리플렉션 함수를 사용합니다.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. 구체적인 해결 레시피 {#5-concrete-remediation-recipes}

### 5.1 "솔버가 `unknown`을 반환함" {#5-1-solver-returned-unknown}

여기부터 시작하십시오:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

여전히 unknown이라면 다음 중 하나를 수행하십시오:

1. 자동 트리거 추출이 깔끔한 패턴을 생성할 수 있도록 한정자 도메인을 제한(`forall i in 0..n`)하거나
   해석된 헤드를 순수 리플렉션 헬퍼 함수로 감쌉니다.
2. 재귀 술어를 비재귀적 형태로 작성하거나, 리플렉션하지 않은 채로 두고
   해당 보장을 명시적인 `requires` / `ensures`로 서술합니다.
3. 구조화된 증명 블록 내에서 `have` 단계를 사용하여 의무를 하위 목표로 분할합니다.
4. 증명이 실제로 성립하지만 단일 솔버가 휴리스틱하게 실패하는 경우
   `--mode thorough`(또는 `@verify(thorough)`)로 상향해 더 긴 타임아웃으로
   포트폴리오 경합을 실행합니다.

### 5.2 "CI에서 증명이 느림" {#5-2-my-proof-is-slow-in-ci}

양쪽 환경에서 `verum version --verbose`와 `verum smt-info`를 확인하십시오.
"로컬에서는 빠른데 CI에서는 느린" 가장 흔한 원인은 툴체인 불일치 또는 서로 다른 검증 예산입니다.
CI에서 정확한 `verum` 툴체인 릴리스를 고정하고 `Verum.toml`에 명시적인
`[verify.profiles.ci]` 예산을 선언하십시오:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "술어가 아무 의미도 없는 것처럼 동작함" {#5-3-the-predicate-seems-to-mean-nothing}

리플렉션되지 않은 술어에 대한 목표는 어려운 것이 아니라 제약이 없는(unconstrained) 상태이며,
진정으로 미해결인 의무와 동일한 방식으로 실패합니다. `VERUM_TRACE_PROOFS=1`로 실행하여
리플렉션 경고부터 확인하십시오. 건너뛴 항목은 이를 실패하게 만든 리프의 이름을 알려줍니다.
무제약 목표에 대해 솔버를 튜닝하는 것은 잘못된 계층에 시간을 쓰는 일입니다.

### 5.4 "포트폴리오 불일치" {#5-4-portfolio-disagreement}

`Certified` 전략은 두 백엔드가 일치해야 합니다. 일치하지 않는 경우:

```bash
verum verify --mode proof <target> --compare-modes
```

이 명령은 빌드를 실패시키지 않고 불일치를 기록하므로, 솔버 버그인지 아니면 인코딩이 모호한지
조사할 수 있습니다. 흔한 원인으로는 각 어댑터가 다르게 처리하는 비선형 산술, 또는 각 솔버가
고유한 방식으로 비해석 상태로 남기는 리플렉션되지 않은 사용자 정의 함수가 있습니다.

### 5.5 "의무당 타임아웃 발생" {#5-5-timeout-per-obligation}

`--timeout`으로 시간을 늘리십시오. 하지만 먼저 해당 의무가 실제로 증명 가능한지 확인하십시오:

```bash
verum verify --solver portfolio --timeout 600
```

양쪽 백엔드 모두에서 600초 안에 닫히지 않는다면, 해당 의무는 결정 가능한(decidable) SMT의
범위를 벗어났을 가능성이 큽니다. 구조(`proof by induction(…)` 블록)나 프레임워크 공리가 필요합니다.

### 5.6 "한 줄만 바꿨는데 100개의 의무가 실패함" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

변경한 내용이 공유 보조정리(lemma)나 불변식을 무효화했을 가능성이 있습니다. 다음 명령을 사용하십시오:

```bash
verum verify --diff HEAD~1
```

이전 커밋과 비교하여 어떤 의무들이 회귀(regress)했는지 보여줍니다.
단일 책임 원칙에 따라 불변식 변경은 정확히 하나를 추가했을 것이며, 이 출력은
변경한 불변식에 의존하던 99개의 의무가 무엇인지 알려줍니다.

### 5.7 "로컬에서는 성공하지만 stdlib 업그레이드 후 증명이 실패함" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

stdlib에 의해 자동 등록되는 정제 공리는 릴리스마다 변경됩니다.
stdlib 버전을 고정하고 각 릴리스의 마이그레이션 가이드를 따르십시오.

---

## 6. 캐싱 {#6-caching}

Verum은 여러 수준에서 검증 결과를 캐싱합니다:

1. **세션 내부(Intra-session)**: 각 `verum verify` 실행은 SMT-LIB 해시가 이전 질의와 일치하는
   의무에 대한 해답을 기억합니다.
2. **세션 간(Cross-session)**: `verum verify`에 `--cache`를 전달(또는 프로젝트 모드에서
   정리별 클로저 해시 캐싱을 위해 `--closure-cache` / `--closure-cache-root PATH` 사용)하고,
   `verum.toml`의 `[verify]`(`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`)
   및 `[verify.solver.cache]`(`max_size`, `max_size_bytes`, `ttl`, `statistics_driven`)를 통해
   캐시 저장소와 축출 정책을 구성하십시오. 모든 캐시 설정 노브는 [솔버 튜닝](./solver-tuning.md)을
   참고하십시오.

캐시 재사용률이 기대보다 낮다면:

- `obligation_hash`가 안정적인지 확인하십시오. 이 해시는 SMT-LIB 정규화(canonicalization)에 의존합니다.
  불안정한 식별자(예: 사용자 코드 내의 새로운 `Skolem_<n>` 상수)는 캐싱을 무력화합니다.
- 해당 호출에 `--cache` 또는 `--closure-cache`가 활성화되어 있고
  `[verify.solver.static] enable_caching`이 `false`로 설정되어 있지 않은지 확인하십시오.

### 6.1 캐시 무효화 {#6-1-cache-invalidation}

캐시 항목은 다음 경우에 무효화됩니다:

- SMT 백엔드 버전이 변경될 때.
- 수식의 의무 해시가 일치하지 않을 때.
- 커널 버전이 올라갈 때(스키마 변경).
- `.verum/verify-cache`를 삭제하거나 `verum clean --all`을 실행해 수동으로 초기화할 때
  (`verum smt-stats --reset`은 캐시된 SMT 판정이 아니라 `smt-stats.json` 라우팅
  원격 측정 데이터만 지운다는 점에 유의하십시오).

---

## 7. 단일 의무 프로파일링 {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

개별 검사는 빠른데 명령 전체가 느리다면 `timings.analysis_secs`(로딩 및 타입 검사),
`timings.preparation_secs`(증명 설정), 그리고 `timings.verification_secs`(검사)를 비교하십시오.
이 셋을 합하면 `total_time_secs`가 됩니다.

검증 단계에는 계약에 대한 직접 솔버 호출(`contract_solver_secs`)과 함수 본문에 대한 직접 솔버 호출(`body_solver_secs`)이 포함됩니다.
두 필드 모두 `timings` 아래에 있습니다. 이 값들을 합계에 더하면 시간이 이중으로 계산됩니다.

터미널에는 최대 10개의 행이 표시됩니다. `timings.obligations`에는 실패를 포함해 기록된 모든 시도가 담깁니다.
각 `name`은 `sort.ensures[0]`이나 `sort.body obligations` 같은 검사를 식별하며, `secs`는 소요 시간을 나타냅니다.
기록된 개별 검사가 없는 경우 터미널은 함수별 합계 표시로 대체합니다.

### 7.2 SMT 디버깅 사이드 채널 {#7-2-smt-debugging-side-channels}

세 가지 환경 변수 토글이 진단 출력을 제어합니다(CLI 플래그 또는 사용자가 직접 설정):

| 환경 변수              | CLI 플래그              | 효과                                                    |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | 모든 솔버 질의를 `DIR/<prefix>-<NNNNN>.smt2`로 기록합니다. |
| `VERUM_SOLVER_PROTOCOL`| `--solver-protocol`     | `[→]` 전송 + `[←]` 수신 줄을 stderr로 스트리밍합니다.   |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | 검증 진단을 stdout에 줄바꿈으로 구분된 JSON으로 방출합니다.|

이 세 가지는 모두 **사용한 만큼만 비용을 지불(pay-for-only-what-you-use)**합니다.
검증 엔진은 환경 변수 확인 시점에서 진단 호출을 단락(short-circuit)하므로,
CI 기본값(환경 변수 미설정)에서는 관측 가능한 오버헤드가 전혀 발생하지 않습니다.
모든 내부 엔진은 동일한 `solver_diagnostics` 헬퍼를 거치므로, 단일 IDE 어댑터가
별도의 예외 처리 없이 일관되게 진단 출력을 소비할 수 있습니다.

### 7.3 왕복 재현 가능한 덤프 {#7-3-round-trippable-dumps}

`--dump-smt` 출력은 직접 리플레이할 수 있습니다:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … 질의들이 /tmp/queries/<prefix>-<NNNNN>.smt2 형태로 덤프됨
#   (접두사: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

특정 의무가 느려서 전체 Verum 파이프라인을 매번 실행하지 않고
솔버 플래그를 반복 실험하고 싶을 때 이 루프를 사용하십시오.

---

## 8. 느린 것이 정상인 경우 {#8-when-slow-is-the-right-answer}

일부 의무는 본질적으로 비용이 많이 듭니다. 예시는 다음과 같습니다:

- **계층 간 증명(Cross-stratum proofs)** (다른 계층의 범주론 공리를 호출하는 물리 수준 정리)은
  Certified 전략에서 10초–60초가 걸릴 수 있습니다. 이는 교차 검증의 비용입니다.
- 동시성 자료구조의 **대규모 상태 불변식** — 이론 결합이 자명하지 않습니다.
- 5단계 이상 깊이의 **정제 체인(Refinement chains)** — 이행적으로 전개된 술어가 매우 커집니다.

탈출구는 **전략 강등(strategy demotion)**입니다. CI에서는 이 의무를 `Formal` 전략으로 실행(빠른 빌드)하고,
릴리스 브랜치에서만 `Certified` 전략으로 실행하십시오. `verum.toml`의 `[verify.profiles.<name>]` 아래에
이름이 지정된 프로필을 구성할 수 있습니다(`verum verify --verify-profile <name>`으로 선택하며,
모듈별 `[verify.modules."..."]` 테이블은 향후 확장을 위한 매니페스트 항목으로 파싱되지만 아직 검증 디스패치에
연결되어 있지 않음에 유의하십시오):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. 실전 예제: 느린 증명 최적화 {#9-worked-example-optimising-a-slow-proof}

`verum verify src/sort.vr --profile-obligation`이 다음과 같이 보고했다고 가정해 봅시다:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**1단계** — 의무를 덤프합니다:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**2단계** — `target/dump/` 아래에 덤프된 `.smt2` 파일을 검사합니다.
다음을 찾으십시오:

- 제한 없는(unbounded) 한정자 깊이.
- 리플렉션된 정의들 — 목표가 도달하는 술어마다 `(declare-fun …)` 및 그에 따른 `(assert (forall …))`가 있습니다.
- 누락된 구조적 분해 또는 해석된 한정자 헤드(`W504`).

**3단계** — 바깥쪽 비유계 한정자를 `xs`에 대한 명시적 매개변수화 귀납법으로 대체합니다:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**4단계** — 해당 단일 함수만 재검증합니다:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

업데이트된 타이밍 행을 확인해 의무가 이제 예산 내에 해제되는지 점검하십시오.

---

## 10. 참고 항목 {#10-see-also}

- [SMT 라우팅](./smt-routing.md) — 어떤 백엔드가 선택되는지와 그 이유를 설명합니다.
- [정제 리플렉션](./refinement-reflection.md) — 어떤 함수가 리플렉션되는지, 무엇으로 변환되는지,
  그리고 프래그먼트의 경계가 어디인지를 설명합니다.
- [CLI 워크플로](./cli-workflow.md) §6–7 — `smt-stats` / `smt-info` 명령.
- [반례](./counterexamples.md) — 증명이 느려지는 대신 *실패*할 때의 대처 방법.
