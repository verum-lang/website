---
sidebar_position: 5
title: マルチステージクォーティング
description: "Verum における N 段階ステージドメタプログラミング — meta(N)、quote(M)、クロスステージ lift、$(stage N){ ... }、および $$ エスケープ。"
locale: "ja"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/ja/docs/language/meta/staging"
---

# マルチステージクォーティング {#multi-stage-quoting}

単一ステージのメタプログラミングでは、`meta fn` は**ステージ 1** で実行され、**ステージ 0**（実行時）のコードを生成します。Verum はこれを **N ステージクォーティング**へと一般化しています。ステージ 2 の関数がステージ 1 のメタ関数を生成し、ステージ 3 の関数がステージ 2 の関数を生成する、といった具合です。

## クイックスタート {#quick-start}

コンパイル時ステージング（`const` 定数へ評価される `@const fn`）を、`fn main()` におけるステージ 0 の実行時処理から分離します：

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## ステージとステージ算術 {#stages-and-stage-arithmetic}

| ステージ | 構文 | 生成対象 |
|:--------:|------|----------|
| 0 | `fn`（実行時） | 実行時に動作 |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` または `quote(0) { ... }` → ステージ 0 コード |
| 2 | `meta(2) fn` | `quote { ... }` または `quote(1) { ... }` → ステージ 1 の `meta fn` コード |
| 3 | `meta(3) fn` | `quote { ... }` または `quote(2) { ... }` → ステージ 2 の `meta(2) fn` コード |

基本的なステージ整合性不変条件（`grammar/verum.ebnf` `meta_modifier` および `quote_expr`、エラーコード **`M405`** によって強制されます）：

> ステージ `N` の関数内部では、裸の `quote { ... }` はステージ `N - 1` をターゲットにします。
> 明示的な `quote(M) { ... }` は **`M < N` を満たさなければなりません**。

`meta(2) fn` の内部に直接 `quote(2) { ... }` を書くとステージエラーになります（`M405: Quote stage 2 >= current stage 2`）。ステージ 2 関数は `quote(1) { ... }`（または裸の `quote { ... }`）で**ステージ 1** のコードをクォートし、生成されたそのステージ 1 `meta fn` の内部で `quote(0) { ... }`（または裸の `quote { ... }`）が**ステージ 0** のコードをクォートします。

## マルチステージが有効な場面 {#when-multi-stage-is-worth-it}

ほとんどのコンパイル時コードはステージ 1 のみを必要とします。真の 2 段階生成問題がある場合に `meta(2)` を活用してください：

- **マクロ生成ライブラリ** — ライブラリが、ユーザー提供のスキーマやプロトコルに合わせて特殊化されたステージ 1 の derive やコーデックを生成する。
- **ステージド特殊化** — ステージ 2 が固定の次元やレイアウトに特殊化されたステージ 1 ジェネレータを出力し、続いてステージ 1 がそれを実行時カーネルへ展開する。
- **タクティクジェネレータ** — ステージ 2 が再利用可能なステージ 1 の証明タクティクを生成する。

## ステージ 2 関数の宣言 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // ステージ 2 は quote(1)（または裸の quote）でステージ 1 コードを生成する:
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // ステージ 1 は quote(0)（または裸の quote）でステージ 0 実行時コードを生成する:
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

外側から内側へ読むと次のようになります：

1. `meta(2) fn generator_for<T>` はステージ 2 で実行されます。
2. `quote(1) { ... }` はステージを 2 から 1 へ下げ、ステージ 1 の `meta fn inner()` のトークンを生成します。
3. `inner()` の内部では、`quote(0) { ... }` がステージを 1 から 0 へ下げ、実行時関数を生成します。

## クロスステージ参照 {#cross-stage-references}

ステージ `N` で作成された束縛は、ステージ `N - 1` 以下をターゲットとするクォートされたブロック内では**暗黙的に可視にはなりません**。ステージ境界を明示的に越える必要があります。これには 3 つのメカニズムが用意されています：

### `lift(expr)` — 値をトークンへ持ち上げる {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` は現在のステージで `expr` を評価し、その値をトークンリテラルとしてクォート出力に埋め込みます（`$(stage current){ expr }` の糖衣構文です）：

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // ステージ 1 の束縛
    quote(0) {
        let y: Int = lift(x);    // ステージ 0 コードにリテラル 42 として埋め込まれる
    }
}
```

### `$(stage N){ expr }` — 明示的なステージエスケープ {#stage-n-expr-explicit-stage-escape}

ステージ `N` で `expr` を評価し、その結果を囲んでいる quote 内へスプライスします：

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### マルチステージスプライスの深さ（`$`、`$$`、`$$$`） {#multi-stage-splice-depth}

先頭の `$` 文字の数によって、スプライスが何段階上の quote レベルから読み取るかが選択されます：

- `$var` — 直接囲んでいる quote の生成元（ステージ `N` のジェネレータ内ではステージ `N - 1`、ステージ 0 の quote 内ではステージ 1）からスプライスします。
- `$$var` — 1 つ外側の quote レベルからスプライスします（ステージ 1 の quote 内にネストされたステージ 0 の quote へステージ 2 からスプライス）。
- `$$$var` — 2 つ外側のレベルからスプライスします（ステージ 3 からステージ 0 へ）。

同じ規則が式スプライス（`${expr}`、`$${expr}`）および反復（`$[for ...]`、`$$[for ...]`）にも適用されます。

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // ステージ 2 からステージ 0 へそのままスプライスされる
            }
        }
    }
}
```

