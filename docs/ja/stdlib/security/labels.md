---
sidebar_position: 12
title: "labels — 実行時分類タグ"
description: "ラベル値、明示的なフロー比較、および Labeled ラッパー API。"
locale: "ja"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/ja/docs/stdlib/security/labels"
---

# `core.security.labels` — 実行時分類タグ {#core-security-labels-runtime-classification-tags}

`core.security.labels` は、値と分類タグをペアにし、それらのタグを比較および結合するための関数を提供します。ラベルは実行時の値です。`Secret` を保持する `Labeled<Text>` と `Public` を保持する `Labeled<Text>` は同じ型を持ちます。このラッパーは、情報がログ、レスポンス、その他の出力に到達するのを自動的に防ぐものではありません。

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
    | Custom { name: Text };
```

`flows_to(lo, hi)` は、次の正規順序に従って `Bool` を返します。

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

この関数はタグを比較するものであり、その回答をどのように使用するかは呼び出し側が決定します。たとえば、`Secret` から `Public` への比較は `false` を返し、逆方向の比較は `true` を返します。

カスタムラベルは、同じ名前を持つカスタムラベルにのみフローします。`Public` や `TopSecret` を含むどの正規ラベルへも、またどの正規ラベルからもフローしません。このモジュールには追加の順序関係を宣言するための API はありません。アプリケーションで異なる順序が必要な場合は、そのポリシーを別途実装して適用する必要があります。

## `Labeled<T>` ラッパー {#the-labeled-wrapper}

`Labeled<T>` は `label: Label` と `value: T` を保持します。どちらのフィールドも宣言上プライベートです。パブリック API は `labeled` ファクトリと `combine` を提供しますが、フィールドアクセサ、抽出メソッド、`map` 関数は提供しません。外部コードでは、レコードを直接構築したりフィールドを直接読み取ったりするのではなく、エクスポートされた操作を使用する必要があります。

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` は、値がどのように取得されたかを検証することなく、指定されたタグを付与します。`combine` は 2 つの生の値で `op` を呼び出し、その後 `join` によって結合されたタグとともにその結果を返します。コールバックは `T` を返すため、`combine` は `Labeled<T>` から `Labeled<U>` への一般的な変換ではありません。

コールバックは通常の関数です。ラベル伝播は、その副作用を制限したり、引数を公開することを防いだりしません。機密性が重要となる場所では、コールバックの動作と出力操作をレビューしてください。プライベートフィールドだけでは情報フロー制御は確立されません。

## タグの比較と結合 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 入力 | `join` の結果 |
|---|---|
| 2 つの正規ラベル | 正規順序において上位のラベル |
| 同じ名前を持つカスタムラベル | そのカスタムラベル |
| 異なるカスタムラベル、またはカスタムラベルと正規ラベル | `TopSecret` |

正規ラベルに対して、`join` は最小上界（least upper bound）を計算します。比較不能なカスタムラベルに対する `TopSecret` フォールバックは単なる戻り値にすぎません。`flows_to` は依然としてカスタムラベルから `TopSecret` へのフローを拒否します。このフォールバックを、カスタムポリシーの下で両方の入力が結果にフローしてよいことの証明として扱わないでください。

## アプリケーションでのラベルの使用 {#using-labels-in-an-application}

アプリケーションが関連するタグを持っている場面で、明示的な分類の判断を行うために `Label` と `flows_to` を使用します。ポリシーを強制したい操作の前に結果を確認してください。このラッパーにはパブリックな検査 API がないため、そのパブリックインターフェースを通じた汎用的なチェック付きロギングやシリアライゼーションのアダプターは提供されません。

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

出力を生成するアプリケーションコードを通じて、シークレットがログや公開レスポンスに含まれないようにしてください。`Labeled<T>` を作成してもロガーがそのタグを追跡するようにはならず、また通常の `Text` がこのラッパーを通過したからといって静的に制限された型になるわけでもありません。

このモジュールは、`declassify(Labeled<T>)` 操作、自動ラベルダウングレード監査、または `verum analyze --label-lattice` コマンドを提供しません。コンパイラの分類アノテーションは別のメカニズムであり、実行時の `Label` フィールドはそれらを設定しません。操作を認可するためにアノテーションに依存する前に、[ケイパビリティの制限事項](/ja/docs/stdlib/security/capabilities)を参照してください。

## ソースと関連ガイダンス {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — 上記の関数の宣言と実装。
- [セキュリティガイド](/ja/docs/guides/security) — アプリケーションセキュリティの実践。
- [リージョン](/ja/docs/stdlib/security/regions) — メモリリージョン API と制限事項。
