---
sidebar_position: 1
title: 文法 (EBNF)
description: Verum の字句文法および構文文法の完全な仕様 — 規範的リファレンス。
locale: "ja"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/ja/docs/reference/grammar-ebnf"
---

# 文法 — EBNF {#grammar-ebnf}

形式文法（`grammar/verum.ebnf`）は、Verum の表層構文全体を定義するものであり、プロジェクト内のすべてのパーサー、IDE 統合、および証明ツールはこれに準拠します。

:::info{title="規範的仕様"}
バージョン 3.0 — 形式文法仕様。
すべてのパーサー、IDE ツール、および証明ツールは `grammar/verum.ebnf` に準拠します。
:::

## クイックスタート {#quick-start}

Verum の中心的な EBNF 生成規則（`type ... is` 直和型、`match` 式、
フォーマットリテラル `f"..."`、および `fn main()`）が 1 つのファイルで連携して動作する例を示します：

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

## 読み方と表記規則 {#reading-conventions}

本仕様の文法では、以下のメタ記号を用いた **ISO 形式の EBNF** を使用します：

| 記法 | 意味 |
|---|---|
| `=` | 規則定義 |
| `,` | 連結 |
| `\|` | 選択 |
| `[...]` | 省略可能（0回または1回） |
| `{...}` | 繰り返し（0回以上） |
| `(...)` | グループ化 |
| `'literal'` または `"literal"` | 終端記号 |
| `..` | 文字範囲（例：`'a'..'z'`） |
| `(* ... *)` | ソース内のコメント |
| `epsilon` | 空生成規則 |

規則名は **`snake_case`** で表記し、終端記号は引用符で囲みます。

## 文法に組み込まれた設計原則 {#design-principles-encoded-in-the-grammar}

すべての生成規則は意図的な言語設計の判断を反映しています。特に以下の 6 つの原則が全体に行き渡っています：

1. **最小限のコア予約語彙** — `let`、`fn`、`is` の 3 語がコア予約キーワードであり、加えて 51 個のトークンが変数束縛位置で拒否されます（束縛不可能な識別子は合計 54 個）。それ以外のキーワードはすべて文脈依存です。[キーワード](/ja/docs/reference/keywords)を参照してください。
2. **統一された型定義** — `type T is …` は、レコード、バリアント、プロトコル、シグマ型、帰納的型／余帰納的型、型エイリアス、存在型を網羅します。
3. **明示的なコンテキストシステム** — `using [...]` は関数が依存する実行時コンテキストを宣言します。
4. **3階層の参照モデル** — `&T`、`&checked T`、`&unsafe T`。
5. **`!` 接尾辞マクロの廃止** — すべてのコンパイル時構文には `@` を使用します。
6. **`is` 演算子によるパターン判定マクロの置き換え** — パターンは式の中で第一級として扱われます（`value is Some(x)`）。

---

## レイヤー 1 — 字句文法 {#layer-1-lexical-grammar}

### 1.1 空白文字とコメント {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

ブロックコメントは任意の深さで**ネスト**でき（`/* outer /* inner */ still outer */`）、純粋な Rust によるネイティブスキャナ（`crates/verum_lexer/src/scanner.rs`、`Scanner::skip_trivia`）が `O(1)` のスタック領域で反復的に追跡します。ドキュメンテーションコメントは表層構文糖（`///` → `@doc("…")`）です。

### 1.2 識別子 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` と `digit` は ASCII に加えて Unicode（`unicode_letter`、`unicode_digit`）を受け入れます — Verum のソースコードは完全に Unicode 対応です。型パラメータ名は慣例として UpperCamelCase を用います。

### 1.3 キーワード {#1-3-keywords}

#### コア予約語 (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

これら 3 つのコアトークンはあらゆる場所で予約されており、識別子として使用することはできません。

#### 文法キーワード群と `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* 上記のグループに属さない、束縛位置で予約された字句解析器トークン *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

変数束縛位置（`let <name> = ...`、関数パラメータ、およびパターン束縛）では、**54 個の識別子が束縛不可能**です：

