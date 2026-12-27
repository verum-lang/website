---
sidebar_position: 12
title: 테스팅 워크스루
description: "Verum 문서: 테스팅 워크스루."
locale: "ko"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/ko/docs/tutorials/testing-walkthrough"
---

# 테스팅 워크스루 — 빈 프로젝트에서 완성도 높은 테스트 스위트까지 {#testing-walkthrough-from-zero-to-a-mature-suite}

실습 튜토리얼입니다. 작은 텍스트 유틸리티 cog를 만들고, 단순한 어설션 하나에서 시작해 속성 기반 테스트, 매개변수화된 케이스, 회귀 잠금, 벤치마크, CI 출력까지 테스트 스위트를 확장해 봅니다. 모든 코드 스니펫은 배포된 `verum` 바이너리에서 그대로 컴파일되며, 가상의 문법은 전혀 사용하지 않습니다.

여정 대신 레퍼런스를 바로 보고 싶다면 **[도구 → 테스팅](/ko/docs/tooling/testing)**으로 이동하십시오.

## 빠른 시작 {#quick-start}

전체 `verum test` 프로젝트를 스캐폴딩하기 전에, 구체적인 단언과 멱등성(idempotence)
속성을 모두 보여 주는 독립 실행형 텍스트 유틸리티 검사를 실행해 보십시오:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## 환경 설정 {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

작은 텍스트 조작 라이브러리인 `reverse`, `is_palindrome`, `title_case`를 만들어 보겠습니다. `src/lib.vr`을 다음 코드로 교체하십시오.

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

`title_case`에 숨어 있는 미묘한 버그에 주목해 보십시오. 이미 대문자인 문자는 대문자 변환을 건너뛰려고 했는데, 그 때문에 해당 문자가 `else` 분기로 들어가 오히려 소문자로 변환됩니다. 4단계에서는 속성 기반 테스팅이 이 버그를 자동으로 찾아내고 입력을 축소(shrink)합니다.

테스트 파일을 추가하기 전에 기본 생성된 `tests/lib_test.vr`을 삭제하십시오.

## 1단계 — 첫 번째 `@test` {#step-1-the-first-test}

`tests/reverse.vr`을 생성합니다.

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

테스트를 실행합니다.

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

두 가지를 알아 두어야 합니다.

- 러너는 `@test` 속성 덕분에 `reverse_hello`를 찾아냈으며, 이름을 `reverse::reverse_hello`(`파일::함수`)로 지정했습니다.
- 기본 AOT 계층은 테스트 파일마다 네이티브 바이너리를 컴파일합니다. 개발 중 빠른 반복 피드백을 위해서는 `--interp`를 사용하십시오.

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## 2단계 — `@test_case`로 여러 케이스 다루기 {#step-2-many-cases-with-testcase}

`reverse_world`, `reverse_empty` 등을 별도의 함수로 작성할 수도 있습니다. 하지만 더 나은 방법은 하나의 함수에 `@test_case`를 여러 개 쌓고 러너가 이를 확장하도록 하는 것입니다.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

각 케이스는 독립적인 테스트 이름을 갖게 됩니다.

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

3번 행이 실패하면 `reverse::reverse_table[3] ... FAILED`가 표시되므로 실패 로그를 읽어보지 않고도 어느 행이 잘못되었는지 바로 알 수 있습니다. 하나의 커다란 `for` 루프를 사용하는 안티패턴과 비교해 보십시오. 루프 방식에서는 첫 번째 실패가 루프를 중단시켜 그 이후의 모든 행이 가려집니다.

특정 행 하나만 필터링할 때는 정확한 문자열 일치를 사용합니다.

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## 3단계 — 첫 번째 속성 테스트 {#step-3-the-first-property-test}

*모든 `Text`에 대해* `reverse(reverse(x)) == x`가 성립한다는 점에 주목할 수 있습니다. 이것이 바로 속성이며, 테스트 하네스가 무작위 입력을 생성해 검증하도록 할 수 있습니다(기본값은 256회이며 `verum.toml`의 `[test].proptest_cases`로 설정합니다).

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

