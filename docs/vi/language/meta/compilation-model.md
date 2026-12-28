---
sidebar_position: 2
title: Mô hình biên dịch
description: Cách trình biên dịch Verum lập lịch siêu lập trình — kiến trúc đa pha, hộp cát meta, đảm bảo tính tất định và giới hạn tài nguyên.
locale: "vi"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/vi/docs/language/meta/compilation-model"
---

# Mô hình biên dịch siêu lập trình {#the-metaprogramming-compilation-model}

Siêu lập trình được tích hợp trực tiếp vào đường ống biên dịch của Verum chứ
không phải được ghép thêm như một bộ tiền xử lý văn bản. Trang này giải thích
**khi nào** mã thời điểm biên dịch chạy, **những gì** hộp cát cho phép và cấm,
và **những** giới hạn tài nguyên nào bảo vệ mỗi lần thực thi.

## Bắt đầu nhanh {#quick-start}

Tính một hằng số bố cục đã căn chỉnh trong quá trình đánh giá tại thời điểm
biên dịch và tái sử dụng chính hàm `@const` đó lúc chạy:

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Bài toán con gà và quả trứng {#the-chicken-and-egg-problem}

Trong một đường ống một pha đơn giản, bước phân giải tên muốn mọi mục được
sinh ra phải tồn tại trước khi chạy, trong khi bước mở rộng macro muốn các kiểu
đã khai báo và các mục liên tệp phải hiển thị trước khi mở rộng.

Verum tránh xung đột này bằng một **mô hình biên dịch đa pha**, đăng ký các
khai báo trên tất cả các mô-đun trước khi chạy mở rộng hoặc kiểm tra ngữ nghĩa.

### Pha 1 — Phân tích cú pháp + Đăng ký {#pass-1-parse-register}

Các tệp mã nguồn trong cog được phân tích cú pháp thành AST, và pha đăng ký
meta (`crates/verum_compiler/src/phases/meta_registry_phase.rs`) quét các khai
báo cấp cao nhất trước khi bất kỳ bước mở rộng macro nào chạy:

- Đăng ký các khai báo `meta fn`, các trình xử lý `@derive_macro("Name")`,
  `@tagged_literal("tag")`, `@interpolation_handler("name")`, và các khai báo
  `@differentiable` vào `MetaRegistry` và `LiteralRegistry`.
- Ghi nhận các khai báo FFI `extern` để hộp cát meta có thể chặn các lệnh gọi
  tới hàm ngoại lai tại thời điểm biên dịch.
- Kiểm tra các phụ thuộc vòng giữa các hàm meta (`M005`).

Khi kết thúc Pha 1, trình biên dịch có cái nhìn xuyên tệp về toàn bộ các trình
xử lý đã đăng ký bất kể thứ tự tệp hay thứ tự khai báo.

### Pha 2 — Mở rộng macro {#pass-2-expand-macros}

Sử dụng các sổ đăng ký của Pha 1, `MacroExpansionPhase`
(`crates/verum_compiler/src/phases/macro_expansion.rs`, được nối vào
`verum_compiler::api::compile_with_config`) mở rộng các cấu trúc thời điểm
biên dịch:

1. Các derive tích hợp sẵn sinh ra các khối `implement` thông thường (`verum_compiler::api::compile_with_config` chạy `expand_source_derives` cho `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, và `MysqlTypedRow` trước Pha 1; `MacroExpansionPhase` dùng `DeriveRegistry::new()` bao gồm `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, và `Command` bên cạnh sáu derive đó, trong khi `Ord` được chèn trên đường dẫn phân tích cú pháp của dự án trong `pipeline/derive_inject.rs`).
2. Các literal gắn thẻ (`LiteralKind::Tagged`) được phân tích cú pháp và
   kiểm chứng thông qua `LiteralRegistry`.
3. `MetaLinter` phân tích các hàm meta để tìm các mẫu không an toàn
   (`@safe`/`@unsafe`).
4. Các đoạn ghép `quote` được mở rộng dưới hệ thống vệ sinh (hygiene), theo sau
   bởi bước kiểm tra vệ sinh hậu ghép để bắt lỗi chiếm đoạt tên vô ý.

:::note{title="Đường ống CLI mặc định so với MacroExpansionPhase"}

Đường ống `CompilationPipeline` CLI mặc định (`verum check`, `verum run`,
`verum build`) không gọi `LiteralRegistry::parse_literal` trên các literal
gắn thẻ: `verum_fast_parser` kiểm tra cấu trúc cơ bản cho `json#` và `sh#`,
`verum_types` gán các kiểu thẻ danh nghĩa, và `verum_vbc` hạ tầng hóa trực
tiếp `sh#` thành `ShellCommand.new(...)`. Xem
**[Literal gắn thẻ](/vi/docs/language/tagged-literals)** và
**[Trình xử lý literal](./literal-handlers)** để biết ranh giới chính xác của
đường ống.

:::

### Pha 3 — Phân tích ngữ nghĩa {#pass-3-semantic-analysis}

Sau khi mở rộng, suy luận kiểu, kiểm tra tinh chỉnh, phân tích CBGR (tham chiếu
thế hệ dựa trên quyền năng), kiểm tra ngữ cảnh và kiểm chứng chạy trên AST đã
mở rộng. Các thông báo lỗi và chẩn đoán LSP hoạt động trên mã đã mở rộng với
các vị trí mã nguồn (span) trỏ ngược về vị trí gốc.

### Phân giải liên tệp trong thực tế {#cross-file-resolution-in-practice}

```verum
// file: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// file: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Vì Pha 1 đăng ký các khai báo trên toàn bộ các mô-đun trước khi Pha 2 mở rộng
các thuộc tính, các derive của `UserRecord` nhìn thấy `User` mà không cần sắp
xếp tệp thủ công hay khai báo trước.

## Hộp cát meta {#the-meta-sandbox}

Vì một `meta fn` chạy bên trong trình biên dịch, I/O không hạn chế, đồng hồ,
tính ngẫu nhiên hay tiến trình con sẽ phá vỡ khả năng dựng lại nhất quán
(reproducible builds) và bộ nhớ đệm gia tăng. Verum thực thi một **hộp cát**
đối với quá trình thực thi thời điểm biên dịch qua các bước phân tích cú pháp,
kiểm tra tĩnh và đánh giá.

### Những gì hộp cát cho phép {#what-the-sandbox-allows}

| Hạng mục | Thao tác được phép |
|----------|--------------------|
| Tính toán thuần túy | Mọi phép toán số học, logic, luồng điều khiển, khớp mẫu |
| Tập hợp | `List`, `Map`, `Set`, `Text` |
| Trích dẫn (Quoting) | `quote { ... }`, `QuoteBuilder`, thao tác `TokenStream` |
| Phản xạ (Reflection) | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Chẩn đoán | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Vệ sinh (Hygiene) | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Tài nguyên dựng (Build assets) | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (chỉ đọc trong phạm vi dự án) |
| Bộ nhớ đệm | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Công việc meta song song | `meta async fn` cho công việc thời điểm biên dịch bị giới hạn bởi CPU |

### Những gì hộp cát cấm {#what-the-sandbox-forbids}

| Hạng mục | Thao tác bị cấm | Mã lỗi |
|----------|-----------------|--------|
| I/O mạng | Socket, trình khách HTTP, bất kỳ lệnh gọi mạng nào | `M306` |
| I/O tệp ngoài phạm vi | Bất kỳ thao tác ghi hệ thống tệp nào, hoặc bất kỳ thao tác đọc nào ngoài `BuildAssets` / gốc dự án (`..` hoặc đường dẫn tuyệt đối) | `M306`, `M308` |
| Đồng hồ và tính ngẫu nhiên | Đồng hồ hệ thống, bộ đếm thời gian đơn điệu, bộ sinh số ngẫu nhiên | `M301` |
| Tạo tiến trình & FFI | Thực thi tiến trình con và các lệnh gọi FFI `extern` | `M301` |
| Khối `unsafe` | Con trỏ thô / cấu trúc `unsafe` bên trong mã meta | `M307` |
| Biến toàn cục khả biến | Trạng thái toàn cục khả biến dùng chung giữa các lần gọi | `M301` |

Các thao tác bị cấm bị từ chối ở bước kiểm tra tĩnh hoặc ngay khi bắt đầu đánh
giá với chẩn đoán hộp cát (`M301`–`M308`).

### Đảm bảo tính tất định {#determinism-guarantees}

1. **Đầu ra quyết định theo đầu vào.** Với cùng các token mã nguồn và đầu vào
   `BuildAssets`, một hàm meta cho ra đầu ra giống hệt nhau trên mọi lần dựng.
2. **Có thể lưu đệm.** `MacroState.cache_get` / `cache_set` và bộ nhớ đệm gia
   tăng của trình biên dịch đánh khóa kết quả theo dấu vân tay đầu vào.
3. **Bản dựng tái lập được.** Biên dịch cùng một cog trên các máy khác nhau cho
   ra đầu ra VBC (mã byte Verum) và siêu dữ liệu chứng minh giống hệt nhau.
4. **Phân phối cog an toàn.** Bên sử dụng có thể kiểm chứng các cog mang kèm
   chứng minh mà không cần tin tưởng máy dựng của tác giả.

### `BuildAssets` — tệp chỉ đọc trong phạm vi dự án {#buildassets-project-scoped-read-only-files}

Việc nạp tệp phiên bản, lược đồ hoặc mẫu tĩnh sử dụng ngữ cảnh `BuildAssets`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Các quy tắc được `BuildAssets` thực thi:

- Đường dẫn được phân giải tương đối so với gốc dự án hoặc các thư mục tài
  nguyên đã cấu hình; đường dẫn tuyệt đối và truy cập ngược `..` bị chặn
  (`M308`).
- Các liên kết tượng trưng (symlink) phân giải ra ngoài gốc dự án bị từ chối
  trước khi đọc.
- Không tồn tại API ghi nào; hàm meta không thể làm thay đổi hệ thống tệp.
- Thao tác đọc tài nguyên tích hợp với cơ chế theo dõi phụ thuộc
  (`MacroState.depend_on_file`).

## Hàm meta bất đồng bộ {#meta-async-functions}

`meta async fn` hỗ trợ công việc song song bị giới hạn bởi CPU tại thời điểm
biên dịch (ví dụ như xử lý đồng thời các kiểu hoặc lược đồ độc lập):

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Các quy tắc hộp cát vẫn được thực thi nghiêm ngặt bên trong `meta async fn`: các
ngữ cảnh I/O thời gian chạy (`Http`, `FileSystem`, `Database`) không bao giờ
nằm trong phạm vi tại thời điểm biên dịch.

## Trình kiểm tra meta (meta linter) {#the-meta-linter}

Ngoài các kiểm tra hộp cát cứng, `MetaLinter`
(`crates/verum_compiler/src/meta/linter/`) phân tích tĩnh thân của `meta fn`
để tìm các mối nguy bảo mật và an toàn:

- **Các mẫu bảo mật (lỗi):** tiêm nhiễm SQL, tiêm nhiễm lệnh, duyệt đường dẫn,
  thực thi mã động, truy cập bộ nhớ không an toàn, I/O ẩn, thay đổi biến toàn
  cục và lộ dữ liệu nhạy cảm.
- **Cảnh báo an toàn và hiệu năng:** nối chuỗi hoặc định dạng không thoát ký tự
  với đầu vào bên ngoài, ép kiểu không kiểm tra, khả năng panic tại thời điểm
  biên dịch (`panic` / `unwrap`), đệ quy hoặc vòng lặp không giới hạn, truy cập
  API thời gian chạy, thao tác không tất định và độ phức tạp chu trình cao.
- **Chú thích an toàn:** một `meta fn` được chú thích `@safe` sẽ thất bại khi
  kiểm tra nếu phát hiện bất kỳ mẫu không an toàn nào; một hàm không chú thích
  có các mẫu không an toàn được phát hiện sẽ bị cảnh báo và tự động đánh dấu
  `@unsafe`.

Xem [Chẩn đoán](./error-codes) để biết danh mục chẩn đoán đầy đủ.

## Giới hạn tài nguyên tại thời điểm biên dịch {#compilation-time-resource-limits}

Mỗi lần gọi meta thực thi dưới các giới hạn tài nguyên tường minh được
`ResourceLimiter` thực thi (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`):

