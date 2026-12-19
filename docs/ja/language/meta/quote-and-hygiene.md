---
sidebar_position: 4
title: "Quote、スプライス、および衛生性"
description: "`quote { ... }` テンプレート言語、スプライス構文、およびマークベースの衛生性モデル。"
locale: "ja"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "d7a5786e9ba9bb75"
slug: "/ja/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`、スプライス、および衛生性 {#quote-splicing-and-hygiene}

メタ関数が行う最も重要なことはコードを生成することです。Verum はコンパイル時にコードを構築するための 2 つの機構を公開しています。1 つは命令型の `TokenStream` ビルダー（[トークンストリーム API](./token-api) ページに記載）、もう 1 つは宣言型の `quote { ... }` テンプレートであり、ほとんどすべてのマクロ本体はこちらの形式を使用します。

このページでは、quote 構文、スプライス演算子、そして「マクロが導入した変数が自分の変数をシャドウイングしてしまう」という古典的なバグを防ぐ**衛生性（ハイジーン）モデル**について説明します。

## `quote { ... }` — AST を値とする式 {#quote-an-ast-valued-expression}

`quote { tokens }` は、値が `TokenStream` — コンパイラがマクロ展開時にプログラムへスプライスバックするトークン列 — となる式です。quote 内のトークンは周囲のメタ関数に対して**型検査されません**。スプライス後、展開位置において一度だけ型検査されます。

```verum
meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

`simple()` の結果は `TokenStream` です。これがプログラムにスプライスされると、パーサーはこれら 3 つの文を読み取り、スプライス位置のコンテキストに対して型検査を行います。

### マルチトークン quote {#multi-token-quotes}

quote には、ターゲット位置で文法が許可する任意の形状を含めることができます。

- **式 quote**：`quote { x + 1 }`
- **文 quote**：`quote { let y = f(); }`
- **アイテム quote**：`quote { pub fn g(x: Int) -> Int { x * 2 } }`
- **ブロック quote**：`quote { { let a = 1; a + 1 } }`

コンパイラはスプライス時に、スプライス位置がその形状と互換性があるかを検査します。不一致があると、それを生成した `quote { ... }` を指し示す **E0410 unexpected token in splice** が出力されます。

## スプライス構文 {#splice-forms}

quote は周囲を参照できて初めて有用になります。Verum はそれぞれ異なるセマンティクスを持つ 5 つのスプライス構文を提供します。

### `${expr}` — 値から AST へのスプライス {#expr-value-into-ast-splice}

メタ時に `expr` を評価し、その値を周囲の quote にスプライスします。スプライスされる値は、コンパイラがトークンへ戻せるもの — すなわち `TokenStream`、リテラル、`Ident`、または `Quotable` 実装がスコープ内にある任意の型 — でなければなりません。

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }          // リテラル `42` をスプライスします
}
```

