---
sidebar_position: 6
title: プロトコル
description: "Verum ドキュメント: プロトコル。"
locale: "ja"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/ja/docs/language/protocols"
---

# プロトコル {#protocols}

**プロトコル（protocol）**は Verum のインターフェース機構であり、型が実装できるメソッドおよび関連型シグネチャの集合です。プロトコルは、ユーザーが求める静的ポリモーフィズムとコンパイラが構成するディスパッチとの橋渡しをします。

## ディスパッチ形式一覧 {#dispatch-forms-at-a-glance}

| 形式 | 構文 | ディスパッチ | 最適な用途 |
|---|---|---|---|
| **静的ジェネリック境界** | `fn f<T: Display>(x: &T)` | 単相化（0 ns） | ホットパス、コレクション、ゼロオーバーヘッド抽象化 |
| **存在型戻り値** | `fn items() -> some I: Iterator<Item = Int>` | プロトコル背後に隠蔽された静的具体型 | 複雑なイテレータやフューチャーアダプタを簡潔に返す場合 |
| **動的プロトコルオブジェクト** | `&dyn Widget`, `Heap<dyn Shape>` | vtable 間接参照 | 異種混合コレクション、プラグイン、実行時拡張性 |
| **コンテキストプロトコル** | `context type Logger is protocol { ... }` | タスクローカル DI（`using [Logger]` / `provide`） | 呼び出しツリー全体で差し替え可能なサービス（DB、Clock、Logger、HTTP） |

## プロトコルの定義 {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` でプロトコルを宣言します。
- メソッドシグネチャは本体なしの `fn name(...) -> ReturnType` を使います。
- **関連型（associated types）**（`type Item;`）により、実装側が型レベルのパラメータを提供できます。
- `Self` は実装する型を指し、`Self.Item` はその関連型を指します。

:::warning{title="protocol P { ... } 単体は文法として誤り"}

文法上、`protocol` には型定義を経由してのみ到達するため、`type P is protocol { ... };` が正規の構文です。次のように書くことは

```verum
public protocol P {           // 文法外
    fn f(&self) -> Int;
}
```

パーサによって依然として受理され、そのファイル内では型検査を通過する場合もありますが、裸の `protocol` 宣言はモジュールインポートを跨いで確実にエクスポートされません。

常に `type P is protocol { ... };` 形式を使用してください。

:::

## 実装 {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

具象レシーバが適用可能な固有メソッドを持つ場合、`g.reading()` のような呼び出しは、プロトコルが同じ名前のメンバを定義していても固有メソッドを選択します。2つの実装の記述順序は選択に影響しません。`T: Sample` を持つジェネリック関数では、検査器は `Sample` によって宣言されたシグネチャを用いて `T` 上の呼び出しを検査します。

具象実装はパラメータおよび結果の宣言された直和型を保持します。そのインスタンスメソッドおよび関連メソッドは同じ直和型の値をやり取りできます。2つの別個の宣言は、同じペイロード型を持つ同じバリアントを列挙していても別々の型として区別されます。

複数のプロトコルが具象レシーバに対して同じメソッドを継承することができます。それらが1つの宣言を参照し、レシーバが1つの実装を持つ場合、返される参照がどこを指すかはその実装によって決まります。たとえば `ListIter<Int>.next()` は元のリスト内への参照を返すことができます。その要素が使用されている間、リストは生存し続けなければなりません。

自動クリーンアップは正規の `core.base.protocols.Drop` 宣言の実装を使用します。修飾付きおよび別名付きのマウントでもその同一性は保持されます。無関係な `Drop` という名前のプロトコルや、`drop` という名前の固有メソッドは自動クリーンアップを登録しません。

## プロトコルの継承 {#protocol-inheritance}

プロトコルは他のプロトコルを拡張できます。

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // マーカー：型は自明にコピー可能。新しいメソッドはなし。
};
```

## デフォルトメソッド {#default-methods}

`PartialEq` は比較メソッドを宣言し、`Eq` は反射律の契約を追加します。

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // デフォルトメソッド — 実装側でオーバーライド可能。
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

本体を持つメソッドは、実装側でオーバーライド可能なデフォルト実装を提供します。本体のないメソッドは実装が必須です。`PartialEq` では `eq` を、`Ord` では `cmp` を実装します。`Eq` の実装は `PartialEq` も満たす必要があり、`Ord` の実装は `Eq` も満たす必要があります。各親プロトコルの義務は、宣言された型引数と関連バインディングを用いて検査されます。

デフォルトメソッドの内部では、`Self.number()` は実装する型が提供するレシーバなしの `number` メソッドを呼び出します。プロトコルはそのメソッドを自身で宣言するか、親から継承できます。呼び出しでは親の適用された型引数および必要な `using` コンテキストが検査されます。2つの親が同じ名前で独立したメソッドを宣言している場合、呼び出しは曖昧になります。

たとえば、整数キーに比較を提供してから反射的な等値性を宣言できます。

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` はデフォルトの比較本体を使用します。マーカー実装の内部に `eq` を配置すると、`PartialEq` 実装が欠落しているという診断が出ます。

