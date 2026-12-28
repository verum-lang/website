---
sidebar_position: 35
title: Công thức kiểm thử
description: "Tài liệu Verum: Công thức kiểm thử."
locale: "vi"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/vi/docs/cookbook/testing-recipes"
---

# Công thức kiểm thử {#testing-recipes}

Các đoạn mã ngắn gọn, sẵn sàng sao chép và dán cho những mẫu kiểm thử thường gặp nhất. Để xem phần trình bày chi tiết hơn, hãy xem **[Hướng dẫn → Thực hành kiểm thử tốt nhất](/vi/docs/guides/testing-best-practices)**.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng bất biến khứ hồi mã hóa/giải mã bằng các hàm tích hợp sẵn `assert`,
`assert_eq` và `assert_ne` của Verum (không dùng hậu tố macro `!`):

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

## Bảng tra nhanh thuộc tính và khẳng định {#testing-cheat-sheet}

| Cấu trúc | Mục đích |
|---|---|
| `@test` | Kiểm thử đơn vị hoặc tích hợp được phát hiện dưới `tests/*.vr` |
| `@test_case(a, b, expected)` | Hàng kiểm thử dạng bảng có tham số hóa |
| `@property` | Kiểm thử tính chất ngẫu nhiên (mặc định `256` trường hợp + thu gọn) |
| `@should_panic` / `@ignore("reason")` | Kiểm tra panic kỳ vọng / tạm thời ghim bỏ qua bài kiểm thử |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Các khẳng định tích hợp sẵn (không có hậu tố `!`) |
| `assert_approx_eq(left, right, eps)` | Khẳng định sai số dấu phẩy động theo vị trí |

## Tính chất khứ hồi (mã hóa → giải mã = đồng nhất) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Áp dụng mẫu này cho mọi trình tuần tự hóa: JSON, BSON, Protobuf, hay các định dạng nhị phân của riêng bạn. Bộ khung kiểm thử sẽ tự động thử các số âm, giá trị MAX, MIN và các trường hợp biên hoàn toàn miễn phí.

## Các định luật đại số {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Các đẳng thức đại số là những bài kiểm thử tính chất rẻ nhất trên đời — và chúng phát hiện hồi quy khi tái cấu trúc mã ngay lập tức.

