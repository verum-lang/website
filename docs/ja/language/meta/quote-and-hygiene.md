---
sidebar_position: 4
title: "Quote、スプライス、および衛生性"
description: "quote { ... } テンプレート言語、スプライス形式、QuoteBuilder、および sets-of-scopes 衛生性。"
locale: "ja"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/ja/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`、スプライス、および衛生性 {#quote-splicing-and-hygiene}

Verum はコンパイル時にコードを構築するための 2 つの方法を提供します：宣言的な `quote { ... }` テンプレート（`meta fn` 本体内での主要な形式）と、命令的な `QuoteBuilder` / `TokenStream` API（[トークンストリームの構築](#building-token-streams)および[トークンストリーム API](./token-api)で説明）です。

このページでは、クォート、`grammar/verum.ebnf` に定義されたすべてのスプライス演算子、および意図しない名前捕捉を防ぐ **sets-of-scopes 衛生性モデル**について解説します。

## クイックスタート {#quick-start}

コンパイル時の `@const` 計算とあわせて、`@stringify(...)` により識別子のトークン表記をコンパイル時に取得します：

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

## `quote { ... }` — トークンストリーム式 {#quote-a-token-stream-expression}

`quote { tokens }` は、波括弧内のバランスの取れたトークンツリーを含む `TokenStream` へと評価されます。クォートされたトークンはクォート時にバランスの取れたトークンツリーとして構文検査され、展開された後でスプライス先の箇所にて型検査されます：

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

### マルチトークン quote {#multi-token-quotes}

quote は、ターゲットのスプライス箇所で有効な任意の文法単位を生成できます：

- **式 quote**：`quote { x + 1 }`
- **文 quote**：`quote { let y = f(); }`
- **アイテム quote**：`quote { public fn g(x: Int) -> Int { x * 2 } }`
- **ブロック quote**：`quote { { let a = 1; a + 1 } }`

不正な quote 構文やスプライス形式の不一致があると、`M400`（`InvalidQuoteSyntax`）、`M401`（`UnquoteOutsideQuote`）、`M407`（`InvalidTokenTree`）、または `M409`（`RepetitionMismatch`）が出力されます。

## スプライス形式 {#splice-forms}

文法（`grammar/verum.ebnf` `quote_expr`）は、`quote { ... }` 内に 5 つのスプライス構文を定義しています：

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — 式スプライス {#expr-expression-splice}

コンパイル時に `expr` を評価し、結果のトークンを囲んでいる quote 内へスプライスします。`TokenStream`、`Token`、リテラル、または `ToTokens` を実装する値を受け入れます：

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // リテラル 42 をスプライスする
}
```

