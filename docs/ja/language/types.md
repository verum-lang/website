---
sidebar_position: 3
title: 型
description: Verum の統一型システム — プリミティブ型、レコード型、直和型、タプル、配列、スライス、関数型、ジェネリクス、篩型、依存型、ケイパビリティ型。
locale: "ja"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/ja/docs/language/types"
---

# 型 {#types}

Verum には単一の型定義構文 `type Name is ...;` があります。`is` の後に続く記述によって、定義する型の種類 — レコード型、直和型、ニュータイプ、型エイリアス、篩型、依存ペア、またはプロトコル — が決まります。

```verum
type Point is { x: Float, y: Float };                     // レコード型
type Shape is Circle { radius: Float } | Point;           // 直和型
type UserId is (Int);                                     // ニュータイプ
type NonEmptyText is Text { self.len() > 0 };             // 篩型
type Show is protocol { fn show(&self) -> Text; };        // プロトコル
```

セマンティックなコレクション型および文字列型はすべて、実装依存の名前ではなく、意図を明確に表す名前 — `List<T>`、`Map<K, V>`、`Set<T>`、`Text`、`Maybe<T>`、`Result<T, E>`、`Heap<T>` — を使用します。

## プリミティブ型 {#primitives}

| 型 | 説明 |
|----|------|
| `Bool` | `true` または `false`（1 バイト） |
| `Int` | 標準の 64 ビット符号付き整数 |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | 固定サイズの符号付き整数 |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | 固定サイズの符号なし整数 |
| `ISize`, `USize` | プラットフォームのポインタサイズの整数 |
| `Float` / `Float64` | 標準の 64 ビット IEEE 754 浮動小数点数 |
| `Float32` | 32 ビット IEEE 754 浮動小数点数（下記の Tier 0 の注記を参照） |
| `Char` | Unicode スカラー値（4 バイト、U+0000..U+10FFFF） |
| `Text` | UTF-8 文字列（`core.text` 内） |
| `Byte` | `UInt8` のエイリアス |
| `()` | ユニット型（0 バイト） |
| `!` / `Never` | Never 型（値を持たないボトム型） |
| `unknown` | トップ型（使用前に型の絞り込みが必要） |

:::warning{title="`Float32` は Tier 0 で狭められません"}
Tier 0 の VBC（Verum バイトコード）インタプリタでは、`Float32` 値は `f64` のビットパターンを保持し、`Float` のメソッドにディスパッチされます。

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408（f64 エンコーディング；f32 では 1065353216）

let y: Float32 = 16777217.0;    // 2^24 + 1、f32 では表現不可
print(f"{y}");                  // 16777217（真の f32 では 16777216 に丸められる）

