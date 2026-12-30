---
sidebar_position: 1
title: base
description: "Phần mở đầu (prelude) của Verum — Maybe, Result, Iterator, các giao thức toán tử, panic, env, cell."
status: partial
status_detail: "Các bộ kiểm thử tuân thủ trên trình thông dịch vượt qua trên các mô-đun con core.base (với base/env và base/coercion được đánh dấu complete và các kiểu lõi ở mức partial trong INVENTORY.md); sự tương đương native AOT và các trường hợp biên còn sót của iterator/data/display vẫn đang được theo dõi theo từng mô-đun con."
locale: "vi"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/vi/docs/stdlib/base"
---

# `core.base` — Các kiểu và giao thức nền tảng {#core-base-foundational-types-and-protocols}

`core.base` cung cấp vốn từ vựng nền tảng, các giao thức toán tử và năng lực, mô hình lặp, các ô khả biến nội tại (interior mutability cell), con trỏ thông minh, hàm trợ giúp panic/khẳng định, truy cập môi trường, dữ liệu JSON động, hợp đồng tuần tự hóa, ghi nhật ký, quản lý phiên bản, khớp mẫu, các bộ tổ hợp thử lại và thuật toán tính khoảng cách chuỗi.

### Chọn kiểu nguyên thủy cốt lõi {#choosing-a-core-primitive}

| Nhu cầu | Kiểu / Mô-đun con | Lý do |
|---|---|---|
| Giá trị tùy chọn | `Maybe<T>` (`core.prelude`) | Biểu diễn tường minh sự hiện diện (`Some(v)`) hoặc vắng mặt (`None`) mà không cần con trỏ null |
| Lỗi có thể khôi phục | `Result<T, E>` (`core.prelude`) | Lan truyền lỗi định kiểu bằng `?` và `try { ... } recover` |
| Hộp heap đơn chủ sở hữu hoặc tay cầm dùng chung | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Quyền sở hữu heap tất định hoặc chia sẻ theo đếm tham chiếu |
| Khả biến nội tại đơn luồng | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Thay đổi có kiểm soát hoặc khởi tạo lười một lần duy nhất |
| Cây giá trị JSON động | `Data`, `parse_json`, `to_json` (`core.base.data`) | Phân tích cú pháp, xây dựng và duyệt đường dẫn JSON không cần lược đồ |
| Thử lại, ghi nhật ký, semver, glob, khớp mờ | `core.base.{retry, log, semver, glob, string_distance}` | Các tiện ích Vành 2 được `mount` tường minh khi cần |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List và assert nằm trong core.prelude;
    // các mô-đun con ở vành cao hơn như core.base.semver được mount tường minh.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Bố cục đa vành và `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` trải dài trên bốn vành phụ thuộc trong `core/rings.toml`:

| Vành | Tầng | Các thành phần `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (các giao thức tuần tự hóa không phụ thuộc) |
| **1** | `platform` | `base.env` (tham số tiến trình, biến môi trường, truy vấn hệ điều hành) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Những gì core.prelude tự động nhập"}
`core.prelude` (được định nghĩa trực tiếp trong `core/mod.vr`) được **tuyển chọn nghiêm ngặt** theo Quy luật Bao hàm Ngôn ngữ (Language Inclusion Law) — nó **không** phải là phép khớp thư mục toàn bộ `core.base.*`. Nó chỉ tự động đưa vào phạm vi những gì văn phạm, trình kiểm tra kiểu và `@derive(...)` yêu cầu: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, các giao thức/dải/hàm tạo cốt lõi của `iterator` (không phải mọi tên struct bộ điều hợp), `panic`, `memory`, `cell`, `primitives`, `coercion`, cùng `Text`, `List`, `Map` và `Set` từ các mô-đun định nghĩa ở Vành 0 của chúng. Các mô-đun con ngoài Vành 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) được `mount` tường minh tại nơi sử dụng.
:::

### Bảng tra nhanh bộ tổ hợp `Result` và `Maybe` {#result-maybe-cheat-sheet}

| Thao tác | `Maybe<T>` | `Result<T, E>` | Mục đích |
|---|---|---|---|
| Biến đổi giá trị bên trong | `m.map(f)` | `r.map(f)` | Áp dụng `f` trên `Some`/`Ok`, giữ nguyên `None`/`Err` |
| Biến đổi giá trị lỗi | — | `r.map_err(f)` | Chuyển đổi kiểu lỗi `E` sang `E2` |
| Nối chuỗi bước có thể thất bại | `m.and_then(f)` | `r.and_then(f)` | Flat-map trả về một `Maybe`/`Result` khác |
| Khôi phục bằng giá trị dự phòng | `m.or_else(f)` | `r.or_else(f)` | Tính `Maybe`/`Result` thay thế khi gặp `None`/`Err` |
| Trích xuất kèm giá trị mặc định | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Tạo ra `T` mà không gây panic |
| Cầu nối `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Chuyển đổi qua lại giữa giá trị vắng mặt và lỗi có định kiểu |
| Lan truyền trả về sớm | `m?` | `r?` | Lan truyền `None` hoặc `Err(e)` ra hàm bao quanh |
| Khôi phục có phạm vi | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Xử lý lỗi có cấu trúc xuyên suốt một khối |

### Chỉ mục mô-đun con {#submodule-index}

