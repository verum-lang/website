---
sidebar_position: 5
title: "言語ツアー"
description: "10 分で巡る Verum ツアー — 型、プロトコル、篩型、参照、コンテキスト、並行処理、検証、メタプログラミング。"
locale: "ja"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/ja/docs/getting-started/tour"
---

# 言語ツアー {#language-tour}

10 分間。11 個のコア機能。無駄を省いた、スピーディな構文の概観です — すべてのスニペットは擬似コードではなく実際の Verum コードですが、後半のセクションのいくつかでは 1 つの機能に焦点を絞るために一部を省略しています。

## 30 秒で試す {#try-it-in-30-seconds}

この自己完結したプログラムを `tour.vr` にコピーし、`verum run --interp tour.vr` を実行してください。

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

以下の 11 個のセクションは案内図として読み、各機能の完全で動作するコードについてはページ末尾のリンク先の章へ進んでください。

## 1. 型と関数 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` はレコード型を宣言します。
- 関数本体は式であり、最後の式が戻り値になります。
- 戻り値となる式の末尾にセミコロンは付けません。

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
- `Heap<T>` は所有権付きのヒープ割り当てです。`Tree<T>` は自己参照型であるため間接参照を用います。
- ワイルドカードフィールド束縛 `..` を使った直和型に対する `match` 式です。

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

- `type P is protocol { ... }` はインターフェース（プロトコル）です。
- `implement<T: Bound> P for X { ... }` が実装を提供します。
- `&Self` がレシーバ型であり、`self:` のような冗長な記述は不要です。

## 4. 篩型 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT が結果に対する篩を検証・解消します
}
```

篩述語は型の一部です。制約のない値から篩型へ値が流れる境界で検査され、証明が成功すれば実行時には消去されます。SMT ケイパビリティルーター（`verum_smt::SmtBackendSwitcher`）が、述語の理論の組み合わせに基づいてバックエンド（単一のアダプタまたはポートフォリオ）を選択します。

## 5. 3 段階参照 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* < 15 ns を目標とする CBGR チェック */ }
fn proven (x: &checked T) { /* 0 ns — コンパイラにより検証済み */ }
fn escape (x: &unsafe T)  { /* 0 ns — 手動の安全性証明が必要 */ }
```

まずは `&T` から始めます。プロファイリングを行い、エスケープ解析によって参照がダングリングになり得ないことが証明されたら `&checked T` に昇格させます。コンパイラが検証できない義務があり、かつ人間による精査でそれを保証できる場合に限り `&unsafe T` を使用してください。CBGR（ケイパビリティ付き世代参照）のチェックは `verum_cbgr` に実装されており、`< 15 ns` の設計予算で動作します。

## 6. 明示的コンテキスト {#6-explicit-contexts}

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

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

グローバル変数はありません。`@Autowired` もありません。コンテキストはシグネチャで宣言され、コールグラフを通じて伝播し、静的に解決された場合は消去されます。

## 7. 非同期と構造化並行処理 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` と `.await`。
- `nursery { ... }` は構造化並行処理のスコープです。スポーンされたすべてのタスクは、`nursery` が返る前に join またはキャンセルされます。
- コンテキストは `spawn` をまたいで自動的に引き継がれます。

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
- `invariant` と `decreases` により、ループが自動的に検証・解消されます。
- `@verify(formal)` は SMT レベルの検証を要求します。Verum は単調な階層に沿って **13 種類の検証戦略**（`runtime`、`static`、`fast`、`complexity_typed`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、`coherent`、`synthesize`）と、監査で追跡されるエスケープハッチ `assume`（証明および公理インベントリは `verum audit --proof-honesty`、外部公準は `verum audit --framework-axioms` で確認可能）を提供しています。[段階的検証](/ja/docs/verification/gradual-verification)を参照してください。

## 9. 依存型と定理 {#9-dependent-types-and-theorems}

依存型により型が値に依存できるようになり、`theorem` 宣言により通常のコードと並べて代数的性質を記述・検証できます。

