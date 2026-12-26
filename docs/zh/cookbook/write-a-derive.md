---
title: 编写 derive
description: 使用小型 `meta fn` 生成协议实现。
locale: "zh"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/zh/docs/cookbook/write-a-derive"
---

# 编写 derive {#writing-a-derive}

我们将构建 `@derive(DisplayAll)`——一个能够打印记录中每个字段的 `Display` 实现。

### 宏实现 {#the-macro}

`src/derives.vr`：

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

**`public meta fn`** 直接标记一个编译期函数——无需额外的宏声明属性。

**`using [TypeInfo, AstAccess, CompileDiag]`** 声明了所需的三个由编译器提供的能力上下文：

- `TypeInfo`：读取类型的名称和字段。
- `AstAccess`：使用 `quote` 构建生成的词法单元（token）。
- `CompileDiag`：发出编译期诊断信息（`emit_warning(message, span)`、`emit_error(message, span)`、`emit_note(message, span)`、`emit_help(message, span)`），传入如 `MetaSpan.call_site()` 或 `field.span` 等 `MetaSpan`。

**`TypeInfo.fields_of<T>()`** 返回 `List<FieldInfo>`——每一项均包含 `.name`、`.index`、`.type_name`、`.type_kind`、`.visibility`、`.is_mutable`、`.attributes`、`.doc` 和 `.span`。

**`quote { … }`** 具有卫生性（hygienic）。插值形式包括：

- `${expr}`——拼接 `expr` 的求值结果（一个 `TokenStream`）。
- `$var`——`${var}` 的简写形式。
- `$[for x in iter { … }]`——重复展开。
- `$[if cond { … }]`——条件展开。
- `lift(v)`——将编译期值（`Text`、`Int` 等）转换为可拼接的词法单元。

### 调试宏展开 {#debugging-the-expansion}

目前没有 `verum expand-macros` 命令或独立的宏展开转储功能。请借助编译器诊断信息（`CompileDiag`），并使用 `verum check` 与 `verum run` 检查生成的声明行为。

### 更实用的示例——`@derive(Getters)` {#a-more-useful-example-derive-getters}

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

现在只需编写 `@derive(Getters) type Point is { x: Float, y: Float };`，即可自动获得 `.x()` 和 `.y()` 方法。

### 测试 derive {#testing-a-derive}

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

### derive 最佳实践 {#best-practices-for-derives}

- **使用最小能力集合**。大多数 derive 只需要 `[TypeInfo, AstAccess]`；需要发出警告或错误时再添加 `CompileDiag`；需要在多次调用间缓存状态时再添加 `MacroState`。
- **在误用时发出清晰的诊断信息**。如果一个 derive 静默生成了错误代码，后续调试可能会耗费数小时。
- **使用 `quote`——不要通过字符串拼接来构造 Verum 源码**。`quote` 系统会处理卫生性，而字符串拼接不会。
- **在 `quote` 中优先使用 `lift(value)`，而非字符串插值（`f"..."`）**。这样更简洁，并且能够保留 `MetaSpan` 溯源信息。

### 参见 {#see-also}

- **[语言特性 → 元编程](/zh/docs/language/meta/overview)**
- **[meta](/zh/docs/stdlib/meta)**——上下文、反射、`MetaSpan` 与 `TokenStream`。
