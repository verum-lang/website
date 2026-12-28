---
title: 编写 derive
description: 使用小型 meta fn 生成协议实现。
locale: "zh"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/zh/docs/cookbook/write-a-derive"
---

# 编写 derive {#writing-a-derive}

我们将构建 `@derive(DisplayAll)`——一个能够打印记录中每个字段的 `Display` 实现。

### 宏实现 {#the-macro}

:::note{title="用户自定义派生的当前展开状态"}
在 `meta fn` 上使用 `@derive_macro("Name")` 注册自定义派生处理器。在当今的常规编译路径上，`@derive(...)` 会分派至内置派生（`Clone`、`PartialEq`、`Eq`、`Hash`、`TypedRow`、`MysqlTypedRow`、`Debug`、`Default`、`Serialize`、`Deserialize`、`Display`、`Error`、`Builder`、`ShellRender`、`Command`），而用户自定义的 `@derive_macro` 处理器则注册在 `MetaRegistry` 中，并在未应用时产生 `W0507`。请参阅[语言特性 → 元编程 → 派生](/zh/docs/language/meta/derives)。
:::

`src/derives.vr`：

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

    // 在元代码中计算每个字段的格式化语句：`$[for ...]` 会遍历绑定到
    // 列表/元组的裸标识符，而条件判断在拼接进 `quote { ... }` 之前于元代码中执行。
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

### 使用方式 {#using-it}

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

### 工作原理 {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** 按名称在 `MetaRegistry` 中注册编译期派生处理器（将 `Text` 名称拼接到类型或字段位置时需使用 `Token.ident(...)`，以便发出标识符词法单元而非字符串字面量）。

**`using [TypeInfo, AstAccess, CompileDiag]`** 声明了所需的三个由编译器提供的能力上下文：

- `TypeInfo`：读取类型的名称和字段。
- `AstAccess`：使用 `quote` 构建生成的词法单元（token）。
- `CompileDiag`：发出编译期诊断信息（`emit_warning(message, span)`、`emit_error(message, span)`、`emit_note(message, span)`、`emit_help(message, span)`），传入如 `MetaSpan.call_site()` 或 `field.span` 等 `MetaSpan`。

**`TypeInfo.fields_of<T>()`** 返回 `List<FieldInfo>`——每一项均包含 `.name`、`.index`、`.type_name`、`.type_kind`、`.visibility`、`.is_mutable`、`.attributes`、`.doc` 和 `.span`。

**`quote { … }`** 具有卫生性（hygienic）。插值形式包括：

- `${expr}`——拼接 `expr` 的求值结果（一个 `TokenStream`）。
- `$var`——`${var}` 的简写形式。
- `$[for x in list { … }]`——对绑定到列表、数组或元组的裸标识符进行重复展开（在拼接之前先在元代码中计算条件判断与转换）。
- `lift(v)`——将编译期值（`Text`、`Int` 等）转换为可拼接的词法单元。

### 调试宏展开 {#debugging-the-expansion}

目前没有 `verum expand-macros` 命令或独立的宏展开转储功能。请借助编译器诊断信息（`CompileDiag`），并使用 `verum check` 与 `verum run` 检查生成的声明行为。

### 更实用的示例——`@derive(Getters)` {#a-more-useful-example-derive-getters}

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

现在 `@derive(Getters) type Point is { x: Float, y: Float };` 展示了所生成的 `.x()` 和 `.y()` 访问器模式。

### 测试 derive {#testing-a-derive}

`verum test` 会在 `tests/` 下的 `.vr` 文件中自动发现顶层 `@test` 函数（而非 `src/` 内的内联 `@cfg(test) module tests`）。请将 derive 测试放在 `tests/derives_test.vr` 中：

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

### derive 最佳实践 {#best-practices-for-derives}

- **使用最小能力集合**。大多数 derive 只需要 `[TypeInfo, AstAccess]`；需要发出警告或错误时再添加 `CompileDiag`；需要在多次调用间缓存状态时再添加 `MacroState`。
- **在误用时发出清晰的诊断信息**。如果一个 derive 静默生成了错误代码，后续调试可能会耗费数小时。
- **使用 `quote`——不要通过字符串拼接来构造 Verum 源码**。`quote` 系统会处理卫生性，而字符串拼接不会。
- **在 `quote` 中优先使用 `lift(value)`，而非字符串插值（`f"..."`）**。这样更简洁，并且能够保留 `MetaSpan` 溯源信息。

### 参见 {#see-also}

- **[语言特性 → 元编程](/zh/docs/language/meta/overview)**
- **[meta](/zh/docs/stdlib/meta)**——上下文、反射、`MetaSpan` 与 `TokenStream`。