コンパイラが提供する式、型、アイテム、またはパターンは、`ToTokens` を通じてそのトークンを出力できます。入力は元のトークン順序とソース位置を保持します。変換後のノードは現在の構文を出力します。型構文パラメータには `core.meta.contexts.Type` を使用してください。裸の `Type` は宇宙（universe）を表します。

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — 識別子に対する `${var}` の省略記法 {#var-shorthand-for-var-on-identifiers}

利便性のための構文です。次の 2 行は等価です。

```verum
fn both_spellings(name: Text) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

`$var` 形式では、`var` の名前がターゲット位置で識別子として構文解析できる必要があります。それ以外のもの（式、パス、型式）には `${...}` を使用してください。

### `$[ for ... ]` — 反復 {#for-iteration}

反復処理によってトークン列を生成します。内包表記の本体自体が quote 風の構文であり、さらにスプライスを含めることができます。

```verum
meta fn derive_get<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_name = TypeInfo.name_of<T>();
    quote {
        implement ${type_name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> ${f.ty} {
                    self.${f.name}.clone()
                }
            }]
        }
    }
}
```

（引数リストのように）カンマ区切りのリストが必要な場合は、`$[ for ..., sep = "," ]` を使って区切り文字を出力できます。

### 条件付き出力 {#conditional-emission}

quote 本体には専用の `$[if ...]` 構文はありません。条件付きでトークンを出力するには、メタ時に quote を構築します。

```verum
let emit_trace = debug_mode;
let trace = if emit_trace {
    quote { CompileDiag.emit_note(&"generated fn foo", Span.current()); }
} else {
    TokenStream.empty()
};
quote {
    fn foo() {
        let x = 1;
        ${trace}
        x
    }
}
```

条件分岐はスプライス文法ではなく Verum 本体側に置かれるため、表面構文を小さく合成可能なものに保てます。

### `$$var` — 生スプライス（マルチステージエスケープ） {#var-raw-splice-multi-stage-escape}

マルチステージ quote（`quote(2) { ... }`、`quote(3) { ... }`）において、外側のステージからの参照は、1 つのステージ境界を越えるために `$$`、2 つ越えるために `$$$` というように記述する必要があります。二重ドル記号が現れるのはこの場所だけです。これが必要になる場面については[ステージング](./staging)ページを参照してください。

## トークンストリームの構築 {#building-token-streams}

`core.meta.quote.QuoteBuilder` はプログラム的にトークンストリームを構築します。名前には `ident` を、ソース表記には `core.meta.token.Keyword` で表現される `keyword` を使用します。表記は大文字と小文字を区別します。たとえば、`"fn"`、`"Some"`、`"mount"` はそれぞれ異なる 3 つのキーワードトークンを生成します。`Keyword.from_name(&name)` は未認識の表記に対して `Maybe.None` を返します。それを直接 `QuoteBuilder.keyword` に渡すとパニックします。

`new_spanned(span)` と `with_span(span)` は、新しく出力されるリーフおよびグループ区切り文字のスパンを設定します。`splice(stream)` は渡されたツリーとその元のスパンを保持します。`operator("->")` は、1 番目に `Joint` スペーシング、2 番目に `Alone` スペーシングを持つ 2 つの句読点トークンを出力します。

```verum
fn declaration() -> TokenStream {
    let body = QuoteBuilder.new().let_binding("copy", TokenStream.ident("input")).build();
    QuoteBuilder.new().function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body).build()
}
```

`core.meta.quote.join_with(streams, separator)` は、隣接するストリームの間に separator のコピーを挿入し、それらのグループ境界を保持します。空の入力に対しては空のストリームを返します。単一要素の入力は元のトークンをそのまま保持します。

コンパイル時には、`QuoteBuilder.interpolate` が `T: ToTokens` を `to_tokens` 経由で変換し、結果のストリームをスプライスします。`QuoteBuilder.join` は同じ境界を持つ `List<T>` を受け取り、要素間に句読点としてセパレータテキストを出力します。どちらのメソッドも `AstAccess` コンテキストを必要とします。

## 衛生性モデル {#the-hygiene-model}

マクロが解決する「このソースパターンをあの展開結果で置き換える」という問題には、よく知られた危険が伴います。すなわち、展開結果が呼び出し側の期待する名前と偶然衝突する名前を導入してしまう可能性です。Verum の衛生性モデルは、すべての識別子に対して**展開コンテキスト**（*マーク*の集合）を追跡することでこれを排除します。

### マーク {#marks}

マークは、quote ブロックに入るたびにコンパイラが生成する不透明なトークンです。quote 内で導入されたすべての識別子には現在のマークが刻印されます。2 つの識別子は、互換性のあるマークの集合を共有する場合にのみ同じ束縛とみなされます。

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    let result = @opaque_bind();    // 展開結果の `y` は呼び出し側の `y` ではない
    // result は 200、呼び出し側の `y` は依然として 100
}
```