- **3 個のコア予約キーワード**：`let`、`fn`、`is`。
- **`crates/verum_fast_parser/src/pattern.rs` で `error<E071>` により拒否される 45 個の追加キーワード**（合計 48 個の `E071` キーワード。制御フロー語、`view`、`checked`、`async`、`move`、`in`、`as`、`type`、`where`、`with`、`const`、`static`、`unsafe`、`public`、`pub`、`private`、`mount`、`try`、`throw`、`throws`、`defer`、`errdefer`、`finally`、`ffi`、`extern`、`affine`、`linear`、`tensor`、`inductive`、`coinductive`、`cofix`、`decreases`、`inject`、`quote`、`lift`、`typeof`、`unknown` を含みます）。
- **6 個の特殊なパターン、リテラル、またはレシーバートークン**：`mut`、`ref`、`true`、`false`、`self`、`Self`。

すべての予約済み・束縛不可能・文脈依存キーワードの完全な 3 階層分類については、[キーワード](/ja/docs/reference/keywords)を参照してください。

`default` は字句解析器上のキーワードではありません — 通常の識別子としてパースされ、`impl_item` 内部でのみ文脈的に検査されるため、`fn default()` や `T.default()` を問題なくパースできます。`cog` は正規のルートモジュールキーワードであり、`crate_alias = 'crate'` は互換性のために同一トークンとして字句解析されます。

### 1.4 リテラル {#1-4-literals}

#### 1.4.1 数値 {#1-4-1-numeric}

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

数字内の任意の位置にアンダースコアを含めることができます（`1_000_000`）。10 進、8 進、2 進リテラルではサフィックスの前にアンダースコアは不要です（`42i32`）。16 進リテラルでは、16 進数字との曖昧さを避けるためサフィックスの前にアンダースコアを使用します（`0xFF_u8`）。字句解析器は小数点のない科学的記数法の浮動小数点数（`1e10`）および IEEE 754 16 進浮動小数点数（`0x1.8p10`）もサポートしています。

#### 1.4.2 テキスト、バイト、文字 {#1-4-2-text-bytes-and-characters}

Verum には（意図的に最小限に抑えられた）**2種類のテキストリテラル形式**があります：

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