let small: Float32 = 1e-40;     // f32 では非正規化数
print(f"{small.is_normal()}");  // true（f64 の範囲で評価される）
```

`Float32` の注釈は型システムによって検査されますが、Tier 0 では実行時ストレージとして 64 ビットを保持します。ビット幅に依存して答えが決まる `Float32` のすべてのメソッド（`to_bits`、`from_bits`、`is_normal`、`is_subnormal`、および丸め境界）はインタプリタでは 64 ビット精度で評価されます。一方、幅に依存しない検査（`is_finite`、`is_nan`）はどちらの幅でも一致します。
:::

## 空型 {#empty-type}

型 `!` には値がありません。発散する式は任意の結果型が期待される場所で使用できますが、これによって `!` がその型と等しくなるわけではありません。`()`、`unknown` の値、またはレコードリテラルのいずれも `!` を構築できません。エイリアスはこの規則を保持し、無関係な公称型のスペルに特別な振る舞いが与えられることはありません。

`core.math.logic.Void` は `!` のエイリアスです。その `Proof<P>` レコードは証明証拠として `P` の実際の値を保持します。任意の整数で任意の命題を証明することはできません。

## レコード型（直積型） {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

レコードリテラル：

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

レコードリテラルは、その型が宣言する**すべての**フィールドを明記しなければなりません。

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

この規則は、レコードリテラルが現れるすべての場所に適用され、先頭の表記方法（`Point { … }`、`implement` ブロック内の `Self { … }`、型注釈付きの `let` 束縛、関数の戻り値式など）に関わりません。

レコード更新構文は、残りのフィールドをベース値から補完するものであり、フィールドの一部のみを指定できる唯一の構文です。

```verum
let p2 = Point { x: 3.0, ..p };    // p から y をコピーする
```

### フィールドの可視性 {#field-visibility}

レコード型をエクスポートしても、修飾子のないフィールドは宣言元モジュールの外部には公開されません。他のモジュールから直接アクセスさせるにはフィールドを `public` と宣言します。公開ファクトリやアクセサを提供する方法もあります。上の例は宣言元モジュール内でフィールドを使用しています。

フィールドの読み書きやパターンでの名前の指定には、そのフィールドへのアクセス権が必要です。レコードの構築には、`..base` やデフォルト値で補うものも含め、全フィールドへのアクセス権が必要です。元の名前付き型のまま値を渡したり借用したりする場合、非公開フィールドへのアクセス権は不要です。

閉じた構造的レコード型への変換によって非公開フィールドを公開することはできません。名前付き型に戻すには、フィールド名と型が一致していても、その型を構築する権限が必要です。

### 行多相 {#row-polymorphism}

レコード型は*拡張可能*にできます — 既知のフィールドを指定し、残りを末尾の行変数によって開いたままにします。行多相関数は、列挙されたフィールドを少なくとも持つ任意のレコードに対して動作します。

```verum
// 他に何が含まれているかに関わらず、`x: Int` フィールドを持つ任意のレコードを
// 受け取ります。行変数 `r` が残りのフィールドを捕捉します。
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r は { y: Int } に単一化される
get_x(p3d);  // OK — r は { y: Int, z: Int } に単一化される
```

複数の既知フィールドと行変数の組み合わせ：

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

ネストされた行多相 — 内側の各レコードも独自の行変数を持てます。

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

行変数を持たない閉じたレコードはフィールド集合の完全一致を要求しますが、行多相コードは厳密により寛容であるように設計されています。なお、開いた形式は現在*構文解析*はされるものの、フィールド存在制約は強制されておらず、指定されたフィールドを欠くレコードもまだ拒否されません。現在の状況については **[行多相](/ja/docs/language/row-polymorphism)** を参照してください。

## 直和型（バリアント） {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

ペイロードを持たないバリアント、名前付きフィールドを持つバリアント、タプルペイロードを持つバリアントはすべて同じ宣言内に混在させることができます。

名前付きバリアントフィールドには独自の可視性があります。直和型をエクスポートしても、その非公開フィールドはエクスポートされません。宣言元のモジュール外で構築するには、選択されたペイロード内のすべてのフィールドへのアクセス権が必要です。パターンでは可視フィールドを束縛し、残りを `..` で省略できます。非公開フィールドを明示的に指定すると、`_` を使った場合でも拒否されます。別名インポートおよび型エイリアスは、元の宣言のフィールド可視性を保持します。

タプルペイロードのコンストラクタは、名前付きの場所または明示的な参照外しから読み取った無制約の値をコピーします。アフィン型または線形型のローカル変数は、その所有権をペイロードへ移動します。参照ペイロードはその参照型を保持し、元の値を指します。新たに計算された値はそのままペイロードになります。

ネイティブ出力には、明示的な参照外しから構築されたレコードペイロードに関してまだ制限があります。`Choice.Value(*borrowed)` のような場合、後から元のレコードを変更するとペイロードも変化することがあります。

コンストラクタは型名の名前空間の下に配置されます。

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

コンストラクタは宣言元の直和型と型引数を保持します。たとえば `Color.Red` の型は `Color` であり、プロトコル境界はその宣言された型に対して検査されます。宣言されたケースやタプルレコードの構築は、割り当てや失敗を起こし得ますが、ユーザーコールバックを呼び出したり外部状態にアクセスしたりはしないため、`pure fn` 内で許可されます。ペイロードを計算する呼び出しは自身の計算特性を保持します。非同期呼び出しや非純粋な呼び出しをコンストラクタで包んでも、その呼び出しが純粋になるわけではありません。コンストラクタ名をシャドウする関数は、その関数自身の契約を保持します。

異なる直和型宣言は、ケースやペイロードが一致している場合や、一方の宣言が他方のすべてのケースを含んでいる場合でも、別の型として扱われます。両者の間で変換するには、変換先のケースを明示的に構築してください。透過的な[エイリアス](#type-aliases)は元の宣言を保持し、パターンマッチでそのケースを検査してもその同一性は変わりません。

## タプル {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

末尾のカンマは、値 `(42,)` と型 `(Int,)` の両方で 1 要素タプルを構築します。丸括弧のみの場合は、囲まれた式または型をグループ化します。

タプルの要素には名前を付け、後の要素の型付けにその値を使用できます。`(key: Int, C.at(key))` では、純粋メソッド `C.at` が 2 番目の要素の型を選択します。ペア `p` は `p.1: C.at(p.0)` を持ちます。両方の要素を同時に分配束縛すると、この関係が保持されます。あるペアの最初の要素と別のペアの 2 番目の要素を組み合わせるには、それらのインデックスが一致することの証拠が必要です。

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

`p.0` への書き込みや可変借用は `p.1` を無効化してしまいます。古いペイロードを破棄できる場合は、ペア全体を置き換えてください。`(key: Int, Int where |value| value == key)` のような生の篩は診断エラーとなるため、先行する値への依存関係には検査済みの型族を使用してください。

返されたばかりのタプルからアフィンフィールドを選択すると、そのフィールドが移動され、兄弟フィールドは破棄されます。たとえば、`let sender = oneshot<Int>().0;` は送信側を保持し、破棄された受信側は次の文の前にチャネルを閉じるため、続いて `sender.send(73)` を呼び出すと `Result.Err(73)` が返ります。

`type Position is (Int, Int);` のような宣言は、名前付きタプルレコードを導入します。構築は `Position(12, 5)` のように行います。式 `(12, 5)` は無名型 `(Int, Int)` を持ちます。どちらの形式も位置パターンをサポートします。`(first, .., last)` のようなパターンでは、直積が直和型のケース内にネストされている場合を含め、`last` 束縛は最後に宣言されたフィールドを選択します。

## 配列とスライス {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // 固定長配列
let zeros: [Int; 10] = [0; 10];                // 反復要素
let ys: &[Int]       = &xs[..];                // スライス（長さ情報を持つ参照）
```

