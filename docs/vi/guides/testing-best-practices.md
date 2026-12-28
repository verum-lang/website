---
sidebar_position: 7
title: Thực hành tốt nhất khi kiểm thử
description: "Tài liệu Verum: Thực hành tốt nhất khi kiểm thử."
locale: "vi"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/vi/docs/guides/testing-best-practices"
---

# Thực hành tốt nhất khi kiểm thử {#testing-best-practices}

Hướng dẫn toàn diện giúp bạn viết các bộ kiểm thử dễ bảo trì, nhanh chóng và *đáng tin cậy*
trong Verum. Mọi khuyến nghị tại đây đều khớp với trình chạy kiểm thử —
tất cả các thuộc tính, lời khẳng định (assertion) và cờ CLI xuất hiện trong ví dụ đều được
`verum test` và `verum bench` hỗ trợ.

:::tip{title="Gắn kết chặt chẽ với trình chạy kiểm thử verum"}
Tất cả các lệnh gọi khẳng định, thuộc tính và cờ CLI bên dưới đều tương ứng với
phần cài đặt trình chạy trong `test.rs`, `property.rs` và `bench.rs`
cùng với `core/base/panic.vr`. Các bản giả lập (mock) dựa trên ngữ cảnh sử dụng ràng buộc
`provide` tiêu chuẩn cùng các bản cài đặt giả do người dùng tự định nghĩa.
:::

Để xem bề mặt dành cho người dùng (các lệnh, định dạng đầu ra, cơ sở dữ liệu hồi quy),
xem **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)** và **[Công cụ →
Kiểm thử theo thuộc tính](/vi/docs/tooling/property-testing)**. Trang này tập trung vào
*cách sử dụng chúng một cách hiệu quả*.

## Bắt đầu nhanh {#quick-start}

Giữ cho các phép kiểm tra đơn vị mang tính tất định và điều khiển theo bảng với các hàm dựng sẵn `assert_eq` và `assert_ne` của Verum:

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

## Tóm tắt nhanh {#tl-dr}

1. Mặc định ưu tiên `@property` hơn `@test` bất cứ khi nào hàm nhận
   tham số có kiểu — bộ sinh dữ liệu định hướng theo kiểu tinh chỉnh mang lại độ bao phủ miễn phí.
2. Mỗi nhánh kiểm thử chỉ nên có một khẳng định; hãy để báo cáo theo từng kiểm thử của bộ khung
   cho bạn biết nhánh nào đã thất bại.
3. Đánh dấu các kiểm thử chậm bằng `@ignore("…")` thay vì chú thích bỏ
   chúng — cờ `--include-ignored` giúp bạn vẫn chạy được chúng khi cần.
4. Dùng `@test_case` cho kiểm thử dựa trên bảng; tránh dùng vòng lặp `for`
   bên trong một kiểm thử duy nhất — hậu tố `[N]` cho địa chỉ lỗi chính xác.
5. Luôn kiểm tra so sánh số thực dấu phẩy động bằng `assert_approx_eq`. Luôn luôn như vậy.
6. Commit tệp `target/test/pbt-regressions.json` — tệp này lưu cố định các lỗi chập chờn
   và CI sẽ bảo vệ bạn không lặp lại từng lỗi đó nữa.
7. Tầng mặc định là AOT đều có lý do; dùng `--interp` để lặp nhanh trong vòng phát triển
   nội bộ, dùng `--aot` cho bản dựng mà người dùng sẽ thực thi.
8. Ưu tiên `--format junit` trong CI; chọn pretty/terse cho người đọc. Định dạng JSON dành cho
   trường hợp bạn muốn xây dựng bảng điều khiển riêng.

## Đặt tên, bố cục, phạm vi {#naming-layout-scope}

