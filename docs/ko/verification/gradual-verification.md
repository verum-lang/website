---
sidebar_position: 1
title: 점진적 검증
description: "Verum 문서: 점진적 검증."
locale: "ko"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/ko/docs/verification/gradual-verification"
---

# 점진적 검증 {#gradual-verification}

> 단일 프로그램이 검증 스펙트럼 전반에 걸칠 수 있습니다 — 프로토타입을 위한
> 런타임 검사, 일반 코드를 위한 정적 분석, 핵심 불변식을 위한 형식 증명,
> 그리고 커널을 위한 인증된 교차 검증 증명까지.

Verum의 검증은 **특정 백엔드에 종속되지 않고 의미론적(semantic)**입니다.
사용자가 얼마나 증명하기를 원하는지(*의도*)를 선택하면, 컴파일러가 그 기법
(*구현*)을 선택합니다. 덕분에 사용자 코드를 바꾸지 않고도 내장 솔버를
개선할 수 있으며, 단일 프로젝트 내에서 파일별로 전략을 혼합할 수 있습니다.

## 빠른 시작 {#quick-start}

일반 헬퍼에는 `@verify(static)`을 사용하고, 함수가 SMT를 통해 사후 조건(`ensures result >= 0`)을
증명해야 하는 곳에는 `@verify(formal)`을 함께 사용합니다:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## 시작 전략 선택하기 {#choosing-a-starting-strategy}

대부분의 프로젝트는 코드가 성숙해짐에 따라 사다리의 네 단계를 밟아 올라갑니다:

| 단계 | 속성 | 제공 기능 | 일반적 용도 |
|---|---|---|---|
| 1. 프로토타입 | `@verify(runtime)` | 동적 단언 검사, SMT 컴파일 오버헤드 없음 | 탐색적 스크립트 및 스파이크 브랜치 |
| 2. 일반 코드 | `@verify(static)` | 타입 검사, CBGR 분석 및 빠른 구조적 검사 | 애플리케이션 로직의 기본값 |
| 3. 핵심 불변식 | `@verify(formal)` | 역량 라우팅 기반 `requires`/`ensures` 및 정제 타입의 SMT 증명 | 도메인 불변식, 파서, 상태 머신 |
| 4. 핵심 보증 | `@verify(thorough)` / `reliable` / `certified` | 포트폴리오 솔버 경쟁, 교차 솔버 합의 및 커널 재검사 인증서 | 암호화 프리미티브, 할당자, 안전 커널 |

## 2계층 아키텍처 {#two-layer-architecture}

Verum에서 검증 의도는 **서로 다른 두 계층**을 통과합니다. 두 계층을 모두
이해하면, 단순히 컴파일만 되는 애노테이션을 작성하는 것과 원하는 경로로
의무를 정확히 전달하는 애노테이션을 작성하는 것의 차이를 알 수 있습니다.

### 계층 1 — 컴파일 타임 기울기 (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

*파이프라인* 결정을 주도하는 거친 3방향 스위치 `Runtime | Static | Proof`입니다.
즉, SMT 계층을 호출할지, 런타임 단언(assertion) 검사를 방출할지, 증명
인증서를 생성할지를 결정합니다. `verum_verification::level`에 정의되어
있습니다.

### 계층 2 — 운영 전략 (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

*솔버 및 검증* 결정을 주도하는 13개 전략의 의무별 열거형
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`입니다.
어떤 백엔드를 사용할지, 타임아웃을 얼마나 공격적으로 설정할지, 포트폴리오
경쟁을 수행할지, 교차 검증을 요구할지, 운영 일관성을 강제할지, 또는 목표를
합성(synthesis) 문제로 다룰지를 결정합니다. `verum_smt::verify_strategy`에
정의되어 있으며, 전략 인식 스위처(switcher) 헬퍼는
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`에 있습니다.

