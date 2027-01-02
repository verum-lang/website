---
sidebar_position: 8
title: 테스트
description: "Verum 문서: 테스트."
locale: "ko"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/ko/docs/tooling/testing"
---

# Verum에서의 테스트 {#testing-in-verum}

Verum의 테스트 인터페이스는 `verum` 바이너리에 내장되어 있습니다. 별도의
테스트 러너를 설치하거나 부트스트랩용 구성 파일을 작성할 필요가 없으며,
`cargo test`와 `nextest`, `proptest`, `insta`, `criterion`, `tap-junit`처럼
도구를 나누어 쓸 필요도 없습니다. 프로덕션 코드베이스에 필요한 모든 유형의
테스트를 단 하나의 명령으로 실행할 수 있습니다.

이 페이지의 모든 예제는 `verum test` 및 `verum bench`에서 지원하는 표준
어트리뷰트, 표준 라이브러리 단언문, CLI 플래그를 사용합니다. 각 섹션에서는
해당 주제에 대한 심화 레퍼런스로 연결되는 링크를 제공합니다.

```bash
verum test                    # run every @test, @property, @test_case
verum test --interp           # same, but through the Tier-0 interpreter
verum test --list             # don't run, just print what was discovered
verum test --format junit     # emit JUnit XML for CI
verum bench                   # run every @bench with time-budget sampling
```

## 빠른 시작 {#quick-start}

테스트 케이스를 `@test`로 구성하기 전에 Verum의 내장 `assert_eq` 및
`assert_ne` 함수(`!` 매크로 접미사 없음)로 경계 동작을 확인하세요:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## 테스트 또는 검증 방식 선택하기 {#choosing-a-testing-style}

| 메커니즘 | 범위 | 사용 시점 |
|---|---|---|
| `@test` | 구체적 예제 / 회귀 테스트 | `tests/` 아래의 특정 시나리오, 엣지 케이스, 통합 흐름 |
| `@test_case(...)` | 매개변수화 테이블 | 선별된 입력/출력 행에 대해 하나의 단언문 본문을 반복 실행 |
| `@property` | 무작위 입력 (기본 `256`회 + 축소) | 넓은 입력 도메인에 걸친 대수 법칙, 왕복 변환, 불변식 |
| `@bench` | 시간 예산 기반 통계 샘플링 | `verum bench`를 통한 성능 추적 및 기준선 비교 |
| `verum verify` | 전수 SMT 증명 | *모든* 입력에 대한 수학적 보장 (`requires`, `ensures`, 정제 타입) |

## 탐색 {#discovery}

패키지 이름이 `core`이고 `mod.vr` 파일이 있는 `core/` 디렉터리에 있을 때만 `../core-tests/`도 검색합니다.

`verum test`는 `tests/*.vr`와 `core-tests/*.vr` 경로를 재귀적으로 탐색하여 다음 항목을 수집합니다:

| 어트리뷰트 | 수집 결과 |
|-----------|----------|
| `@test fn f() { … }` | 이름이 `modulename::f`인 단일 테스트 항목 |
| `@property fn f(args…) { … }` | **속성 기반(property-based)** 단일 테스트 항목 — 하네스가 무작위 입력을 공급하고 실패 시 축소(shrink)합니다 |
| 하나의 함수에 달린 `@test_case(args…)` | N개의 항목(`modulename::f[0]`, `modulename::f[1]`, …) |
| `@ignore` / `@ignored` | 항목이 등록되지만 기본적으로 건너뜁니다 |
| 전체 파일 테스트(파일에 `fn main()`이 있고 `@test`, `@test_case`, `@property`가 없는 경우) | 파일 이름을 딴 단일 항목 |

`tests/` 아래의 픽스처에 자체 `Verum.toml` 또는 `verum.toml`을 가진 패키지가
포함되어 있는 경우, 탐색기는 해당 패키지의 `target/` 빌드 디렉터리를 건너뜁니다.
`tests/`에 패키지 매니페스트가 없을 때는 일반 테스트 소스에 `tests/target/`을
계속 사용할 수 있습니다.

러너는 테스트 목록을 출력하거나 실행하기 전에 각 파일을 파싱하고 `@cfg`를
평가합니다. 테스트 모드에서는 `@cfg(test)`가 활성화됩니다. 매니페스트의
`[features].default` 목록은 활성화된 기능을 제공합니다. 비활성화된 테스트는
같은 파일에 헬퍼 `main`이 정의되어 있더라도 항목을 남기지 않습니다. 모든
테스트가 비활성화되면 JSON 스위트와 요약은 0개의 테스트를 보고합니다.

