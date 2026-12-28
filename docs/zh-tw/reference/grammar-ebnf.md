---
sidebar_position: 1
title: 文法（EBNF）
description: "Verum 完整的詞法與句法文法——權威規格。"
locale: "zh-tw"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/zh-tw/docs/reference/grammar-ebnf"
---

# 文法 — EBNF {#grammar-ebnf}

形式文法（`grammar/verum.ebnf`）定義了 Verum 完整的表層語法；專案中的每一個剖析器、IDE 整合與證明工具皆遵循此規格。

:::info{title="權威規格"}
版本 3.0 — 形式文法規格。
所有剖析器、IDE 工具與證明工具皆遵循 `grammar/verum.ebnf`。
:::

## 快速開始 {#quick-start}

在單一檔案中檢視 Verum 的核心 EBNF 產生式（`type ... is` 和型別、`match` 運算式、格式化常值 `f"..."` 與 `fn main()`）如何協同運作：

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## 閱讀慣例 {#reading-conventions}

本法採用 **ISO 風格 EBNF**，並使用下列後設符號：

| 記法 | 意義 |
|---|---|
| `=` | 規則定義 |
| `,` | 串接 |
| `\|` | 選擇（或） |
| `[...]` | 可選（零次或一次） |
| `{...}` | 重複（零次或多次） |
| `(...)` | 分組 |
| `'literal'` 或 `"literal"` | 終端符號 |
| `..` | 字元範圍（例如 `'a'..'z'`） |
| `(* ... *)` | 原始碼中的註解 |
| `epsilon` | 空產生式 |

規則名稱採用 **`snake_case`**。終端符號以引號括起。

## 編碼於文法中的設計原則 {#design-principles-encoded-in-the-grammar}

每條產生式皆反映明確的語言決策，其中有六項貫穿全篇：

1. **極簡核心保留字詞彙** — `let`、`fn` 與 `is` 為 3 個核心保留關鍵字，另有 51 個詞彙在變數繫結位置會被拒絕（共計 54 個不可繫結識別字）；其餘所有關鍵字皆為上下文相關。請參閱[關鍵字](/zh-tw/docs/reference/keywords)。
2. **統一型別定義** — `type T is …` 涵蓋記錄、變體、協定、Sigma 型別、歸納／餘歸納型別、別名與存在型別。
3. **明確的上下文系統** — `using [...]` 宣告函式所依賴的執行期上下文。
4. **三層級參考** — `&T`、`&checked T`、`&unsafe T`。
5. **不使用 `!` 後綴巨集** — 所有編譯期建構皆使用 `@`。
6. **`is` 運算子取代模式測試巨集** — 模式在運算式中為一級公民（`value is Some(x)`）。

---

## 第 1 層 — 詞法文法 {#layer-1-lexical-grammar}

### 1.1 空白與註解 {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

區塊註解支援任意深度的**巢狀**（`/* outer /* inner */ still outer */`），由原生純 Rust 掃描器（`crates/verum_lexer/src/scanner.rs` 中的 `Scanner::skip_trivia`）以 `O(1)` 堆疊空間進行疊代追蹤。
文件註解屬於表層語法糖（`///` → `@doc("…")`）。

### 1.2 識別字 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

除了 ASCII 之外，`letter` 與 `digit` 亦接受 Unicode（`unicode_letter`、`unicode_digit`）——Verum 原始碼完全支援 Unicode。型別參數名稱慣例採用 UpperCamelCase。

### 1.3 關鍵字 {#1-3-keywords}

#### 核心保留字（3 個） {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

這三個核心詞彙在任何位置皆為保留字，永遠不可作為識別字使用。

#### 文法關鍵字群組與 `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Lexer tokens reserved in binding position that do not belong to the groups above *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

在變數繫結位置（`let <name> = ...`、函式參數及模式繫結）中，共有 **54 個識別字不可繫結**：

- **3 個核心保留關鍵字**：`let`、`fn`、`is`。
- **45 個額外關鍵字在 `crates/verum_fast_parser/src/pattern.rs` 中會被拒絕並回報 `error<E071>`**（共計 48 個 `E071` 關鍵字，包含控制流程字詞、`view`、`checked`、`async`、`move`、`in`、`as`、`type`、`where`、`with`、`const`、`static`、`unsafe`、`public`、`pub`、`private`、`mount`、`try`、`throw`、`throws`、`defer`、`errdefer`、`finally`、`ffi`、`extern`、`affine`、`linear`、`tensor`、`inductive`、`coinductive`、`cofix`、`decreases`、`inject`、`quote`、`lift`、`typeof`、`unknown`）。
- **6 個特殊模式、字面值或接收者詞彙**：`mut`、`ref`、`true`、`false`、`self`、`Self`。

