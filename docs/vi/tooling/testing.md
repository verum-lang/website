---
sidebar_position: 8
title: Kiểm thử
description: "Tài liệu Verum: Kiểm thử."
locale: "vi"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/vi/docs/tooling/testing"
---

# Kiểm thử trong Verum {#testing-in-verum}

Hệ thống kiểm thử của Verum được tích hợp trực tiếp vào tệp nhị phân `verum`.
Bạn không cần cài đặt trình chạy kiểm thử riêng, không cần khởi tạo tệp cấu
hình, và cũng không có sự phân mảnh kiểu `cargo test`, `nextest`, `proptest`,
`insta`, `criterion` hay `tap-junit` — mọi phong cách kiểm thử mà một cơ sở
mã nguồn sản xuất cần đều có thể truy cập từ một lệnh duy nhất.

Mọi ví dụ trên trang này đều sử dụng các thuộc tính chuẩn, khẳng định từ thư
viện chuẩn và các cờ CLI được `verum test` cùng `verum bench` chấp nhận. Mỗi
mục đều có liên kết tới tài liệu tham chiếu chuyên sâu hơn khi cần.

```bash
verum test                    # chạy mọi @test, @property, @test_case
verum test --interp           # tương tự, nhưng qua trình thông dịch Tầng 0
verum test --list             # không chạy, chỉ in những gì đã khám phá được
verum test --format junit     # xuất JUnit XML cho CI
verum bench                   # chạy mọi @bench với lấy mẫu theo ngân sách thời gian
```

## Bắt đầu nhanh {#quick-start}

Kiểm tra hành vi biên bằng các hàm dựng sẵn `assert_eq` và `assert_ne` của Verum
(không có hậu tố macro `!`) trước khi tổ chức các trường hợp dưới `@test`:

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

## Chọn phong cách kiểm thử hoặc kiểm chứng {#choosing-a-testing-style}

| Cơ chế | Phạm vi | Khi nào nên dùng |
|---|---|---|
| `@test` | Ví dụ cụ thể / hồi quy | Các kịch bản cụ thể, trường hợp biên, luồng tích hợp trong `tests/` |
| `@test_case(...)` | Bảng tham số hóa | Chạy một thân khẳng định qua các hàng đầu vào/đầu ra được tuyển chọn |
| `@property` | Ngẫu nhiên hóa (mặc định `256` ca + thu gọn) | Định luật đại số, kiểm tra khứ hồi (round-trip), bất biến trên miền đầu vào rộng |
| `@bench` | Lấy mẫu thống kê theo ngân sách thời gian | Theo dõi hiệu năng và so sánh cơ sở qua `verum bench` |
| `verum verify` | Chứng minh SMT vét cạn | Bảo đảm toán học (`requires`, `ensures`, kiểu tinh chỉnh) trên *mọi* đầu vào |

## Khám phá kiểm thử {#discovery}

Chỉ khi gói có tên `core` và nằm trong thư mục `core/` chứa `mod.vr` thì Verum mới tìm thêm trong `../core-tests/`.

`verum test` duyệt đệ quy `tests/*.vr` và `core-tests/*.vr` và thu thập:

| Thuộc tính | Trở thành gì |
|------------|--------------|
| `@test fn f() { … }` | một mục kiểm thử có tên `modulename::f` |
| `@property fn f(args…) { … }` | một mục **kiểm thử dựa trên thuộc tính (property-based)** — khung kiểm thử cấp dữ liệu đầu vào ngẫu nhiên và thu gọn (shrink) khi thất bại |
| `@test_case(args…)` trên một hàm | N mục, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | mục vẫn hiện diện nhưng mặc định được bỏ qua |
| kiểm thử toàn tệp (tệp có `fn main()` và không có `@test`, `@test_case` hay `@property`) | một mục đặt tên theo tệp |

Nếu một fixture trong `tests/` chứa một gói có `Verum.toml` hoặc `verum.toml`
riêng, quá trình khám phá sẽ bỏ qua thư mục dựng `target/` của gói đó. Bạn
vẫn có thể dùng `tests/target/` cho mã nguồn kiểm thử thông thường khi `tests/`
không có tệp kê khai gói.

