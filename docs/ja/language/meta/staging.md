---
sidebar_position: 5
title: マルチステージ・クォーティング
description: "メタ関数を生成するメタ関数の実行 — クロスステージ参照、`lift`、および `$$` エスケープ。"
locale: "ja"
canonicalId: "language/meta/staging"
canonicalSha256: "5b83b5d2ca73bf6e"
slug: "/ja/docs/language/meta/staging"
---

# マルチステージ・クォーティング {#multi-stage-quoting}

通常のメタプログラミングでは、**ステージ 1** の `meta fn` が**ステージ 0**（プログラム本体）で実行されるコードを生成します。derive、単純な DSL、そしてほとんどのコンパイル時コード生成にはこれで十分です。しかし、それでは足りない場合もあります。

Verum は **N ステージ・クォーティング（N-stage quoting）** をサポートしています — メタ関数自身が別のメタ関数を生成し、それがさらに別のメタ関数を生成する、といった構成が可能です。ステージを追加するたびにコンパイル時の処理を分解する新しい手段が開けますが、概念的な複雑さも増します。このページでは、複数ステージが必要になる場面、追加の管理作業を扱う方法、そしてコンパイラがステージ境界を越える参照をどのように追跡するかを説明します。

## ステージの概要 {#stages-at-a-glance}

| ステージ | 何がどこで実行されるか                                           |
|:--------:|------------------------------------------------------------------|
| 0        | 実行時 — ユーザーが実行するプログラム                            |
| 1        | コンパイル時 — メタ関数、derive 展開、属性マクロ                 |
| 2        | メタ・メタ — メタ関数を生成するメタ関数                          |
| 3        | メタ・メタ・メタ — めったに不要。拡張機能作成のために予約        |

通常の `meta fn` はステージ 1 にあります。その本体にはステージ 0 を対象とする `quote { ... }` ブロックを含めることができます。メタ関数が戻ると、返された `TokenStream` はステージ 0 のコードにスプライスされます。

`meta(2) fn` はステージ 2 にあります。その本体にはステージ 1 を対象とする `quote(2) { ... }` ブロックを含めることができます。ステージ 2 の quote 内部にはステージ 1 の quote をネストできます — これがメタ関数を構築するメタ関数を作る方法です。

## マルチステージが有効な場面 {#when-multi-stage-is-worth-it}

ほとんどのメタプログラミングタスクに必要なステージは厳密に 1 つです。真に 2 段階のコード生成が必要な場合にのみ `meta(2)` を検討してください。

- **マクロ生成ライブラリ** — `@declare_codec<Proto>()` というメタ関数をエクスポートし、ユーザーがそのプロトコルに特化した独自の `@derive(Codec)` 風マクロを定義できるようにするライブラリ。
- **パフォーマンスのためのステージ化評価** — コンパイル時に特殊化されたメタ関数を生成し、後のビルドステージでさらに展開されるようにする（ML フレームワークで一般的：まず形状特殊化カーネルを生成し、後でパスを融合する）。
- **タクティクを生成する証明スクリプト** — 証明エンジンが特定のゴールに対してステージ 1 で実行するタクティクコンビネータを `meta(2) fn` が生成する。

これらのいずれの必要性にも当てはまらない場合は、おそらく 1 ステージの `meta fn` で十分です。マルチステージ・クォーティングには相応の認知的コストが伴います。

## マルチステージ関数の宣言 {#declaring-a-multi-stage-function}

```verum
meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();

    quote(2) {
        // ここはステージ 2 で、ステージ 1 を生成しています。
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // ここはステージ 1 で、ステージ 0 を生成しています。
            quote {
                fn make_${lift(name)}() -> ${lift(name)} {
                    ${lift(name)} { ... }
                }
            }
        }
    }
}
```

外側から内側へ読み解くと次のようになります。

1. `meta(2) fn generator_for<T>` がコンパイル時に実行されます。
2. これは `quote(2)` — すなわちスプライスされると `meta fn`（ステージ 1）になるトークン — を返します。
3. その `meta fn` は、コンパイル時に呼び出されると、スプライスされてステージ 0 の関数になる quote を返します。

## クロスステージ参照 {#cross-stage-references}

管理上の興味深い点は、ステージ N で束縛された値がステージ (N − 1) の quote 内でどのように利用可能になるかです。ルールは次のとおりです。