關於所有保留、不可繫結與上下文相關關鍵字的完整三層分類，請參閱[關鍵字](/zh-tw/docs/reference/keywords)。

`default` 並非詞法關鍵字——它會被剖析為一般識別字，並在 `impl_item` 內部依上下文檢查，使 `fn default()` 與 `T.default()` 都能順利剖析。`cog` 為標準的根模組關鍵字；`crate_alias = 'crate'` 為了相容性會詞法剖析為相同的詞彙。

### 1.4 字面值 {#1-4-literals}

#### 1.4.1 數值 {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

數字內部任意位置皆允許底線（`1_000_000`）；十進位、八進位或二進位後綴之前不需加底線（`42i32`）。十六進位字面值在後綴前須使用底線（`0xFF_u8`），以避免與十六進位數字產生歧義。詞法分析器亦支援不帶小數點的科學記號浮點數（`1e10`）以及 IEEE 754 十六進位浮點數（`0x1.8p10`）。

#### 1.4.2 文字、位元組與字元 {#1-4-2-text-bytes-and-characters}

Verum 具有**兩種文字字面值形式**（刻意保持極簡）：

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

三引號（`"""..."""`）**一律為原始字串且支援多行**。若要內嵌字面上的 `"""`，請將引號加倍（`"""" ... """"`）。Rust 風格的 `r#"…"#` 原始字串不屬於標準語法。單一位元組字面值（`b'x'`、`b'\n'`、`b'\x41'`）會產生 `Byte`（`UInt8`），且於運算式與模式中皆合法。

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 格式字串（內插） {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

可內插任意運算式：`f"x = {x}, y = {y + 1:.3}"`。
三引號 `f"""..."""` 結合了原始多行文字與 `{...}` 內插。

#### 1.4.4 標籤字面值 {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

格式標籤依類別賦予專屬的名義語意型別：

| 類別 | 標籤 |
|---|---|
| 資料交換 | `json`、`json5`、`yaml`、`toml`、`xml`、`html`、`csv` |
| 查詢語言 | `sql`、`gql`、`graphql`、`cypher`、`sparql` |
| 模式比對 | `rx`、`re`、`regex`、`glob`、`xpath`、`jpath` |
| 識別符 | `url`、`uri`、`email`、`path`、`mime`、`uuid`、`urn` |
| 時間日期 | `d`、`dur`、`tz`、`date`、`time`、`datetime` |
| 網路連線 | `ip`、`cidr`、`mac`、`host` |
| 版本控制／編碼 | `ver`、`semver`、`b64`、`hex`、`pct` |
| 結構化資料 | `mat`、`vec`、`interval`、`ratio`、`tensor` |
| 程式碼／DSL | `sh`、`cli`、`css`、`lua`、`asm`、`contract` |
| 科學領域 | `chem`、`music`、`geo` |
| 自訂 | 任意 `identifier` |

在型別檢查期間，諸如 `json#"…"`、`sql#"""…"""`、`rx#"…"` 與 `url#"…"` 等標籤會取得其對應的語意型別（`JsonValue`、`SqlQuery`、`Regex`、`Url` …），而非 `Text`。透過 `LiteralRegistry` 進行的編譯期內容驗證執行於 `MacroExpansionPhase`（`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`），而預設的 CLI `verum check` / `verum run` 管線目前僅賦予名義型別而不驗證字面值內容；請參閱[標籤字面值](/zh-tw/docs/language/tagged-literals)。

#### 1.4.5 複合與上下文自適應字面值 {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 布林值 {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 運算子 {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` 與 `<->` 為規格邏輯連接詞，可用於 `requires`、`ensures` 以及證明命題中。在一般執行期運算式中，請使用 `!a || b` 表示蘊含（implication）。

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

完整優先順序請參閱[運算子](/zh-tw/docs/reference/operators)。

### 1.6 標點符號 {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## 第 2 層 — 句法文法 {#layer-2-syntactic-grammar}

### 2.1 程式與項目 {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

**圖層（layer）**是一組具名的 `provide` 繫結群組，且圖層可使用 `+` 進行組合：

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

組合形式由左至右接受圖層；初始化順序則由所提供上下文之間的相依性推導得出，因此書寫順序並非執行順序。

### 2.2 可見度與屬性 {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` 選擇的是**語意策略**而非特定求解器——編譯器會依據路由器選擇配接器或投資組合策略（portfolio）。請參閱 [SMT 路由](/zh-tw/docs/verification/smt-routing)。

`verify_strategy` 中的十三種標準策略排列在嚴格單調的 ν-序數階梯上（完整階梯請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)）。串列形式可串接備援序列：`@verify([proof, static, runtime])` 會先執行 `proof`；失敗時退回 `static`，再退回 `runtime`。串接順序須由最可信至最不可信書寫；核心會拒絕如 `@verify([runtime, proof])` 這類違反單調性的鏈。