인터프리터는 각 테스트 파일을 개별적으로 컴파일합니다. `tests/` 또는
`core-tests/` 아래의 두 파일은 각각 같은 이름의 `main`과 비공개 헬퍼를
정의할 수 있습니다. 패키지 루트에서 스크립트를 실행해도 이러한 테스트
디렉터리를 애플리케이션 모듈로 로드하지는 않습니다. 반면 `src/tests/`와
같은 디렉터리는 여전히 애플리케이션에 속합니다.

테스트와 공유하는 선언은 `src/lib.vr`을 사용하십시오. 소스 진입점으로
`src/main.vr`만 있는 패키지에서 자체 `main`을 정의하는 테스트 파일은
애플리케이션 진입점과 독립적으로 실행됩니다. `main`이 없는 테스트 파일은
애플리케이션 진입점의 선언을 사용할 수 있습니다.

구문 오류나 잘못된 `@cfg` 조건이 있으면 탐색이 중단됩니다. 오류 메시지는
러너가 파싱한 파일의 줄과 열을 가리킵니다. 본문이 누락되었거나 모호한 경우
테스트가 실행될 때 컴파일 오류가 발생합니다. 다른 모듈에 같은 이름의 함수가
정의되어 있더라도 인터프리터는 해당 소스 파일에서 선택된 선언을 검사합니다.

활성 테스트 목록을 확인하려면 다음 명령 중 하나를 실행하십시오.

```bash
verum test --list
verum test --list --format json     # machine-readable
```

## 실행 티어 {#execution-tiers}

`verum run`과 마찬가지로 테스트 러너는 VBC(Verum 바이트코드) 인터프리터와
AOT 컴파일된 네이티브 바이너리 중 하나를 구동할 수 있습니다. 통과하는
테스트에서는 두 티어가 동일하게 동작하며, 차이는 실패 모드 보고 방식과
성능에 있습니다:

|  | 인터프리터 (`--interp`) | AOT (`--aot`, 기본값) |
|--|------------------------|----------------------|
| 테스트 실행 방식 | 검사된 소스 컴파일 → VBC | 파일 컴파일 → 네이티브 바이너리 → 프로세스 생성 |
| 패닉 보고 | Verum `Panic` 열거형, 전체 인터프리터 진단 정보 | 종료 코드 + 캡처된 stdout/stderr |
| `@property` | 지원됨 (PBT를 지원하는 유일한 티어 — 반복별 인자 주입에 프로세스 내 Value 구성이 필요함) | 자동으로 인터프리터로 다운그레이드됨 |
| 커버리지 (`--coverage`) | 해당 없음 | 함수별 진입 카운터 계측 (인메모리 전용; 디스크 프로파일 내보내기 없음) |
| 일반적 용도 | 빠른 로컬 반복 작업, 간헐적 실패(flaky) 재현 | CI, 릴리스 검증 |

`--interp` — 테스트 파일을 여러 개 선택하면 일반적으로 Verum은 파일마다 별도의 프로세스를 시작합니다.

`--interp`와 `--aot` 모두 `verum` 바이너리에 내장된 사전 컴파일 표준 라이브러리
아카이브(`runtime.vbca` 및 `runtime.core_metadata`)를 기반으로 직접 실행되므로,
독립 실행형 SDK 바이너리는 인접한 `core/` 소스 디렉터리 없이도 테스트를
수행할 수 있습니다.

같은 상태 디렉터리를 사용하는 `--interp` 및 `--aot` 실행은 작업 슬롯 두 개를 공유합니다. 테스트 모음을 순차적으로 실행하려면 `--test-threads 1`을 지정합니다. 슬롯을 요청할 때마다 최대 120초 동안 기다립니다. 잠금 파일의 기본 위치는 `~/.verum/state/test-workers`입니다. 상태 디렉터리를 변경하려면 `VERUM_STATE_DIR`에 절대 경로를 지정합니다.

`verum test --interp`는 선택된 테스트 파일, cog 루트(존재할 경우 `src/lib.vr`
또는 `src/main.vr`), 그리고 이들이 임포트하는 형제 `src` 모듈을 타입 검사하고
컴파일합니다. 루트 함수는 시그니처에서 형제 타입을 사용하거나, 형제 함수를
호출하거나, `@const`로 계산된 값을 반환할 수 있습니다. 타입 불일치는
테스트가 한 번도 호출하지 않는 형제 함수에 있더라도 문제가 발생한 줄을
가리킵니다. 잘못된 루트 역시 실행 전에 테스트를 중단시킵니다. `--ignored` 또는
`--include-ignored`로 선택된 무시 대상 테스트도 동일한 검사를 거칩니다.

