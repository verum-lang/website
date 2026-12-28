---
sidebar_position: 4
title: "引述、接合與衛生性"
description: "quote { ... } 範本語言、接合形式、QuoteBuilder 與範疇集合衛生性模型。"
locale: "zh-tw"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/zh-tw/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`、接合與衛生性 {#quote-splicing-and-hygiene}

Verum 提供兩種在編譯期建構程式碼的方式：宣告式的 `quote { ... }` 範本（`meta fn` 主體中的主要形式），以及命令式的 `QuoteBuilder` / `TokenStream` API（詳見[建構語彙標記串流](#building-token-streams)與[語彙標記串流 API](./token-api)）。

本頁說明引述、`grammar/verum.ebnf` 中的每一種接合運算子，以及防止意外名稱捕獲的**範疇集合衛生性模型（sets-of-scopes hygiene model）**。

## 快速入門 {#quick-start}

在編譯期使用 `@stringify(...)` 擷取識別字的語彙標記拼寫，並搭配編譯期 `@const` 計算：

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }`——語彙標記串流運算式 {#quote-a-token-stream-expression}

`quote { tokens }` 會求值為一個 `TokenStream`，其中包含大括號內成對平衡的語彙標記樹。引述的語彙標記會在引述時進行語法上的平衡語彙標記樹檢查，並在展開後的接合點進行型別檢查：

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### 多語彙標記引述 {#multi-token-quotes}

一個引述可以產生目標接合點上任何合法的語法單位：

- **運算式引述**：`quote { x + 1 }`
- **陳述式引述**：`quote { let y = f(); }`
- **項目引述**：`quote { public fn g(x: Int) -> Int { x * 2 } }`
- **區塊引述**：`quote { { let a = 1; a + 1 } }`

格式錯誤的引述語法或不相配的接合形式會發出 `M400`（`InvalidQuoteSyntax`）、`M401`（`UnquoteOutsideQuote`）、`M407`（`InvalidTokenTree`）或 `M409`（`RepetitionMismatch`）。

## 接合形式 {#splice-forms}

文法（`grammar/verum.ebnf` 的 `quote_expr`）在 `quote { ... }` 內定義了五種接合建構：

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}`——運算式接合 {#expr-expression-splice}

在編譯期對 `expr` 求值，並將產生的語彙標記接合至外層引述中。支援 `TokenStream`、`Token`、字面值，或實作 `ToTokens` 的值：

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // 接合字面值 42
}
```

四種編譯器提供的 AST 控制碼（`MetaExpr`、`core.meta.contexts.Type`、`Item` 與 `Pattern`，連同 `TokenStream`）實作 `ToTokens`（`Statement` 與 `MetaBlock` 未實作 `ToTokens`）。呼叫 `to_tokens()` 會保留語彙標記順序與原始碼跨距（注意：型別語法控制碼請寫為 `core.meta.contexts.Type`，因為單寫 `Type` 指的是宇集（universe））：

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var`——識別字簡寫 {#var-identifier-shorthand}

接合單一變數繫結時 `${var}` 的簡寫形式：

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

每當要接合複合運算式、欄位存取或方法呼叫時，請使用 `${expr}`。

### `$[for pattern in iter { ... }]`——重複展開 {#for-pattern-in-iter-repetition}

針對繫結至裸識別字的編譯期清單重複展開引述範本（`iter` 必須是識別字，不能是如 `fields.iter()` 的方法呼叫，且 `{ ... }` 主體會展開為原始的引述語彙標記樹，而非 stage-1 陳述式）：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

當你需要在重複串流之間加入明確分隔符號（例如引數清單中的逗號）時，請建構 `List<TokenStream>`，並使用 `core.meta.quote.join_with(streams, sep)` 將其組合。

### 條件式輸出 {#conditional-emission}

`quote` 並未引入獨立的 `$[if ...]` 語法。請以一般 Verum 的 `if` 運算式計算條件片段，並接合產生的 `TokenStream`：

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`、`$(stage N){ expr }` 與 `lift(expr)`——多階段接合 {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` 以明確的較低階段 `M` 為目標（一律嚴格小於外層階段——例如在 `meta(2) fn` 內使用 `quote(1) { ... }`，在 `meta(3) fn` 內使用 `quote(2) { ... }`）。在巢狀引述內：

- `$var` 會接合至緊鄰的外層引述（階段 `N - 1`）。
- `$$var` 會跨越一層外層引述邊界（階段 `N - 2`）；`$$$var` 跨越兩層，依此類推。
- `$(stage N){ expr }` 會明確在階段 `N` 對 `expr` 求值。
- `lift(expr)` 會將目前階段的編譯期數值提升為語彙標記。

完整範例與階段算術請參閱[多階段引述](./staging)。

## 建構語彙標記串流 {#building-token-streams}

`core.meta.quote.QuoteBuilder` 可透過程式化方式建構語彙標記串流。名稱請使用 `ident`，而由 `core.meta.token.Keyword` 表示的原始碼拼寫則使用 `keyword`。拼寫區分大小寫：`"fn"`、`"Some"` 與 `"mount"` 會產生不同的關鍵字語彙標記。對於無法辨識的拼寫，`Keyword.from_name(&name)` 會回傳 `Maybe.None`；若直接將無法辨識的拼寫傳給 `QuoteBuilder.keyword` 則會觸發 panic。

`new_spanned(span)` 與 `with_span(span)` 會為新輸出的葉節點與群組分隔符號設定 `MetaSpan`。`splice(stream)` 會保留傳入的樹與其原始跨距。`operator("->")` 會輸出兩個標點符號語彙標記，第一個使用 `Spacing.Joint`，第二個使用 `Spacing.Alone`。

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` 會在相鄰串流之間插入一份分隔符號的複本，同時保留群組邊界。若傳入空清單則回傳 `TokenStream.empty()`；單元素清單則保留其原始語彙標記。

在編譯期，`QuoteBuilder.interpolate` 會透過 `to_tokens()` 轉換 `T: ToTokens` 並接合產生的串流。`QuoteBuilder.join` 則接受具相同約束的 `List<T>`，並在項目之間輸出分隔標點。這兩個方法皆需要 `AstAccess` 上下文。

## 衛生性模型 {#the-hygiene-model}

Verum 實作**範疇集合衛生性（sets-of-scopes hygiene）**（`crates/verum_compiler/src/hygiene/`）：每個識別字都帶有一組不透明的範疇標記（`ScopeSet` / `SyntaxContext`）。名稱解析會選取其範疇集合為該參考範疇集合之子集的繫結，並優先選取最具體的符合項目。

### 標記防止意外捕獲 {#marks-prevent-accidental-capture}

每次引述展開都會鑄造一個全新標記。在引述內部引入的繫結會攜帶該標記，因此無法與呼叫端程式碼中的繫結發生衝突：

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // 巨集的 `y` 與呼叫端的 `y` 攜帶不同的範疇集合；
    // 呼叫端的 `y` 仍維持為 100。
}
```

### 接合的識別字保留呼叫端標記 {#spliced-identifiers-keep-caller-marks}

當呼叫端將識別字傳入巨集，而巨集透過 `$name` 或 `${name}` 將其接合時，該識別字會保留其來源處的範疇集合，因此仍會解析至呼叫端的繫結：

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### 衛生性違規 {#hygiene-violations}

在接合替換之後，編譯器會重新檢查展開後的語彙標記是否有衛生性違規（`M402` `HygieneViolation`、`M404` `ScopeResolutionFailed`、`M408` `CaptureNotDeclared`）。若巨集需要參考呼叫端的繫結，請將其明確作為參數接收並接合，而不要在 `quote` 內部隱含地直接寫出該名稱。

### `Hygiene.gensym` {#hygiene-gensym}

當引述引入暫時變數或標籤，且必須在多次呼叫之間保持彼此區隔時，請向 `Hygiene` 上下文請求全新名稱：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` 會回傳一個保證不與使用者程式碼或其他展開結果衝突的唯一 `Text` 名稱。對於多階段程式碼，`Hygiene.stage_unique_ident(base)` 會納入階段資訊，使名稱在跨越階段邊界時仍保持唯一。