사용자가 작성하는 모든 `@verify(strategy)` 애트리뷰트는 *두 계층 모두*에
투영됩니다 — 거친 기울기(gradient)는 파이프라인을 제어하고, 세부 전략은
솔버를 제어합니다.

## 13가지 전략 {#the-thirteen-strategies}

문법 생성 규칙 `verify_strategy`([문법 레퍼런스 — 함수](../reference/grammar-ebnf.md#2-5-functions) 참조)는
9개의 핵심 전략, 3개의 *일관성(coherence)* 전략, 1개의 *복잡도 타입(complexity-typed)*
전략을 포함하여 13개의 표준 키워드를 허용합니다. 각 전략은 **구별되는**
운영 동작을 가집니다(`proof`를 `formal`로, 또는 `reliable`을 `thorough`로
축약하는 별칭 병합은 없습니다).

| 전략                | ν-서수         | 기울기   | 동작 내용 | 사용 시기 |
|---------------------|:--------------:|----------|-----------|-----------|
| `runtime`           | 0              | Runtime  | 런타임 단언 검사만 수행; SMT 미사용 | 프로토타이핑, 개발 빌드 |
| `static`            | 1              | Static   | 정적 타입 수준 검증; 빠른 경로에서 솔버 호출 없음 | 기본 빠른 경로 |
| `fast`              | 2              | Proof    | 0.3× 타임아웃의 역량 라우터; unknown이 빌드를 차단하지 않음 | 반복적 개발 |
| `complexity_typed`  | 3              | Proof    | 유계 산술 검증(V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); 다항 시간; CI 예산 ≤ 30초 | 암호화 프로토콜, 실시간, 임베디드 |
| `formal`            | ω              | Proof    | 전체 SMT 검증, 역량 라우터가 백엔드 선택 | 권장 프로덕션 기본값 |
| `proof`             | ω + 1          | Proof    | 사용자 제공 전술(tactic) 블록; 커널이 재검사. SMT보다 우선하며 귀납법 허용. | 정리, 기초 보조정리 |
| `thorough`          | ω · 2          | Proof    | 2× 타임아웃의 포트폴리오 경쟁 — 최초 성공 채택; `decreases` / `invariant` / `frame` 필수 | 어려운 의무 |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + 두 솔버 어댑터가 모두 UNSAT을 반환해야 함; 불일치 시 UNKNOWN | 핵심 코드, 보안 감사 |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + 교차 검증 및 커널 형성 검사(네이티브 인증서는 `.vproof` / `verum-native/1` 사용) | 보안 핵심 코드, 교차 검증 감사 |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-인증서 + 기호적 ε-주장; `\|P\|·\|φ\|`에 대해 다항식; CI ≤ 60초 | 약한 일관성; 프로덕션 폴백 |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-인증서 + 런타임 ε-모니터; 트레이스 유계; CI ≤ 5분 | 하이브리드 일관성; 런타임 모니터링 |
| `coherent`          | ω · 2 + 5      | Proof    | 108.T-브리지를 통한 α/ε 양방향 검사; 단일 지수 시간; CI ≤ 30분 | 완전한 운영 일관성이 필요한 안전 핵심 코드 |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | 목표를 합성 문제로 처리; 역량 라우터가 합성 가능 어댑터(SyGuS 기반)로 디스패치 | 프로그램 합성, 홀 채우기, 불변식 생성 |

**엄격한 단조성.** ν-서수는 사다리가 엄격하게 단조롭도록 고정되어 있습니다.

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**일관성 삼중항.** `coherent_*` 계열은 정리 18.T1(운영 일관성)을 구현합니다.
속성 `φ`를 가진 프로그램 `P`에 대해 엄격한 `coherent` 전략은 정적
α-인증서와 쌍대 `T_108(φ)`에 대한 런타임 ε-모니터를 **모두** 검증하며,
어느 한쪽이 실패하거나 서로 불일치할 때만 판정을 거부합니다. 다항식 /
트레이스 유계 변형은 실용적인 폴백을 제공합니다. 표준 라이브러리 캐리어
타입과 의미론은 [운영 일관성](./coherence.md)을 참조하십시오.

**`complexity_typed` 전략.** 목표를 유계 산술 계층(`core.math.frameworks.bounded_arithmetic`에
따른 V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0)으로 라우팅합니다. 검증은
해당 시스템의 복잡도 클래스에 따라 *다항 시간*에 수행되며, 약한 AFN-T 결과(정리
137.T)는 약한 계층 내부에서 L_Abs가 실현될 수 없음을 보장합니다. 즉, 유계
산술 검증은 전체 산술 검증보다 엄격히 약하지만 예측 가능하고 다루기 쉬운
성능 예산을 제공합니다.

Diakrisis ν-불변량은 가산 서수(countable ordinals) 수준에 존재합니다. Verum의
`verum_smt::verify_strategy::NuOrdinal` 열거형은 CI 검사가 전략별 고유 순위를
단언할 수 있도록 13개 계층을 정확하게 인코딩합니다. 정리 수준 좌표에 사용되는
전체 칸토어 정규형(Cantor-normal-form) 인코딩은
[MSFS 좌표 페이지](msfs-coord.md#2-the-ordinal-type)를 참조하십시오.

**`synthesize` 직교성.** `synthesize`는 선형 사다리에 대해 *양상적으로 직교(modally orthogonal)*합니다.
Bool 판정 대신 `(GoalShape, WitnessShape)` 쌍을 반환하므로, 그 ν는 고정 값이
아니라 **상한(upper bound)**입니다. 성공적인 합성은 증인 전략의 ν로 붕괴합니다
(MSFS 정리 4.4 기준).

`proof`가 `--mode`를 전달하지 않을 때 `verum verify`가 선택하는 전략이며,
인자 없는 `@verify`는 기본적으로 `formal`(전체 SMT 해소)로 동작합니다.

### 디스패치 위치 {#where-the-dispatch-lives}

컴파일러가 함수에서 `@verify(thorough)`를 만나면 다음 연쇄가 실행됩니다.

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (구조화된 `ast_assertions`가 제공될 때
   `verum_verification::ladder_dispatch::dispatch_via_smt_solver`에 의해 호출되며,
   프로덕션 컴파일러 검증 단계는 아직 `SmtBackendSwitcher`를 직접 생성하지
   않습니다)가 일시적으로 `BackendChoice::Portfolio`로 전환하고, 가능한 모든
   백엔드를 병렬로 실행하며, 첫 번째 성공을 채택한 뒤 호출자의 백엔드를 복원합니다.

`certified`는 추가로 포트폴리오 실행을
`verum_smt::portfolio_executor::solve_cross_validate`와 결합하여 두 개의 직교
검증 기법을 실행하고, 두 기법이 불일치하면 하드 오류(hard error)를 발생시킵니다
— 솔버 버그나 인코딩 불일치를 승인된 정리로 조용히 편입하는 대신 해당 지점에서
포착합니다.

### 프로젝트 수준 매핑 {#project-level-mapping}

대응하는 프로젝트 수준 설정과 모듈별 재정의는 아래 `[verify]` /
`[verify.modules."..."]` 스키마를 참조하십시오.

## 전략 요청하기 {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

대응하는 CLI 호출(`compare`, `cubical`, `dependent` CLI 드라이버 모드 포함)은
다음과 같습니다.

```bash
verum verify --mode runtime      # 런타임 단언만 수행
verum verify --mode proof        # 전체 SMT (기본값)
verum verify --mode thorough     # 포트폴리오 경쟁 + 종료성/불변식 필수
verum verify --mode certified    # 교차 검증 + 커널 재검사된 인증서
verum verify --mode compare      # 런타임 + 증명을 나란히 비교
verum verify --mode cubical      # 큐비컬 전술 중심 증명
verum verify --mode dependent    # 의존 타입 중심 증명
```

프로젝트 수준에서는 `verum.toml`의 `[verify]` 섹션에 기본값을 설정합니다
(참고: 모듈별 `[verify.modules."..."]` 재정의는 매니페스트 스키마에서 향후 확장용 키로 파싱되며 아직 검증 디스패치에는 연결되어 있지 않습니다):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # .verum/state/smt-stats.json 기록
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

전략별 타임아웃 배수가 적용됩니다: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

## 각 전략의 실제 동작 {#what-each-strategy-actually-does}

### `runtime` {#runtime}

정제(refinement)는 `assert` 호출이 됩니다. `ensures` 절은 반환 후(post-return)
검사가 됩니다. 실패 시 현재 태스크가 패닉합니다. 빠른 반복 개발에 유용합니다.

### `static` {#static}

- **데이터플로우**: 제어 흐름에 따라 타입을 좁힙니다. `if x > 0 { ... }`는
  분기 내부에서 `x`를 강화합니다.
- **CBGR(권한 기반 세대 참조)**: 세대 검사 생략, 이스케이프 분석, 참조 티어
  승격(**[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals#compile-time-analysis-suite)**에 문서화됨).
- **정제 타이핑**: 술어를 서브타이핑 규칙으로 검사하며, 빠른 경로에서는 솔버
  호출이 없습니다.

### `formal` {#formal}

정제나 계약을 구문적으로 해소할 수 없는 경우, 컴파일러는 이를 SMT-LIB으로
번역하고 **역량 라우터(capability router)**를 통해 디스패치합니다
(**[SMT 라우팅](/ko/docs/verification/smt-routing)** 참조). 라우터는 의무의
이론 조합에 따라 어댑터를 선택합니다.

결과는 SMT-LIB 지문(fingerprint)을 키로 캐시되므로, 함수나 그 의존성이 변경될
때까지 증명이 유효하게 유지됩니다. 컴파일 시간은 *새로운* 의무 수에 선형으로
비례합니다.

### `proof` {#proof}

증명 커널이 검사하는 명시적 사용자 제공 `proof { … }` / `proof by …`
전술 블록을 사용하며, 순수 자동화 SMT 해소를 넘어 귀납법과 구조화된
단계를 지원합니다.

### `fast` {#fast}

`formal`과 유사하지만 솔버 타임아웃이 기본값의 30%로 줄어들며, 비자명한 전략
(포트폴리오, 증명 추출)은 건너뜁니다. 수백 밀리초 이상 걸리는 목표는 빌드를
차단하는 대신 "unknown"으로 반환됩니다.

### `thorough` {#thorough}

직접 SMT, 한정자(quantifier) 힌트가 포함된 SMT, 증명 탐색, 합동 폐포(congruence closure) 등
사용 가능한 전략들을 병렬로 경쟁시켜 가장 먼저 성공한 결과를 채택하며,
필수 `decreases`, `invariant`, `frame` 명세를 강제합니다.
타임아웃은 기본값의 2×입니다.

### `reliable` {#reliable}

`thorough`를 실행하고 독립적인 솔버 어댑터들이 `unsat`에 합의할 것을
요구합니다. 백엔드 간의 불일치는 한쪽을 조용히 수락하는 대신 `unknown`이
됩니다.

### `certified` {#certified}

직교 검증 기법(`solve_cross_validate`)을 통한 교차 검증 및 커널 형성
검사와 함께 `reliable`을 실행합니다. 두 파이프라인 간 불일치는 즉시 빌드
오류를 발생시킵니다. 닫힌 네이티브 증명 항은 `verum check-proof`(`.vproof`)와
이식 가능한 `verum-native/1` 검사기를 통해 검사됩니다. 참고로 `verum export`는
`typed-ir`과 `owl2-fs`를 지원하며, 외부 증명 보조기 형식(Lean, Coq, Agda,
Dedukti, Metamath)은 출력을 작성하기 전에 종료 코드 `106`으로 거부합니다 —
[증명 내보내기](./proof-export.md)를 참조하십시오.

### `synthesize` {#synthesize}

목표를 *합성 문제*로 취급합니다. 즉, 명세가 주어졌을 때 이를 만족하는 항
(함수 본문, 증인, 전술)을 생성합니다. 증명 의무를 채우거나 계약에 맞춰
코드 스텁을 작성할 때 유용합니다.

## 증명 의무 {#proof-obligations}

컴파일러가 의무를 구문적으로 해소할 수 없으면 다음과 같은 형태의 의무를
생성합니다.

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

이 의무는 역량 라우터를 통해 디스패치되어, 선택된 전략에 따라 단일 어댑터,
포트폴리오 실행기 또는 전술 평가기로 전달됩니다.

## 텔레메트리 및 통계 {#telemetry-and-stats}

텔레메트리는 `[verify] enable_telemetry`를 통해 옵트아웃할 수 있습니다.
검증이 수행된 빌드 이후 다음을 실행할 수 있습니다.

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # 기계 판독 가능 형식
$ verum smt-stats --reset       # 출력 후 초기화
```

`[verify] persist_stats = true`(기본값)인 경우 통계는
`.verum/state/smt-stats.json`에 유지됩니다.

## 프레임워크 공리 — 신뢰 경계 가시화 {#framework-axioms-making-trusted-boundaries-visible}

모든 정리를 제1원리부터 다시 증명할 수 있는 것도 아니고, 그래야만 하는 것도
아닙니다. 일부 결과는 나머지 수학 영역에서 유래합니다. Lurie의 Higher Topos
Theory, Schreiber의 Differential Cohesion, Connes의 재구성 정리, 단조 양자
계량에 대한 Petz 분류, Arnold–Mather 파국 정규형, Baez–Dolan 삼범주 일관성
등이 그 예입니다. Verum에서는 경계를 완전히 명시적으로 유지하면서 이러한
결과를 공리로 *가정(postulate)*할 수 있습니다.

### 프레임워크 공리 선언하기 {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")`은 타입이 지정된 애트리뷰트입니다.
식별자는 짧은 기계 판독 가능 프레임워크 이름(관례상 `core/math/frameworks/<name>.vr`
파일과 일치)이며, 인용은 가정되는 구체적 결과에 대한 자유 형식의 사람 판독 가능
참조입니다.

### 신뢰 경계 나열하기 {#enumerating-the-trusted-boundary}

증명 코퍼스를 승인하기 전에 모든 외부 검토자는 그 코퍼스가 의존하는 정확한
신뢰 결과 집합을 확인하고자 합니다. Verum은 요청 시 해당 집합을 출력합니다.

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

잘못된 형식의 `@framework(...)` 애트리뷰트(잘못된 인자 형태)가 있으면 명령이
0이 아닌 종료 코드로 종료되므로 CI에서 "숨겨진 공리 없음" 게이트를 적용할 수
있습니다.

### 계층화된 정리 태그 {#stratified-theorem-tags}

엄밀(rigorous), 프레임워크 조건부(framework-conditional), 계층화된(stratified)
정리를 구분하는 코퍼스(Unitary Holonomic Monism 형식화가 대표적인 예입니다)에서는
각 공리의 사유를 `@framework` 줄에 표시하고, `verum audit --framework-axioms`의
출력을 표준 감사 추적(audit trail)으로 사용하는 것이 관례입니다. 모든 정리의
신뢰 기반을 간단한 파일 grep만으로 즉시 확인할 수 있습니다.

## 신뢰 커널 — `verum_kernel` {#the-trusted-kernel-verumkernel}

위에서 설명한 모든 증명 장치(`verum_types`의 정교화, `verum_verification`의
전술, `verum_smt`의 SMT 디스패치, 큐비컬 NbE, 프레임워크 공리 레지스트리)는
**명시적 타입 계산(explicit typed calculus)**으로 증명 항을 생성합니다.
단일 검토자 / 단일 세션 감사 예산 기준을 따르는 별도의 크레이트인
`verum_kernel`이 **유일한 신뢰 검사기**입니다. 커널이 항을 수락하면 정리가
증명된 것으로 간주되며, 거부하면 어떤 후속 패스도 이를 구제할 수 없습니다.

커널은 세 가지 진입점을 노출합니다.

| 진입점              | 역할 |
|---------------------|------|
| `infer`             | `CoreTerm`과 공리 레지스트리를 받아 항의 추론된 타입 또는 타입 지정 `KernelError`를 반환합니다. |
| `verify_full`       | `CoreTerm`과 *기대(expected)* 타입을 받아 `infer`가 기대 타입과 일치하는지 확인합니다. |
| `replay_smt_cert`   | `SmtCertificate` 엔벨로프(스키마 버전, 알려진 백엔드, 비어 있지 않은 추적, 규칙 태그, 의무 해시)를 검증한 다음, 불투명한 솔버 추적이 커널에서 독립적으로 재구성되거나 신뢰되지 않으므로 `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다. (`replay_smt_cert_with_obligation`은 `replay_smt_cert` 호출 전에 기대 의무 해시를 추가로 검증합니다.) |

각 진입점은 타이핑 컨텍스트와 공리 레지스트리를 읽기 전용 입력으로 받습니다.

이 경계에서 두 가지 특성이 직접 도출됩니다.

1. **SMT 인증서는 커널에 의해 신뢰되지 않습니다.** `replay_smt_cert`는
   엔벨로프 검사 후 불투명한 솔버 추적을 `Err(KernelError.UnsupportedSmtCertificate)`로
   무조건 거부하므로, SMT 결과가 커널 검사된 증명 항으로 조용히 전환될 수
   없습니다. SMT만으로 해소된 의무(`fast`, `formal`, `thorough`, `reliable`,
   및 SMT 기반 `certified` 검사)는 SMT 솔버와 번역 파이프라인에 대한 신뢰를
   유지하며, 독립적인 커널 승인을 위해서는 `infer`와 `verify_full`을 통해
   검사된 닫힌 네이티브 증명 항(`.vproof` / `verum-native/1`)이 필요합니다.

2. **전술은 TCB 밖에 있습니다.** `CoreTerm`을 구성하는 모든 전술은
   타입 검사를 위해 해당 항을 커널에 제출합니다. 버그가 있는 전술은 빌드를
   실패하거나 잘못된 타입의 항을 만들 수는 있어도, `verum_kernel`이
   잘못된 타입의 유도를 수락하도록 속일 수는 없습니다.

따라서 네이티브 증명 항 검증을 위한 명시적 신뢰 컴퓨팅 기반은 다음과 같습니다.

- 호스트 컴파일러와 그 링크된 의존성(불가피함),
- `verum_kernel::{check, infer, verify_full}` 루프와 그 하위 루틴
  (`substitute`, `structural_eq`, 우주 규칙),
- `AxiomRegistry::register`를 통해 등록된 공리(각각 `FrameworkId` 출처 포함).

네이티브 `CoreTerm` 대신 SMT로 해소된 의무의 경우, SMT 솔버 백엔드와
`verum_smt::translate` 번역 패스가 해당 의무에 대한 신뢰 경계의 일부가
됩니다. 전체 신뢰 경계 내역은
[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)을 참조하십시오.

## 사다리 올라가기 {#moving-up-the-ladder}

일괄 전환(flag-day)은 필요하지 않으며, 함수는 독립적으로 승급합니다.

1. `@verify(runtime)`에서 작성합니다.
2. 불변식을 애노테이션으로 추가하면 컴파일러가 `@verify(static)`에서 증명한
   내용을 보고합니다.
3. 중요한 불변식에 대해 `ensures` / 정제 타입을 채우고 `@verify(formal)`을
   추가합니다.
4. 증명하기 어려운 불변식은 `@verify(thorough)` 또는 `@verify(reliable)`로 상향합니다.
5. 가장 중요한 0.01% 코드에는 교차 검증된 검사를 위해 `@verify(certified)`를 사용하고, `verum check-proof`로 닫힌 네이티브 증명 항을 재검사하며, `verum audit`으로 가정을 감사하십시오.

## `core.verify` 표준 라이브러리 표면 {#the-core-verify-stdlib-surface}

자체 검증 태세(posture)를 추론해야 하는 라이브러리 코드는 `core.verify`
아래에 노출된 내부 정책 타입의 사용자 대면 미러를 사용합니다.

| 모듈                        | 표면                                                                                      |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` 전략](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` 정책 디스패치 |
| `core.verify.certificate`   | `CertificateSummary`(`verum_kernel::SmtCertificate` 엔벨로프 필드의 읽기 전용 뷰) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert` 프로토콜, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert`, 및 `verify_alpha_epsilon_correspondence`([운영 일관성](./coherence.md) 참조) |

`core.verify` 아래의 메타이론적 검증 모듈들(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness`)은 `core.verify.*` 우산 모듈에서 재내보내기되지 않고 정규화된 경로로 마운트됩니다.

컴파일러가 적용하는 것과 동일한 "증명 또는 폴백(prove or fall-back)"
의미론을 원하는 호출자는 `evaluate_attempt(level, attempt) -> outcome`을
거칩니다. 결과 표는 다음과 같습니다.

| 수준    | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`   | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| `Fast` 및 일관성 모드를 포함한 기타 모든 전략 | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

소스 API와 컴파일러는 모든 전략에 대해 이 정책을 사용합니다.
`allows_runtime_fallback`은 `Runtime`과 `Static`에 대해서만 true이며,
서수 순위만으로는 폴백 여부가 결정되지 않습니다. `Failed(r)`은 그 사유를
보존하는 반면 `Unattempted`는 시도 누락 진단을 생성합니다.
`evaluate_attempt` 호출은 전달된 결과를 결과값(outcome)으로 매핑할 뿐,
솔버를 실행하거나 증명을 확립하지는 않습니다.

실제 인증서 생성은 커널 측에 남아 있습니다. `CertificateSummary`는 검사 전용
뷰이므로 사용자 코드가 트레이스 바이트를 위조할 수 없습니다. 엔벨로프는
`schema_version` 필드와 진단 컨텍스트를 위한 자유 형식의 `metadata` 키-값
목록을 포함하며, `validate_schema`는 커널의 현재 `CERTIFICATE_SCHEMA_VERSION`을
초과하는 버전을 가진 인증서를 거부합니다.

## 참고 항목 {#see-also}

- **[정제 반영](/ko/docs/verification/refinement-reflection)**
  — 반영된 술어를 솔버에서 사용할 수 있게 만드는 방법.
- **[SMT 라우팅](/ko/docs/verification/smt-routing)** — 역량 라우터가
  사용 가능한 SMT 백엔드 중 하나를 선택하는 방법.
- **[계약](/ko/docs/verification/contracts)** — `requires`, `ensures`,
  `invariant`.
- **[증명](/ko/docs/verification/proofs)** — 전술 DSL.
- **[큐비컬 및 HoTT](/ko/docs/verification/cubical-hott)** — 고차
  등식 추론.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml#verify-formal-verification)**
  — 전체 `[verify]` 스키마.
- **[아키텍처 → 검증 파이프라인](/ko/docs/architecture/verification-pipeline)**
  — 솔버 측 내부 구조.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/verification-pipeline#trusted-kernel)**
  — 이름 기반 및 이식 가능 검사 경로, 신뢰 경계, 현재 적용 범위의 한계.
