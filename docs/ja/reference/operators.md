---
sidebar_position: 3
title: 演算子
description: 完全な演算子一覧 — 優先順位、結合性、オーバーロードプロトコル。
locale: "ja"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/ja/docs/reference/operators"
---

# 演算子 {#operators}

Verum のすべての演算子をカテゴリ別に整理し、優先順位、結合性、および動作を変更するためにオーバーロードするプロトコルを示します。

## クイックスタート {#quick-start}

1 つの実行可能な例で、算術の優先順位、ビットマスク、Null 合体（`??`）、および閉区間範囲（`..=`）を動かしてみます。

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## 優先順位表 {#precedence-table}

**最も結合が強い**（最初に評価される）ものから**最も結合が弱い**ものの順に並んでいます。

| 優先順位 | 演算子                                                           | 結合性        | オーバーロードプロトコル       |
|---------:|------------------------------------------------------------------|---------------|--------------------------------|
| 1        | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | 左            | `Index`, `IndexMut`       |
| 2        | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | 前置 | `Neg`, `Not`, `Deref` |
| 3        | `as`（キャスト）                                                 | 左            | —（コンパイラ検査付きキャスト） |
| 4        | `**`（べき乗）                                                   | 右            | —（組み込み数値演算）          |
| 5        | `*`, `/`, `%`                                                    | 左            | `Mul`, `Div`, `Rem`            |
| 6        | `+`, `-`                                                         | 左            | `Add`, `Sub`                   |
| 7        | `<<`, `>>`                                                       | 左            | `Shl`, `Shr`                   |
| 8        | `&`（ビット論理積）                                              | 左            | `BitAnd`                       |
| 9        | `^`（ビット排他的論理和）                                        | 左            | `BitXor`                       |
| 10       | `\|`（ビット論理和）                                             | 左            | `BitOr`                        |
| 11       | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | 左            | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12       | `&&`（論理積）                                                   | 左            | 短絡評価                       |
| 13       | `\|\|`（論理和）                                                 | 左            | 短絡評価                       |
| 14       | `..`, `..=`（範囲）                                              | 左            | —                              |
| 15       | `??`（Null 合体）、`->` / `implies`, `=>`, `<->`（含意 / 双条件）| 右            | —                              |
| 16       | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | 右          | `AddAssign`, `SubAssign`, …    |
| 17       | `\|>`（パイプ）                                                  | 左            | —                              |

**数値が小さいほど結合が強くなります。** `*`（5）は `+`（6）より結合が強いため、`a + b * c` は `a + (b * c)` としてパースされます。

**範囲は `??` および含意より強く結合し、`??` と含意演算子はレベル 15 を共有します**：`..` / `..=` はレベル 14 で左結合であり、`??`、`->` / `implies`、`=>`、および `<->` はすべて右結合のレベル 15 を共有します（`a ?? b implies c` は `a ?? (b implies c)` とグループ化され、`a ?? b ?? c` は `a ?? (b ?? c)` とグループ化され、`P implies Q implies R` は `P implies (Q implies R)` とグループ化されます）。`iff` という語は `calc { ... }` 証明チェーン内のステップ関係としてのみ受け付けられ、一般的な式の演算子としては使用できません。

**3 つのビット演算子は 1 つではなく 3 つのレベルに分かれています** — C 言語と同様に `&` が `^` より強く、`^` が `|` より強くなります。したがって、`a | b & c` は `a | (b & c)` となり、`diff | a ^ b` は `diff | a` との XOR ではなく `a ^ b` の結果を `diff` に累積します。

**比較は単一の左結合レベル**であるため、`a == b < c` は `(a == b) < c` とグループ化されます。連鎖した比較はパースされた後に型チェッカーによって拒否されます（`Bool` と数値の比較になるため）。代わりに `a < b && b < c` と書いてください。`is` と `in` もこのレベルに位置します。

**代入は右辺全体を取り込みます。** `x = a ?? b` は `x = (a ?? b)` です。パイプライン `|>`（レベル 17）だけは代入より結合が弱いため、`x = a |> f` は `(x = a) |> f` とグループ化されます。値をパイプで渡したい場合は `x = (a |> f)` のように括弧を付けてください。

**前置演算子は `as` より強く結合します。** `-a as Int` は `(-a) as Int` であり、`-2 ** 2` は `(-2) ** 2` です。

## オーバーロード可能な演算子 {#overloadable-operators}

独自の型で演算子を動作させるには、対応するプロトコルを実装します。