三重引用符（`"""..."""`）は**常に raw かつ複数行対応**です。文字通り `"""` を埋め込むには、引用符を二重にします（`"""" ... """"`）。Rust 風の `r#"…"#` raw 文字列は正規構文には含まれません。単一バイトリテラル（`b'x'`、`b'\n'`、`b'\x41'`）は `Byte`（`UInt8`）を生成し、式とパターンの双方で有効です。

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 フォーマット文字列（補間） {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

任意の式を補間できます：`f"x = {x}, y = {y + 1:.3}"`。三重引用符の `f"""..."""` は raw 複数行テキストと `{...}` 補間を組み合わせます。

#### 1.4.4 タグ付きリテラル {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

フォーマットタグにより、カテゴリ別に専用の公称セマンティック型が割り当てられます：

| カテゴリ | タグ |
|---|---|
| データ交換 | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| クエリ言語 | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| パターンマッチング | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| 識別子 | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| 時間・日時 | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| ネットワーキング | `ip`, `cidr`, `mac`, `host` |
| バージョニング / エンコーディング | `ver`, `semver`, `b64`, `hex`, `pct` |
| 構造化データ | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| コード / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| 科学計算 | `chem`, `music`, `geo` |
| カスタム | 任意の `identifier` |

型検査時、`json#"…"`、`sql#"""…"""`、`rx#"…"`、`url#"…"` などのタグには、`Text` ではなくそれぞれに対応するセマンティック型（`JsonValue`、`SqlQuery`、`Regex`、`Url`、…）が割り当てられます。`LiteralRegistry` を用いたコンパイル時の内容検証は `MacroExpansionPhase`（`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`）で実行されますが、デフォルトの CLI である `verum check` / `verum run` パイプラインは現在、リテラル内容を検証せずに公称型のみを割り当てます。[タグ付きリテラル](/ja/docs/language/tagged-literals)を参照してください。

#### 1.4.5 複合リテラルおよび文脈適応リテラル {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 真偽値 {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 演算子 {#1-5-operators}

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

`implies` と `<->` は、`requires`、`ensures`、および証明命題で使用できる仕様結合子です。通常の実行時式で含意を表す場合は `!a || b` と書きます。

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

優先順位の完全な一覧については、[演算子](/ja/docs/reference/operators)を参照してください。

### 1.6 区切り記号 {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## レイヤー 2 — 構文文法 {#layer-2-syntactic-grammar}

### 2.1 プログラムとアイテム {#2-1-programs-and-items}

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

**layer** は `provide` 束縛の名前付きグループであり、レイヤーは `+` で合成できます：

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

合成形式はレイヤーを左から右へ受け取りますが、初期化順序は提供されるコンテキスト間の依存関係から導出されるため、記述順がそのまま実行順になるわけではありません。

### 2.2 可視性と属性 {#2-2-visibility-and-attributes}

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

`@verify` は特定のソルバーではなく**セマンティック戦略**を選択します — コンパイラはルーターに従ってアダプタまたはポートフォリオを選びます。[SMT ルーティング](/ja/docs/verification/smt-routing)を参照してください。

`verify_strategy` の 13 個の正規戦略は、狭義単調な ν-順序数ラダー上に配置されています（ラダー全体については[段階的検証](/ja/docs/verification/gradual-verification)を参照してください）。リスト形式はフォールバック列を連鎖させます：`@verify([proof, static, runtime])` は最初に `proof` を実行し、失敗すると `static`、続いて `runtime` へとフォールバックします。連鎖は信頼度の高いものから低いものの順に記述します。カーネルは `@verify([runtime, proof])` のような単調性に違反する連鎖を拒否します。

#### 属性の分類 {#attribute-classification}

Verum の属性は、アーキテクチャ上 2 つのクラスに分かれます：

**1. コンパイラ内部の型付き属性** — パーサーによって名前で認識されます。コンパイラパス（TCB、パイプライン、監査ウォーカー、および CLI ドライバー）がコンパイル時にこれらに基づいてディスパッチするため、その意味的形状は `verum_ast::attr::typed::*` に定義されています：

| 属性 | 役割 | ディスパッチ箇所 |
|---|---|---|
| `@verify(strategy)` | 検証ラダーの選択 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | 信頼境界フレームワーク公理 | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | フレームワーク間変換ブリッジ | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | プログラム、証拠、契約の抽出 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | 行為的発効（Actic enactment）注釈 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis 到達可能性マーカー | 監査ウォーカー |
| `@quantity(0 \| 1 \| omega)` | 量的型多重度 | 型チェッカー |
| `@derive(Protocol, ...)` | プロトコル導出 | derive マクロ |
| `@cfg(...)` | 条件付きコンパイル（1アイテム、または `@cfg(...) { ... }` を対象） | 条件付きコンパイルパス |
| `@inline` / `@cold` / `@repr(C)` / など | コード生成およびレイアウトヒント | コード生成 |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) アーキテクチャモジュール形状 | `verum_kernel::arch` および ATS-V コンパイラフェーズ |

**2. メタシステム助言属性** — 汎用的な `identifier(args)` 形式でパースされ、意味的検証は `core/meta/diakrisis_attrs.vr`（および他のメタモジュール）に置かれます。パーサーの拡張は不要であり、ユーザーは独自のメタモジュールで同様の分類器を定義できます：

| 属性 | 役割 | メタ関数 |
|---|---|---|
| `@effect(kind)` | 行為的計算カテゴリマーカー | `parse_effect_attr` |
| `@infinity_category(level)` | 高次圏レベルマーカー | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | 自己維持システム注釈 | `parse_autopoietic` |
| `@ludic_design` | ルディクス設計分類 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | カット除去正規化上限 | `parse_cut_elimination` |

**アーキテクチャ原則：** *型付き属性は、性能や TCB 制約が重要となるコンパイラ内部ディスパッチ専用として予約されます*。コンパイラ内部ディスパッチに関与しない助言マーカーはメタシステムに属します — 文法肥大化ゼロ、ユーザー拡張可能、そして `.vr` ソース内の単一の真実の情報源となります。

#### ATS-V `@arch_module(...)` — アーキテクチャ型システム {#ats-v-archmodule-architectural-type-system}

