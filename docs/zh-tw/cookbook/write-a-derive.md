---
title: 撰寫衍生巨集
description: "一個能產生協定實作的小型 `meta fn`。"
locale: "zh-tw"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/zh-tw/docs/cookbook/write-a-derive"
---

# 撰寫衍生巨集 {#writing-a-derive}

我們將實作 `@derive(DisplayAll)` — 一個能印出記錄中所有欄位的 `Display` 實作。

### 巨集實作 {#the-macro}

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

### 運作原理 {#how-it-works}

**`public meta fn`** 直接標記編譯時期函式 —— 不需要額外的巨集宣告屬性。

**`using [TypeInfo, AstAccess, CompileDiag]`** 宣告了我們所需的三個由編譯器提供的權能上下文：

- `TypeInfo`：讀取型別的名稱與欄位。
- `AstAccess`：使用 `quote` 建構產生的 token。
- `CompileDiag`：發出編譯時期診斷訊息（`emit_warning(message, span)`、`emit_error(message, span)`、`emit_note(message, span)`、`emit_help(message, span)`），並傳入諸如 `MetaSpan.call_site()` 或 `field.span` 等 `MetaSpan`。

**`TypeInfo.fields_of<T>()`** 會回傳 `List<FieldInfo>` — 每個項目包含 `.name`、`.index`、`.type_name`、`.type_kind`、`.visibility`、`.is_mutable`、`.attributes`、`.doc` 與 `.span`。

**`quote { … }`** 具備衛生性（hygienic）。插值形式包括：

- `${expr}` — 拼接 `expr`（一個 `TokenStream`）的結果。
- `$var` — `${var}` 的簡寫形式。
- `$[for x in iter { … }]` — 重複展開。
- `$[if cond { … }]` — 條件展開。
- `lift(v)` — 將編譯時期值（`Text`、`Int` 等）轉換為可拼接的 token。

### 除錯巨集展開 {#debugging-the-expansion}

目前沒有 `verum expand-macros` 命令或獨立的巨集展開傾印功能。請利用編譯器診斷訊息（`CompileDiag`），並透過 `verum check` 與 `verum run` 檢查產出宣告的實際行為。

### 更實用的範例 — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

現在 `@derive(Getters) type Point is { x: Float, y: Float };` 就會免費獲得 `.x()` 與 `.y()` 方法。

### 測試衍生巨集 {#testing-a-derive}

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

### 衍生巨集的最佳實務 {#best-practices-for-derives}

- **使用最小權能集合**。大多數衍生巨集只需要 `[TypeInfo, AstAccess]`；若需要發出警告或錯誤則加上 `CompileDiag`；若需跨呼叫快取則使用 `MacroState`。
- **在誤用時發出清楚的診斷訊息**。一個默默產出錯誤程式碼的衍生巨集，會讓你在未來花上一小時除錯。
- **使用 `quote` — 不要字串串接 Verum 原始碼**。Quote 系統會處理衛生性；字串則不會。
- **優先在 quote 內使用 `lift(value)` 而非字串插值（`f"..."`）**。這樣更乾淨，也能保留 `MetaSpan` 來源資訊。

### 延伸閱讀 {#see-also}

- **[語言 → 超編程](/zh-tw/docs/language/meta/overview)**
- **[meta](/zh-tw/docs/stdlib/meta)** — 上下文、反射、`MetaSpan`、`TokenStream`。