| 演算子         | プロトコル               | メソッドシグネチャ                                    |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| （`*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` についても同様） |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

`T: Neg<Output = Int>` の場合、`value` が型 `T` のレコードであっても `-value` は `Int` を返します。継承された `Neg` 境界も同じ結果型を提供します。`T` 上の別のプロトコルでは独自の `Output` を宣言できます。

インポートされた公称型の二項演算子（`==`、`!=`、`<`、`<=`、`>`、`>=`、`-`、および `Ord.cmp`。`Device.CPU == Device.CPU`、`GPUBackend.Metal`、ジェネリックバリアントラッパーなどの単純・適用済み直和型コンストラクタを含む）は、Tier 0 と Tier 1 AOT の両方でオペランドの正規の宣言元公称型所有者を通じて解決されます。別モジュール内の同名型が兄弟モジュールの演算子実装を乗っ取ることはありません。

## 呼び出し可能境界 {#closure-protocols}

Verum は Rust 風の `Fn` / `FnMut` / `FnOnce` プロトコルを定義**しません**。代わりに、高階関数は関数型構文で直接呼び出し可能な値を制約します：

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

関数型は `async fn(...) -> ...`、`using [...]` コンテキスト句、およびランク 2 多相束縛（`fn<R>(...) -> ...`）とも組み合わせることができます。

## オーバーロード不可能な演算子 {#non-overloadable-operators}

これらの演算子は固定のセマンティクスを持ちます。

| 演算子    | 意味                                                    |
|-----------|---------------------------------------------------------|
| `&&`      | 論理 AND、短絡評価（左辺が偽なら右辺をスキップ）。      |
| `\|\|`    | 論理 OR、短絡評価。                                     |
| `**`      | べき乗（組み込み数値演算、右結合）。                    |
| `=`       | 代入。                                                  |
| `..`      | 半開範囲（上限を含まない）。                            |
| `..=`     | 閉範囲（上限を含む）。                                  |
| `?`       | `Result.Err` / `Maybe.None` の伝播。                    |
| `.await`  | Future の中断。                                         |
| `is`      | パターンテスト（`value is Pattern`, `x is Type`）。     |
| `as`      | 型キャスト（`x as Int`, `&x as *mut T`）。              |
| `\|>`     | パイプ — `a \|> f(args)` は `f(a, args)` に脱糖される。 |
| `??`      | Null 合体 — `a ?? b` = `a.unwrap_or(b)`。               |
| `.`       | フィールド / メソッドアクセス。                         |
| `?.`      | オプショナルチェーン — `a?.b` = `a.and_then(\|x\| x.b)`。|
| `..`      | 残余（Rest）/ レコード更新（パターンおよびレコード式）。|
| `@`       | パターン別名束縛。`x @ Pattern` は `x` を束縛し*かつ*テストする。 |
| `->`      | 関数型 / 戻り値型の矢印。                               |
| `=>`      | match アームの矢印 / クロージャ / ラムダ。              |

## 範囲演算子 {#range-operators}

両方の境界付き演算子は `core.base.iterator.Range<T>` を構築します。この値は反復処理に上限を含むかどうかを記録しています。`Range<Int>` を受け取る関数はどちらの表記も受け取ることができます。

| 式         | 生成される値   |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | 空             |

スライスの添字では、どちらの境界も省略できます。たとえば、`&bytes[1..]` はオフセット 1 から始まる末尾を借用し、`&bytes[0..=1]` は最初の 2 バイトを借用します。範囲を反復処理するには、その要素型に対するイテレータ実装が必要です。

## 単項参照演算子 {#unary-reference-operators}

```verum
&x              // Tier 0 マネージド参照（CBGR 目標 < 15 ns）
&checked x      // Tier 1 コンパイラ証明済み参照（0 ns）
&unsafe x       // Tier 2 プログラマ証明済み参照（0 ns）、`unsafe` ブロックが必要
&mut x          // 可変参照
&checked mut x
&unsafe mut x
*x              // 参照外し — &T/&checked T では安全。&unsafe T および生ポインタでは unsafe
```

[language/references](/ja/docs/language/references) を参照してください。

## 複合代入 {#compound-assignment}

`a += b` は `a = a + b` の糖衣構文ですが、`AddAssign` プロトコルが実装されている場合、コンパイラはそちらを呼び出して一時コピーを回避します。

```verum
let mut total = 10;
total += 4;                     // total.add_assign(4) に脱糖される

let mut label = "hello";
label += " world";              // Text は AddAssign<Text> を実装する
```

