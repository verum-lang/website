---
sidebar_position: 7
title: 導出されるプロトコル実装
description: Verum 型のフィールドから、検査済みの Clone、等値性、ハッシュ化、順序付け、デフォルト値、および型付きデータベース行の実装を生成します。
locale: "ja"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/ja/docs/language/meta/derives"
---

# 導出されるプロトコル実装 {#derived-protocol-implementations}

型の振る舞いが格納されているフィールドから直接定まる場合は、`@derive` を使用してください。コンパイラは通常の型チェッカを通過する標準的な `implement` ブロックを生成するため、ジェネリックな呼び出し側はそのシグネチャでそれらのプロトコル境界を要求できます。

| 属性 | 対象 | 振る舞い |
| --- | --- | --- |
| `@derive(Clone)` | 名前付きレコード型または直和型 | フィールドからレコードまたはアクティブなバリアントを再構築します。 |
| `@clone(copy)` | `Clone` を導出する型の名前付きフィールド | 格納された値を直接コピーします。キャリアに `Copy` を要求し、フィールドに宣言された篩を保持します。 |
| `@derive(PartialEq)` | 名前付きレコード型または直和型 | 対応するフィールドをそれぞれの宣言された等価演算で比較します。異なるバリアントは不等と判定されます。 |
| `@derive(Eq)` | 名前付きレコード型または直和型 | 構造的な比較を生成し、各構成要素に対して反射的等価性（`Eq`）を要求します。 |
| `@derive(Hash)` | 名前付きレコード型または直和型 | 宣言順でフィールドをハッシュ化します。直和型ではアクティブなバリアントの識別子（discriminator）もハッシュ化します。 |
| `@derive(Ord)` | 空でないプロジェクトレコード | 宣言順の辞書式比較を生成します。標準ライブラリは `Ord` に対するブランケット実装によって `PartialOrd` を提供します。 |
| `@derive(Default)` | 空でないプロジェクトレコード | 各フィールド型の `Default.default()` を呼び出してレコードを構築します。 |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | データベース行レコード | PostgreSQL/SQLite または MySQL の結果行に対する型付き SQL 行デコード実装を生成します。 |

## クイックスタート {#quick-start}

ジェネリックなレコードに対して `Clone`、`PartialEq`、`Eq` を導出し、`@clone(copy)` と篩付きフィールドを組み合わせ、`T: Clone` で制約されたジェネリックな呼び出し側へレコードを渡します：

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

生成されるメソッドはコピー元を借用します。通常の各フィールドについては、格納されている正確な型の `Clone` 実装を呼び出します。カスタム実装ではメモリ割り当て、ストレージ共有、または新しい値の計算を行うことができ、コンテナはその選択を継承します。直和型は識別子を保持し、選択されたバリアントのペイロードのみを走査します。

名前付きフィールドでは、`@clone(copy)` によって厳密な値コピーを明示的に要求できます。フィールドのキャリアは `Copy` を実装していなければなりません。篩型を持つフィールドについては、コンパイラは元の値を宣言された完全な型で読み取り、その述語を保持します。任意のキャリアの `clone` を呼び出すだけでは、そのような保証は得られません。

上記の `Sample<T>` では、`sequence` はそのままコピーされ、`value` は自身の `Clone` 実装を使用します。`Sample<T>` を扱う呼び出し側は `T: Clone` の証拠を提供しなければなりません。型に `clone` という固有メソッドを定義するだけではそのメソッドが提供されるのみであり、プロトコル境界を満たすにはプロトコル実装が必要です。

コピーがフィールド間の不変条件に依存する場合や、不変条件を保つためにドメイン固有の操作を必要とするフィールドがある場合は、手動で `implement Clone for T` を記述してください。その実装は完全な値を構築しなければなりません。代入および所有ストレージのセマンティクスについては、[値コピーコントラクト](/ja/docs/language/memory-model#copy-depth)を参照してください。

## 等値性とハッシュ {#equality-and-hashing}

非反射的な値（浮動小数点数の `NaN` など）を許容する関係には `PartialEq` を使用してください。格納されているすべての構成要素が反射的等価性をサポートする場合にのみ `Eq` を選択してください。

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

キーに対する等価性やハッシュ化を手動で定義する場合は、等しいキーがハッシャに同一のデータを渡すようにしてください（`a == b` ならばハッシュ入力も同一である必要があります）。導出された直和型では、アクティブなバリアントの識別子（discriminant）が等価性とハッシュ化の両方に寄与するため、異なるバリアントが偶然衝突することはありません。

## 順序付けとデフォルト値 {#ordering-and-defaults}

プロジェクトビルドにおいて、コンパイラは空でないレコードに対して `Ord` と `Default` を生成します：

- 導出された `Ord` は、宣言順で `self.<field>.cmp(&other.<field>)` を `Ordering.then` で連鎖させます。フィールドの順序がソートの優先順位を定義するため、最も重要な比較キーを先頭に配置してください。標準ライブラリはブランケット実装 `implement<T: Ord> PartialOrd for T` によって `PartialOrd` を提供します。
- 導出された `Default` は、各フィールドに対して `<FieldType>.default()` を呼び出してレコードを構築します。

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## 導出実装と手動実装の使い分け {#choosing-derived-vs-manual}

| 状況 | 推奨されるアプローチ |
| --- | --- |
| すべてのフィールドが複製、等価性、ハッシュ化、または順序付けに等しく関与する | ボイラープレートを避け、フィールド変更時にも同期を保つために `@derive(...)` を使用します。 |
| 事前計算されたハッシュやタイムスタンプなど、等価性に影響すべきでない派生メタデータを型がキャッシュしている | キャッシュされたフィールドが一貫して除外されるよう、手動で `implement PartialEq`、`Eq`、`Hash` を記述します。 |
| レコードがフィールド間の篩や独自の正規デフォルト値（非ゼロの容量やポート番号など）を持つ | デフォルト値がすべての不変条件を満たすよう、手動で `implement Default` を記述します。 |
| 人間向けの表示・診断用フォーマット（`Display`、`Debug`）やワイヤーシリアライズが必要である | `@derive` に頼らず、明示的な `implement Display` / `implement Debug` ブロックを記述します。 |

## サポートされていない導出 {#unsupported-derives}

プロジェクトソース内で未適用の `@derive(...)` を要求すると警告 `W0507` が発生します。これには、ユーザー定義の導出名や、通常のソースジェネレータを持たないプロトコル（`Copy`、`Debug`、`Display`、`Serialize`、`Deserialize`、`Builder` など）が含まれます。それらのプロトコルについては明示的な `implement Proto for T` ブロックを提供してください。完全な導出一覧表については、[属性レジストリ](/ja/docs/reference/attribute-registry#derive)を参照してください。

## 関連項目 {#see-also}

- [プロトコル](/ja/docs/language/protocols) — 手動のプロトコル実装とブランケット実装の記述方法。
- [メモリモデルとコピーの深さ](/ja/docs/language/memory-model#copy-depth) — 代入および所有ストレージにおける値コピーの規則。
- [属性レジストリ](/ja/docs/reference/attribute-registry#derive) — `@derive` および `@clone(copy)` に関するコンパイラの完全なリファレンス。
