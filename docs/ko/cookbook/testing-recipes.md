---
sidebar_position: 35
title: 테스팅 레시피
description: "Verum 문서: 테스팅 레시피."
locale: "ko"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/ko/docs/cookbook/testing-recipes"
---

# 테스팅 레시피 {#testing-recipes}

가장 자주 등장하는 테스트 패턴들을 바로 복사해 붙여넣을 수 있도록 짧게
정리한 스니펫입니다. 더 긴 설명은 **[가이드 → 테스팅 모범
사례](/ko/docs/guides/testing-best-practices)**를 참고하십시오.

## 빠른 시작 {#quick-start}

`!` 매크로 접미사 없이 Verum의 내장 `assert`, `assert_eq`, `assert_ne` 함수를 사용해 인코딩/디코딩 왕복 불변식을 검증합니다:

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## 어트리뷰트 및 단언 치트 시트 {#testing-cheat-sheet}

| 구문 | 용도 |
|---|---|
| `@test` | `tests/*.vr` 아래에서 탐색되는 단위 또는 통합 테스트 |
| `@test_case(a, b, expected)` | 매개변수화된 테이블 기반 테스트 행 |
| `@property` | 무작위 속성 테스트 (기본 `256`개 케이스 + 축소(shrinking)) |
| `@should_panic` / `@ignore("reason")` | 예상 패닉 검사 / 일시적으로 고정(pin)된 테스트 |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | 내장 단언문 (`!` 접미사 없음) |
| `assert_approx_eq(left, right, eps)` | 위치 기반 부동 소수점 허용 오차 단언문 |

## 왕복 속성 (encode → decode = 항등) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

JSON, BSON, Protobuf, 자체 바이너리 포맷 등 모든 직렬화기에 이 패턴을
사용하십시오. 테스트 하네스가 음수, `MAX`, `MIN`, 각종 경계 사례를
자동으로 대입해 줍니다.

## 대수 법칙 {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

대수적 항등식은 세상에서 가장 비용이 적게 드는 속성 테스트이며, 리팩터링
과정에서 발생한 회귀(regression)를 즉시 잡아냅니다.

## 참조 모델 차분 테스트 {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — 신뢰할 수 있는 기준(제자리 정렬)
    assert_eq(mine, expected);
}
```

느리지만 명확한 참조 구현을 기준으로 코드를 테스트하십시오. 결과가
달라지면 버그이며, 이 속성은 전체 입력 공간을 포괄합니다.

## 경계 정제 기반 입력 {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

생성기는 정제 조건을 읽어 `[0, 8192]` 범위 내에 머무르며, 축소기(shrinker)
역시 그 경계를 준수합니다. 별도의 `gen_len_in_range(...)` 헬퍼는 필요하지
않습니다.

## 멱등성 {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

대소문자 폴딩(case folding), URL 정규화, JSON 정규화, AST 단순화 등
표준 형태로 수렴해야 하는 모든 대상에 적용할 수 있습니다.

## 역함수 쌍 {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — AST를 통한 왕복
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

`f`와 `f_inv`가 있는 경우라면 어디서든 `f_inv(f(x)) == x`(또는
`f(f_inv(y)) == y`) 속성은 공짜로 얻는 테스트 커버리지입니다.

## 시간 초과가 있는 비동기 테스트 {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

러너는 `async fn`을 자동으로 처리하며, 매니페스트의 `[test].timeout_secs`
설정이 바깥쪽 가드레일 역할을 합니다.

## 모의 컨텍스트 (DI) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` 블록은 모의 객체(mock)의 스코프를 지정하며,
블록을 빠져나가면 프로덕션 연결이 복원됩니다. 프로덕션에서 `using [X]`를
선언한 모든 항목은 테스트에서 주입 가능해집니다.

## 패닉 경로 테스트 {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // 같은 테스트 안에서의 반대 극성: 적법한 출금은 잡히지 않아야 합니다.
    // 한쪽만 검사하면 항상 `Err`를 반환하는 `catch_unwind`에 대해서도 통과합니다.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind`는 `Result<T, Text>`가 아니라 `Result<T, PanicInfo>`를