```verum
/// 依存対（Σ 型）: 長さ添字付きベクタ。
type SizedVec is n: Int, data: [Int; n];

/// 依存関数（Π 型）: 戻り値の型が引数の値に依存します。
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ 型（`n: Int, data: [Int; n]`）と Π 型（`[Int; n]`）は、篩型や通常のジェネリクスと共存します。
- `requires` / `ensures` は、検証対象の契約を関数や定理に直接付与します。
- `proof by ...` は組み込みタクティクを呼び出します — `trivial`、`assumption`、`contradiction`、`intro`/`intros`、`exact`、`apply`、`simp`、`unfold`、`rewrite`、`omega`、`ring`、`field`、`induction`、`cases`、`blast`、`auto`、`smt`、さらに高レベルなドメインタクティク（`cubical`、`category_simp`、`category_law`、`descent_check`）が含まれます。[タクティクカタログ](/ja/docs/reference/tactics)を参照してください。

## 10. メタプログラミング {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` は `Clone`、`PartialEq`、`Eq`、`Hash`、および（空でないレコードに対して）`Ord` と `Default` の決定的なプロトコル実装を生成します。[自動導出実装](/ja/docs/language/meta/derives)を参照してください。
- `meta fn` は Verum と同一の構文および型システムのもとでコンパイル時に実行され、`quote { ... }` は衛生的（hygienic）に AST フラグメントを構築します。
- 組み込みのコンパイル時メタ関数（`@file()`、`@line()`、`@stringify(...)`、`@const(...)`、`@cfg(...)`）はすべて `@` 接頭辞を使用します — Rust スタイルの `!` は一切使いません。

## 11. 信頼カーネル {#11-the-trusted-kernel}

すべての証明作業 — タクティク、SMT による放電（discharge）、キュービカル簡約、および明示的に引用された `@framework(id, "citation")` 公理 — は、Verum のスタックにおいて**唯一の**信頼されるチェッカーである LCF スタイルのカーネル `verum_kernel` によって検査される証明項を生成します。このカーネルは単一レビュワー／単一セッションで監査可能な規模に抑えられており、すべての型付け規則を固定する広範な lib テストスイートが付属しています。

```bash
$ verum audit --framework-axioms    # 仮定された外部公理をすべて列挙します
$ cargo test -p verum_kernel        # 信頼カーネルのテストスイートを再実行します
```

カーネル以外のどこかにあるバグは、必ず「妥当なプログラムの拒否」または「証明書の検証リプレイ失敗」として現れ、「誤った定理の受理」には決してなりません。**[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** を参照してください。

## さらに深く: 形式証明とキュービカル HoTT {#going-deeper-formal-proofs-cubical-hott}

日常的な Verum（レコード、プロトコル、篩型、コンテキスト、および `requires` / `ensures` 契約）に慣れたら、対象ドメインで必要になったときにいつでも、より深い形式検証レイヤーを選択的に導入できます。

- **[形式証明](/ja/docs/verification/proofs)** — 構造的帰納法、計算的（`calc`）連鎖、`have` / `show` ステップ、およびカスタムタクティク。
- **[キュービカル & HoTT](/ja/docs/verification/cubical-hott)** — パス型（`HottPath<T>(a, b)`）、`transport`、`hcomp`、および高次の等式推論のための計算的一価性（computational univalence）。
- **[フレームワーク公理](/ja/docs/verification/framework-axioms)** — `verum audit --framework-axioms` で監査される、出典タグ付きの外部数学的公準。

## 次のステップ {#where-to-next}

上記の各機能には専用の章があります。

- **メンタルモデルとロゼッタストーン**: [/docs/getting-started/mental-model](/ja/docs/getting-started/mental-model)
- **型**: [/docs/language/types](/ja/docs/language/types)
- **篩型**: [/docs/language/refinement-types](/ja/docs/language/refinement-types)
- **依存型**: [/docs/language/dependent-types](/ja/docs/language/dependent-types)
- **参照とメモリ**: [/docs/language/memory-model](/ja/docs/language/memory-model)
- **コンテキストシステム**: [/docs/language/context-system](/ja/docs/language/context-system)
- **非同期**: [/docs/language/async-concurrency](/ja/docs/language/async-concurrency)
- **段階的検証**（13 の戦略 + `assume`、2 層ディスパッチ）: [/docs/verification/gradual-verification](/ja/docs/verification/gradual-verification)
- **形式証明**: [/docs/verification/proofs](/ja/docs/verification/proofs)
- **キュービカル & HoTT**: [/docs/verification/cubical-hott](/ja/docs/verification/cubical-hott)
- **フレームワーク公理**（信頼境界）: [/docs/verification/framework-axioms](/ja/docs/verification/framework-axioms)
- **信頼カーネル**（LCF スタイルの TCB）: [/docs/architecture/trusted-kernel](/ja/docs/architecture/trusted-kernel)
- **メタプログラミング**: [/docs/language/meta/overview](/ja/docs/language/meta/overview)