| Tệp | Vành | Nội dung |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Các giao thức toán tử, so sánh, định dạng, số học, nguyên tử và năng lực (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, các bộ điều hợp lười, dải (range) và bộ chuyển đổi dòng (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, các hàm trợ giúp con trỏ thô và cấp phát |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Các hằng số và phương thức nội tại trên `Int`, `Float`, `Bool`, `Char`, `Byte`, cùng các kiểu nguyên thủy số nguyên/dấu phẩy động định cỡ |
| `coercion.vr` | 0 | Các giao thức đánh dấu ép kiểu của bộ hợp nhất (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Tham số tiến trình, biến môi trường (`var`, `set_var`, `VarError`), mã thoát, truy vấn nền tảng và các vị trí chuẩn |
| `data.vr` | 2 | Cây giá trị động kiểu JSON `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, giao thức ngữ cảnh `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Bộ phân tích cú pháp và so sánh thứ tự ưu tiên Semantic Versioning 2.0.0 `SemVer` |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, đối khớp dải có nhận biết tiền phát hành |
| `glob.vr` | 2 | Khớp mẫu kiểu shell (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Phân tích tính sản sinh đồng quy & tương đương đồng quy (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(định danh)* | 2 | Các trình sinh định danh duy nhất (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) nằm trong [`core.id`](/vi/docs/stdlib/id). |

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.base.*` mang một trạng thái tuân thủ (conformance) tường minh cho biết
phần nào đã được kiểm chứng và phần nào vẫn ở mức bán phần. Trạng thái
là bảng chân trị trên bề mặt API công khai của mô-đun khi được
thực thi bởi `core-tests/base/<module>/` dưới cả `verum test --interp`
(trình thông dịch VBC (mã byte Verum) Tầng 0) và `verum test --aot` (LLVM AOT Tầng 1).
Cùng một tệp nguồn BẮT BUỘC phải đạt cả hai — sự sai khác giữa trình thông dịch và AOT
tự nó đã là một lỗi kiểm thử (xem [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
để biết hợp đồng khám phá kiểm thử).

| Trạng thái | Ý nghĩa |
|---|---|
| **complete** | Đáp ứng mọi yêu cầu của **stable**, cộng thêm ngưỡng bao phủ mà danh mục tuân thủ đặt ra cho mức cao nhất: các định luật đại số được ghim bằng kiểm thử tính chất, tích hợp liên thư viện chuẩn đã được kiểm chứng, và các phát hiện kiểm toán của mô-đun đã được xử lý hoặc định tuyến. Một mô-đun **stable** thăng hạng lên **complete** khi các phần đó hoàn tất — hai mức này không đồng nghĩa với nhau. |
| **stable** | Mọi phương thức công khai đều được kiểm thử tuân thủ dưới `--interp` và `--aot`. Các định luật đại số được ghim bởi kiểm thử tính chất vét cạn hoặc trên miền lớn. Tích hợp liên thư viện chuẩn đã được kiểm chứng. An toàn để phụ thuộc trong môi trường sản xuất. |
| **partial** | Một tập con của API công khai đã được kiểm thử tuân thủ và ổn định. Phần còn lại được thực thi trong `regression_test.vr` thông qua các kiểm thử có `@ignore` nhằm ghim những khiếm khuyết cụ thể đang cản trở độ bao phủ. Bề mặt API không bị bỏ qua đều an toàn; mọi phần khác được ghi chép theo từng mô-đun dưới mục "Khiếm khuyết đang mở". |
| **regression-only** | Mô-đun bị chặn bởi các khiếm khuyết ở tầng thư viện chuẩn / tầng ngôn ngữ phía trên (ánh xạ lại định danh hàm, điều phối phương thức mặc định dựa trên kho lưu trữ, theo dõi thế hệ CBGR trên `&Text` trả về, …). Các kiểm thử API công khai chưa đạt — chỉ có các kiểm thử hồi quy gắn `@ignore` để khóa dạng lỗi. Tránh dùng trong môi trường sản xuất cho đến khi được nâng hạng. |
| **undocumented** | Tài liệu trong tham chiếu này là nguồn chuẩn xác, nhưng mô-đun chưa được đưa qua bộ kiểm thử tuân thủ `core-tests/`. Trang này là bản chụp nỗ lực tốt nhất của mã nguồn; nó có thể lệch so với hành vi lúc chạy. |
| **unverified** | Bộ kiểm thử tuân thủ chưa được chạy trên mô-đun này, nên không có thông tin nào trên hàng này là kết quả đo đạc. Khác với **undocumented**: mô-đun ĐÃ được định tuyến vào `core-tests/`, nhưng chưa có kết quả nào được ghi nhận kể từ khi kiểm tra tính sống bắt đầu yêu cầu kết quả. |

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — các bộ kiểm thử đơn vị, tính chất và tích hợp đều đạt dưới `--interp`. `Maybe<T>` cài đặt `Deref`, và một `None` trần được phân giải theo kiểu kỳ vọng thay vì theo kiểu cha nào được đăng ký trước. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — các bộ kiểm thử đơn vị, tính chất, tích hợp, khối `try`, và giao thức `Try` đều đạt dưới `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — bộ điều phối nội tuyến hóa `Int.cmp`, `Float.cmp` (`NaN` so sánh bằng `Equal`), `Bool.cmp` (`false` &lt; `true`) và `Text.cmp`. So sánh qua tham chiếu — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — đi qua cùng một đường dẫn với so sánh trên giá trị. `f"{x}"` định tuyến qua `implement Display for T` do người dùng định nghĩa khi có. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ bề mặt `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — các bộ kiểm thử đơn vị, tính chất, tích hợp và bất khả tri giao thức đạt dưới `--interp`, bao phủ `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into`, và `Add` đến `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — các bộ cơ bản, tính chất, tích hợp, bất khả tri giao thức và hồi quy đạt dưới `--interp`; bộ đơn vị vẫn giữ lại một phần đuôi các trường hợp hoãn lại đã được ghi nhận. **Transducer hoạt động thông suốt đầu cuối:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect`, và `.compose2` chạy qua `.transduce(…)`, còn `.take`, `.drop`, `.drop_while`, và `.dedupe` chạy qua `.transduce_stateful(…)`. `Range.reduce_with` hoạt động trực tiếp; **hạn chế:** `reduce_with` trên các đối tượng nhận `Iterator` xuyên mô-đun (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) yêu cầu một bộ điều hợp trung gian (chẳng hạn `.map`, `.take`, `.rev`, hoặc `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell`, và `LazyCell` đạt dưới `--interp`. Giải tham chiếu một bộ bảo vệ `RefCell` (`*rc.borrow()`) và một `LazyCell` (`*cell`) trả về trực tiếp giá trị bên trong; gọi phương thức trên giá trị bên trong qua bộ bảo vệ `Ref` / `RefMut` đòi hỏi giải tham chiếu `*` tường minh. |
| `memory.vr`          | **partial** | Trình thông dịch và backend gốc thực thi việc khởi tạo `Heap<T>`, mượn và đột biến phần tải, chuyển quyền sở hữu thô và hủy. [Kiểm thử vòng đời Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Bộ kiểm thử tuân thủ bộ nhớ](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ `panic`, `abort`, `exit`, `unreachable`, `todo`, họ `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult`, và `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ tham số tiến trình (`args`, `arg`, `args_count`), biến môi trường (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), hàm trợ giúp mã thoát, và các hàm truy cập thư mục chuẩn (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ kiểu dữ liệu đại số bảy biến thể `Data` (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json`, và duyệt đường dẫn. Phân giải phương thức trên giá trị trả về dạng chuỗi `.new().set(...).build()` vẫn ở mức bán phần; hãy gán giá trị `Data` đã dựng vào một biến cục bộ có kiểu khi cần. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ các hàm tạo `SerdeError`, `SerdeResult<T>`, và các giao thức `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Các vòng lặp khứ hồi định dạng truyền tải (wire-format) được kiểm thử dưới `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, phép bằng và định dạng đều đạt; định dạng phần tải biến thể và điều phối bộ định dạng `Display`/`Debug` qua `f"{...}"` vẫn ở mức bán phần. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ `LogLevel` (`Trace`..`Error`), các hàm tạo `level_*()`, `LogRecord`, `LogRecordBuilder`, và `NullLogger`. Truy cập trường trực tiếp trên giá trị trả về nối chuỗi `LogRecordBuilder.new()...build()` vẫn ở mức bán phần; hãy gán bản ghi đã dựng vào một biến cục bộ có kiểu trước. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ `CorecursiveCall`, `ProductivityResult`, `Observation`, và `ObservationTrace`. Truy cập trường lồng nhau trực tiếp qua `t.steps[i].payload` đòi hỏi phải gán `t.steps[i]` vào một biến cục bộ có kiểu trước. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, các họ `wrapping_*` và `saturating_*`, cùng các hằng số số học (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) đều đạt. Một phương thức gọi trên đối tượng nhận đã ép kiểu, `(n as Byte).count_ones()`, bảo toàn ngữ nghĩa của kiểu đích. **Hạn chế:** tính tương đương AOT cho chuyển đổi thứ tự byte (endian) vẫn chịu [các giới hạn chuyển đổi byte](/vi/docs/stdlib/intrinsics#byte-conversion-limitations); lan truyền độ rộng qua `saturating_add` trên số nguyên định cỡ và gập hằng đối với ép kiểu gán qua `let` vẫn ở mức bán phần. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ `compile`, `compile_with`, và `GlobPattern.matches_path` qua `*`, `**`, `?`, lớp ký tự (`[abc]`, `[a-z]`, `[!abc]`), ký tự thoát, và các chế độ phân biệt hoa thường. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — các bộ kiểm thử đơn vị, tính chất và tích hợp đạt dưới `--interp`, bao phủ các giao thức đánh dấu `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike`, và `BytewiseFfi` cùng dàn ép kiểu ngầm định số/lớp bao. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — các bộ kiểm thử đơn vị, tính chất, tích hợp, prelude và hồi quy đạt dưới `--interp`, bao phủ tái xuất prelude (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), bí danh kiểu (`Byte`, `Bytes`, `TextResult`), hằng số phiên bản, và khả năng truy cập `Eq`/`Ord`/`Clone`. Hạn chế đã biết: `(1..=10).sum()` bao gồm biên trên và ngữ nghĩa đặt lại của `take(&mut x)` vẫn ở mức bán phần. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy đạt dưới `--interp`, bao phủ khoảng cách Levenshtein đầy đủ và có chặn, độ tương đồng Jaro và Jaro-Winkler, và `closest_text` / `closest_n`. Truy cập thành phần tuple trực tiếp qua `List<(Text, Int)>[i].0` đòi hỏi giải cấu trúc qua một biến cục bộ có kiểu trước. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Thứ tự ưu tiên phiên bản](#semver-semantic-versioning-2-0-0) và truy cập chỉ đọc các thành phần phiên bản. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Yêu cầu phiên bản](#version-requirements) cho xuất bản và biểu thức mở rộng. `SemVerConstraint.Comparator` ghi nhận những thành phần nào đã bị lược bỏ. |
| `retry.vr`           | **partial** | [Kiểm thử tuân thủ retry](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Các hàm trợ giúp thử lại trả về kết quả thành công đầu tiên hoặc lỗi từ lần thử làm dừng thao tác. Kiểu lỗi có thể dùng mà không cần cài đặt `Clone`. |

Bảng trạng thái phản ánh độ bao phủ tuân thủ lúc chạy, trong khi siêu dữ liệu mã nguồn của từng mô-đun (`lifecycle: Lifecycle.Definition`) ghi nhận vòng đời khai báo của nó trong thư viện chuẩn. Tham khảo bảng trên để biết độ bao phủ backend hiện tại.

## Thử lại có thời gian chờ lùi (`core.base.retry`) {#retry-behavior}

Vành 2 (`data`). Mount tường minh bằng `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // lần thử đánh số từ 0
}
```

| Biến thể | Công thức độ trễ (mili-giây) |
|---|---|
| `None` / `Immediate` | `0` (không chờ giữa các lần thử) |
| `Linear { delay_ms }` | Hằng số `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Lùi theo hàm mũ `2.0^attempt` với hệ số nhiễu ngẫu nhiên `0.5`, chặn trần tại `max_ms` |

### `RetryOptions<E>` và các bộ tổ hợp {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

Tham số `max_attempts` tính cả lần gọi đầu tiên và phải tối thiểu bằng một (được khẳng định ngay khi vào hàm).
`retry_with_strategy` gọi `should_retry` với tham chiếu tới lỗi hiện tại
khi còn lượt thử khác khả dụng. Kết quả `false` trả về lỗi đó
ngay lập tức mà không tạm ngủ. Kết quả `true` ngủ `delay_for_attempt(attempt)`
mili-giây (bắt đầu từ chỉ số lượt thử `0`) rồi gọi lại thao tác.
Ở lần thử thất bại cuối cùng, hàm trợ giúp trả về trực tiếp lỗi của lần thử đó;
`E` không cần cài đặt `Clone`.

Biên dịch gốc (native) một thao tác thử lại có thể thất bại khi trình biên dịch
làm mất quy ước gọi của hàm gọi lại trong quá trình chuyên biệt hóa.

## Vết quan sát {#observation-traces}

`ObservationTrace.prefix(n)` trả về một vết sở hữu chứa tối đa
`n` quan sát đầu tiên. Mỗi quan sát được chọn có nhãn riêng và
văn bản phần tải riêng. Vết nguồn có thể được đọc lại hoặc rời khỏi phạm vi
trong khi tiền tố vẫn đang được sử dụng. Tiền tố có độ dài bằng không không chứa quan sát nào.

## Bề mặt điều phối phương thức {#method-dispatch-surface}

Luồng điều phối phương thức của trình thông dịch kết hợp nhiều cơ chế — mỗi cơ chế
đóng góp một lớp hành vi mà mã người dùng dựa vào. Hiểu rõ
cơ chế nào kích hoạt cho một điểm gọi cụ thể giúp thu hẹp chẩn đoán
"không tìm thấy phương thức" lúc chạy.

| Tầng | Điều phối cái gì | Ví dụ |
|---|---|---|
| **Thân số học được khai báo** | Một phương thức số học được phân giải chính xác có thân mã nguồn giữ nguyên hợp đồng khai báo của nó trước khi điều phối theo độ rộng nguyên thủy. | `USize` và `UInt64` có thể khai báo các kiểu trả về khác nhau cho cùng một tên phương thức. |
| **Nội tuyến Tầng 0** | Các phương thức nguyên thủy tích hợp (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) được trình thông dịch xử lý khi không có thân mã nguồn số học được chọn nào chiếm quyền ưu tiên. | `42.cmp(&43) == Less` |
| **Tra cứu định danh theo kiểu nhận** | `<TypeName>.<method>` đối chiếu với bảng hàm; sử dụng TypeId ở phần đầu heap của đối tượng nhận để khôi phục tên kiểu. | `MyError.message(&err)` |
| **Dự phòng TypeId tích hợp → tên chuẩn** | Khi đối tượng nhận mang một TypeId tích hợp cố định (Range/List/Map/Set/Maybe/Result/...) nhưng không có `TypeDescriptor` trong `self.types`, bộ điều phối ánh xạ TypeId sang tên chuẩn (`Range` cho `TypeId(517)` v.v.) và thử tra cứu lại. | `range.collect()` trong đó `range` mang `TypeId` của dải |
| **Ghi đè kiểu nhận (lệch định danh)** | Khi sinh mã phát ra `T.method` nhưng đối tượng nhận lúc chạy thực chất thuộc kiểu khác (trôi bí danh/suy luận), bộ điều phối thử lại với `<actual>.<bare>`. | `r.is_err()` được sinh mã thành `Text.is_err` trên một đối tượng nhận `Result` |
| **Dự phòng phương thức mặc định của giao thức** | Duyệt `TypeDescriptor.protocols` của đối tượng nhận; với mỗi bản cài đặt, thử thân mặc định của giao thức (`<ProtocolName>.<method>`). | `err.message()` trên một `MyError` do người dùng định nghĩa có `implement ErrorProtocol` mà không ghi đè `message` |
| **Tự động giải tham chiếu theo giao thức Deref** | Khi điều phối phương thức thất bại trên một đối tượng nhận ở heap, duyệt chuỗi Deref (độ sâu giới hạn 4) gọi `deref()` để mở bọc các giá trị bên trong, rồi thử lại việc điều phối theo tên đầy đủ. | `refmut.push(item)` trên `RefMut<List<T>>` |
| **Viết lại `.into()` nhận biết kiểu đích** | Tại thời điểm sinh mã, `let x: T = expr.into()` được viết lại thành `T.from(expr)` khi `T.from` tồn tại trong bảng hàm. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Khớp hậu tố trần duy nhất** | Phương sách cuối cùng khi tên phương thức trần là duy nhất trên toàn bảng hàm (chỉ có một hàm kết thúc bằng `.<name>`); bỏ qua nếu có nhập nhằng. | lời gọi không định danh `it.next()` phân giải về một `*.next` duy nhất |

Độ rộng lưu trữ của một kiểu số học không quyết định khai báo phương thức của nó.
Ví dụ, `USize.to_be_bytes` khai báo `List<Byte>`, trong khi
`UInt64.to_be_bytes` khai báo `[Byte; 8]`. Một khai báo trước không có
thân mã nguồn bảo toàn cơ chế dự phòng tích hợp sẵn có. Các quy tắc khai báo này
giữ nguyên hợp đồng trả về của mỗi lời gọi được chọn. Các kiểm soát LLVM/JIT
từ mã nguồn và mã byte đã giải mã bao phủ cả danh sách mở rộng được lẫn mảng cố định đóng gói;
hỗ trợ AOT thông thường vẫn chịu
[các giới hạn chuyển đổi byte](/vi/docs/stdlib/intrinsics#byte-conversion-limitations).

Bảng trên tóm tắt các cơ chế điều phối; thứ tự của chúng cũng phụ thuộc vào
đối tượng nhận và lời gọi được trình biên dịch chọn. Phương thức mặc định của giao thức và
chuyển tiếp qua Deref xử lý các lời gọi chưa được phân giải. Chẩn đoán "không tìm thấy phương thức"
có thể chỉ ra rằng một mô-đun bắt buộc chưa được nạp, thiếu bản cài đặt giao thức,
hoặc tên của lời gọi không khớp với khai báo đã lưu trữ.

---

## `Maybe<T>` — giá trị tùy chọn {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Kiểu tương đương với `Option` trong Verum. Được dùng ở bất cứ đâu một giá trị có thể vắng mặt.

### Khởi tạo {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // hoặc "42".try_to_int()
```

### Kiểm tra {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // yêu cầu T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Mở gói {#unwrapping}

```verum
m.unwrap()                 // panic nếu là None
m.expect("must exist")     // panic kèm thông điệp
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // yêu cầu T: Default
```

Nếu một `Maybe<&T>` chứa một tham chiếu, `expect` trả về tham chiếu đó.
Thời gian sống của nó đến từ giá trị được lưu trữ; `expect` đánh dấu tham số thông điệp
của nó là `@noescape msg: &Text`, nên một thông điệp lỗi `Text` cục bộ có thể ra khỏi phạm vi
trước khi bên gọi sử dụng tham chiếu trả về.

### Biến đổi {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | ràng buộc đơn tử (monadic bind; `flat_map` được cung cấp làm bí danh) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Một trong hai lớp vắng mặt đều trả về `None`. |

### Kết hợp {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // loại trừ: Some/None hoặc None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Tương tác với Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Đột biến {#mutating}

```verum
m.take()                       // -> Maybe<T>, để lại *self = None
m.replace(value)               // -> Maybe<T>, đặt *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Một tham chiếu được lưu trữ giữ nguyên đối tượng đích ban đầu của nó qua `take()`. Nếu bạn đặt một tài nguyên affine trở lại vào khe chứa, việc hủy `Maybe` sẽ chạy hàm hủy của tài nguyên đó một lần.

### Lặp {#iteration}

```verum
for x in m.iter() { ... }       // 0 hoặc 1 phần tử
for x in m.iter_mut() { ... }
```

### Hàm trợ giúp cấp mô-đun {#module-level-helpers}

`collect_maybe` tiêu thụ một `ConsumingIterator<Item = Maybe<T>>`. Nó trả về
`None` ở mục vắng mặt đầu tiên. Một con trỏ lặp rỗng trả về `Some` với một
danh sách rỗng. `flatten_maybe_iter` tiêu thụ cùng loại con trỏ lặp đến cạn kiệt,
bỏ qua các mục vắng mặt và giữ nguyên thứ tự của các giá trị hiện diện. Truyền
`items.into_iter()` để chuyển giao một danh sách cho một trong hai hàm trợ giúp.

`flatten_maybe(&items)` mượn một `List<Maybe<T>>` và nhân bản từng phần tử
hiện diện vào danh sách đầu ra. Hàm này yêu cầu `T: Clone`.

### Toán tử `?` {#operator}

Bên ngoài một khối `try` cục bộ, `?` lan truyền `None` ra khỏi hàm hoặc closure
trả về `Maybe` gần nhất:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // trả về None sớm
    Maybe.Some(text.slice(0, space))
}
```

### Cạm bẫy — nuốt lỗi vô tình {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` loại bỏ thông tin rằng giá trị đã bị vắng mặt.
Khi sự vắng mặt có thể báo hiệu một lỗi lập trình, hãy ưu tiên `expect`
(kèm thông điệp chính xác) để panic mang giá trị chẩn đoán.

---

## `Result<T, E>` — giá trị có thể thất bại {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Kiểu lỗi chuẩn tắc. Theo quy ước, `E` là một kiểu tổng lỗi chuyên biệt
(`type ParseError is …`) hoặc, cho mã viết nhanh, `Text`.

### Khởi tạo {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Kiểm tra {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Chuyển đổi {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Mở gói {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; panic khi là Err |
| `r.unwrap_err()` | T: Debug; panic khi là Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; không ràng buộc các tham chiếu mượn trả về với `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; không ràng buộc các tham chiếu mượn trả về với `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Biến đổi {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap trên Ok (bí danh: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap trên Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Cả hai lớp của một `Result` lồng nhau phải dùng cùng kiểu lỗi để gọi `flatten()`. Lỗi từ bất kỳ lớp nào đều đi xuyên qua nguyên vẹn.

### Mượn và kiểm tra {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // cho đi qua kèm tác dụng phụ trên Ok
r.inspect_err(|e| log(e))  // cho đi qua kèm tác dụng phụ trên Err
```

### Lặp {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 phần tử khi Err, 1 khi Ok
for v in r.iter_mut() { ... }
```

### `Error` (kiểu lỗi tổng quát gọn nhẹ) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Cài đặt `Debug + Display + Describable + Eq + Clone`. Hữu ích trước khi
đưa vào một hệ phân cấp lỗi định kiểu. Hãy thay bằng một kiểu tổng lỗi chuyên biệt
(`type MyError is | NotFound | Timeout(Duration)`) khi
các chế độ thất bại đã ổn định.

### Toán tử `?` {#operator-1}

Trong một hàm hoặc closure trả về `Result<_, E>`, `?` mở gói một giá trị `Ok`
hoặc, bên ngoài một khối `try` cục bộ, trả về lỗi sớm. Một toán hạng có kiểu lỗi
`F` yêu cầu `E: From<F>` khi cần chuyển đổi; lỗi trả về là
`E.from(error)`. Gợi ý kiểu từ trường bản ghi và các biểu thức khác
không làm thay đổi kiểu trả về của đối tượng khả gọi bao ngoài.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Cạm bẫy — `unwrap` trong thư viện {#pitfall-unwrap-in-libraries}

`unwrap` ổn trong kiểm thử và bản thử nghiệm. Trong mã thư viện, hãy ưu tiên
`?` và để bên gọi quyết định. `expect("invariant: …")` chấp nhận được
khi bạn có thể giải thích rõ vì sao panic là phản ứng hợp lý duy nhất.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Kết quả của `cmp`. Các nguyên thủy sắp xếp thứ tự toàn phần.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // chuỗi thứ tự từ điển
o.then_with(|| compute())   // chuỗi lười
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // phân tích cú pháp từ -1/0/1
```

Thành ngữ so sánh theo thứ tự từ điển:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` và `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Giao thức đứng sau `?`. Bạn hiếm khi viết trực tiếp nó, nhưng nó vận hành
các kiểu trả về sớm tùy chỉnh:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` tách một đầu ra thành công khỏi phần dư thất bại.
Để trả về sớm, kiểu trả về của hàm hoặc closure bao ngoài gần nhất
phải cung cấp phép chuyển đổi `FromResidual` tương ứng. Chỉ riêng việc cài đặt
`Try` cho một toán hạng không cung cấp phép chuyển đổi đó.

Thư viện chuẩn khai báo các phép chuyển đổi thất bại này trong
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
và [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Toán hạng | Kiểu trả về của hàm/closure | Lỗi được lan truyền | Ràng buộc bắt buộc |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; lỗi bị loại bỏ | — |

Một khối `try` trong cùng đối tượng khả gọi cung cấp ranh giới phục hồi cục bộ. Các closure
lồng nhau giữ nguyên kiểu trả về và bộ xử lý riêng của chúng; chúng không kế thừa
phạm vi phục hồi của đối tượng khả gọi bao ngoài. Xem
[các đối tượng khả gọi lồng nhau và phục hồi](/vi/docs/language/error-handling#nested-callables-and-recovery).

`Never` (bí danh `!`) là kiểu đáy (bottom type); nó có thể ép kiểu thành bất kỳ
kiểu nào. Được trả về bởi `panic`, `exit`, vòng lặp vô hạn, v.v.

---

## Các giao thức toán tử {#operator-protocols}

Cài đặt các giao thức này giúp kiểu của bạn hoạt động với cú pháp
tương ứng. Từ `protocols.vr`:

| Giao thức | Cú pháp | Phương thức |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (đánh dấu) | mở rộng `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (sắp xếp được) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | băm | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | sao chép ngầm định | mở rộng `Clone`; chỉ đánh dấu |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | thoát phạm vi | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | số học | tương tự |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | thao tác bit | tương tự |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | gán kết hợp tại chỗ |
| `Length` | `len(x)`, `is_empty(x)` | giao thức độ dài vật chứa + các hàm trợ giúp UFCS |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | tự động giải tham chiếu | `deref(&self) -> &Self.Target` |
| `DerefMut` | tự động giải tham chiếu khả biến | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | biến thể có thể lỗi | kèm kiểu liên kết `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | mượn khóa bảng băm | `borrow(&self) -> &B` |

Một phép gán như `target = source.clone()` kiểm tra xem giá trị trước đó có thể được hủy bỏ hay không. Để giữ quyền sở hữu giá trị đó, hãy gọi `core.base.memory.replace(&mut target, replacement)` và sử dụng kết quả; các lời gọi trực tiếp `@intrinsic("replace", slot, replacement)` thực thi cùng các kiểm tra nguồn gốc ghi khe (slot-write provenance), khe khả biến độc quyền, định kiểu giá trị thay thế, cho vay lời gọi, tiêu thụ affine, và nguồn gốc phần tải cũ. Đối với một bộ đệm `Text` có sẵn, `target.clone_from(&source)` tái sử dụng vùng cấp phát của nó khi dung lượng đủ lớn.

Nhân bản một `TypeId` bảo toàn toàn bộ định danh 64-bit.
Nó cũng thỏa mãn ràng buộc `Clone` trên phần tử của `List<TypeId>`.
Các bộ (tuple) bậc 2, 3 và 4 — `(A, B)`, `(A, B, C)` và `(A, B, C, D)` —
triển khai `PartialEq`, `Eq` và `Clone` bất cứ khi nào tất cả các kiểu thành phần đều triển khai.

### Giao thức số học {#numeric-protocols}

| Giao thức | Giao thức cha | Ý nghĩa |
|---|---|---|
| `Zero` | — | Phần tử đơn vị phép cộng: `zero()` và `is_zero()` |
| `One` | — | Phần tử đơn vị phép nhân: `one()` và `is_one()` |
| `Numeric` | `Copy + Sized` | Số học số nguyên và dấu phẩy động nguyên thủy |
| `SignedNumeric` | `Numeric` | Số học có dấu |
| `Integer` | `Numeric` | Số học số nguyên, bao gồm số nguyên 128-bit |
| `SignedInteger` | `Integer` | Số học số nguyên có dấu |
| `Atomic` | `Copy + Sized` | Các biểu diễn được chấp nhận bởi phép toán nguyên tử |

`Integer` không suy ra `Atomic`. Các phép toán số học và thao tác bit nguyên tử tổng quát
yêu cầu cả hai ràng buộc, `T: Atomic + Integer`. Hỗ trợ của mục tiêu biên dịch vẫn tách biệt:
dùng `target_has_atomic<T>()` cho mục tiêu thực thi đã chọn.

### Giao thức năng lực {#capability-protocols}

| Giao thức | Ý nghĩa |
|---|---|
| `Sized` | Năng lực bố cục cố định tường minh |
| `Send` | An toàn để di chuyển qua các luồng |
| `Sync` | An toàn để chia sẻ `&Self` qua các luồng |
| `Unpin` | Không bị ghim về mặt cấu trúc |
| `Any` | Định danh kiểu lúc chạy thông qua `type_id(&self) -> TypeId` |

`Send` và `Sync` được tự động suy dẫn; bỏ chọn bằng `!Send` / `!Sync` trong
các ràng buộc tổng quát (`fn f<T: Send + !Sync>(x: T)`).

Các bản cài đặt `Sized` được khai báo cùng với các kiểu nguyên thủy. Một bản ghi
không tự có được giao thức này chỉ vì các trường của nó có kích thước xác định.

### Giao thức lỗi {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Các cài đặt do thư viện chuẩn cung cấp {#implementations-the-stdlib-provides}

| Giao thức | Cho |
|---|---|
| `Numeric` | mọi số nguyên nguyên thủy + mọi `Float*` |
| `Integer` | mọi số nguyên nguyên thủy |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | số nguyên nguyên thủy 8-, 16-, 32- và 64-bit, các bí danh của chúng, và `Bool`; loại trừ số nguyên 128-bit |
| `Hasher` | `DefaultHasher` (dựa trên FxHash, lõi `wrapping_mul`) |

Một `Hasher` tùy chỉnh cài đặt `write_byte` để cập nhật trạng thái và `finish` để
đọc mã băm. `write` mặc định xử lý một lát cắt byte theo thứ tự.
`write_int` mặc định nạp cả tám byte theo thứ tự little-endian. Một bản cài đặt theo lô
có thể chuyên biệt hóa `write` trong khi vẫn bảo toàn kết quả của các lời gọi
`write_byte` liên tiếp.

### Bộ ba Display + Debug + Eq — hợp đồng kiểu lỗi {#the-display-debug-eq-triple-error-type-contract}

Mọi kiểu công khai trong thư viện chuẩn có tên kết thúc bằng `Error` (và mọi
kiểu máy trạng thái / trạng thái / kết quả mà giá trị đi qua ranh giới mô-đun)
đều cài đặt **cả ba** giao thức `Display`, `Debug`, và `Eq`.
Hợp đồng này được thực thi trên ~280 kiểu lỗi thư viện chuẩn bao phủ
async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Vì sao cần cả ba:

  * **`Display`** — thông điệp hướng tới người dùng được định tuyến qua `print(...)`,
    `panic(...)`, bộ kết xuất lỗi, dòng nhật ký, thân lỗi giao thức mạng.
    Thông điệp viết thường / theo câu; không có tên ký hiệu nội bộ.
    Ví dụ: `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — phần tải nhật ký có cấu trúc được định tuyến qua `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, bộ tuần tự hóa ảnh chụp nhanh (snapshot), kết xuất thân thiện với gdb.
    Biểu diễn dạng ký hiệu có thể khứ hồi về hàm tạo mã nguồn nguyên văn.
    Ví dụ: `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — kỷ luật kiểm thử mẫu: `assert_eq(err, ExpectedKind)`
    trong kiểm thử, `if err == NetworkError.Timeout { … }` trong logic thử lại,
    `Set<MyError>` trong quy trình khử trùng lặp.

Công thức theo hình dạng kiểu lỗi (bốn mẫu chuẩn tắc):

```verum
// Mẫu 1 — Toàn bộ biến thể đơn vị. Hàm trợ giúp tag-int tránh nhầm lẫn
// kiểu đường dẫn thường gặp ở match dạng cặp trên các kiểu một biến thể.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Mẫu 2 — Hỗn hợp biến thể đơn vị + mang phần tải. match-pair trực tiếp
// với đổi tên trường ở nhánh phần tải; rơi qua nhánh khác biến thể.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Mẫu 3 — Kiểu đơn vị một biến thể. Eq tầm thường; chủ ý tránh dạng
// `(SoleVariant, SoleVariant) => true` mà trình kiểm tra kiểu đọc thành
// tra cứu kiểu đường dẫn cho tên biến thể trần.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Mẫu 4 — Lỗi dạng bản ghi với nhiều trường. So sánh từng trường;
// bằng nhau theo cấu trúc.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Khi nào **không** nên thêm `Eq`:

  * Lỗi bọc một đối tượng giao thức (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Giao thức `Error` chủ ý không mở rộng `Eq`
    — so sánh hai đối tượng giao thức qua văn bản `.message()`
    sẽ là sự rò rỉ oracle đội lốt phép bằng cấu trúc.
    Hãy trì hoãn `Eq` kèm một chú thích giải thích lý do tại chỗ.

  * Lỗi mang phần tải kiểu `Span` (hoặc bất kỳ kiểu nào khác mà cài đặt `Eq`
    không ổn định / phụ thuộc vị trí) và việc so sánh `span` theo cấu trúc
    sẽ làm phát sinh âm tính giả khi phân tích cú pháp lại.
    Chỉ so sánh các trường có ý nghĩa và ghi tài liệu về việc lược bỏ đó.

---

## `Iterator` và bộ điều hợp {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... hơn 60 phương thức mặc định
}
```

### Phương thức tiêu thụ (kết thúc) {#consuming-methods-terminal}

`collect<C>()` mặc định tiêu thụ con trỏ lặp và gọi bản cài đặt `C.from_iter` được chọn. Một deque giữ nguyên thứ tự mà con trỏ lặp xuất ra các mục. Ví dụ, thu thập 12, 40 và 21 vào `Deque<Int>` cho ra các giá trị theo đúng thứ tự đó. Một tập hợp các tham chiếu có thể sống lâu hơn con trỏ lặp của nó khi các đối tượng gốc vẫn còn sống. Một hàm tạo giữ lại một mục không thể trả về tham chiếu tới một trường của con trỏ lặp đã bị tiêu thụ. Một hàm tạo bỏ qua con trỏ lặp có thể trả về tập hợp rỗng của riêng nó.

`last()` tiêu thụ con trỏ lặp của nó. Một con trỏ lặp rỗng trả về `Maybe.None`. Đối với một danh sách như `[8, 13]`, `list.iter().last()` trả về tham chiếu tới phần tử cuối cùng, 13. Danh sách phải còn sống trong khi tham chiếu đó đang được sử dụng. Một con trỏ lặp tùy chỉnh tương tự có thể trả về tham chiếu mà nó nhận từ bên gọi. Một tham chiếu trỏ vào vùng lưu trữ thuộc sở hữu của con trỏ lặp đã tiêu thụ không thể sống vượt ra ngoài lời gọi. Một hàm tổng quát có thể chuyển tiếp thao tác này qua ranh giới mô-đun. Bên gọi phải giữ cho vùng lưu trữ đã cung cấp phần tử cuối cùng còn sống.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

`fold(initial, step)` mặc định trả về `initial` cho một con trỏ lặp rỗng. Với mỗi mục, nó gọi `step` với bộ tích lũy hiện tại và mục đó, rồi truyền giá trị trả về vào lời gọi tiếp theo. Do đó một phép `fold` có thể trả về tham chiếu từ bộ tích lũy ban đầu, từ một mục, hoặc từ các giá trị được bắt giữ của hàm gọi lại. Vùng lưu trữ cung cấp tham chiếu đó phải còn sống trong khi kết quả đang được sử dụng.

Đối với một con trỏ lặp kiểu `OneItem` xuất ra một tham chiếu do bên gọi cung cấp, phép `fold` này chọn mục cuối cùng.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

`reduce(step)` mặc định gọi `next()` một lần. Nếu con trỏ lặp rỗng, kết quả là `Maybe.None`. Ngược lại, nó truyền mục đầu tiên và `step` vào `fold` của con trỏ lặp rồi trả về `Maybe.Some` của kết quả. Một con trỏ lặp tự cài đặt `fold` riêng sẽ kiểm soát cách các mục còn lại được kết hợp.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

`try_fold(initial, step)` mặc định trả về `Result.Ok(initial)` cho một con trỏ lặp rỗng. Một bước thành công cung cấp bộ tích lũy tiếp theo. Ngay ở `Result.Err` đầu tiên, phương thức trả về lỗi đó tức thì mà không yêu cầu thêm mục nào nữa. Một lỗi có thể mang tham chiếu từ một mục khi đối tượng đích của nó sống lâu hơn kết quả trả về.

`partition(predicate)` mặc định tạo hai bộ tích lũy bằng `Default.default()`. Bộ tích lũy thứ nhất nhận các mục thỏa mãn vị từ. Bộ thứ hai nhận các mục còn lại. Mỗi mục được chấp nhận đều được thêm vào bằng `extend_one`.

`unzip()` mặc định khởi tạo hai bộ tích lũy bằng `Default.default()`. Với mỗi cặp, nó gọi `extend_one` trên bộ tích lũy trái với giá trị thứ nhất và trên bộ tích lũy phải với giá trị thứ hai. Cả hai bộ tích lũy nhận các mục theo đúng thứ tự của con trỏ lặp.

Hàm tự do `unzip(cursor)` trả về hai danh sách. Nó thăm dò trực tiếp con trỏ lặp và di chuyển từng thành phần vào danh sách tương ứng theo thứ tự đầu vào. Lời gọi `cursor.unzip()` sử dụng bản cài đặt được chọn cho con trỏ lặp đó. Đối với một con trỏ danh sách sở hữu trên các cặp như `(Int, &Int)`, danh sách thứ nhất chứa các số nguyên và danh sách thứ hai chứa các tham chiếu ban đầu. Đối tượng gốc của chúng phải còn sống trong khi các tham chiếu đó được sử dụng.

`try_collect()` mặc định gọi `extend_one` cho mỗi mục `Result.Ok` và trả về bộ tích lũy trong `Result.Ok` khi con trỏ lặp cạn kiệt. Quá trình thu thập dừng lại ở lỗi đầu tiên. Giá trị của lỗi đó được trả về trong `Result.Err`.

`sum()` mặc định bắt đầu với `Self.Item.zero()` và cộng từng mục theo thứ tự. `product()` mặc định bắt đầu với `Self.Item.one()` và nhân từng mục theo thứ tự. Một con trỏ lặp rỗng trả về phần tử đơn vị tương ứng. Cả hai phương thức gọi trực tiếp `next()`, kể cả trên các con trỏ lặp ghi đè `fold`.

Các phương thức mặc định `sum_by(map)` và `product_by(map)` gọi `map` một lần với tham chiếu dùng chung tới mỗi mục, theo thứ tự của con trỏ lặp. Chúng bắt đầu bằng phần tử đơn vị phép cộng hoặc phép nhân của kiểu kết quả. Với con trỏ lặp xuất ra 4, 3, 2, 1, hàm ánh xạ dưới đây cho tổng bằng 14 và tích bằng 120. Một con trỏ số nguyên rỗng cho lần lượt 0 và 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Một hàm ánh xạ có thể chuyển tiếp một tham chiếu đã được lưu sẵn trong mục khi đối tượng đích của nó sống lâu hơn kết quả. Một tham chiếu tới trường riêng của một mục tạm thời không thể thoát ra khỏi lời gọi. Một bản ghi bộ tích lũy tùy chỉnh mang tham chiếu dùng chung có thể gây ra lỗi hủy định kiểu trong trình thông dịch khi chạy `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> bất kỳ C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (ngắt mạch khi gặp false)
.any(|x| pred(x))        // -> Bool (ngắt mạch khi gặp true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Vị từ truyền cho `try_find` mượn từng mục một lần, theo thứ tự đầu vào. Kết quả `true` trả về `Result.Ok(Maybe.Some(item))`. Khi con trỏ lặp cạn kiệt, kết quả là `Result.Ok(Maybe.None)`. Lỗi đầu tiên làm dừng tìm kiếm. Một lỗi có thể mang tham chiếu đã được lưu trong mục miễn là đối tượng đích của nó vẫn còn sống. Trình biên dịch từ chối một lỗi mượn một trường nội tuyến của mục tạm thời, ngay cả khi bên gọi đọc lỗi đó ngay lập tức.

Các phương thức tìm cực trị một kết quả trả về mục đầu tiên có giá trị hoặc khóa thắng cuộc. Một con trỏ lặp rỗng trả về `Maybe.None`. Một con trỏ một phần tử trả về mục của nó mà không gọi bộ so sánh hay hàm khóa. Với mỗi mục tiếp theo, `min_by` và `max_by` truyền ứng viên ở tham số thứ nhất và phần tử thắng hiện tại ở tham số thứ hai. Các phương thức theo khóa tính khóa của từng mục trong hai mục đó để so sánh.

Ví dụ, xét năm bản ghi có khóa lần lượt là 2, 1, 4, 1, 4. Với các khóa đó theo thứ tự thông thường, `min()` trả về bản ghi thứ hai và `max()` trả về bản ghi thứ ba. Một bộ so sánh sắp xếp khóa từ lớn đến nhỏ sẽ đảo ngược các kết quả đó. Bộ so sánh chạy bốn lần trên năm bản ghi này.

Một con trỏ lặp có thể xuất ra bản ghi chứa tham chiếu tới dữ liệu bên ngoài. Một phương thức tìm cực trị có thể trả về bản ghi đó khi đối tượng đích sống lâu hơn kết quả. Trình kiểm tra kiểu từ chối việc trả về một mục mượn trường của chính con trỏ lặp đã bị tiêu thụ.

`List<Int>.iter()` xuất ra `&Int`, nên hàm khóa cho con trỏ lặp này nhận `&&Int`. Giải tham chiếu hai lần để so sánh các số nguyên. Trên danh sách dưới đây, `low` là 1 và `high` là 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Một bộ so sánh cho cùng con trỏ lặp nhận hai đối số `&&Int`. Ví dụ, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` so sánh các số nguyên bên dưới và trả về một tham chiếu vào `l`. Danh sách phải sống lâu hơn tham chiếu đó.

Trên một iterator hai đầu, `items.rev().fold(initial, combine)` gọi `items.rfold(initial, combine)`. Theo chiều ngược lại, `items.rev().rfold(initial, combine)` gọi `items.fold(initial, combine)`. Iterator đảo chiều truyền giá trị khởi đầu và hàm gọi lại tới phương thức được chọn. Với một iterator trên các chữ số 1, 2, 3 cùng các hàm fold mặc định, gập iterator đảo chiều với giá trị khởi đầu 0 và hàm gọi lại `|acc, digit| acc * 10 + digit` tạo ra 321.

Các phương thức mặc định `is_sorted()`, `is_sorted_by(compare)`, và `is_sorted_by_key(key)` dừng tại cặp sai thứ tự đầu tiên. Một iterator rỗng được xem là đã sắp xếp. Bộ so sánh nhận mục đứng trước ở tham số đầu tiên. Hàm khóa chạy trên cả hai mục của mỗi cặp kề nhau, nên với đầu vào `1, 3, 2` nó thấy `1, 3, 3, 2`. `is_partitioned(predicate)` mặc định dừng tại mục khớp đầu tiên đứng sau một mục không khớp.

`min_max_by_key(f)` mặc định so sánh các khóa đã lưu đệm qua phương thức `Ord.cmp` của chúng. Các khóa bằng nhau giữ lại mục đầu tiên theo thứ tự đầu vào. Với con trỏ lặp khác rỗng, nó gọi `f` hai lần trên mục đầu tiên và một lần trên mỗi mục sau đó. Một con trỏ lặp rỗng không gọi `f` lần nào. Mọi tham chiếu trong khóa đã lưu đệm phải còn hợp lệ trong khi con trỏ lặp tiến bước. Với một bản ghi có các trường `score: &Int` và `serial: Int`, khóa chứa `reading.score` giữ nguyên tham chiếu gốc. Phép tìm kiếm từ chối khóa chứa `&reading.serial` vì nó có thể giữ khóa đó sau khi mục bị hủy.

`min_max()` mặc định tìm cả hai cực trị trong một lượt duyệt. Với các số nguyên 7, 2, 6, 9, 1, 4, nó trả về `Maybe.Some((1, 9))`. Một con trỏ lặp chỉ chứa 7 trả về `Maybe.Some((7, 7))`, và một con trỏ lặp rỗng trả về `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Phương thức điều hợp (lười — trả về iterator mới) {#adapter-methods-lazy-return-new-iterators}

Việc khởi tạo một chu trình (`cycle`) gọi `clone()` của con trỏ lặp và lưu con trỏ lặp gốc cùng với bản sao. Một con trỏ lặp có thể sao chép tham chiếu tới dữ liệu bên ngoài. Nếu hàm `clone` của nó lấy địa chỉ của một trường nội tuyến thuộc con trỏ lặp gốc, trình biên dịch sẽ từ chối khởi tạo. Bước khởi động lại tổng quát thất bại ở bước kiểm tra kiểu nghiêm ngặt khi nó thay thế con trỏ lặp đang hoạt động.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — các mục ngoài cài đặt IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — xuất ra (Int, Item)
.peekable()                   // PeekableIter — bổ sung .peek()
.dedup()                      // DedupIter — loại bỏ các phần tử bằng nhau liên tiếp
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — cho đi qua kèm tác dụng phụ
.fuse()                       // FuseIter — None giữ nguyên là None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — các nhóm không chồng lấn tối đa n phần tử
.windows(n)                   // WindowsIter — cửa sổ trượt
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — xuất ra (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — dừng khi gặp None
.by_ref()                     // ByRef — lặp mà không tiêu thụ
```

`take_while` hủy bỏ mục đầu tiên không thỏa vị từ của nó và kết thúc tại đó. Nó cũng kết thúc nếu nguồn của nó trả về `Maybe.None`. `skip_while` xuất ra mục đầu tiên không thỏa vị từ và mọi mục tiếp theo. Một lần kết thúc tạm thời trong khi đang bỏ qua vẫn giữ vị từ ở trạng thái hoạt động.

`successors(first, f)` xuất ra các phần tử bắt đầu từ `first`. Tại mỗi bước, nó gọi `f` một lần với tham chiếu dùng chung tới phần tử hiện tại, lưu phần tử kế tiếp và xuất ra phần tử hiện tại theo giá trị. Một hạt giống rỗng không tạo ra phần tử nào. Các lần thăm dò tiếp theo trên một con trỏ lặp đã cạn kiệt sẽ không gọi hàm gọi lại. Hủy một con trỏ lặp mới tiêu thụ một phần sẽ hủy phần tử đang chờ của nó. Một phần tử kế tiếp có thể mang tham chiếu đã lưu sẵn trong phần tử tiền nhiệm miễn là đối tượng đích còn sống.

`dedup()` xuất ra mục đầu tiên của mỗi chuỗi các phần tử bằng nhau liên tiếp. Nó lưu một bản sao để so sánh và hủy từng mục bị bỏ qua. Một khi đã có một mục được xuất ra, cận dưới kích thước là bằng không vì mọi mục còn lại đều có thể bằng mục đã lưu.

`pairwise()` thăm dò nguồn của nó một lần lúc khởi tạo. Mỗi cặp chứa mục trước đã lưu và mục tiếp theo từ nguồn. Con trỏ lặp lưu một bản sao của mục tiếp theo đó cho cặp kế tiếp. Nguồn rỗng và nguồn một phần tử không tạo ra cặp nào.

`map_while(f)` kết thúc ở kết quả rỗng đầu tiên từ nguồn hoặc từ hàm gọi lại. Các lần thăm dò sau giữ nguyên trạng thái rỗng và không bao giờ gọi lại nguồn hoặc hàm gọi lại.

Khi `chain` đi hết con trỏ lặp thứ nhất theo chiều tiến, nó hủy con trỏ lặp đó và tiếp tục với con trỏ lặp thứ hai. Từ phía sau, nó thăm dò con trỏ lặp thứ hai trước. `fuse` hủy con trỏ lặp bên trong của nó ở lần thăm dò rỗng đầu tiên từ bất kỳ đầu nào. Các lần thăm dò sau đó giữ nguyên trạng thái rỗng.

`peekable().peek()` mượn mục tiếp theo và `peek_mut()` cho phép bên gọi thay đổi nó. Các lần nhìn trước lặp lại dùng lại cùng một mục đó. Lời gọi `next()` tiếp theo lấy mục đã lưu đệm với giá trị hiện tại của nó. Một lần thăm dò rỗng cũng được lưu đệm. Sau khi `next()` trả về kết quả rỗng đó, một lần thăm dò sau sẽ tiếp tục chạy con trỏ lặp bên dưới. Hủy bộ điều hợp sẽ hủy mọi mục còn nằm trong bộ đệm của nó.

`chunks(n)` di chuyển các mục liên tiếp vào các danh sách tối đa `n` phần tử. Nó xuất ra nhóm bán phần cuối cùng một lần. Sau khi nguồn lần đầu trả về `Maybe.None`, con trỏ lặp giữ nguyên trạng thái cạn kiệt. Kích thước phải là số dương.

Dùng `windows(n)` để đọc các nhóm chồng lấn gồm `n` mục từ một con trỏ lặp có kiểu mục cài đặt `Clone`. Mỗi cửa sổ đầy nhân bản các phần tử của nó vào một danh sách mới. Sau cửa sổ đầu tiên, mỗi mục nguồn mới đẩy cửa sổ tiến thêm một vị trí. Nguồn ngắn hơn kích thước cửa sổ trả về `Maybe.None`.

`zip_longest(other)` thăm dò độc lập hai con trỏ lặp. Khi một bên kết thúc, vị trí của nó trong mỗi cặp tiếp theo là `Maybe.None`. Con trỏ lặp ghép cặp kết thúc khi cả hai bên đã hoàn thành.

`step_by(n)` xuất ra mục đầu tiên và hủy các mục bị bỏ qua giữa các lần xuất. `inspect(f)` cho hàm gọi lại mượn từng mục được xuất ra một lần, theo thứ tự bên gọi đọc chúng. Bên gọi nhận chính mục đó sau khi hàm gọi lại trả về.

`cloned()` gọi `Clone.clone` của mục một lần cho mỗi tham chiếu được xuất ra từ bất kỳ đầu nào. Một lần thăm dò rỗng bỏ qua việc nhân bản. `cycle()` lưu một bản sao của con trỏ lặp khởi đầu. Khi con trỏ lặp hiện tại kết thúc, nó hủy con trỏ lặp đó và thăm dò một bản sao mới một lần. Nếu lần thăm dò đó rỗng, lời gọi trả về `Maybe.None`.

`enumerate().next_back()` đọc độ dài chính xác của con trỏ lặp bên trong trước khi thăm dò đầu sau của nó, kể cả trên một con trỏ lặp rỗng. Các lượt đọc ngược giữ nguyên các chỉ số tính từ không giống như các lượt đọc xuôi.

`scan(state, f)` gọi `f` khi con trỏ lặp bên trong xuất ra một mục. Hàm gọi lại có thể thay đổi trạng thái được lưu và trả về `Maybe.None`. Một lần thăm dò sau tiếp tục từ trạng thái đã cập nhật.

`filter(predicate)` kiểm tra các mục cho đến khi tìm thấy một mục để xuất ra. Vị từ nhận tham chiếu dùng chung tới mỗi mục nó đi qua. Trên một con trỏ lặp hai đầu, `next_back()` kiểm tra các mục theo thứ tự ngược lại.

Khi con trỏ lặp bên trong là hai đầu và có kích thước chính xác, `take(n).next_back()` xuất ra mục cuối cùng còn lại trong `n` mục đầu tiên. Nó hủy mọi mục vượt quá tiền tố đó trước khi trả về. Nếu `skip(n)` gặp `Maybe.None` trong khi đang bỏ qua, lần thăm dò đó vẫn được tính vào `n`. Một lời gọi sau tiếp tục với số lượng cần bỏ qua còn lại.

`flat_map(f)` đọc lần lượt từng con trỏ lặp do `f` trả về theo thứ tự. Hàm gọi lại chạy một lần cho mỗi mục ngoài đi tới được. Nó đọc mục ngoài tiếp theo sau khi con trỏ lặp bên trong hiện tại lần đầu trả về `Maybe.None`. Khi con trỏ lặp bên ngoài là fused, con trỏ lặp kết quả cũng là fused.

`flatten()` gọi `into_iter()` trên mỗi mục ngoài và xuất ra các mục bên trong theo thứ tự. `Maybe.None` đầu tiên từ một con trỏ lặp bên trong làm kết thúc con trỏ lặp đó. Một con trỏ lặp bên ngoài ở trạng thái fused làm cho con trỏ lặp đã làm phẳng cũng ở trạng thái fused ngay cả khi các con trỏ lặp bên trong của nó có thể chạy tiếp sau `Maybe.None`.

Con trỏ lặp do `intersperse(separator)` trả về nhân bản dấu phân tách đã lưu của nó một lần giữa mỗi cặp mục kế tiếp. `intersperse_with(make_separator)` gọi hàm tạo được cung cấp tại các vị trí tương tự. Đầu vào rỗng và đầu vào một mục không dùng dấu phân tách nào. Cả hai bộ điều hợp đọc mục tiếp theo trước khi xuất ra dấu phân tách và giữ mục đó cho lời gọi kế tiếp.

`interleave` đọc từ con trỏ lặp thứ nhất, rồi con trỏ lặp thứ hai, xen kẽ nhau khi cả hai còn xuất ra mục. Khi một con trỏ lặp cạn kiệt, con trỏ lặp còn lại cung cấp các mục còn dư. Hai con trỏ lặp fused có cùng kiểu mục tạo ra một con trỏ lặp fused. Ví dụ, xen kẽ `1, 2, 3` với `7` cho ra `1, 7, 2, 3`.

### Chuỗi thành ngữ {#idiomatic-chains}

```verum
// tổng bình phương các số lẻ trong 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// số nguyên tố đầu tiên > 1000
let p = count_from(1001).find(|n| is_prime(n));

// khử trùng lặp một danh sách đã sắp xếp và nối bằng dấu phẩy
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// tạo Map<Int, List<Text>> gom nhóm theo độ dài
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Bộ chuyển đổi dòng (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Bộ chuyển đổi dòng (transducer) kết hợp các phép biến đổi chuỗi một cách độc lập với nguồn dữ liệu hoặc bộ tích lũy bên dưới, thực thi trong một lượt duyệt duy nhất với các hàm bước đa hình bậc 2 (`fn<R>(...)`). Cả bốn kiểu — cùng hai hàm tạo `Continue` và `Reduced` — đều được tái xuất từ `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Các phương thức: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* phép biến đổi bước đa hình bậc 2 */ };
public type StatefulTransducer<A, B, S> is { /* trạng thái khởi đầu + biến đổi bậc 2 có trạng thái */ };
```

#### Các hàm tạo bộ chuyển đổi không trạng thái và có trạng thái (mô-đun `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Hàm tạo | Kiểu kết quả | Hành vi |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Bọc một phép biến đổi bước bậc 2 tùy chỉnh. |
| `Transducer.identity()` | `Transducer<A, A>` | Cho mọi phần tử đi qua nguyên vẹn. |
| `Transducer.map(f)` | `Transducer<A, B>` | Áp dụng `f: fn(A) -> B` cho từng phần tử. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Giữ lại các phần tử thỏa mãn `pred(&item)` là `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Ánh xạ bằng `f: fn(A) -> Maybe<B>` và loại bỏ `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Cho phần tử đi qua khi `pred(&item)` còn đúng, sau đó phát tín hiệu `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Gọi `f(&item)` mà không làm thay đổi luồng phần tử. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Ghép `first: Transducer<A, B>` rồi đến `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Gập một `List<Transducer<A, A>>` từ trái sang phải. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Xuất ra tối đa `n` phần tử rồi dừng sớm. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Bỏ qua `n` phần tử đầu tiên. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Bỏ qua các phần tử đứng đầu thỏa mãn `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Loại bỏ các phần tử trùng nhau liên tiếp (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Ghép cặp từng phần tử với chỉ số tính từ không của nó. |

Các bộ chuyển đổi dòng có trạng thái tùy chỉnh có thể được tạo bằng `StatefulTransducer.new(initial, transform)` và tháo gói bằng `into_parts()`. Điều khiển bộ chuyển đổi dòng thông qua `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (ngắt mạch khi gặp `ReduceResult.Reduced`; lưu ý rằng các đối tượng nhận `Iterator` xuyên mô-đun hiện cần một bộ điều hợp trung gian trước khi gọi `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Cạm bẫy — dùng lại iterator đã tiêu thụ {#pitfall-re-using-a-consumed-iterator}

Iterator chỉ dùng một lần trừ khi chúng cài đặt `Clone`. Dùng `.by_ref()`
khi bạn chỉ muốn tiêu thụ một phần của iterator rồi tiếp tục lặp sau đó.

### Các hàm tạo iterator và bộ điều hợp đảo ngược {#iterator-constructors-and-reverse-adapter}

`core.base` tái xuất các hàm tạo và kiểu iterator độc lập từ
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` và
bộ điều hợp đảo ngược hai đầu `Rev`.

---

## Cell (khả biến nội tại) {#cells-interior-mutability}

### `Cell<T>` — dựa trên sao chép, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // yêu cầu T: Clone
c.replace(100);      // trả về giá trị cũ
c.take();            // trả về giá trị, để lại Default (T: Default)
c.update(|v| v + 1); // áp dụng hàm tại chỗ
```

### `RefCell<T>` — kiểm tra mượn lúc chạy, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panic nếu có bất kỳ tham chiếu mượn nào đang hoạt động
    w.push(1);
}
{
    let r = rc.borrow();           // panic nếu có tham chiếu mượn khả biến đang hoạt động
    print(f"{r.len()}");
}

// Các biến thể không panic:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — ghi một lần {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — tính toán lười {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // tính ở lần gọi đầu tiên, lưu đệm
```

### Cài đặt giao thức {#protocol-implementations}

| Kiểu | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (khả biến nội tại) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (khả biến nội tại) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | có | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` và `RefCell` chủ ý **bỏ qua `Hash`** — tính khả biến nội tại
sẽ cho phép giá trị chứa bên trong (và do đó cả mã băm) thay đổi
giữa các lần chèn và tra cứu trong một `Map<Cell<T>, V>`, phá vỡ bất biến
của bảng ánh xạ. `OnceCell<T>` là dạng ghi một lần: một khi `set()`
thành công, cả `Eq` và `Hash` đều nhìn thấy cùng một giá trị mãi mãi, nên
bất biến Hash–Eq được giữ vững và `Map<OnceCell<T>, V>` hoàn toàn hợp lệ.

`Display` cho `Cell` / `OnceCell` ủy quyền trong suốt tới
`Display` của giá trị bên trong; lớp bọc vô hình đối với việc kết xuất hướng tới
người dùng. `Display` cho `RefCell` làm điều tương tự khi không có tham chiếu mượn
khả biến nào đang hoạt động và lùi về chuỗi canh `<borrowed>` trong trường hợp
ngược lại (vì cấp một tham chiếu mượn dùng chung cho `fmt` đồng thời với
một tham chiếu mượn khả biến sẽ vi phạm kiểm tra mượn động; in ra chuỗi canh
tốt hơn nhiều so với gây panic bên trong bộ máy định dạng).

Để xem các kiểu tương đương an toàn luồng, hãy xem [`core.sync`](/vi/docs/stdlib/sync) (`AtomicInt`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Kiểu | Ngữ nghĩa |
|---|---|
| `Heap<T>` | cấp phát heap duy nhất; được theo dõi bởi CBGR |
| `Shared<T>` | đếm tham chiếu nguyên tử; `Send + Sync` nếu `T: Send + Sync` |
| `Weak<T>` | tham chiếu không sở hữu tới `Shared<T>` (phá vỡ chu trình) |
| `Cow<T>` | sao chép khi ghi — mượn `&T` cho tới khi bạn gọi `.to_mut()` |
| `Pin<T>` | bọc một giá trị và cung cấp truy cập dùng chung tới nó |
| `ManuallyDrop<T>` | bọc `T` để ngăn hủy tự động |
| `MaybeUninit<T>` | bọc vùng nhớ có thể chưa khởi tạo; khởi tạo an toàn |

### `Heap<T>` {#heap}

Một `Heap<T>` sở hữu một vùng cấp phát. Truyền chủ sở hữu theo giá trị sẽ chuyển giao
quyền sở hữu. Để mượn phần tải, `as_ref()` và `as_mut()` so sánh
thế hệ và kỷ nguyên lưu trên chủ sở hữu với phần đầu vùng cấp phát.
Sự không khớp sẽ gây ra panic.

**Khởi tạo**

```verum
Heap.new(value: T) -> Heap<T>                          // panic khi hết bộ nhớ (OOM)
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // mẫu bit 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // không panic
```

`Heap.new_default()` và bản cài đặt `Default` cho `Heap<T>`
cấp phát giá trị được trả về bởi `T.default()`. Một bản ghi có thể tự cung cấp
các giá trị trường khởi đầu thông qua bản cài đặt `Default` của chính nó.

**Giải tham chiếu (kiểm tra bởi CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // giải tham chiếu ngầm định qua giao thức Deref — cùng kiểm tra CBGR
```

**Lấy hoặc chuyển giao phần tải**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` di chuyển giá trị ra ngoài và giải phóng vùng cấp phát.
`into_raw()` giữ vùng cấp phát còn sống và chuyển giao trách nhiệm đối với
nó cho bên gọi. Để thu hồi quyền sở hữu, hãy gọi `Heap.from_raw(p)` một lần
bên trong khối `unsafe` với con trỏ trả về từ `into_raw()`.
`leak()` tiêu thụ chủ sở hữu và trả về một tham chiếu khả biến. Vùng
cấp phát vẫn sống sau khi chủ sở hữu rời khỏi phạm vi.

**Nội quan CBGR**

Dùng các phương thức sau để kiểm tra một chủ sở hữu và phần đầu vùng cấp phát của nó.

```verum
h.generation()         -> UInt32     // giá trị lưu đệm từ lúc khởi tạo
h.epoch()              -> UInt16     // giá trị lưu đệm từ lúc khởi tạo
h.is_valid()           -> Bool       // cả gen + epoch khớp với phần đầu
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // đọc lại phần đầu một cách nguyên tử (Acquire)
h.current_epoch()      -> UInt16     // đọc lại epoch từ phần đầu
h.header_epoch()       -> UInt32     // bí danh của current_epoch (dạng UInt32)
h.capabilities()       -> UInt16     // các bit quyền năng ở phần đầu
h.header_size()        -> Int        // kích thước byte phần đầu CBGR (32)
```

`generation()` và `epoch()` đọc các giá trị lưu trên chủ sở hữu.
`header_generation()` và `current_epoch()` đọc các giá trị tương ứng
từ phần đầu vùng cấp phát với thứ tự acquire.

**Cài đặt giao thức**

| Giao thức | Ràng buộc | Hành vi |
|---|---|---|
| `Deref` / `DerefMut` | luôn có | `*h` gọi `as_ref` / `as_mut` (kiểm tra bởi CBGR) |
| `Drop` | luôn có | Đi nhanh tới hủy phần tải và `cbgr_dealloc` khi không có miền hazard nào hoạt động; ngược lại ủy quyền cho `core.mem.hazard.retire_cbgr_with_drop`, thu hồi thế hệ ngay lập tức và trì hoãn hủy phần tải cùng giải phóng vùng nhớ trong khi bất kỳ `HazardGuard` / `ThinRefGuard<T>` nào còn ghim khối đó. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — vùng cấp phát độc lập |
| `Debug` | `T: Debug` | bọc dạng `Heap(<inner>)` |
| `Display` | `T: Display` | trong suốt — ủy quyền tới `T.fmt`, lớp bọc vô hình |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` và `Weak<T>` {#shared-and-weak}

```verum
// `new` là hàm liên kết duy nhất ở đây; phần còn lại là các PHƯƠNG THỨC.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Một bản sao theo giá trị của handle yếu và một lời gọi `clone()` tường minh mỗi thứ cộng thêm một bộ quan sát yếu.
Lưu trữ handle trong một bản ghi sẽ cấp cho bản ghi đó bộ quan sát riêng của nó.
Sau khi chủ sở hữu mạnh cuối cùng bị hủy, các bộ quan sát hiện có vẫn có thể được sao chép
và các lời gọi `upgrade()` của chúng trả về `Maybe.None`.

`Weak<T>` mang **`Eq`** và **`Hash`** dựa trên danh tính — hai
`Weak<T>` so sánh bằng nhau khi và chỉ khi chúng được tạo từ cùng một
vùng cấp phát `Shared<T>` (khớp `pointer + generation + epoch`).
Đây là phép bằng hợp lệ duy nhất cho handle yếu: so sánh giá trị bên trong
sẽ đòi hỏi nâng cấp rồi giải tham chiếu, nhưng việc nâng cấp có thể thất bại
giữa chừng phép so sánh nếu một luồng khác hủy `Shared` cuối cùng, làm phá vỡ
tính bắc cầu. Phép bằng theo danh tính giúp `Map<Weak<T>, V>` hoạt động
(bộ nhớ đệm phá chu trình, sổ đăng ký bộ quan sát khóa yếu).
`Debug` trên `Weak<T>` kết xuất `Weak { gen: N, epoch: M, alive }` hoặc
`… dropped }` cho bản kết xuất hậu kiểm mà không làm rò rỉ con trỏ thô.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // nhân bản nếu đang ở trạng thái Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) sở hữu phần tải của nó trong một vùng cấp phát `Heap<T>` tại địa chỉ ổn định xuyên suốt các phép di chuyển lớp bọc. Truy cập dùng chung qua `get_ref()` / `as_ref()` giữ nguyên phần tải tại chỗ cho mọi `T`.

`pin.set(value)` yêu cầu `T: Unpin`. Nó lưu giá trị thay thế và trả về giá trị trước đó. Bên gọi nhận quyền sở hữu giá trị đó và phải tiêu thụ nó khi `T` là tuyến tính. Gọi `pin.into_inner()` trích xuất phần tải (cũng yêu cầu `T: Unpin`).

### Hàm trợ giúp con trỏ thô và bộ nhớ {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // rò rỉ bộ nhớ
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // hoán đổi giá trị tại chỗ
copy(dst, src, count)                          // sao chép an toàn khi chồng lấn
copy_nonoverlapping(dst, src, count)           // sao chép không chồng lấn
memcmp(a, b, count)                            // so sánh byte thô
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // cấp phát có thể lỗi
try_realloc(ptr, old_layout, new_size)
```

### Cài đặt giao thức — Display trong suốt, Debug có bọc {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Các kiểu con trỏ thông minh trong `core.base.memory` tuân theo một sự bất đối xứng
có chủ đích giữa **Display** và **Debug**:

| Kiểu | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — lớp bọc vô hình | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — lớp bọc vô hình | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — vô hình | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Lý do**:

  * `Display` dành cho **kết xuất hướng tới người dùng** — `print(x)`,
    `f"…{x}…"`, thân lỗi giao thức mạng, dòng nhật ký. Các con trỏ
    dạng hộp về mặt khái niệm là vô hình ở tầng này:
    `print(Heap.new(42))` nên tạo ra `42`, chứ không phải `Heap(42)`.

  * `Debug` dành cho **phần tải nhật ký có cấu trúc** — `core.base.log.{trace,debug,info,warn,error}`,
    `f"…{x:?}…"`, bản kết xuất kiểu gdb, bộ tuần tự hóa ảnh chụp nhanh. Ở đây,
    lớp bọc CHÍNH LÀ thông tin: biết `Heap("hello")` so với chuỗi trần
    `"hello"` giúp phân biệt "sở hữu trên heap" với một giá trị trên ngăn xếp
    trong quá trình phân tích sự cố.

Sự tách biệt này nhất quán với [hợp đồng bộ ba Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
ở trên — mọi kiểu con trỏ công khai trong thư viện chuẩn đều cung cấp
`Display + Debug + Eq + Hash + Clone + Default + Ord` (được kiểm soát bởi
ràng buộc của kiểu bên trong).

Để xem đầy đủ các nguyên thủy bộ nhớ, hãy xem [`mem`](/vi/docs/stdlib/mem).

---

## `panic` và khẳng định {#panic-and-assertions}

### Hoảng loạn (Panic) {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // tức thì; không tháo ngăn xếp (unwinding)
exit(code) -> !
```

### Khẳng định {#assertions}

Các khẳng định lõi — luôn bật, panic khi thất bại:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Các khẳng định mở rộng (được bổ sung cho kiểm thử chất lượng tham chiếu — xem
**[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**):

```verum
// So sánh Float với dung sai — hãy dùng hàm này THAY CHO assert_eq
// trên mọi giá trị kiểu Float; phép bằng IEEE-754 trực tiếp gần như không bao giờ
// là thứ bạn muốn sau các phép tính số học.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Kiểm tra khoảng đóng: thất bại nếu v < lo hoặc v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Kiểm tra sắp xếp tăng dần trên &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Kiểm tra phần tử thuộc danh sách. Quét tuyến tính O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Kỳ vọng closure gây panic. Thành công khi và chỉ khi nó panic; khẳng định
// thất bại nếu closure trả về bình thường. Cài đặt qua catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Các biến thể chỉ dùng trong bản gỡ lỗi — bị loại bỏ trong bản phát hành (release):

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Điểm đánh dấu {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Bắt panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Dùng `catch_unwind_async` khi hàm gọi lại `await` công việc. Một lần trả về bình thường cho
`Result.Ok(value)`. Một panic tháo ngăn xếp qua hàm gọi lại đó sẽ cho cùng
thông điệp và vị trí mã nguồn như thao tác đồng bộ.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Hàm trợ giúp thời điểm biên dịch {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Khi bật tháo ngăn xếp (unwinding), `catch_unwind` trả về `Result.Err(PanicInfo)` khi
hàm gọi lại panic. Với một panic do `panic_at` phát ra, `info.location()`
trả về tệp, dòng và cột đã ghi nhận trong `Maybe.Some`. Với
`panic(message)`, nó trả về `Maybe.None`. `resume_unwind` bảo toàn thông điệp và vị trí ban đầu.

Hàm không an toàn [`core.sys.init.set_panic_handler`](./sys.md#initialization)
cài đặt một hàm gọi lại chạy một lần khi một panic bắt đầu. Nó nhận
thông điệp, tệp, dòng và cột thông qua `&SysInitPanicInfo`. Trình biên dịch
phải chứng minh được rằng cả lời gọi lẫn việc dọn dẹp mọi giá trị được bắt giữ
đều hoàn tất mà không tạm ngưng (suspend). Bộ xử lý mặc định ghi chi tiết panic
ra luồng lỗi chuẩn (stderr).

### `dbg` — in và truyền qua {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — môi trường tiến trình {#env-process-environment}

### Tham số dòng lệnh {#cli-arguments}

`args()` trả về tên chương trình theo sau bởi các tham số của nó dưới dạng `List<Text>`.
Trong trình thông dịch, chỉ số không là đường dẫn đầu vào. Trong một tệp thực thi gốc, đó
là tên chương trình do hệ điều hành cung cấp. Các tham số rỗng và các giá trị
`--` nguyên văn được truyền cho chương trình mỗi thứ chiếm một vị trí.

`args_count()` trả về số lượng mục. `arg(i)` đọc một mục dưới dạng
`Maybe<Text>` và trả về `Maybe.None` cho chỉ số nằm ngoài danh sách.
`args_os()` trả về một iterator `Args` qua chính các mục đó dưới dạng văn bản. Tại ranh giới hệ điều hành,
UTF-8 sai định dạng được giải mã bằng ký tự thay thế chuẩn.

### Biến môi trường {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator qua (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` là `NotPresent | NotUnicode(List<Byte>)`.

`vars()` chụp một bản chụp nhanh của môi trường tiến trình. Mỗi cặp chứa
tên và giá trị của nó, bao gồm cả giá trị rỗng hoặc bất kỳ ký tự `=` nào
nằm trong giá trị. Các thay đổi được thực hiện sau lời gọi chỉ hiển thị với một iterator mới.

### Vị trí chuẩn {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME hoặc USERPROFILE
user() -> Maybe<Text>           // USER hoặc USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL hoặc COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP hoặc /tmp
```

### Thông tin nền tảng {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" hoặc "windows"
```

### Thoát tiến trình {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Tiện ích đường dẫn {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // tách chuỗi kiểu PATH
```

---

## `Data` — giá trị định kiểu động {#data-dynamic-typed-value}

Khi bạn thực sự chưa biết lược đồ (ví dụ: đọc cấu hình JSON
tùy ý), `Data` là giá trị động kiểu JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Khởi tạo và phân tích cú pháp {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Vị từ kiểu và hàm truy cập {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Truy cập đối tượng và mảng {#object-and-array-access}

Một đối tượng dùng khóa `Text` và một mảng dùng chỉ số `Int`. Dấu ngoặc vuông chọn
giá trị `Data` được lưu trữ, nên các biểu thức như `root["items"][0]` có thể đi theo
các giá trị lồng nhau. Khóa bị thiếu, chỉ số vượt biên hoặc sai loại
vùng chứa sẽ gây ra panic.

Trên macOS, mã gốc (native) có thể hủy ngang (abort) trong khi khởi tạo một đối tượng `Data` chứa
một mảng và một trường thứ hai, trước lần tra cứu đầu tiên. Trình thông dịch có thể
khởi tạo và lập chỉ số cùng đối tượng đó.

| Thao tác | Kết quả |
|---|---|
| `value.get(key)`, `value.at(index)` | Tham chiếu dùng chung trong `Maybe.Some` khi khe chứa tồn tại. |
| `value.get_mut(key)`, `value.at_mut(index)` | Tham chiếu khả biến trong `Maybe.Some`. Ghi qua đó sẽ cập nhật vùng chứa. |
| `value.keys()`, `value.values()` | Danh sách tùy chọn các khóa hoặc giá trị từ một đối tượng. |

Các phép tra cứu tùy chọn trả về `Maybe.None` đối với khóa bị thiếu, chỉ số âm hoặc
vượt biên, hoặc một loại vùng chứa khác. Một khe chứa `Data.Null`
vẫn trả về `Maybe.Some`.

### Hợp nhất và xuất văn bản {#merging-and-text-output}

`value.merge(&other)` và `value.deep_merge(&other)` kết hợp các giá trị.
`value.to_json()` kết xuất JSON và `value.to_json_pretty()` thêm
thụt lề. Khóa đối tượng và giá trị văn bản được đặt trong ngoặc kép và thoát ký tự.
`value.to_string()` trả về các ký tự gốc của một giá trị văn bản và
dùng dạng JSON gọn cho các biến thể khác.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Đối với các lược đồ có kiểu cố định, hãy ưu tiên kiểu bản ghi chuyên biệt với `@derive(Serialize,
Deserialize)` — xem [`serde.vr`](#serialisation-serialize-deserialize) bên dưới.

---

## Tuần tự hóa — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Định dạng được cung cấp bởi một bản cài đặt của cặp giao thức đối ngẫu `Serializer` /
`Deserializer` (một bản cho mỗi định dạng: JSON, TOML, YAML, …). Phần lớn
kiểu của người dùng chỉ cần `@derive(Serialize, Deserialize)` và để một
trình điều khiển định dạng trong [`core.encoding`](/vi/docs/stdlib/encoding) hoặc
[`core.configuration`](/vi/docs/stdlib/configuration) điều khiển việc tuần tự hóa.

Các trình dựng trợ giúp:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Trình điều khiển định dạng mượn bộ tuần tự hóa đang hoạt động của nó khi bắt đầu một bản ghi. |
| `RecordSerializer.serialize_field(name, &value)` | Ghi tên trường, sau đó yêu cầu giá trị tự tuần tự hóa vào cùng định dạng đó. |
| `RecordSerializer.end()` | Tiêu thụ trình ghi và trả về đầu ra của `serialize_none()` thuộc định dạng đó. |

Một lỗi về tên sẽ dừng việc ghi trường trước khi định dạng nhận được giá trị của nó.
Một lỗi về giá trị được trả về cho bên gọi sau khi tên đã được ghi.
Một định dạng chỉ lưu trữ các bộ đếm vô hướng có thể kết thúc cùng trình ghi đó bằng
`end()` sau một lần ghi trường thành công hoặc sau khi xử lý một lỗi trường.
Nếu định dạng giữ tham chiếu tới giá trị của một trường, giá trị đó phải sống ít nhất
bằng thời gian định dạng sử dụng nó.

`SerdeError` là lỗi chung: các hàm tạo bao gồm
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — vết ngăn xếp và chuỗi lỗi {#error-backtraces-and-chains}

Một `StackFrame` phơi bày tên hàm, tên tệp, dòng và cột của nó. Đọc các
khung của một `Backtrace` qua `frames()` theo thứ tự từ trong cùng ra ngoài cùng.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Phương thức | Kết quả |
|---|---|
| `Backtrace.capture()` | Chụp ngăn xếp lời gọi VBC hiện tại trong trình thông dịch. Mã gốc trả về vết rỗng. |
| `Backtrace.from_frames(frames)` | Giữ lại các khung được cung cấp theo đúng thứ tự. |
| `bt.frames()` | Mượn danh sách các khung. |
| `bt.is_empty()`, `bt.len()` | Báo cáo danh sách có rỗng không và chứa bao nhiêu khung. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Kết xuất chuỗi lỗi {#chain-rendering}

`format_error_chain(&error)` trả về mô tả đầu tiên theo sau bởi một
dòng bắt đầu bằng `caused by: ` cho mỗi nguồn gốc. `ErrorChain.new(&error)`
cài đặt cả `Iterator` lẫn `IntoIterator` và xuất ra các mô tả tương tự theo
đúng thứ tự, vì vậy bạn có thể tiêu thụ trực tiếp trong vòng lặp
`for cause in ErrorChain.new(&error)` hoặc điều khiển thủ công bằng `next()`.
Một khi iterator trả về `Maybe.None`, các lời gọi tiếp theo tiếp tục trả về
`Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — giao thức ghi nhật ký có cấu trúc {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* mờ (opaque) */ };
```

### Hàm tạo mức nhật ký (hàm tự do) {#level-constructors-free-functions}

Cho các điểm nhập `mount` ưu tiên phong cách hàm tự do thay vì
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

Bản thân `LogLevel` cài đặt `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (mặc định là `Info`); `severity()` →
`0..4` và `name()` → `"TRACE".."ERROR"` là các hàm truy cập chủ lực.

### Khởi tạo `LogRecord` {#logrecord-construction}

*Các phương thức dựng nối chuỗi (mỗi phương thức trả về một bản ghi mới):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | chuẩn tắc 3 tham số |
| `LogRecord.simple(level, message)` | lối tắt, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — trình dựng mệnh lệnh {#logrecordbuilder-imperative-builder}

Cho các nơi một bản ghi được lắp ghép qua các nhánh luồng điều khiển
(ví dụ đính kèm trường có điều kiện trước khi hoàn tất):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Giá trị mặc định: `Info` / thông điệp rỗng / không có trường / không có vị trí mã nguồn.

### Ghi nhật ký với nhà cung cấp {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` và `error` chuyển tiếp mức độ và thông điệp của chúng
tới logger trong phạm vi hiện tại. Khai báo `using [Logger]` trên các hàm
sử dụng các thao tác này và cung cấp một backend bằng `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` loại bỏ các thông điệp. Để cung cấp một backend cho ứng dụng, hãy cài đặt
`Logger.log` và `Logger.is_enabled` trên kiểu của nó. Một `provide Logger` lồng nhau
chọn backend bên trong cho khối đó và khôi phục backend bên ngoài khi
khối kết thúc. [Nhà cung cấp ngữ cảnh](./context.md)

---

## `coinductive` — phân tích tính sản sinh và tương đương đồng quy {#coinductive-productivity-bisimulation-analysis}

Dùng `corec_call` để ghi lại một lời gọi đệ quy và độ sâu canh giữ (guard depth) của nó. `check_productivity` báo cáo tên của các lời gọi không được canh giữ. Với hành vi quan sát được, hãy dựng một vết từ các quan sát có nhãn bằng `trace`.

`bisimilar_up_to(left, right, depth)` so sánh các nhãn và phần tải theo thứ tự. `Distinct.divergence_at` là chỉ số tính từ không của quan sát khác biệt đầu tiên, bao gồm cả một quan sát chỉ xuất hiện ở một bên. `Bisimilar.observed_depth` đếm số quan sát khớp nhau trong cận yêu cầu. Cận bằng không sẽ không kiểm tra vết nào.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Các giao thức đánh dấu ép kiểu (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Vành 0 (`primitive`, được tái xuất bởi `core.prelude`). `core.base.coercion` thay thế các danh sách tên kiểu mã hóa cứng trong trình kiểm tra kiểu bằng các giao thức đánh dấu rỗng mà các kiểu tham gia qua khối `implement`.

| Giao thức | Quy tắc ép kiểu của bộ hợp nhất | Các kiểu cài đặt tiêu biểu |
|---|---|---|
| `IntCoercible` | Ép kiểu hai chiều `Self ↔ Int` trong ngữ cảnh số học, so sánh và lập chỉ mục (chuyển đổi lúc chạy vẫn phụ thuộc vào `Cast` / `From<Int>`). | Handle FFI, `FileDesc`, `Duration`, bitflags |
| `TensorLike` | Ép kiểu hai chiều `Float ↔ Tensor<Float>` trong các biểu thức toán học. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Chỉ là dấu đánh dấu khai báo** — bộ hợp nhất không đọc; dùng để ghi tài liệu cho việc hỗ trợ lập chỉ mục `[i: Int]`. | `List<T>`, lát cắt, `Range` |
| `RangeLike` | Chấp nhận các giá trị khoảng tại nơi kỳ vọng dạng dải lát cắt `(Maybe<USize>, Maybe<USize>)`. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Ép kiểu hai chiều `[Byte]` ↔ bản ghi FFI đóng gói qua ranh giới OS/ABI. | `Sockaddr`, `SockaddrIn`, các bản ghi `sockaddr` theo nền tảng |
| `SizedNumeric` | Ép kiểu chéo giữa các kiểu số định cỡ và lớp bọc vô hướng; **khác với `Numeric`** (không yêu cầu các phương thức số học). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Chấp nhận các nghĩa văn mảng kích thước cố định `[T; N]` tại nơi kỳ vọng một bộ chứa có thứ tự một tham số `C<T>`. | `List<T>` (**không** cài đặt cho tập hợp/ánh xạ không có thứ tự) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Phương thức nguyên thủy (`primitives.vr`) {#primitive-methods-primitives-vr}

Các phương thức nội tại trên các kiểu số, boolean và ký tự tích hợp (`core/base/primitives.vr`). Một số
điểm nổi bật — xem mã nguồn để biết đầy đủ ma trận các số nguyên định cỡ (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`).

Với các đối tượng nhận số nguyên có dấu và không dấu, `x.min(y)` và `x.max(y)` chọn
toán hạng nhỏ hơn hoặc lớn hơn theo thứ tự số nguyên của đối tượng nhận. Với
`lo <= hi`, `x.clamp(lo, hi)` trả về `lo` khi nhỏ hơn khoảng, `hi` khi lớn hơn
khoảng, và `x` khi nằm trong khoảng. Cả ba phương thức bảo toàn toàn bộ độ rộng số nguyên,
kể cả cho `Int128` và `UInt128`.

Phương thức số học `value.format_width(width, fill)` kết xuất văn bản thập phân mặc định và
đệm ở bên trái. Dấu âm được tính vào độ rộng. Ví dụ, độ rộng bằng bốn
với ký tự đệm `.` kết xuất `-7` thành `..-7`. Độ rộng nhỏ hơn hoặc bằng
độ dài của số sẽ giữ nguyên mọi chữ số.

Các phương thức số học `to_ne_bytes` và `from_ne_bytes` sử dụng thứ tự byte
của mục tiêu biên dịch. Mỗi giá trị chiếm toàn bộ độ rộng lưu trữ của nó. Ví dụ,
`Int` tạo ra một `List<Byte>` tám phần tử và `UInt128` tạo ra một
`List<Byte>` 16 phần tử. Các danh sách này được sở hữu độc lập và khả biến.
`Int32`, `UInt32` và các kiểu dấu phẩy động sử dụng mảng byte cố định.
`ISize` và `USize` dùng một `List<Byte>` có độ dài khớp với độ rộng con trỏ của mục tiêu
tính theo byte. Danh sách truyền vào `from_ne_bytes` phải chứa
chính xác số byte mà kiểu nhận yêu cầu.

### `Int` (64-bit có dấu) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Dùng `n.unsigned_abs()` khi trị tuyệt đối phải biểu diễn được cho mọi `Int`.
Kết quả `UInt64` của nó biểu diễn chính xác trị tuyệt đối của `Int.MIN` là
`9223372036854775808_u64`. Để phân tích văn bản cơ số 10, hãy dùng `text.parse_int()` (trong `core.text`) hoặc `FromStr`.

### `Float` (64-bit IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

Để phân tích văn bản thập phân thành `Float`, hãy dùng `text.parse_float()` (trong `core.text`) hoặc `FromStr`.

`Float32` sử dụng độ chính xác IEEE 754 binary32. Một phép ép kiểu từ `Float`, một nghĩa văn `_f32`,
và một nghĩa văn được gán vào biến `Float32` đều làm tròn về độ chính xác đó.
Ví dụ, `16777217.0 as Float32` khi mở rộng lại cho ra
`16777216.0`. `Float32.to_bits()` trả về `UInt32`. Mã hóa của
`1.0_f32` là `0x3f800000`, và `1e-40` là số cận chuẩn (subnormal) trong binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 hoặc 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` cài đặt `Display`, `Debug` và `ToString` (tạo ra `"true"` / `"false"`). Để phân tích giá trị boolean từ văn bản, hãy gọi `text.parse_bool()` (trong `core.text`).

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Các hàm phân loại Unicode bổ sung (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, hàm trợ giúp ASCII và `CharPattern`) nằm trong [`core.text`](/vi/docs/stdlib/text#char).

### `Byte` (bí danh cho `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Vì `Byte` là bí danh kiểu cho `UInt8`, mọi hằng số của `UInt8` (`MIN = 0`, `MAX = 255`, `BITS = 8`) và mọi phương thức số học/thao tác bit (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, v.v.) đều khả dụng. Chuyển đổi từ `Int` bằng phép ép kiểu tường minh (`n as Byte`) hoặc `TryFrom` có kiểm tra.

---

## Quản lý phiên bản, khớp mẫu và khoảng cách chuỗi {#ids-and-versioning}

:::info{title="Các định danh duy nhất nằm trong core.id"}
Các trình sinh định danh UUID (RFC 9562 v4/v7), ULID, NanoID và Snowflake thuộc về Vành 2 [`core.id`](/vi/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Phiên bản ngữ nghĩa 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` công khai các trường (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) cùng với các phương thức truy cập
`major()`, `minor()`, `patch()` (trả về `UInt64`), và `prerelease_identifiers()`
(trả về `&List<Text>`, rỗng đối với bản phát hành chính thức). `SemVer.parse` đọc một
chuỗi phiên bản đầy đủ. `SemVer` cài đặt `Display` (bao gồm siêu dữ liệu bản dựng), `Debug`
(`SemVer(...)`), `Eq`, `Ord`, `Clone`, và `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` sắp xếp phiên bản theo major, minor, rồi đến patch. Với cùng bộ số đó, một
bản tiền phát hành (prerelease) đứng trước bản phát hành chính thức. So sánh các định danh tiền phát hành theo thứ tự, với
định danh số đứng trước định danh chữ-số. Với cùng tiền tố chung, danh sách ngắn hơn
đứng trước. Siêu dữ liệu bản dựng không ảnh hưởng đến thứ tự ưu tiên.

`compare_prerelease` chỉ so sánh phần tiền phát hành với một `&List<Text>` đã phân tích
và trả về `Ordering` mà không xác thực các định danh. Định danh tiền phát hành dạng số
có thể vượt quá `UInt64`.

### Yêu cầu phiên bản {#version-requirements}

Đối với [các phụ thuộc đã xuất bản](/vi/docs/reference/verum-toml#version-requirements), hãy dùng
`core.base.semver_constraint.parse_cargo`. `parse_extended` và bí danh `parse` của nó
cũng cho phép các nhánh lựa chọn `||` cùng dấu cách hoặc tab giữa các phép so sánh. Mỗi
nhánh lựa chọn cho phép tối đa 32 phép so sánh. Dải gạch nối và ngoặc đơn không được hỗ trợ.

Cả hai trình phân tích cú pháp đều trả về `Result<SemVerConstraint, SemVerConstraintError>`. Các thành phần
phiên bản dạng số phải vừa trong `UInt64`. Số 0 đứng đầu không hợp lệ trong các thành phần này
và trong các định danh tiền phát hành dạng số. Hậu tố tiền phát hành và bản dựng yêu cầu phiên bản
đầy đủ `major.minor.patch`.

`matches_default` chỉ chấp nhận một bản tiền phát hành nếu có một nhánh lựa chọn khớp nêu
tường minh một bản tiền phát hành có cùng major, minor và patch.
`matches_allow_prerelease` bỏ điều kiện này nhưng vẫn kiểm tra các phép so sánh.
Siêu dữ liệu bản dựng không ảnh hưởng đến việc khớp.

### `glob` — khớp mẫu kiểu shell {#glob-shell-style-pattern-matching}

Vành 2 (`data`). Mount qua `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * không vượt qua dấu /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Hàm / Kiểu | Chữ ký / Biến thể |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (phân biệt hoa thường) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (biên dịch và khớp một lần; trả về `false` nếu mẫu không hợp lệ) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Dạng | Khớp với |
| ---- | ------- |
| `*` | chuỗi ký tự không phải dấu phân tách |
| `**` | số lượng bất kỳ các đoạn đường dẫn |
| `?` | một ký tự đơn không phải dấu phân tách |
| `[abc]` / `[a-z]` / `[!abc]` | lớp / dải / phủ định (cũng chấp nhận `^`) |
| `\c` | ký tự nguyên văn `c` |

`**` tuân theo `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — quy ước chuẩn
của `.gitignore` / tệp manifest không gian làm việc. Quá trình khớp chạy lặp trên một hàng boolean duy nhất với thời gian trường hợp xấu nhất `O(|pattern| * |path|)` và không quay lui đệ quy.

### `string_distance` — Levenshtein & Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Vành 2 (`data`). Các hàm trợ giúp tính khoảng cách chỉnh sửa và độ tương đồng ở mức byte cho gợi ý sửa lỗi chính tả, tìm kiếm mờ và liên kết bản ghi. Mount qua `mount core.base.string_distance;`.

| Hàm | Chữ ký | Ghi chú |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Khoảng cách chỉnh sửa chính xác (chèn/xóa/thay thế); thời gian `O(m * n)`, bộ nhớ `O(min(m, n))` qua hàng cuộn. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Dừng sớm với `Maybe.None` ngay khi mọi ô trong một hàng vượt quá `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Độ tương đồng Jaro trong đoạn `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro có cộng thưởng tiền tố chung tối đa 4 byte (`0.1 * prefix * (1 - jaro)`) khi độ tương đồng cơ sở tối thiểu là `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Trả về `(best_index, distance)` nằm trong `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Hàm bọc tiện ích cho `Text` bên trên `levenshtein`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Hàm bọc tiện ích cho `Text` bên trên `jaro`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Hàm bọc tiện ích cho `Text` bên trên `jaro_winkler`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Trả về bản sao của ứng viên gần nhất trong phạm vi `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Top `n` cặp `(candidate, distance)` sắp xếp tăng dần theo khoảng cách (bằng nhau thì giữ thứ tự đầu vào). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Bí danh kết quả ở gốc và hằng số phiên bản {#root-result-aliases-and-version-constants}

`core.base` cũng xuất khẩu các bí danh kết quả tiện ích `TextResult<T>`
(`Result<T, Text>`) và `StdResult<T>` (`Result<T, Error>`), cùng các hằng
số phiên bản thư viện chuẩn `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` và `VERSION_PATCH` /
`PATCH_VERSION`.

---

## Xem thêm {#see-also}

- **[collections](/vi/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/vi/docs/stdlib/text)** — `Text` (chuỗi UTF-8), `Char`, bộ định dạng, regex, nghĩa văn gắn thẻ (tagged literals).
- **[mem](/vi/docs/stdlib/mem)** — bộ cấp phát CBGR và phần cài đặt bên dưới `Heap` / `Shared`.
- **[sync](/vi/docs/stdlib/sync)** — các kiểu tương đương an toàn luồng của `Cell`, nguyên tử, `Mutex`, `RwLock`.
- **[Ngôn ngữ → mẫu khớp](/vi/docs/language/patterns)** — cú pháp mẫu dùng với `Maybe` / `Result`.
- **[Ngôn ngữ → xử lý lỗi](/vi/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
