---
sidebar_position: 7
title: ジェネリクス
description: "型パラメータ、境界、高階型（HKT）、存在型、カインド注釈、コンテキスト多相、ユニバース多相。"
locale: "ja"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/ja/docs/language/generics"
---

# ジェネリクス {#generics}

Verum のジェネリクスは、**型**、**コンパイル時値**、**カインド**、**コンテキスト**、および（まれに）**ユニバースレベル**によって要素をパラメータ化します。このページではすべての形式を順に解説します。

## クイックスタート {#quick-start}

ゼロコストの単相化（monomorphisation）で解決されるレコード（`BoxPair<A, B>`）と制約付き関数（`max_of<T: Ord>`）をパラメータ化します:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## パラメータの種類一覧 {#parameter-kinds-at-a-glance}

| パラメータの種類 | 構文 | 解決タイミング | 実行時コスト |
|---|---|---|---|
| **型** | `<T: Ord>` | コンパイル時に単相化 | 0 ns |
| **メタ / 定数値** | `<N: meta USize>` | コンパイル時定数 | 0 ns |
| **高階型（HKT）** | `<F<_>: Functor>` | コンパイル時の型コンストラクタ | 0 ns |
| **コンテキスト多相** | `<using C>` | 継承 / 伝播される DI セット | 0–30 ns |
| **ランク 2 多相関数** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | 関数型内で全称量化 | 呼び出し元ディスパッチ |
| **ユニバースレベル** | `<universe u>` | コンパイル時階層化（証明） | 0 ns（消去） |

## 型パラメータ {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

慣例として、次のように命名されます。

- `T`, `U`, `V` — 汎用の要素型。
- `K`, `V` — マップのキー / 値。
- `A`, `B`, `C` — カリー化された合成（ファンクタ、トランスデューサ）。
- `E` — エラー型。
- `F<_>`, `G<_>` — 型コンストラクタ（HKT）。
- `I` — イテレータ。`S` — ストリーム。

コンパイラはこれらの慣例を強制しませんが、標準ライブラリはこれに従っています。

## 明示的な型引数 {#explicit-type-arguments}

明示的な型引数は関数名の直後に置きます。呼び出しでは、レシーバ、値引数、または期待される結果型から型引数を推論することもできます。

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

最初の呼び出しでは、`<Int>` がオペランドの型を固定します。2 番目の呼び出しでは、`_i16` 接尾辞が単項マイナス演算を通じて `Int16` を決定します。2 つの値はそれぞれ 8 バイトと 2 バイトを占めるため、`widths()` は `10` を返します。利用可能な制約だけではパラメータが一意に決まらない場合に、明示的な型引数を指定してください。

## 境界 {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

セマンティクスは次のとおりです。

- `T: Bound1 + Bound2` — 共通部分（両方が成り立つ必要があります）。
- `T: !Bound` — **否定**境界。型は `Bound` を実装して**はなりません**。
- `T: Protocol<A, B>` — パラメータ化された境界。
- `T: Protocol<Item = U>` — 関連型束縛を伴う境界。
- `F: fn(Float) -> Float` は、`Float` を 1 つ受け取り `Float` を返す呼び出し可能オブジェクトを要求します。数値微分ルーチンはこの境界を使って、近接した 2 点で引数を呼び出すことができます。コンパイラは呼び出し箇所で引数の個数、パラメータ型、および結果型を検査します。名前付き関数とローカル値をキャプチャするクロージャはどちらも同じシグネチャを満たすことができます。呼び出し側はどちらであっても `f(x)` として呼び出します。

呼び出し可能境界には方向性があります。同期関数は非同期呼び出しの許容枠を満たすことができますが、非同期関数は同期専用の要件を満たすことができません。ネストした呼び出し可能パラメータは反変的に、呼び出し可能結果は共変的に検査されます。その他の構成要素は厳密な型同一性とコンテキスト要件を保持します。これに対し、`where F = fn(A) -> B` は呼び出し可能許容枠ではなく厳密な型等式です。ソースチェッカと保持されたアーカイブ宣言の双方がこの区別を維持します。

プロトコルは自身の型パラメータの 1 つに呼び出し可能境界を課すことができます。たとえば、`Family<A, R: fn(A, A) -> Bool>` は、`A` が `Int` のとき `R` に `fn(Int, Int) -> Bool` を受け入れます。実装と動的プロトコル型も同じ呼び出し可能境界を検査します。第 2 パラメータが `Bool` 型である場合、結果が `Int` である場合、または非同期の呼び出し可能オブジェクトである場合は、この例では失敗します。ジェネリック実装は、一致する独自の呼び出し可能境界を提供できます。