型付き属性 `@arch_module(...)` は、汎用的な `attribute_args = named_arg_list` 形式でパースされる**名前付き引数**を取ります（新たな文法生成規則は不要です）。各フィールドは正規の Verum 構文を再利用します：列挙型フィールドにはバリアントコンストラクタ、コレクションにはリストリテラル、参照には識別子パスを使用します。

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — 構成的（Constructive）
    cve_closure_V_strategy = certified,          // V — @verify ラダー
    cve_closure_E = AuthenticationServer,        // E — 実行可能エントリポイント
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V フェーズは `@arch_module(...)` の名前付き引数を正規の `Shape` レコードへとパースし、カタログ全体にわたるアーキテクチャ・アンチパターン検査を実行して、機械と人間の双方の消費者に向けた構造化診断情報を出力します。

アーキテクチャ型システム表面の全体については[型としてのアーキテクチャ](../architecture-types/index.md)を、パターンリファレンスについては[アンチパターンカタログ](../architecture-types/anti-patterns/overview.md)を参照してください。

### 2.3 モジュールとインポート {#2-3-modules-and-imports}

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

`cog` は正規のルートモジュール綴りです（`cog.math.Vector`、`public(cog)`）。`crate` は互換性のために同一トークンとして字句解析されます。`public` 可視性を持つ `mount` は、マウントしたアイテムを囲むモジュールの公開サーフェスの一部として再エクスポートします。

### 2.4 型定義 — 統一された `is` 構文 {#2-4-type-definitions-unified-is-syntax}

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

**帰納的型（inductive）**はコンストラクタによって定義され、整礎（well-founded）です — すべての値が有限であるため、それに対する構造的再帰は停止します：

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**余帰納的型（coinductive）**はデストラクタ — すなわちそれに対して行える観測 — によって定義され、その値は無限になり得ます。これは `cofix` 関数が生成するものであり、停止性ではなく生産性（productivity）によって判定されます：

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` は同じ概念をレコード形式で記述する構文として受理され、各フィールドが 1 つの観測となります。字句解析器にとってはキーワードではなく通常の識別子です：

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### レコード、バリアント、および高次帰納的型 {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* 型位置のレコード型は、行多相のための末尾の行拡張を省略可能で受け入れます。
   閉じたレコードは `| r` を省略し、拡張可能なレコードは追加フィールドを行変数に捕捉します。 *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

高次帰納的型（HIT）は、`core/math/hott.vr` で使用されているように、範囲の端点（`= a..b`、高次セルには括弧で囲んだ範囲をネスト）またはパス型注釈のいずれかを用いてパスコンストラクタを宣言します：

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

バリアント名は独自の名前空間（`Type.Variant`）に属するため、文脈依存の語やコンストラクタ名がローカル変数と衝突することはありません。

#### シグマ型（依存対型） {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### プロトコル {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### 篩 {#refinements}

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

### 2.5 関数 {#2-5-functions}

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

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = ジェネレータ *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* 実行時関数の契約：戻り値型から独立した、シグネチャの後に続く一連の節。
   `@ghost` は証明専用で消去される節を示します。 *)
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

**修飾子の順序**は固定されており、文法によって強制されます：`pure → meta(N) → async → cofix → unsafe`。

| 修飾子 | 意味論 |
|---|---|
| `pure` | コンパイラにより検証された純粋計算特性（I/O や外部状態の変更なし） |
| `meta`, `meta(N)` | コンパイル時実行；レベル `N` にステージング |
| `async` | 本体内で `.await` を許可する非同期関数コンテキスト（呼び出しは即時実行され、宣言された結果型を返します。遅延実行には `spawn` または明示的な `Future<Output = T>` 値を使用してください） |
| `cofix` | 余帰納的不動点；本体は `copattern_body` でなければならない |
| `unsafe` | 手動での安全性証明を要する unsafe 操作を許可 |

#### パラメータ {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

安全な同期関数では、名前付き管理参照または管理レシーバーに `@noescape` を適用できます。借用は呼び出し境界で終了します。プロトコルのオーバーライドは、対応するレシーバーまたは引数上のこの要件を継承します。

### 2.6 ジェネリクス {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* コンテキスト多相 *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### 型レベル機能 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 型 {#2-7-types}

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

#### 参照（3階層）、生ポインタ、およびライフタイム {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Tier 0 管理 CBGR（ケイパビリティ付き世代参照）参照（`ThinRef` 16 バイトまたは `FatRef` 32 バイト）。
- `&checked T` / `&checked mut T` — Tier 1 エスケープ検証済み参照（実行時チェック 0 ns）。
- `&unsafe T` / `&unsafe mut T` — Tier 2 未検査参照（0 ns、手動での安全性証明が必要）。
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — FFI およびベアメタルシステムコード向けの生ポインタおよび MMIO ポインタ。
- `lifetime`（`'a`, `'static`）— 互換性と診断のために字句解析・構文解析されますが、その後 **CBGR によって破棄されます**。メモリ安全性は CBGR 世代によって強制されるため、ライフタイム注釈は型チェック上の制約を一切課しません。

#### 関数型 {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2：関数型が自身の型パラメータを量化します *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

`callable_input` 内の名前付きパラメータは、後続のパラメータ型および戻り値型をスコープに含み、依存関数シグネチャをサポートします。

#### 静的・動的プロトコル型 {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` は正規の静的プロトコル型です（アイテムレベルの `implement P for T` に対応し、コンパイル時に単相化されます）。`impl P` は同じ位置で文脈識別子として受け入れられます。`dyn P` は動的ディスパッチを選択します。