Trình chạy phân tích cú pháp từng tệp và đánh giá `@cfg` trước khi liệt kê
hoặc chạy kiểm thử. Chế độ kiểm thử bật `@cfg(test)`. Danh sách
`[features].default` trong tệp kê khai cung cấp các tính năng được bật. Một
kiểm thử bị vô hiệu hóa không để lại mục nào, ngay cả khi cùng tệp đó định
nghĩa một hàm trợ giúp `main`. Nếu mọi kiểm thử đều bị vô hiệu hóa, bộ kiểm thử
JSON và bản tóm tắt sẽ báo cáo không có kiểm thử nào.

Trình thông dịch biên dịch riêng từng tệp kiểm thử. Hai tệp trong `tests/` hoặc
`core-tests/` đều có thể định nghĩa `main` và các hàm trợ giúp riêng tư trùng
tên nhau. Việc chạy một kịch bản ở thư mục gốc của gói không nạp các thư mục
kiểm thử này làm mô-đun ứng dụng. Một thư mục như `src/tests/` vẫn thuộc về
ứng dụng.

Hãy dùng `src/lib.vr` cho các khai báo dùng chung với kiểm thử. Trong một gói
chỉ có `src/main.vr` làm điểm vào mã nguồn, một tệp kiểm thử tự định nghĩa
`main` sẽ chạy độc lập với điểm vào ứng dụng. Một tệp kiểm thử không có `main`
có thể sử dụng các khai báo từ điểm vào ứng dụng.

Lỗi cú pháp và điều kiện `@cfg` sai định dạng sẽ làm dừng quá trình khám phá.
Thông báo sẽ trỏ tới dòng và cột trong tệp mà trình chạy đã phân tích cú pháp.
Phần thân bị thiếu hoặc mơ hồ sẽ gây lỗi biên dịch khi kiểm thử chạy. Trình
thông dịch kiểm tra khai báo được chọn trong tệp nguồn của nó, kể cả khi một
mô-đun khác định nghĩa hàm trùng tên.

Để kiểm tra danh sách kiểm thử đang hoạt động, hãy chạy một trong hai lệnh sau.

```bash
verum test --list
verum test --list --format json     # định dạng máy đọc được
```

## Các tầng thực thi {#execution-tiers}

Giống như `verum run`, trình chạy kiểm thử có thể điều khiển trình thông dịch
VBC (mã byte Verum) hoặc tệp nhị phân gốc được biên dịch AOT. Chúng hành xử
giống hệt nhau với các kiểm thử đạt; sự khác biệt nằm ở cách báo cáo chế độ lỗi
và hiệu năng:

|  | Trình thông dịch (`--interp`) | AOT (`--aot`, mặc định) |
|--|-------------------------------|-------------------------|
| Cách kiểm thử chạy | biên dịch mã nguồn đã kiểm tra → VBC | biên dịch tệp → tệp nhị phân gốc → khởi chạy tiến trình |
| Báo cáo panic | Enum `Panic` của Verum, chẩn đoán đầy đủ từ trình thông dịch | mã thoát + stdout/stderr được ghi lại |
| `@property` | Được hỗ trợ (tầng duy nhất hỗ trợ PBT — việc chèn đối số theo từng lần lặp đòi hỏi khởi tạo `Value` trong tiến trình) | tự động hạ cấp sang trình thông dịch |
| Độ phủ (`--coverage`) | không áp dụng | gắn bộ đếm đầu vào theo từng hàm (chỉ trong bộ nhớ; không xuất hồ sơ ra đĩa) |
| Cách dùng điển hình | lặp nhanh tại máy cục bộ, tái hiện lỗi chập chờn | CI, xác thực bản phát hành |

`--interp` — Khi chọn nhiều tệp kiểm thử, Verum thường khởi chạy một tiến trình riêng cho mỗi tệp.

