---
sidebar_position: 3
title: 四種巨集種類
description: Verum 中的衍生、屬性、類函式與宣告式巨集 — 語法、輸入、文法片段與編譯器支援。
locale: "zh-tw"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/zh-tw/docs/language/meta/macro-kinds"
---

# 四種巨集種類 {#the-four-macro-kinds}

Verum 在四種編譯期巨集形式上採用統一的 `@` 前綴表面語法。語言中任何地方都沒有 `!` 巨集後綴；每個編譯期處理器皆使用 `meta` 宣告。

| 種類 | 語法 | 登錄／宣告方式 | 典型輸出 |
|------|--------|----------------------------|----------------|
| **衍生（Derive）** | 型別上的 `@derive(Protocol)` | 內建或 `meta fn` 上的 `@derive_macro("Name")` | 一或多個 `implement` 區塊 |
| **屬性（Attribute）** | 項目上的 `@name(args)` | 宣告屬性或 `meta fn` 處理器 | 經註記／轉換的項目 |
| **類函式（Function-like）** | `@name(...)`、`@name[...]`、`@name{...}` | 編譯器元函式或 `meta fn` | 運算式、陳述式或項目 |
| **宣告式（Declarative）** | `@name(...)` | `meta name(params) { pattern => expr }` | 經模式改寫的運算式 |

## 快速入門 {#quick-start}

在可執行的模組中結合宣告式 `@derive(...)` 屬性巨集與內建運算式元函式（`@file()`）：

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## 目前支援端對端執行與僅診斷的形式 {#macro-support-matrix}

| 形式 | 目前編譯器狀態 | 備註 |
|---|---|---|
| 內建 `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | 一般原始碼與專案建置皆支援端對端執行 | 專案建置另會展開 `Ord` 與 `Default` |
| 透過 `@derive(...)` 呼叫的自訂 `@derive_macro("Name")` | 登錄於 `MetaRegistryPhase`；一般原始碼路徑會發出警告 `W0507` | 需要可攜式原始碼編譯時請改用明確的 `implement` 區塊 |
| 內建宣告屬性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@arch_module`） | 橫跨剖析器、驗證、型別檢查與程式碼生成皆為端對端支援 | 會依編譯器的屬性登錄表進行檢查 |
| 內建運算式元函式（`@cfg(...)`、`@file()`、`@line()`、…） | 已實作的登錄項目皆支援端對端執行 | 元函式登錄表中尚未實作的項目會在呼叫點被明確拒絕 |
| 自訂屬性／類函式／宣告式 `meta` 巨集 | 於元求值器中剖析並暫存 | 請參閱[元程式設計概觀](./overview)以查看目前的編譯期上下文矩陣 |

## 衍生巨集 {#derive-macros}

內建衍生會檢查型別宣告並輸出一般且經過型別檢查的 `implement` 區塊：

- **一般原始碼路徑：** `Clone`（包含 `Copy` 欄位上的 `@clone(copy)`）、`PartialEq`、`Eq`、`Hash`、`TypedRow` 與 `MysqlTypedRow`。
- **專案建置：** 額外支援針對非空記錄的 `Ord`（搭配標準程式庫覆蓋實作提供的 `PartialOrd`）與 `Default`。

完整規則請參閱[衍生協定實作](./derives)。

在 Pass 1（`MetaRegistryPhase`）中，自訂衍生處理器會在 `meta fn` 上以 `@derive_macro("Name")` 進行登錄：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

在一般原始碼編譯路徑上，於 `@derive(...)` 中請求不支援或使用者定義的衍生會發出警告 `W0507`。

## 屬性巨集 {#attribute-macros}

屬性可附加於宣告（`type`、`fn`、`implement`、`module`、`field`、`variant`）並由上而下堆疊。內建屬性（`@verify`、`@repr`、`@cfg`、`@inline`、`@extern`、`@extract` 等）由 `attr_validation.rs` 驗證並由編譯器階段分派。

操作項目語彙記號串流的 `meta fn` 會透過 `AstAccess` 接收語彙記號，並經由 `quote { ... }` 輸出轉換後的語法：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### 堆疊與組合 {#stacking-and-composition}

多個宣告屬性會依宣告順序堆疊：

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

目標相容性（`W0401`，以及函式上使用 `@repr` 時的硬錯誤）、互斥配對（`W0402`）與不可重複的重複屬性（`W0403`）皆會跨整個屬性堆疊進行檢查。

## 類函式巨集 {#function-like-macros}

類函式呼叫使用 `@` 前綴搭配圓括號、方括號或大括號（`grammar/verum.ebnf` `meta_call`）：

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

在運算式位置，編譯器會針對 `verum_ast::meta_fn::REGISTRY` 驗證每一個 `@name(...)` 呼叫：

- 內建運算式位置的元函式（`@const`、`@cfg`、`@stringify`、`@concat`、`@abs`、`@max`、`@intrinsic`、`@vbc` 等）列於[參考 → 元函式](/zh-tw/docs/reference/meta-functions)。
- 未知的 `@name(...)` 會以 **`E0410`** 導致編譯失敗（硬錯誤，絕不會默默將其型別推為 `Unit`）。
- 在運算式位置呼叫使用者宣告的 `meta` 巨集會以 **`E0441`**（指出該巨集名稱）失敗；運算式層級的巨集展開尚未實作。

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// 呼叫語法（永遠是 @ 前綴，絕不是 !）：
let rows = @sql_query("SELECT id, name FROM users");
```

關於分隔符號的注意事項：在剖析器中，位於運算式位置的大括號分隔 `@name{ ... }` 會將其內部剖析為 Verum 運算式，而非任意外部語法（這與接受平衡語彙記號樹的 `quote { ... }` 不同）。對於 SQL、JSON 或 shell 指令等嵌入式領域語言，請優先使用[標記字面值](./literal-handlers)（`sql#"..."`、`json#"..."`、`sh#"..."`）。