`[T; N]` は**固定長**の型です。`N` は型の一部であるため、`xs.len()` はコンパイル時定数であり、束縛のもとで変化することはありません。

固定長配列では、スライスに宣言されたメソッドを呼び出すことができます。たとえば、`mac.finalize().to_list()` は固定長配列のダイジェストを一度だけ評価し、そのバイト列をリストにコピーします。共有レシーバは元の配列を読み取ることができ、可変スライスメソッドには書き込み可能な配列または新しい配列値が必要です。

`[T; _]` 型のパラメータは、要素型 `T` を保持したまま長さを未指定にします。`pairs: &[(Int, Bool); _]` が与えられると、`for pair in pairs` ループは `pair.0` から `Int` を、`pair.1` から `Bool` を読み取ります。

配列への参照は**スライスへサイズ不定化（unsize）**されます。以下の 3 つの表記はいずれも長さ情報を持つスライス参照を生成するため、`&[T]` を受け取る関数は配列を直接受け入れることができます。

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // 裸の参照 — 長さ 5 にサイズ不定化される
total(&xs[..]);     // 明示的な全範囲サブスライス — 長さ 5
total(&xs[1..3]);   // より狭いウィンドウ — 長さ 2
```

配列、スライス、または `List<T>` に対する範囲指定はその要素を借用します。`xs[1..3]` と `&xs[1..3]` はどちらも同じ 2 要素に対する共有 `&[T]` を生成します。`xs` が書き込み可能であるとき、`&mut xs[1..3]` によってそれらの要素を更新できます。ビューはそのライフタイムの間、元のストレージを借用します。

可変スライスを通じて書き込むと、呼び出し元の配列が更新されます。

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys は現在 [0, 10, 20, 30]
```


### 配列をリストとして返す {#returning-an-array-as-a-list}

戻り値型として `List<T>` が宣言された関数またはクロージャでは、直接返されるパック済み数値配列を新しいリストにコピーできます。返却時にリスト用ストレージが割り当てられ、各要素がコピーされるため、呼び出し元は `push` を使って結果を拡張できます。空の配列は、同様に拡張可能な空のリストを生成します。コピーに要する時間は要素数に比例します。

この変換には、標準の `List` 宣言およびそのサポート対象となる構築操作が使用されます。同名のユーザー定義型、一致するジェネリック引数、または `ArrayCoercible` マーカーだけでは、この変換は許可されません。