하네스는 `Text` 생성기를 사용하여 무작위 문자열(출력 가능한 ASCII 문자뿐만 아니라 멀티바이트 유니코드 코드포인트 포함)을 생성합니다.

더 철저하게 탐색하려면 다음과 같이 지정합니다.

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## 4단계 — PBT로 버그 찾기 {#step-4-find-a-bug-with-pbt}

이제 `is_palindrome`과 `title_case`를 테스트해 보겠습니다. `tests/props.vr`을 생성합니다.

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

실행합니다.

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

하네스는 다음 작업을 수행했습니다.

1. 속성을 깨뜨리는 문자열이 나올 때까지 무작위 문자열을 생성했습니다(4번째 반복).
2. 16자 길이의 실패 입력을 단일 문자 `("c")`까지 축소했습니다.
3. 시드를 `target/test/pbt-regressions.json`에 저장했습니다.
4. 한 줄짜리 재실행(replay) 명령어를 출력했습니다.

저장된 시드를 확인해 봅니다.

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

이 파일을 커밋하십시오. 앞으로 모든 CI 실행은 **이 시드를 가장 먼저 재실행**합니다. 버그가 다시 발생하면 테스트 스위트가 즉시 잡아냅니다.

## 5단계 — 버그를 수정하고 DB가 자동으로 정리되는 과정 확인하기 {#step-5-fix-the-bug-watch-the-db-prune}

축소된 입력 `("c")`는 결함을 즉시 드러냅니다. 첫 번째 호출에서는 `"c"`가 `"C"`로 바뀌고, 두 번째 호출에서는 `start_of_word && !c.is_uppercase()`가 `false`가 되어 `else` 분기가 `"C"`를 다시 `"c"`로 소문자화합니다. `src/lib.vr`의 `title_case`를 수정합니다.

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

다시 실행합니다.

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

회귀 DB의 시드가 가장 먼저 재실행되었고(여전히 실패 시드에 고정되어 있음), 수정 사항이 이를 통과하자 해당 항목이 **자동으로 제거(auto-pruned)**되었습니다.

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

DB에는 *현재 실패 중인* 시드만 보관됩니다. 버그를 수정한 뒤 수동으로 관리할 필요가 없습니다.

## 6단계 — 범위가 제한된 정제 타입 기반 생성기 {#step-6-bounded-refinement-driven-generators}

길이를 확인하는 테스트를 추가해 봅니다.

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

이미 충분히 간결합니다. 하지만 작은 입력을 *요구하는* 함수를 테스트하고 싶다고 가정해 봅시다. 정제 타입이 생성기에 정보를 제공합니다.

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // 작은 n에 맞게 수동 최적화됨; 타입으로 범위가 검사됩니다.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

생성기는 `Int{ it >= 1 && it <= 64 }`를 읽어 해당 범위 내의 값만 방출하며, 축소기(shrinker) 역시 이 범위를 벗어나지 않습니다. 상용구 코드는 전혀 필요하지 않습니다.

## 7단계 — `seed`로 회귀 고정하기 {#step-7-locking-down-a-regression-with-seed}

리팩터링 과정에서 `title_case` 버그가 재발했다고 가정해 봅시다. 수정 후에는 *정확히* 그 과거 시드를 테스트 스위트에 영구적으로 고정해 두고 싶을 것입니다.