### `Hygiene.call_site()`、`def_site()` 與 `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

這三者皆回傳一個 `MetaSpan`：

- **`Hygiene.call_site()`**——巨集被呼叫處的原始碼位置與衛生性上下文。用於呼叫端側的診斷訊息。
- **`Hygiene.def_site()`**——巨集定義處的位置與衛生性上下文。用於巨集內部輔助程式與內部錯誤。
- **`Hygiene.mixed_site()`**——具備定義端解析語意的呼叫端位置。

## 引述除錯與展開追蹤 {#quote-debugging-and-expansion-traces}

在 `meta fn` 內部，可使用 `CompileDiag.emit_note(...)` 發出診斷麵包屑，以在編譯期間檢視產生的語彙標記與跨距。（CLI 的 `--show-expansions` 旗標目前尚未在 `verum build` 或 `verum check` 上實作。）

### 程式化展開追蹤 {#programmatic-expansion-trace}

直接驅動 `QuoteExpander` 的編譯器工具與測試可啟用 `ExpansionConfig.debug_bindings = true`（預設為 `false`，停用時為零配置），以依序記錄六個衛生性關鍵節點的追蹤事件：

| 事件類型 | 記錄時機 |
|----------|----------|
| `EnterQuote` | `enter_quote` 增加引述巢狀深度時 |
| `ExitQuote` | `exit_quote` 減少引述巢狀深度時 |
| `Binding(BindingKind)` | `process_binding` 註冊 `Variable`、`Parameter`、`Function`、`Type`、`Macro`、`Pattern` 或 `Label` 時 |
| `Reference` | `process_reference` 處理識別字使用時 |
| `Splice` | `$name` 接合解析至繫結查詢時 |
| `Lift` | 處理 `lift(expr)` 運算式時 |

每個 `DebugBindingEvent` 都帶有 `kind`、`name`、`span` 與 `depth`，並透過 `debug_bindings_log()`（借用）與 `take_debug_bindings_log()`（清空取出）公開。

## 實戰範例——具衛生性的 getter/setter 產生器 {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## 延伸閱讀 {#see-also}

- **[編譯模型](./compilation-model)**——引述展開的執行時機。
- **[巨集類型](./macro-kinds)**——引述如何融入各種巨集類型。
- **[階段化](./staging)**——多階段引述、`lift` 與 `$$` 跳脫。
- **[語彙標記串流 API](./token-api)**——`TokenStream`、`Token`、`MetaSpan` 與 `CompileDiag`。
- **[診斷](./error-codes)**——`M400`–`M409` 引述與衛生性錯誤碼。