## 宣告式巨集（`meta` 規則） {#declarative-macros-meta-rules}

Verum 的宣告式巨集形式使用 `meta` 關鍵字（沒有獨立的 `macro` 關鍵字）。權威文法（`grammar/verum.ebnf` `meta_def`，實作於 `crates/verum_fast_parser/src/decl.rs::parse_meta`）如下：

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### 形式與用法 {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// 使用 @ 前綴呼叫：
let origin = @vec3(0.0, 0.0, 0.0);
```

以及一個使用 Verum 內建 `print(...)` 的記錄規則：

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// 呼叫方式：
@log_value("count", count);
```

:::note{title="meta 規則的展開狀態"}

剖析器接受 `meta name(params) { pattern => expr }` 宣告，並會對符合同一模組中 `meta` 宣告的呼叫抑制未知名稱警告（`E0410`）。在型別檢查階段，呼叫使用者宣告的 `meta` 巨集會回報 **`E0441`**（運算式層級巨集展開尚未實作）；若需要求值，請使用一般的 `fn`。

:::

### 支援的 `meta_fragment` 指定子 {#supported-metafragment-specifiers}

`grammar/verum.ebnf` 在 `meta` 參數上定義了九種片段指定子（fragment specifier）（注意：`parse_meta_fragment` 目前僅匹配 `TokenKind::Ident`，因此詞法分析器會發出為關鍵字語彙記號的 `type` 與 `pattern` 目前會被剖析器拒絕，其餘七種則可正常剖析）：

| 指定子 | 匹配內容 | 剖析器狀態 |
|-----------|---------|---------|
| `expr` | 運算式 | 已接受 |
| `stmt` | 陳述式 | 已接受 |
| `type` | 型別運算式 | 僅限文法（詞法分析為關鍵字） |
| `pattern` | 匹配或繫結模式 | 僅限文法（詞法分析為關鍵字） |
| `ident` | 識別符 | 已接受 |
| `path` | 以點號分隔的模組或型別路徑（例如 `core.io.print`） | 已接受 |
| `tt` | 任何平衡語彙記號樹（token tree） | 已接受 |
| `item` | 頂層項目宣告 | 已接受 |
| `block` | `{ ... }` 區塊 | 已接受 |

Rust 片段名稱（`ty`、`pat`、`literal`、`meta`）在 Verum 中**並非**有效的片段指定子。

## 選擇合適的形式 {#choosing-the-right-form}

請選擇最精簡且符合需求的機制：

1. **一般 `fn` 或泛型函式** — 凡是執行期抽象或內聯（inlining）即足夠的情況（零編譯期複雜度）。
2. **`@derive(...)`** — 凡是協定實作能機械式地從型別欄位推導出來的情況（`Clone`、`PartialEq`、`Eq`、`Hash`、`Ord`、`Default`）。
3. **標記字面值（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）** — 凡是需要對嵌入式領域語法進行編譯期驗證的情況。
4. **宣告式 `meta` 規則** — 針對九種 `meta_fragment` 類別的純語法改寫。
5. **搭配 `quote { ... }` 的 `meta fn`** — 結合反射（`TypeInfo`）、診斷（`CompileDiag`）與專案資產（`BuildAssets`）的通用編譯期程式碼產生。

## 元函式內部的錯誤處理 {#error-handling-inside-meta-functions}

請使用 `MetaSpan` 範圍（來自 `Hygiene.call_site()`、`Hygiene.def_site()` 或 `MetaSpan.call_site()`），透過 `CompileDiag` 發出診斷：

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` 沒有 `abort`：請發出錯誤並傳回 `TokenStream.empty()`，使編譯器能在單次建置中回報多筆診斷。

## 與 Meta 上下文系統整合 {#integration-with-the-meta-context-system}

每個 `meta fn` 皆透過 `using [...]` 從 `core.meta.contexts` 中的十四個上下文宣告其所需的編譯期權能：

| 任務 | 建議使用的上下文 |
|------|----------------------|
| 簡易衍生 | `[TypeInfo, AstAccess]` 或 `MetaCore` |
| 附帶診斷與新名稱的衍生 | `[TypeInfo, AstAccess, CompileDiag, Hygiene]`（`MetaCore`） |
| 感知專案資訊的產生 | `[AstAccess, ProjectInfo, CompileDiag]` |
| 字面值處理器 | `[AstAccess, CompileDiag]` |
| 結構描述驅動的程式碼產生 | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| 多階段產生器 | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]`（`MetaStaged`） |

在未宣告所需上下文的情況下使用 meta 內建函式會引發 **`M201`**（`MissingContext`）。完整的上下文 API 請參閱**[標準程式庫 → meta](/zh-tw/docs/stdlib/meta)**。

## 延伸閱讀 {#see-also}

- **[編譯模型](./compilation-model)** — 多趟登錄與沙盒規則。
- **[引用與衛生性](./quote-and-hygiene)** — `quote { ... }`、`QuoteBuilder` 與衛生性。
- **[語彙記號串流 API](./token-api)** — `TokenStream`、`Token`、`MetaSpan` 與 `core.meta.reflection`。
- **[衍生](./derives)** — 內建衍生目錄。
- **[診斷](./error-codes)** — `M0xx`–`M6xx` 與 `E0410`/`E0441`–`E0446`。