반환하므로, 잡힌 `PanicInfo`를 검사하고 패닉 경로와 비패닉 경로를 모두
검증할 수 있습니다. 패닉이 발생했는지만 확인하면 되는 단순한 `Unit` 반환
단언의 경우, `core.base.panic.assert_panics(f)`가 `catch_unwind(f)`로 직접
위임하며 `f`가 정상 반환하면 실패합니다.

:::caution{title="패닉을 잡을 때 주의할 두 가지 함정"}
**런타임 트랩(trap)은 패닉이 아닙니다.** `catch_unwind(|| { let _ = 10 / 0; })`는
`Err`를 반환하지 않습니다 — 0으로 나누기는 언와인드(unwind)가 시작되기도 전에
`Division by zero`로 중단됩니다. 명시적인 `panic(…)`(및 이를 기반으로 구축된
`assert`와 `unreachable`을 포함한 단언 헬퍼)만 잡을 수 있습니다.

**문장(statement)으로 끝나는 클로저 본문.** 제네릭 `catch_unwind<T, F: fn() -> T>`를
사용할 때 본문이 세미콜론으로 끝나는 클로저(`|| { something_bad(); }`)는
`T = Unit` 추론에 실패할 수 있습니다. 블록 끝을 명시적인 `()`로 마무리하거나,
본문을 표현식(`|| something_bad()`)으로 작성하십시오.
:::

## 매개변수화된 회귀 테스트 {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // 과거 유니코드 버그
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

버그가 드러날 때마다 행을 하나씩 추가하십시오. `[6]`은 과거 버그의
기록이 됩니다.

## stdout을 통한 스냅샷 테스트 {#snapshot-via-stdout}

렌더링된 출력을 캡처하여 저장소에 체크인된 골든(golden) 파일과 비교합니다.
오류 포매터, 코드 생성기, 프리티 프린터, CLI 도움말 화면처럼 *“이 정확한
텍스트를 생성한다”*가 계약인 코드에 유용합니다.

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

출력을 의도적으로 변경했을 때는
`file.write(&"tests/fixtures/greeting.golden", &actual)`로 골든 파일을
갱신합니다.

## 불안정한 테스트 격리 {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* network call */ }
```

```bash
verum test                          # 해당 테스트를 건너뜀
verum test --include-ignored        # 수동으로 실행함
verum test --ignored                # 불안정하거나 건너뛴 테스트만 실행
```

불안정한(flaky) 테스트를 삭제하지 마십시오 — 무언가 잘못되었다는 유일한
신호입니다. 표시해 두고 나중에 수정하십시오.

## CI에서의 벤치마크 회귀 검사 {#bench-regression-check-in-ci}

```bash
# 변경 전: 현재 수치를 고정(target/bench/main.json에 기록)
verum bench --aot --save-baseline main

# 변경 후: 유의성 검사를 포함한 나란한 비교표 출력
verum bench --aot --baseline main --noise-threshold 5.0

# target/bench/main.json과 대조하는 CI 게이트용 기계 판독형 JSON (verum-bench/v1)
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

회귀 = 중앙값(median)이 임계값보다 크게 느려졌고 **동시에** 95% 신뢰 구간이
겹치지 않는 경우입니다. 두 조건이 모두 성립해야 합니다.

## 관련 문서 {#see-also}

- **[가이드 → 테스팅 모범 사례](/ko/docs/guides/testing-best-practices)** — 설계 규칙과 안티패턴.
- **[튜토리얼 → 테스팅 둘러보기](/ko/docs/tutorials/testing-walkthrough)** — 전체 개발자 여정.
- **[도구 → 속성 기반 테스팅](/ko/docs/tooling/property-testing)** — 생성기와 축소기 레퍼런스.
- **[쿡북 → 리플렉션 친화적 술어](/ko/docs/cookbook/logic-functions)** — 불변식에 대한 증명과 PBT 비교.