### 関連型境界 {#associated-type-bounds}

プロトコルの関連型を制約します。

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### 条件付き実装 {#conditional-implementations}

実装自体も境界に関してジェネリックにできます。

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` は、`T` が `Display` を実装している**場合にのみ** `Display` を実装します。

### インスタンス化ごとのディスパッチ {#per-instantiation-dispatch}

固有の `implement` ブロックが 1 つ以上の型パラメータを具象型に固定すると、そこで定義されたメソッドは一致するインスタンス化に対して**のみ**到達可能になります。`core.sys.mmio` は、このようにして `MmioRegister<T, MODE>`（および `VerifiedRegister<T, MODE>`）のようなアクセス・タグ付きの型をモデル化しています。

```verum
// `read` は MODE = ReadOnly / ReadWrite / WriteOneToClear のときのみ存在する。
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` は MODE = WriteOnly / ReadWrite / … のときのみ存在する。
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly には `read` がある
    status.write(0x0001);        // ✗ 型チェック時に E400 — ReadOnly には `write` がない
}
```

照合には、選択された実装の完全なレシーバ型が使用されます。

- 実装パラメータはレシーバから推論され、宣言された境界を満たさなければなりません。1 つのパラメータが複数回出現する場合は一致する必要があります。
- 具象引数およびネストした引数は、その宣言上の同一性、参照権限、および呼び出し可能境界を保持します。エイリアスは宣言されたターゲットへ解決されます。
- 値引数はそのスカラーソートおよび宣言されたドメインを保持します。篩述語は双方向で同じ許容値集合を記述していなければなりません。
- 通常の呼び出し箇所の推論変数は推論できます。呼び出し側の全称量化されたパラメータはその同一性を保持し、候補実装によって特殊化されることはありません。

メソッドパラメータは、実装のレシーバパラメータとは独立に、そのメソッド呼び出しから推論されます。

## where 節 {#where-clauses}

境界が複雑になったら、`where` へ移します。

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // 関連型境界
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

1 つの関数には 4 種類の節を重ねることができます — `where` の下に 2 種類（境界 / メタ）、そして 2 種類のコントラクト節（裸のキーワードに加えて、事後条件のための `where ensures`）です。

- `where T: Bound` — ジェネリック制約（`where` キーワードの後）。
- `where meta <expr>` — ジェネリクスに対するコンパイル時述語。
- `requires <expr>` — 事前条件節。裸のキーワードで独立したシグネチャ行に記述します。複数の述語はカンマ区切り（`requires a, b`）にするか、`requires` キーワードを繰り返して記述できます。
- `ensures <expr>` — 事後条件節。裸の形式（`ensures p, q` または `ensures` 節の繰り返し）、あるいは `where ensures <expr>`（カンマ区切りの `ensures` 項目）で記述できます。

`where requires` は構文解析**されません** — 事前条件は常に裸の `requires` キーワードで記述してください。