#### 屬性分類 {#attribute-classification}

Verum 的屬性分為兩個架構類別：

**1. 編譯器內部型別化屬性（Compiler-internal typed attributes）**——由剖析器依名稱識別；其語意形狀位於 `verum_ast::attr::typed::*`，因為編譯器通道（TCB、管線、稽核走訪器與 CLI 驅動程式）會在編譯期依其進行分派：

| 屬性 | 角色 | 分派位置 |
|---|---|---|
| `@verify(strategy)` | 驗證階梯選擇 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | 可信邊界框架公理 | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | 跨框架轉譯橋接 | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | 程式、見證與合約擷取 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | 行動實施標註 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis 可達性標記 | 稽核走訪器 |
| `@quantity(0 \| 1 \| omega)` | 定量型別重數 | 型別檢查器 |
| `@derive(Protocol, ...)` | 協定衍生 | 衍生巨集 |
| `@cfg(...)` | 條件編譯（涵蓋單一項目或 `@cfg(...) { ... }`） | 條件編譯通道 |
| `@inline` / `@cold` / `@repr(C)` 等 | 程式碼產生與記憶體配置提示 | 程式碼產生器 |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) 架構模組形狀 | `verum_kernel::arch` 與 ATS-V 編譯器階段 |

**2. 後設系統建議性屬性（Meta-system advisory attributes）**——透過通用的 `identifier(args)` 形式剖析；語意驗證位於 `core/meta/diakrisis_attrs.vr`（及其他後設模組）中。無需擴充剖析器，且使用者可在自己的後設模組中定義類似的分類器：

| 屬性 | 角色 | 後設函式 |
|---|---|---|
| `@effect(kind)` | 行動計算類別標記 | `parse_effect_attr` |
| `@infinity_category(level)` | 高階範疇層級標記 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | 自創生（autopoietic）系統標註 | `parse_autopoietic` |
| `@ludic_design` | 賽局論設計（Ludics design）分類 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | 切消正規化界限 | `parse_cut_elimination` |

**架構原則：** *型別化屬性保留給效能或 TCB 約束至關重要的編譯器內部分派使用*。不參與編譯器內部分派的建議性標記則歸屬於後設系統——文法零膨脹、可由使用者擴充，且在 `.vr` 原始碼中保有單一事實來源。

#### ATS-V `@arch_module(...)` — 架構型別系統 {#ats-v-archmodule-architectural-type-system}

`@arch_module(...)` 型別化屬性透過通用的 `attribute_args = named_arg_list` 形式接受**具名引數**（無需新增文法產生式）。每個欄位皆重複使用標準 Verum 語法：列舉型別欄位使用變體建構子、集合使用串列字面值、參考使用識別字路徑。

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — 建構性（Constructive）
    cve_closure_V_strategy = certified,          // V — @verify 階梯
    cve_closure_E = AuthenticationServer,        // E — 可執行進入點
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V 階段會將 `@arch_module(...)` 具名引數剖析為標準 `Shape` 記錄、在目錄範圍內執行架構反模式檢查，並發出同時兼顧機器與人類讀者的結構化診斷訊息。

完整的架構型別系統介面請參閱[架構即型別（Architecture-as-Types）](../architecture-types/index.md)，模式參考則請參閱[反模式目錄](../architecture-types/anti-patterns/overview.md)。

### 2.3 模組與匯入 {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` 為標準的根模組拼法（`cog.math.Vector`、`public(cog)`）；`crate` 為了相容性會詞法剖析為相同詞彙。帶有 `public` 可見度的 `mount` 會將掛載的項目重新匯出為外圍模組公開介面的一部分。

