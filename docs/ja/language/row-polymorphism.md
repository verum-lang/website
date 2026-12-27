---
sidebar_position: 10
title: 行多相
description: オープンレコード型構文、関数型スタイルのレコード更新、および現在の型検査上の制限について解説します。
locale: "ja"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/ja/docs/language/row-polymorphism"
---

# 行多相 {#row-polymorphism}

> **概要.** オープンレコード**型** `{ x: Int | r }` — 「少なくとも `x: Int` を持ち、残りを `r` で表すレコード」 — は文法の一部であり、型位置で構文解析（パース）されます。型検査器は行制約を**まだ**強制しておらず、`x` を持たないレコードでも `x` を要求する箇所で受け入れられます。式レベルの機能（匿名レコードリテラル、パイプスプラット更新、`lacks` 述語）は実装されていません。

:::warning{title="現在の型検査上の制限"}
下記の表にある各制限は、このページ内の対応するスニペットに対して `verum check` を実行することで直接再現できます。構造的な型安全性のためにオープンレコード型へ依存する前に、ステータス表を確認してください。
:::

## クイックスタート {#quick-start}

行多相オープンレコードの成熟を待つ間も、狭いプロトコル射影を使えば、共通フィールドを公開する任意のレコードを今すぐ受け入れられます。

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## 概要 {#the-idea}

クローズドなレコード型 `{ x: Int, y: Int }` はちょうど 2 つのフィールドを指定します。一方、**オープン**なレコード型 `{ x: Int | r }` は「少なくとも `x: Int` を持ち、それ以外のフィールドを `r` で捕捉する」ことを表すためのものであり、実際に関数が読み取るフィールドを持つあらゆるレコードに対して単一の関数を適用できるようにするものです。

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

以上が設計上の意図です。以下では、現在の実装状況を示します。

## 構文解析および動作する機能 {#what-parses-and-works}

**シグネチャにおけるオープンレコード型。** `grammar/verum.ebnf`（`record_type` 生成規則）には次の規則があります。

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

したがって、`{ x: Float, y: Float | r }` は任意の型位置で文法上有効であり、パーサはこれを構築します（`TypeKind::Record { fields, row_var }`）。この形式で宣言された関数はコンパイルでき、そこに `Point` を渡すことも受け入れられます。

文法が許容する行変数（row variable）は **1 つ**だけであり、リストではない点に注意してください。`{ x: Int | r, s }` は言語仕様に含まれません。

**カンマ記法によるレコード更新。** 関数型スタイルのレコード更新構文が存在します。`field_inits` の末尾に省略可能な `'..' , expression` を置けます。

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b は base から引き継がれる
```

この構文では、先頭に**名前付き型**を置き、`..` の前に**カンマ**を置く必要があります。

## 現在の制限 {#current-limitations}

**オープンレコード型は何も制約しません。** 以下のコードはどちらも受け入れられます。

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // 受け入れられる — 正しい挙動
dist(Only { z: 1.0 });            // これも受け入れられる — まだ拒否されない
```

2 つ目の呼び出しでは、`x` も `y` も持たないレコードを渡しています。現在の行型は検査を伴わない単なる構文であるため、強制される契約ではなく意図の記述にとどまっています。

**匿名レコードリテラルは存在しません。** `record_expr = path , '{' , field_inits , '}'` には名前付き型が必要なため、次のようになります。

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

中括弧は**ブロック**として、`a` は式として構文解析されます。

**パイプによるスプラット記法はレコード更新ではありません。** 先頭に名前付き型を置いて `{ a: 5 | ..base }` と書くと、`5` と*範囲（range）* `..base` との*ビット論理和*として構文解析されます。

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

上記のカンマ記法（`P { a: 5, ..base }`）を使用してください。

**lacks 述語は構文解析エラーになります。** `where r # y` は文法にもパーサにも存在しません。

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## 実装状況 {#status}

| 機能 | 状態 | 挙動 |
|---|---|---|
| オープンレコード型の構文解析（`{ x: T \| r }`） | **動作する** | 型シグネチャ内で受け入れられる |
| オープンレコード型の*型検査* | **未実装** | 指定されたフィールドを欠くレコードも受け入れられる |
| レコード更新 `P { a: 5, ..base }` | **動作する** | エラー 0 件でコンパイルされる |
| 匿名レコードリテラル `{ a: 1 }` | **未実装** | `E100` — ブロックとして構文解析される |
| パイプによるスプラット `{ a: 5 \| ..base }` | **未実装** | 範囲とのビット論理和として構文解析される |
| lacks 述語 `where r # y` | **未実装** | `E032` 構文解析エラー |
| 2 つの行変数 `{ x: T \| r, s }` | **文法に含まれない** | 行変数は 1 つのみ |
| 行に基づくプロトコルディスパッチ | **未実装** | — |

## 関連項目 {#see-also}

- [型](./types.md) — レコード型とそのクローズド形式。
- [ジェネリクス](./generics.md) — 型パラメータ。
- [文法リファレンス — 型](../reference/grammar-ebnf.md#2-7-types) — ここでの規範となる正式な `record_type` 生成規則。
