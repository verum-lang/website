---
sidebar_position: 1
title: 文法（EBNF）
description: "Verum の字句文法および構文文法の完全な定義 — 権威ある公式仕様。"
locale: "ja"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/ja/docs/reference/grammar-ebnf"
---

# 文法 — EBNF {#grammar-ebnf}

このページは Verum の具象構文に関する権威ある仕様です。完全な EBNF は 2,500 行弱（バージョン **3.0**）に及び、プロジェクト内のすべてのパーサ、IDE 統合、および証明ツールはこれに適合する必要があります。

:::info{title="ステータス"}
バージョン 3.0 — プロダクションレディ · 形式仕様。
すべてのパーサ、IDE ツール、および証明ツールはこの文法に適合**しなければなりません**。
:::

## 表記規則 {#reading-conventions}

この文法では、以下のメタ記号を用いた **ISO スタイルの EBNF** を使用します。

| 記法 | 意味 |
|---|---|
| `=` | 規則定義 |
| `,` | 連結 |
| `\|` | 選択 |
| `[...]` | 省略可能（0回または1回） |
| `{...}` | 繰り返し（0回以上） |
| `(...)` | グループ化 |
| `'literal'` または `"literal"` | 終端記号 |
| `..` | 文字範囲（例: `'a'..'z'`） |
| `(* ... *)` | ソース内のコメント |
| `epsilon` | 空生成規則 |

規則名は **`snake_case`** です。終端記号は引用符で囲みます。

## 文法に組み込まれた設計原則 {#design-principles-encoded-in-the-grammar}

すべての生成規則は意図的な言語設計上の決定を反映しています。全体を貫く6つの原則は次のとおりです。

1. **予約キーワードは厳密に3語のみ** — `let`、`fn`、`is`。その他はすべて文脈依存です。
2. **統一された型定義** — `type T is …` により、レコード、バリアント、プロトコル、シグマ型、エイリアス、存在型をすべてカバーします。
3. **明示的なコンテキストシステム** — 関数が依存するコンテキストに対して `using [...]` の記述が必須です。
4. **3階層の参照** — `&T`、`&checked T`、`&unsafe T`。
5. **`!` 接尾辞マクロの廃止** — すべてのコンパイル時構文には `@` を使用します。
6. **`is` 演算子による `matches!()` の置き換え** — 式の中でパターンを第一級として扱えます。

---

## 第1層 — 字句文法 {#layer-1-lexical-grammar}

### 1.1 空白文字とコメント {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

ブロックコメントはネスト**しません**（レキサを単純に保つための意図的な設計です）。
ドキュメントコメントは表層構文の糖衣構文です（`///` → `@doc("…")`）。

### 1.2 識別子 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` と `digit` は ASCII に加えて Unicode（`unicode_letter`、`unicode_digit`）を受け入れます — Verum のソースコードは完全に Unicode 対応です。型パラメータ名は慣例としてアッパーキャメルケース（UpperCamelCase）にします。

### 1.3 キーワード {#1-3-keywords}

#### 予約語（3語） {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

これらはいかなる状況下でも識別子として使用*できません*。

#### 文脈依存キーワード（約60語） {#contextual-60}

EBNF ソースと同様にグループ化されています。

