---
sidebar_position: 3
title: 言語ツアー
description: "Verum ドキュメント：言語ツアー。"
locale: "ja"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/ja/docs/getting-started/tour"
---

# 言語ツアー {#language-tour}

12 分、12 の機能、無駄は一切なし。これは高速な構文サーベイです。すべてのスニペットは疑似コードではなく本物の Verum コードですが、注目する機能に焦点を当てるため、いくつかは意図的に省略しています（たとえば、独自のヘルパー型を省いた非同期の例など）。このページはコピー＆ペースト用のソースではなく地図として扱い、完全な動作版については各セクション下のリンク先の章を参照してください。

## 1. 型と関数 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` はレコードを宣言します。
- 関数本体は式であり、最後の式が返されます。
- 戻り値の式には末尾のセミコロンを付けません。

## 2. 直和型 {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` は直和型を宣言します。
- `Heap<T>` は所有されたヒープ割り当てです。`Tree<T>` は自己参照的であるため、間接参照を用います。
- ワイルドカードフィールド束縛 `..` を用いた直和型に対する `match` です。

## 3. ジェネリクスとプロトコル {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` はインターフェースです。
- `implement<T: Bound> P for X { ... }` は実装を提供します。
- `&Self` がレシーバー型であり、`self:` のような冗長な記述は不要です。

## 4. 篩型 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT が結果の篩述語を検証する
}
```

篩述語は型の一部です。値が無制約から篩付きへと流れる境界で検査され、証明に成功すると実行時には消去されます。SMT ケイパビリティルーター（`verum_smt.BackendSwitcher`）は、述語の理論の組み合わせに基づいて、単一のアダプターまたはポートフォリオのいずれかのバックエンドを選択します。

## 5. 3段階の参照 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 1.2–1.7 ns の CBGR チェック（実測値） */ }
fn proven (x: &checked T) { /* 0 ns — コンパイラが検証済み */ }
fn escape (x: &unsafe T)  { /* 0 ns — 開発者が安全性を保証 */ }
```

まずは `&T` から始め、プロファイリングを行います。エスケープ解析によって参照がダングリングになり得ないことが証明されたら、`&checked T` に昇格させます。`&unsafe T` は、コンパイラが検証できない証明義務があり、かつコード検査によってそれを自ら保証できる場合にのみ使用してください。CBGR（ケイパビリティ付き世代参照）のチェックは `verum_cbgr` に実装されており、設計目標である 15 ns に対して現状で 1.2–1.7 ns と実測されています。

## 6. 明示的なコンテキスト {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

グローバル変数は不要で、`@Autowired` も不要です。コンテキストはシグネチャで宣言され、コールグラフを通じて伝播し、静的に解決された場合は消去されます。

## 7. 非同期処理と構造化並行性 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` と `.await`。
- `nursery { ... }` は構造化並行性のスコープであり、生成されたすべてのタスクは `nursery` が返る前に合流（join）またはキャンセルされます。
- コンテキストは `spawn` を越えて自動的に引き継がれます。

## 8. 検証 {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` は事後条件です。
- `invariant` と `decreases` により、ループの検証が自動的に完了します。
- `@verify(formal)` は SMT レベルの検証を要求します。

## 9. 依存型とキュービカル HoTT {#9-dependent-types-and-cubical-hott}