展開結果の `y` と呼び出し側の `y` は異なるマーク集合を持つため、同じ名前を共有していてもコンパイラはこれらを異なる束縛として扱います。

### スプライスされた識別子は呼び出し側のマークを保持する {#spliced-identifiers-keep-caller-marks}

`${expr}` を通じて識別子を quote にスプライスすると、その識別子は*スプライスされた場所*のマークではなく、*作成された場所*のマークを保持します。

```verum
meta fn assign_to(name: Ident, val: Int) -> TokenStream {
    quote {
        let $name = ${val};   // $name は呼び出し側のマークを保持する
    }
}

fn caller() {
    let counter = 0;
    @assign_to(counter, 99);
    // caller.counter は 99 になる — スプライスされた `counter` は
    // 期待どおり呼び出し側の束縛に解決される。
}
```

これこそがマクロを合成可能にする性質です。マクロ作成者は呼び出し側から識別子を受け取り、それを quote に織り込むことができ、その識別子はスプライス位置でも呼び出し側の束縛を参照し続けます。

### 明示的なキャプチャ — エスケープハッチ {#explicit-capture-the-escape-hatches}

不透明なデフォルト動作により、偶発的なキャプチャバグのクラス全体が捕捉されます。真にインライン的なマクロのように、マクロに呼び出し側の束縛を参照させ*たい*場合は、識別子をパラメータとして渡し、`${name}` または `$name` でスプライスしてください。スプライスは呼び出し側のマークを保持するため、quote 本体が宣言していなくてもその識別子は呼び出し側の束縛に解決されます。

quote 内の識別子が、そこで導入されたわけでもスプライスされたわけでもない場合、コンパイラは次の 2 つのスパンを伴う**衛生性違反（hygiene violation）**（`MacroError` として分類）を発生させます。

- プライマリスパン：quote 内の違反している識別子。
- セカンダリスパン：呼び出し側スコープ内で、その識別子が本来解決されていたはずの最も近い束縛。

診断のヘルプ行は常に安全な修正策 — 識別子をパラメータとして受け取るか、新しい束縛に `Hygiene.gensym` を使用すること — を提案します。

### `Hygiene.gensym` {#hygiene-gensym}

ループカウンタや借用用の一時変数など、新しい識別子が必要な場合は `Hygiene.gensym` を使用します。

```verum
meta fn with_lock(body: BlockAst) -> TokenStream using [Hygiene] {
    let g = Hygiene.gensym("_lock_guard");
    quote {
        let $g = self.lock.acquire();
        let _result = ${body};
        drop($g);
        _result
    }
}
```

`gensym("foo")` は、新しい `N` に対して `foo_{N}` として表示され、真新しいマークを帯びた識別子を生成します。呼び出し側が書いたどの識別子とも、また同じマクロ内や他のマクロ内の他のどの `gensym` とも衝突しないことが保証されています。

### `Hygiene.call_site()` と `def_site()` {#hygiene-callsite-and-defsite}

診断では 2 つのスパンが頻繁に必要になります。

- `Hygiene.call_site()` — マクロが呼び出された位置のスパン。
- `Hygiene.def_site()` — マクロが定義された位置のスパン。

呼び出し側の責任によるエラー（「あなたの型には `name` フィールドがありません」）には `call_site()` を、マクロ側の責任によるエラー（「内部エラー：`my_helper` に不正な AST が渡されました」）には `def_site()` を使用してください。

## quote のデバッグ {#quote-debugging}

`verum build`（または `verum check`）に `--show-expansions` を渡すと、ビルド内のすべてのマクロについて展開後のソースがダンプされ、スパンと衛生性マークが保持されるため、どの識別子がどのコンテキストを帯びているかを正確に確認できます。LSP もマクロ呼び出しにホバーした際に同じ展開結果をインラインで表示します。