```verum
// 회귀 테스트 — title_case에서 단어 첫 글자의 대문자 처리
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

`seed`를 지정하면 하네스는 해당 시드로 *정확히 1회 반복*만 실행합니다. 사실상 문서화된 과거 입력을 사용하는 `@test`와 같습니다.

## 8단계 — 목적에 맞게 계층 선택하기 {#step-8-pick-a-tier-on-purpose}

기본 계층은 AOT입니다. 개발 중 빠른 피드백을 원할 때는 `--interp`를, CI 빌드 실행에는 `--aot`를 사용하십시오.

```bash
verum test --interp                       # 개발 주기
verum test --interp --filter title_case   # 특정 영역에 집중
verum test --aot                          # 병합 전 건전성 검사
verum test --aot --coverage               # 함수별 진입 카운터 계측
```

`--coverage`는 AOT 테스트 바이너리에 함수별 진입 카운터를 계측하고 계측된
함수 수를 보고합니다(`.profraw` / `llvm-cov`와 같은 외부 형식으로의 내보내기는
아직 구현되어 있지 않습니다). 속성 테스트는 `--tier` 옵션과 무관하게
**항상** 인터프리터를 통해 실행됩니다. 자세한 내용은
**[도구 → 속성 테스팅](/ko/docs/tooling/property-testing#how-a-property-is-run)**을 참조하십시오.

## 9단계 — CI에 연결하기 {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Code Scanning(PR diff에 실패 내역이 인라인으로 표시됨)을 위한 설정은 다음과 같습니다.

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

TAP 호환 인프라의 경우 다음과 같이 실행합니다.

```bash
verum test --aot --format tap | prove -e cat -
```

`target/test/pbt-regressions.json` 커밋을 잊지 마십시오. 이 작은 JSON 파일은 과거의 모든 PBT 실패를 테스트 스위트에 영구적으로 잠금 고정합니다.

## 10단계 — 벤치마크 작성하기 {#step-10-write-a-benchmark}

`reverse`의 비용을 측정하려면 동일한 입력으로 반복 실행하고 변경 전후의 결과를 비교합니다. `verum bench`는 워밍업 단계와 측정 단계에 걸쳐 매개변수가 없는 각 `@bench` 함수를 반복 호출합니다.

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

최적화 전에 기준선(baseline)을 저장합니다.

```bash
verum bench --aot --save-baseline pre-opt
```

변경 후 기준선과 비교합니다.

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

하네스는 변화량이 5 %를 초과하고 현재 측정값과 기준선의 95 % 신뢰 구간(CI)이 겹치지 않을 때만 회귀로 보고합니다. 두 조건이 모두 충족되어야 하므로 노이즈가 낀 단일 실행으로 인한 오탐이 발생하지 않습니다.

## 11단계 — 특정 실패 디버깅하기 {#step-11-debugging-a-specific-failure}

실패할 때마다 출력되는 시드를 사용하면 한 줄 명령어로 디버깅할 수 있습니다.

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

대화형 인터프리터로 한 걸음 더 들어가 중간값을 출력하면서 원인을 좁혀 보십시오.

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // 단일 반복 -> 출력해도 안전합니다
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` 옵션을 사용하면 출력 내용이 터미널에 바로 표시됩니다.

## 12단계 — 자주 쓰는 명령어 요약 {#step-12-summary-of-muscle-memory}

| 작업 | 명령어 |
|------|---------|
| 빠른 로컬 피드백 | `verum test --interp` |
| 단일 테스트만 실행 | `verum test --interp --filter foo` |
| 단일 속성 실패 재실행 | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| 병합 전 검증 | `verum test --aot` |
| 탐색된 테스트 목록 조회 | `verum test --list` |
| 무시된 테스트만 실행 | `verum test --ignored` |
| 무시된 테스트 포함 전체 실행 | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| 커버리지 | `verum test --aot --coverage` |
| 벤치마크 기준선 저장 | `verum bench --aot --save-baseline main` |
| 기준선과 비교 | `verum bench --aot --baseline main` |

## 다음 단계 {#what-next}

- **[도구 → 테스팅](/ko/docs/tooling/testing)** — 전체 레퍼런스.
- **[도구 → 속성 테스팅](/ko/docs/tooling/property-testing)** — 생성기/축소기 심층 분석.
- **[가이드 → 테스팅 모범 사례](/ko/docs/guides/testing-best-practices)** — 설계 관례, 안티패턴.
- **[레퍼런스 → CLI 명령어](/ko/docs/reference/cli-commands#verum-test)** — 모든 플래그.
- **[레퍼런스 → 속성 레지스트리](/ko/docs/reference/attribute-registry#testing)** — 모든 속성.