## 特殊化 {#specialisation}

ジェネリックな実装には、より具体的なオーバーライドを持たせることができます。

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // ジェネリック版
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy 高速パス
        /* ... */
    }
}
```

コンパイラは毎回のコンパイル時にコヒーレンスフェーズを実行し、`Verum.toml` の `[protocols].coherence`（デフォルトは `strict`、他に `lenient` および `unchecked` が選択可能）によって制御されます。これにより以下の3つの規則が検査されます。

- **重複（Overlap）** — `@specialize` なしで2つの実装が同じ `(protocol, type)` の組に適用されてはなりません。デフォルトの `strict` モードでは、重複する実装は `error<E405>` で拒否されます（`lenient` モードでは警告に格下げされます）。
- **オプトイン（Opt-in）** — 重複する特殊化には `@specialize` を付与しなければなりません。
- **孤児ルール（Orphan rule）** — 実装はプロトコルまたは型のいずれかが定義されている場所に存在しなければなりません（現在は `[coherence]` 警告として報告されます。[コヒーレンス（孤児ルール）](#coherence-orphan-rule)を参照）。

一方で、コヒーレンスフェーズが検査**しない**のは契約の等価性です。特殊化された本体がジェネリック版と同じ契約を満たすことを検証する仕組みはありません。ジェネリック実装と異なる振る舞いをする `@specialize` オーバーライドも受理されるため、両者の互換性を保証するのは開発者の責任です。

## 関連型射影 — `Self.Item` {#associated-type-projections-self-item}

関連型はそれを宣言したプロトコルに属します。この例では、`Samples` が `Item` を宣言し、その子である `Readable` が同じ型を `read` の戻り値として使用します。

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

メソッドの `where` 句は、それを宣言したプロトコルの関連型を使用します。1つの具象型に対して `Supplier` と `Sibling` の両方が `Item` を定義している場合、`where Self.Item: Enabled` を持つ `Supplier` のメソッドは `Supplier` によって選択された型を検査します。プロトコルがインポートされたモジュールから来ている場合も同じ規則が適用されます。

実装が `S: Source` と `P: fn(&S.Item) -> Bool` を宣言する場合、`Source` 境界が `P` への引数を決定します。`Source.Item = Int` かつ `Alternate.Item = Bool` である型に対して、述語は `&Int` を受け取ります。関連型等式は、コンパイラが述語を検査する前に `S` の具象型を供給することができます。

メソッドは、関連型等式によって形状が固定されたアイテムを構造分解できます。`where Self.Piece = (Int, Int)` があれば、`Self.Piece` を読み取るメソッドは `let (left, right) = self.read();` で展開できます。`where Self.Piece = Choice<Int>` があれば、`Choice.Value(value)` と `Choice.Empty` でマッチできます。フィールドの可視性は宣言された直和型に従います。

デフォルトメソッドはそのアイテムを境界付きジェネリック関数に渡すことができます。`fn identity<T: Mark>(value: T) -> T` と宣言された関数に対して、`identity(value)` と `identity<Self.Item>(value)` の両方がメソッドの `Self.Item: Mark` 境界を使用します。

プロトコルメソッドは関連型を制約付きレコードへの引数として使用できます。たとえば、データベースの `Pool` は `type Conn: Connection` を宣言します。`PoolHandle<C>` が `C: Connection` を要求するため、この境界により `acquire` メソッドは `Result` 内で `PoolHandle<Self.Conn>` を返すことができます。
[データベースプールプロトコル](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

`Sample<T>` の場合、`Samples` の実装は `T: Sensor` のときに必ず `Item = T` を設定します。`Readable` の実装における同じ境界によって、その `read` メソッドが要求された型を返すことが確立されます。その境界を削除すると、親の実装が未証明の状態になります。

実装は、プロトコル引数と関連型を置換した後、継承されたシグネチャを含むすべての適用可能なメソッドシグネチャを保持しなければなりません。`Item = Bool` を選択した場合、`Self.Item` を返すメソッドを `Int` を返すメソッドで満たすことはできません。レシーバの所有権および非同期モードも一致している必要があります。メソッドローカルのジェネリック名は異なっても構いませんが、実装側がプロトコルの呼び出し側の義務より強い境界を要求することはできません。これは型適合性を検査するものであり、振る舞いの法則には依然として個別の証明が必要です。

整数の篩型については、メソッドの適合性には同じ基底型と双方向の検査済み含意（implication）が必要です。別々の宣言で `Int{>=0}` を繰り返せば定義域は保持されますが、`Int{>0}` に置き換えると保持されません。サポートされる証明フラグメント外の述語には、同じ宣言済みエイリアスなどの確立された共通の同一性が必要であり、テキストが一致するだけでは不十分です。サポートされる述語と拒否されるケースについては、[自動含意チェック](/ja/docs/language/refinement-types#automatic-implication-checks)を参照してください。

関連型に対する境界は、ジェネリックな呼び出し側にそのメソッドを提供します。`Source` が `type Failure: Render;` と `issue(&self) -> Self.Failure` を宣言し、`Render` が `status` を宣言している場合、`S: Source` で制約された呼び出し側は `sample.issue().status()` を呼び出せます。選択される実装は実際の失敗型に属します。継承された `Source<Int>` 境界は `Render<Int>` の `Int` 引数も保持します。2つの境界が同じメソッドを宣言している場合、非修飾呼び出しは曖昧になります。

### 射影下でのメソッドローカルジェネリクス {#method-local-generics-under-projection}

プロトコルメソッドは独自のジェネリクスを導入でき、同じシグネチャ内でプロトコルの関連型と組み合わせることができます。

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` はイテレータの実装に由来します。各呼び出し側で `U` を選択します。シグネチャ検査は両方のスコープを保持します。VBC（Verum バイトコード）ローワリングでは、レシーバがプロトコル境界を通じて知られており、選択されたメソッドが独自の型パラメータを持つような標準ライブラリの `Rev.fold` 内の `self.iter.rfold(init, f)` などの呼び出しは、現在も拒否されます。

