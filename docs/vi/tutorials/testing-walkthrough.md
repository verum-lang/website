---
sidebar_position: 12
title: "Hướng dẫn thực hành kiểm thử"
description: "Tài liệu Verum: Hướng dẫn thực hành kiểm thử."
locale: "vi"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/vi/docs/tutorials/testing-walkthrough"
---

# Hướng dẫn thực hành kiểm thử — từ con số không đến bộ kiểm thử hoàn chỉnh {#testing-walkthrough-from-zero-to-a-mature-suite}

Một bài hướng dẫn thực hành trực tiếp: chúng ta sẽ xây dựng một cog tiện ích xử lý văn bản nhỏ và phát triển bộ kiểm thử của nó từ một khẳng định đơn giản ban đầu, đi qua kiểm thử dựa trên tính chất (property-based testing), các trường hợp tham số hóa, khóa lỗi hồi quy, benchmark, và xuất kết quả cho CI. Mọi đoạn mã đều biên dịch được với tệp thực thi `verum` đi kèm — không có cú pháp giả định.

Nếu bạn muốn xem tài liệu tham chiếu thay vì đi theo từng bước thực hành, hãy chuyển thẳng tới **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**.

## Bắt đầu nhanh {#quick-start}

Chạy một phép kiểm tra tiện ích văn bản độc lập minh họa cả các khẳng định cụ thể lẫn tính chất lũy đẳng trước khi khởi tạo một dự án `verum test` đầy đủ:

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

## Thiết lập {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Chúng ta sẽ xây dựng một thư viện xử lý văn bản nhỏ gọn gồm: `reverse`, `is_palindrome`, `title_case`. Hãy thay nội dung `src/lib.vr` bằng đoạn mã sau:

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

Hãy để ý lỗi tinh vi ẩn trong `title_case`: chúng ta đã cố bỏ qua việc viết hoa các ký tự vốn đã viết hoa, điều này vô tình đẩy chúng vào nhánh `else` và chuyển chúng thành chữ thường. Bước 4 sẽ để kiểm thử dựa trên tính chất tự động phát hiện và thu gọn (shrink) lỗi này.

Hãy xóa tệp `tests/lib_test.vr` được tạo sẵn trước khi thêm các tệp kiểm thử của chúng ta.

## Bước 1 — `@test` đầu tiên {#step-1-the-first-test}