このサポートは、ローカルで構築されたバイト配列、整数配列、および浮動小数点数配列に対する明示的な `return` と末尾式を対象としています。コンパイラは、単純なネストされたブロックを経由する場合も含め、配列の構築と return への直接的な値の移動を追跡できなければなりません。クロージャは自身に宣言された結果型を使用します。

任意の配列パラメータ、他の関数呼び出しの結果、または分岐やループを跨いで選択された値に対しては、自動変換は成立しません。配列の型注釈だけではこの変換は成立しません。既存のリストを返す場合はリストのストレージが保持されます。引数、レコードフィールド、またはローカル変数にリスト型を宣言しても、それらの他の場所で同じ返却変換が有効になるわけではありません。

### バイトバッファと FFI {#byte-buffers-and-ffi}

明示的に型指定されたバイト配列リテラルは、`N` 個の連続したバイトを含むパック済みバッファを作成します。型注釈のない `[0; N]` は汎用リストストレージを使用します。呼び出しから返された値に `[Byte; N]` と注釈を付けても、それ自体でその値が連続したバイトバッファにコピーされるわけではありません。生のバイトアクセスでは、実際のバッファ構築およびターゲットバックエンドに応じて **[FFI バイトバッファ契約](/ja/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)** に従う必要があります。

```verum
let mut buf: [Byte; 128] = [0; 128];   // パック済み、ABI 上で連続
let ptr = buf.as_ptr();                 // ヘッダではなく buf[0] を指す
```

上記のパック済みバッファでは、バッファ本体に対して呼び出した場合でもサブスライスに対して呼び出した場合でも、`.as_ptr()` および `.as_mut_ptr()` は先頭要素のアドレスを返します。インデックス演算も成立し、`&buf[1..]` のポインタは `&buf[..]` のポインタのちょうど 1 バイト先になります。

## 関数型 {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

関数**型**には以下が含まれます。

- 任意の `async` または `pure` マーカー
- パラメータ型（依存シグネチャ向けに任意で名前を付けられます）
- 戻り値型
- 任意の `using [...]` コンテキスト句
- 高階型のためのランク 2 全称量化: `fn<R>(Reducer<B, R>) -> Reducer<A, R>`（呼び出し元が `R` を選択するのでは*なく*、関数はあらゆる `R` に対して動作しなければなりません）

`async fn(A) -> B` の結果は `B` であり、呼び出しても暗黙の Future は構築されません。同期呼び出し可能オブジェクトは非同期呼び出し可能パラメータを満たすことができますが、逆方向には同期契約が確立されている必要があります。どちらの注釈も純粋性を保証するものではありません。`using [...]` は実行時のコンテキスト依存関係を記述するものであり、推論される計算特性とは別個に扱われます。型付きのエラー境界は関数宣言に属するものであり、`throws(E)` は呼び出し可能型の構文ではありません。

## 型エイリアス {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

エイリアスは透過的です — コンパイラは単一化において `UserId` と元の篩付き `Int` を同一の型として扱います。

型エイリアスを通じた静的呼び出しは、選択されたメソッドのパラメータ型と計算特性を保持します。同期コールバックはどちらの表記を通じても同じ同期メソッドを呼び出せます。エイリアスを通じて到達したペイロードコンストラクタも、その引数内の計算を検査します。

ジェネリックなファクトリはコールバックを保持するレコードを返すことができます。たとえば、`Rule<Int>.new(even)` は名前付き関数 `even` を `Rule<Int>` 内に格納できます。借用された引数を格納するファクトリは、そのライフタイムも返されるレコードへ引き継ぎます。

言語スコープには低水準エイリアス `Epoch`（`Int`）、`u32`（`UInt32`）、および `RawPtr`（`*mut Int`）が含まれます。宣言された型パラメータ、ローカル型宣言、および明示的にマウントされた型はこれらの名前をシャドウできます。修飾されたアーカイブ宣言は、一致する短い名前によって言語エイリアスを置き換えるのではなく、自身の所有者を保持します。

生ポインタの VBC（Verum バイトコード）ABI 表現は不透明です。そのレイアウトだけでは所有権や型付きのコピー／破棄ウィットネスは確立されません。ソースフィールドのメタデータは、すべての要素が宣言された表現を持つ場合にのみセマンティック型を保持します。詳細は `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type` を参照してください。

:::note{title="トップレベルの `is` と関連型の `=`"}
トップレベルの型定義では常に `is` を使用し、`=` は使用しません。`=` 形式は **`implement` ブロックおよび `protocol` ブロック内の関連型バインディング**（たとえば `implement Iterator for Watch { … }` 内の `type Item = WatchEvent<T>;`）のために予約されています。完全な規則については[文法リファレンス — 型定義](/ja/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)を参照してください。
:::