### デフォルトメソッド本体 {#default-method-bodies}

デフォルトメソッド本体は、実装者による後続の絞り込みに対してではなく、宣言された射影サーフェスに対して検査されます。`Maybe<Self.Item>` を返すデフォルト本体はプロトコル宣言時に一度型検査され、実装ごとに再インスタンス化されます。本体は特定の実装者が選択した `Item` に依存することはできません。

## ジェネリック関連型 (GAT) {#generic-associated-types-gats}

関連型は型パラメータまたは値パラメータを取ることができます。GAT はデフォルトで有効になっています（`Verum.toml` で `[protocols].generic_associated_types = true`、`associated_types = true` が必要）。このフラグを無効にしたプロジェクトではジェネリック関連型の宣言が拒否されます。次のプロトコルは各入力型を出力型に写像します。

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

実装は、プロトコルが宣言したのと**同じ数**のパラメータで関連型を束縛しなければなりません。宣言された `type Out<T>` に対して `type Out = Int` を束縛すると、その束縛箇所で適合性エラー（`E405`）が報告されます。

関連型のデフォルトには篩型を含めることができます：`type Size = Int{it > 0};` はデフォルト型に述語を配置します。`:` に続く境界はプロトコル名を指定するものであり、スカラー篩型はプロトコル境界ではありません。関連型宣言では `where` 句をデフォルトの前または後ろに配置できますが、両方の位置に同時に置くことはできません。

### 関連ファミリに対する境界 {#bounds-on-associated-families}

通常の型でパラメータ化されたファミリについて、ソース検査器は受け入れられるすべての引数に対してプロトコル境界と関連型等式を検査します。`type Rows<R>: Stream<Item = R>;` のような宣言は、選択されたファミリが `Stream` を実装し、その `Item` が厳密に `R` であることを約束します。実装側が任意の `R` に対して `Text` のストリームでこれを満たしたり、未宣言の `R: Row` 仮定を必要とする条件付き実装で満たしたりすることはできません。それが API の一部である場合は、プロトコルファミリ自体にその要件を宣言してください。ファミリに結果境界がない場合でも、実装がその要件を強めることはできません。

所有者パラメータ、ファミリパラメータ、およびメソッドパラメータは別個のスコープを持ちます。継承された境界と関連型のデフォルトは、それらを宣言したスコープを用いて検査されます。特殊化可能な実装は、ファミリが約束した関連型等式を保持しなければなりません。証拠が欠落、競合、または未対応の場合は適合性診断が出力されます。

