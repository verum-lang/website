---
title: 撰寫衍生巨集
description: "一個能產生協定實作的小型 `meta fn`。"
locale: "zh-tw"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "6715201cf3c6b6e5"
slug: "/zh-tw/docs/cookbook/write-a-derive"
---

# 撰寫衍生巨集 {#writing-a-derive}

我們將實作 `@derive(DisplayAll)` — 一個能印出記錄中所有欄位的 `Display` 實作。

### 巨集實作 {#the-macro}

:::note{title="使用者自訂衍生目前的展開狀態"}
在 `meta fn` 上使用 `@derive_macro("Name")` 即可註冊自訂衍生處理器。
在現今的一般編譯路徑上，`@derive(...)` 會分派至內建衍生（`Debug`、`Clone`、`PartialEq`、`Default`、`Serialize`、`Deserialize`、`Command`），而自訂的使用者定義 `@derive_macro` 處理器則會註冊於 `MetaRegistry` 並在未套用時產生 `W0507`。請參閱[語言 → 超編程 → 衍生協定實作](/zh-tw/docs/language/meta/derives)。
:::

`src/derives.vr`：

```verum
mount core.meta.*;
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

    quote {
        implement Display for $name_ident {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&${lift(name_text.clone())})?;
                f.write_str(&" {")?;
                $[for (i, field) in fields.iter().enumerate() {
                    let fname = Token.ident(field.name.clone());
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.$fname.fmt(f)?;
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

**`@derive_macro("DisplayAll")` + `public meta fn`** 會依名稱將編譯時期衍生處理器註冊於 `MetaRegistry`（將 `Text` 名稱拼接至型別或欄位位置時，須使用 `Token.ident(...)` 以產生識別字 token 而非字串字面值）。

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

現在 `@derive(Getters) type Point is { x: Float, y: Float };` 便示範了自動產生的 `.x()` 與 `.y()` 存取子模式。

### 測試衍生巨集 {#testing-a-derive}

`verum test` 會探索 `tests/` 目錄下 `.vr` 檔案中的頂層 `@test` 函式（而非 `src/` 內的內嵌 `@cfg(test) module tests`）。請將衍生巨集測試放在 `tests/derives_test.vr`：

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

### 衍生巨集的最佳實務 {#best-practices-for-derives}

- **使用最小權能集合**。大多數衍生巨集只需要 `[TypeInfo, AstAccess]`；若需要發出警告或錯誤則加上 `CompileDiag`；若需跨呼叫快取則使用 `MacroState`。
- **在誤用時發出清楚的診斷訊息**。一個默默產出錯誤程式碼的衍生巨集，會讓你在未來花上一小時除錯。
- **使用 `quote` — 不要字串串接 Verum 原始碼**。Quote 系統會處理衛生性；字串則不會。
- **優先在 quote 內使用 `lift(value)` 而非字串插值（`f"..."`）**。這樣更乾淨，也能保留 `MetaSpan` 來源資訊。

### 延伸閱讀 {#see-also}

- **[語言 → 超編程](/zh-tw/docs/language/meta/overview)**
- **[meta](/zh-tw/docs/stdlib/meta)** — 上下文、反射、`MetaSpan`、`TokenStream`。
