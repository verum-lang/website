---
sidebar_position: 8
title: 1つのサービスにすべての機能を
description: ほとんどの言語にはなく Verum だけが備える機能群で構築したパッケージレジストリ — それぞれが現実のルールの上で存在意義を発揮します。
locale: "ja"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/ja/docs/guides/one-service-every-feature"
---

# 1つのサービスにすべての機能を {#one-service-every-feature}

パッケージレジストリは、Verum が何のためにあるのかを示す好例です。ここには重要で記述しやすいルールが揃っています。公開されたバージョンは決して後退しないこと、アップロードトークンは 1 回だけ消費されること、署名は必ず記録されること、時刻は暗黙の環境状態ではなく入力であること。以下のすべてのルールは型システムで表現されるかコンパイラによって証明されており、各セクションでは代替手段をとった場合のコストもあわせて示しています。

ここに絵空事はありません。以下のスニペットは、コンパイル済みで実行可能なパッケージレジストリサービスから焦点を絞って抜粋したものであり、紹介する機能に関係しないストレージやヘルパーの定型コードは省略しています。

## 不変条件は型の中に置く {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

*篩型* はその述語を自ら携えています。`Component` は「コンストラクタでバリデーションする `Int`」ではなく、負でない整数そのものであり、コンパイラはこの型が現れるあらゆる箇所でその事実を把握しています。

代替手段はスマートコンストラクタとコメントの組み合わせになりますが、型がその情報を忘れてしまうため、利用箇所ごとに不変条件を再確認しなければなりません。

## 中心となるルールはテストではなく証明する {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` は **すべての** 入力に対して形式検証エンジンによって証明（discharge）されます。テストスイートはサンプリングにすぎませんが、これは網羅的です。

どちらの関数も、レコードレベルの事実を証明境界をまたいで受け渡します。

- `rank` は、*フィールド*に篩を持つレコード（`v.major >= 0`、`v.minor >= 0`、`v.patch >= 0`）を受け取ります。検証器は各フィールドの篩を証明コンテキストへ伝播させるため、`requires` に制約を繰り返し書かなくても線形結合が非負であることが証明されます。
- `bump_patch` はレコードリテラルを返し、事後条件を `result` のフィールド上で記述します。返されるレコードリテラル内の明示的な `field: value` 初期化子が `result` の各フィールドを直接束縛するため、`result.patch > v.patch` も同様に静的に証明されます。

事後条件が成り立たない場合、コンパイラは単に拒否するだけでなく、それを破る具体的な値を返してくれます。

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

これが「証明に失敗しました」と「これが反例です」の違いです。

## トークンの消費はコンパイル時特性とする {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

公開トークンのリプレイ攻撃はサプライチェーン攻撃の一種です。`affine` を付けることで、2 回目の使用はネットワーク越しの先で 2 つ目のリクエストが受理された後に発覚する一意性制約違反ではなく、誤りを書いたその場で**コンパイルエラー**として捕捉されます。

## 監査記録の喪失もコンパイルエラーにする {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum は、ほとんどの言語が混同している 2 つの義務を明確に分離しています。

| 修飾子 | 義務 | 破棄（Drop） |
|---|---|---|
| `affine` | 高々 1 回（at most once） | 許可 — クライアントが中断した場合など |
| `linear` | 厳密に 1 回（exactly once） | **拒否** — 記録が失われてしまうため |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rust のムーブセマンティクスが与えてくれるのは 1 行目だけです。2 行目 — すなわち「黙って破棄されてはならない値」 — は透明性ログが必要とするものであり、まったく別の保証です。

## 純粋かどうかはコンパイラが決定する {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