#### 依存関数型 (Π) {#dependent-function-types-π}

`Pi` の表層構文が存在しないため、`Pi` 生成規則はありません。`Π` は依存関数型に対するカーネル側の名称であり、プログラム側では依存関数そのものを記述してエラボレーションに委ねます：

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

どちらの形式も同一の `Ty::Pi` ノードへとエラボレートされます。`type X is Pi (n: Int) . T;` は構文エラーとなり、パーサーは `.` で停止します。[依存型](../language/dependent-types.md#the-two-surface-forms-of-π)を参照してください。

#### 宇宙階層 {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` は可述的階層（predicative hierarchy）です。
- `Prop : Type(1)` は命題を分類します。宇宙検査だけでは証明消去（proof erasure）は確立されません。
- `max(u, v)` は双方のレベルオペランドを保持します。`imax` はサポートされていません。
- レベル多相では、ジェネリクス内で `universe u` または `u: Level` を使用します。

[language/universes.md](../language/universes.md) を参照してください。

#### テンソルリテラルおよび標準ライブラリテンソル {#tensor-literals-and-standard-library-tensors}

固定シェイプの CPU テンソルリテラルは `tensor<shape> Element { ... }` 式生成規則（`tensor_literal_expr`、§2.11）を使用します。具体的な各次元の大きさは `let` 束縛および要素ごとの演算を横断して推論・シェイプ検査されます。標準ライブラリの動的シェイプテンソルは `core.math.tensor.Tensor<T>`（`DynTensor<T>` のエイリアス）を使用します：

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

[language/tensor-types.md](../language/tensor-types.md) を参照してください。

#### 型定義上の線形性 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

`type_def` に付与されます（§2.4 を参照）。`linear T` は厳密に 1 回、`affine T` は高々 1 回消費されなければなりません。修飾のない型は無制限です。伝播規則により、線形性はフィールドやバリアントを通じて上位へ伝播します。[language/linearity.md](../language/linearity.md) を参照してください。

#### キュービカル / 依存型 {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* Path<A>(a, b) を実行時値で添字付けされた任意の依存型コンストラクタへと一般化：
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### ケイパビリティ制限付き型 {#capability-restricted-types}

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

部分型規則：ケイパビリティが上位集合であるとき、`T with [A, B, C] <: T with [A, B]` が成り立ちます。

### 2.8 プロトコルと実装 {#2-8-protocols-and-implementations}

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

(* 実装ブロック — 特殊化、デフォルトアイテム、および公理の証明をサポート *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (固有実装) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* 実装対象プロトコルで宣言された名前付き公理を解消します *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* `implement` / `protocol` ブロック内の関連型束縛。
   トップレベル型定義は常に `is` を使用し、関連型束縛のみ `=` を使用します。 *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 コンテキスト {#2-9-contexts}

#### コンテキスト定義 {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### 二重種別コンテキストプロトコル {#dual-kind-context-protocols}

```ebnf
(* 主形式 *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* 代替形式（型定義との完全な対称性） *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

コンテキストプロトコルは、型境界（`T: Logger`、0 ns）と注入可能なコンテキスト（`using [Logger]`、5〜30 ns）の**双方**として使用できます。

#### コンテキスト節（`using [...]` システム — 5 形式） {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // 変換済み
        Logger as primary,                      // エイリアス付き
        Analytics if cfg.analytics_enabled,     // 条件付き
        !Random,                                // 否定 — Random を禁止
    ]
{ ... }
```

#### コンテキストグループと `provide` {#context-groups-provide}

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

provide AppLayer;                                   // レイヤー展開
provide Database = db;                              // 文スコープの束縛
provide Database = db in { fetch_user(id) };        // 明示的ブロックスコープ
provide Db = prod_db, Logger = stderr_log { run() } // マルチ provide ブロック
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

(* 外部宣言は末尾に `...` を置くことができ、`int open(const char *path, int oflag, ...)` のような
   可変長引数 C プロトタイプに対応します。 *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* 境界契約 *)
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

すべての FFI 境界には**型付き契約** — すなわち事前条件、事後条件、メモリ影響注釈、スレッド安全性、エラープロトコル、および所有権移転 — が付与されます。[FFI](/ja/docs/language/ffi) を参照してください。

### 2.11 式 {#2-11-expressions}

演算子の優先順位（上から下へ、結合が最も緩いもの → 最も強いもの）：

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* 右結合 *)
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
                    | '.' , integer_lit          (* タプルインデックス *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* エラー伝播 *)

(* `as` は後置演算子ではありません：前置演算子の方が結合が強いため、
   `-a as Int` は `(-a) as Int` とパースされます。 *)
```

`x |> .method(args)`（`pipe_method_call`）は `x.method(args)` へと脱糖されます。

:::warning{title="連鎖比較は不可"}
`a < b < c` は `(a < b) < c`（左結合）としてパースされ、型エラーになります。
`a < b && b < c` を使用してください。予測可能性のため、文法上 Python 形式の連鎖比較を意図的に拒否しています。
:::

#### 分割代入 {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### 一次式 {#primary-expressions}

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

`using [Log]` は `Log.note(...)` を名前で呼び出し可能にし、`inject Log` は提供されたコンテキストインスタンスを、受け渡しや格納のための値として指し示します。

#### 制御フロー {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let 連鎖 *)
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

#### クロージャ {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 非同期 / 構造化並行性 {#async-structured-concurrency}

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

#### try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### ストリームリテラルと内包表記 {#stream-literals-comprehensions}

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

#### クォート / ステージ付きメタプログラミング {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* エスケープするステージレベルごとに $ を 1 つ *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` は直近の囲むクォート（ステージ `N - 1`）へ展開され、`$$var` はその親（`N - 2`）、`$$$var` は `N - 3`、以下同様に展開されます。

#### 限量子（仕様および証明） {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

型ベース（`x: Int`）、コレクションベース（`x in items`）、および組み合わせ（`x: Int in 0..100 where x > 0`）の 3 形式がサポートされています。

#### `typeof` とパターンテスト {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* 実行時型情報 *)

(* `is` は comparison_expr（§2.11）の選択肢の 1 つであり、比較演算子の優先順位で結合し、
   右辺にパターンを取ります。 *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 パターン {#2-12-patterns}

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

#### アクティブパターン（F# スタイル） {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* 全域、パラメータなし *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* 部分、パラメータなし *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* パラメータ付き *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

全域パターンは `Bool` を返し、部分パターンは抽出のために `Maybe<T>` を返します。

### 2.13 文 {#2-13-statements}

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

### 2.14 定数と静的変数 {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 メタプログラミング {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* マクロ呼び出し — @ 接頭辞のみ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* 組み込みコンパイル時関数 *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

`@` 接頭辞のパース優先順位（パーサーによって解決されます）：
1. `@name item …` → `attribute_item`
2. `@builtin`（`builtin ∈ meta_function_name` の場合） → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. 単独の `@name` → `at_literal`

コンパイル時 `@name(...)` 関数の完全なレジストリについては、[メタ関数](/ja/docs/reference/meta-functions)を参照してください。

### 2.16 型プロパティ（コンパイル時イントロスペクション） {#2-16-type-properties-compile-time-introspection}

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

型プロパティは、宣言されたレイアウトと同一性を扱う正規の表層構文です。

### 2.17 組み込み関数（`!` 接尾辞なし） {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

これらはマクロではなく**関数**です。`!` 接尾辞マクロは使わず、通常の関数呼び出し構文で `print(f"x = {x}")` のように記述します。
[組み込み関数](/ja/docs/reference/builtins)を参照してください。

### 2.18 形式証明と検証 {#2-18-formal-proofs-and-verification}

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

(* 証明の末尾は波括弧で囲むか、むき出しの `proof ...`、あるいは本体なしの `;` とすることができます。
   波括弧付きの証明本体では双方の括弧が必須です（`}` の欠落は E029）。 *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* 公理はモジュールスコープまたはプロトコル本体内に記述でき、プロトコル内の場合は
   各 `implement` 箇所で `proof_clause` を通じて解消すべき証明義務となります（§2.8）。 *)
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

(* 構造化ステップでは、グループ化されていないセミコロンが正当化を終端します；
   中間のステップにはカンマ、または丸括弧／波括弧で囲んだタクティク列を使用してください。 *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* タクティク式とコンビネータ — 検証 → タクティク DSL を参照 *)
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

(* 計算的証明連鎖 *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

計算的証明連鎖を用いた定理の例：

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

## レイヤー 3 — エラー回復 {#layer-3-error-recovery}

パーサーの回復戦略は文法内に組み込まれており、実装間でツールが一貫して振る舞うようになっています。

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

回復ポイント：`;`、`}`、`{`、`fn`、`type`、`implement`、`module`、`mount`。パーサーはいずれかに到達するまでトークンをスキップして再開し、エラーの連鎖的発生を防ぐため回復ごとに 1 件の診断のみを出力します。

---

## 相互参照 {#cross-references}

| 詳しく読みたい項目 | 参照先 |
|---|---|
| これらの生成規則の分かりやすい解説 | [言語 → 構文](/ja/docs/language/syntax) |
| 型システムの概要 | [言語 → 型](/ja/docs/language/types), [篩型](/ja/docs/language/refinement-types), [依存型](/ja/docs/language/dependent-types) |
| パターンの詳細 | [言語 → パターン](/ja/docs/language/patterns) |
| 関数・契約 | [言語 → 関数](/ja/docs/language/functions) |
| 参照、CBGR（ケイパビリティ付き世代参照） | [言語 → 参照](/ja/docs/language/references), [CBGR](/ja/docs/language/cbgr) |
| コンテキストシステムの意味論 | [言語 → コンテキストシステム](/ja/docs/language/context-system) |
| 非同期 / nursery / select | [言語 → 非同期](/ja/docs/language/async-concurrency) |
| マクロ / クォートシステム | [言語 → メタプログラミング](/ja/docs/language/meta/overview) |
| FFI 境界契約 | [言語 → FFI](/ja/docs/language/ffi) |
| 証明 DSL の意味論 | [検証 → 証明](/ja/docs/verification/proofs) |
| 演算子優先順位表 | [リファレンス → 演算子](/ja/docs/reference/operators) |
| キーワード全索引 | [リファレンス → キーワード](/ja/docs/reference/keywords) |
| 属性の意味論 | [リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry) |

## ツール {#tooling}

任意の `.vr` ソースファイルを、実際のパーサーおよび型チェッカーに対して `verum check` で検証できます：

```bash
verum check path/to/file.vr
```

構文エラーは正確なトークン範囲（span）と期待される文法要素を報告します。機械可読な完全版文法ソースを直接確認するには、コンパイラリポジトリ内の `grammar/verum.ebnf` を開いてください。