CLI 플래그는 `verum run`과 동일합니다:

```bash
verum test --interp                  # Tier 0
verum test --aot                     # Tier 1 (default)
verum test --tier interpret          # long form, same as --interp
```

`verum.toml`에 기본값을 고정할 수도 있습니다:

```toml
[codegen]
tier = "interpret"     # project-wide preferred tier

[test]
parallel = true        # run active tests on a rayon pool
timeout_secs = 30      # kill tests that outrun this
deny_warnings = true   # compile with -D warnings
coverage = false
```

## 필터링 {#filtering}

`cargo test` / libtest의 모든 관용적 옵션을 지원합니다:

```bash
verum test --filter my_module        # substring match on name
verum test --filter foo --exact      # require full match
verum test --skip slow               # exclude by substring (repeatable)
verum test --include-ignored         # run @ignore'd entries too
verum test --ignored                 # run ONLY @ignore'd entries
```

## 출력 형식 — `verum test` {#output-formats}

플래그 하나로 출력 형식을 전환할 수 있습니다. 러너는 결과를 수집한 뒤
선택한 직렬화 형식으로 출력합니다. 형식은 두 그룹으로 제공됩니다:

**사람이 읽는 형식** (기본값 `pretty`, 대안 `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**기계가 읽는 형식** — 서두를 생략하고 파싱 가능한 단일 문서를 출력합니다:

| `--format …` | 소비자 |
|--------------|-------|
| `json` | `suite` 이벤트, 각 결과에 대한 명명된 `test` 이벤트, 최종 `summary` 이벤트로 구성된 줄바꿈 구분(newline-delimited) JSON. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | YAML 오류 블록이 포함된 TAP v13 — 전통적 CI 메타 러너, Perl 도구 체인, `prove` 및 대부분의 엔터프라이즈 대시보드. |
| `sarif` | SARIF 2.1.0 — GitHub Code Scanning 업로드, Azure DevOps 보안 대시보드, 정적 분석 집계 파이프라인. |

실행된 테스트는 `outcome`과 `duration_ms`를 보고합니다. 컴파일이 거부된 경우
결과는 `compile-error`가 됩니다. `error` 필드에는 가능한 경우 소스 진단 코드와
메시지를 포함한 컴파일러의 거부 사유가 담깁니다. 충돌하는 호출 가능 선언(예:
테스트 파일이 `src/main.vr`에 이미 정의된 헬퍼를 재선언한 경우)에 대해서는
`--interp`와 `--aot` 모두 내부 함수 식별자를 노출하지 않고 `pretty` 및 `json`
출력 양쪽에 물리적 `file:line:column` 소스 위치를 함께 보고합니다.
캡처된 `stdout`과 `stderr`는 비어 있지 않을 때 출력에 포함됩니다. 격리된
AOT 실패에는 알려진 경우 테스트 프로세스의 `exit_code` 또는 Unix `signal`이
포함됩니다. 네이티브 테스트 상태를 생성하기 전에 실패한 워커는 자체 종료를
보고합니다.

예제(축약됨):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## 단언문 {#assertions}

`core.base.panic`에서 제공되며, 별도 절차 없이 자동으로 임포트됩니다:

```verum
// 핵심 단언문
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result 단언문
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// 레퍼런스 품질 테스트를 위해 추가된 단언문
assert_approx_eq(left, right, 1e-9);              // Float 비교 (위치 기반 허용 오차)
assert_between(value, lo, hi);                    // 양 끝 포함 범위
assert_is_sorted(&list);                          // 오름차순 정렬 확인
assert_contains(&list, &needle);                  // 원소 포함 여부
```

모든 단언문은 실패 시 일관된 접두사를 가진 메시지와 함께 패닉을 일으킵니다.
러너는 그 결과로 발생한 `InterpreterError.Panic` 또는 프로세스 종료 코드 1을
읽어 해당 테스트를 실패로 분류합니다.

:::caution{title="예상된 패닉을 단언하려면 catch_unwind를 사용하세요"}
패닉이 발생할 것으로 예상하는 테스트에서는 `assert_panics`를 호출하는 대신
`catch_unwind`를 직접 호출하십시오:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

클로저 본문은 구체적인 표현식 타입을 생성해야 합니다. 세미콜론으로 끝나는
블록(`|| { something_bad(); }`)은 제네릭 반환 타입을 바인딩하지 못하므로
`expected '_', found 'Unit'` 오류로 거부됩니다. 유닛을 반환하는 블록은
명시적인 `()`로 끝내십시오. 0으로 나누기 같은 런타임 트랩은 언와인딩(unwinding)
대신 중단(abort)되므로 `catch_unwind`가 이를 가로채지 못합니다.
:::

## 속성 기반 테스트 {#property-based-testing}

속성 테스트는 타입이 지정된 매개변수를 받습니다. 하네스는 매개변수 타입으로부터
생성기(generator)를 자동으로 합성하며(**정제 타입** 포함 — 따라서
`Int{ it > 0 && it < 1024 }`는 별도 설정 없이 범위 내에서 생성됩니다),
기본적으로 함수를 256회(`[test].proptest_cases = 256`) 실행하고 실패 시 최소 반례(counterexample)로 축소합니다.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

심층적인 설명은 전용 페이지를 참고하십시오: **[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing)**.

## 매개변수화 테스트 {#parametrised-tests}

각 `@test_case`는 한 행의 인자를 제공합니다. `@test`는 생략할 수 있습니다.
러너는 각 행마다 개별 결과를 보고하므로 실패한 단언문이 정확한 입력값을
식별합니다. 다음 예제는 네 개의 행을 정의합니다.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

파일을 `tests/prop_cases.vr`로 저장하면 `verum test --list`는
`prop_cases::add_table[0]`부터 `prop_cases::add_table[3]`까지를 포함합니다.

위치 매개변수마다 리터럴을 하나씩 제공하십시오. `@property` 테스트에는 별도의
함수를 사용하십시오.

- 정수 리터럴은 매개변수 타입과 명시적 접미사 모두에 맞아야 합니다. `Int`는
  부호 있는 64비트 정수입니다. `UInt64` 매개변수는 `9223372036854775808u64`를
  받을 수 있습니다. `Byte` 매개변수는 0부터 255까지의 값을 허용합니다.
- 부동소수점 리터럴은 유한한 값이어야 합니다. `Float32` 매개변수나 `f32`
  접미사는 단정밀도에서도 유한한 결과여야 합니다.
- `Bool`에는 `true` 또는 `false`를 사용하십시오. `Text` 매개변수는 양쪽
  따옴표를 제외한 문자열 내용을 받습니다. 헬퍼가 `&Text`를 필요로 하면
  `input: Text`로 받은 뒤 테스트 내부에서 헬퍼에 `&input`을 전달하십시오.

탐색 단계에서는 누락된 인자, 범위를 벗어난 리터럴, `1 + 2` 같은 표현식을
거부합니다. 무시된 행은 일반 실행에서 제외될 수 있습니다. 테스트 목록을
조회하거나, 정확한 이름으로 행을 요청하거나, `--ignored` 또는
`--include-ignored`로 선택할 때 러너가 인자를 검증합니다. 구문 오류는 여전히
탐색을 중단시킵니다.

두 실행 티어 모두 선택된 각 행에 대해 호출을 타입 검사합니다. 위에서 세 번째
행만 실행하려면 `verum test --exact --filter 'prop_cases::add_table[2]'`를
사용하십시오. 필터링은 러너가 생성하는 호출을 제한합니다. 테스트 파일의 활성
함수 본문에 있는 타입 오류는 여전히 컴파일을 막을 수 있습니다.

## 커버리지 {#coverage}

```bash
verum test --coverage
```

각 AOT 테스트 바이너리에 함수별 진입 카운터 배열(`__verum_coverage_counters`)을
계측하고 몇 개의 함수가 계측되었는지 출력합니다.

:::caution{title="인메모리 카운터 전용 (디스크 프로파일 내보내기 없음)"}
`--coverage`는 컴파일된 AOT 테스트 바이너리에서 모든 함수 진입 시 증가하는
내부 `__verum_coverage_counters` 카운터 배열을 생성하지만, 카운터는 프로세스
메모리에만 유지되며 디스크로 플러시되지 않습니다. 도구 체인은 `llvm-cov`용
`.profraw` 또는 `.profdata` 파일을 생성하지 않습니다.
:::

## 벤치마킹 {#benchmarking}

`verum bench`는 `verum test`와 대칭을 이룹니다. `src/`, `tests/`, `benches/`
아래의 `@bench` 함수를 탐색해 각각 컴파일한 뒤, Criterion의 시간 예산 기반
샘플링 규약으로 성능을 측정합니다.

```bash
verum bench                                            # defaults
verum bench --interp                                   # Tier 0
verum bench --filter hot_path                          # filter
verum bench --warm-up-time 0.5 --measurement-time 3.0  # trim budgets
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # regression diff
verum bench --format json | tee target/bench/latest.json
```

각 벤치마크는 다음 지표를 보고합니다:

- **중앙값(Median)**(대표 지표), **평균(mean)**, **표준편차(stddev)**, **최솟값(min)**, **MAD**(중앙값 절대 편차).
- 중앙값에 대한 **95 % 부트스트랩 신뢰구간(CI)**(1,000회 리샘플링) — 회귀가 실제 성능 저하인지 노이즈인지 판단할 수 있도록 `±X%` 형태로 출력됩니다.
- **Tukey 이상치 경계(outlier fences)**(1.5 × IQR 및 3 × IQR) — 조용히 버리지 않고 개수(`N/M` 이상치 대 표본 비율)로 보고합니다.

기준선(baseline)은 `target/bench/` 아래의 JSON 파일로 저장되며 전체 표본
벡터를 포함하므로 원하는 오프라인 분석을 자유롭게 수행할 수 있습니다.

회귀 탐지는 노이즈 임계값과 95 % 신뢰구간 중첩 여부를 모두 사용합니다.
대표 지표의 변화량이 임계값보다 작거나 신뢰구간이 겹치면 *noise*로 보고되며,
신뢰구간이 겹치지 않으면서 임계값을 초과하는 변화만 *slower* 또는 *faster*로
표시됩니다.

## 회귀 데이터베이스(PBT) {#regression-database-pbt}

`@property`가 실패하면 해당 실패를 일으킨 시드(seed)가
`target/test/pbt-regressions.json`에 저장됩니다. 이후 모든 실행은 새로운
시드를 뽑기 전에 **이 시드들을 먼저 리플레이**합니다. 이에 따라 두 가지
유용한 특성이 따릅니다:

1. **간헐적 실패(Flake)가 재현 가능한 고정 테스트가 됩니다.** 특정 시드에서
   발생한 백만 분의 일 확률의 실패라도 수정하기 전까지 테스트 스위트의 영구적인
   고정 항목으로 남습니다.
2. **수정 시 자동 정리(Auto-prune).** 리플레이된 시드가 이제 통과하면 해당
   시드가 포착했던 버그가 사라진 것이므로 데이터베이스에서 항목이 자동으로
   제거됩니다.

모든 실패는 한 줄짜리 리플레이 명령을 출력합니다:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

이 명령을 터미널에 복사해 붙여넣으면 git 히스토리를 뒤질 필요 없이 동일한
실패를 즉시 재현할 수 있습니다.

## 프로젝트 구성(`verum.toml`) {#project-configuration-verum-toml}

테스트 관련 설정 키는 다음과 같습니다:

```toml
[test]
parallel = true              # rayon thread pool for active tests
timeout_secs = 30            # 0 = no limit
deny_warnings = false        # -D warnings during per-test build
coverage = false             # always-on coverage for this project

[codegen]
tier = "aot"                 # default tier for run/test/bench
```

전체 매니페스트 스키마는 **[레퍼런스 → `verum.toml`](/ko/docs/reference/verum-toml)**을 참고하십시오.

## 기능 개요 {#capability-overview}

테스트 및 벤치마크 러너의 기능별 요약입니다:

| 기능 | 제공 내용 |
|-----|----------|
| `@test`, `@test_case`, `@property` | 단일, 매개변수화, 무작위 세 가지 테스트 형태를 단일 CLI로 구동 |
| 확장 단언문 | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains` 및 예상 패닉용 `catch_unwind` — 단순 *"assertion failed"* 대신 구조적 진단 출력 |
| 속성 러너 | Hedgehog 스타일 통합 축소(shrinking), 정제 타입 기반 생성기, 시드 기반 리플레이, 자동 정리 회귀 데이터베이스 |
| CI 통합 | JUnit XML, TAP v13, SARIF 2.1.0, NDJSON 출력 형식 — 모두 안정적인 스키마 제공 |
| 커버리지 | `verum test --coverage`로 AOT 테스트 바이너리에 함수별 진입 카운터 계측(인메모리 전용; 디스크 프로파일 내보내기 없음) |
| 벤치마크 하네스 | Criterion 스타일 시간 예산, 부트스트랩 95 % 신뢰구간(CI), Tukey 이상치 분류, 기준선 저장 / 로드 / 비교 |