衛生性に関する疑問が微妙な場合は、マクロ内部から `CompileDiag.emit_note(...)` を通じて構造化診断を出力してください。この注記は標準の診断パイプラインに組み込まれ、そのソーススパンはコンパイラが割り当てた衛生性コンテキストを保持します。

### プログラムによる展開トレース {#programmatic-expansion-trace}

展開器を直接駆動するツール（LSP 側のマクロインスペクタ、カスタム展開ハーネス、結合テスト）向けに、`ExpansionConfig.debug_bindings = true` でオプトインすると、展開器はすべての束縛イベントの順序付きトレースを記録します。デフォルトは `false` であり、本番コード生成のホットパスはゼロアロケーションに保たれます。

6 つのチェックポイントが時系列で記録されます。

| イベント種類 | タイミング |
|--------------|------------|
| `EnterQuote` | `enter_quote` がネスト深度を増やしたとき。 |
| `ExitQuote` | `exit_quote` がネスト深度を減らしたとき。 |
| `Binding(BindingKind)` | `process_binding` を通じて束縛が登録されたとき。バリアントは `Variable` / `Parameter` / `Function` / `Type` / `Macro` / `Pattern` / `Label` を保持するため、コンシューマは `let` とパラメータや関数/型/マクロ/パターン/ラベルを区別できます。 |
| `Reference` | `process_reference` を通じて識別子参照が処理されたとき。 |
| `Splice` | スプライス（`$name`）が束縛ルックアップに解決されたとき。 |
| `Lift` | `lift(expr)` が処理されたとき（評価器が設定されているかどうかを問わない）。 |

各イベントは `kind`、`name`（quote の開始/終了では空）、`span`、および `depth`（`EnterQuote` では更新後、`ExitQuote` では更新前）を保持します。2 つのアクセサがトレースを公開します。

- `debug_bindings_log() -> &List<DebugBindingEvent>` — 記録されたトレースを消費せずに借用します。
- `take_debug_bindings_log() -> List<DebugBindingEvent>` — バッファを取り出します（ゼロクローン）。パス間でイベントをフラッシュしたいストリーミングコンシューマに適しています。

具体的には、ツールのコンシューマは `debug_bindings = true` で `ExpansionConfig` を構築し、それを新しい `QuoteExpander` に渡し、独自の AST を展開器の `enter_quote` / `process_binding` / `process_reference` / `exit_quote` ライフサイクルに通し、`debug_bindings_log()` を通じて結果のトレースを読み戻します。記録された各イベントは、束縛の種類、束縛された名前、ソーススパン、および観測された quote 深度を保持します。

`debug_bindings = false` の場合、記録はアロケーションの前に短絡終了するため、本番の呼び出し元には一切コストがかかりません。

## 実践例 — 衛生性を備えたゲッター/セッターの derive {#worked-example-a-getter-setter-derive-with-hygiene}

```verum
@proc_macro_derive(Accessors)
pub meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement ${name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> &${f.ty} {
                    &self.${f.name}
                }

                pub fn ${Ident.from(&f"set_{f.name}")}(&mut self, value: ${f.ty}) {
                    self.${f.name} = value;
                }
            }]
        }
    }
}
```

生成されたすべての識別子（`get_*`、`set_*`、パラメータ `value`、`self` 参照）はマクロの衛生性コンテキストを保持します。呼び出し側が `self` や `value` という名前のフィールドを定義していても影響を受けません。ゲッターとセッターは呼び出し側の束縛ではなく、*自分自身の*束縛を参照します。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — quote 展開がいつ実行されるか。
- **[マクロの種類](./macro-kinds)** — 各マクロ形式で quote がどのように使われるか。
- **[ステージング](./staging)** — マルチステージの quote、`$$` エスケープ。
- **[トークンストリーム API](./token-api)** — コード構築の命令型側面。
- **[診断](./error-codes)** — 衛生性エラーの形状と読み方。
