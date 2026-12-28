---
sidebar_position: 1
title: "元程式設計"
description: "Verum 元程式設計系統——在編譯期與執行期使用同一套語言，統一屬性、衍生、巨集、引述、字面值處理器與編譯期反射。"
locale: "zh-tw"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/zh-tw/docs/language/meta/overview"
---

# 元程式設計 {#metaprogramming}

Verum 中的元程式設計並非一套獨立的方言。**你在編譯期使用的語言，就是你在執行期使用的同一套語言**，擁有相同的型別系統、模組解析、上下文與工具鏈——只是在更早的階段執行。語法中既沒有 `macro_rules!` 與程序巨集的分裂，也不存在任何 `!` 後綴。

本頁是此子系統的導覽地圖。Verum 中每一種編譯期表面語法——`@attribute`、`@derive`、`@cfg(...)`、`@const(...)`、`sql#"..."`、`f"..."`、`meta fn` 以及 `quote { ... }`——都透過此處描述的機制解析。

編譯期求值支援運算式形式的一個子集；接受語法並不代表求值器支援該操作。括號會保留運算。不支援的求值會產生診斷訊息，而非隱含引述：當結果應為語法而非求值後的值時，請使用 `quote { ... }`。帶有未具現化泛型參數的元宣告不會僅因沒有值參數而被執行。

## 快速入門 {#quick-start}

在編譯期對 `@const` 函式求值以填入 `const` 項目，並使用 `@file()` 檢視編譯期原始碼中繼資料：

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## 編譯期 Verum 帶來的能力 {#what-compile-time-verum-gives-you}

依表達能力由低至高，提供四種能力：

1. **編譯期求值**——`@const`、常數折疊，以及純編譯期運算。在編譯期間計算數值並折疊至輸出結果中。
2. **程式碼產生**——衍生（`@derive`）、自訂衍生巨集（`@derive_macro`）、屬性轉換、函式型 `meta fn`，以及宣告式 `meta` 規則。
3. **編譯期反射**——透過具型別的元上下文，檢視型別、欄位、變體、協定、屬性、專案中繼資料與模組相依性。
4. **字面值擴充**——標記字面值（`sql#"..."`、`rx#"..."`、`json#"..."`、`sh#"..."`）與安全插值處理器（`@interpolation_handler`）。

這四者都在決定性的沙盒編譯期環境中執行，並透過與執行期上下文相同的 `using [...]` 子句，明確宣告所需的能力。

## 一張圖掌握心智模型 {#mental-model-in-one-picture}

```text
原始碼 (.vr)
    │
    │  階段 1：剖析每個檔案，註冊項目與元處理器
    ▼
元註冊表  ─────────────┐
    │                  │
    │  階段 2：         │  處理器執行時具備：
    │  展開巨集         │  • 完整型別中繼資料
    │                  │  • 語彙標記串流 / AST 輸入
    │  ◄──────────────┘  • 衛生性上下文
    ▼
展開後的 AST
    │
    │  階段 3：型別檢查、CBGR、上下文、驗證
    ▼
VBC 位元組碼 → 直譯器 / AOT
```

多階段架構解決了雞生蛋、蛋生雞的問題：巨集需要宣告才能進行檢視，而型別檢查則需要先展開巨集。透過在展開前先註冊所有模組中的宣告，兩個階段都能看到一致且連貫的程式。請參閱[編譯模型](./compilation-model)。

## 表面語法一覽 {#the-surface-forms-at-a-glance}

### 屬性——編譯期標註 {#attributes-compile-time-annotations}

每個位於宣告位置的 `@` 前綴建構都是屬性，會依據編譯器的屬性註冊表進行驗證：

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)`——合成 `implement P for T`。關於在一般原始碼路徑上展開的衍生項目，請參閱[衍生](./derives)。
- `@verify(strategy)`——為該項目選取驗證策略。
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)`——控制型別的記憶體配置。
- `@cfg(predicate)`——針對項目、方法、欄位、變體與區塊進行條件編譯。
- `@differentiable(wrt = "...")`——自動微分。
- `@specialize`——協定實作特化。