完全な文法については、[言語/関数](/ja/docs/language/functions#contracts)および[検証 → コントラクト](/ja/docs/verification/contracts)を参照してください。

## メタパラメータ {#meta-parameters}

**メタパラメータ**は、型の同一性に関与するコンパイル時値です。キャリア型が `Int` の値パラメータを宣言するには `N: meta Int` と書きます。型パラメータと値パラメータはそれぞれ宣言された専用の位置を占めます。値が型引数を置き換えたり、型が値引数を置き換えたりすることはできません。

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

各呼び出しは関数自身のパラメータをインスタンス化します。`inferred_call` では `Cell<7>` が `N` を決定し、`forward` では結果が呼び出し側の `M` を保持します。`Cell<1>` と `Cell<2>` は異なる型です。独立に宣言された 2 つのパラメータが、どちらもキャリア型 `Int` を持つことや同じ名前を共有することだけを理由に等しくなることはありません。

固定長配列は、その長さに値パラメータを持たせることができます。`bytes: &mut [Byte; N]` というパラメータが与えられたとき、12 バイト配列を持つ呼び出し側は明示的に `<12>` を指定するか、引数から `N` を決定させることができます。その配列に対して `<16>` を指定すると長さの不一致になります。

### 値ドメイン {#value-domains}

篩は、どの値を渡せるかを制限します。

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

同一性とドメインは別個の証明義務です。

- 定数は宣言された篩を満たさなければなりません。`Extent<-1>` は拒否されます。
- シンボリック引数の宣言ドメインは、要求されるドメインを含意しなければなりません。ここでは `M > 0` と `M >= 7` はどちらも `M >= 0` を導きます。制約のない `M: meta Int` は `Extent<M>` の引数として使用できません。
- 明示的な関数引数と推論された関数引数は、同じドメインを満たさなければなりません。型推論によって篩が免除されることはありません。エイリアスもこれらの義務を保持します。

インラインのメタドメインでは、そのパラメータを明示的に名指しできます。`N: meta USize {N > 0}` では、`N`、`it`、`self` がその同じ値を指します。この束縛はインポート、関数呼び出し、実装スコープをまたいで宣言に紐付けられたままになり、呼び出し側は別のパラメータ名を使用できます。型エイリアスから継承された篩は、そのエイリアス自身の束縛を保持します。明示的な篩束縛子は、宣言された名前のみを束縛します。

シンボリックドメイン検査は、プリミティブ整数パラメータとそれぞれのキャリアの範囲内で厳密に表現される整数リテラルとの比較からなる真偽値の組み合わせをサポートします。未知の述語および未サポートの式は拒否されます。述語テキストが同一であること自体は証明にはなりません。

### 定数ジェネリクス {#const-generics}

レガシー表記の `const N: Int` も値パラメータを宣言します。新しいコードでは `N: meta Int` を優先してください。`const` は既存の宣言のために維持されています。

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### ジェネリック位置での定数式 {#const-expressions-in-generic-positions}

`2 + 3` のような閉じた算術式は、値引数を検査する前に評価されます。既存のパラメータを渡すと、そのパラメータの同一性が保持されます。一般的なシンボリックインデックス算術は表現されません。結果が要求されたドメインを満たす場合であっても、`Extent<N + 1>` や `Extent<N - 1>` は拒否されます。これらを暗黙に `Extent<N>` として扱うことはできません。

関連型ファミリーは、宣言所有のキャリア同一性とドメイン検査を伴う値パラメータ（`meta Int`、`meta Bool`、篩付き値ドメイン、および型と値の混合テレスコープ）もサポートしています。**[プロトコル → ジェネリック関連型](/ja/docs/language/protocols#generic-associated-types-gats)**を参照してください。

### ランタイムとライブラリの境界 {#runtime-and-library-boundaries}

VBC（Verum バイトコード）は、関数シグネチャ、呼び出し、およびバイトコードシリアライズを通じて宣言所有の値パラメータを保持します。明示的な引数、名目型引数からの推論、および別のジェネリック関数からの転送は、同じウィットネススロットを使用します。メソッドのローカルパラメータは、同じ名前を持つ場合であっても、レシーバのパラメータとは別個のまま維持されます。

VBC は整数値引数を符号付き 64 ビットスロットに格納します。宣言が整数型を提供します。したがって、推論された `USize` 次元は、メソッドがそれを転送するときも符号なしの範囲を保ちます。値は宣言された型とスロットの両方に収まらなければなりません。たとえば、`UInt8` は 255 を保持できますが、9,223,372,036,854,775,807 を超える `UInt64` 値はスロットを超過します。

ソースチェッカは現在、`N: meta UInt8` を持つ自由呼び出しにおける `7_u8` のような明示的引数を拒否します。名目レシーバからの推論は正の `USize` 行列次元に対して機能します。

ライブラリのメタデータは、宣言の値パラメータとドメインを保持しなければなりません。消去されたランタイム型ではそれらの保証を確立できません。推論されたパラメータ名や制約のない置換型に頼るのではなく、ソース宣言を欠くメタデータを持つライブラリは再ビルドしてください。

## 高階型（HKT） {#higher-kinded-types-hkt}

型コンストラクタ — 型を受け取る型 — は第一級です。

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` はカインド `Type -> Type` の型コンストラクタです。`F<A>` でそれを適用します。

### 明示的なカインド注釈 {#explicit-kind-annotations}

同値な 2 つの構文があります。

```verum
// プレースホルダ形式:
type Functor<F<_>> is protocol { ... };

// カインド注釈形式:
type Functor<F: Type -> Type> is protocol { ... };
```

より高階のカインドは次のとおりです。

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## 存在型 {#existential-types}

プロトコル境界の背後に具象型を隠蔽します。

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

呼び出し側には「`Int` の*ある*イテレータ」だけが見えます — 反復処理はできますが、具象型は知りません。関連しつつも異なる 3 つの仕組みがあります。

- `some I: P`（戻り値位置）— 存在型そのもの。この関数は境界 `P` の背後に 1 つの具象型を隠蔽します。具象型は関数側が選び、呼び出し側には不透明（opaque）です。
- 通常のジェネリック境界 `<T: P>`（パラメータ位置）— 呼び出し側が具象型を選びます。関数は型ごとに単相化（monomorphise）されます。[静的ディスパッチと動的ディスパッチ](/ja/docs/language/protocols#static-vs-dynamic-dispatch)と同じです。明示的な `<T: P>` パラメータが慣用的なスタイルですが、文法では `implement P`（または文脈上のエイリアス `impl P`）と書く静的プロトコル型も受理します。
- `dyn T` — vtable を介した実行時多相。効率は下がりますが、異種混合コレクションが扱えます。

存在型エイリアス：

```verum
type Plugin is some P: PluginInterface;
```

[言語/型](/ja/docs/language/types#existential-opaque-types)を参照してください。

## 型レベル関数 {#type-level-functions}

コンパイル時に型から型を計算します。

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

右辺はパラメータを用いた型式です。実行すべき関数本体はなく、コンパイラがインスタンス化時に代入を行います。

## コンテキストパラメータ {#context-parameters}

関数は、*どの*コンテキストを使うかについて抽象化できます。

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// 呼び出し側が特殊化する:
forward<Kafka>(msg);
forward<Redis>(msg);
```

コンテキスト多相を使うと、コールバックから呼び出し側へコンテキストを**伝播**する高階コンビネータを書けます。

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // 呼び出し側も C を提供しなければならない
{
    items.iter().map(f).collect()
}
```

## ランク 2 多相 {#rank-2-polymorphism}

型 `fn<R>(...)` を持つフィールドは、あらゆる `R` に対して動作する関数を保持します。各呼び出しは独自のアキュムレータ型を提供します。フィールドは、それらの呼び出しをまたいで同じキャプチャ値を保持できます。

同期的なランク 2 関数は、同じ引数型・結果・コンテキスト要件を持つ `async fn<R>` を受け付けるパラメータへ値渡しできます。`fn<R>` で宣言されたパラメータには同期関数が必要です。

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

どちらの呼び出しも整数要素を消費します。最初の reducer は要素を整数アキュムレータに加算し、2 番目は要素が 7 に等しいときに真偽値を更新します。整数アキュムレータに特殊化された関数を `step` に代入しようとすると、そのフィールドは他のアキュムレータ型も受け入れるため失敗します。

名前 `R` はフィールドの関数型の内部でスコープに入っています。フィールドを構築する際、クロージャパラメータ `sink` はその宣言から型を取得します。

`verum-source-pi-id/1` で検査される依存定理シグネチャでは、ランク 2 関数型が空の値パラメータリストでメタパラメータのみを量化することもできます（例: `fn<i: meta X>() -> E(w(r(i)), w(i))`）。ダミーの実行時引数は不要であり、明示的な項適用（`law(j)`）によって束縛メタパラメータが具体化され、ネイティブ証明リプレイでは `forall i: X. ...` と同一の依存積へとエラボレートされます。詳細は[知識システム検証プロファイル](/ja/docs/verification/knowledge-systems#exact-verum-source-profile)を参照してください。

## ライフタイム / リージョンパラメータ {#lifetime-region-parameters}

文法上は型パラメータが現れ得る場所ならどこでもライフタイムを受け付けるため、次のコードは構文解析を通ります。

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**しかしこれは何も制約しません。** ライフタイム注釈は構文解析された後で破棄されます。`&'static Text` と `&Text` はまったく同じように検査され、注釈同士が食い違うシグネチャも一致するシグネチャとまったく同じように受け入れられます。Verum における参照の安全性は注釈からではなく、コードを読み取る CBGR（ケイパビリティ付き世代参照）とエスケープ解析から導かれます。

書くとしてもドキュメント目的のみにとどめ、コンパイラがその制約を保証してくれる前提では決して使わないでください。保証が存在するのはリージョン*推論*の側です。[参照](/ja/docs/language/references)を参照してください。

## ユニバース多相 {#universe-polymorphism}

ユニバースは、型とそれらを含むユニバースとを区別します。明示的なレベルパラメータには、プロジェクトの型システム設定が必要です。

```toml
[types]
universe_polymorphism = true
```

自由関数は型レベル値のユニバースを保持できます。

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

別の表記でも同じ種類のレベルパラメータを宣言できます。

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

各呼び出しは独立して `u` をインスタンス化します。関数本体の検査では `u` はリジッド（rigid）のまま保たれます。レベルパラメータは通常の型パラメータでも実行時値でもありません。`A: Type(u)` のようなユニバース形成境界やユニバースを含む高ランクシグネチャは受け付けられません。通常の値多相には `fn identity<A>(value: A) -> A { value }` を使用してください。

階層構造、インポートされたシグネチャ、検査付きレベル推論とその限界については、[ユニバース](/ja/docs/language/universes)を参照してください。

## ジェネリックパラメータのデフォルト値 {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

呼び出し側が型引数を省略するとデフォルト値が使われます（なお、`core.collections.Map<K, V>` 自体は 2 つの型パラメータを取り、`DefaultHasher` を使用します）。

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H はデフォルトで DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H は明示的に CustomHasher
```

後続のデフォルト値では先行する型引数を使用できます。たとえば `Packet<A, B = Boxed<A>, C = B>` において `Packet<Int>` と書くと、`B` と `C` の両方が `Boxed<Int>` 型になります。`Packet<Int, Bool>` と書くと `C` は `Bool` 型になります。

`V = S.Item` のようなデフォルト値は、`S` に宣言されたプロトコル境界を通じて `Item` を選択します。これは、具象型が `Item` という名前の関連型を持つ別のプロトコルを実装している場合にも成り立ちます。

## コヒーレンスと孤児規則 {#coherence-and-orphan-rules}

`implement P for T` がコヒーレントであるのは、次の*いずれか*が成り立つ場合のみです。

- `T` が現在の cog で定義されている、*または*
- `P` が現在の cog で定義されている。

これが**孤児規則（orphan rule）**です。2 つの cog が同じ外部型に対して同じプロトコルを非互換な方法で実装してしまうのを防ぎます。

違反は現在、拒否されるのではなく `[coherence]` 警告として報告されます — コードはコンパイルも実行も通ります。診断メッセージと代替の書き方については、[プロトコル → コヒーレンス](/ja/docs/language/protocols#coherence-orphan-rule)を参照してください。

特殊化階層により、*より具体的*な implement ブロックで*より汎用的*なものを上書きできます。

```verum
implement<T: Display> MyProto for T { ... }          // ジェネリックな implement ブロック
@specialize
implement MyProto for Text { ... }                    // T = Text のときこちらが優先される
```

[言語/プロトコル](/ja/docs/language/protocols#specialisation)を参照してください。

## ジェネリック単一化の注意点 {#generic-unification-gotchas}

### `T = U` ではなく `T: U` {#t-u-instead-of-t-u}

`T: U` は境界（*T は U を実装する*）です。`T = U` は等価制約（*T は U と同じ型である*）です。見た目は似ていますが、意味は異なります。

```verum
where T: Into<U>     // T は U に変換できる
where T = U          // T は文字どおり U である（より制約が強い）
```

### 変位（Variance） {#variance}

Verum は型パラメータに対する変位注釈を公開していません。`Container<T>` と `Container<U>` の間の部分型付けには、少数の標準ライブラリ型（`T` に関して共変な `&T`、`T` に関して反変かつ `U` に関して共変な `fn(T) -> U`）を除き、`T = U` が要求されます。これにより型システムをシンプルに保っていますが、その代償として通常なら自動で得られる変換の一部を明示的に書く必要があります。

### 型推論の深さ {#type-inference-depth}

深くネストしたジェネリクスは推論を停滞させることがあります。ソルバがエラーを出した場合は中間型に注釈を付けてください。

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## 関連項目 {#see-also}

- **[型](/ja/docs/language/types)** — 型文法。
- **[プロトコル](/ja/docs/language/protocols)** — 関連型、GAT。
- **[依存型](/ja/docs/language/dependent-types)** — Σ / Π / パス。
- **[ケイパビリティ型](/ja/docs/language/capability-types)** — `T with [...]`。
- **[篩型](/ja/docs/language/refinement-types)** — パラメータ上の篩。