| グループ | キーワード |
|---|---|
| **基本** | `type`, `where`, `using` |
| **制御フロー** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **非同期 / 並行性** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **修飾子** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **モジュールシステム** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **その他** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **証明 DSL** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **AST 整合用** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` は文法のキーワードリストには含まれません — `fn default()` や `T.default()` を引き続きパースできるよう、`impl_item` 内で文脈依存識別子として扱われます。

### 1.4 リテラル {#1-4-literals}

#### 1.4.1 数値リテラル {#1-4-1-numeric}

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

数字列の内部であればどこでもアンダースコアを使用できます（`1_000_000`）。接尾辞の前にアンダースコアを置く必要はありません（`42i32`）。

#### 1.4.2 テキストリテラル {#1-4-2-text}

Verum には**2種類のテキストリテラル形式**があります（意図的に最小限に抑えられています）。

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

三重引用符は**常に生（raw）かつ複数行対応**です。`"""` をリテラルとして埋め込むには、4つの引用符（`"""" ... """"`）を使用します。Rust 風の `r#"…"#` は**意図的に廃止**されました。

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 フォーマット文字列（補間） {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

任意の式を埋め込むことができます: `f"x = {x}, y = {y + 1:.3}"`。

#### 1.4.4 タグ付きリテラル {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

フォーマットタグにより、カテゴリ別の**コンパイル時コンテンツ検証**が可能になります。

| カテゴリ | タグ |
|---|---|
| データ交換 | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| クエリ言語 | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| パターンマッチング | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| 識別子 | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| 時間・日付 | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| ネットワーク | `ip`, `cidr`, `mac`, `host` |
| バージョン管理 / エンコーディング | `ver`, `semver`, `b64`, `hex`, `pct` |
| 構造化データ | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| コード / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| 科学技術 | `chem`, `music`, `geo` |
| カスタム | 任意の `identifier` |

`json#"…"`、`sql#"""…"""`、`rx#"…"`、`url#"…"` — パーサはタグに対応するバリデータへディスパッチし、コンパイル時に対応するセマンティック型（`JsonValue`、`SqlQuery`、`Regex`、`Url` …）を構築します。不正な内容は実行時例外ではなく**コンパイルエラー**になります。

#### 1.4.5 複合リテラルと文脈適応リテラル {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token       = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 真偽値リテラル {#1-4-6-boolean}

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
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` と `<->` は仕様記述用の結合子です。`requires` および `ensures` の中では受理されますが、通常の式において `a implies b` を書くと拒否されます — チェッカはその演算子にプロトコル実装が必要であると報告しますが、`core/` 内のどの型もそれを提供していません。実行時の含意には `!a || b` と記述してください。

```verum
fn f(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

完全な優先順位については、[演算子](/ja/docs/reference/operators)を参照してください。

### 1.6 区切り記号 {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## 第2層 — 構文文法 {#layer-2-syntactic-grammar}

### 2.1 プログラムと項目 {#2-1-programs-and-items}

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

**レイヤ（layer）**は `provide` バインディングの名前付きグループであり、`+` で合成できます。

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

合成形式はレイヤを左から右へ受け取ります。初期化順序は提供されるコンテキスト間の依存関係から導出されるため、記述順がそのまま実行順になるわけではありません。

### 2.2 可視性と属性 {#2-2-visibility-and-attributes}

```ebnf
visibility      = ( 'public' | 'pub' ) , [ visibility_restriction ]
                | 'internal' | 'protected' | 'private' | epsilon ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute   = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` は特定のソルバではなく**セマンティック戦略**を選択します — コンパイラはルータに従ってアダプタまたはポートフォリオを選択します。[SMT ルーティング](/ja/docs/verification/smt-routing)を参照してください。

受理される14種類の戦略は、厳密に単調な ν-順序数ラダー上に配置されています（ラダー全体については[段階的検証](/ja/docs/verification/gradual-verification)を参照してください）。リスト形式ではフォールバック列を連鎖させます。`@verify([proof, static, runtime])` はまず `proof` を実行し、失敗した場合に `static`、次に `runtime` へとフォールバックします。連鎖は左から最も信頼度の高い順に記述します。カーネルは `@verify([runtime, proof])` のような単調性に違反する連鎖を拒否します。`assume` はラダー外の脱出ハッチ（escape hatch）であり、連鎖内で使用すると残りの連鎖に対する検証が無効化され、`verum audit --assumptions` によって監査追跡されます。

#### 属性の分類（アーキテクチャ再編） {#attribute-classification-the-architecture-rework}

Verum の属性は、アーキテクチャ上次の2つのクラスに分かれます。

**1. コンパイラ内部の型付き属性** — パーサによって名前で認識され、その意味的形状は `verum_ast::attr::typed::*` に定義されています。Rust パス（TCB / パイプライン / 監査ウォーカー / CLI ドライバ）がコンパイル時にこれらに基づいてディスパッチするためです。

| 属性 | 仕様 | ディスパッチ箇所 |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | audit walker |
| `@quantity(0 \| 1 \| omega)` | §7.6 | type checker |
| `@derive(Trait, ...)` | §8.7 | derive macros |
| `@cfg(...)` | §3.2 | conditional compilation |
| `@inline` / `@cold` / `@repr(C)` / 等 | misc | code generation hints |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + ATS-V phase 6.5 |

**2. メタシステム助言属性** — 汎用的な `identifier(args)` 形式でパースされ、意味検証は `core/meta/diakrisis_attrs.vr`（および他のメタモジュール）で行われます。パーサの拡張は不要で、ユーザー自身のメタモジュールで同様の分類器を定義することもできます。

| 属性 | 仕様 | メタ関数 |
|---|---|---|
| `@effect(kind)` | Part B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Part B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Part B §5 | `parse_autopoietic` |
| `@ludic_design` | Part B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Part B §10 | `parse_cut_elimination` |

**アーキテクチャ原則 (V8.1 META1)**: *型付き属性は、パフォーマンスや TCB 制約が重要となるコンパイラ内部ディスパッチのために予約されています*。コンパイル時ディスパッチに関与しない助言的マーカーはすべて、メタシステムを通じて表現する方が優れています — 文法の肥大化がなく、ユーザーによる拡張が可能で、単一真実源（single source of truth：定義 + 検証 + doc コメント + 仕様引用がすべて1つの `.vr` ファイルに収まる）を実現できます。

#### ATS-V `@arch_module(...)` — ATS-V アーキテクチャ型システム {#ats-v-archmodule-ats-v-architectural-type-system}

型付き属性 `@arch_module(...)`（ATS-V 仕様 §8 準拠）は、汎用的な `attribute_args = named_arg_list` 形式でパースされる**名前付き引数**を取ります（新しい文法生成規則は不要です）。すべてのフィールドは正規の Verum 構文を再利用します：列挙型のフィールドにはバリアントコンストラクタ、コレクションにはリストリテラル、参照には識別子パスを使用します。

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

ATS-V フェーズ（コンパイラパイプライン内のアーキテクチャ型検査フェーズ）は、`@arch_module(...)` の名前付き引数を正規の `Shape` レコード（カーネル側の `Shape` 型のミラー）にパースし、40パターンのカタログ（AP-001..AP-040）全体にわたってアンチパターン検査を実行し、機械可読かつ人間可読な二重対象設計のもとで安定した RFC エラーコード付きの構造化診断を出力します。

アーキテクチャ型システムの全容については [Architecture-as-Types](../architecture-types/index.md) を、40パターンのリファレンスについては[アンチパターンカタログ](../architecture-types/anti-patterns/overview.md)を参照してください。

### 2.3 モジュールとインポート {#2-3-modules-and-imports}

```ebnf
mount_stmt       = visibility , ( 'mount' | 'link' ) , mount_tree
                 , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment    = identifier | 'self' | 'super' | 'cog' | crate_alias ;
```

### 2.4 型定義 — 統一 `is` 構文 {#2-4-type-definitions-unified-is-syntax}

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

**帰納的（inductive）**型はそのコンストラクタによって定義され、整礎（well-founded）です — すべての値は有限であるため、その上の再帰は必ず停止します。

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**余帰納的（coinductive）**型はそのデストラクタ（それに対して行える観測）によって定義され、その値は無限になり得ます。これは `cofix` 関数が生成するものであり、停止性ではなく生産性（productivity）によって判定されます。

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` は同じ概念をレコード形式で記述するための表記であり、各フィールドが1つの観測を表します。レキサにとってはキーワードではなく通常の識別子です。

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### レコード型 {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* 型式としてのレコード型は、行多相（T1-E）のための省略可能な末尾の
   行拡張を受け入れます。閉じたレコードは拡張を省略し、拡張可能な
   レコードは追加フィールドを行変数に捕捉します。意味論、
   `lacks` 述語、スプラット構文については language/row-polymorphism.md を参照してください。 *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* 範囲形式 *)
type Interval is Zero | One   | Seg()  = Zero..One;

// 型注釈形式 — `core/math/hott.vr` 全体で使われる `Path<C>(a, b)` の
// 表層構文を反映しています。
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

バリアント名は独自の名前空間（`Type.Variant`）に属するため、`loop`、`merid`、`trunc_path`、`push` などの予約済みキーワードも有効なコンストラクタ識別子として使用できます。

#### シグマ型（依存ペア型） {#sigma-dependent-pair-types}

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

#### 篩型 {#refinements}

```ebnf
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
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

(* 実行時関数契約: シグネチャの後ろに続く句の列であり、戻り値型とは
   独立しています — 標準ライブラリでは通常の `public fn` で裸の
   `requires`/`ensures` が広く使われています。以前ここに記載されていた
   `ensures_clause = 'where' , …` 形式は糖衣構文バリアントであり、正規文法では
   `where_ensures_clause` に改名されています。いずれの句にも `@ghost` を前置できます（証明専用、実行時消去）。 *)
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

**修飾子の順序**は固定されており、文法によって強制されます: `pure → meta(N) → async → cofix → unsafe`。

| 修飾子 | 効果 |
|---|---|
| `pure` | コンパイラにより副作用なしと検証される |
| `meta`, `meta(N)` | コンパイル時実行。レベル N にステージング |
| `async` | `Future<T>` を返す |
| `cofix` | 余帰納的不動点。本体は `copattern_body` でなければならない |
| `unsafe` | 安全性保証をバイパスする |

#### パラメータ {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

安全な同期関数では、名前付きマネージド参照またはマネージドレシーバに `@noescape` を適用できます。借用は呼び出し境界で終了します。プロトコルオーバーライドは、対応するレシーバまたは引数に対するその要件を継承します。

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
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* コンテキスト多相 *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### 型レベル機能 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7: 型位置における型レベルリテラルおよびメタ算術 *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 型 {#2-7-types}

```ebnf
type_expr  = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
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
never_type     = '!' ;
unknown_type   = 'unknown' ;
```

#### 参照（3階層モデル） {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### 関数型 {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: 関数型が自身の型パラメータを量化します *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### 依存関数型（Π） {#dependent-function-types-π}

`Pi` という表層構文が存在しないため、`Pi` 生成規則はありません。`Π` は依存関数型に対するカーネル内部の名前であり、プログラムでは依存関数そのものを記述してエラボレーションに委ねます。

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

どちらの形式も同じ `Ty::Pi` ノードへとエラボレートされます。`type X is Pi (n: Int) . T;` はパースエラーになります — パーサは `.` で停止します。[依存型](../language/dependent-types.md#the-two-surface-forms-of-π)を参照してください。

#### 宇宙階層 {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` は非可述（predicative）な階層です。
- `Prop : Type(1)` は命題を分類します。宇宙検査だけでは証明消去（proof erasure）は確立されません。
- `max(u, v)` は両方のレベルオペランドを保持します。`imax` はサポートされていません。
- レベル多相には、ジェネリクス内で `universe u` または `u: Level` を使用します。

[language/universes.md](../language/universes.md) を参照してください。

#### テンソル型（シェイプ型付き配列） {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params: カンマ区切りのコンパイル時次元。各次元は整数リテラル、
   カインド Nat の束縛識別子、またはメタ算術式です。
   同等のジェネリック形式: Tensor<T, [d1, d2, ...]>. *)
```

同等の2つの形式があります。

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

内部表現は単一の `Type::Tensor { element, shape, strides }` です。reshape / matmul / broadcast のシェイプ検証は `tensor_shape_checker` によって実行されます。[language/tensor-types.md](../language/tensor-types.md) を参照してください。

#### 型定義における線形性 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

`type_def`（§2.4 参照）に付与されます。`linear T` は厳密に1回消費されなければならず、`affine T` は高々1回消費されます。修飾のない型は無制限（unrestricted）です。伝播規則により線形性はフィールドやバリアントを通じて上位へ伝播します。[language/linearity.md](../language/linearity.md) を参照してください。

#### キュービカル型・依存型 {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* Path<A>(a,b) を実行時値で添字付けられた任意の
                        依存型コンストラクタへと一般化します:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### ケイパビリティ制限付き型 {#capability-restricted-types}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_name = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                | identifier ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

部分型規則: ケイパビリティが上位集合である場合、`T with [A, B, C] <: T with [A, B]` が成り立ちます。

### 2.8 プロトコルと実装 {#2-8-protocols-and-implementations}

```ebnf
protocol_item   = protocol_function
                | protocol_type
                | protocol_const
                | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type     = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , [ where_clause ] , [ default_type ] , ';' ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* 実装ブロック — 特殊化とデフォルト項目をサポート *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T（固有実装） *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* `implement` / `protocol` ブロック内の関連型バインディング。                   *)
(* トップレベルの `type_def`（§2.4）とは異なり — 関連型バインディングのみが      *)
(* `=` を使用します。トップレベルの型定義は常に `is` を使用します。              *)
(*                                                                            *)
(* 例:                                                                        *)
(*   implement Iterator for Range {                                           *)
(*       type Item = Int;            (* この生成規則 *)                       *)
(*       fn next(&mut self) -> ... { ... }                                    *)
(*   }                                                                        *)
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
(* 基本形式 *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* 代替形式（型定義との完全な対称性） *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

コンテキストプロトコルは、型境界（`T: Logger`、0 ns）としても、注入可能なコンテキスト（`using [Logger]`、5–30 ns）としても**両方**で使用できます。

#### コンテキスト句（`using [...]` システム — 5形式） {#context-clauses-the-using-system-5-forms}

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

provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

```verum
using Pure = [!IO, !State<_>, !Random];
provide Database = db in { fetch_user(id) };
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

(* 外部（FOREIGN）宣言は `...` で終えることができ、記述対象の C プロトタイプ
   — `int open(const char *path, int oflag, ...)` — を反映します。外部宣言のみに
   限られます: Verum の関数本体は末尾を読み取る手段を持たず、可変長引数を渡す
   呼び出しは拒否されます。 *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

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

すべての FFI 境界には**型付き契約**（事前条件、事後条件、メモリ効果注釈、スレッド安全性、エラープロトコル、所有権移動）が付随します。[FFI](/ja/docs/language/ffi) を参照してください。

### 2.11 式 {#2-11-expressions}

優先順位の階層を上から下（結合が最も弱い → 最も強い）に示します。

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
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
                    | '.' , integer_lit          (* タプル添字 *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* エラー伝播 *)

(* `as` は後置演算子ではありません: 前置演算子の方が結合が強いため、   *)
(* `-a as Int` は `(-a) as Int` となります。§2.10 の cast_expr を参照。  *)
```

:::warning{title="連鎖比較は不可"}
`a < b < c` は `(a < b) < c`（左結合）としてパースされるため、型エラーになります。
`a < b && b < c` を使用してください。予測可能性を保つため、この文法では Python スタイルの連鎖比較を意図的に拒否しています。
:::

#### 分割代入 {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### 基本式 {#primary-expressions}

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

inject_expr     = 'inject' , path ;
```

`using [Log]` により `Log.note(..)` を名前で呼び出せるようになり、`inject Log` はそのインスタンス（INSTANCE）を直接参照して受け渡しや保存を行えるようにします。

#### 制御フロー {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let 連鎖（RFC 2497 セマンティクス） *)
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
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 非同期処理・構造化並行性 {#async-structured-concurrency}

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
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### クォート・多段階メタプログラミング {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* エスケープするステージレベルごとに $ を1つ指定 *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` は直近の外側クォート（ステージ N−1）へスプライスし、`$$var` はその親（N−2）へ、`$$$var` は N−3 へ、というように展開されます。

#### 量化子（仕様と証明） {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

型ベース、コレクションベース、および複合形式の3形式がサポートされています。

#### `typeof` とパターンテスト {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* 実行時型情報 *)

(* `is` は comparison_expr（§2.10）の選択肢の1つです: `==` や `<` と *)
(* 同様に結合し、右辺にパターン（PATTERN）を取ります。                *)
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
range_pattern   = range_bound , range_op , [ range_bound ]
                | range_op , range_bound ;
```

#### アクティブパターン（F# スタイル） {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* 全域、パラメータなし *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* 部分、パラメータなし *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* パラメータあり *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

全域（total）パターンは `Bool` を返し、部分（partial）パターンは値抽出のために `Maybe<T>` を返します。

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

`@` 接頭辞のパース優先順位（パーサによって解決されます）:
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin`（ここで `builtin ∈ {const, cfg, file, …}`） → **meta_function**
4. 裸の `@name` → **at_literal**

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

型プロパティは、宣言されたレイアウトと同一性を取得するための正規の表層構文です。

### 2.17 組み込み関数（`!` 接尾辞なし） {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

これらはマクロではなく**関数**です。`print(f"x = {x}")` — 決して `print!()` ではありません。

### 2.18 形式証明と検証（EBNF の Section 2.19） {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma は1つの表層構文を共有します: 古い固定順序の生成規則は
   パーサや標準ライブラリが使用する構文の一部しかカバーしていませんでした。
   [ generics ] — 山括弧形式である点に注意してください。以前の角括弧なしの
   [ generic_params ] 記述は仕様上の欠陥でした。 *)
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

(* 定理の証明には2つの形式があり、どちらも使用されています — ツリー内の
   実測値: 波括弧で囲まれた本体が 381 件、なしが 38 件。両方の波括弧が
   必須であり、閉じ波括弧の欠落は E029 となります。 *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

axiom_decl     = 'axiom'     , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

(* 公理はプロトコル本体内にも出現できます（T1-R） — それらはすべての
   `implement` 箇所で証明義務となり、プロトコルのモデル論的意味論を実現します:
   すべての公理が具象演算上で成り立つとき、かつそのときに限り、実装はその理論の
   モデルとなります。 *)
corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;
tactic_decl    = 'tactic'    , identifier , [ generics ]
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
proof_justification = 'by' , ( tactic_expr | identifier ) ;

(* タクティクコンビネータ — 検証 → タクティク DSL を参照 *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` はブロック形式と Lean スタイルのリスト形式の両方をサポート *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* 計算的連鎖証明（Calculational chains） *)
calc_chain =
    'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step =
    calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

| | |
|---|---|
| `theorem sum_first_n(n: Int { self >= 0 })` |  |
| `-> sum(0..=n) == n * (n+1) / 2` |  |
| `{` |  |
| `proof by induction n {` |  |
| `case 0 => qed` |  |
| `case k + 1 => calc {` |  |
| `sum(0..=k+1)` |  |
| `== { by unfold sum }` |  |
| `sum(0..=k) + (k+1)` |  |
| `== { by ih }` |  |
| `k*(k+1)/2 + (k+1)` |  |
| `== { by ring }` |  |
| `(k+1)*(k+2)/2` |  |
| `}` |  |
| `}` |  |
| `}` |  |

---

## 第3層 — エラー回復 {#layer-3-error-recovery}

パーサの回復戦略は文法に組み込まれており、実装間でツールが一貫して動作するようになっています。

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

回復ポイント: `;`、`}`、`{`、`fn`、`type`、`implement`、`module`、`mount`。パーサはいずれかに到達するまでトークンをスキップして再開し、1回の回復につき1つの診断のみを出力します（カスケードエラーは発生しません）。

---

## 相互参照 {#cross-references}

| 詳しく知りたいトピック… | 参照先 |
|---|---|
| これらの生成規則の分かりやすい解説 | [言語 → 構文](/ja/docs/language/syntax) |
| 型システムの表層構文 | [言語 → 型](/ja/docs/language/types)、[篩型](/ja/docs/language/refinement-types)、[依存型](/ja/docs/language/dependent-types) |
| パターンの詳細 | [言語 → パターン](/ja/docs/language/patterns) |
| 関数・契約 | [言語 → 関数](/ja/docs/language/functions) |
| 参照・CBGR（ケイパビリティ付き世代参照） | [言語 → 参照](/ja/docs/language/references)、[CBGR](/ja/docs/language/cbgr) |
| コンテキストシステムの意味論 | [言語 → コンテキストシステム](/ja/docs/language/context-system) |
| 非同期 / nursery / select | [言語 → 非同期処理](/ja/docs/language/async-concurrency) |
| マクロ / クォートシステム | [言語 → メタプログラミング](/ja/docs/language/meta/overview) |
| FFI 境界契約 | [言語 → FFI](/ja/docs/language/ffi) |
| 証明 DSL の意味論 | [検証 → 証明](/ja/docs/verification/proofs) |
| 演算子の優先順位表 | [リファレンス → 演算子](/ja/docs/reference/operators) |
| 全キーワード索引 | [リファレンス → キーワード](/ja/docs/reference/keywords) |
| 属性の意味論 | [リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry) |

## ツール {#tooling}

```bash
verum grammar dump            # 存在しません — 下の注記を参照
verum grammar search <rule>   # 存在しません — 下の注記を参照
verum grammar validate FILE   # 存在しません — 下の注記を参照
verum disasm --show-tokens    # 存在しません — 下の注記を参照
```

:::warning{title="これら4つのコマンドはいずれも存在しません"}
コマンドは次の方法で確認できます。

```
$ verum grammar          # 存在しません
error: unrecognized subcommand 'grammar'
$ verum disasm           # 存在しません
error: unrecognized subcommand 'disasm'
verum --help    ->  どちらの名前も表示されません
```

現在、ファイルを文法に対してチェックするには `verum check FILE` を使用してください — パースと型検査を実行し、構文エラーがあれば期待された生成規則とともに報告します。文法そのものを読むには `grammar/verum.ebnf` を参照してください。これがプロジェクトの宣言された単一真実源であり、計測によってパーサと常に同期が保たれています。
:::

## バージョン {#version}

このページは文法バージョン **3.0** — 2,423 行の EBNF を反映しています。
今後の改訂はブログで発表され、ここから相互リンクされます。
