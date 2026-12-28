---
sidebar_position: 30
title: 型プロパティ
description: "T.size、T.alignment、T.name などによるコンパイル時の型メタデータ。"
locale: "ja"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/ja/docs/language/type-properties"
---

# 型プロパティ {#type-properties}

Verum は、コンパイル時に型をファーストクラスの値として扱います。あらゆる型式は、その形状、識別子、および境界を記述する定数の集合である**プロパティ**を備えており、通常のドット記法でアクセスできます。

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

括弧は不要です。組み込み関数も使いません。プロパティは型自体に付随する値であり、コンパイラは宣言とその型引数からこれらを解決します。インタプリタ実行されるジェネリック呼び出しでは、これらの引数がウィットネスとして保持されます。

レイアウトと識別子の取得にはこれらのプロパティを直接用います。`size_of<T>()`、`align_of<T>()`、`stride_of<T>()`、`bits_of<T>()`、`type_id<T>()`、`type_name<T>()` といった並行する標準ライブラリ関数は存在しません。これらの名前は暗黙のコンパイラ組み込み関数ではありません。プロジェクト内でこれらの名前の独自関数を宣言することもでき、通常のシグネチャ検査と引数検査が適用されます。`@size_of(T)` および `@align_of(T)` の形式は拒否されます。代わりに `T.size` や `T.alignment`、あるいは配列内の要素間隔には `T.stride` を使用してください。

## プロパティの全一覧 {#the-full-property-set}

文法定義は次のとおりです。

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| プロパティ | 型 | 意味 |
|--------------|---------|------------------------------------------------------|
| `T.size`     | `Int`   | `T` の値のサイズ（バイト単位）。 |
| `T.alignment`| `Int`   | 必要なアライメント（バイト単位）。 |
| `T.stride`   | `Int`   | アライメントに合わせて切り上げたサイズ（配列におけるストライド）。 |
| `T.min`      | `T`     | 数値スカラー型の最小有限値。 |
| `T.max`      | `T`     | 数値スカラー型の最大有限値。 |
| `T.bits`     | `Int`   | 数値型、`Bool`、または `Char` の格納ビット幅。 |
| `T.name`     | `Text`  | コンパイル時文字列としての正規型名。 |
| `T.id`       | `UInt64` | 単一のリンク済みプログラム内における完全な型の検査済み識別子。 |

コンパイラは宣言メタデータからプロパティを解決します。ジェネリックなクエリは、特殊化またはインタプリタ実行が行われるまで型ウィットネスを保持します。メタデータが欠落している場合はエラーとなります。プロパティは、任意の型リフレクションが定数式コンテキストで実行できることを保証するものではありません。

## 任意の型式での利用 {#works-on-any-type-expression}

適用可能なプロパティは、解決された型に依存します。レイアウトプロパティは、プリミティブ型だけでなくユーザー定義型でも機能します。