Tạo tệp `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Chạy kiểm thử:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Hai điều cần lưu ý:

- Trình chạy kiểm thử tìm thấy `reverse_hello` nhờ thuộc tính `@test`, và đặt tên nó là `reverse::reverse_hello` (`tệp::hàm`).
- Tầng AOT mặc định biên dịch một tệp thực thi native cho mỗi tệp kiểm thử. Để có vòng lặp phản hồi nhanh khi phát triển, hãy dùng `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Bước 2 — nhiều trường hợp với `@test_case` {#step-2-many-cases-with-testcase}

Chúng ta có thể viết `reverse_world`, `reverse_empty`, … thành các hàm riêng lẻ. Nhưng cách tốt hơn là xếp chồng nhiều `@test_case` lên cùng một hàm và để trình chạy tự mở rộng chúng.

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

Mỗi trường hợp trở thành một tên kiểm thử riêng biệt:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Nếu dòng 3 thất bại, bạn sẽ thấy `reverse::reverse_table[3] ... FAILED` — bạn không cần đọc chi tiết lỗi mới biết dòng nào bị hỏng. Hãy so sánh với phản mẫu (anti-pattern) dùng một vòng lặp `for` lớn: lỗi đầu tiên sẽ làm dừng vòng lặp và che khuất mọi dòng phía sau.

Việc lọc riêng một dòng hoạt động bằng phép so sánh bằng chuỗi chính xác:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Bước 3 — kiểm thử tính chất đầu tiên {#step-3-the-first-property-test}

Ta nhận thấy rằng `reverse(reverse(x)) == x` *với mọi Text*. Đó là một tính chất — hãy để bộ khung kiểm thử cấp các đầu vào ngẫu nhiên (mặc định 256 trường hợp, được cấu hình qua `[test].proptest_cases` trong `verum.toml`):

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

Bộ khung kiểm thử sinh ra các chuỗi ngẫu nhiên từ trình sinh `Text` (gồm các ký tự ASCII in được cũng như các điểm mã Unicode nhiều byte).

Nếu bạn muốn thăm dò kỹ lưỡng hơn:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Bước 4 — tìm lỗi bằng PBT {#step-4-find-a-bug-with-pbt}

Bây giờ hãy kiểm thử `is_palindrome` và `title_case`. Tạo `tests/props.vr`:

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

Chạy kiểm thử:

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

Bộ khung kiểm thử đã thực hiện:

1. Sinh các chuỗi ngẫu nhiên cho tới khi một chuỗi phá vỡ tính chất (lần lặp thứ 4).
2. Thu gọn đầu vào gây lỗi dài 16 ký tự xuống còn một ký tự duy nhất `("c")`.
3. Lưu hạt giống (seed) vào `target/test/pbt-regressions.json`.
4. In ra lệnh chạy lại chỉ trên một dòng.

Kiểm tra hạt giống đã lưu:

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

Hãy commit tệp này. Kể từ giờ trở đi, mọi lần chạy CI sẽ **phát lại hạt giống này trước tiên**; nếu lỗi tái xuất hiện, bộ kiểm thử của bạn sẽ bắt được ngay lập tức.

## Bước 5 — sửa lỗi, quan sát CSDL tự rút gọn {#step-5-fix-the-bug-watch-the-db-prune}

Đầu vào đã thu gọn `("c")` phơi bày ngay sai sót: lượt chạy 1 biến `"c"` thành `"C"`, và ở lượt chạy 2 biểu thức `start_of_word && !c.is_uppercase()` cho giá trị `false`, nên nhánh `else` chuyển `"C"` thành `"c"`. Hãy sửa `title_case` trong `src/lib.vr`:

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

Chạy lại:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Hạt giống trong CSDL hồi quy được phát lại trước tiên (vẫn ghim vào hạt giống từng gây lỗi), bản sửa lỗi đã vượt qua nó, và mục ghi đó được **tự động loại bỏ**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

CSDL chỉ lưu các hạt giống *hiện đang thất bại*. Khi đã sửa lỗi, bạn không cần dọn dẹp thủ công.

## Bước 6 — trình sinh có cận dựa trên kiểu tinh chỉnh {#step-6-bounded-refinement-driven-generators}

Thêm một kiểm thử có ràng buộc độ dài:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Đoạn mã đó đã rất súc tích. Nhưng giả sử bạn muốn kiểm thử một hàm *yêu cầu* các đầu vào nhỏ. Kiểu tinh chỉnh sẽ cung cấp ràng buộc trực tiếp cho trình sinh:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Tinh chỉnh thủ công cho n nhỏ; được kiểm tra cận bởi kiểu.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Trình sinh đọc `Int{ it >= 1 && it <= 64 }` và phát ra các giá trị nằm trong cận đó; bộ thu gọn cũng luôn giữ giá trị trong cận này. Không cần mã dư thừa.

## Bước 7 — khóa chặt lỗi hồi quy với `seed` {#step-7-locking-down-a-regression-with-seed}

Giả sử lỗi `title_case` quay trở lại sau một đợt tái cấu trúc. Sau khi sửa, bạn muốn lưu cứng *chính xác* hạt giống lịch sử đó vào bộ kiểm thử mãi mãi:

```verum
// Kiểm thử hồi quy — viết hoa ký tự đầu từ trong title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Khi đã đặt `seed`, bộ khung kiểm thử chỉ chạy *đúng một lần lặp* với hạt giống đó. Về bản chất, nó tương đương một `@test` kèm dữ liệu đầu vào lịch sử được ghi lại rõ ràng.

## Bước 8 — chủ động chọn tầng thực thi {#step-8-pick-a-tier-on-purpose}

Tầng mặc định là AOT. Hãy dùng `--interp` để nhận phản hồi nhanh trong lúc lập trình, và `--aot` cho bản dựng mà CI chạy:

```bash
verum test --interp                       # chu kỳ phát triển
verum test --interp --filter title_case   # tập trung vào một khu vực
verum test --aot                          # kiểm tra nhanh trước khi merge
verum test --aot --coverage               # gắn bộ đếm đi vào theo từng hàm
```

`--coverage` gắn cho các tệp nhị phân kiểm thử AOT các bộ đếm đi vào theo từng
hàm và báo cáo số lượng hàm đã được gắn bộ đếm (tính năng xuất ra các định
dạng bên ngoài như `.profraw` / `llvm-cov` chưa được triển khai). Kiểm thử
tính chất **luôn** chạy qua trình thông dịch bất kể cờ `--tier` — xem
**[Công cụ → Kiểm thử tính chất](/vi/docs/tooling/property-testing#how-a-property-is-run)**.

## Bước 9 — tích hợp vào CI {#step-9-wire-it-into-ci}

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

Đối với Code Scanning (lỗi hiển thị trực tiếp trên diff của PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Đối với hạ tầng hỗ trợ TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Đừng quên commit `target/test/pbt-regressions.json` — đó là một tệp JSON nhỏ giúp khóa chặt mọi lỗi PBT trong quá khứ vào bộ kiểm thử vĩnh viễn.

## Bước 10 — viết benchmark {#step-10-write-a-benchmark}

Để đo chi phí của `reverse`, hãy chạy lặp lại hàm này trên cùng một đầu vào và so sánh kết quả giữa các thay đổi. `verum bench` gọi lặp lại từng hàm `@bench` không tham số qua các pha làm nóng (warm-up) và đo lường:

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

Lưu một đường cơ sở (baseline) trước khi tối ưu hóa:

```bash
verum bench --aot --save-baseline pre-opt
```

Sau khi thay đổi, so sánh với đường cơ sở đó:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Bộ khung benchmark chỉ báo hiệu suy giảm hiệu năng khi mức thay đổi vượt quá 5% VÀ các khoảng tin cậy 95% của kết quả hiện tại và đường cơ sở không chồng lấp — cả hai điều kiện phải cùng thỏa mãn, nhờ đó các lần chạy nhiễu đơn lẻ không gây báo động giả.

## Bước 11 — gỡ lỗi một trường hợp thất bại cụ thể {#step-11-debugging-a-specific-failure}

Hạt giống được in ra ở mỗi lần thất bại giúp việc tái hiện lỗi chỉ gói gọn trong một dòng lệnh:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Đi sâu hơn với trình thông dịch tương tác — in các giá trị trung gian để khoanh vùng nguyên nhân:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // một lần lặp duy nhất -> an toàn khi in
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

Cờ `--nocapture` cho phép các lệnh `print` xuất thẳng ra terminal của bạn.

## Bước 12 — tổng hợp các lệnh thường dùng {#step-12-summary-of-muscle-memory}

| Tác vụ | Lệnh |
|--------|------|
| Phản hồi nhanh tại máy cục bộ | `verum test --interp` |
| Chỉ chạy một kiểm thử | `verum test --interp --filter foo` |
| Phát lại đúng một tính chất thất bại | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Trước khi merge | `verum test --aot` |
| Liệt kê các kiểm thử tìm thấy | `verum test --list` |
| Chỉ chạy các kiểm thử bị bỏ qua | `verum test --ignored` |
| Chạy tất cả gồm cả bị bỏ qua | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Độ phủ mã (coverage) | `verum test --aot --coverage` |
| Lưu đường cơ sở benchmark | `verum bench --aot --save-baseline main` |
| So sánh với đường cơ sở | `verum bench --aot --baseline main` |

## Bước tiếp theo {#what-next}

- **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)** — tài liệu tham chiếu đầy đủ.
- **[Công cụ → Kiểm thử tính chất](/vi/docs/tooling/property-testing)** — phân tích chuyên sâu về trình sinh và bộ thu gọn.
- **[Hướng dẫn → Thực hành tốt khi kiểm thử](/vi/docs/guides/testing-best-practices)** — quy ước thiết kế và các phản mẫu cần tránh.
- **[Tham chiếu → Lệnh CLI](/vi/docs/reference/cli-commands#verum-test)** — mọi tùy chọn dòng lệnh.
- **[Tham chiếu → Danh mục thuộc tính](/vi/docs/reference/attribute-registry#testing)** — mọi thuộc tính kiểm thử.
