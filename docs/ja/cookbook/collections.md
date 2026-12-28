---
title: コレクション
description: List、Map、Set、Deque、BinaryHeap、BTreeMap — あらゆる操作のためのイディオムとレシピ。
locale: "ja"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/ja/docs/cookbook/collections"
---

# コレクション {#collections}

Verum の標準コレクション（`List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet`）は、一貫した意味論的誠実性（semantic honesty）に基づく命名体系を共有しています。コレクションは `IntoIterator`、`Clone`、`Debug`、`Eq`、`Default` を実装しており、`.iter()` / `.iter_mut()` イテレータを公開します。

各型の規範的な API 仕様については、[`stdlib/collections`](/ja/docs/stdlib/collections) を参照してください。

## 構築 {#constructing}

```verum
// 空のコレクション
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// リテラルと明示的コンストラクタ
let xs = [1, 2, 3, 4, 5];                    // リストリテラル
let ys = [0; 10];                             // 0 を 10 個複製
let zs = List.from([1, 2, 3]);               // 配列からの明示的コンストラクタ

// イテレータから
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// 容量指定のコンストラクタ
let big: List<Int> = List.with_capacity(1024);

// 範囲から
let r: List<Int> = (0..100).collect();
```

`Map`、`Set` なども同様です。

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## アクセス {#access}

以下の呼び出し形式は API リファレンスの抜粋であり、単体で実行できるプログラムではありません。

```verum
xs[0]                                // 範囲外アクセスでパニック
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // キー不在でパニック
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

インデックスやキーが存在しない可能性がある場合は `[]` ではなく `.get` を使ってください。`.get` は `Maybe` を返し、`?` で簡潔に早期リターンできます。

### Map の値と可変アクセス {#map-values-and-mutable-access}

`get` はキーを値渡しで受け取ります。返される `Maybe<V>` はマップのストレージへの借用ではありませんが、`V` の内部に含まれる参照が他のオブジェクトとエイリアスしている可能性はあります。`get_mut` は借用されたキーを受け取り、既存値のスロットへの可変参照を返します。この借用はマップのライフタイム内に収め、挿入・削除・クリア・容量変更・その他のテーブル再構築を行う前に終了させてください。借用構文があるからといって、無効化された参照がすべて検出される保証はありません。

以下の完全な例は、`get` によって返されるスカラー値と `get_mut` を通じた書き込みを対比するものです。これはインタプリタ上で動作します。ネイティブ AOT やその他の Map 操作には別途[サポート上の制限](/ja/docs/stdlib/collections#map-support)があります。

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## 変更操作 {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1)。順序は変わる

map.insert(key, value) -> Maybe<V>  // 古い値を返す
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // 新規挿入なら true
set.remove(value) -> Bool           // 存在していたなら true
```

## entry API {#the-entry-api}

**entry API** は、標準ライブラリが「挿入または更新」のために宣言している形式です。

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

`.contains_key + .get + .insert` を何度も行う代わりに、1 回のルックアップで済みます。

:::warning