### 2.4 型別定義 — 統一 `is` 語法 {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

**歸納（inductive）**型別由其建構子給出且具備良基性（well-founded）——每個值皆為有限，因此對其進行結構遞迴必然終止：

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**餘歸納（coinductive）**型別由其解構子（可對其進行的觀測）給出，且其值可為無限。它是 `cofix` 函式所產生的對象，依據生產性（productivity）而非終止性來判定：

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` 是記錄形式中表示同一概念的合法拼法，其中每個欄位皆為一項觀測。對詞法分析器而言，它是一般識別字而非關鍵字：

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### 記錄、變體與高階歸納型別 {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record types in type position accept an optional trailing row extension
   for row polymorphism. A closed record omits `| r`; an extensible record
   captures additional fields in the row variable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

高階歸納型別（HITs）使用範圍端點（`= a..b`，對於高階胞腔可巢狀加上括號的範圍）或如 `core/math/hott.vr` 中使用的路徑型別標註來宣告路徑建構子：

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

變體名稱位於其專屬的命名空間（`Type.Variant`），因此上下文詞彙與建構子名稱不會與區域變數發生衝突。

#### Sigma（相依對）型別 {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### 協定 {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### 精化 {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 函式 {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Runtime-function contracts: a sequence of clauses after the signature,
   independent of the return type. `@ghost` marks proof-only erased clauses. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**修飾詞順序**由文法強制規定為固定順序：`pure → meta(N) → async → cofix → unsafe`。

| 修飾詞 | 語意 |
|---|---|
| `pure` | 編譯器驗證的純粹計算屬性（無 I/O 或外部變更） |
| `meta`、`meta(N)` | 編譯期執行；分階段於層級 `N` |
| `async` | 允許在函式主體中使用 `.await` 的非同步函式上下文（呼叫會即時執行並回傳所宣告的結果型別；若需延遲執行，請使用 `spawn` 或明確的 `Future<Output = T>` 值） |
| `cofix` | 餘歸納不動點；主體必須為 `copattern_body` |
| `unsafe` | 允許需要手動安全證明的不安全操作 |

#### 參數 {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

安全同步函式可將 `@noescape` 套用至具名受管理參考或受管理接收者。該借用會在呼叫邊界結束。協定覆寫（override）會繼承對應接收者或引數上的此項要求。

### 2.6 泛型 {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* context polymorphism *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### 型別層級特性 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 型別 {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### 參考（三層級）、原始指標與生命週期 {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Tier 0 受管理 CBGR（基於權能與世代的參考）參考（`ThinRef` 為 16 位元組或 `FatRef` 為 32 位元組）。
- `&checked T` / `&checked mut T` — Tier 1 經逃逸驗證參考（0 ns 執行期檢查）。
- `&unsafe T` / `&unsafe mut T` — Tier 2 未檢查參考（0 ns，須手動提供安全證明）。
- `*const T`、`*mut T`、`*volatile T`、`*volatile mut T` — 用於 FFI 與裸機系統程式的原始與 MMIO 指標。
- `lifetime`（`'a`、`'static`）— 僅為了相容性與診斷訊息而進行詞法分析與剖析，隨後**由 CBGR 捨棄**；生命週期標註不會施加任何型別檢查約束，因為記憶體安全是透過 CBGR 世代來強制執行。

#### 函式型別 {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: function type quantifies its own type parameters *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

`callable_input` 中的具名參數其作用域涵蓋後續參數型別與回傳型別，從而支援相依函式簽章。

#### 靜態與動態協定型別 {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` 為標準的靜態協定型別（於編譯期單態化，與項目層級的 `implement P for T` 相呼應）；`impl P` 在同一位置可作為上下文相關識別字使用。`dyn P` 則選擇動態分派。

#### 相依函式型別（Π） {#dependent-function-types-π}

文法中沒有 `Pi` 產生式，因為沒有 `Pi` 的表層語法。`Π` 是核心對相依函式型別的內部名稱；程式直接撰寫相依函式本身並讓它進行闡釋（elaborate）：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

