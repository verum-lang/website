---
sidebar_position: 7
title: 테스트 모범 사례
description: "Verum 문서: 테스트 모범 사례."
locale: "ko"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/ko/docs/guides/testing-best-practices"
---

# 테스트 모범 사례 {#testing-best-practices}

Verum에서 유지보수 가능하고 빠르며 *신뢰할 수 있는* 테스트 스위트를 작성하기 위한 종합 가이드입니다. 여기에 제시된 모든 권장 사항은 테스트 러너와 일치하며, 예제에 나오는 모든 속성, 단언문, CLI 플래그는 `verum test` 및 `verum bench`에서 지원됩니다.

:::tip{title="verum 테스트 러너 구현에 기반"}
아래에 나오는 모든 단언 호출, 속성, CLI 플래그는 `core/base/panic.vr`과 함께 `test.rs`, `property.rs`, `bench.rs`에 구현된 러너 동작에 대응합니다. 컨텍스트 기반 목(mock)은 사용자가 정의한 페이크(fake) 구현과 함께 표준 `provide` 바인딩을 사용합니다.
:::

명령어, 출력 형식, 회귀 DB 등 사용자 대상 인터페이스는 **[도구 → 테스트](/ko/docs/tooling/testing)** 및 **[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing)**를 참고하십시오. 이 문서는 이러한 기능을 *잘 활용하는 방법*을 다룹니다.

## 빠른 시작 {#quick-start}

Verum의 내장 `assert_eq` 및 `assert_ne` 함수를 사용하여 단위 검사를
결정적이고 테이블 주도(table-driven) 방식으로 작성합니다:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## 요약 {#tl-dr}

1. 함수가 타입이 지정된 입력을 받는다면 기본적으로 `@test` 대신 `@property`를 사용하십시오. 정제 타입 기반 생성기를 통해 추가 비용 없이 테스트 커버리지를 확보할 수 있습니다.
2. 테스트 경로당 하나의 단언만 두어, 테스트 하네스의 테스트별 보고가 어느 경로에서 실패했는지 명확히 알려 주도록 하십시오.
3. 느린 테스트는 주석 처리하지 말고 `@ignore("…")`로 표시해 두십시오. `--include-ignored`를 통해 언제든 실행 가능한 상태로 유지할 수 있습니다.
4. 테이블 주도 테스트에는 `@test_case`를 사용하고, 하나의 테스트 안에 `for` 루프를 넣는 방식은 지양하십시오. `[N]` 접미사가 정확한 실패 위치를 알려 줍니다.
5. 부동 소수점 비교에는 항상 `assert_approx_eq`를 사용하십시오. 예외는 없습니다.
6. `target/test/pbt-regressions.json`을 커밋하십시오. 일시적인 실패(flake)를 영구 회귀 케이스로 고정하여 CI가 같은 버그를 다시 막아 줍니다.
7. 기본 티어가 AOT인 데는 이유가 있습니다. 빠른 내부 루프 반복에는 `--interp`를, 사용자가 실제로 실행할 빌드 검증에는 `--aot`를 사용하십시오.
8. CI에서는 `--format junit`을 우선 사용하고, 사람이 직접 읽을 때는 pretty/terse 형식을 사용하십시오. JSON은 맞춤형 대시보드가 필요할 때 사용합니다.

## 명명, 레이아웃, 범위 {#naming-layout-scope}