| Tài nguyên | Mặc định hộp cát | Hồ sơ hạn chế | Hồ sơ nới lỏng | Mã lỗi |
|------------|------------------|---------------|----------------|--------|
| Số vòng lặp | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Độ sâu đệ quy | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` trong `core.meta`) | `100` | `10_000` | `M303` |
| Cấp phát bộ nhớ | `100 MB` (`DEFAULT_MEMORY_LIMIT = 64 MB` trong `core.meta`) | `10 MB` | `1 GB` | `M302` |
| Thời gian chờ thực thi | `30_000 ms` (30 giây) | `5_000 ms` (5 giây) | `300_000 ms` (5 phút) | `M305` |

Một `meta fn` có thể kiểm tra các giới hạn đang hoạt động của mình tại thời
điểm biên dịch thông qua `MetaRuntime` (`MetaRuntime.recursion_limit()`,
`iteration_limit()`, `memory_limit()`, `timeout_ms()`) hoặc theo từng giai đoạn
qua `StageInfo` (`stage_recursion_limit()`, `stage_iteration_limit()`,
`stage_memory_limit()`, `stage_timeout_ms()`).

Khi một macro tiệm cận ngân sách tài nguyên, hãy lưu đệm các phép tính con lặp
lại bằng `MacroState.memo` / `MacroState.cache_set` thay vì dựa vào việc tăng
giới hạn cao hơn.

## Khả năng quan sát {#observability}

Các chẩn đoán thời điểm biên dịch được phát ra qua `CompileDiag` xuất hiện trực
tiếp trong `verum build`, `verum check` và LSP, đồng thời `MetaBench` cung cấp
bộ đếm thời gian và bộ đếm bộ nhớ tại thời điểm biên dịch bên trong mã meta.
Một cờ CLI chuyên dụng để xuất mã nguồn đã mở rộng (như `--show-expansions`)
hiện chưa được triển khai trên `verum build` hoặc `verum check`.

## Xem thêm {#see-also}

- **[Các loại macro](./macro-kinds)** — dạng derive, thuộc tính, giống hàm và
  khai báo.
- **[Quote và vệ sinh](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  và cơ chế vệ sinh tập hợp phạm vi (sets-of-scopes).
- **[Phân giai đoạn](./staging)** — trích dẫn N giai đoạn, `lift` và tham
  chiếu xuyên giai đoạn.
- **[API luồng token](./token-api)** — `TokenStream`, `Token`, `Literal` và
  `MetaSpan`.
- **[Chẩn đoán](./error-codes)** — mọi mã `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446` và `W04xx` do phân hệ meta phát ra.