> ステージ N の束縛は、ステージ境界を越えて明示的に輸送しない限り、ステージ (N − 1) の quote 内部からは**不可視**です。

ステージを越えて値を輸送する操作は 2 つあります。

### `lift(value)` — 値からトークンへの変換 {#lift-value-value-into-tokens}

`lift` はコンパイル時の値をリテラルトークンに変換します。値は `Quotable` を実装している必要があります。

```verum
meta fn staged() -> TokenStream {
    let x = compute_at_compile_time();   // ステージ 1 の束縛
    quote {
        let y = ${lift(x)};              // x の値がステージ 0 のリテラルとして
                                         //   焼き込まれます
    }
}
```

ほとんどの型では `${lift(x)}` と `${x}` は等価ですが、`lift` は境界の越境を明示します。境界を読みやすくするため、マルチステージコードでは `lift` を優先して使用してください。

### `$(stage N){ expr }` — クロスステージ評価スプライス {#stage-n-expr-cross-stage-evaluation-splice}

一般的な形式です。`$(stage N){ expr }` はステージ N で `expr` を評価し、その結果を囲んでいる quote にスプライスします。ステージが曖昧でない場合（通常は 1 つ上のステージ）の省略記法は `${expr}` です。

```verum
meta(2) fn outer() -> TokenStream {
    let fields = compute_fields();   // ステージ 2 の束縛

    quote(2) {
        meta fn generated() -> TokenStream {
            let f_list = $(stage 2){ lift(fields) };
                                     // ステージ 2 で評価し、
                                     // リテラル f_list をステージ 1 の
                                     // メタ本体へスプライスします
            quote {
                $[for f in f_list { ${f.to_tokens()} }]
            }
        }
    }
}
```

### `$$var` — 1 ステージ境界を越える生トークン {#var-raw-tokens-across-one-stage-boundary}

値ではなく**トークンツリー**を外側のステージから内側の quote にスプライスしたい場合、`$$var` は 1 ステージ分のアンエスケープを行います。`$` を 1 つ追加するごとに 1 ステージが剥がされます。

```verum
meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(2) {
        meta fn inner() -> TokenStream {
            quote {
                $$body          // これらのトークンはステージ 2 から
                                //   そのままステージ 0 へ渡されます
            }
        }
    }
}
```

よくある間違いは、二重にネストされた quote の中でトークンを期待して `$body` と書いてしまうことです。この場合、`$body` はステージ 2 ではなくステージ 1 の束縛を探すため、エラーになります。

## ステージ不一致エラー {#stage-mismatch-errors}

コンパイラはすべての束縛とすべてのスプライスのステージを追跡します。不一致は、両側の束縛を特定する診断情報付きの `MacroError` として報告されます。一般的なパターンは次のとおりです。

| エラー                                               | 修正方法                                     |
|------------------------------------------------------|----------------------------------------------|
| ステージ 0 からステージ 2 の値を `${x}` として参照する | `${lift(x)}` または `$(stage 2){ x }` を使う |
| ステージ 1 のトークンを `$x` でステージ 0 にスプライスする | `$$x` を使うか、ステージ 1 で計算してから `lift` する |
| quote の中からステージ 0 で `TypeInfo.…` を呼び出す  | 呼び出しを `quote { ... }` の外に移動する    |
| `expr` が `Quotable` でないのに `$expr` を使う       | その型に `Quotable` を実装するか、`lift` する |

## `lift` の制限 {#lift-limits}

すべての値を lift できるわけではありません。コンパイラは `Quotable` 実装を要求します — これはすべての組み込みリテラル型、`TokenStream`、`Ident`、および任意の `List<T: Quotable>` には存在しますが、正規のトークン形式を持たないものには存在しません。以下は `lift` できません。

- 関数ポインタやクロージャ（ソース形式を持たない）。
- `&T` や `&checked T`（参照はコンパイル時の値を持たない）。
- 不透明ハンドル（ファイル記述子、ミューテックスなど）。

lift に失敗すると、問題のある `lift(...)` 呼び出しを指し示し、`Quotable` 実装が欠けている型名を明記した `MacroError` が報告されます。解決策はほとんどの場合、lift する前にシリアライズ可能な関連情報を抽出することです — たとえば、型そのものではなく型の数値 ID を lift します。

## ステージングと衛生性 {#staging-and-hygiene}