すべての二項算術演算子およびビット演算子には対応する `*Assign` プロトコルがあります。

## `is` 演算子 {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // パターンテスト、x を束縛
while result is Pending()    { poll(); }             // ループ条件
if x is not None             { use(x); }             // 否定
```

`is` は `==`/`<`/`>` と同じ優先順位（レベル 11）を持ちます。これはパターン**テスト**であり、パターンによって導入された束縛はアクセス可能な範囲でテスト式の外側にもスコープを持ちます。

:::note{title="is はガードを取らず、型テストはパターンとして扱われる"}

**パターンの後ろのガードはパースエラーになります。** `is P if cond` という構文はありません。ガード付きのパターンテストはガード付きアームを持つ `match` として記述する必要があります。

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**型テストは式ではなくパターンです。** 文法上 `x is Type` がパターンに分類されているため、`let flag = value is Int;` は "Pattern 'Int' is not a defined constant" として拒否されます。パターン位置では次のように動作します。

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

型テストは値の実行時型と宣言された型を比較します。型名文字列のインデックスとバリアントタグを比較するわけではありません。

[language/patterns](/ja/docs/language/patterns) および [language/active-patterns](/ja/docs/language/active-patterns) を参照してください。

:::

## `as` 演算子 {#the-as-operator}

`as` は互換性のあるプリミティブ型、数値型、文字型、真偽値型、ポインタ型、参照型、およびプロトコルオブジェクト型の間で**コンパイラ検査付きの変換**を行います。

```verum
let n: Int = 3.7 as Int;        // 0 方向へ切り捨てて 3（切り捨て警告あり）
let code: Int = 'A' as Int;     // Unicode スカラー値（65）
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` は `From` / `Into` プロトコルへディスパッチ**せず**、`Text` のパースも行えません（`"42" as Int` と書くと型エラーになります）。テキストのパースには `Text.parse_int()` または `FromStr.from_str`（たとえば `"42".parse_int()` や `Int.from_str(&"42")`）を使用してください。ユーザー定義型の変換には、`From.from(...)`、`.into()`、`TryFrom.try_from(...)`、または `.try_into()` を呼び出します。

## パイプ `|>` とメソッドパイプ `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// 以下と等価:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

通常の関数の場合:

```verum
value |> transform(extra_arg)
// 以下に脱糖される:
transform(value, extra_arg)
```

メソッドパイプ形式（`|> .method(args)`）は連鎖可能なパイプラインのための文法レベルの糖衣構文です。[language/syntax](/ja/docs/language/syntax) を参照してください。

## オプショナルチェーン `?.` {#optional-chaining}

*以下と等価です:*

| | |
|---|---|
| `user?.address?.city?.name` | いずれかのステップが None の場合に `Maybe.None` を返す |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

各 `?.method()` は `Maybe.None` で短絡評価され、結果の型は `Maybe<Final>` になります。

## Null 合体 `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred と default は Maybe<Text>、"anonymous" が最終的なフォールバック
```

`a ?? b` は `a.is_some()` であれば `a.unwrap()` を返し、そうでなければ `b` を返します。右結合で連鎖します（`a ?? b ?? c` は `a ?? (b ?? c)` とグループ化されます）。

## エラー伝播 `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // IoError → Error を伝播
    let cfg  = parse(&text)?;                        // ParseError → Error を伝播
    Result.Ok(cfg)
}
```

`?` は後置演算子です。`Result.Ok(v)` に対しては `v` に評価され、`Result.Err(e)` に対しては `Result.Err(From.from(e))` で早期リターンします。これにより内部のエラー型が `From` 経由で変換されます。

`Maybe` に対しても同様に動作します。

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None が伝播する
    Maybe.Some(*head * 2)
}
```

## 優先順位の例 {#precedence-examples}

```verum
a + b * c == b * c + a          // パース結果: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // パース結果: let v = (x ?? y) |> .foo();
a && b || c                     // パース結果: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // パース結果: match (x is Some(v) && v > 0)
-x.y                             // パース結果: -(x.y)
```

曖昧に見えるコードには括弧を付けてください。

## 関連項目 {#see-also}

- **[構文](/ja/docs/language/syntax)** — 演算子が文法にどのように組み込まれているか。
- **[プロトコル](/ja/docs/language/protocols)** — `Add`、`Ord`、`Display` など。
- **[パターン](/ja/docs/language/patterns)** — `is` パターンテスト。
- **[エラーハンドリング](/ja/docs/language/error-handling)** — 文脈における `?`。
- **[参照](/ja/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`。