兩種形式皆會闡釋為相同的 `Ty::Pi` 節點。`type X is Pi (n: Int) . T;` 屬於剖析錯誤——剖析器會在 `.` 處停止。請參閱[相依型別](../language/dependent-types.md#the-two-surface-forms-of-π)。

#### 宇宙階層 {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` 為直謂（predicative）階層。
- `Prop : Type(1)` 用於分類命題；僅靠宇宙檢查本身並不建立證明擦除（proof erasure）。
- `max(u, v)` 會保留兩個層級運算元。不支援 `imax`。
- 層級多型在泛型中使用 `universe u` 或 `u: Level`。

請參閱 [language/universes.md](../language/universes.md)。

#### 張量字面值與標準程式庫張量 {#tensor-literals-and-standard-library-tensors}

固定形狀 CPU 張量字面值使用 `tensor<shape> Element { ... }` 運算式產生式（`tensor_literal_expr`，第 2.11 節），其中具體維度範圍會於 `let` 繫結與逐元素運算之間進行推論與形狀檢查。標準程式庫中動態形狀的張量則使用 `core.math.tensor.Tensor<T>`（`DynTensor<T>` 的別名）：

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

請參閱 [language/tensor-types.md](../language/tensor-types.md)。

#### 型別定義上的線性性 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

附著於 `type_def`（見第 2.4 節）。`linear T` 必須恰被消耗一次；`affine T` 最多被消耗一次。未限定修飾的型別則不受限制。傳染規則會將線性性透過欄位與變體向上傳播；請參閱 [language/linearity.md](../language/linearity.md)。

#### 立方／相依 {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalises Path<A>(a, b) to arbitrary dependent
                        type constructors indexed by runtime values:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### 權能受限型別 {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

子型別規則：當權能集合為超集合時，`T with [A, B, C] <: T with [A, B]`。

### 2.8 協定與實作 {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementation block — supports specialization, default items, and axiom proofs *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inherent impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Discharges a named axiom declared in the implemented protocol *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Associated type binding inside `implement` / `protocol` blocks.
   Top-level type definitions always use `is`; only associated-type
   bindings use `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 上下文 {#2-9-contexts}

#### 上下文定義 {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### 雙重種類上下文協定 {#dual-kind-context-protocols}

```ebnf
(* Primary form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (full symmetry with type defs) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

上下文協定可**同時**作為型別約束（`T: Logger`，0 ns）與可注入上下文（`using [Logger]`，5–30 ns）使用。

#### 上下文子句（`using [...]` 系統 — 5 種形式） {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // 已轉換（transformed）
        Logger as primary,                      // 別名（aliased）
        Analytics if cfg.analytics_enabled,     // 條件式（conditional）
        !Random,                                // 負向 — 禁止 Random
    ]
{ ... }
```

#### 上下文群組與 `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // 圖層展開
provide Database = db;                              // 陳述式作用域繫結
provide Database = db in { fetch_user(id) };        // 明確區塊作用域
provide Db = prod_db, Logger = stderr_log { run() } // 多重 provide 區塊
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* A foreign declaration may end in `...`, mirroring variadic C prototypes
   such as `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Boundary contracts *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

每個 FFI 邊界皆帶有**型別化合約**——前置條件、後置條件、記憶體效應標註、執行緒安全性、錯誤協定與所有權轉移。請參閱 [FFI](/zh-tw/docs/language/ffi)。

### 2.11 運算式 {#2-11-expressions}

優先順序階梯，由上而下（結合度由最鬆 → 最緊）：

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* right-assoc *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* tuple index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` is NOT postfix: a prefix operator binds tighter than it, so
   `-a as Int` parses as `(-a) as Int`. *)
```

`x |> .method(args)`（`pipe_method_call`）會脫糖為 `x.method(args)`。

:::warning{title="不支援連鎖比較"}
`a < b < c` 會剖析為 `(a < b) < c`（左結合）——這會造成型別錯誤。
請改寫為 `a < b && b < c`。文法刻意拒絕 Python 風格的連鎖比較，以確保可預測性。
:::

#### 解構指派 {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### 基本運算式 {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` 使 `Log.note(...)` 可依名稱呼叫；`inject Log` 則將已提供的上下文實例具名為一個值，以便傳遞或儲存。

#### 控制流程 {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let chains *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### 閉包 {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 非同步／結構化並行 {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### 串流字面值與推導式 {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote／分階段後設程式設計 {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* one $ per stage level escaped *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` 會拼接至最接近的包圍 quote（階段 `N - 1`）；`$$var` 至父層（`N - 2`）；`$$$var` 至 `N - 3`；依此類推。

#### 量詞（規格與證明） {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

支援三種形式：型別式（`x: Int`）、集合式（`x in items`）以及組合式（`x: Int in 0..100 where x > 0`）。