Cả `--interp` và `--aot` đều chạy trực tiếp trên kho lưu trữ thư viện chuẩn đã
biên dịch trước được nhúng trong tệp nhị phân `verum` (`runtime.vbca` và
`runtime.core_metadata`), nên các tệp nhị phân SDK độc lập thực thi kiểm thử
mà không cần thư mục nguồn `core/` đi kèm.

Các lần chạy `--interp` và `--aot` dùng cùng thư mục trạng thái chia sẻ hai vị trí xử lý. Dùng `--test-threads 1` để chạy tuần tự bộ kiểm thử. Mỗi yêu cầu cấp vị trí có thể chờ tối đa 120 giây. Tệp khóa mặc định nằm trong `~/.verum/state/test-workers`. Đặt `VERUM_STATE_DIR` thành đường dẫn tuyệt đối để thay đổi thư mục trạng thái.

`verum test --interp` kiểm tra kiểu và biên dịch tệp kiểm thử được chọn, gốc
cog (`src/lib.vr` hoặc `src/main.vr` khi có mặt), và các mô-đun anh em trong
`src` mà nó nhập vào. Một hàm gốc có thể dùng kiểu anh em trong chữ ký của
mình, gọi hàm anh em, hoặc trả về giá trị được tính bằng `@const`. Lỗi không
khớp kiểu sẽ trỏ tới dòng vi phạm, ngay cả trong một hàm anh em mà kiểm thử
không bao giờ gọi tới. Một tệp gốc sai định dạng cũng chặn kiểm thử trước khi
thực thi. Các kiểm thử bị bỏ qua được chọn bằng `--ignored` hoặc
`--include-ignored` cũng đi qua bước kiểm tra tương tự.

Các cờ CLI giống hệt với `verum run`:

```bash
verum test --interp                  # Tầng 0
verum test --aot                     # Tầng 1 (mặc định)
verum test --tier interpret          # dạng đầy đủ, tương đương --interp
```

Bạn cũng có thể ghim giá trị mặc định trong `verum.toml`:

```toml
[codegen]
tier = "interpret"     # tầng ưu tiên trên toàn dự án

[test]
parallel = true        # chạy các kiểm thử hoạt động trên rayon pool
timeout_secs = 30      # kết thúc các kiểm thử chạy quá thời gian này
deny_warnings = true   # biên dịch với -D warnings
coverage = false
```

## Lọc kiểm thử {#filtering}

Đầy đủ các cách lọc quen thuộc từ `cargo test` / libtest:

```bash
verum test --filter my_module        # khớp chuỗi con trên tên
verum test --filter foo --exact      # yêu cầu khớp chính xác toàn bộ
verum test --skip slow               # loại trừ theo chuỗi con (có thể lặp lại)
verum test --include-ignored         # chạy cả các mục gắn @ignore
verum test --ignored                 # CHỈ chạy các mục gắn @ignore
```

## Định dạng đầu ra — `verum test` {#output-formats}

Một cờ duy nhất chuyển đổi cách trình bày; trình chạy thu thập kết quả và
xuất ra định dạng tuần tự hóa đã chọn. Các định dạng được chia thành hai nhóm:

**Hướng tới con người** (mặc định `pretty`, thay thế `terse`):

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

**Hướng tới máy đọc** — lược bỏ phần mở đầu và xuất ra một tài liệu duy nhất
có thể phân tích cú pháp:

| `--format …` | Hệ thống tiêu thụ |
|--------------|-------------------|
| `json` | JSON phân tách bằng dòng mới với một sự kiện `suite`, một sự kiện `test` có tên cho từng kết quả và một sự kiện `summary` cuối cùng. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 kèm các khối lỗi YAML — các trình điều phối CI cổ điển, chuỗi công cụ Perl, `prove`, và hầu hết bảng điều khiển doanh nghiệp. |
| `sarif` | SARIF 2.1.0 — tải lên GitHub Code Scanning, bảng điều khiển bảo mật Azure DevOps, các pipeline tổng hợp phân tích tĩnh. |