**既知の制約:** インタプリタの entry API は不完全です。空のマップだけでなく、要素が入ったマップでも失敗することがあります。インタプリタは別個の `Map` エントリ表現を保持しており、`entry`、`get_key_value`、`remove_entry` などのソースメソッドがそれを確実に読み取れないためです。ここに示す entry のスニペットは宣言された API を説明するものであり、サポートされたレシピではありません。現在のバックエンド境界については [Map サポート](/ja/docs/stdlib/collections#map-support) を参照してください。

基本的なルックアップと更新操作はインタプリタのランタイムパスによって処理されますが、ルックアップが成功しても entry API が機能する裏付けにはなりません。

明示的なルックアップに続けて挿入を行ってください。

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

この方法では 2 回目のルックアップが必要になりますが、不完全な entry API を回避できます。

:::

```verum
// or-insert、or-insert-with、or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// and-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// entry に対するパターンマッチ:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## 反復処理 {#iteration}

すべてのコレクションは反復可能です。

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - 所有権付き T（xs を消費）

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // 所有権付き (K, V)（map を消費）
```

Map において、`iter_mut` と `values_mut` は借用された値を返し、一方で `drain` はエントリを削除して所有権付きの `(K, V)` ペアを返します。テーブル構造を変更する前に、イテレータおよび未解放の借用を終了させてください。イテレータの制限については [Map サポート](/ja/docs/stdlib/collections#map-support) を参照してください。

### コンビネータの連鎖 {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// グループ化はイテレータアダプターではなく `List` のメソッドです（`into_group_map` は
// 存在しません）。`group_by` は直接 `Map<K, List<T>>` を返すため、
// 各グループの件数はそれぞれに対して `len()` を呼ぶだけで求められます。
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## カウント処理 {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

このコードは entry API を使用しているため、上記の [entry API](#the-entry-api) と同じインタプリタ上の制約を受けます。代わりに `fold` 内部で `get_or` + `insert` を使用してください。

あるいは内包表記を使います。

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

（[language/comprehensions](/ja/docs/language/comprehensions) を参照してください。）

## グループ化 {#grouping}

```verum
// `List.group_by(&self, key_fn)` — リスト自身のメソッドであり、最初からマップを返します。
// `into_group_map_by` は存在しません。
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` にはメソッドとは別に 2 つのフリー関数 `group_by` があり、戻り値が異なります。`map.vr` にあるものはイテレータを受け取って `Map<K, List<T>>` を返し、`list.vr` にあるものは `&List` を受け取ってマップではなく連想リスト `List<(K, List<T>)>` を返します。欲しい戻り値の型に応じて選んでください。

または手動で行います。

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

[entry API](#the-entry-api) と同じ制約があります。`get_or` でグループを読み出し、push してから `insert` で戻してください。

## ソート {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // 安定ソート、インプレース
xs.sort_unstable();                   // より高速、非安定
xs.sort_by(|a, b| a.cmp(b));          // カスタム比較関数
xs.sort_by_key(|x| key(x));           // T → K

// ソート済みの新しいリストを生成:
let ys = xs.sorted();                 // クローン + ソート

// BTreeMap/BTreeSet はすでに順序付き — キー順で反復する。
for (k, v) in &btree_map { ... }
```

### 上位 K 件（Top-K） {#top-k}

上位 K 件の最大要素を取り出す場合、`BinaryHeap` を使うと O(n log n) ではなく O(n log k) で済みます。

```verum
// `BinaryHeap` にはすでに `top_k` と `bottom_k` が備わっています。ここに示すのはその実装形式であり、
// `Reverse` ラッパーの使い方を示すために残しています。
// 実際のコードでは `heap.top_k(k)` を使ってください。
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` を使うと最大ヒープが最小ヒープに変わります。`BinaryHeap`（デフォルトは最大ヒープ）+ `Reverse` が定石の Top-K パターンです。

## 重複排除 {#deduplication}

```verum
// 初出順を保持:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// 順序なしの一意要素（ハッシュ Set は順序を保持しない）:
let unique: Set<Int> = xs.iter().cloned().collect();

// ソート順:
xs.sort();
xs.dedup();                           // 連続する重複を削除

// キー指定:
xs.dedup_by_key(|x| x.id);
```

## スライディングウィンドウとチャンク {#sliding-windows-and-chunks}

`List<T>` において、`windows` と `chunks` は即座に評価される `List<List<T>>`（`T: Clone` が必要）を返します。スライス（`&[T]`）では、`&[T]` を生成する遅延イテレータ `Windows<T>` および `Chunks<T>` を返します。

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## 集合演算 {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// 4 つすべてが遅延ビューではなく、即座に構築された `Set<T>` をそのまま返します。
// ここで `.cloned().collect()` を繋ぐイテレータは返りません。
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — 先頭と末尾 {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // 回転
d.rotate_right(3);
```

## BTreeMap — 順序付きマップ {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// 順序付き反復による範囲絞り込み（BTreeMap.range は RangeBounds<K> を要求しますが、
// 組み込みの Range 型はまだこれを実装していません）:
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 と 2
}
```

**順序付きの反復**やソート済みキーの走査（`first_key_value`、`last_key_value`、`keys`、`values`）が必要な場合は `BTreeMap` を使用します。単純なキー検索では `Map`（ハッシュ）のほうが高速ですが、順序は保持されません。

## 容量と再確保 {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // さらに 500 要素分を確保
xs.shrink_to_fit();                   // 未使用領域を縮小
xs.shrink_to(100);                    // 少なくとも 100 まで縮小

let cap = xs.capacity();
let n = xs.len();
```

最終サイズが分かっている場合は事前に領域を確保しておくことで、再ハッシュや再拡張のオーバーヘッドを回避できます。

## メモリレイアウトに関する注意 {#memory-layout-notes}

[意味論的誠実性](/ja/docs/foundations/semantic-honesty)に従い、次の点に留意してください。

- `List<T>` は連続バッファ、リングバッファ、ロープのいずれかであり、プロファイルに基づく最適化によって選択されます。特定のレイアウトに依存しないでください。
- `Map<K, V>` は Swiss-table、B-tree、完全ハッシュのいずれかである可能性があります。
- `Set<T>` の内部実装は `Map<T, ()>` です。
- `Deque<T>` と `BinaryHeap<T>` は名前でその実装方式を明示しています。

`with [...]` 句は**ケイパビリティ**の縮減（attenuation）であり、値がどの用途に使われてよいか（`Read`、`Write`、`Network`、`FileSystem`、または独自に命名したケイパビリティ）を狭めるものであって、メモリ配置を指定するものではありません。

```verum
type ReadOnlyLog is List<Text> with [Read];
```

意味型（semantic types）には**特定の**レイアウトを指定するノブはありません。バイト指向の FFI には[パック済みバイトバッファ構築](../language/types.md#byte-buffers-and-ffi)を使用してください。`[Byte; 64]` のような型だけでは、任意の戻り値のストレージレイアウトは確定しません。`@repr(C)` は FFI 向けにレコードのフィールド順を固定します。サポートされている[配列からリストへの戻り値変換](../language/types.md#returning-an-array-as-a-list)はリスト用ストレージを確保して要素をコピーするため、その結果が生バイト列の連続配置を保証するものではありません。

## 落とし穴 {#pitfalls}

### `xs.remove(i)` は O(n) {#xs-remove-i-is-o-n}

後ろの要素をすべて前へ詰めます。順序を保つ必要がない O(1) の削除には `.swap_remove(i)` を使ってください。

### `map[key]` はキー不在時にパニックする {#map-key-panics-on-missing}

本番コードでは `map[key]` の代わりに `.get(key)` と `match` / `?` を使用してください。

### イテレータの無効化 {#iterator-invalidation}

`List` や `Map` を変更すると、それに対する借用が無効化されます。

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // コンパイルエラー: &xs が有効
```

借用をスコープの外へ出すか、構造を見直してください。

### 読み取りのためにコレクションを `clone()` しない {#don-t-clone-a-collection-to-read}

```verum
// 誤り — 全体をクローンしてしまう:
for x in xs.clone() { ... }

// 正しい:
for x in &xs { ... }
```

## 関連項目 {#see-also}

- **[`stdlib/collections`](/ja/docs/stdlib/collections)** — 規範的な API リファレンス。
- **[`stdlib/base`](/ja/docs/stdlib/base)** — `Iterator`、アダプター。
- **[language/types](/ja/docs/language/types)** — 型文法におけるコレクション型。
- **[内包表記](/ja/docs/language/comprehensions)** — リスト／マップ／集合の内包表記。
- **[ジェネリクス](/ja/docs/language/generics)** — コレクション要素型に関するパラメータ化。
