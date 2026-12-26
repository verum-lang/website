---
title: Viết một derive
description: "Một `meta fn` nhỏ sinh mã triển khai giao thức."
locale: "vi"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/vi/docs/cookbook/write-a-derive"
---

# Viết một derive {#writing-a-derive}

Chúng ta sẽ xây dựng `@derive(DisplayAll)` — một phần triển khai `Display` in ra mọi trường của một bản ghi.

### Macro {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name}",
            MetaSpan.call_site(),
        );
    }

    quote {
        implement Display for ${name} {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&f"${lift(name)} {{")?;
                $[for (i, field) in fields.iter().enumerate() {
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.${field.name}.fmt(f)?;
                }]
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

**`public meta fn`** đánh dấu trực tiếp một hàm thời điểm biên dịch — không cần thêm thuộc tính khai báo macro nào khác.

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
- `$[for x in iter { … }]` — lặp.
- `$[if cond { … }]` — điều kiện.
- `lift(v)` — chuyển đổi một giá trị thời điểm biên dịch (`Text`, `Int`, v.v.) thành token có thể ghép được.

### Gỡ lỗi quá trình khai triển {#debugging-the-expansion}

Không có lệnh `verum expand-macros` hay công cụ xuất riêng quá trình khai triển macro. Hãy sử dụng các chẩn đoán của trình biên dịch (`CompileDiag`) và kiểm tra hành vi khai báo kết quả bằng `verum check` và `verum run`.

### Ví dụ hữu ích hơn — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;

public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        quote {
            public fn ${f.name}(&self) -> ${f.type_name} {
                self.${f.name}.clone()
            }
        }
    }).collect();

    quote {
        implement ${name} {
            $[for g in getters { ${g} }]
        }
    }
}
```

Bây giờ `@derive(Getters) type Point is { x: Float, y: Float };` tự động có sẵn các phương thức `.x()` và `.y()`.

### Kiểm thử một derive {#testing-a-derive}

```verum
@cfg(test)
module tests {
    @derive(DisplayAll)
    type Pair is { a: Int, b: Int };

    @test
    fn renders_pair() {
        let p = Pair { a: 1, b: 2 };
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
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