## ニュータイプ {#newtypes}

ニュータイプは、単一のペイロード上に定義された独立した公称型です。

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` は変換なしでは `Fahrenheit` に代入できません。
```

ニュータイプはそのペイロードの実行時表現を使用します。値のコピーと構造的クリーンアップはペイロードで宣言された所有権規則に従うため、アフィンまたは線形のペイロードがコピー可能になることはありません。**[所有値のコピー](/ja/docs/language/references#copying-owned-values)** を参照してください。

型付き破棄は現在、ペイロードだけを暗黙のうちに破棄して宣言されたデストラクタを迂回するのではなく、透過的なニュータイプ上での明示的な `Drop` 実装を拒否します。

## ユニット型 {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

通常の名前付きユニット型はサイズおよびストライドが 0 で、アライメントが 1 バイトです。ジェネリックなユニット型は、すべての型引数に対して同じレイアウトを持ちます。

## 存在型（不透明型） {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

呼び出し元には、具体的な型がシグネチャに漏れることなく、`Iterator<Item = Int>` を実装する*何らかの*型だけが見えます。

## 動的（プロトコル）オブジェクト {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` はサイズ不定の実行時多相プロトコルオブジェクトであるため、異種コレクションでは非ボックス化値ではなく、ボックス化された所有ハンドル（`Heap<dyn P>`）または借用参照（`&dyn P`）を格納します。`List<T>` は配列リテラル `[a, b, c]` から直接構築され、コレクションマクロは不要です。`dyn` よりも静的なジェネリック境界を優先すべき場面については **[プロトコル](/ja/docs/language/protocols)** を参照してください。

## ジェネリクス {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

境界は `:` で記述し、`+` で組み合わせます。否定境界には `!` を使用します。

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

型パラメータ構文の詳細は **[ジェネリクス](/ja/docs/language/generics)** を参照してください。

## 篩型（プレビュー） {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

**[篩型](/ja/docs/language/refinement-types)** で解説しています。

## 依存型（プレビュー） {#dependent-types-preview}

```verum
// シグマ型 — 長さインデックス付きベクタ
type SizedVec is n: Int, data: [Int; n];

// パス型コンストラクタ（キュービカル HoTT）: `A` における `a` から `b` へのパス
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

**[依存型](/ja/docs/language/dependent-types)** で解説しています。

## where 句 {#where-clauses}

値の篩は、`where` 句の後に書いたほうが自然に読める場合、その形式で記述することもできます。

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## アフィン型 {#affine-types}

通常の Verum の型は無制約（値コピー）です。排他的なリソースをモデル化する場合は、型定義の前に `affine`（最大 1 回: ムーブ専用、破棄可能）または `linear`（ちょうど 1 回: 明示的に消費必須）を前置します。

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

**[線形性](/ja/docs/language/linearity)** および **[メモリモデル](/ja/docs/language/memory-model)** を参照してください。

## ケイパビリティ制限型 {#capability-restricted-types}

ケイパビリティ制限型（`T with [...]`）は、コンパイル時に値に対して呼び出せるメソッドを絞り込みます。

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

組み込みのケイパビリティ語彙には `Read`、`Write`、`ReadWrite`、`Admin`、`Transaction`、`Network`、`FileSystem`、`Query`、`Execute`、`Logging`、`Metrics`、`Config`、`Cache`、`Auth` があり、任意の識別子で独自のケイパビリティを定義することもできます。

ケイパビリティの減衰は**単調に狭小化**します。`Database with [Read, Write]` は `Database with [Read]` の部分型であるため、より狭い集合が期待される場所に豊かなハンドルを渡すと自動的に成功しますが、ケイパビリティを拡張する操作はコンパイル時に拒否されます。ケイパビリティ制限型は `using [...]` 句とも直接合成できます（たとえば `using [Database with [Read], Logger]`）。

型レベルの完全な規則については **[ケイパビリティ型](/ja/docs/language/capability-types)** を、CBGR（ケイパビリティ付き世代参照）の参照が保持する 8 ビットの実行時ケイパビリティマスクについては **[CBGR 内部構造 → ケイパビリティビット](/ja/docs/architecture/cbgr-internals#capability-bits)** を参照してください。
