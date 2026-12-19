---
sidebar_position: 4
title: "契約"
description: "Verum ドキュメント: 契約。"
locale: "ja"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/ja/docs/verification/contracts"
---

# 契約 {#contracts}

契約は、関数やループに事前条件・事後条件・不変条件を付与します。契約は「これは成り立つはずだ」と「コンパイラが成り立つことを証明した」の架け橋となります。

:::note{title="`verum check` は SMT 証明義務パスを実行しません"}
`verum check` は型チェックを行い、静的に解決できないものは実行時アサーションへフォールバックします — ソルバーを起動しないため、いかなる種類の契約違反も報告できません。`verum verify` が `requires` / `ensures` / 篩型の証明義務を SMT を通じて解決し、違反時にエラーを出せる専用エントリポイントです。契約違反を確認しようとして `verum check` が何も報告しない場合、それは想定通りの動作です — `verum verify` を使用してください。
:::

## 契約節の構文一覧 {#clause-syntax-at-a-glance}

Verum は契約節を 2 つの等価な形式で受け付けます。

**ベア形式（Bare form）** — 各節のキーワードをシグネチャの独立した行に記述します。事前条件ごとにそれぞれ `requires` を、事後条件ごとにそれぞれ `ensures` を指定します。標準ライブラリ全体および `vcs/specs/L1-core/proof/contracts/` 配下の VCS 適合性仕様で用いられているのはこの形式です。

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where` 形式** — 単一の `ensures` を持つ 1 行シグネチャで受け付けられます。

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

現在のコンパイラが課す 2 つの注意点があります。

1. `where requires` はパースされません — 独立したシグネチャ行にベアな `requires` キーワードを使ってください。
2. 各事前条件 / 事後条件にはそれぞれ独自のキーワードが必要です。1 行でカンマ区切りにする記述（例: `requires a, b, c` や `ensures x, y`）はパースに失敗します。節ごとにキーワードを繰り返してください。

## `requires` — 事前条件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

複数の事前条件: `requires` キーワードを繰り返します（1 行でのカンマ区切りは不可）。

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

すべての呼び出し元がすべての `requires` 節の連言を成立させなければならない — というのが本節での主張ですが、テストされた範囲では現在その通りには動作していません。`fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }` をリテラル `0` の引数で呼び出して `verum verify` で直接チェックしたところ、`divide` と呼び出し元の両方が失敗ではなく `Proved` を報告しました。**ここにあったトランスクリプトは修正ではなく削除されました** — もともと実際の `verum verify` の出力形式（ソースにアンカーされた `error[...]` ブロックではなく、生の反例を含む関数単位のレポート）と一致しておらず、主張自体が再現しない以上、「修正済み」トランスクリプトを示すと通過するチェックを失敗するかのように誤認させてしまうためです。呼び出し元側での事前条件成立がそもそも強制されているかどうかは未解決の課題であり、ドキュメントの不備ではありません。

事前条件は篩型と自然に合成できます。上記のコードは次と等価です。

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

事前条件が単一のパラメータに関する場合は篩型形式を、複数のパラメータにまたがる場合や外部状態を参照する場合は `requires` 節を優先して使用してください。

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — 事後条件 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

各 `ensures` キーワードは 1 つの真偽値式を受け取ります。複数の節はキーワードを繰り返すことで連言として結合されます。`result` は戻り値を指します。

## ループの `invariant` と `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** はループ開始時および各反復の終了後に成り立ちます。
- **`decreases`** は各反復で厳密に減少する整礎測度（well-founded measure）であり、停止性を証明します。

明示的な `decreases` がない場合、コンパイラはループの形状（`i += 1` を伴う `while i < n` など）からの推論を試みます。推論が失敗した場合は明示的に指定します。

## `throw` とエラーフレーム {#throw-and-the-error-frame}

`throws(E)` を持つ関数は、エラーケースに対しても契約を保証します。

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## 契約内の `forall` / `exists` {#forall-exists-in-contracts}

有界限量子（bounded quantifiers）は第一級です。

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

非有界限量子（`forall i: Int. ...`）も許可されていますが、証明性能を低下させる場合があり、ソルバーにトリガーが必要になることがよくあります。

## `old()` — 事前状態の参照 {#old-referring-to-prior-state}

ミューテーションを行うメソッドの事後条件では、`old(self.field)` が呼び出し開始時のフィールドの値を参照します。

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## 契約の継承 {#contract-inheritance}

プロトコルは契約を宣言でき、実装はそれらを満たす必要があります。

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

すべての `implement Stack<T> for X` は契約を満たすことが要求され、コンパイラは実装ごと・メソッドごとに 1 つの証明義務を出力します。

## ドキュメントとしての契約 {#contracts-as-documentation}

検証を通過した契約はドキュメントとしても機能します。ドキュメント生成ツール（`verum doc`）はこれらを抽出し、生成されるリファレンスへ出力します。

```verum
/// `from` から `to` へ `amount` を送金します。両口座が異なり、
/// `from` に十分な残高があることを前提とします。
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## 分離論理（選択されたケース） {#separation-logic-selected-cases}

分離表明（separation assertions）は、ヒープセルの厳密な所有権と非交和的な合成を表現します。明示的な SMT API は `verum_smt::separation_logic::SepLogicEncoder` です。これは表明間の含意関係をチェックしますが、それ自体で関数本体のメモリアクセスを証明したり、リプレイ可能なカーネル証明書を提供したりするものではありません。ソースコード上の呼び出しは宣言された意味を保持し、関数名によって空間的意味論が選択されることはありません。

サポートされているコア機能は、空ヒープ、単集合所有権、分離連言、およびスコープ付きスカラー論理を対象としています。一般的な配列分割や再帰的レイアウトは、このエンコーダでは確立されません。正確な意味論、非サポートケース、およびソース統合の境界については、[分離論理](./separation-logic.md)を参照してください。

## 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification)** — 各契約がいつチェックされるか。
- **[篩リフレクション](/ja/docs/verification/refinement-reflection)** — リフレクションされた述語による契約語彙の拡張。
- **[証明](/ja/docs/verification/proofs)** — 契約に手動の解決が必要な場合。