Một kiểm thử đã thực thi báo cáo `outcome` và `duration_ms` của nó. Trường hợp
từ chối biên dịch có kết quả `compile-error`. Trường `error` của nó chứa lý do
từ trình biên dịch, bao gồm mã chẩn đoán nguồn và thông điệp khi có sẵn. Với
các khai báo hàm có thể gọi xung đột nhau (ví dụ: khi một tệp kiểm thử khai
báo lại một hàm trợ giúp đã định nghĩa trong `src/main.vr`), cả `--interp` và
`--aot` đều báo cáo cả hai vị trí nguồn vật lý `file:line:column` trong đầu ra
`pretty` và `json` mà không làm lộ định danh hàm nội bộ.
`stdout` và `stderr` được ghi lại sẽ xuất hiện khi không rỗng. Một lỗi AOT cô
lập bao gồm `exit_code` hoặc `signal` Unix của tiến trình kiểm thử khi biết
được. Một worker gặp lỗi trước khi tạo ra trạng thái kiểm thử gốc sẽ báo cáo
tình trạng kết thúc của chính nó.

Ví dụ (rút gọn):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Khẳng định {#assertions}

Từ `core.base.panic` — được nhập tự động, không cần khai báo rườm rà:

```verum
// Cốt lõi
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Bổ sung cho kiểm thử chất lượng tham chiếu
assert_approx_eq(left, right, 1e-9);              // So sánh Float (dung sai theo vị trí)
assert_between(value, lo, hi);                    // khoảng đóng [lo, hi]
assert_is_sorted(&list);                          // thứ tự tăng dần
assert_contains(&list, &needle);                  // kiểm tra phần tử thuộc tập
```

Mọi khẳng định đều gây panic khi thất bại với tiền tố thông báo ổn định;
trình chạy đọc `InterpreterError.Panic` thu được hoặc mã thoát tiến trình 1
và phân loại kiểm thử đó là thất bại.

:::caution{title="Dùng catch_unwind để khẳng định các panic kỳ vọng"}
Đối với các kiểm thử kỳ vọng xảy ra panic, hãy gọi trực tiếp `catch_unwind`
thay vì gọi `assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Phần thân closure phải tạo ra một kiểu biểu thức cụ thể. Một khối kết thúc bằng
dấu chấm phẩy — `|| { something_bad(); }` — không ràng buộc được kiểu trả về
tổng quát và bị từ chối với lỗi `expected '_', found 'Unit'`; hãy kết thúc các
khối trả về unit bằng `()` tường minh. Các bẫy thực thi như chia cho không sẽ
hủy tiến trình (abort) thay vì giải phóng ngăn xếp (unwind), nên `catch_unwind`
không chặn được chúng.
:::

## Kiểm thử dựa trên thuộc tính {#property-based-testing}

Kiểm thử thuộc tính nhận các tham số có kiểu. Khung kiểm thử tổng hợp các bộ
sinh dữ liệu từ kiểu tham số (bao gồm cả **kiểu tinh chỉnh** — nhờ vậy
`Int{ it > 0 && it < 1024 }` được tự động sinh trong đúng cận), chạy hàm 256
lần theo mặc định (`[test].proptest_cases = 256`) và thu gọn mọi lỗi thành một phản ví dụ tối tiểu.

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

Phần trình bày chuyên sâu nằm ở trang riêng: **[Công cụ → Kiểm thử dựa trên
thuộc tính](/vi/docs/tooling/property-testing)**.

## Kiểm thử tham số hóa {#parametrised-tests}

Mỗi `@test_case` cung cấp một hàng đối số. Bạn có thể bỏ qua `@test`. Trình
chạy trả về kết quả riêng cho từng hàng, nhờ đó một khẳng định thất bại sẽ chỉ
ra chính xác bộ đầu vào gây lỗi. Ví dụ này định nghĩa bốn hàng.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Khi tệp được lưu tại `tests/prop_cases.vr`, `verum test --list` sẽ bao gồm từ
`prop_cases::add_table[0]` đến `prop_cases::add_table[3]`.

Hãy cung cấp một hằng literal cho mỗi tham số theo vị trí. Dùng một hàm riêng
cho các kiểm thử `@property`.

- Các hằng số nguyên phải vừa với cả kiểu tham số và mọi hậu tố tường minh.
  `Int` có dấu và rộng 64 bit. Tham số `UInt64` có thể nhận
  `9223372036854775808u64`. Tham số `Byte` chấp nhận giá trị từ 0 đến 255.
- Các hằng số thực dấu phẩy động phải hữu hạn. Tham số `Float32` hoặc hậu tố
  `f32` cũng đòi hỏi kết quả hữu hạn ở độ chính xác đơn.
- Dùng `true` hoặc `false` cho `Bool`. Tham số `Text` nhận nội dung chuỗi
  không kèm dấu ngoặc kép bao quanh. Nếu hàm trợ giúp cần `&Text`, hãy nhận
  `input: Text` rồi truyền `&input` cho hàm trợ giúp bên trong kiểm thử.

Quá trình khám phá từ chối thiếu đối số, hằng số vượt miền giá trị và các biểu
thức như `1 + 2`. Một hàng bị bỏ qua vẫn có thể đứng ngoài lượt chạy thông
thường. Trình chạy kiểm tra tính hợp lệ của các đối số khi bạn liệt kê kiểm
thử, yêu cầu đúng tên hàng hoặc chọn nó bằng `--ignored` hay
`--include-ignored`. Lỗi cú pháp vẫn làm dừng quá trình khám phá.

Cả hai tầng thực thi đều kiểm tra kiểu lời gọi cho từng hàng được chọn. Để chỉ
chạy hàng thứ ba ở trên, hãy dùng
`verum test --exact --filter 'prop_cases::add_table[2]'`. Việc lọc giới hạn
những lời gọi mà trình chạy sinh ra. Lỗi kiểu trong phần thân các hàm đang hoạt
động của tệp kiểm thử vẫn có thể ngăn quá trình biên dịch.

## Độ phủ mã nguồn {#coverage}

```bash
verum test --coverage
```

Gắn vào mỗi tệp nhị phân kiểm thử AOT một mảng bộ đếm đầu vào theo từng hàm
(`__verum_coverage_counters`) và in ra số lượng hàm đã được gắn bộ đếm.

:::caution{title="Chỉ bộ đếm trong bộ nhớ (không xuất hồ sơ ra đĩa)"}
`--coverage` phát ra một mảng bộ đếm nội bộ `__verum_coverage_counters` được
tăng lên mỗi khi đi vào hàm trong tệp nhị phân kiểm thử AOT đã biên dịch, nhưng
các bộ đếm này chỉ nằm trong bộ nhớ tiến trình và không được ghi xuống đĩa.
Chuỗi công cụ không xuất các tệp `.profraw` hay `.profdata` cho `llvm-cov`.
:::

## Đo hiệu năng (Benchmarking) {#benchmarking}

`verum bench` hoạt động song song với `verum test`: nó khám phá các hàm
`@bench` trong `src/`, `tests/`, `benches/`, biên dịch từng hàm và đo đạc
chúng theo quy ước lấy mẫu theo ngân sách thời gian từ Criterion.

```bash
verum bench                                            # mặc định
verum bench --interp                                   # Tầng 0
verum bench --filter hot_path                          # lọc
verum bench --warm-up-time 0.5 --measurement-time 3.0  # tinh chỉnh ngân sách
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # so sánh hồi quy
verum bench --format json | tee target/bench/latest.json
```

Mỗi phép đo hiệu năng báo cáo:

- **Trung vị (Median)** (chỉ số chính), **trung bình (mean)**, **độ lệch
  chuẩn (stddev)**, **nhỏ nhất (min)**, **MAD** (độ lệch tuyệt đối trung vị).
- **Khoảng tin cậy bootstrap 95 %** cho trung vị (1 000 lần lấy mẫu lại) — in
  dưới dạng `±X%` để bạn phân biệt hồi quy thật với nhiễu.
- **Ngưỡng ngoại lai Tukey** (1.5 × IQR và 3 × IQR) — báo cáo dưới dạng số
  đếm (tỷ lệ ngoại lai trên tổng mẫu `N/M`); không âm thầm loại bỏ.

Các đường cơ sở (baseline) là tệp JSON nằm trong `target/bench/` và chứa đầy
đủ vector mẫu, nên bạn có thể chạy bất kỳ phân tích ngoại tuyến nào.

Phát hiện hồi quy sử dụng đồng thời cả ngưỡng nhiễu VÀ phần chồng lấn của
khoảng tin cậy 95 % — mức chênh lệch chính nhỏ hơn ngưỡng HOẶC có khoảng tin
cậy chồng lấn sẽ được báo cáo là *noise* (nhiễu); chỉ những thay đổi không
chồng lấn vượt ngưỡng mới bị gắn cờ là *slower* (chậm hơn) hoặc *faster* (nhanh
hơn).

## Cơ sở dữ liệu hồi quy (PBT) {#regression-database-pbt}

Khi một `@property` thất bại, hạt giống (seed) đã tạo ra lỗi được lưu vào
`target/test/pbt-regressions.json`. Mọi lần chạy kế tiếp sẽ **phát lại các hạt
giống đó trước tiên** trước khi rút các hạt giống mới. Hai đặc tính hữu ích
xuất phát từ cơ chế này:

1. **Lỗi chập chờn trở thành lỗi ổn định.** Lỗi một phần triệu rơi trúng một
   hạt giống cụ thể nay trở thành một phần cố định của bộ kiểm thử cho đến khi
   bạn sửa xong.
2. **Tự động cắt tỉa khi đã sửa.** Khi một hạt giống được phát lại vượt qua
   kiểm thử, lỗi mà nó ghi nhận đã biến mất — mục đó tự động được xóa khỏi cơ
   sở dữ liệu.

Mỗi lần thất bại đều in ra một lệnh phát lại trên một dòng:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Sao chép và dán lệnh đó vào terminal để tái hiện chính xác lỗi vừa gặp, không
cần truy vết lịch sử git.

## Cấu hình dự án (`verum.toml`) {#project-configuration-verum-toml}

Các khóa liên quan đến kiểm thử:

```toml
[test]
parallel = true              # rayon thread pool cho các kiểm thử đang hoạt động
timeout_secs = 30            # 0 = không giới hạn
deny_warnings = false        # -D warnings trong quá trình dựng từng kiểm thử
coverage = false             # luôn bật độ phủ cho dự án này

[codegen]
tier = "aot"                 # tầng mặc định cho run/test/bench
```

Xem **[Tham chiếu → `verum.toml`](/vi/docs/reference/verum-toml)** để biết đầy
đủ lược đồ tệp kê khai.

## Tổng quan năng lực {#capability-overview}

Bản tóm tắt ở mức năng lực của trình chạy kiểm thử và đo hiệu năng:

| Năng lực | Giá trị mang lại |
|----------|------------------|
| `@test`, `@test_case`, `@property` | Ba dạng kiểm thử — đơn lẻ, tham số hóa, ngẫu nhiên hóa — điều khiển từ một CLI duy nhất |
| Khẳng định mở rộng | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, cùng `catch_unwind` cho panic kỳ vọng — mỗi khẳng định in chẩn đoán có cấu trúc, không chỉ *"assertion failed"* |
| Trình chạy thuộc tính | Thu gọn tích hợp kiểu Hedgehog, bộ sinh dẫn hướng bởi kiểu tinh chỉnh, phát lại theo hạt giống, cơ sở dữ liệu hồi quy tự động cắt tỉa |
| Tích hợp CI | Các định dạng đầu ra JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — đều có lược đồ ổn định |
| Độ phủ | `verum test --coverage` gắn bộ đếm đầu vào theo hàm cho tệp nhị phân kiểm thử AOT (chỉ trong bộ nhớ; không xuất hồ sơ ra đĩa) |
| Khung đo hiệu năng | Ngân sách thời gian kiểu Criterion, khoảng tin cậy bootstrap 95 %, phân loại ngoại lai Tukey, lưu / nạp / so sánh đường cơ sở |