#### `typeof` 與模式測試 {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* runtime type info *)

(* `is` is an alternative of comparison_expr (§2.11): it binds at comparison
   precedence and takes a pattern on its right. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 模式 {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### 主動模式（F# 風格） {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, no params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partial, no params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* with params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

全模式（total pattern）回傳 `Bool`；偏模式（partial pattern）回傳 `Maybe<T>` 以供擷取。

### 2.13 陳述式 {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 常數與靜態變數 {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 後設程式設計 {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Macro invocation — @ prefix only *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Built-in compile-time functions *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

`@` 前綴的剖析優先順序（由剖析器解析）：
1. `@name item …` → `attribute_item`
2. `@builtin`（其中 `builtin ∈ meta_function_name`） → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. 單獨的 `@name` → `at_literal`

編譯期 `@name(...)` 函式的完整註冊表請參閱[後設函式](/zh-tw/docs/reference/meta-functions)。

### 2.16 型別屬性（編譯期內省） {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

型別屬性是宣告配置與識別資訊的標準表層介面。

### 2.17 內建函式（無 `!` 後綴） {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

這些是**函式**，而非巨集。請使用一般函式呼叫語法撰寫 `print(f"x = {x}")`，不使用 `!` 後綴巨集。
請參閱[內建函式](/zh-tw/docs/reference/builtins)。

### 2.18 形式化證明與驗證 {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Proof tails may be brace-delimited, bare `proof ...`, or bodyless `;`.
   Both braces are required on a braced proof body (missing `}` is E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axioms may appear at module scope or inside protocol bodies, where they
   become proof obligations discharged via `proof_clause` at each `implement`
   site (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* In a structured step, an ungrouped semicolon ends the justification;
   use commas or a parenthesized/braced tactic sequence for intermediate steps. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Tactic expressions and combinators — see Verification → Tactic DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Calculational proof chains *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

帶有計算式證明鏈（calculational proof chain）的定理範例：

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## 第 3 層 — 錯誤復原 {#layer-3-error-recovery}

剖析器的復原策略直接編碼於文法中，使工具鏈在各實作之間保持一致的行為。

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

復原點：`;`、`}`、`{`、`fn`、`type`、`implement`、`module`、`mount`。剖析器會略過詞彙直到抵達其中之一並恢復剖析，每次復原發出一筆診斷訊息，不會產生連鎖錯誤。

---

## 交叉參考 {#cross-references}

| 若想閱讀關於…… | 請參閱 |
|---|---|
| 這些產生式的友善導覽 | [語言 → 語法](/zh-tw/docs/language/syntax) |
| 型別系統表面語法 | [語言 → 型別](/zh-tw/docs/language/types)、[精化型別](/zh-tw/docs/language/refinement-types)、[相依型別](/zh-tw/docs/language/dependent-types) |
| 深入探討模式 | [語言 → 模式](/zh-tw/docs/language/patterns) |
| 函式、合約 | [語言 → 函式](/zh-tw/docs/language/functions) |
| 參考、CBGR | [語言 → 參考](/zh-tw/docs/language/references)、[CBGR](/zh-tw/docs/language/cbgr) |
| 上下文系統語意 | [語言 → 上下文系統](/zh-tw/docs/language/context-system) |
| 非同步／nursery／select | [語言 → 非同步](/zh-tw/docs/language/async-concurrency) |
| 巨集／quote 系統 | [語言 → 後設程式設計](/zh-tw/docs/language/meta/overview) |
| FFI 邊界合約 | [語言 → FFI](/zh-tw/docs/language/ffi) |
| 證明 DSL 語意 | [驗證 → 證明](/zh-tw/docs/verification/proofs) |
| 運算子優先順序表 | [參考 → 運算子](/zh-tw/docs/reference/operators) |
| 完整關鍵字索引 | [參考 → 關鍵字](/zh-tw/docs/reference/keywords) |
| 屬性語意 | [參考 → 屬性註冊表](/zh-tw/docs/reference/attribute-registry) |

## 工具鏈 {#tooling}

使用 `verum check` 針對即時剖析器與型別檢查器檢查任何 `.vr` 原始碼檔案：

```bash
verum check path/to/file.vr
```

語法錯誤會回報確切的詞彙區間（token span）與預期的文法建構。若要直接檢視完整的機器可讀文法原始碼，請在編譯器儲存庫中開啟 `grammar/verum.ebnf`。