**実装境界（Implementation boundary）：** 通常の型パラメータを持つファミリは、ソース検査および VBC アーカイブ全体を通じて、別個のレシーバスコープとローカルパラメータスコープを保持します。適用時には、結果内の固定型を置き換えることなく、実装独自のローカルパラメータ（リネームされたパラメータやシャドーイングされたパラメータを含む）を置換します。順序が入れ替えられたレシーバパラメータはその同一性を保持します。各適用では引数の数と宣言された定義域が検査され、呼び出し可能オブジェクトの契約を含む実装条件も満たされなければなりません。継承されたファミリは、宣言元プロトコルの実引数を保持します。

アーカイブメタデータは実装ヘッダとファミリのローカルパラメータおよび結果式を保持します。公開とインポートでは宣言元モジュール内でこのシグネチャをエラボレートし、プロトコルとレシーバの所有権、宣言された定義域、および結果境界を検査します。欠落または矛盾する宣言証拠は拒否されます。これらの検査はシグネチャと型適用を検証するものであり、実行時の実装との対応関係には別途検証が必要です。

`type Cell<N: meta Int{>= 0}>;` のような値パラメータは、特定の非負整数によって結果をインデックス付けします。実装が `Cell<M>` を `Indexed<M>` として定義している場合、`Owner.Cell<3>` は型 `Indexed<3>` を持ちます。`Indexed<4>` を要求する呼び出し側は型の不一致を受け取ります。同じ規則がシンボリックインデックスおよび `meta Bool` で宣言されたブールパラメータにも適用されます。実装はプロトコルの宣言された定義域内のすべての値を受け入れなければなりません。コンパイラはライブラリを公開する際およびアーカイブから適用を解決する際にこれらの規則を検査します。

高カインドおよびライフタイムのファミリパラメータは現在もサポートされていません。明示的にプロトコル修飾されたファミリ適用、および検証済み証明のない関連結果の篩型は拒否されます。プロトコル自身の宣言内部での `Self` を通じた継承ファミリへの参照は完全にはサポートされていません。

### ライフタイムは GAT をパラメータ化しない {#lifetimes-do-not-parameterise-a-gat}

パーサは `type Item<'a>` を受理しますが、ソース検査はその関連ファミリパラメータを `E405` で拒否します。これは空のパラメータリストではなく、Rust スタイルのライフタイム量化も提供しません。型に応じて結果が変化するファミリには型パラメータを使用してください。

## 静的ディスパッチと動的ディスパッチ {#static-vs-dynamic-dispatch}