内側の `quote(0)` に `$body` と書いた場合、ステージ 2 のパラメータではなく `body` という名前のステージ 1 の束縛が探索されます。

## ステージ不一致エラー {#stage-mismatch-errors}

コンパイラはすべての関数、quote、および束縛のステージを追跡し、違反時には構造化された `M` シリーズのエラーと `W10xx` リント警告を発生させます：

| コード | 原因 | 修正方法 |
|--------|------|----------|
| `M006` | `meta(N)` または `quote(M)` における無効なステージレベル | 有効な非負整数のステージレベルを使用する |
| `M007` | ステージ整合性違反 | クロスステージ呼び出しを上位ステージから下位ステージの順に保つ |
| `M405` | `QuoteStageError`: `quote(target)` が `target >= current` である | `target < current` を満たすようにする（例：`meta(2) fn` 内では `quote(1)`） |
| `M406` | `LiftTypeMismatch`: 値をトークンへ持ち上げられない | `lift(...)` を呼び出す前に、持ち上げ可能な表現（プリミティブ、`Text`、`TokenStream`、`List`）を抽出する |
| `W1000` / `W1001` / `W1002` | ステージリント：quote ステージの不一致、未使用ステージ、またはステージのダウングレード | ステージアノテーションを実際の quote のネストと一致させる |

## `lift` の制限 {#lift-limits}

コンパイル時の正規なトークン表現を持つ値（`Int`、`Float`、`Bool`、`Char`、`Text` などのプリミティブ、`TokenStream`、`Token`、および持ち上げ可能な値の `List`）は持ち上げることができます。ソース表現を持たない値は持ち上げることができず、**`M406`** で失敗します：

- 関数ポインタまたはクロージャ。
- 参照（`&T`、`&checked T`、`&unsafe T`）。
- 不透明な実行時ハンドル（ソケット、ファイル記述子、ミューテックス）。

`lift(...)` を呼び出す前に、シリアライズ可能なメタデータ（名前、件数、プリミティブ定数）を抽出してください。

## ステージングと衛生性 {#staging-and-hygiene}

各ステージは独自の衛生性スコープ集合を保持します。ネストされたステージ間で互いに区別された状態を保つ必要がある識別子を生成する場合は、`Hygiene.stage_unique_ident(base)`（または `StageInfo.stage_unique_ident(base)`）を使用してください：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // ステージ 2 で生成された独立した束縛
                let $inner_name = 2;   // ステージ 1 で生成された独立した束縛
                $$outer_name + $inner_name
            }
        }
    }
}
```

## マルチステージコードのデバッグ {#debugging-multi-stage-code}

1. **`StageInfo` コンテキスト（`core.meta.contexts.StageInfo`）** — `meta fn` の内部から直接ステージ状態を問い合わせ、`CompileDiag.emit_note(...)` 経由でログ出力します：
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - ステージごとの制限：`stage_iteration_limit()`、`stage_recursion_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`。

2. **ステージ不一致診断** — 問題のあるスパンとともに、現在のステージ、ターゲットステージ、および修正のヒントを診断メッセージ内に報告します。

## 実践例 — ステージドカーネル特殊化 {#practical-example-staged-kernel-specialisation}

ステージ 2 ジェネレータがコンパイル時のテンソル次元を受け取り、その形状に合わせて調整されたステージ 1 メタ関数を出力し、さらにそのメタ関数が計算済みのタイルサイズを組み込んだステージ 0 の実行時関数を出力します：

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## 関連項目 {#see-also}

- **[コンパイルモデル](./compilation-model)** — マルチパスパイプラインとサンドボックス保証。
- **[Quote と衛生性](./quote-and-hygiene)** — 単一ステージのクォートと sets-of-scopes 衛生性。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Token`、`MetaSpan`、および `StageInfo`。
- **[診断](./error-codes)** — `M006`、`M007`、`M405`、`M406`、および `W1000`–`W1002`。
