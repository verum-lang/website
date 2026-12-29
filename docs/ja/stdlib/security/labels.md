---
sidebar_position: 12
title: "labels — 実行時分類タグ"
description: "ラベル値、明示的なフロー比較、および Labeled ラッパー API。"
status: partial
status_detail: "Ring 5（ドメイン）。core-tests/security/labels はインタプリタ下で合格しており、Label バリアント、Labeled 構築、flows_to 順序、および join を網羅しています。ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/ja/docs/stdlib/security/labels"
---

# `core.security.labels` — 実行時分類タグ {#core-security-labels-runtime-classification-tags}

**Ring 5（`domain`） — 実行時情報フロー分類タグ**

`core.security.labels` は、値と分類タグをペアにし、それらのタグを比較および結合するための関数を提供します。ラベルは実行時の値です。`Secret` を保持する `Labeled<Text>` と `Public` を保持する `Labeled<Text>` は同じ型を持ちます。このラッパーは、情報がログ、レスポンス、その他の出力に到達するのを自動的に防ぐものではありません。

## クイックスタート {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API サマリー {#api-summary}

| シンボル | シグネチャ | 役割 |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | 実行時分類タグを付与する（`public label`、`public value`） |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | 正規順序（`Public <= Internal <= Secret <= TopSecret`）または同一の `Custom { name }` かを検査する |
| `join` | `fn(a: Label, b: Label) -> Label` | 正規ラベルの上限を求める（比較不能なカスタムラベルは `TopSecret` にフォールバック） |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | ペイロードに `op` を適用し、結果に `join(a.label, b.label)` のタグを付ける |

## ラベルと順序 {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` は `PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装しています。
`flows_to(lo, hi)` は、次の正規順序に従って `Bool` を返します：

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

この関数はタグを比較するものであり、その結果をどのように利用するかは呼び出し側が決定します。たとえば、`Secret` から `Public` への比較は `false` を返し、逆方向の比較は `true` を返します。

カスタムラベルは、同じ名前を持つカスタムラベルへのみフロー可能です。`Public` や `TopSecret` を含むどの正規ラベルへも、あるいはどの正規ラベルからもフローしません。このモジュールには追加の順序関係を宣言する API はありません。アプリケーションで異なる順序が必要な場合は、そのポリシーを個別に実装して適用する必要があります。

## `Labeled<T>` ラッパー {#the-labeled-wrapper}

`Labeled<T>` は 2 つの公開フィールド `public label: Label` と `public value: T` を公開しています（また `Label.Custom` は `public name: Text` を公開しています）。タグ付きの値を構築するには `labeled` ファクトリを使用し、二項演算を跨いでラベルを伝播させるには `combine` を使用してください。外部コードは適切な箇所で `x.label` や `x.value` を直接参照できます：

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` は値がどのように得られたかを検証することなく指定されたタグを付与します。`combine` は 2 つの生の値で `op` を呼び出し、その結果に `join` で結合したタグを付けて返します。コールバックは `T` を返すため、`combine` は `Labeled<T>` から `Labeled<U>` への一般的な変換ではありません。

コールバックは通常の関数です。ラベル伝播はコールバックの副作用を制限したり、引数の露出を防いだりするものではありません。機密性が重要な箇所ではどこでもコールバックの振る舞いと出力操作を確認してください。実行時ラベルは、コンパイル時の情報フロー閉じ込めではなく、明示的な分類メタデータを保持するものです。

## タグの比較と結合 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 入力 | `join` の結果 |
|---|---|
| 2 つの正規ラベル | 正規順序でより上位のラベル |
| 同じ名前のカスタムラベル | そのカスタムラベル |
| 異なるカスタムラベル、またはカスタムラベルと正規ラベル | `TopSecret` |

正規ラベルに対して、`join` は最小上界（least upper bound）を計算します。比較不能なカスタムラベルに対する `TopSecret` フォールバックは単なる戻り値に過ぎず、`flows_to` は依然としてカスタムラベルから `TopSecret` へのフローを拒否します。このフォールバックを、カスタムポリシーの下で両入力が結果へフロー可能であることの証明として扱わないでください。

## アプリケーションでのラベルの使用 {#using-labels-in-an-application}

アプリケーションが該当するタグを保持している箇所で明示的な分類判定を行うには、`Label` と `flows_to` を使用します。ポリシーを強制したい操作の前にその結果を確認してください。このモジュールには組み込みのチェック付きロギングアダプタやシリアライズアダプタが含まれていないため、ポリシーの強制は呼び出し側で明示的に行います。

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

出力を生成するアプリケーションコードを通じて、機密情報をログや公開レスポンスから遠ざけてください。`Labeled<T>` を作成してもロガーがそのタグを追跡するようになるわけではなく、通常の `Text` がこのラッパーを通過したからといって静的に制限された型になるわけでもありません。

このモジュールは `declassify(Labeled<T>)` 操作、自動的なラベル降格監査、あるいは `verum analyze --label-lattice` コマンドを提供しません。コンパイラの分類アノテーションは別個の機構であり、実行時の `Label` フィールドによって設定されるものではありません。操作を認可するためにアノテーションに依存する前に、[ケイパビリティの制限事項](/ja/docs/stdlib/security/capabilities) を参照してください。

## ソースと関連ガイダンス {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr) — 上記の関数の宣言と実装。
- [セキュリティガイド](/ja/docs/guides/security) — アプリケーションセキュリティの実践。
- [リージョン](/ja/docs/stdlib/security/regions) — メモリリージョン API と制限事項。