### Vị trí đặt tệp {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # mã nguồn chính
├── tests/
│   ├── arith.vr         # mỗi lĩnh vực gắn kết một tệp .vr
│   ├── parser.vr
│   └── fixtures/        # tệp chuẩn, bản chụp (snapshot), dữ liệu mẫu JSON
└── verum.toml
```

`verum test` duyệt đệ quy `tests/*.vr`. Mỗi tệp được phân tích cú pháp và
biên dịch độc lập. Tên cơ sở của tệp trở thành nhãn mô-đun
trong đầu ra kiểm thử: `tests/arith.vr` → `arith::test_name`.

### Đặt tên kiểm thử {#naming-tests}

Hãy chọn những cái tên đọc lên giống như các phát biểu *về hệ thống*, chứ không phải mệnh lệnh
*gửi tới trình chạy kiểm thử*:

```verum
// tốt — đọc như một khẳng định
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// nên tránh — nhắc lại điều hiển nhiên
@test fn test_list() { … }
@test fn check_thing() { … }
```

Nhóm các khẳng định liên quan vào cùng một tệp. Một tên kiểm thử đơn lẻ bị vùi lấp trong biển
kiểm thử không liên quan sẽ rất khó tìm lại về sau.

### Một mối quan tâm trên mỗi tệp {#one-concern-per-file}

Nếu `tests/parser.vr` phình to vượt quá ~20 kiểm thử bao phủ nhiều mối quan tâm tách biệt
(ví dụ: bộ tách từ + bộ phân tích cú pháp + so sánh sai khác AST), hãy tách nó ra. Trình chạy
biên dịch theo mức độ từng tệp; tệp nhỏ hơn giúp vòng lặp chỉnh sửa diễn ra nhanh hơn.

## Các khẳng định — chọn đúng công cụ {#assertions-pick-the-right-one}

| Tình huống | Khẳng định |
|------------|------------|
| Vị từ logic (Boolean) | `assert(cond, "msg")` |
| Bằng nhau trên các kiểu `Eq` | `assert_eq(left, right)` |
| Khác nhau | `assert_ne(a, b)` |
| So sánh số thực dấu phẩy động | `assert_approx_eq(a, b, tol)` |
| Kiểm tra khoảng giá trị | `assert_between(v, lo, hi)` |
| Danh sách theo thứ tự tăng dần | `assert_is_sorted(&xs)` |
| Kiểm tra phần tử thuộc tập | `assert_contains(&xs, &needle)` |
| Kỳ vọng xảy ra panic | `catch_unwind(\|\| risky())` (từ `core.base.panic`) |
| Thành công cho Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Thất bại cho Optional/Result | `assert_none`, `assert_err` |

Chuỗi ký tự thứ ba trên `assert_eq` hoặc `assert_ne` cung cấp thông báo lỗi riêng cho kiểm thử đó.

### So sánh số thực dấu phẩy động — lỗi tuyệt đối không nên viết {#float-comparison-the-one-bug-to-never-write}

```verum
// Sai. 0.1 + 0.2 != 0.3 trên chuẩn IEEE 754. Kiểm thử này thất bại trên CPU thật.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Đúng.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Dung sai mặc định là `1e-9`; hãy siết chặt hoặc nới lỏng theo từng kiểm thử dựa trên
sai số kỳ vọng của phép toán.

### Thông báo tùy chỉnh — nói rõ điều gì sai, đừng chỉ nói điều gì thất bại {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// nhiễu — macro khẳng định vốn đã báo X != Y rồi
assert_eq(a, b, "values not equal");

// hữu ích — giờ tôi biết tại sao sự cố có thể đã xảy ra
assert_eq(a, b, f"sau khi nén dữ liệu chúng tôi kỳ vọng phép gộp lũy đẳng: {a} với {b}");
```

## `@test` so với `@property` — cây quyết định {#test-vs-property-a-decision-tree}

```
Hàm có nhận các tham số có kiểu ánh xạ được tới bộ sinh PBT
(Bool, Int, Int tinh chỉnh, Float, Text, Maybe, Result, List, Ordering, tuple) không?
├── Có
│   ├── Thuộc tính có dạng "với MỌI đầu vào trong miền X, P luôn đúng"?  →  @property
│   ├── Chỉ một vài trường hợp cụ thể?                                  →  @test_case (tham số hóa)
│   └── Một trường hợp chọn thủ công duy nhất?                          →  @test
└── Không (biến đổi trạng thái, phụ thuộc IO, bất đồng bộ, kiểu tùy biến chưa được PBT hỗ trợ)
    └── @test
```

**Ví dụ:**

```verum
// khẳng định về mọi số nguyên — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// các trường hợp biên chọn thủ công — @test_case chỉ nhận hằng vô hướng (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 quay vòng về Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// biến đổi trạng thái, không có tham số — @test thông thường
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Kiểm thử theo thuộc tính — thiết kế để thu gọn tối ưu {#property-tests-designing-for-shrinking}

Bộ khung kiểm thử sẽ thu gọn (shrink) mọi phản ví dụ xuống kích thước nhỏ nhất. Để có được các bước thu gọn
hữu ích, hãy viết thuộc tính sao cho **những đầu vào nhỏ hơn gây lỗi vẫn phải
hợp lệ**:

```verum
// Tốt — mọi Int đều là đầu vào hợp lệ, thu gọn tự do.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Chưa tốt — thuộc tính chỉ kích hoạt với danh sách không rỗng; bộ thu gọn không thể
// thu xs về [] vì lệnh return sớm, nên lỗi rơi vào bất kỳ độ dài nào
// mà RNG sinh ra, chứ không phải đầu vào lỗi nhỏ nhất.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Tốt — dựng một danh sách khác rỗng từ một phần tử đầu và phần đuôi tách biệt
// để mọi đầu vào được sinh ra đều hợp lệ và `tail` thu gọn tự do về [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Khi còn phân vân, hãy chạy `verum test --filter your_prop` hai lần và quan sát
các hạt giống (seed) trong cơ sở dữ liệu hồi quy. Nếu các lần thất bại lặp lại đều thu gọn về
cùng một giá trị tối thiểu, thuộc tính của bạn đã được thiết kế chuẩn.

### Chọn `runs` và `seed` {#picking-runs-and-seed}

```verum
// Mặc định — chạy `[test].proptest_cases` (mặc định là 256).
@property fn fast(x: Int) { … }
```

Cấu hình số lượng trường hợp kiểm thử và hạt giống phát lại tất định trong `verum.toml`
(`[test].proptest_cases` và `[test].property_seed = "0x..."`) hoặc thông qua
tùy chọn ghi đè trên CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Các đối số đặt tên theo từng kiểm thử như `@property(runs = ...)` hay
`@property(seed = ...)` hiện chưa được trình xử lý đối số thuộc tính
phân tích và sẽ bị bỏ qua khi chạy.)

## `@test_case` — kiểm thử dựa trên bảng đúng cách {#testcase-table-driven-tests-done-right}

Mỗi lời gọi `@test_case` sinh ra một kiểm thử `name[N]`. Trình chạy
báo cáo độc lập từng trường hợp — khi lỗi sẽ chỉ đích danh dòng nào sai.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — đếm ký tự chứ không đếm byte
@test_case("a\u{0301}", 2)      // ký tự tổ hợp: a + dấu phụ kết hợp
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Đầu ra:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← dòng ký tự tổ hợp
```

**Phản mẫu: vòng lặp `for` bên trong một kiểm thử:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Lỗi đầu tiên sẽ làm dừng vòng lặp; bạn không biết gì về các dòng tiếp theo
cho tới khi sửa xong dòng đầu. Với `@test_case`, mọi dòng đều chạy
độc lập và bạn nhìn thấy toàn bộ diện mạo lỗi chỉ trong một lần chạy.

## Bỏ qua kiểm thử — để lại dấu vết rõ ràng {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Chạy tất cả kiểm thử bao gồm cả kiểm thử bị bỏ qua:
```bash
verum test --include-ignored
```

*Chỉ* chạy các kiểm thử bị bỏ qua (ví dụ khi bạn đang phân loại đống kiểm thử chập chờn):
```bash
verum test --ignored
```

Tham số `reason` là văn bản tùy chọn; hãy luôn điền lý do để các kiểm thử bị bỏ qua
luôn tự giải thích được mục đích của mình.

## Lọc, khớp chính xác và lối thoát `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# khớp chuỗi con — nhanh nhưng rộng
verum test --filter parser

# khớp chính xác — khi bộ lọc chuỗi con khớp quá nhiều
verum test --filter "parser::handles_empty_input" --exact

# bộ lọc phủ định — loại trừ phần nào bị khớp chuỗi con quá rộng.
# Có thể lặp lại nhiều lần.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Logic lọc:
1. `--filter` giữ lại bất kỳ tên nào chứa chuỗi đã cho (hoặc khớp chính xác khi có `--exact`).
2. `--skip <PAT>` loại bỏ bất kỳ tên còn lại nào chứa `PAT`.
3. `--ignored` / `--include-ignored` tinh chỉnh thêm tập kiểm thử đang hoạt động.

## Chọn tầng thực thi — khi nào dùng tầng nào {#tier-choice-when-to-use-which}

`verum test --interp` (Tầng 0):

| Nên dùng cho | Không nên dùng cho |
|--------------|--------------------|
| Vòng lặp phát triển nội bộ nhanh | Kiểm thử tích hợp có gọi tiến trình con (subprocess) |
| Tái hiện lỗi `@property` kèm chẩn đoán đầy đủ | Đo độ bao phủ (`--coverage` nhắm tới bản dựng AOT) |
| Các kiểm thử gọi nhiều hàm nguyên thủy FFI | Kiểm tra lần cuối trước khi gộp nhánh |

`verum test --aot` (Tầng 1, mặc định):

| Nên dùng cho | Không nên dùng cho |
|--------------|--------------------|
| Cổng kiểm soát CI và xác thực SDK độc lập | Phản hồi nhanh cục bộ (thời gian khởi động LLVM là đáng kể) |
| Xác thực mã gốc tương đương bản phát hành | Tái hiện một kiểm thử đơn lẻ khi đang gỡ lỗi |
| Các khẳng định hiệu năng thực tế | Chỉnh sửa lặp tương tác liên tục |

Khi AOT và trình thông dịch cho kết quả khác nhau, chính sự khác biệt đó *là một lỗi*. Hãy gửi
báo cáo lỗi.

## Thực thi kiểm thử song song {#test-parallelism}

Trong `verum.toml`:

```toml
[test]
parallel     = true        # mặc định: true (đặt false để chạy tuần tự)
timeout_secs = 60          # mặc định: 60; 0 = không giới hạn thời gian mỗi kiểm thử
```

Ghi đè qua CLI cho số luồng khi `parallel = true` (mặc định, `--aot` dùng
2 luồng xử lý để giới hạn bộ nhớ LLVM đồng thời trong khi `--interp` dùng số CPU
của máy chủ):

```bash
verum test --test-threads 4    # giới hạn tối đa 4 worker
verum test --test-threads 1    # chạy tuần tự bất chấp [test].parallel
```

Thực thi song song được bật theo mặc định (`parallel = true`), nên các kiểm thử
không nên dùng chung trạng thái toàn cục có thể thay đổi. Nếu một bộ kiểm thử
phụ thuộc vào trạng thái ngoài dùng chung, hãy đặt `parallel = false` trong
`verum.toml` (hoặc truyền `--test-threads 1`) và ghi chú rõ lý do để có thể
loại trừ yếu tố đồng thời ngay lập tức khi phân loại lỗi.

### Kiểm thử bất đồng bộ {#async-tests}

Lưu ý rằng lớp bọc bộ khung (harness wrapper) do `verum test` sinh ra gọi mỗi hàm `@test`
một cách đồng bộ (`public fn {runner}() -> Int { {name}(); 0 }`),
vì vậy hãy điều phối logic bất đồng bộ một cách tường minh thông qua một hàm kiểm thử đồng bộ bọc ngoài hoặc
bộ thực thi runtime cục bộ thay vì kỳ vọng `@test` tự động poll một `async fn` trần,
và hãy khẳng định các giá trị `Result` một cách tường minh (một `@test` trả về `()`
không thể lan truyền lỗi bằng `?`):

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

Cần đồng hồ giả hoặc ngữ cảnh chỉ dùng cho kiểm thử? Xem **[Sổ tay thực chiến → Các mẫu
phục hồi](/vi/docs/cookbook/resilience)** để biết mẫu kiểm thử với đồng hồ giả.

## Tích hợp CI {#ci-integration}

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

Cho Code Scanning / SARIF:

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

### CI cổ điển / hỗ trợ TAP (Jenkins, BuildKite, v.v.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Bảng điều khiển tùy chỉnh (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Lược đồ JSON ổn định và tuân theo `verum-pbt-regressions/v1` cho
cơ sở dữ liệu hồi quy cùng một lược đồ kết quả benchmark tương ứng. Hãy so sánh sai khác giữa
các lần chạy trong CI để phát hiện suy giảm hiệu năng trước khi mã được gộp.

## Độ bao phủ mã {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` gắn bộ đếm cho các tệp nhị phân kiểm thử AOT bằng một mảng bộ đếm số lần vào
theo từng hàm và báo cáo có bao nhiêu hàm đã được gắn bộ đếm. Việc xuất các bộ đếm đó
sang các định dạng hồ sơ bên ngoài (như `.profraw` / `llvm-cov`) hiện chưa được
cài đặt; xem **[Công cụ → Kiểm thử (Độ bao phủ)](/vi/docs/tooling/testing#coverage)**
để biết phạm vi chính xác.

### Cần theo dõi những gì {#what-to-track}

Khi đánh giá mức độ kỹ lưỡng của kiểm thử, hãy ưu tiên **độ bao phủ nhánh** hơn độ bao phủ
dòng thuần túy: một nhánh `match` chỉ có một câu lệnh vẫn có thể được phủ bởi một đầu vào
trong khi che giấu một nhánh con chưa được kiểm thử. Đối với các dự án có sử dụng kiểm chứng,
hãy kết hợp kiểm thử nhánh với hợp đồng tinh chỉnh và bộ sinh `@property`.

## Đo hiệu năng — khi nào, cái gì, như thế nào {#benchmarking-when-what-how}

### Khi nào nên viết một `@bench` {#when-to-write-a-bench}

- Hàm nằm trên đường nóng (hot path) — nó xuất hiện trên biểu đồ ngọn lửa `--profile` hoặc chiếm
  tỷ lệ đáng kể trong một bài đo hiệu năng mà bạn quan tâm.
- Hàm có một phương án thay thế chậm hơn đã biết mà bạn muốn chứng minh
  sự vượt trội (ví dụ: "nối chuỗi chậm hơn 5× so với dùng Builder").
- Bạn đang bảo vệ trước nguy cơ suy giảm hiệu năng trên một đường nóng cụ thể bằng
  bài kiểm tra đường cơ sở trên CI.

### Khi nào KHÔNG nên viết `@bench` {#when-not-to-write-a-bench}

- Hàm không phải điểm nóng. Công sức viết bench = nhiễu.
- Phương sai quá lớn đến mức khoảng tin cậy ±CI95 hiển thị rộng hơn
  mức suy giảm bạn muốn phát hiện. Hãy giảm phương sai trước.
- Hàm thực hiện I/O hoặc lời gọi hệ thống — những tác vụ đó làm lu mờ mọi thứ chúng ta đo
  trong thân hàm. Chỉ dùng micro-bench cho tính toán thuần túy.

### Quy ước {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // phân bổ chi phí mỗi vòng lặp

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Chọn `ITERS` sao cho một lần gọi `@bench` chạy trong khoảng ~1–10 ms. Quá
ngắn thì nhiễu từ bộ định thời sẽ lấn át; quá dài thì bạn không thể lặp nhanh
chu trình sửa-và-đo.

Đối với đo hiệu năng ở chế độ trình thông dịch (`--interp`), bộ khung sẽ tắt
giới hạn 100 triệu chỉ thị VBC — xem **[Công cụ → Kiểm thử theo
thuộc tính](/vi/docs/tooling/property-testing#gotchas)**.

### Đường cơ sở {#baselines}

```bash
# Lưu một đường cơ sở để mọi người có thể so sánh đối chiếu
verum bench --aot --save-baseline main

# Sau khi bạn chỉnh sửa, so sánh với đường cơ sở đã lưu (bản so sánh dễ đọc cho người dùng;
# lưu ý rằng `--format json` sẽ ẩn đầu ra so sánh đường cơ sở và `BenchResult`
# không có trường `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Kiểm định ý nghĩa thống kê: một sự suy giảm hiệu năng chỉ bị đánh dấu khi (a) trung vị
dịch chuyển vượt quá ngưỡng nhiễu VÀ (b) khoảng tin cậy 95 % của bản hiện tại
và đường cơ sở không giao nhau. Cả hai điều kiện phải đồng thời thỏa mãn.

## Quy trình làm việc với cơ sở dữ liệu hồi quy {#regression-db-workflow}

Hãy commit `target/test/pbt-regressions.json` (đây là tệp JSON nhỏ và ổn định).
Một lần chạy CI trên bản sao mã nguồn mới tinh sẽ chạy lại mọi hạt giống lỗi trong lịch sử
**trước tiên** trước khi sinh hạt giống mới — bộ kiểm thử của bạn *ghi nhớ* được
các lỗi trong quá khứ.

Khi một hạt giống trong cơ sở dữ liệu hồi quy chạy qua (vì lỗi đã được sửa),
mục đó sẽ tự động bị cắt tỉa. Sửa được một lỗi = bớt đi một dòng trong DB, không cần bảo trì thủ công.

Nếu DB trở nên cồng kềnh sau một đợt tái cấu trúc lớn:
```bash
rm target/test/pbt-regressions.json   # xóa sạch; tự tái tạo từ lần lỗi tiếp theo
```

## Giả lập và đối tượng giả {#mocks-and-fakes}

Hệ thống ngữ cảnh của Verum xử lý trực tiếp việc tiêm phụ thuộc (dependency injection). Hãy định nghĩa một
bản cài đặt giả cho một ngữ cảnh và gắn nó trong phạm vi của một kiểm thử
bằng `provide`:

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

// mã nguồn chính
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// kiểm thử
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Một khối phạm vi `provide Database = fake { ... }` gắn ngữ cảnh giả
cho phần thân của nó và khôi phục trình cung cấp bên ngoài khi thoát khối. Hãy dùng mẫu này
cho các kiểm thử tất định làm việc với `using [Logger]`, `using [Clock]`,
`using [Random]` và các ngữ cảnh tương tự.

## Các phản mẫu phổ biến {#common-anti-patterns}

### Kiểm thử = mã nguồn sản phẩm được rắc thêm `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// TỆ — gắn chặt logic: viết lại y hệt mã sản phẩm như thế này sẽ không bắt được
// chính lớp lỗi đang tồn tại trong mã sản phẩm.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Một kiểm thử phải *độc lập* với mã nguồn sản phẩm. Hãy kiểm thử dựa trên một
**mô hình** — một bản tham chiếu chậm nhưng hiển nhiên đúng, một kết quả tính tay kỳ vọng,
hoặc một bất biến toán học. Nếu bạn thấy mình đang tự cài đặt lại
logic sản phẩm ngay bên trong bài kiểm thử, thì bạn không thực sự đang kiểm thử.

### Dùng lệnh ngủ trong kiểm thử {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Một lệnh `sleep` chính là điều kiện tranh chấp (race condition) ẩn phụ thuộc vào những gì máy bạn
đang chạy lúc đó. Hãy dẫn dắt hệ thống tới một trạng thái xác định (bằng cơ chế
đồng bộ hóa, vòng lặp thăm dò có thời gian chờ, hoặc đồng hồ giả) rồi kiểm tra
trạng thái đó.

### Vô hiệu hóa kiểm thử chập chờn bằng cách xóa bỏ {#disabling-a-flaky-test-by-deletion}

Bài kiểm thử chính là con chim hoàng yến báo động. Đừng giết nó. `@ignore("requires external
platform fixture")` giữ cho lỗi vẫn hiển thị trong `--list` và trong các lần chạy
`--include-ignored` mà không làm hỏng CI. Sau đó *hãy sửa lỗi đó.*

### Giấu logic trong hàm trợ giúp kiểm thử {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 dòng thiết lập */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Hàm trợ giúp thì tốt; nhưng hàm trợ giúp giấu đi logic rẽ nhánh khỏi thân
bài kiểm thử thì không. Nếu `make_request` tự có cây quyết định riêng, các kiểm thử
trên thực chất đang kiểm thử hàm trợ giúp, chứ không phải hệ thống của bạn.