各ステージは独自の衛生性（ハイジーン）コンテキストを持ちます。ステージ 1 の quote で導入された識別子は、ステージ越境点でスプライスして明示的に輸送しない限り、ステージ 0 からは不可視です。

```verum
meta(2) fn cross_hygiene() -> TokenStream {
    let outer_name = Hygiene.gensym("outer");

    quote(2) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Hygiene.gensym("inner");
            quote {
                let ${lift(outer_name)} = 1;   // 外側のステージ 2
                let $inner_name = 2;           // 内側のステージ 1
                // ${outer_name} と $inner_name は
                // 2 つの異なる束縛であることが保証されます。
            }
        }
    }
}
```

## マルチステージコードのデバッグ {#debugging-multi-stage-code}

ステージングのバグは難解になりがちですが、コンパイラは次の 3 つのツールを提供しています。

1. **`verum build --show-expansions`** は、ビルド内のすべての quote の展開後ソースをステージ情報を保持したままダンプするため、スプライスがどこで境界を越えているかを正確に確認できます。*（未実装 — このフラグは予期しない引数として拒否されます。）*

2. **`StageInfo.current_stage()` / `StageInfo.quote_target_stage()`** は、現在のステージと、囲んでいる quote がスプライスされる先のステージを返します。メタ関数本体からこれらを呼び出し、`CompileDiag.emit_note(...)` で結果を出力して、自分がどのステージにいるかを確認できます。どちらも実在するメソッドです — `StageInfo` は `TypeInfo`、`AstAccess`、`Hygiene`、`CompileDiag` と並んで宣言されている `context` であり、24 個のメソッドを備えています。その中には `max_stage()`、`quote_depth()`、`is_valid_transition(from, to)`、`stage_unique_ident(base)`、`generation_chain()`、および 4 つのステージ制限（`stage_iteration_limit`、`stage_recursion_limit`、`stage_memory_limit`、`stage_timeout_ms`）が含まれます。より短い名前の `current()` と `target()` は利用できません。

3. **ステージ不一致診断**は、現在いるステージ、生成しようとしたステージ、期待されていたステージ、およびヒントを明記します。かつてここの記述では**4 つのスパン**（スプライス、束縛、それぞれのステージ、および修正案）を約束していましたが、実際の診断が保持するのは**1 つの**オプショナルなスパンであり、3 つのステージ番号とヒントは別個のスパンではなくメッセージテキストに含まれています。

## 実践例 — ステージ化された特殊化 {#practical-example-a-staged-specialisation}

ニューラルネットワークライブラリが、コンパイル時にフォワードパス関数の型特殊化バージョンを生成する `@specialise_for(shape)` 属性を公開する例です。マクロ自体が形状パラメータを受け取り、実行時ビルド時にさらに特殊化できるメタ関数を生成します。

```verum
@proc_macro_attribute(specialise_for)
pub meta(2) fn specialise_for(
    shape: List<Int>,
    f: FnAst
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    quote(2) {
        // この形状に特殊化されたステージ 1 のメタ関数。
        meta fn generated_for_shape() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            let tile = pick_tile_size($(stage 2){ lift(shape) });
            quote {
                fn specialised_forward(input: ${lift_type(shape)})
                    -> ${lift_type(shape)}
                {
                    // tile = $tile を用いた形状固有カーネル。
                    ${lift(expand_kernel(shape, tile))}
                }
            }
        }

        // 生成されたメタ関数を即座に呼び出します。
        @generated_for_shape
    }
}
```

使用例：

```verum
@specialise_for([32, 64, 64, 256])
fn forward(input: Tensor) -> Tensor { ... }
```

コンパイル時に `specialise_for` はステージ 1 のメタ関数 `generated_for_shape` を生成し、それ自体が即座に展開されることで、選択されたタイルサイズ向けに焼き込まれたステージ 0 の `specialised_forward` 関数が得られます。元の `forward` は正当性テスト用の参照実装として残され、本番環境では特殊化されたバリアントが実行されます。

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — ステージがマルチパス・コンパイルパイプラインにどのように適合するか。
- **[Quote と衛生性](./quote-and-hygiene)** — シングルステージのクォーティング（一般的なケース）。
- **[トークンストリーム API](./token-api)** — ステージ間で値を受け渡すために使う型。
- **[診断](./error-codes)** — ステージ不一致および lift 失敗の診断。