### 파일 위치 {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # 프로덕션 코드
├── tests/
│   ├── arith.vr         # 응집력 있는 영역별로 .vr 파일 하나씩
│   ├── parser.vr
│   └── fixtures/        # 골든 파일, 스냅샷, JSON 픽스처
└── verum.toml
```

`verum test`는 `tests/*.vr`을 재귀적으로 탐색합니다. 각 파일은 독립적으로 파싱되고 컴파일됩니다. 파일의 기본 이름(basename)은 테스트 출력에서 모듈 레이블이 됩니다(`tests/arith.vr` → `arith::test_name`).

### 테스트 명명 {#naming-tests}

테스트 이름은 *테스트 러너에 내리는 명령*이 아니라 *시스템에 대한 진술*처럼 읽히도록 지으십시오.

```verum
// 좋은 예 — 하나의 주장으로 읽힘
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// 피해야 할 예 — 뻔한 내용만 되풀이함
@test fn test_list() { … }
@test fn check_thing() { … }
```

서로 관련된 주장들은 하나의 파일에 모으십시오. 관련 없는 테스트들 사이에 섞여 있는 테스트 이름은 나중에 찾기 어렵습니다.

### 파일당 하나의 관심사 {#one-concern-per-file}

`tests/parser.vr`이 서로 다른 관심사(예: 렉서 + 파서 + AST 비교)를 다루며 테스트 수가 약 20개를 넘어간다면 파일을 분리하십시오. 테스트 러너는 파일 단위로 컴파일하므로, 파일이 작을수록 수정 후 재실행 주기가 빨라집니다.

## 단언문 — 알맞은 단언 선택하기 {#assertions-pick-the-right-one}

| 상황 | 단언문 |
|------|--------|
| 불리언 술어 | `assert(cond, "msg")` |
| `Eq` 타입의 동등성 | `assert_eq(left, right)` |
| 부등성 | `assert_ne(a, b)` |
| 부동 소수점 비교 | `assert_approx_eq(a, b, tol)` |
| 범위 검사 | `assert_between(v, lo, hi)` |
| 오름차순 정렬 여부 | `assert_is_sorted(&xs)` |
| 원소 포함 여부 | `assert_contains(&xs, &needle)` |
| 패닉 발생 기대 | `catch_unwind(\|\| risky())` (`core.base.panic`에서 제공) |
| Optional/Result 성공 | `assert_some(opt)`, `assert_ok(res)` |
| Optional/Result 실패 | `assert_none`, `assert_err` |

`assert_eq` 또는 `assert_ne`의 세 번째 인수로 문자열 리터럴을 전달하면 해당 테스트에 특화된 실패 메시지를 표시할 수 있습니다.

### 부동 소수점 비교 — 절대 저지르지 말아야 할 버그 {#float-comparison-the-one-bug-to-never-write}

```verum
// 잘못된 코드. IEEE 754에서 0.1 + 0.2 != 0.3입니다. 실제 CPU에서 이 테스트는 실패합니다.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// 올바른 코드.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

기본 허용 오차는 `1e-9`이며, 연산에서 예상되는 오차 범위에 따라 테스트별로 좁히거나 넓혀 사용하십시오.

### 사용자 정의 메시지 — 실패 사실이 아니라 원인을 설명하기 {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// 노이즈 — 단언 매크로 자체가 이미 X != Y임을 알려 줍니다
assert_eq(a, b, "values not equal");

// 유용한 신호 — 왜 이런 일이 일어났는지 짐작할 수 있습니다
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs `@property` — 의사 결정 트리 {#test-vs-property-a-decision-tree}

```
함수가 PBT 생성기에 매핑되는 타입 매개변수를 받는가
(Bool, Int, 정제 Int, Float, Text, Maybe, Result, List, Ordering, 튜플)?
├── 예
│   ├── 성질이 "도메인 X의 모든 입력에 대해 P가 성립한다"인가?  →  @property
│   ├── 몇 가지 특정 사례만 다루는가?                           →  @test_case (매개변수화)
│   └── 직접 고른 단일 사례인가?                               →  @test
└── 아니오 (상태 변경, IO 위주, 비동기, PBT가 지원하지 않는 커스텀 타입)
    └── @test
```

**예제:**

```verum
// 모든 정수에 대한 주장 — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// 직접 고른 경계 사례 — @test_case는 스칼라 리터럴(Int, Float, Bool, Text)을 받음
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1이 Int.MIN으로 래핑됨
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// 상태 변경, 매개변수 없음 — 일반 @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## 속성 기반 테스트 — 축소(shrinking)를 고려한 설계 {#property-tests-designing-for-shrinking}

테스트 하네스는 모든 반례를 최소 크기로 축소(shrink)합니다. 유용한 축소 결과를 얻으려면 **더 작은 실패 입력도 여전히 유효하도록** 속성을 작성해야 합니다.

```verum
// 좋은 예 — 모든 Int가 유효한 입력이므로 자유롭게 축소됩니다.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// 나쁜 예 — 비어 있지 않은 리스트에서만 속성이 검사됩니다. 조기 반환 때문에
// 축소기(shrinker)가 xs를 []로 줄이지 못하므로, 실패 입력이 최소 실패 값이 아니라
// RNG가 처음 뽑은 임의 길이에 머무르게 됩니다.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// 좋은 예 — 별도의 첫 번째 원소와 꼬리 리스트로 비어 있지 않은 리스트를 구성하면
// 생성되는 모든 입력이 유효하며 `tail`이 `[]`까지 자유롭게 축소됩니다.
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

잘 모르겠다면 `verum test --filter your_prop`을 두 번 실행하고 회귀 DB의 시드를 확인하십시오. 반복된 실패가 항상 같은 최소값으로 축소된다면 속성이 올바르게 작성된 것입니다.

### `runs`와 `seed` 선택하기 {#picking-runs-and-seed}

```verum
// 기본값 — `[test].proptest_cases`(기본값 256)를 실행합니다.
@property fn fast(x: Int) { … }
```

케이스 수와 결정론적 재현 시드는 `verum.toml`(`[test].proptest_cases` 및 `[test].property_seed = "0x..."`)에서 설정하거나 CLI 재정의 옵션(`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`)으로 지정하십시오. (참고로 `@property(runs = ...)`나 `@property(seed = ...)` 같은 테스트별 이름 지정 인수는 현재 속성 인수 핸들러에서 파싱되지 않으며 런타임에 무시됩니다.)

## `@test_case` — 올바른 테이블 주도 테스트 {#testcase-table-driven-tests-done-right}

각 `@test_case` 호출은 하나의 `name[N]` 테스트를 생성합니다. 테스트 러너는 각 케이스를 독립적으로 보고하므로 실패 시 정확한 행을 바로 확인할 수 있습니다.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // 유니코드 — 바이트가 아니라 문자 수 계산
@test_case("a\u{0301}", 2)      // 조합 문자: a + 결합 악센트
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

출력:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← 조합 문자 행
```

**안티패턴: 하나의 테스트 내부에 `for` 루프 사용하기:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

첫 번째 실패에서 루프가 중단되므로 첫 번째 문제를 고치기 전까지는 이후 행의 실패 여부를 알 수 없습니다. `@test_case`를 사용하면 모든 행이 독립적으로 실행되어 전체 실패 양상을 한 번에 파악할 수 있습니다.

## 테스트 무시 — 근거 남기기 {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

무시된 테스트를 포함하여 모두 실행하려면:
```bash
verum test --include-ignored
```

무시된 테스트*만* 실행하려면(예: 불안정한 테스트 목록을 분류할 때):
```bash
verum test --ignored
```

`reason` 인수는 선택 사항이지만, 건너뛴 테스트가 스스로 이유를 설명할 수 있도록 항상 명시하는 것이 좋습니다.

## 필터링, 정확히 일치, 그리고 `--skip` 탈출구 {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# 부분 문자열 일치 — 빠르지만 범위가 넓을 수 있음
verum test --filter parser

# 정확히 일치 — 필터가 너무 많은 항목을 잡을 때 사용
verum test --filter "parser::handles_empty_input" --exact

# 부정 필터 — 부분 문자열 일치로 과도하게 포함되는 항목을 제외합니다.
# 여러 번 반복 지정할 수 있습니다.
verum test --filter parser --skip slow_parse --skip wip_parser
```

필터 동작 순서:
1. `--filter`는 해당 문자열을 포함하는 이름(`--exact` 지정 시 정확히 일치하는 이름)을 유지합니다.
2. `--skip <PAT>`은 남은 이름 중 `PAT`을 포함하는 항목을 제거합니다.
3. `--ignored` / `--include-ignored`가 활성 테스트 집합을 추가로 좁힙니다.

## 티어 선택 — 언제 무엇을 사용할까 {#tier-choice-when-to-use-which}

`verum test --interp` (Tier 0):

| 사용할 때 | 사용하지 말아야 할 때 |
|-----------|----------------------|
| 개발 중 빠른 내부 루프 반복 | 서브프로세스를 실행하는 통합 테스트 |
| 전체 진단 정보와 함께 `@property` 실패 재현 | 커버리지 계측(`--coverage`는 AOT 빌드를 대상으로 함) |
| FFI 프리미티브를 집중적으로 호출하는 테스트 | 머지 전 최종 건전성 검증 |

`verum test --aot` (Tier 1, 기본값):

| 사용할 때 | 사용하지 말아야 할 때 |
|-----------|----------------------|
| CI 게이트 및 독립 실행형 SDK 검증 | 빠른 로컬 피드백(LLVM 워밍업 시간이 존재함) |
| 릴리스와 동일한 네이티브 환경 검증 | 디버깅 중 단일 테스트 재현 |
| 실제 성능 단언 테스트 | 대화형 내부 루프 편집 |

AOT와 인터프리터의 결과가 서로 다르다면, 그 불일치 자체가 *버그*입니다. 이슈를 제보하십시오.

## 테스트 병렬화 {#test-parallelism}

`verum.toml`에서 설정합니다:

```toml
[test]
parallel     = true        # 기본값: true (직렬 실행을 원하면 false로 설정)
timeout_secs = 60          # 기본값: 60; 0 = 테스트당 제한 시간 없음
```

`parallel = true`일 때 CLI로 스레드 수를 재정의할 수 있습니다(기본적으로 `--aot`는 동시 LLVM 메모리 사용량을 제한하기 위해 워커 2개를 사용하며, `--interp`는 호스트 CPU 코어 수를 사용합니다):

```bash
verum test --test-threads 4    # 워커를 최대 4개로 제한
verum test --test-threads 1    # [test].parallel 설정과 무관하게 직렬 실행
```

병렬 실행이 기본으로 활성화되어 있으므로(`parallel = true`), 테스트는 가변 전역 상태를 공유해서는 안 됩니다. 스위트가 공유 외부 상태에 의존한다면 `verum.toml`에서 `parallel = false`로 설정(또는 `--test-threads 1` 전달)하고 그 이유를 문서화하여 문제 분류 시 동시성을 즉시 원인에서 배제할 수 있도록 하십시오.

### 비동기 테스트 {#async-tests}

`verum test`가 생성하는 하네스 래퍼는 각 `@test` 함수를 동기적으로 호출하므로(`public fn {runner}() -> Int { {name}(); 0 }`), `@test`가 단독 `async fn`을 자동으로 폴링할 것으로 기대하지 말고 동기 테스트 래퍼나 로컬 런타임 실행기를 통해 비동기 로직을 명시적으로 구동하십시오. 또한 `Result` 값도 명시적으로 단언해야 합니다(`()`를 반환하는 `@test`는 `?`로 오류를 전파할 수 없습니다).

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

가짜 시계(fake clock)나 테스트 전용 컨텍스트가 필요합니까? 가짜 시계 테스트 패턴은 **[쿡북 → 복원력 패턴](/ko/docs/cookbook/resilience)**을 참고하십시오.

## CI 통합 {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

코드 스캐닝 / SARIF용:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### 기존 / TAP 지원 CI(Jenkins, BuildKite 등) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### 사용자 정의 대시보드(NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

JSON 스키마는 안정적으로 유지되며, 회귀 DB에는 `verum-pbt-regressions/v1`을, 벤치마크 결과에는 이에 준하는 스키마를 따릅니다. CI에서 실행 간 결과를 비교해 코드가 머지되기 전에 성능 회귀를 감지하십시오.

## 커버리지 {#coverage}

```bash
verum test --aot --coverage
```

`--coverage`는 AOT 테스트 바이너리에 함수별 진입 카운터 배열을 계측하고 몇 개의 함수가 계측되었는지 보고합니다. 이 카운터를 외부 프로파일 형식(예: `.profraw` / `llvm-cov`)으로 내보내는 기능은 아직 구현되지 않았습니다. 정확한 범위는 **[도구 → 테스트(커버리지)](/ko/docs/tooling/testing#coverage)**를 참고하십시오.

### 추적해야 할 항목 {#what-to-track}

테스트의 철저함을 평가할 때는 단순 줄(line) 커버리지보다 **분기(branch) 커버리지**를 우선 추적하십시오. 단일 문장을 가진 `match` 분기는 하나의 입력만으로도 줄 커버리지상으로는 통과한 것처럼 보이지만 여전히 테스트되지 않은 분기를 숨길 수 있습니다. 검증을 활용하는 프로젝트라면 분기 테스트를 정제 계약 및 `@property` 생성기와 결합하십시오.

## 벤치마킹 — 언제, 무엇을, 어떻게 {#benchmarking-when-what-how}

### `@bench`를 작성해야 할 때 {#when-to-write-a-bench}

- 함수가 핫 패스(hot path)에 있을 때 — `--profile` 플레임 그래프에 나타나거나 관심 있는 벤치마크에서 측정 가능한 비중을 차지할 때.
- 알려진 비효율적 대안보다 우수함을 입증하고자 할 때(예: "문자열 연결은 Builder보다 5배 느림").
- CI 베이스라인 검사를 통해 특정 핫 패스의 성능 회귀를 방지하고자 할 때.

### `@bench`를 작성하지 말아야 할 때 {#when-not-to-write-a-bench}

- 함수가 핫스팟이 아닐 때. 벤치마크 작성 노력이 노이즈만 늘립니다.
- 분산이 너무 커서 표기된 ±CI95 구간이 감지하려는 성능 회귀 폭보다 넓을 때. 먼저 분산을 줄이십시오.
- 함수가 I/O나 시스템 콜을 수행할 때 — 이러한 작업은 함수 본문에서 측정하려는 모든 수치를 압도해 버립니다. 마이크로 벤치마크는 순수 계산에만 사용하십시오.

### 관례 {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // 반복당 오버헤드를 상쇄

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

단일 `@bench` 호출이 약 1–10 ms 안에 실행되도록 `ITERS`를 선택하십시오. 너무 짧으면 타이머 노이즈가 지배적이고, 너무 길면 수정-벤치마크 주기를 빠르게 반복하기 어렵습니다.

인터프리터 모드 벤치마크(`--interp`)에서는 테스트 하네스가 100M VBC(Verum 바이트코드) 명령 수 상한을 비활성화합니다. 자세한 내용은 **[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing#gotchas)**를 참고하십시오.

### 베이스라인 {#baselines}

```bash
# 모두가 비교 기준으로 삼을 수 있도록 베이스라인을 커밋합니다
verum bench --aot --save-baseline main

# 변경 후 저장된 베이스라인과 비교합니다(사람이 읽기 좋은 diff 출력;
# `--format json`은 베이스라인 비교 출력을 생략하며 `BenchResult`에는
# `regressed` 필드가 포함되지 않는다는 점에 유의하십시오)
verum bench --aot --baseline main --noise-threshold 5.0
```

유의성 검정: 회귀는 (a) 중앙값(median)이 노이즈 임계값을 초과해 이동했고, (b) 현재 결과와 베이스라인의 95% 신뢰 구간(CI)이 겹치지 않을 때만 보고됩니다. 두 조건이 모두 충족되어야 합니다.

## 회귀 DB 워크플로 {#regression-db-workflow}

`target/test/pbt-regressions.json`을 커밋하십시오(작고 안정적인 JSON 파일입니다). 새 클론에서 실행되는 CI는 새 시드를 생성하기 전에 과거에 실패했던 모든 시드를 **먼저** 다시 실행하므로, 테스트 스위트가 과거의 버그를 *기억*하게 됩니다.

회귀 DB의 시드가 버그 수정으로 인해 통과하면 해당 항목은 자동으로 정리됩니다. 버그를 수정하면 별도 수작업 없이 DB 행 하나가 줄어듭니다.

대규모 리팩터링 이후 DB가 비대해졌다면 다음과 같이 정리하십시오:
```bash
rm target/test/pbt-regressions.json   # 삭제 후 다음 실패부터 새로 생성
```

## 목(mock)과 페이크(fake) {#mocks-and-fakes}

Verum의 컨텍스트 시스템은 의존성 주입을 직접 처리합니다. 컨텍스트의 페이크 구현을 정의하고 테스트 동안 `provide`로 바인딩하십시오:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// 프로덕션 코드
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// 테스트
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

스코프가 지정된 `provide Database = fake { ... }` 블록은 본문 동안 페이크 컨텍스트를 바인딩하고 블록을 빠져나올 때 바깥쪽 제공자를 복원합니다. `using [Logger]`, `using [Clock]`, `using [Random]` 등 유사한 컨텍스트를 검증하는 결정론적 테스트에 이 패턴을 활용하십시오.

## 흔한 안티패턴 {#common-anti-patterns}

### `assert`만 흩뿌린 프로덕션 코드 복제 테스트 {#test-production-code-with-assert-sprinkled-in}

```verum
// 나쁜 예 — 결합도 문제: 프로덕션 로직을 그대로 다시 작성한 테스트는
// 프로덕션 코드가 가진 바로 그 유형의 버그를 잡아내지 못합니다.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

테스트는 프로덕션 코드와 *독립적*이어야 합니다. 느리지만 명백한 참조 구현, 손으로 계산한 기대값, 또는 수학적 불변식 같은 **모델**을 기준으로 검증하십시오. 테스트 안에서 프로덕션 로직을 다시 구현하고 있다면 제대로 테스트하고 있는 것이 아닙니다.

### 테스트에서의 `sleep` 사용 {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep`은 현재 머신의 부하 상태에 의존하는 숨겨진 경쟁 조건(race condition)입니다. 동기화 프리미티브, 타임아웃이 있는 폴링 루프, 또는 가짜 시계를 사용해 시스템을 확정된 상태로 이끈 뒤 상태를 검증하십시오.

### 불안정한 테스트를 삭제로 비활성화하기 {#disabling-a-flaky-test-by-deletion}

테스트는 위험을 알리는 탄광의 카나리아입니다. 없애지 마십시오. `@ignore("requires external platform fixture")`를 사용하면 CI를 깨뜨리지 않으면서도 `--list` 및 `--include-ignored` 실행에서 실패를 계속 드러낼 수 있습니다. 그런 다음 *버그를 수정하십시오.*

### 테스트 헬퍼에 로직 숨기기 {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60줄의 설정 코드 */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

