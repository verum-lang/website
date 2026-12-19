---
sidebar_position: 3
title: "検証済みデータ構造"
description: "ソート済みリストを実装し、そのソート不変条件を SMT で証明します。"
locale: "ja"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/ja/docs/tutorials/verified-data-structure"
---

# 検証済みデータ構造 {#a-verified-data-structure}

**所要時間: 60 分。前提知識: [篩型](/ja/docs/language/refinement-types)、[段階的検証](/ja/docs/verification/gradual-verification)。**

ここでは、ソート済みであることが型システムによって保証されたリスト `SortedList<T>` を構築します。コンパイラは、すべての変更操作が不変条件を保持することを証明します。

## 1. 型定義 {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// 篩型付きのソート済みリスト: すべての操作が `xs[i] <= xs[i+1]` を保持します。
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// 名前付き述語 — SMT にリフレクション可能です。
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

この時点で `SortedList<T>` は `List<T>` の篩（リファインメント）となっており、コンパイラはこの型のすべての値に対して `is_sorted` が成り立つことを要求します。

## 2. 構築 {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // 空のリストには隣接ペアが存在しないため、空虚真（vacuously true）として成立します。
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

コンパイラは両方の `ensures` 節を検査します。空虚な全称量化は即座に解消され、最初の証明はソルバーによって約 8 ms で完了します。

## 3. 挿入 {#3-insertion}

ここが難しいケースです。正しい位置に要素を挿入することでソート順序が保たれることを証明する必要があります。

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

ループ不変条件こそが核となる作業です。各行は次を記述しています。
1. ループインデックスが範囲内であること。
2. 出力の長さが消費済みインデックスの和と等しいこと。
3. ここまでの出力がソート済みであること。
4. 出力内のすべての要素が、`a` の未消費のすべての要素以下であること。
5. `b` についても同様であること。

これら 5 つの不変条件すべてが揃うことで、ソルバーは事後条件を解消できます。（4）と（5）がなければ、末尾への要素追加時に隣接関係の証明ができず失敗します。

## 6. テスト {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

プロパティテストは、篩型付きのコードにおいて特に価値があります。ソルバーの証明をランダムな入力に対して追加検証できるためです。

## 7. 実行 {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal/smt-backend,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal/smt-backend,   9 ms)
   [verify] SortedList.merge       ✓ (formal/smt-backend, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