コンパイラ提供の 4 種類の AST ハンドル（`MetaExpr`、`core.meta.contexts.Type`、`Item`、および `Pattern`、加えて `TokenStream`）が `ToTokens` を実装しています（`Statement` と `MetaBlock` は `ToTokens` を実装していません）。`to_tokens()` を呼び出すとトークンの順序とソーススパンが保持されます（注意：裸の `Type` は宇宙（universe）を指すため、型構文ハンドルは `core.meta.contexts.Type` と綴ってください）：

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — 識別子の省略記法 {#var-identifier-shorthand}

単一の変数束縛をスプライスする際の `${var}` の省略記法です：

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

複合式、フィールドアクセス、またはメソッド呼び出しをスプライスする場合は常に `${expr}` を使用してください。

### `$[for pattern in iter { ... }]` — 反復 {#for-pattern-in-iter-repetition}

裸の識別子に束縛されたコンパイル時リストにわたってクォートされたテンプレートを反復します（`iter` は `fields.iter()` のようなメソッド呼び出しではなく識別子でなければならず、`{ ... }` 本体はステージ 1 の文ではなく生のクォートされたトークンツリーとして展開されます）：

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

反復されるストリーム間に明示的な区切り文字（引数リスト内のカンマなど）が必要な場合は、`List<TokenStream>` を構築して `core.meta.quote.join_with(streams, sep)` で結合してください。

### 条件付き生成 {#conditional-emission}

`quote` は独立した `$[if ...]` 構文を導入しません。通常の Verum の `if` 式で条件付きフラグメントを計算し、結果の `TokenStream` をスプライスしてください：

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

### `$$var`、`$(stage N){ expr }`、および `lift(expr)` — マルチステージスプライス {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` は明示的な下位ステージ `M` を対象とします（常に囲んでいるステージより厳密に小さくなります — たとえば `meta(2) fn` 内の `quote(1) { ... }`、`meta(3) fn` 内の `quote(2) { ... }`）。ネストされた quote の内部では：

- `$var` は直接囲んでいる quote（ステージ `N - 1`）へスプライスします。
- `$$var` は外側の quote 境界を 1 つ越えます（ステージ `N - 2`）。`$$$var` は 2 つ越え、以下同様に続きます。
- `$(stage N){ expr }` はステージ `N` で `expr` を明示的に評価します。
- `lift(expr)` は現在のステージでコンパイル時の値をトークンへ持ち上げます。

完全な例とステージ算術については[マルチステージクォーティング](./staging)を参照してください。

## トークンストリームの構築 {#building-token-streams}

`core.meta.quote.QuoteBuilder` はトークンストリームをプログラム的に構築します。名前には `ident` を、また `core.meta.token.Keyword` で表現されるソース綴りには `keyword` を使用します。綴りは大文字・小文字を区別し、`"fn"`、`"Some"`、および `"mount"` は異なるキーワードトークンを生成します。`Keyword.from_name(&name)` は認識されない綴りに対して `Maybe.None` を返します。認識されない綴りを直接 `QuoteBuilder.keyword` に渡すとパニックします。

`new_spanned(span)` および `with_span(span)` は、新しく出力されるリーフおよびグループ区切り文字の `MetaSpan` を設定します。`splice(stream)` は渡されたツリーと元のスパンを保持します。`operator("->")` は、最初のトークンに `Spacing.Joint`、2番目のトークンに `Spacing.Alone` を設定した 2 つの句読点トークンを出力します。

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

`core.meta.quote.join_with(streams, separator)` は、グループ境界を保持したまま隣接するストリームの間に区切り文字のコピーを挿入します。空リストに対しては `TokenStream.empty()` を返し、要素が 1 つの場合は元のトークンをそのまま保持します。

コンパイル時には、`QuoteBuilder.interpolate` は `T: ToTokens` を `to_tokens()` 経由で変換し、結果のストリームをスプライスします。`QuoteBuilder.join` は同じ境界を持つ `List<T>` を受け取り、要素間に区切り記号トークンを出力します。どちらのメソッドも `AstAccess` コンテキストを必要とします。

## 衛生性モデル {#the-hygiene-model}

Verum は **sets-of-scopes 衛生性**（`crates/verum_compiler/src/hygiene/`）を実装しています。すべての識別子は不透明なスコープマークの集合（`ScopeSet` / `SyntaxContext`）を持ちます。名前解決は、そのスコープ集合が参照側のスコープ集合の部分集合となる束縛のうち、最も具体的な一致を選択します。

### マークによる意図しない捕捉の防止 {#marks-prevent-accidental-capture}

quote の展開ごとに新しいマークが発行されます。quote 内で導入された束縛はそのマークを保持するため、呼び出し側コードの束縛と衝突することはありません：

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // マクロの `y` と呼び出し側の `y` は異なるスコープ集合を持つため、
    // 呼び出し側の `y` は 100 のまま保たれる。
}
```

### スプライスされた識別子は呼び出し側のマークを保持する {#spliced-identifiers-keep-caller-marks}

呼び出し側が識別子をマクロに渡し、マクロが `$name` または `${name}` 経由でそれをスプライスすると、その識別子は元のスコープ集合を保持するため、引き続き呼び出し側の束縛へと解決されます：

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### 衛生性違反 {#hygiene-violations}

スプライス置換の後、コンパイラは展開されたトークンに衛生性違反（`M402` `HygieneViolation`、`M404` `ScopeResolutionFailed`、`M408` `CaptureNotDeclared`）がないか再検査します。マクロが呼び出し側の束縛を参照する必要がある場合は、`quote` 内で暗黙的に名前を記述するのではなく、パラメータとして明示的に受け取ってスプライスしてください。

### `Hygiene.gensym` {#hygiene-gensym}

quote が呼び出し間で互いに区別されなければならない一時変数やラベルを導入する場合は、`Hygiene` コンテキストから新しい名前を要求します：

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

`Hygiene.gensym(base)` は、ユーザーコードや他の展開と衝突しないことが保証された一意の `Text` 名を返します。マルチステージコードでは、`Hygiene.stage_unique_ident(base)` がステージ情報を組み込むため、ステージ境界を越えても名前が重複しません。

### `Hygiene.call_site()`、`def_site()`、および `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

3つすべてが `MetaSpan` を返します：

- **`Hygiene.call_site()`** — マクロが呼び出されたソース位置および衛生性コンテキスト。呼び出し側の診断に使用します。
- **`Hygiene.def_site()`** — マクロが定義された位置および衛生性コンテキスト。マクロ内部のヘルパーおよび内部エラーに使用します。
- **`Hygiene.mixed_site()`** — 定義側の解決セマンティクスを持つ呼び出し側の位置。

## Quote のデバッグと展開トレース {#quote-debugging-and-expansion-traces}

`meta fn` の内部では、`CompileDiag.emit_note(...)` で診断のパンくずリストを出力して、コンパイル中に生成されたトークンとスパンを検査できます（CLI の `--show-expansions` フラグは現在 `verum build` や `verum check` には実装されていません）。

### プログラムによる展開トレース {#programmatic-expansion-trace}

`QuoteExpander` を直接駆動するコンパイラツールやテストでは、`ExpansionConfig.debug_bindings = true`（デフォルトは `false`、無効時はゼロアロケーション）を有効にすることで、6つの衛生性チョークポイントの順序付きトレースを記録できます：

| イベント種別 | 記録されるタイミング |
|--------------|----------------------|
| `EnterQuote` | `enter_quote` が quote のネスト深度を増加させたとき |
| `ExitQuote` | `exit_quote` が quote のネスト深度を減少させたとき |
| `Binding(BindingKind)` | `process_binding` が `Variable`、`Parameter`、`Function`、`Type`、`Macro`、`Pattern`、または `Label` を登録したとき |
| `Reference` | `process_reference` が識別子の使用を処理したとき |
| `Splice` | `$name` スプライスが束縛ルックアップへ解決されたとき |
| `Lift` | `lift(expr)` 式が処理されたとき |

各 `DebugBindingEvent` は `kind`、`name`、`span`、および `depth` を保持しており、`debug_bindings_log()`（借用）および `take_debug_bindings_log()`（排出）を介して公開されます。

## 実践例 — 衛生的なゲッター／セッター生成器 {#worked-example-hygienic-getter-setter-generator}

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

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — quote 展開が実行されるタイミング。
- **[マクロの種類](./macro-kinds)** — 各マクロ形式に quote がどう組み込まれるか。
- **[ステージング](./staging)** — マルチステージ quote、`lift`、および `$$` エスケープ。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Token`、`MetaSpan`、および `CompileDiag`。
- **[診断](./error-codes)** — `M400`–`M409` quote および衛生性コード。