```verum
/// 依存ペア: 長さインデックス付きリスト。
type Vec is n: Int, data: [Int; n];

/// 依存関数: 戻り値型が引数の値に依存する。
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// キュービカル HoTT の Path 型 — 命題的等価性は型である。
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Σ型（`n: Int, data: [Int; n]`）、Π型（`n` が値である `[Int; n]`）、および Path 型（`HottPath<T>(x, y)` — `x` から `y` へのパスの型）は、篩型や表層言語の他の機能と共存します。カーネルの HoTT レイヤー（`Transport`、`HComp`、`Glue`）は、`verum_smt.cubical_tactic` の簡約規則に接続されています。

:::caution{title="Path 型の後半部分はまだコンパイルできません"}

上記の `HottPath` / `refl` / `I` ブロックは意図された表層構文を示したものであり、動作するサンプルではありません。ファイルにそのままコピーして実行すると、型チェッカーで停止します。

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**問題があるのは言語機能ではなく、同梱の標準ライブラリです。** 同じ構造を独自のファイルに書き出せば、コンパイルして実行できます。

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

これは動作する Path 型としてではなく、*オペコードが動作する様子を確認するための手段*として捉えてください。`let x: Int = myrefl(7);` も受理されて実行され、`7` ではなく `nil` を出力します。（通常の型であれば同じ行は拒否されます。`Wrapped` レコードに対する `let x: Int = wrap(7);` は `expected 'Int', found 'Wrapped'` になります。）推論器にはこれらの名前に対する分岐がないため、宣言された戻り値型が本体に対してまったく検査されません。これはマウントされたバージョンが失敗するのと同じ欠落箇所ですが、エラーを出さずに静かに通ってしまう点だけが異なります。

（なお、各 `@builtin_*` に対して `warning<E0410>: unknown meta-function` が出た状態でコンパイルされ――パーサーの既知メタ関数リストにそれらが登録されていないため――そのまま実行されます。）

失敗しているのはアーカイブ化された `core.math.hott.refl` であり、記録された戻り値型が `Unit` として返ってきてしまいます。`let x: Int = refl(7);` で直接試すと、`expected 'Int', found 'Unit'` という結果になります。残りの仕組みは揃っており、コード生成は `@builtin_*` 呼び出しを `CubicalExtended` VBC（Verum バイトコード）サブオペレーションに結び付け、インタープリタはそのうち 12 個を実装し、`verum_smt.cubical_tactic` が型についての推論を行います。

同じブロック内の Σ型、Π型、`Vec`、および `replicate` は影響を受けず、正常に実行されます。

この制限はアーカイブ化された `core.math.hott.refl` のシグネチャに関するものであり、ソース宣言だけではインポートされた戻り値型が保持されることは保証されません。

:::

## 10. フレームワーク公理 {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ core/ 内のどこにも宣言されていない。
//                                              `Site` は実在するが、この公理名は存在しない。

/// Lurie HTT 6.2.2.7 を信頼された公準として呼び出す定理。
/// この依存関係は `verum audit --framework-axioms` に自動的に現れる。
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` は、その正当化が外部の数学（Lurie HTT、Schreiber DCCT、Connes 再構成、Petz 分類、Arnold–Mather カタストロフィー、Baez–Dolan コヒーレンス）に由来する公理をマークします。6 つの標準ライブラリパッケージに、出典タグ付きの公理が 36 個含まれています。任意の証明コーパスの信頼境界を列挙するには `verum audit --framework-axioms` を実行してください。隠れた公準は一切ありません。

## 11. メタプログラミング {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` は、可視かつ決定的な展開によってインスタンスを生成します。
- `meta fn` はコンパイル時に実行され、`quote { ... }` は衛生的（hygienic）に AST を構築します。

## 12. 信頼カーネル {#12-the-trusted-kernel}

タクティク、SMT による検証、キュービカル簡約、フレームワーク公理、derive による生成コードなど、上記のすべては最終的に証明項を生成します。その証明項は、Verum スタックにおける**唯一の**信頼されたチェッカーである LCF スタイルのカーネル `verum_kernel` によって再検査されます。このカーネルは 1 人のレビュアーが 1 セッションで監査できる規模の予算に抑えられており、すべての型付け規則を固定する広範なライブラリテストスイートを備えています。

```bash
$ verum audit --framework-axioms    # 信頼境界を列挙する
$ cargo test -p verum_kernel        # TCB テストスイートを再実行する
```

カーネルの外側のどこかにバグがあったとしても、「正当なプログラムが拒否された」または「証明書の証明リプレイに失敗した」として現れるだけで、「偽の定理が受理された」ということには決してなりません。**[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** を参照してください。

## 次のステップ {#where-to-next}

上記の各機能には専用の章が用意されています。

- **型**: [/docs/language/types](/ja/docs/language/types)
- **篩型**: [/docs/language/refinement-types](/ja/docs/language/refinement-types)
- **依存型**: [/docs/language/dependent-types](/ja/docs/language/dependent-types)
- **参照とメモリ**: [/docs/language/memory-model](/ja/docs/language/memory-model)
- **コンテキストシステム**: [/docs/language/context-system](/ja/docs/language/context-system)
- **非同期処理**: [/docs/language/async-concurrency](/ja/docs/language/async-concurrency)
- **段階的検証**（9 つの戦略、2 層ディスパッチ）: [/docs/verification/gradual-verification](/ja/docs/verification/gradual-verification)
- **キュービカルと HoTT**: [/docs/verification/cubical-hott](/ja/docs/verification/cubical-hott)
- **フレームワーク公理**（信頼境界）: [/docs/verification/framework-axioms](/ja/docs/verification/framework-axioms)
- **信頼カーネル**（LCF スタイル TCB）: [/docs/architecture/trusted-kernel](/ja/docs/architecture/trusted-kernel)
- **メタプログラミング**: [/docs/language/meta/overview](/ja/docs/language/meta/overview)
