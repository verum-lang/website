---
sidebar_position: 9
title: Chẩn đoán Meta
description: 'Tham chiếu đầy đủ các mã lỗi hệ thống meta (M0xx–M6xx), lỗi hàm meta ở vị trí biểu thức (E0410, E0441–E0446), cảnh báo thuộc tính (W0400–W0403), cảnh báo giai đoạn (W1000–W1002) và khuyến nghị của trình kiểm tra meta.'
locale: "vi"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/vi/docs/language/meta/error-codes"
---

# Chẩn đoán phân hệ meta {#meta-subsystem-diagnostics}

Phân hệ siêu lập trình phát ra các chẩn đoán có cấu trúc thông qua đường ống
chẩn đoán chuẩn của trình biên dịch (`verum build`, `verum check`, và LSP).

Trang này ghi chép mọi mã được phát ra bởi:

1. **Xác thực hàm meta & thuộc tính** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Bộ đánh giá meta, hộp cát, trích dẫn và vệ sinh**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Trình kiểm tra meta** (`crates/verum_compiler/src/meta/linter/`) — các
   kiểm tra bảo mật và an toàn trên thân `meta fn`.

## Bắt đầu nhanh {#quick-start}

Gọi các hàm meta ở vị trí biểu thức đã được triển khai (`@file()`,
`@stringify(...)`) có số ngôi chính xác được xác thực bởi bộ đăng ký của
trình biên dịch:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Lỗi hàm meta ở vị trí biểu thức (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Được xác thực đối chiếu với nguồn thẩm quyền duy nhất `verum_ast::meta_fn::REGISTRY`
trước khi suy luận kiểu:

| Mã | Điều kiện |
|----|-----------|
| `E0410` | Hàm meta không xác định: `@name(...)` không trùng với hàm meta đã đăng ký của trình biên dịch, không trùng `@builtin_*`, cũng không trùng khai báo `meta` nào trong phạm vi. |
| `E0441` | `@name(...)` gọi tên một macro `meta` đã khai báo trong phạm vi, nhưng việc mở rộng macro ở mức biểu thức chưa được hạ tầng biên dịch (lower) hỗ trợ. |
| `E0442` | `@name(...)` được đăng ký với `Status::Unimplemented` (được ngôn ngữ dành riêng, chưa có bước hạ tầng biên dịch). |
| `E0443` | Hàm meta được gọi với sai số lượng đối số (vi phạm `Arity`). |
| `E0444` | Đối số của hàm meta vi phạm `ArgKind` của nó (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), hoặc một điểm đánh dấu kiểu lập phương (cubical) được dùng ở vị trí giá trị. |
| `E0445` | Lỗi thời điểm biên dịch do chính lệnh gọi `@error("...")` của chương trình phát ra. |
| `E0446` | Hàm meta có số ngôi khác không được gọi tên trần không có dấu ngoặc đơn (không thể truyền như một giá trị; hãy bọc trong lambda). |
| `E0000` / `W0000` | Chẩn đoán được phát ra bên trong `meta fn` thông qua các hàm dựng sẵn `compile_error` / `compile_warning` (`using [CompileDiag]`); ở vị trí biểu thức, hãy dùng `@error("...")` (`E0445`) hoặc `@warning("...")`. |

## Cảnh báo thuộc tính khai báo, derive và giai đoạn {#declaration-attribute-derive-and-stage-warnings}

| Mã | Hạng mục | Ý nghĩa |
|----|----------|---------|
| `W0400` | Thuộc tính | Thuộc tính không xác định (được chấp nhận như một cảnh báo không tác dụng ở chế độ xác thực mặc định). |
| `W0401` | Thuộc tính | Thuộc tính hợp lệ được đặt trên một đối tượng không được hỗ trợ (lưu ý: `@repr` trên một hàm là lỗi biên dịch vô điều kiện). |
| `W0402` | Thuộc tính | Các thuộc tính xung đột trên cùng một mục (ví dụ: `@cold` + `@hot`), hoặc thuộc tính không xác định bị từ chối ở chế độ nghiêm ngặt (`allow_unknown = false`). |
| `W0403` | Thuộc tính | Trùng lặp thuộc tính không cho phép lặp trên cùng một mục (ví dụ: hai thuộc tính `@verify` hoặc hai thuộc tính `@inline`). |
| `W0507` | Derive | `@derive(...)` được chấp nhận về mặt cú pháp nhưng không sinh ra triển khai nào cho giao thức được yêu cầu trên kiểu này. |
| `W1000` | Phân giai đoạn | Không khớp giai đoạn trong một biểu thức `quote`. |
| `W1001` | Phân giai đoạn | Giai đoạn meta không được sử dụng. |
| `W1002` | Phân giai đoạn | Cảnh báo hạ cấp giai đoạn. |

## Mã lỗi bộ đánh giá meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) nhóm các lỗi đánh giá
thời điểm biên dịch thành bảy họ được đánh số. Một số mã chọn lọc cũng mang
hậu tố mã `E` chuẩn tương đương (ghi trong ngoặc đơn) để tương thích công cụ.

### `M0xx` — Lỗi meta cốt lõi {#m0xx-core-meta-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Không tìm thấy hàm meta trong phạm vi |
| `M002` | `MetaArityMismatch` | Sai số lượng đối số cho một hàm meta |
| `M003` | `TypeMismatch` (`E101`) | Không khớp kiểu trong một biểu thức meta |
| `M004` | `MetaEvaluationFailed` | Lỗi đánh giá thời điểm biên dịch tổng quát |
| `M005` | `CircularDependency` | Phụ thuộc gọi vòng giữa các hàm meta |
| `M006` | `InvalidMetaStage` | Mức giai đoạn không hợp lệ trong `meta(N)` hoặc `quote(M)` |
| `M007` | `MetaStageMismatch` | Vi phạm tính nhất quán giai đoạn (`current` so với `target`) |
| `M008` | `MetaFunctionNotPure` | Hàm meta có tác dụng phụ không được phép tại thời điểm biên dịch |

### `M1xx` — Lỗi builtin meta {#m1xx-meta-builtin-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M101` | `UnknownBuiltin` | Tên builtin meta không xác định |
| `M102` | `ArityMismatch` | Sai số lượng đối số cho một builtin meta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Kiểu đối số không khớp chữ ký của builtin |
| `M104` | `BuiltinEvalError` | Thực thi builtin meta thất bại |
| `M105` | `BuiltinNotAvailable` | Builtin không khả dụng ở giai đoạn hiện tại |
| `M106` | `AssertionFailed` | Khẳng định (assertion) thất bại trong quá trình thực thi thời điểm biên dịch |

### `M2xx` — Lỗi ngữ cảnh meta {#m2xx-meta-context-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M201` | `MissingContext` (`E100/E101`) | Builtin yêu cầu một ngữ cảnh chưa được khai báo trong `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Tên ngữ cảnh không xác định trong mệnh đề `using` |
| `M203` | `ContextCapabilityDenied` | Thao tác bị từ chối bởi các quyền năng của ngữ cảnh đang hoạt động |
| `M204` | `ContextScopeViolation` | Ngữ cảnh meta được sử dụng ngoài phạm vi hợp lệ của nó |
| `M205` | `DuplicateContext` | Cùng một ngữ cảnh được liệt kê nhiều hơn một lần trong `using [...]` |

### `M3xx` — Lỗi hộp cát và giới hạn tài nguyên {#m3xx-sandbox-and-resource-limit-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M301` | `ForbiddenOperation` (`E103`) | Thao tác bị cấm trong hộp cát meta (đồng hồ, RNG, tạo tiến trình, FFI, biến toàn cục khả biến) |
| `M302` | `MemoryLimitExceeded` | Vượt quá ngân sách bộ nhớ (mặc định hộp cát: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Vượt quá độ sâu đệ quy (mặc định hộp cát: `1_000`) |
| `M304` | `IterationLimitExceeded` | Vượt quá ngân sách số lần lặp (mặc định hộp cát: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Vượt quá ngân sách thời gian thực thi (mặc định hộp cát: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Cố gắng thực hiện I/O tệp hoặc mạng trong ngữ cảnh meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Cố gắng sử dụng cấu trúc `unsafe` trong ngữ cảnh meta |
| `M308` | `PathTraversalBlocked` | Đường dẫn tuyệt đối, truy cập ngược `..` hoặc liên kết tượng trưng trỏ ra ngoài bị chặn trong `BuildAssets` |

Khi gặp `M301` hoặc `M306`, hãy chuyển sang phương án thời điểm biên dịch được
cấp phép: `BuildAssets.load_text` / `BuildAssets.load` cho tệp chỉ đọc trong
phạm vi dự án, `ProjectInfo.package_version()` / `ProjectInfo.target_triple()`
cho siêu dữ liệu dựng tất định, và `Hygiene.gensym(...)` cho các định danh duy
nhất.

### `M4xx` — Lỗi quote và vệ sinh {#m4xx-quote-and-hygiene-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M400` | `InvalidQuoteSyntax` | Cú pháp sai định dạng bên trong khối `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Phép ghép `$` được sử dụng bên ngoài mọi khối `quote` bao quanh |
| `M402` | `HygieneViolation` | Phát hiện chiếm đoạt tên vô ý qua kiểm tra vệ sinh |
| `M403` | `GensymCollision` | Xung đột ký hiệu sinh tự động nội bộ |
| `M404` | `ScopeResolutionFailed` | Không thể phân giải liên kết trong mã được sinh |
| `M405` | `QuoteStageError` | Giai đoạn đích không hợp lệ (`quote(target)` với `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` được gọi trên một kiểu không có biểu diễn token tại thời điểm biên dịch |
| `M407` | `InvalidTokenTree` | Cây token sai định dạng bên trong một `quote` |
| `M408` | `CaptureNotDeclared` | Định danh bị chiếm đoạt mà không có liên kết tường minh hoặc phép ghép tham số |
| `M409` | `RepetitionMismatch` | Độ dài dãy không khớp trong phép mở rộng `$[for ...]` |

### `M5xx` — Lỗi tính toán mức kiểu {#m5xx-type-level-computation-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M501` | `TypeReductionFailed` | Phép tính mức kiểu không rút gọn được |
| `M502` | `NormalizationDiverged` | Chuẩn hóa kiểu vượt quá giới hạn số vòng lặp |
| `M503` | `SMTVerificationFailed` | Trình giải SMT không thể kiểm chứng một ràng buộc kiểu |
| `M504` | `ProofConstructionFailed` | Không thể dựng hạng tử chứng minh cho mục tiêu |
| `M505` | `RefinementViolation` | Vị từ tinh chỉnh bị vi phạm tại thời điểm biên dịch |
| `M506` | `MetaWhereUnsatisfied` | Ràng buộc `where meta` không được thỏa mãn |

### `M6xx` — Lỗi đánh giá hằng số {#m6xx-const-evaluation-errors}

| Mã | Biến thể | Ý nghĩa |
|----|----------|---------|
| `M601` | `NonConstExpression` | Biểu thức không thể được đánh giá tại thời điểm biên dịch |
| `M602` | `ConstOverflow` | Tràn số nguyên trong quá trình đánh giá hằng số |
| `M603` | `DivisionByZero` | Chia cho không trong quá trình đánh giá hằng số |
| `M604` | `ConstTypeMismatch` | Không khớp kiểu trong một biểu thức hằng số |
| `M605` | `IndexOutOfBounds` | Chỉ số mảng hoặc lát cắt vượt quá biên trong đánh giá hằng số |
| `M606` | `PatternNotExhaustive` | Các mẫu không vét cạn trong một `match` hằng số |
| `M607` | `NoMatchingArm` | Không có nhánh khớp trong một `match` hằng số |

## Phát ra chẩn đoán từ các hàm meta (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Tác giả macro báo cáo chẩn đoán hướng tới bên gọi thông qua
`core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Không có phương thức `abort`: hãy phát ra chẩn đoán và trả về
`TokenStream.empty()` để quá trình biên dịch báo cáo toàn bộ phát hiện trong
một lượt duy nhất. `CompileDiag.has_errors()`, `.error_count()` và
`.warning_count()` kiểm tra số lượng đã tích lũy.

Đối với các chẩn đoán đa vị trí (multi-span) kèm gợi ý sửa lỗi, hãy sử dụng
`DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Khuyến nghị của trình kiểm tra meta (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) kiểm tra
thân `meta fn` đối chiếu với mười tám mẫu bảo mật và an toàn:

- **Lỗi bảo mật (luôn là `error`):** tiêm nhiễm SQL, tiêm nhiễm lệnh, duyệt
  đường dẫn, thực thi mã động, truy cập bộ nhớ không an toàn, I/O ẩn, thay đổi
  biến toàn cục và lộ dữ liệu nhạy cảm.
- **Cảnh báo an toàn và hiệu năng (mặc định là `warning`):** nối chuỗi với
  đầu vào bên ngoài, nội suy định dạng không an toàn, nhầm lẫn kiểu, ép kiểu
  không kiểm tra, khả năng panic tại thời điểm biên dịch (`panic` / `unwrap`),
  đệ quy không giới hạn, vòng lặp không giới hạn, truy cập API thời gian chạy,
  thao tác không tất định, sử dụng tài nguyên quá mức và độ phức tạp chu trình
  vượt ngưỡng.
- **Thực thi chú thích:** một hàm được đánh dấu `@safe` kích hoạt bất kỳ mẫu
  không an toàn nào sẽ thất bại với một lỗi lint; một hàm không có chú thích có
  các mẫu không an toàn sẽ nhận cảnh báo và được tự động đánh dấu `@unsafe`.

## Đọc một chẩn đoán {#reading-a-diagnostic}

Mỗi chẩn đoán báo cáo mức độ nghiêm trọng, mã, thông điệp, vị trí chính và các
vị trí phụ, ghi chú và dòng trợ giúp tùy chọn:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` và `verum check` kết xuất các chẩn đoán ở dạng con người đọc được
trên stderr (cả hai lệnh hiện đều không chấp nhận cờ `--format json`). Chẩn đoán
JSON máy đọc được khả dụng thông qua LSP và trên các lệnh có hỗ trợ xuất JSON,
chẳng hạn `verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json`, và
`verum verify --lsp-mode`.

## Xem thêm {#see-also}

- **[Mô hình biên dịch](./compilation-model)** — các quy tắc hộp cát và ngân
  sách tài nguyên.
- **[Quote và vệ sinh](./quote-and-hygiene)** — cơ chế vệ sinh tập hợp phạm vi
  (sets-of-scopes) và `M400`–`M409`.
- **[Phân giai đoạn](./staging)** — số học giai đoạn và `M006` / `M007` /
  `M405` / `M406`.
- **[Tham chiếu → các hàm meta](/vi/docs/reference/meta-functions)** — `E0410`
  và `E0441`–`E0446`.
- **[stdlib → meta](/vi/docs/stdlib/meta)** — tham chiếu API `CompileDiag`.