헬퍼 자체는 괜찮지만, 테스트 본문에서 분기 로직을 감추는 헬퍼는 좋지 않습니다. `make_request`가 자체 의사 결정 트리를 가지고 있다면 위 테스트들은 시스템이 아니라 헬퍼를 테스트하는 셈이 됩니다.

## 테스트 스위트 자체의 성능 팁 {#performance-tips-for-the-test-suite-itself}

- **각 테스트 파일은 한 번만 컴파일되도록 하십시오.** 테스트 러너가 이를 자동으로 처리하므로 헬퍼 하나를 호출하려고 거대한 전이적 의존성 트리를 `mount`하지 마십시오.
- **`--release` 전용 단언은** 테스트가 아니라 `@cfg(debug_assertions)`에 두십시오. 개발 중에는 테스트를 빠르게 유지하십시오.
- **대용량 픽스처 데이터**는 `tests/fixtures/`에 두고 `fs.read_to_string`으로 불러오십시오. 테스트 파일에 10,000줄짜리 JSON 리터럴을 붙여 넣으면 재컴파일할 때마다 파서가 그 비용을 치릅니다.
- **관련 테스트들을 한 파일에 모아** 임포트 수를 줄이십시오. 하나의 마운트된 모듈을 공유하는 20개의 테스트가 각자 복사본을 마운트하는 20개 파일보다 훨씬 빠르게 컴파일됩니다.
- **`[test].proptest_cases`를 적정 크기로 설정하십시오.** 기본값인 256개 케이스는 개발 루프에서 빠르게 동작하며, 야간 CI에서는 `-Z test.proptest_cases=10000`으로 횟수를 높일 수 있습니다.

## 참고 항목 {#see-also}

- **[도구 → 테스트](/ko/docs/tooling/testing)** — 플래그 단위 레퍼런스.
- **[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing)** — PBT 심층 가이드.
- **[레퍼런스 → CLI 명령어](/ko/docs/reference/cli-commands#verum-test)** — 모든 플래그 목록.
- **[레퍼런스 → 속성 레지스트리](/ko/docs/reference/attribute-registry#testing)** — 모든 속성 목록.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml)** — `[test]` 스키마.
- **[Rust에서 마이그레이션 → 테스트](/ko/docs/migrating/from-rust#testing)** — `cargo test` ↔ `verum test` 요약표.