```verum
// プリミティブ型
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4（Unicode スカラー値）

// ユーザー定義型
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// 配列とスライス
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// 参照 — 各 Tier ごとのコンパイル時定数
&Int.size                      // 16（ThinRef: ptr + generation + caps）
&checked Int.size              // 8（Tier 1: 生ポインタ）
&unsafe Int.size               // 8（Tier 2: 生ポインタ）
&[Int].size                    // 32（FatRef: ThinRef + metadata + offset + reserved）

// 多相関数内のジェネリック型
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

通常の直和型は、バリアントタグとフィールド数のために 8 バイトを予約します。最大バリアントの各フィールドごとに、8 バイトの値スロットが 1 つ追加されます。ユニットバリアントのみを持つ直和型のサイズは 8 です。最大バリアントが 3 つのフィールドを持つ直和型は、サイズとストライドが 32、アライメントが 8 になります。ジェネリックなペイロードも同じスロットを占有します。これらのプロパティにはアロケーションヘッダは含まれません。

明示的な符号なし判別子を持つ直和型は、すべてのバリアントがデータを保持する場合にこのレイアウトを使用できます。コンパイラは、すべてのタグが指定された幅に収まることを検査します。たとえば、`@repr(UInt8)` は序数 0〜255 を許容します。この場合でもペイロードは次の 8 バイトスロットから開始されます。したがって、2 フィールドのバリアントには引き続き 24 バイトが必要です。

このレイアウトクエリは、そのような直和型に対する単一の `@repr(UInt8)`、`@repr(UInt16)`、または `@repr(UInt32)` ディレクティブをサポートしています。ユニットバリアントを含む場合、追加のレイアウトディレクティブがある場合、またはサポートされていない表現が指定されている場合は、明示的なタグ幅だけではサイズとアライメントを確定できません。

`describe<T>` の内部では、単相化ごとに具象型 `T` が置換されます。呼び出し側が指定した `T` ごとに 1 つのバージョンが生成され、それぞれの `T.size` が定数に畳み込まれます。

## 数値プロパティ {#numeric-properties}

`T.min` および `T.max` は、登録済みの整数または浮動小数点スカラー型の最小有限値および最大有限値を返します。解決された宣言によって表現、ビット幅、および符号の有無が決まります。透過的エイリアスはこれらの境界を保持し、`Int128` および `UInt128` の 128 ビットすべてを含みます。

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

ここで `probe` は `2^128 - 1` を返します。数値型のような名前を付けただけでは、その表現は獲得されません。`Numeric` を実装するだけでもスカラー境界は提供されません。レコード型、`Bool`、`Char` では `min` や `max` を使用できません。サポートされていない具象型に対するクエリはコンパイルエラーになります。

浮動小数点型の場合、`min` は最も負の有限値であり、`max` は最大の正の有限値です。どちらのプロパティも無限大を返しません。`min` は最小の正の値を意味するわけではありません。

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

これは `Float32` の有限下限値（約 `-3.4028235e38`）を返します。対応する `Float64` の境界は、約 `-1.7976931348623157e308` および `1.7976931348623157e308` です。

ジェネリックなクエリは、特殊化またはインタプリタ実行によって完全な型ウィットネスが供給されるまで遅延されます。

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

特殊化された `probe` は `-2^127` を返します。インタプリタ実行での呼び出しは、ウィットネスが欠落している場合や、スカラー境界を持たない型に解決された場合に失敗します。

`T.bits` は格納ビット幅を記述し、`Bool` および `Char` に対しても利用できます。ただし、この利用可能性によっていずれの型にも数値の極値が与えられるわけではありません。

## 名前と識別子 {#names-and-identifiers}

`T.name` は、解決された宣言から導出される診断用テキストです。名目型にはモジュール名が含まれ、エイリアスはターゲット名を使用し、ジェネリック引数は表示されたままになります。診断名はキャストを許可するものでも、型の同一性を確立するものでもありません。

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` は、**単一のリンク済みプログラム内**で完全な解決済み型を識別します。レコード値に対して `entry.id` と書くと、その型の宣言済みフィールドが読み取られます。参照外しを行う所有者を通じたフィールド検索も同じ規則に従います。エイリアスはターゲットに正規化されます。異なる名目宣言、ジェネリック引数、配列長、および参照の可変性や安全性 Tier は引き続き区別されます。表示名は同一性を確立しません。ユニット型は識別子クエリのジェネリック引数として使用できます。識別子クエリにはリンク済みプログラムの宣言が必要であり、独立したメタ評価器はソース上の綴りから識別子を具象化できません。

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

各コンパクト識別子は、完全な正規キーと照合されます。衝突が発生した場合は、2 つの型を同一視するのではなく失敗します。未解決のウィットネス、欠落した宣言、循環エイリアス、および過度なネストも失敗します。メタデータが完全な計算契約を省略している呼び出し可能型は識別できません。

識別子はプログラム内部で解決済みの型を比較するために使用してください。ビルド間、個別にリンクされたプログラム間、あるいはコンパイラバージョン間では安定していないため、データベースのスキーマ識別子やネットワークプロトコルタグとして保存しないでください。2 つの数値が等しいことだけでは、キャストを許可することも、検査済み型ウィットネスを置き換えることもできません。

## 参照、スライス、およびタプル {#references-slices-and-tuples}

参照型には Tier ごとに明確に定義されたサイズがあります。

| 参照形式 | サイズ | 備考 |
|--------------------|----------|-----------------------------------------|
| `&T`（Tier 0、サイズあり） | 16 バイト | ThinRef — ptr + generation + capabilities |
| `&T`（Tier 0、サイズ不定） | 32 バイト | FatRef — ThinRef + metadata + offset + reserved |
| `&checked T`（Tier 1） | 8 バイト | 生ポインタ |
| `&unsafe T`（Tier 2） | 8 バイト | 生ポインタ |

スライス `&[T]` は常に FatRef 形式（32 バイト）をとります。

タプルは匿名レコードとしてレイアウトされます。

```verum
(Int, Bool).size               // 16 — Int に 8 + Bool に 1 + パディング 7
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## 篩型と型での利用 {#use-in-refinements-and-types}

型プロパティは篩述語や配列境界に組み込むことができます。

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

プロパティは定数であるため、SMT ソルバは検証時にそれらを具体的な数値リテラルとして扱います。

## 例 {#examples}

### アリーナのサイズ計算 {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### リフレクションを用いたデバッグ出力 {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### コンパイル時アサーション {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## 関連項目 {#see-also}

- **[型](/ja/docs/language/types)** — 型の文法。
- **[篩型](/ja/docs/language/refinement-types)** — 述語での `T.size` の使用。
- **[`stdlib/mem`](/ja/docs/stdlib/mem)** — メモリ操作。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — コンパイル時プログラミング。