具象レシーバを用いる場合、ジェネリック呼び出しはそのレシーバの型を保持します。`dyn` オブジェクトを用いると、呼び出し側は実行時に異なるレシーバ型を選択できます。関連型等式はその境界を越えてメソッドシグネチャを可視に保ちます。

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` は `R` の境界を用いて呼び出しを検査します。`read_dynamic` では、呼び出し側は `read()` が `Int` を返すことを知っており、オブジェクトが実装メソッドを選択します。`Item = Bool` の実装はどちらの関数にも渡せません。

メソッドが `Self.Item` を返す場合は、オブジェクト上で `Item` を明示的に束縛してください。結果がタプルや別の型の内部に射影を含む場合も同様です。関連型のデフォルトは実装者向けの選択肢を提供し、実装者はそれをオーバーライドできます。レシーバ型 `Self` 自体を返すメソッドには具象レシーバが必要です。

オブジェクト参照は、ジェネリック呼び出し時に宣言されたプロトコル証拠を保持します。`&dyn Reading<Item = Int>` 型のレシーバは `read_static` にも渡すことができます。証拠には、定義元プロトコル、その厳密な関連等式、および宣言された引数を持つ継承境界が含まれます。コンパイラはコンパイル済みライブラリをロードする際にもこれらの要件を保持します。

オブジェクト注釈における位置的なプロトコル引数（`dyn Policy<Int>` など）は、現在 `E405` を生成します。名前付き関連型等式（`dyn Reading<Item = Int>` など）がサポートされている関連型契約を記述します。

VBC ローワリングは、宣言された `Deref` 実装やエイリアスを通じてレシーバを解決する際に完全なプロトコル適用を保持します。オブジェクトの隠れた `Self` はそのオブジェクトにスコープされたままであり、呼び出し側のジェネリックパラメータになることはできません。上記のフロントエンドの制限は引き続き適用されます。一般的な存在型の開放（existential opening）および任意の関連型結果には、それぞれサポートされた宣言証人が必要です。

所有権を持つ動的ペイロードには具象的なランタイムリソース記述子が必要です。インタプリタは、欠落または未解決の宣言証人を `generic ownership requires a resolved declaration witness` で拒否します。プロトコル境界は利用可能な演算を記述するものであり、割り当てレイアウトや破棄プランを確立するものではありません。包含するキャリアは独自に宣言されたリソース契約を保持しなければなりません。借用されたオブジェクトのメソッド呼び出し（束縛された関連型を返すメソッドを含む）は VBC を通じて実行され、シリアライズ後も契約を保持します。

所有権を持つ `Heap<dyn P>` は `Heap.new` で使用された具象型を保持します。所有者がスコープを抜けると、インタプリタとネイティブコードはその具象値（所有フィールドを含む）に対するデストラクタを実行します。ヒープを別の関数に渡すと、同じ所有者が移動します。

### ミュータブルな動的参照 {#mutable-dynamic-references}

直接のミュータブルな動的参照は、`&mut self` で宣言されたメソッドをサポートします。選択された実装は具象レシーバのストレージ上で動作します。`fn measure(&mut self, q: &Quota) -> Int64` のようなメソッドはレシーバを更新し、各呼び出しで渡されたレコードから `q.amount` を読み取ることができます。ミュータブルなオブジェクト参照は、境界が呼び出し対象メソッドを宣言しているジェネリックな `&mut T` パラメータに転送することもできます。

ノミナルコンテナへのミュータブルな参照は、その厳密な型引数を保持します。レコード `type Carrier<T> is { value: T };` に対して、`&mut Carrier<Counter>` を `&mut Carrier<dyn Reading<Item = Int>>` に変換することはできません。そのような参照を許すと、格納された `Counter` を別の実装に置き換えることが可能になってしまうためです。エイリアス、明示的キャスト、および関数値変換でもこの規則が保持されます。これはマネージド、チェック済み、アンセーフの各参照ティアに適用されます。

型消去された参照を通じた値全体のコピーには、未解決のストレージ検査の制限が残っています。`*destination = *source` を代入するジェネリック関数は、具象型が異なる独立して消去されたレシーバを受け入れてしまう可能性があります。メソッドディスパッチ検査とコンテナの不変性は、その操作の正当性を確立しません。参照を通じて値全体をコピーまたは置換する際は、具象的な参照先型を保持してください。

## 否定境界 {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

これは「`T` は `Send` でなければならないが `Sync` であっては**ならない**」と読みます。スレッドごとの単一所有者 API に有用です。

## コンテキストプロトコル {#context-protocols}

プロトコルはコンテキストとして宣言できます。

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

コンテキストプロトコルは、関数によって**要求**（`using [Logger]`）されることも、ロガーバックエンドとして機能する型によって**実装**されることもできます。
**[コンテキストシステム](/ja/docs/language/context-system)** を参照してください。

## コヒーレンス（孤児ルール） {#coherence-orphan-rule}

実装 `implement P for T` は、次のいずれかを満たす場合にのみコヒーレントです。
- 実装を提供する cog がプロトコル `P` を定義している、または
- 実装を提供する cog が型 `T` を定義している。

2つの cog がどちらも `implement P for T` を提供すると下流の呼び出しが曖昧になり、この規則はそれを防ぐために存在します。

`@specialize` なしで同じ具象型に対して同じプロトコルを重複実装した場合は、デフォルトの `strict` モードでは `error<E405>` で拒否されます。重複しない孤児実装（orphan implementation）は現在、関与する cog を挙げてニュータイプラッパーを提案する `[coherence]` 警告を出力します。

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

孤児ルールが厳密に強制されているものとしてコードを書いてください — ニュータイプラッパーが移植性の高い形式です。

## マーカープロトコル {#marker-protocols}

メソッドを持たず、型検査器に事実を伝えるプロトコルです。`core/base/protocols.vr` より：

```verum
type Send  is protocol {};                  // スレッド間を安全に移動可能
type Sync  is protocol {};                  // スレッド間で安全に共有可能
type Copy  is protocol extends Clone {};    // 自明なコピー意味論
type Sized is protocol {};                  // 静的サイズを持つ
type Unpin is protocol {};                  // ピン留めされたまま移動可能
```

コンパイラは証明可能な箇所でこれらを自動導出します。`!Send`、`!Sync` などを用いてオプトアウトできます。
