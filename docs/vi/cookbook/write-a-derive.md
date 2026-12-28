---
title: Viết một derive
description: "Một meta fn nhỏ sinh mã triển khai giao thức."
locale: "vi"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/vi/docs/cookbook/write-a-derive"
---

# Viết một derive {#writing-a-derive}

Chúng ta sẽ xây dựng `@derive(DisplayAll)` — một phần triển khai `Display` in ra mọi trường của một bản ghi.

### Macro {#the-macro}

:::note{title="Trạng thái mở rộng hiện tại cho derive do người dùng định nghĩa"}
Việc đăng ký trình xử lý derive tùy chỉnh sử dụng `@derive_macro("Name")` trên một `meta fn`.
Trên đường dẫn biên dịch thông thường hiện nay, `@derive(...)` điều phối tới các derive
dựng sẵn (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), trong khi các trình xử lý `@derive_macro` tùy chỉnh do người dùng định nghĩa được đăng ký
trong `MetaRegistry` và phát ra `W0507` khi chưa được áp dụng. Xem
[Ngôn ngữ → Siêu lập trình → Derives](/vi/docs/language/meta/derives).
:::

`src/derives.vr`:

```verum
mount core.base.fmt.{FormatError, Formatter};
mount core.meta.*;
mount core.meta.contexts.{AstAccess, CompileDiag, TypeInfo};
mount core.meta.token.Token;

@derive_macro("DisplayAll")
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name_text = TypeInfo.name_of<T>();
    let name_ident = Token.ident(name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name_text}",
            MetaSpan.call_site(),
        );
    }

    // Tính các câu lệnh định dạng cho từng trường trong mã meta: `$[for ...]`
    // lặp qua một định danh trần được gán với một danh sách/tuple, và các điều kiện
    // chạy trong mã meta trước khi ghép vào `quote { ... }`.
    let mut field_stmts: List<TokenStream> = List.new();
    let mut i = 0;
    for field in fields.iter() {
        let fname = Token.ident(field.name.clone());
        let label = if i > 0 { f", {field.name}: " } else { f"{field.name}: " };
        field_stmts.push(quote {
            f.write_str(&${lift(label)})?;
            self.$fname.fmt(f)?;
        });
        i += 1;
    }

    quote {
        implement Display for $name_ident {
            fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(&${lift(name_text.clone())})?;
                f.write_str(&" {")?;
                $[for stmt in field_stmts { ${stmt} }]
                f.write_str(&"}")?;
                Result.Ok(())
            }
        }
    }
}
```

### Sử dụng nó {#using-it}

```verum
mount self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice", email: "a@b.c" };
    print(f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### Cơ chế hoạt động {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** đăng ký trình xử lý derive thời điểm biên dịch
theo tên trong `MetaRegistry` (việc ghép nối các tên `Text` vào vị trí kiểu hoặc
trường sử dụng `Token.ident(...)` để chúng phát ra các token định danh thay
vì literal chuỗi).

**`using [TypeInfo, AstAccess, CompileDiag]`** khai báo ba ngữ cảnh quyền năng do trình biên dịch cung cấp mà chúng ta cần:

- `TypeInfo`: đọc tên kiểu và các trường của nó.
- `AstAccess`: dựng các token được sinh ra bằng `quote`.
- `CompileDiag`: phát chẩn đoán thời điểm biên dịch (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  truyền vào một `MetaSpan` như `MetaSpan.call_site()` hoặc `field.span`.

**`TypeInfo.fields_of<T>()`** trả về `List<FieldInfo>` — mỗi phần tử có `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`, `.is_mutable`, `.attributes`, `.doc`, và `.span`.

**`quote { … }`** đảm bảo vệ sinh tên biến (hygienic). Các dạng nội suy:

- `${expr}` — ghép kết quả của `expr` (một `TokenStream`).
- `$var` — viết tắt của `${var}`.
- `$[for x in list { … }]` — lặp qua một định danh trần được gán với một danh sách, mảng hoặc tuple (tính toán các điều kiện và phép biến đổi trong mã meta trước khi ghép).
- `lift(v)` — chuyển đổi một giá trị thời điểm biên dịch (`Text`, `Int`, v.v.) thành token có thể ghép được.

### Gỡ lỗi quá trình khai triển {#debugging-the-expansion}

Không có lệnh `verum expand-macros` hay công cụ xuất riêng quá trình khai triển macro. Hãy sử dụng các chẩn đoán của trình biên dịch (`CompileDiag`) và kiểm tra hành vi khai báo kết quả bằng `verum check` và `verum run`.

### Ví dụ hữu ích hơn — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;
mount core.meta.contexts.{AstAccess, TypeInfo};
mount core.meta.token.Token;

@derive_macro("Getters")
public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name_ident = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        let fname = Token.ident(f.name.clone());
        let ftype = Token.ident(f.type_name.clone());
        quote {
            public fn $fname(&self) -> $ftype {
                self.$fname.clone()
            }
        }
    }).collect();

    quote {
        implement $name_ident {
            $[for g in getters { ${g} }]
        }
    }
}
```

Bây giờ `@derive(Getters) type Point is { x: Float, y: Float };` minh họa mẫu
hàm truy cập `.x()` và `.y()` được sinh ra.

### Kiểm thử một derive {#testing-a-derive}

`verum test` tự động phát hiện các hàm `@test` ở cấp cao nhất trong các tệp `.vr` dưới `tests/`
(không phải `module tests` có `@cfg(test)` nội tuyến bên trong `src/`). Hãy đặt các bài kiểm thử derive trong
`tests/derives_test.vr`:

```verum
// tests/derives_test.vr
@derive(Debug, Clone, PartialEq)
type Pair is { a: Int, b: Int };

@test
fn derives_clone_and_eq() {
    let p = Pair { a: 1, b: 2 };
    assert_eq(p.clone(), Pair { a: 1, b: 2 });
}
```

### Thực hành tốt nhất cho derive {#best-practices-for-derives}

- **Dùng tập quyền năng tối thiểu**. Hầu hết các derive chỉ cần `[TypeInfo, AstAccess]`; thêm `CompileDiag` nếu bạn cần cảnh báo hoặc lỗi; `MacroState` để lưu đệm qua các lần gọi.
- **Phát chẩn đoán rõ ràng khi dùng sai**. Một derive âm thầm sinh ra mã sai sẽ khiến bạn mất hàng giờ gỡ lỗi sau này.
- **Dùng `quote` — đừng nối chuỗi mã nguồn Verum**. Hệ thống quote xử lý vệ sinh tên biến; chuỗi thì không.
- **Ưu tiên `lift(value)` hơn nội suy chuỗi (`f"..."`) vào trong quote**. Sạch sẽ hơn, và bảo toàn được nguồn gốc `MetaSpan`.

### Xem thêm {#see-also}

- **[Ngôn ngữ → Siêu lập trình](/vi/docs/language/meta/overview)**
- **[meta](/vi/docs/stdlib/meta)** — các ngữ cảnh, phản chiếu, `MetaSpan`, `TokenStream`.