計算特性 — `Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`Divergent`、`FFI` など — は**関数本体から推論されます**。`pure` はコンパイラが鵜呑みにする約束ではなく、コンパイラが検証する主張です。

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

ここで*拒否されない*ものにも注目してください。`pure fn` は自身のローカル変数への代入を行えます。`let mut acc` に値を蓄積するループは、呼び出し元からそれを観測できないため、対応する fold と同様に純粋です。計算特性は構文ではなく、観測可能な副作用を追跡します。

Haskell ではこの階層化をモナド変換子で手書きします。ここでは推論によって導かれ、注釈はその推論結果と照合されます。

## 時刻は暗黙の事実ではなく入力として渡す {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

`using [Clock]` 節はシグネチャの一部です。読み手は関数がどの環境ケイパビリティを必要とするかを一目で把握でき、テストはテスト対象コードに一切手を加えることなく固定時刻のクロックを供給（provide）できます。

これはフレームワークではなく言語構文としての依存性注入（DI）です。DI コンテナもグローバル変数もリフレクションも不要であり、必要条件が型の中に可視化されます。

## サイズは型の一部である {#a-size-is-part-of-the-type}

レジストリはダイジェストを保存します。完全なダイジェストは 32 バイト、表示用プレビューは 8 バイトであり、これらを取り違えるバグは 2 つのパッケージが同じアドレスを共有する事故につながります。

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

長い方が求められる箇所に短い方を渡すとコンパイルエラーになり、コンパイラはどの幅が食い違ったかを明示します。

```
error<E400>: Type mismatch: expected '32', found '8'
```

実行時アサートでも、定数の上に書いたコメントでも、コードレビューの規約でもありません。C++ はテンプレートでこれに到達する代わりに診断メッセージの読みづらさを代償にし、ほとんどの言語はそもそも到達すらできません。

## 設計に関する主張は宣言として記述する {#a-claim-about-the-design-is-a-declaration}

`requires` と `ensures` は、1 つの関数が約束する内容を記述します。しかし、設計全体が保証すべき事項 — たとえば「再公開によってパッケージが過去のバージョンへ後退することは決してない」という 2 つの操作間の*関係性*に関する主張 — を単一の関数にぶら下げることはできません。

ほとんどの言語では、こうした主張は設計書の中に置かれて陳腐化していきます。ここではコンパイラが証明する宣言として記述できます。

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

2 つ目の宣言は、バージョンを十分な余白のない整数へパックした際にレジストリが踏みがちなルール — すなわち `1.2.1000` が `1.3.0` を追い抜いてはならないというルール — です。定理（theorem）として記述することで、このフィールド幅は定数横のコメントではなく、エンコーディングの*証明済み*プロパティとなります。`rank` 内の `1000` を変更すれば、ビルドが止まります。

失敗し得ない証明は何も証明していないのと同じなので、対照実験も示しておきます。上限を `patch < 2000` に緩めると `patch = 1500` が許容されて主張が成立しなくなり、定理は拒否されます。

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

定理はコンパイル時に証明されます。実行時にそれを動かすものは何もなく、実行されるのは定理が確立した性質に依拠する通常のコードだけです。

## 用途に応じて選ぶ 3 つの参照ティア {#three-tiers-of-reference-chosen-per-use}

レジストリミラーはパッケージのバイト列を配布します。リクエストごとにコピーするのは無駄が多く、かといって生ポインタを渡せばミラーに CVE を生む温床になります。ほとんどの言語は、プログラム全体に対して次のいずれか 1 つを強制します。

- ガベージコレクタ — 安全だが、あらゆる割り当てに対して永続的にコストを払う。
- C — コストはゼロだが、安全性の根拠はレビュー規約の中にしかない。
- Rust — コストゼロかつ安全だが、あらゆる段階でライフタイムを証明可能でなければならず、証明できない形状は表現できない。

Verum はこれを安全なデフォルトを備えた、参照ごとの選択にします。

```verum
type Blob is { name: Text, size: Int };

// Tier 0 — 何も書かなくても、参照は世代チェックされる
pure fn describe(b: &Blob) -> Text { b.name }

// Tier 1 — 証明によってチェックが除去された同じアクセス
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| ティア | 構文 | コスト | 根拠を示す主体 |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` 予算 | ランタイム — 参照外し時の世代比較 |
| 1 | `&checked T` | 0 | コンパイラ — エスケープ解析が証明 |
| 2 | `&unsafe T` | 0 | 開発者自身（明示的に記述） |

`&checked` は `&T` よりも弱い主張ではなく、より強い主張です。コンパイラが証明できない参照は**そのように記述すること自体ができません**。

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

参照ティアの集合も閉じているため、`&totallyfake T` は未知の修飾子として黙って無視されるのではなく、構文エラーになります。

重要なのは負担の方向性です。何も書かなければ Tier 0 になるため、深く考えなかったケースが自動的に安全側へ倒れ、より低コストなティアへ下げる判断は意図的かつ局所的で、読み手にも明確に見える形で行われます。

## これらが組み合わさって生まれるもの {#what-this-adds-up-to}

上記の各機能は、従来別のものが担っていた役割を置き換えています。バリデーションを促すコメント、サンプリングにすぎないテスト、データベース制約、コードレビューの規約、モックフレームワーク、グローバル変数。重要なのは言語に機能が多いことではなく、代替手段が苦し紛れにこなしていた仕事を、それぞれの機能が引き受けているという点にあります。