## Đối chiếu với mô hình tham chiếu {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — đáng tin cậy (sắp xếp tại chỗ)
    assert_eq(mine, expected);
}
```

Kiểm thử mã của bạn đối chiếu với một bản tham chiếu chậm nhưng hiển nhiên đúng. Mọi sự sai khác đều là lỗi; bài kiểm thử tính chất này bao phủ toàn bộ không gian đầu vào.

## Đầu vào giới hạn dẫn xuất từ kiểu tinh chỉnh {#bounded-refinement-driven-inputs}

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

Bộ sinh dữ liệu đọc kiểu tinh chỉnh và giữ giá trị trong khoảng `[0, 8192]`; bộ thu gọn (shrinker) cũng tuân thủ cận này. Không cần đến hàm phụ `gen_len_in_range(...)`.

## Tính lũy đẳng {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Dùng cho mọi thao tác cần hội tụ về một dạng chuẩn: chuẩn hóa chữ hoa/thường, chuẩn hóa URL, chuẩn hóa JSON, đơn giản hóa AST.

## Cặp hàm nghịch đảo {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — khứ hồi qua AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Bất cứ khi nào bạn có `f` và `f_inv`, tính chất `f_inv(f(x)) == x` (hoặc `f(f_inv(y)) == y`) mang lại độ bao phủ miễn phí.

## Kiểm thử bất đồng bộ có thời gian chờ {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Trình chạy kiểm thử xử lý `async fn` tự động; thiết lập `[test].timeout_secs` trong tệp manifest là rào chắn ngoài cùng.

## Giả lập ngữ cảnh (DI) {#mocked-context-di}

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

Khối `provide Ctx = value { ... }` giới hạn phạm vi các đối tượng giả lập; cấu hình thực tế (production) được khôi phục khi thoát khối. Bất cứ thứ gì khai báo `using [X]` trong mã thực tế đều có thể tiêm (inject) được trong kiểm thử.

## Kiểm thử nhánh gây panic {#testing-a-panic-path}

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

    // Chiều ngược lại, ngay trong cùng một bài kiểm thử: một lần rút tiền hợp lệ
    // KHÔNG được bị bắt lỗi. Kiểm tra một chiều sẽ vẫn vượt qua ngay cả khi
    // `catch_unwind` luôn trả về `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` trả về `Result<T, PanicInfo>` — không bao giờ là `Result<T, Text>` — nhờ đó bạn có thể kiểm tra giá trị `PanicInfo` bắt được và xác minh cả nhánh gây panic lẫn nhánh không gây panic. Đối với các khẳng định đơn giản trả về `Unit` chỉ cần xác nhận một panic đã xảy ra, `core.base.panic.assert_panics(f)` ủy quyền trực tiếp cho `catch_unwind(f)` và thất bại nếu `f` trả về bình thường.

:::caution{title="Hai cạm bẫy khi bắt panic"}
**Bẫy thời gian chạy (runtime trap) không phải là panic.** `catch_unwind(|| { let _ = 10 / 0; })` KHÔNG trả về `Err` — phép chia cho 0 hủy bỏ chương trình với `Division by zero` trước khi bất kỳ quá trình unwind nào bắt đầu. Chỉ những lời gọi `panic(…)` tường minh (và các hàm khẳng định xây dựng trên nó, bao gồm `assert` và `unreachable`) mới bắt được.

**Thân closure kết thúc bằng một câu lệnh.** Với hàm generic `catch_unwind<T, F: fn() -> T>`, một closure có phần thân kết thúc bằng dấu chấm phẩy (`|| { something_bad(); }`) có thể không suy diễn được `T = Unit`. Hãy kết thúc khối bằng `()` tường minh, hoặc viết thân hàm dưới dạng một biểu thức — `|| something_bad()`.
:::

## Kiểm thử hồi quy tham số hóa {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // lỗi Unicode lịch sử
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Hãy thêm một dòng mỗi khi có lỗi xuất hiện; `[6]` trở thành hồ sơ lịch sử.

## Ảnh chụp nhanh qua stdout {#snapshot-via-stdout}

Ghi lại đầu ra đã kết xuất và so sánh khác biệt (diff) với tệp chuẩn (golden file) được lưu trong kho mã nguồn. Hữu ích cho mọi mã có hợp đồng là *“tạo ra chính xác đoạn văn bản này”* — trình định dạng lỗi, bộ sinh mã, bộ in đẹp (pretty-printer), màn hình trợ giúp CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Cập nhật tệp chuẩn khi đầu ra thay đổi có chủ đích: `file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Khoanh vùng bài kiểm thử chập chờn {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* network call */ }
```

```bash
verum test                          # bỏ qua bài kiểm thử này
verum test --include-ignored        # chạy thủ công
verum test --ignored                # chỉ chạy nhóm chập chờn/bị bỏ qua
```

Đừng xóa các bài kiểm thử chập chờn — chúng là tín hiệu duy nhất báo hiệu có điều gì đó không ổn. Hãy đánh dấu chúng và sửa sau.

## Kiểm tra hồi quy hiệu năng trong CI {#bench-regression-check-in-ci}

```bash
# trước thay đổi: chốt các con số hiện tại (ghi vào target/bench/main.json)
verum bench --aot --save-baseline main

# sau thay đổi: in bảng đối chiếu song song kèm kiểm tra ý nghĩa thống kê
verum bench --aot --baseline main --noise-threshold 5.0

# JSON đọc được bằng máy (verum-bench/v1) cho cổng kiểm soát CI đối chiếu với target/bench/main.json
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

Hồi quy = trung vị chậm đi vượt quá ngưỡng VÀ khoảng tin cậy 95 % không giao nhau. Cả hai điều kiện phải đồng thời thỏa mãn.

## Xem thêm {#see-also}

- **[Hướng dẫn → Thực hành kiểm thử tốt nhất](/vi/docs/guides/testing-best-practices)** — quy tắc thiết kế và các phản mẫu.
- **[Bài thực hành → Hướng dẫn kiểm thử toàn diện](/vi/docs/tutorials/testing-walkthrough)** — hành trình đầy đủ của lập trình viên.
- **[Công cụ → Kiểm thử tính chất](/vi/docs/tooling/property-testing)** — tài liệu tham chiếu bộ sinh và bộ thu gọn.
- **[Sổ tay → Vị từ thân thiện với phản chiếu](/vi/docs/cookbook/logic-functions)** — chứng minh bất biến so với PBT.
