---
sidebar_position: 3
title: "検証済みデータ構造"
description: "ソート済みリストを実装し、そのソート不変条件を SMT で証明します。"
locale: "ja"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/ja/docs/tutorials/verified-data-structure"
---

# 検証済みデータ構造 {#a-verified-data-structure}

**所要時間: 60 分。前提知識: [篩型](/ja/docs/language/refinement-types)、[段階的検証](/ja/docs/verification/gradual-verification)。**

ここでは、ソート済みであることが型システムによって保証されたリスト `SortedList<T>` を構築します。コンパイラは、すべての変更操作が不変条件を保持することを証明します。

## クイックスタート {#quick-start}

形式的な SMT 証明を追加する前に、中核となるソート済み挿入の不変条件を `fn main()` で直接実行します。

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## プロジェクトのセットアップ {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

以下に示すように `src/sorted_list.vr` を作成し、`verum verify` を実行して `@verify(formal)` の証明義務を解消します（注: `List<T>` には実行時チェック用の組み込みメソッド `is_sorted(&self)` も用意されていますが、ここでは SMT ソルバーが直接リフレクションできるよう、純粋な自由述語として定義します）。

## 1. 型定義 {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// 篩型付きのソート済みリスト: すべての操作が `xs[i] <= xs[i+1]` を保持します。
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// 名前付き述語 — SMT にリフレクション可能です。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

この時点で `SortedList<T>` は `List<T>` の篩（リファインメント）となっており、コンパイラはこの型のすべての値に対して `is_sorted` が成り立つことを要求します。

## 2. 構築 {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // 空のリストには隣接ペアが存在しないため、空虚真（vacuously true）として成立します。
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

コンパイラは両方の `ensures` 節を検査します。空虚な全称量化は即座に解消されます。

## 3. 挿入 {#3-insertion}

ここが難しいケースです。正しい位置に要素を挿入することでソート順序が保たれることを証明する必要があります。

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point は out[i] >= x となる最初のインデックス i を返します。
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**ソルバーが証明すべき内容**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT バックエンドは次の情報からこれを導き出します。

1. `pos` は `∀ j < pos. xs[j] < x` かつ `∀ j ≥ pos. xs[j] ≥ x` を満たす（`partition_point` のリフレクションされた定義）。
2. 元の `xs` はソート済みである（入力型より）。
3. `i` で場合分けを行う。非自明なケースは、新しい要素と隣接する `i = pos - 1` または `i = pos` の場合のみ。

## 4. 削除 {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

事前条件 `0 <= index < xs.len()` によってインデックス参照の安全性が保証され、ソルバーは 1 要素を削除してもソート順序が保たれることを証明します（残ったどの隣接ペアも、元の入力における順序対から導かれるため）。

## 5. マージ {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

ループ不変条件こそが核となる作業です。各ループは `is_sorted(&out)` と `out.len() == i + j` の両方を保存するために必要な帰納的事実を備えています：
1. ループインデックスが範囲内にとどまること（`0 <= i <= a.len()`、`0 <= j <= b.len()`）、かつメインループ終了時点で少なくとも一方の入力が消費し尽くされていること（`i == a.len() || j == b.len()`）。
2. 出力の長さが消費済みインデックスの和と等しいこと（`out.len() == i + j`）。
3. ここまでの出力がソート済みであること。
4. 出力内のすべての要素が、`a` の未消費のすべての要素以下であること（および `b` にまだ残余要素がある間は `b` についても同様であること）。

両方の末尾ループも長さと上界の不変条件を保持しなければなりません — それらがなければ、ソルバーは `result.len() == a.len() + b.len()` を解消することも、末尾に追加される各要素が `out` の以前の最大値以上であることを証明することもできません。

## 6. テスト {#6-tests}

`verum test` は `tests/` 配下の `.vr` ファイルにあるトップレベルの `@test` および `@property` 関数を検出します。`tests/sorted_list_test.vr` を作成します：

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

`insert_preserves_sort_forall` がプレーンな `List<Int>` を生成し、`insert` を呼ぶ前にそれをソートしている点に注目してください。`@property` ランナーは数値 `Int` の篩（`Int{ it >= 0 && it <= 100 }` など）に対しては有界ジェネレータを自動導出しますが、`is_sorted(self)` のような構造的コレクション述語はパラメータに直接置かれると無制約生成にフォールバックします — 生成された `List<Int>` から有効な `SortedList<Int>` を構築することで、サンプリングされるすべてのケースが事前条件を満たし、クリーンに縮小（shrink）されるようになります。

## 7. 実行 {#7-run}

`verum verify` で形式検証を実行し、`verum test` でユニットテストおよびプロパティテストを実行します：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

デフォルトでは、`@property` は 256 件の生成ケースを実行します（`verum.toml` の `[test].proptest_cases` または `@property(runs = ...)` で設定可能です）。

## トラブルシューティング {#troubleshooting}

`merge` の検証に 5 秒以上かかる場合は、次を試してください。

- `merge` 個別に `@verify(thorough)` へ引き上げます。これにより利用可能なソルバーアダプターとタクティクスベースの証明探索が競合実行され、ネストした `forall` に対しては特化型アダプターの量化子推論の方が高速になることがよくあります。
- 不変条件 4 と 5 を、隣接性を表す別々のヘルパー述語に分割します。
- 証明キャッシュ（デフォルトで有効）を実行間で永続化しておけば、初回の低速なビルドが毎回繰り返されることはありません。

## 学んだこと {#what-you-learned}

- `List<T>` の篩としての `SortedList<T>`。
- リフレクションされた述語 — SMT 定義へと変換される純粋関数。
- `where ensures` による事後条件。
- ループ不変条件: **すべての**帰納ステップを明示する必要があります。
- 停止性のための `decreases`。
- 不変条件を書くのは開発者であり、それを証明するのは SMT ソルバーです。

## 次のステップ {#next}

- **[証明](/ja/docs/verification/proofs)** — SMT だけでは不十分な場合に、証明項を記述する方法。
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — ソルバーアダプターが何をディスパッチするかを決定する仕組み。
- **[篩パターン集](/ja/docs/cookbook/refinements)** — よく使われるイディオム。