## Mẹo hiệu năng cho chính bộ kiểm thử {#performance-tips-for-the-test-suite-itself}

- **Biên dịch mỗi tệp kiểm thử đúng một lần.** Trình chạy tự động làm việc này;
  đừng `mount` cả cây phụ thuộc bắc cầu khổng lồ chỉ để gọi một hàm trợ giúp.
- **Các khẳng định chỉ dành cho `--release`** thuộc về `@cfg(debug_assertions)`,
  không đặt trong kiểm thử. Hãy giữ cho kiểm thử chạy nhanh khi phát triển.
- **Dữ liệu mẫu lớn** đặt trong `tests/fixtures/`, nạp bằng
  `fs.read_to_string`. Đừng dán một chuỗi JSON 10K dòng trực tiếp vào
  tệp kiểm thử — bộ phân tích cú pháp phải gánh chi phí đó trong mọi lần biên dịch lại.
- **Nhóm các kiểm thử liên quan lại** để tệp có ít lệnh import hơn.
  20 kiểm thử dùng chung một mô-đun được mount biên dịch nhanh hơn 20 tệp riêng lẻ
  mà mỗi tệp tự mount bản sao của riêng mình.
- **Đặt kích thước hợp lý cho `[test].proptest_cases`.** Mặc định 256 trường hợp
  chạy nhanh cho các vòng lặp phát triển; tăng giá trị này cho CI hàng đêm qua
  `-Z test.proptest_cases=10000`.

## Xem thêm {#see-also}

- **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)** — tài liệu tham chiếu ở mức cờ lệnh.
- **[Công cụ → Kiểm thử theo thuộc tính](/vi/docs/tooling/property-testing)** — tìm hiểu chuyên sâu về PBT.
- **[Tham chiếu → Các lệnh CLI](/vi/docs/reference/cli-commands#verum-test)** — mọi cờ lệnh.
- **[Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry#testing)** — mọi thuộc tính.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** — lược đồ `[test]`.
- **[Chuyển đổi từ Rust → kiểm thử](/vi/docs/migrating/from-rust#testing)** — bảng đối chiếu nhanh `cargo test` ↔ `verum test`.