完整清單請參閱[屬性](/zh-tw/docs/language/attributes)與[屬性註冊表](/zh-tw/docs/reference/attribute-registry)。

### `meta fn`——編譯期函式 {#meta-fn-the-compile-time-function}

`meta fn` 是純粹的編譯期函式。它使用一般 Verum 語法來撰寫參數、泛型約束、精化型別與 `using [...]` 元上下文，且通常回傳 `TokenStream`：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

`meta fn` 在階段 1（編譯期）於[元沙盒](./compilation-model#the-meta-sandbox)內部執行。

### `quote { ... }`——結構化程式碼建構 {#quote-structured-code-construction}

`quote { ... }` 直接從 Verum 語法建構 `TokenStream`，並透過接合運算子引入編譯期數值：

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` 將運算式結果接合至引述的語法中。關於從名稱、字面值與串流進行程式化建構，請參閱[建構語彙標記串流](./quote-and-hygiene#building-token-streams)。
- `$var` 是識別字上 `${var}` 的簡寫。
- `$[for x in xs { ... }]` 針對序列重複展開語彙標記範本。
- `$(stage N){ expr }` 在階段 `N` 對 `expr` 求值並接合其結果。
- `$$var` 在巢狀引述內跨越階段邊界（請參閱[階段化](./staging)）。
- `lift(value)` 在目前階段將編譯期數值提升為語彙標記。

完整參考：[引述與衛生性](./quote-and-hygiene)。

### 語彙標記串流與反射 {#token-streams-and-reflection}

當元函式需要直接檢視語彙標記或型別中繼資料時，會使用來自 `core.meta.token` 的 `TokenStream` / `TokenTree` / `Token`、透過 `AstAccess` 取得的不透明 AST 控制碼（`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`），以及來自 `core.meta.reflection` 的反射記錄（`FieldInfo`、`VariantInfo`、`FunctionInfo`、`ProtocolInfo`、`TypeKind`）。請參閱[語彙標記串流 API](./token-api)。

### 字面值處理器 {#literal-handlers}

標記字面值（`d#"..."`、`rx#"..."`、`json#"..."`、`sql#"..."`、`sh#"..."`）會在 `verum_types` 中賦予名義領域型別，並與 `LiteralRegistry` 中的編譯期剖析器配對（於 `verum_compiler::api::compile_with_config` 的 `MacroExpansionPhase` 期間叫用）。在預設的 CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）中，不會執行 `LiteralRegistry` 內容驗證——`json#` 與 `sh#` 會進行基本的剖析期結構檢查，且 `sh#` 會直接降階為 `ShellCommand.new(...)`。使用者自訂處理器則透過 `@tagged_literal("tag")` 與 `@interpolation_handler("name")` 宣告。請參閱[標籤字面值](/zh-tw/docs/language/tagged-literals)與[字面值處理器](./literal-handlers)。

### 四種巨集類型 {#the-four-macro-kinds}

Verum 將編譯期語法產生組織為四種表面形式（請參閱[巨集類型](./macro-kinds)）：

- **衍生（Derive）**——位於型別宣告上的 `@derive(P)`；輸出 `implement` 區塊。
- **屬性（Attribute）**——位於項目上的 `@name(args)`；檢視或轉換宣告。
- **函式型（Function-like）**——位於運算式或陳述式位置的 `@name(args)` / `@name[...]` / `@name{...}`，一律使用 `@` 前綴（絕不使用 `!`）。
- **宣告式（Declarative）**——`meta name(x: expr) { pattern => expr }` 規則式改寫（`grammar/verum.ebnf` 的 `meta_def`）。

## 十四個編譯期上下文 {#the-fourteen-compile-time-contexts}

每個元函式都使用 `using [...]` 宣告其編譯期能力。`core.meta.contexts` 定義了十四個元上下文：

| 上下文 | 主要職責 |
|--------|----------|
| `TypeInfo` | 型別反射——名稱、欄位、變體、泛型、協定、記憶體配置 |
| `AstAccess` | 將語彙標記串流剖析為 AST 控制碼、走訪 AST、格式化、跨距處理 |
| `CompileDiag` | 錯誤、警告、註記、說明，以及結構化診斷建構器 |
| `Hygiene` | `gensym`、`call_site` / `def_site` / `mixed_site`、`invocation_id`、`stage_unique_ident` |
| `BuildAssets` | 專案範圍內的檔案讀取（`load`、`load_text`、`exists`、`list_dir`、`metadata`） |
| `MetaRuntime` | 建置組態、編譯器版本、啟用中的沙盒資源限制 |
| `MacroState` | 跨呼叫快取（`cache_get`、`cache_set`、`memo`）與相依性追蹤 |
| `SourceMap` | 產生程式碼的來源出處追蹤與跨距對應 |
| `StageInfo` | 目前階段、引述目標階段、產生鏈、各階段限制 |
| `ProjectInfo` | Cog 清單中繼資料、相依套件、啟用的功能、目標三元組 |
| `CodeSearch` | 針對程式碼庫查詢函式、型別、使用位置與模組 |
| `Schema` | 針對產生的 `TokenStream` 進行結構驗證 |
| `DepGraph` | 模組相依圖、循環偵測、拓樸排序 |
| `MetaBench` | 編譯期計時、記憶體用量與計數器 |

標準上下文群組（同樣位於 `core.meta.contexts`）打包了常見子集：
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`、
`MetaTypes = [TypeInfo]`、`MetaSafe = [TypeInfo, AstAccess, CompileDiag]`、
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`、
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`，
以及 `MetaFull`。完整 API 細節請見 **[stdlib → meta](/zh-tw/docs/stdlib/meta)**。

## 一句話說明衛生性 {#hygiene-in-one-sentence}

在 `quote { ... }` 內部引入的識別字不會意外捕獲呼叫端的繫結，而接合進引述中的識別字則會保留其原本的範疇標記。請參閱[引述與衛生性](./quote-and-hygiene)。

## 一段話說明階段化 {#staging-in-one-paragraph}

一般的 `meta fn` 在階段 1 執行；其中的 `quote { ... }` 或 `quote(0) { ... }` 會產生階段 0 的執行期程式碼。當你需要一個能產生另一個編譯期函式的編譯期函式時，可撰寫搭配 `quote(1) { ... }` 的 `meta(2) fn`（目標階段一律嚴格小於目前階段）。跨階段數值使用 `lift(value)` 或 `$(stage N){ expr }`。請參閱[階段化](./staging)。

## 一段話說明元沙盒 {#the-meta-sandbox-in-one-paragraph}

每個 `meta fn` 都在決定性的沙盒中執行，禁止網路 I/O、時鐘、亂數、建立行程、`unsafe` 程式碼以及可變全域變數。唯一允許的檔案系統存取是透過 `BuildAssets` 進行專案範圍內的唯讀載入。這使編譯維持為輸入的純函式，進而實現可重現建置與增量快取。請參閱[編譯模型 → 沙盒](./compilation-model#the-meta-sandbox)。

## 何時該選用哪種工具 {#when-to-reach-for-what}

| 問題 | 工具 |
|------|------|
| 加入 `Clone`、`PartialEq`、`Eq`、`Hash`、`Ord` 或 `Default` | `@derive(...)` |
| 定義自訂衍生處理器 | 在 `meta fn` 上標註 `@derive_macro("Name")` |
| 將編譯期求值內嵌為常數 | `@const(expr)` 或 `meta fn` |
| 撰寫具領域型別的 SQL、正規表示式、JSON、URI 或 shell 字面值 | 內建標記字面值（`sql#`、`rx#`、`json#`、`uri#`、`sh#`） |
| 新增領域專用的標記字面值 | 在 `meta fn` 上標註 `@tagged_literal("tag")` |
| 自動跳脫插值數值 | 在 `meta fn` 上標註 `@interpolation_handler("name")` |
| 以模式比對將語法轉換為更精簡的語法 | 宣告式 `meta name(params) { pattern => expr }` |
| 依據專案綱要檔案產生程式碼 | 搭配 `using [BuildAssets, Schema, CompileDiag]` 的 `meta fn` |
| 從階段 2 產生器輸出階段 1 的 `meta fn` | 回傳 `quote(1) { ... }` 的 `meta(2) fn` |

## 完整小型範例 {#a-complete-small-example}

以下是一個自訂衍生處理器，使用 `TypeInfo`、`Hygiene` 與 `CompileDiag` 為記錄型別合成 `to_url_query()` 與 `from_url_query()`：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`、`percent_decode`、`UrlError` 與 `UrlErrorKind`（`MissingScheme`、`InvalidScheme`、`InvalidAuthority`、`InvalidPort`、`InvalidPercentEscape`、`UrlTooLong`）皆位於 `core.net.url`（`parse_query_map` 則是應用程式區域輔助函式，負責將 `k=v&...` 鍵值對拆分為 `Map<Text, Text>`）。請注意，`$[for item in list { ... }]` 接受的是單純的清單識別字（而非 `list.iter()`），並展開原始的引述語彙標記樹——請在 `quote` 之前計算階段 1（stage-1）識別字（`Token.ident`、`lift`），再將產生的語彙標記串流拼接至重複結構中。

:::note{title="使用者自訂衍生目前的展開狀態"}

`@derive_macro("Name")` 會在階段 1 於編譯器的 `MetaRegistry` 中註冊處理器。在一般原始碼編譯路徑上，內建衍生（`Clone`、`PartialEq`、`Eq`、`Hash`，以及專案建置中的 `Ord` 與 `Default`）會直接展開，而未套用的衍生名稱則會產生 `W0507`。請參閱[衍生協定實作](./derives)。

:::

## 可觀測性 {#observability}

- `CompileDiag` 診斷訊息會流經標準編譯器管線（`verum build`、`verum check`、LSP 與 CI）。
- 編譯期計時與記憶體指標可透過 `MetaBench` 上下文以程式化方式取得。
- 專用的 CLI 巨集展開傾印旗標（`expand-macros`、`--show-expansions`）目前尚未在 `verum build` 或 `verum check` 上實作。

## 延伸閱讀 {#further-reading}

元程式設計指南的其餘章節：

- **[編譯模型](./compilation-model)**——多階段管線、沙盒、決定性保證與資源限制。
- **[巨集類型](./macro-kinds)**——衍生、屬性、函式型與宣告式巨集。
- **[引述與衛生性](./quote-and-hygiene)**——`quote { ... }`、接合運算子、`QuoteBuilder` 與範疇集合衛生性。
- **[階段化](./staging)**——多階段 `meta(N)` 與 `quote(M)`、`lift`、`$(stage N){ ... }` 與 `$$` 跳脫。
- **[語彙標記串流 API](./token-api)**——`TokenStream`、`Token`、`Literal`、`MetaSpan`、`CompileDiag` 與 `core.meta.reflection`。
- **[衍生](./derives)**——隨附的衍生項目與確切的產生程式碼語意。
- **[字面值處理器](./literal-handlers)**——內建標記字面值、`@tagged_literal` 與 `@interpolation_handler`。
- **[診斷](./error-codes)**——`M0xx`–`M6xx`、`E0410`、`E0441`–`E0446`、`W0400`–`W0403`、`W0507`、`W1000`–`W1002` 與 `MetaLinter` 建議。

以及相關章節：

- **[屬性](/zh-tw/docs/language/attributes)**——宣告屬性的使用指南。
- **[參考 → 元函式](/zh-tw/docs/reference/meta-functions)**——運算式位置 `@name(...)` 函式的完整註冊表。
- **[參考 → 屬性註冊表](/zh-tw/docs/reference/attribute-registry)**——每個已註冊宣告屬性的目標與語意。
- **[stdlib → meta](/zh-tw/docs/stdlib/meta)**——每個元上下文的 API 介面。
- **[實戰手冊 → 撰寫衍生](/zh-tw/docs/cookbook/write-a-derive)**——任務導向逐步教學。
- **[證明 DSL](/zh-tw/docs/language/proof-dsl)**——策略與證明整合。
