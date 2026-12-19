---
sidebar_position: 2
title: コレクション
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap、BTreeSet — 意味論に忠実なすべてのコレクション。"
status: partial
locale: "ja"
canonicalId: "stdlib/collections"
canonicalSha256: "5efe4bc0ba7cdcf8"
slug: "/ja/docs/stdlib/collections"
---

# `core.collections` — リスト、マップ、セット、デック {#core-collections-lists-maps-sets-deques}

意味論に忠実なデータ構造です。利用者はプロトコルに対して記述し、コンパイラが実装を選択します。

## モジュールのステータス {#module-status}

各 `core.collections.*` モジュールには明示的な適合性ステータスが付与されており、現在信頼して使える機能とまだ開発中の機能を判別できます。ステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタプリタ）および `verum test --aot`（Tier 1 LLVM AOT）の双方において、`core-tests/collections/<module>/` で検証されたモジュールの API サーフェスに関する真理値表です。

:::note{title="バックエンドのカバレッジ"}

モジュールのステータスは適合性カバレッジを記録したものであり、インタプリタとネイティブ実行の間ですべてのコレクション操作が一致することを保証するものではありません。モジュールごとの監査では異なるサブセットを対象としているため、実行モードを選択する際は API 固有のバックエンド制限事項を参照してください。

**既知の制限事項:** ネイティブ実行での `List<Byte>` の割り当ては、縮小後に再拡張するパスで無効なハンドルを返すことがあります。そのパスが検証されるまで、本番環境ではネイティブでのバイト列リストのリサイズに依存しないでください。空および非空の `List<Byte>` と `List<Int>` における縮小、プッシュ、予約（reserve）、および値の保持チェックは、インタプリタ上では合格しています。これらの結果は該当する操作を対象としており、すべての `List` メソッドや他のコレクション全体を網羅するものではありません。

:::

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての条件に加え、適合性インベントリが最高評価に設定しているカバレッジ基準を満たしています。具体的には、プロパティテストによって固定された代数的法則、標準ライブラリ横断的な統合の検証、およびそのモジュールの監査指摘事項の反映または対応経路の確立が含まれます。また、インタプリタとネイティブ AOT バックエンドの双方でのエンドツーエンドの検査も必要であり、**stable** のみではこれを意味しません。[共通ステータス規約](./status-convention.md#status-keywords)を参照してください。 |
| **stable** | 対象となるスイートがインタプリタ上で合格しています。ネイティブカバレッジは別途明記する必要があり、このステータスだけではバックエンド間の同等性を保証しません。[共通ステータス規約](./status-convention.md#status-keywords)を参照してください。 |
| **partial** | API の一部のみが計測済みのカバレッジを持ちます。使用する前にバックエンド固有の制限事項を確認してください。テストが合格していることや ignore されていないことだけでは、本番環境での安全性は保証されません。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの不具合によってブロックされているモジュールです。公開 API のテストはまだ合格しておらず、バグの形状を固定するための `@ignore` 付きリグレッションテストのみが存在します。昇格されるまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンスの記述が規範となりますが、モジュールはまだ `core-tests/` 適合性スイートに接続されていません。現在のページはソースコードに基づくベストエフォートのスナップショットであり、実行時の挙動と乖離している可能性があります。 |
| **unverified** | 適合性スイートがこのモジュールに対して実行されていないため、その行の情報は実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` に接続されていますが、結果を要求する生存性チェック導入以降に結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — インタプリタ上での縮小/再拡張および reserve の検査では、`Byte` と `Int` の値が保持されます。ネイティブでのバイト列リスト割り当てはそのパスにおいて安全でないままです（上記のバックエンド制限事項を参照）。その他のメソッドのカバレッジは部分的です。 |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — インタプリタのカバレッジには検索、挿入、削除、および `get_mut` を介した変更が含まれます。Entry 操作、イテレータヘルパー、およびマップのコピーは未完成のままです。[Map のサポート](#map-support)を参照してください。インタプリタの結果によってネイティブカバレッジが保証されるわけではありません。 |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — ユニットテスト、プロパティテスト、統合テスト、および固定リグレッションテストによるカバレッジがあります。`Set.insert` は `Bool` を返し、`Set.union` および `Set.intersection` は CBGR（ケイパビリティ付き世代参照）の参照要素を自動逆参照します。 |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — コンストラクタ、借用クエリ、個数代数、および中断された retain 処理がインタプリタで合格しています。ネイティブ実行では、アフィン型キーの重複挿入で誤った個数が報告されることがあります。[Multiset](#multiset-hash-bag-with-multiplicities)を参照してください。 |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — アクティブな適合性スイートはインタプリタ上でグリーンです。セクション 8〜14 が追加されました（get / ラップアラウンド後の get_mut / contains / clear+refill / with_capacity / 単一要素のエッジケース / 連続した push_front / 空になるまでの drain 後の再補充 / 交互の push-pop）。標準ライブラリの型宣言フィールド順はランタイムインターセプトの割り当てと一致しています。 |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — 構築、各バリアントでの `push_pop` と `replace`、`try_push`、単一要素、いずれの順序での挿入、重複要素、リスト変換、`clear`、および一括 drain がすべてカバーされています。内部実装は生ポインタ読み取りから安全なインデックス付きアクセサへ移行しました。 |
| `btree.vr` | partial | インタプリタはデータが入ったマップに対する挿入、可変検索、削除をサポートしています。テストではルート分割、マージ、およびユーザー定義キーの順序付けを検証しています。[B-tree テスト](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — 借用アクセス、キーによる検索、アフィン要素の安定ソート、連続した chunks、および window イテレータと split イテレータの最初の結果がインタプリタでカバーされています。[スライスユーティリティ](#slice-utilities-slice-vr) |
| `lru.vr` | **partial** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — 最近使用順（recency）、衝突、および所有された置換値がインタプリタでカバーされています。[キャッシュ](#caches) |
| `ttl_cache.vr` | **regression-only** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — 生存中の値の借用、期限切れ判定、パージ、および容量追い出し（eviction）がインタプリタで検証されています。インベントリのステータスは昇格待ちのため `regression-only` のままです。[キャッシュ](#caches) |
| `bloom.vr`          | **regression-only** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — `BloomFilter.try_new` とエラーバリアントがカバーされています。 |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — コンストラクタ、精度定数、エラーバリアント、および `merge` の精度不一致ケースがすべてカバーされています。 |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — 構築とエラー代数がカバーされています。 |
| `reservoir.vr` | **unverified** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) では充填、一様置換、所有権、リセット、およびストリーム数上限について説明していますが、インベントリのステータスは `unverified` です。 |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — 空リングの API サーフェス（`new`、`with_virtual_nodes`、`node_count`、`position_count`、`node_for_key`、`nodes_for_key`、`DEFAULT_VIRTUAL_NODES`）がカバーされています。`add_node` の統合は `Text.from` の到達可能性待ちのため保留中です。 |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — 孤立頂点、多重辺、自己ループ、および借用された辺リストがインタプリタでカバーされています。[グラフコレクション](#graph-collections) |
| `alias_sampler.vr`  | **regression-only** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — `AliasSampler` の構築は乱数生成器（RNG）およびラッパーレコードのレイアウトによりブロックされています。`AliasError` の各バリアントはカバーされています。 |
| `toposort.vr` | **unverified** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [グラフコレクション](#graph-collections) では依存順序、衝突、重複辺、循環、および消費型走査について説明していますが、インベントリのステータスは `unverified` です。 |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — 完全一致検索、前方一致列挙、空キー、およびアフィン値の所有権がインタプリタでカバーされています。[バイトトライ](#byte-trie) |
| `union_find.vr` | 密表現および汎用フォレスト | [共有クエリ、経路圧縮、キー衝突](#unionfindint-and-unionfind-disjoint-set-union) |

### バイトトライ {#byte-trie}

`Trie<V>` は空キーを含む任意のバイトスライスを受け入れます。`insert` は完全一致があった場合に以前の値を返します。`remove` はその値を呼び出し元に移動し、より長いキーへの到達可能性を保ちます。どちらの操作も `Clone` でない値を受け入れます。`contains` は完全一致のキーのみを検査します。

`get`、`longest_prefix`、および `entries_with_prefix` は所有されたコピーを返すため、`V: Clone` を要求します。最長一致プレフィックス検索はフォールバックとして空キーを返すことがあります。プレフィックス列挙は不特定の順序で完全なキーを返し、深い分岐を反復的に走査します。

macOS arm64 環境では、リストを裏付けとする 2048 バイトのキーの挿入・列挙・削除がネイティブコードで動作します。複数の関連キーを格納した後の最長一致プレフィックス検索はフォールトする可能性があります。また、ネイティブコンパイラは固定長配列キーをバイトスライスに変換する際に拒否する場合があります。

### グラフコレクション {#graph-collections}

`AdjacencyList<V, L>` は頂点の挿入順序を保持します。`add_edge` は両端点を登録し、多重辺を挿入順で保持してラベルを辺へ移動します。孤立頂点に対して `out_edges_ref(&v)` は空のリストを含む `Some` を返します。未知の頂点には `None` を返します。辺リストはグラフから借用された状態を保ちます。

`TopoGraph<N>` は異なるノードをそれぞれ 1 回だけ格納します。ノードは `Hash + Eq` を実装します。ハッシュが一致した場合、グラフはキーの等価性を比較します。重複する辺は 1 つの前提条件として数えられます。実行可能になったノードの各波（wave）は頂点の挿入順に従います。循環があると `TopoError.Cycle` を返し、未解決ノード（循環に依存する前提条件を持つノードを含む）の 0 始まりの挿入位置を表す `"node 0"` のようなラベルが含まれます。

`toposort()` は所有されたコピーを返すため、`N: Clone` を必要とします。`append_sorted(&mut output)` はグラフを消費し、元の値を既存の出力プレフィックスの後ろに移動します。循環がある場合、出力全体が変更されずに残ります。

macOS では、多重辺のラベルを検査するネイティブクライアントや、等しいハッシュを持つレコードキーをソートするネイティブクライアントが、インタプリタと異なる結果を返すことがあります。

### コアデータ構造 {#core-data-structures}

| ファイル | 内容 |
|---|---|
| `list.vr` | `List<T>` + アダプタ（`ListIter`、`Drain`、`Chunks`、`Windows`、…） |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`、`OccupiedEntry`、`VacantEntry`、`MapIter`、`Keys`、`Values`、`Drain` |
| `set.vr` | `Set<T>` + `SetIter`、`SetDrain` |
| `multiset.vr` | `Multiset<T>`（厳密に正の重複度を持つハッシュバッグ）+ `MultisetIter`、`MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`、`DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`、`MinHeap<T>`、`HeapDrainSorted`、`Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`、`BTreeSet<T>`、`BTreeEntry`、範囲イテレータ |
| `slice.vr` | スライスユーティリティ — `slice_iter`、`chunks`、`windows`、`split_at` |

### キャッシュと確率的スケッチ {#caches-probabilistic-sketches}

| ファイル | 内容 |
|---|---|
| `lru.vr` | `LruCache<K,V>` — 純粋な容量制限付き LRU |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + エントリごとの TTL |
| `bloom.vr` | `BloomFilter` — 「X は存在するか？」を判定する確率的集合 |
| `hyperloglog.vr` | `HyperLogLog` — 「異なる要素はいくつあるか？」を推定する基数（カーディナリティ）スケッチ |
| `count_min.vr` | `CountMinSketch` — 「X は何回出現したか？」を推定する頻度スケッチ |
| `reservoir.vr` | `Reservoir<T>` — Algorithm R による一様ストリーミングサンプリング |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama 互換の分散リング |

各コレクションは要素型に対して利用可能なプロトコルを宣言しています。たとえば、`List<T>` は `IntoIterator` を実装し、`list.iter()` は `Iterator` を実装する `ListIter<T>` を返します。`Set<T>` は反復処理のために `T: Hash + Eq` を要求します。クローン、比較、およびハッシュの境界については、各コレクションのセクションで説明します。等価性が挿入順序を無視するコレクションでは、挿入順序が異なっていても等しいコレクションは同じハッシュ値を生成しなければなりません。

---

## `List<T>` — 動的配列 {#list-dynamic-array}

### 所有されるストレージと借用される要素 {#owned-storage-and-borrowed-elements}

`List<T>`、`Map<K, V>`、`Set<T>`、および `Deque<T>` は、自身のバッキングストレージを所有します。それらの割り当てポインタ自体は、所有された結果が呼び出し元のローカル変数を借用することを意味しません。コンパイラは、そのストレージと、実際の要素・キー・値の型が保持する参照とを区別します。つまり、`List<Int>` を返すことは、依然として他の値を借用する要素を持つ `List<&Int>` を返すこととは異なります。ネストされたレコードや型エイリアスでもこの区別は保持されます。

割り当てを所有していても、その内部へのビューの生存期間は延長されません。コレクション内部への参照を返すコールバックはコレクションの生存期間を保持しなければならず、参照のコレクションは参照先よりも長く生きることはできません。宣言がコンパイル済み cog に由来する場合も同様の規則が適用されます。同じ短縮名を持つユーザー定義型が標準コレクションのストレージ契約を継承することはありません。

### 操作 {#operations}

末尾へのプッシュおよびポップは償却 O(1) 時間で動作します。インデックスアクセスは O(1) です。途中の位置への挿入は後続要素が移動するため O(n) かかります。

| 操作 | 要素の要件 | 結果 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 各要素をフォーマットし、隣接する要素の間に区切り文字を挿入します。空のリストは空のテキストを生成します。 |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | `T.zero()` から始めて、クローンした要素を左から右へ加算します。 |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | `T.one()` から始めて、クローンした要素を左から右へ乗算します。 |
| `rows.flatten()` | `List<List<T>>`（`T: Clone`） | 各行のクローンされた要素を順番に含む新しい `List<T>` を返します。空の行は要素を追加しません。 |

### 構築 {#construction}

| 操作 | 結果 |
| --- | --- |
| `List.new()` | 空のリストです。周囲の `List<T>` 型注釈から要素型を補完できます。 |
| `List.with_capacity(n)` | 指定された要素数分の領域を持つ空のリストです。割り当てに失敗するとパニックを起こします。 |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>` を返します。負の容量を指定すると `AllocError.CapacityOverflow` になります。 |
| `List.from(array)` | 所有された配列の要素を元の順序でリストに移動します。 |
| `List.from_slice(slice)` | 借用されたスライスの要素をクローンしてリストを作成します。 |

アフィン値を含む配列は `List.from` によって消費されます。要素をクローンして元の配列を保持したい場合は、`List.from_slice(&values[..])` を使用してください。リストは元の値への独立した排他的参照を保持することもできます。

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

予約（reserve）が成功しても長さは変わりません。リストが参照を格納している場合、バッファの拡張はそれらの参照先を保持します。要素スロットへの借用は、バッファを再配置しうる操作の前に終了していなければなりません。特殊化されたコンストラクタは、要素型が参照である場合も含め、`match` 式の中に直接記述できます。

`[1, 2, 3]` は配列リテラルを構築します。`[0; 10]` はその要素を 10 回繰り返します。配列リテラル構築は正規のコレクション宣言と、それがサポートする構築操作を使用します。`List` という名前のユーザー定義型、ジェネリック型引数、または `ArrayCoercible` マーカーだけでは、その操作は付与されません。

`List<T>` を返す関数やクロージャは、直接生成されたパック済み数値配列を拡張可能な新しいリストにコピーできます。この変換には[戻り値境界における特定の制限](../language/types.md#returning-an-array-as-a-list)があり、すべての配列値式や関数引数に適用されるわけではありません。

### 容量とサイズ {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` と `Deque.len()` は、コンテナがアフィン要素を保持している場合であっても `pure fn` から呼び出すことができます。どちらもコンテナを借用し、要素を生存させたままにします。

### アクセス {#access}

| 操作 | 結果 | 範囲外または空の場合 |
|---|---|---|
| `xs[i]` | インデックス `i` の要素 | パニック |
| `get(i)`、`first()`、`last()` | `Maybe<T>` | `None` |
| `get_mut(i)`、`first_mut()`、`last_mut()` | `Maybe<&mut T>` | `None` |

要素をその場で編集するには可変アクセサを使用します。検索が成功すると、呼び出し元はそのスロットへの排他的アクセス権を得ます。借用の最後の使用後であれば、リストは再び拡張したり移動したりできます。負のインデックスに対しても `None` が返されます。

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("missing middle element"),
    };
    assert(xs[1] == 23);
}
```

### 生ポインタ {#raw-pointers}

`xs.as_ptr()` は `*const T` を返します。排他的アクセスがある場合は、`xs.as_mut_ptr()` が `*mut T` を返します。ポインタの使用中は所有者を生存させ続け、割り当てを安定に保ってください。初期化済み範囲には `xs.len()` 個の要素が含まれます。容量がゼロのリストはヌルポインタを返すことがあります。

`List<Byte>.new()`、`List<Byte>.with_capacity(n)`、および出力先が `List<Byte>` と宣言されたリテラルは、連続したバイト列として格納されます。ジェネリックコードでも要素型が `Byte` に解決された場合は同じレイアウトになります。これらのリストは外部関数へ生バイトスパンを渡すために使用できます。

ホストから渡されたリストやバイトコードから読み込まれたリストでは、各バイトがより幅の広い値スロットに保持されていることがあります。両ポインタメソッドは複数要素のスパンを発行する前にストライドを確認します。インデックスアクセス、イテレーション、借用スライスもこれらの広いスロットで動作します。そのようなリストから連続したバイト列を得たい場合は、パックされた所有者を作成して要素をコピーしてください。

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

他の要素型では、外部 API 側でも独自のスカラーまたはレコードのエンコーディングが必要になります。Verum の値スロット割り当てへのポインタは、その割り当ての内部表現をそのまま公開します。

### 変更 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 末尾に要素を 1 つ追加します。 |
| `xs.try_push(value) -> Result<(), AllocError>` | 拡張に失敗するとアロケータエラーを返し、既存の要素と容量を保持します。拒否された値は破棄（drop）されます。 |
| `xs.pop() -> Maybe<T>` | 最後の要素を取り出して移動します。 |
| `xs.pop_front() -> Maybe<T>` | 最初の要素を取り出して移動します。空のリストでは `None` を返します。 |
| `xs.append(&mut other)` | すべての要素を順序通りに末尾へ移動します。空になったリストは容量を保持します。 |
| `xs.split_off(at) -> List<T>` | `at` 以降の接尾辞を新しいリストに移動します。 |
| `xs.extract_if(predicate) -> List<T>` | 条件に一致する要素を新しいリストに移動します。両リストとも元の順序を保持します。述語がパニックした場合、元のリストはすべての要素を保持します。 |
| `xs.insert(index, value)` | 値をリストに移動し、後続の要素を右に 1 つずつずらします。 |
| `xs.remove(index) -> T` | 格納されている要素を取り出して移動し、後続の要素を左にずらします。返された値が保持する参照は、引き続き元の参照先を借用します。 |
| `xs.swap_remove(index) -> T` | `index` にある要素を取り出して移動し、その空きを最後の要素で O(1) 時間で埋めます。 |
| `xs.swap(i, j)` | 2 つの要素をその場で交換します。同じインデックスを指定した場合はリストを変更しません。 |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | イテレータから要素を追加します |
| `xs.retain(\|x\| pred(x))` | 条件に一致する要素のみを保持します |
| `xs.dedup()` | 連続する重複を削除します（T: PartialEq） |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord、高速ですが安定ではありません |
| `xs.reverse()` |  |
| `xs.fill(value)` | 値を借用し、要素ごとに 1 回ずつクローンします。`T: Clone` が必要です。 |
| `xs.fill_with(\|\| make())` | 要素ごとにジェネレータを 1 回呼び出します。空のリストでは 0 回呼ばれます。 |
| `xs.resize(new_len, value)` | T: Clone |

`swap` と `swap_remove` はともに範囲外のインデックスでパニックします。それらの `@noescape &mut self` レシーバにより、リストの排他的借用は呼び出し期間中に限定されます。`List<&Int>` から要素を削除した場合でも、返された参照は元の整数を引き続き借用します。

### スライス操作 {#slicing}

```verum
xs[a..b]              // 範囲外の場合はパニック
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

`T: Clone` に対して、`xs.take(n)`、`xs.skip(n)`、および `xs.slice(start, end)` はそれぞれ独立に所有された `List<T>` を返します。これらは選択された位置ごとに、元の順序で要素の `clone()` を 1 回ずつ呼び出します。結果が空の場合は要素のメソッドを呼び出しません。`slice` の両境界はリストの範囲にクランプされ、終端は排他的（半開区間）です。

### イテレーション {#iteration}

```verum
xs.iter()                 // ListIter<T>      遅延評価、Item = &T
xs.iter_mut()             // ListIterMut<T>   遅延評価、Item = &mut T
xs.into_iter()            // IntoList<T>      遅延評価、Item = T; xs を消費
xs.drain(start, end)      // Drain<T> 削除された範囲を所有、Item = T

xs.chunks(n)              // List<List<T>>    実体化（MATERIALISED）
xs.chunks_exact(n)        // List<List<T>>    実体化、余りは破棄
xs.chunks_exact_remainder(n)  // List<T>      chunks_exact で破棄される部分
xs.windows(n)             // List<List<T>>    実体化
xs.enumerate()            // List<(Int, T)>   実体化
```

所有権を持つリストイテレータはその要素を移動します。`List<(Int, &Int)>` の場合、各ペアは元の整数への参照を保持します。これらのペアを収集すると、両方の参照が元の順序で保持されます。

:::caution{title="一部のメソッドは要素ではなくヒープアドレスを返します"}
`[1, 2, 3, 4]` に対して Tier 0 で検証したところ、以下のような挙動の違いがあり、その境界は直感とは異なる箇所にあります。

| 正しく動作するもの | ポインタや不正な値を返すもの |
|---|---|
| `chunks(2)`、`windows(2)` | `chunks_exact(2)`、`rchunks(2)` |
| `take(2)`、`skip(2)`、`filter`、`find` | `tail()`、`intersperse(0)`、`unique()` |
| `product()`、`is_sorted()`、`xs[i]` | `reduce(+)`、`take_while`、`split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` はヒープ上の無関係な文字列を読み取っています。長さと区切り要素は全体を通して正しいため、スモークテストでは見過ごされがちです（要素の中身だけが誤っています）。

**なぜこのような境界で分かれるのか。** `List` の宣言上のレコードとランタイムのレイアウトが一致していないためです。ランタイムはスロット 0 に `len` を保持しており、レコードのポインタフィールドからインデックス計算を行う標準ライブラリ本体は `Int` をポインタとして解釈してしまいます。正しく動作するメソッドは、インタプリタがネイティブ実装でインターセプト（横取り）しているため、標準ライブラリ本体が実行されません。ポインタに触れる 96 個のメソッドに対して、そのようなインターセプトは 41 個存在します。

この問題が修正されるまでは、上記のインターセプトされたメソッドを使用することを推奨し、リストを返すメソッドに依存する場合は一度出力して結果を確認してください。
:::

`xs.drain(start, end)` は半開区間を即座に削除します。削除された要素が両端から消費されている間も、リスト自体は使用できます。イテレータをドロップすると、残りの各要素が 1 回ずつ解放されます。両境界は `0 <= start <= end <= xs.len()` を満たす必要があります。空の範囲を指定するとリストはそのまま維持されます。

**下のグループはメモリ割り当てを行います。** `List` は `Iterator` を実装していません。`chunks`、`windows`、`enumerate` は `List` 自体のメソッドであり、それぞれ結果を返す前に全体を構築します。そのため、100 万要素のリストに対して `xs.chunks(n)` を呼ぶと、すべてを消費するかどうかに関わらず 100 万要素分のチャンクが割り当てられます。遅延評価版は存在し、`Iterator` を実装している `iter()` を通じて利用できます。

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — 遅延評価
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — 遅延評価
xs.iter().enumerate()     // 遅延評価
```

### 検索 {#searching}

```verum
xs.contains(&value) -> Bool                 // T: PartialEq
xs.position(|x| pred(x)) -> Maybe<Int>
xs.rposition(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### 変換 {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // 新しい List へクローン
```

### 例 {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### 落とし穴 — `swap_remove` は順序を破壊する {#pitfall-swapremove-destroys-order}

`swap_remove(i)` は最後の要素と入れ替えるため O(1) ですが、順序が重要な場合は `remove(i)`（O(n)）を使用してください。

---

## `Map<K, V>` — ハッシュマップ {#map-hash-map}

`K: Hash + Eq` を満たすハッシュマップです。[ソース実装](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)では Robin Hood プロービングを使用していますが、インタプリタは別のランタイム表現を使用しています。それによる API の制限については [Map のサポート](#map-support)を参照してください。

2 つのマップは、含まれるキーが同じであり、対応する各値が等しく比較される場合、挿入順序に関わらず等しいと判定されます。`V: PartialEq` は比較をサポートし、`V: Eq` はさらにマップに反射的な等価性を与えます。キーと値は `Debug` を実装していなくても利用できます。

このセクションのシグネチャや呼び出し例はリファレンス用の抜粋であり、単体で実行可能なプログラムではありません。完全な検索の例については、[コレクションクックブック](/ja/docs/cookbook/collections#map-values-and-mutable-access)を参照してください。

### 構築 {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### サイズ {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### アクセス {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>       // K: Clone が必要
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // 存在しない場合はパニック
```

`get` はキーを値渡しで受け取り、`Maybe` に包んだ `V` を返します。マップの値スロットへの参照を返すわけではありません。これはディープコピーの保証ではなく、参照を含む値は依然として他のオブジェクトとエイリアス関係を持ちえます。`get_mut` はキーを借用し、存在する場合は格納されている値への可変参照を返します。その参照を通じて `*value` を書き換えると、元のマップが更新されます。

エントリの挿入・削除・クリア、容量の予約、縮小、その他テーブルを再構築する操作の前には、マップを生存させ続けた上で返された借用を終了させてください。これらの操作はスロットを削除または再配置する可能性があります。`&mut V` を通じた格納値の変更中であっても、マップ構造への同時変更は許可されません。これは妥当性要件であり、無効になった参照の使用がすべて現在検出されることを主張するものではありません。

### 変更 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // あれば古い値を返す
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter は (K, V) を生成
```

`m.insert_if_absent(key, value)` では、キーが未登録の場合に新しく格納された値への可変参照を含む `Result.Ok` を返します。重複するキーの場合は、格納されているキーと値が保持され、渡された値は `Result.Err` によって呼び出し元へ返却されます。エントリの削除や容量の予約を行う前に、この可変借用を終了させてください。

### Map のサポート {#map-support}

焦点を絞ったインタプリタ検査では、存在するキーおよび存在しないキー、さらに `get_mut` を通じたスカラー値の置換やネストされたバリアント値内部の変更がカバーされており、後続の `get` で変更されたエントリが観測できます。ただし、これにより完全な Map サポートが確立されているわけではありません。

ソース上のメソッドとランタイム表現はまだ単一のエントリレイアウトを共有していません。ソースではキー、値、ハッシュ、プローブ距離を含むスロットを使用しているのに対し、インタプリタはキーと値のペアを格納しています。

entry API や、`get_key_value`、`remove_entry` を含むソースレイアウトにアクセスするその他のメソッドは未完成のままです。失敗は空のマップに限定されません。`get` が成功したとしても、これらのメソッドが同じテーブルを正しく読み取れることは保証されません。イテレータヘルパーやマップのコピーにも、[未解決の不具合](#open-defects-in-collections)に記載されている個別の制限があります。

挿入または更新を行うコードには、`get` または `get_or` の後に `insert` を使用してください。[クックブック](../cookbook/collections.md#the-entry-api)でこのパターンを紹介しています。これらのインタプリタ結果は、ネイティブ AOT のサポート、一般的な entry API のサポート、またはすべての借用無効化ルールの強制を保証するものではありません。

### Entry API — 二重検索なしの挿入または更新 {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// Occupied のみ:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // 古い値を返す
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### イテレーション {#iteration-1}

| メソッド | イテレータ | 要素型 |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; マップを消費 |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; エントリを消費 |

マップの drain に対して `next()` を呼び出すごとに、占有されているキーと値のペアが 1 つ呼び出し元へ移動されます。drain を途中でドロップすると、残りのエントリもドロップされます。空になったマップは、後続の挿入のために容量を保持します。

`keys()` と `values()` はイテレータを返します。進めるには `next()` を呼び出し、終端に達すると `Maybe.None` を返します。`keys_list()` と `values_list()` は所有された値をリストに収集するため、対応する要素型に `Clone` を要求します。キーまたは値イテレータでは、`len()` がまだ取り出せるエントリ数を返します。`next()` が成功するとこのカウントは 1 減少します。空のマップに対するイテレータの長さは 0 です。これらの操作は、要素ありのマップおよび空のマップに対してインタプリタでのカバレッジがあります。

インタプリタは両方のフィールドをその場で読み取り、この例では 76 を計算します。macOS では、ネイティブプログラムはセグメンテーションフォールトで終了します。

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**反復順序は未規定（UNSPECIFIED）です。** `Map` はトゥームストーンを用いたオープンアドレス法であり、`resize` がエントリを移動させるため、順序はハッシュ値と挿入履歴の関数になります。実測例として、`zebra, apple, mango, kiwi` を挿入してキーを反復すると `mango kiwi apple zebra` が得られます。`core/collections/map.vr` にはこれ以外の順序の約束はなく、下記の `Hash` 実装も同じ理由から意図的に順序非依存となっています。順序が必要な場合はキーをソートし、テスト内で `Map` の反復結果をリテラルと比較しないでください。

共有イテレーションは所有権をマップに保持します。アフィン型のキーや値であっても、複数のキーが同じハッシュを共有している場合を含め、返された参照を通じて検査できます。`into_iter()` は各キーと値の所有権を呼び出し元へ移動します。

`iter_mut()` はマップを排他的に借用し、共有キーと可変値をもたらします。返された値への書き込みは、`get()` で観測されるエントリを変更します。`values_mut()` は可変値のみを返します。イテレータと借用エントリの使用が終わるまで、マップを生存させ続けてください。`drain()` はエントリを削除し、所有されたペアを返します。

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Entry API のスケッチ {#entry-api-sketches}

以下のリファレンススケッチは宣言されている entry API を記述したものであり、上記の[インタプリタの制限](#map-support)を前提としています。

```verum
// 単語を数える
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// キーでグループ化する
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// 挿入または更新
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### 落とし穴 — イテレーション中の変更 {#pitfall-mutating-while-iterating}

イテレータの使用中にマップの挿入、削除、クリア、またはリサイズを行わないでください。変更点を収集しておいてイテレーション後に適用するか、`retain` を使用してください。

---

## `Set<T>` — ハッシュセット {#set-hash-set}

`T: Hash + Eq`。

### 構築 {#construction-2}

| コンストラクタ | 結果 |
|---|---|
| `Set.new()` | 空のセット |
| `Set.with_capacity(cap)` | 少なくとも `cap` 個の要素分の領域を持つ空のセット |
| `Set.from(values)` | 配列から重複を除いた値を含むセット |

### サイズとアクセス {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // 格納されている値を返す
```

`s.iter()` はセットを借用し、要素型は `&T` になります。`s.into_iter()` と `s.drain()` はどちらも所有された要素を返します。重複する値を挿入すると `false` を返し、すでに格納されているキーを保持します。要素が `Clone` を実装しているセットをクローンすると、独立したセットが生成されます。macOS では、`Set<Text>` を作成してコピーしたり、カスタムデストラクタを持つキーを格納したりするネイティブプログラムが実行中に終了することがあります。

セットの drain は削除済みのキーをスキップします。終端に達した後の `next()` の呼び出しは `Maybe.None` を返します。

`find(predicate)` は、走査順で最初に一致したキーを含む `Maybe.Some` を返し、どのキーも述語に一致しない場合は `Maybe.None` を返します。返された参照はセットに格納されているキーを借用します。

### 変更 {#mutation-2}

```verum
s.insert(value) -> Bool        // 新規要素なら true
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // 削除 + 格納されていた値を返す
s.replace(value) -> Maybe<T>   // 存在すれば置換
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` は、存在しないキーであれば挿入して `Maybe.None` を返します。等しいキーがすでに存在する場合は、渡された新しいキーを格納し、以前のキーを `Maybe.Some` で返します。`into_list()` はセットを消費し、不特定の順序でそのキーをリストとして返します。リストは格納されていたすべてのキーの所有権を保持します。どちらの操作も、`Hash` と `Eq` を実装するアフィン型キーを受け入れます。

### 集合代数 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — イテレータではなく新しいセット
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**4 つすべてが `Set<T>` を直接返します。** 先行評価（eager）で構築され、たとえば `union` は `self` をクローンしてからもう一方の要素を挿入します。遅延ビューではないため `.collect()` する必要はなく、`Set<T>` には `.copied()` もありません。そのため、それぞれ `T: Clone` を要求します。

`a.extend_from_set(&b)` はキーを追加し、両方のセットに等しいキーが含まれる場合は `a` 側の代表元を保持します。`a.remove_from_set(&b)` は共通のキーを削除します。`a.symmetric_difference_update(&b)` は共通のキーを削除し、`b` のみに含まれるキーを追加します。各更新操作は呼び出し期間中のみソース側のセットを借用します。

その場積集合（in-place intersection）を行う `a.retain_from_set(&b)` は、`b` に等しいキーを持たない `a` のすべてのキーを削除します。残った各キーは受け取り側セット内の元の値を保持します。この操作もアフィン型キーを受け入れます。

### 例 {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### プロトコル実装 {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone   for Set<T>;
implement<T: Hash + Eq>             Default for Set<T>;
implement<T: Hash + Eq>             Eq      for Set<T>;
implement<T: Hash + Eq>             Hash    for Set<T>;  // 順序非依存
implement<T: Hash + Eq + Debug>     Debug   for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display for Set<T>;  // {a, b, c}
```

`Eq` と `Hash` の実装は順序非依存です。同じ要素を持ち挿入順序が異なる 2 つのセットは、等しいと判定され同じハッシュ値を生成します。実装は基盤の `Map<T, ()>` に委譲しているため、セットの意味論はマップの順序非依存な不変条件から自然に導かれます。

---

## `Multiset<T>` — 重複度付きハッシュバッグ {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`。`Set<T>` の一般化であり、各要素は整数型の**重複度（multiplicity）** ≥ 1 を持ちます。すでに存在する値を挿入すると重複度が増加し、削除すると減少し、0 に達するとエントリが削除されます。

`Set<T>` が `Map<T, ()>` を基盤としているのとまったく同じように、`Map<T, Int>` を基盤としています。同じ Robin-Hood ハッシュ法、同じ要素あたり償却 O(1) の操作性能を持ちます。

### 2 つの異なるサイズ概念 {#two-distinct-sizes}

マルチセットには自然な「サイズ」の概念が 2 つあり、どちらも公開されています。

| メソッド | 戻り値 | コスト |
|---|---|---|
| `distinct_len()` | 一意な要素数（= \|台集合（support）\|） | O(1) |
| `cardinality()` | 重複度の合計（Σ カウント） | O(1) — キャッシュ済み |

呼び出し側に選択を強制するため、非推奨の `len()` は**提供されていません**。`Set.len()` の答えは 1 つですが、`Multiset.len()` には 2 つの解釈があり得るため、呼び出し元に明示的に選ばせることで暗黙のサイズ取り違えバグを防いでいます。

### 構築 {#construction-3}

| コンストラクタ | 挙動 |
|---|---|
| `Multiset.new()` | 空のバッグを作成します。 |
| `Multiset.with_capacity(cap)` | 一意なキー数分のバケットを事前確保します。 |
| `Multiset.try_with_capacity(cap)` | バッグまたは `AllocError` を返します。容量オーバーフローでは要求されたサイズが保持されます。 |
| `Multiset.from(values)` | キーの配列を受け取り、各出現回数をカウントします。 |
| `Multiset.from_counts(pairs)` | キーとカウントのペアの配列を受け取ります。正のカウントは合算されます。0 や負のカウントは何も寄与しません。 |

どちらの配列コンストラクタもキーの所有権を取得します。キーには `Hash + Eq` が必要です。借用された検索および削除は、`Clone` 実装を持たないキーでも動作します。

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### アクセス {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicities
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // v の重複度（存在しない場合は 0）
m.contains(&v) -> Bool         // count(v) > 0
```

### 変更 {#mutation-3}

```verum
m.insert(value)            -> Int      // 新しい重複度を返す
m.insert_n(value, n)       -> Int      // n 増加させる; n ≤ 0 は何もしない
m.remove(&value)           -> Int      // 1 減少させる; 0 で飽和
m.remove_n(&value, n)      -> Int      // n 減少させる; 0 で飽和
m.remove_all(&value)       -> Int      // 完全に削除する; 削除した個数を返す
m.clear()
m.retain(|v, count| pred(v, count))    // `cardinality` の整合性を維持
```

失敗可能な対応メソッド（`try_insert`、`try_insert_n`、`try_reserve`）は、拡張時にパニックする代わりに `Result<_, AllocError>` を返します。

### 代数演算 {#algebraic-operations}

(ℕ, +, max, min) 上の標準的なマルチセット代数（Knuth TAOCP §4.6.3）です。

| 演算 | 要素ごとの意味論 | 記法 |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B（マルチセットの直和） |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset` / `is_superset` / `is_disjoint` はマルチセットの定義に従います（それぞれ、すべての要素で重複度が ≤、≥、台集合を共有しない）。

### イテレーション {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — 一意要素 + 重複度
m.distinct_iter()              // Iterator<&T>                  — 一意要素のみ
m.to_list()       -> List<T>   // 重複度に応じて展開（cardinality 個のエントリ）
m.to_count_list() -> List<(T, Int)>   // 展開なしの (要素, 個数)
```

どちらのカーソルも格納されたキーを貸し出します。代数メソッドで別の所有されたバッグを作成したり、`to_list` や `to_count_list` で内容を展開したりするには `T: Clone` が必要です。

`retain` の述語が例外をスローした場合、すでに拒否されたエントリは削除されたままになります。バッグは残存キーの正確な合計重複度を保持します。

macOS では、すでに 2 個存在するアフィン型キーをさらに 3 個追加すると、ネイティブ実行ファイルで誤った重複度が返されることがあります。インタプリタでは 5 が返されます。

### 統計 {#statistics}

```verum
m.mode() -> Maybe<&T>          // 最大重複度を持つ要素（同数の場合は任意に決定）
```

### Multiset と Set の使い分け {#when-to-choose-multiset-vs-set}

* **Set** — 識別・所属判定のみ（"x は存在するか？"）。
* **Multiset** — 頻度カウント（"x は何回出現したか？"）。統計的集計、カウント付き重複排除、MVCC バッグ意味論、単体マルチセット構造、フラクタルホロン（fractal-holon）のサブホロンマルチセットなどに適しています。

### プロトコル実装 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone for Multiset<T>;
implement<T: Hash + Eq>         Eq    for Multiset<T>;   // すべての要素が同じ重複度
implement<T: Hash + Eq + Debug> Debug for Multiset<T>;   // Multiset {a×2, b×3}
```

マルチセットの等価性は構造的です（同じ台集合、同じ要素ごとの重複度）。同じ要素を持ち挿入順序が異なる 2 つのマルチセットは等しく比較されます。

---

## `Deque<T>` — 両端キュー {#deque-double-ended-queue}

リングバッファです。両端でのプッシュ・ポップが O(1) で行えます。

| | |
|---|---|
| `Deque.new()` |  |
| `Deque.with_capacity(cap)` |  |
| `let q = [1, 2, 3]` |  |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = 先頭
q[i]                      // 範囲外の場合はパニック
q.iter() / q.iter_mut() / q.into_iter() / q.drain(range)
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

FIFO（`push_back` + `pop_front`）または LIFO（`push_back` + `pop_back`）として使用できます。

`Deque<&Int>` の先頭から要素を取り出すと、格納されていた参照が返されます。参照先がデックより長生きする場合、その参照もデックより長く生きることができます。キューに入れられたローカル整数への参照を返すことは拒否されます。

`Deque.from_iter(cursor)` はカーソルを消費し、`next()` が返す順序で各要素を末尾に追加します。デックはカーソルが外部値に対して保持していた参照をそのまま保持できます。消費されたカーソル自体への参照はそのストレージより長生きすることになるため拒否されます。

`q.split_off(at)` は `at` 以降の要素を元の順序で新しいデックに移動します。最初の `at` 個の要素は `q` に残ります。分割はアフィン要素をサポートし、`at` が負または `q.len()` を超える場合はパニックします。

`q.truncate(n)` は末尾から余分な要素をドロップし、確保済みの容量を保持します。負の長さを指定するとデックは空になります。

`q.resize(n, &value)` は追加される要素ごとに `value.clone()` を 1 回呼び出します。縮小する場合は末尾から要素をドロップします。`q.intersperse(&separator)` は要素を新しいデックにクローンし、各ペアの間にセパレータのクローンを 1 つ挿入します。クローンはコピー元への参照を保持できるため、借用されたサンプル値は結果内のそのような参照よりも長く生存する必要があります。

`q.fold(seed, step)` は先頭から末尾に向かって要素を走査します。`step` の各呼び出しは直前のアキュムレータを値で受け取り、現在の要素を借用します。空のデックは `seed` を返します。`seed` が保持する参照、要素から借用した参照、またはコールバックにキャプチャされた参照は、それぞれ元の生存期間を維持します。

`q.is_sorted()` は論理的な順序で隣接要素を比較します。`is_sorted_by` に渡す比較関数および `is_sorted_by_key` に渡すキー関数は、元の要素を借用します。これらの操作はアフィン要素でも動作します。

`q.extract_if(predicate)` は先頭から末尾に向かって各要素を走査します。条件に一致する要素をリストに移動し、残りをデックに保持します。どちらも元の順序を保ちます。述語が例外をスローした場合、すべての要素が元のスロットに残ります。

`q.dedup()` は連続する等しい値の並びで最初の要素のみを保持し、削除された個数を返します。`dedup_by` は等価判定を提供し、`dedup_by_key` は直前に保持された要素と現在の要素のキーを比較します。比較関数またはキー関数が例外をスローした場合、デックは元のすべての要素を元の順序で保持します。

---

## `BinaryHeap<T>` / `MinHeap<T>` — 優先度付きキュー {#binaryheap-minheap-priority-queue}

最大ヒープは `BinaryHeap<T>`、最小ヒープは `MinHeap<T>` です。`T: Ord`。

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // O(n) でヒープ化

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // 順不同の drain; HeapDrain
h.drain_sorted()          // ヒープ順で要素を生成; HeapDrainSorted
h.into_sorted_list() -> List<T>   // 昇順; `to_list` はヒープ順を維持
h.iter()                  // 順不同
```

`push_pop(value)` は、ヒープが空であるか、入力値が現在の最大値以上の順位である場合に入力値をそのまま返します。それ以外の場合は古い最大値を返し、入力値をヒープに保持します。`replace(value)` は常に入力値を保持し、以前の最大値を `Maybe<T>` として返します。空でないヒープに対して、`PeekMut.replace(value)` はガードを消費して古い最大値を直接返します。3 つの操作はいずれも返された要素の所有権を移動し、`Ord` を実装するアフィン値を受け入れます。

`BinaryHeap.from_list(items)` はリストを消費し、その既存のメモリ割り当て内で線形時間にヒープを構築します。`into_sorted_list()` はその割り当てのまま昇順に要素を返します。これらの操作および `heap.extract_if(predicate)` はアフィン値を含む要素を移動させます。抽出後、残った要素に対してヒープ順序が復元されます。述語がパニックした場合、ヒープはすべての要素を保持します。

`BinaryHeap.from_iter(cursor)` は要素を収集し、線形時間でヒープを構築します。`extend` と `try_extend` は既存のヒープに要素を挿入します。等しい要素はポップ時にその重複度を保ちます。

`heap.iter()` はヒープ順で要素を走査します。空でない最大ヒープに対して最初に `next()` を呼び出すと、最大要素への参照が得られます。この参照はヒープを借用しており、それを生成したローカルカーソルより長生きできます。

`heap.top_k(k)` は最大の要素群を降順でクローンします。`heap.bottom_k(k)` は最小の要素群を昇順でクローンします。どちらも `k <= 0` の場合は空のリストを返し、重複を含みます。

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### ラッピングによる最小ヒープ {#min-heap-via-wrapping}

「カスタムキーによる最小ヒープ」を実現するには、値を `Reverse<T>` でラップします。

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse((3, "three".to_string())));
h.push(Reverse((1, "one".to_string())));
let Reverse((k, v)) = h.pop().unwrap();  // (1, "one")
```

### プロトコル実装 {#protocol-implementations-2}

| 境界 | プロトコル | 型 | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `Eq` | `BinaryHeap<T>` | 優先度順に要素を比較 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 昇順で要素をハッシュ化 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |

等価性比較およびハッシュ計算は要素の順位付けを行い、ヒープ自体は変更しません。同じ要素と重複度を持つヒープは、挿入順序に関わらず等しく比較され、同じハッシュ値を生成します。

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — 順序付きコレクション {#btreemap-btreeset-ordered}

B-tree は `K: Ord` によって定義された順序でキーを保持します。各ノードは最大 11 個のキーを保持します。ノードがいっぱいになると、挿入時にノードを分割し、中央値のキーとその値を親ノードに移動します。

挿入および削除はキーと値を移動します。アフィン型のキーには `Ord` の実装が必要であり、値もアフィン型にできます。等しいキーを挿入すると格納されている値が置き換えられます。`insert` は以前の値を `Maybe.Some` で返し、エントリ数を保持します。新しいキーの挿入では `Maybe.None` を返します。`get(&key)` は同じ順序付けを使用し、キーが存在しない場合は `Maybe.None` を返します。

`get_mut(&key)` は既存のキーに対する値への可変参照を返します。借用した値を変更するとエントリがその場で更新されます。`remove_entry(&key)` は引数と等しいと判定されたキーを持つエントリを削除します。返されたペアには格納されていたキーとその値が含まれます。どちらの操作もキーが存在しない場合は `Maybe.None` を返します。`pop_first()` は最小のエントリを削除し、`pop_last()` は最大のエントリを削除します。

`iter_mut()` はキーの順序でエントリを走査します。各ペアは同じツリーノードから共有キーと可変値を借用します。キーがそのフィールドの 1 つだけで順序付けられている場合を含め、値の更新は後の `get` から観測できます。

`keys_list()` はキーをクローンし、`values_list()` は値をクローンし、`to_entries()` は各ペアの両方のフィールドをクローンします。3 つのリストはすべてキーの順序に従います。クローンは格納されたエントリのフィールドを借用することがあるため、その参照を使用している間はツリーを生存させ続ける必要があります。

`filter` と `partition` はキーの順序でエントリごとに述語を 1 回呼び出します。フィルタリングは述語を通過したエントリのみをクローンします。`fold` も同じ順序でエントリを走査します。マップされた値は元のエントリのフィールドを借用できます。そのフィールドを使用している間はツリーを生存させ続けてください。

`into_iter()` はツリーを消費し、格納されていたエントリをキーの順序で生成します。マップは `(K, V)` を、セットは `T` を生成します。イテレータをドロップすると残りのエントリもドロップされます。格納されていた参照は、その参照先が生存している間は使用可能なまま残ります。エントリを借用しつつ後の操作のためにツリーを保持したい場合は、`iter()` を使用してください。

`drain()` はマップを空にし、格納されていたキーと値のペアをキーの順序で生成します。drain イテレータがまだ使用されている間でも、マップは新しいエントリを受け入れることができます。`into_keys()` と `into_values()` はマップを消費し、同じ順序で格納されていたキーまたは値を返します。`destination.append(&mut source)` はエントリを `destination` に移動し、`source` を空にします。等しいキーがある場合、`destination` は自身の格納済みキーを保持し、`source` から値を取得します。

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

ここで `previous` は `Maybe.Some(34)`、`current` は `Maybe.Some(73)`、そして `prices.len()` は `1` になります。

### 共通操作（BTreeMap と BTreeSet の双方） {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` |  |
| `.get(&k) / .get_mut(&k)` |  |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 昇順にソート済み |
| `.keys() / .values() / .values_mut()` | マップのみ |
| `.into_iter()` | ツリーを消費して所有されたエントリを生成 |
| `.drain()` | すべてのエントリを drain |
| `.retain(\|k, v\| pred) / \|v\| pred` |  |
| `.clear()` |  |

### 順序操作 {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // 最小
m.last_key_value()  -> Maybe<(&K, &V)>    // 最大
m.pop_first() -> Maybe<(K, V)>
m.pop_last()  -> Maybe<(K, V)>

m.range(lo..hi)                  // 範囲内のイテレータ（共有参照）
m.iter_mut()  m.values_mut()     // 可変イテレーションはマップ全体に対して行う
m.split_off(&key) -> BTreeMap<K,V>   // 2 つの半分に分割
```

### Entry API {#entry-api}

`Map` の entry API と同じ形式です（`or_insert`、`or_insert_with`、`and_modify`、`or_default`）。

### 例 — 時間窓付きメトリクス {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … データを追加 …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### 選択ガイド {#choice-guide}

| 用途 | 使用する型 |
|---|---|
| キー検索（順序不問） | `Map<K,V>`（ハッシュ） |
| キー検索 **＋** 順序付きイテレーション | `BTreeMap<K,V>` |
| 集合の所属判定（順序不問） | `Set<T>` |
| 集合の所属判定 **＋** 順序付きイテレーション / 範囲クエリ | `BTreeSet<T>` |
| FIFO/LIFO キュー | `Deque<T>` |
| 優先度付きキュー | `BinaryHeap<T>`（最小ヒープの場合は `Reverse` でラップ） |
| 「単なるリスト」 | `List<T>` |

---

## スライスユーティリティ（`slice.vr`） {#slice-utilities-slice-vr}

> **ステータス: regression-only**。
> `&[T]` は「連続した `T` の並びへの借用ビュー」を表すソースレベルの型ですが、VBC（Verum バイトコード）ランタイムではスライスレシーバが `List` の種別（kind）を保持するため、`implement<T> [T] { ... }` で宣言されていて `List<T>` には**存在しない**メソッドは CallM 経由でディスパッチされ、`method 'List.<name>' not found` でパニックします。動作するサーフェス（`List<T>` にも並列実装が存在するメソッド）は `--interp` 上で適合性テスト済みです。
>
> | メソッド | 適合性 |
> |---|---|
> | `len`、`is_empty`、`first`、`last`、`get` | green |
> | `slice(a,b)`、`slice_from`、`slice_to`、`split_at` | green |
> | `min`、`max`、`contains` | green |
> | `iter()` → `SliceIter.next()` | green |
>
> スライス専用のサーフェス（`eq_slice`、`cmp_slice`、`to_list`、`binary_search`、`partition_point`、`position` / `rposition`、`is_sorted`、`starts_with` / `ends_with`）は、`&[T]` に固有のランタイム種別を与える（あるいはレシーバの静的型が `&[T]` の場合にコード生成が `CallM` ではなく `Call(Slice.<m>_fid)` を出力するようにする）アーキテクチャ上の修正待ちによってブロックされています。
> 不具合は `core-tests/collections/slice/regression_test.vr` §A–§E に固定されています。

`&[T]` は「連続した `T` の並びへの借用ビュー」を表す共有型です。すべてのコレクションの `.iter()` やインデックス操作は、適切な箇所でスライスを返します。

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // スライディング、サイズ n、WindowsIter
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // サブスライスのイテレータ
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: PartialEq
s.starts_with(&prefix) / s.ends_with(&suffix)
s.as_ptr() / s.as_mut_ptr() -> *const/mut T    // unsafe ブリッジ
```

`List<T>.as_slice()` と `List<T>.as_mut_slice()` は、スライスを受け取る関数と相互運用するための `&[T]` / `&mut [T]` を返します。

### 分割点の両側での要素交換 {#exchanging-elements-across-a-split}

可変スライスに対して `split_at_mut(middle)` を呼ぶと、`middle` より前の部分と `middle` から始まる部分の 2 つを返します。この 2 つの部分は同じ所有者を借用しています。各部分から取り出した要素を同じ呼び出し内で `swap` に渡すことができます。0 で分割すると最初の部分が空になり、長さで分割すると 2 番目の部分が空になります。

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

スライス自体にも `swap(a, b)` メソッドがあります。両インデックスはそのスライスに対する相対位置です。同じインデックスを指定した場合は要素はその場に留まり、いずれかのインデックスがスライスの範囲外の場合は境界チェックのアサーションが発動します。

### 借用スライスの検索と順序付け {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` は借用されたクエリと、各要素から順序付けられたキーを抽出する関数を受け取ります。スライスはすでにそのキーでソートされている必要があります。一致が見つかった場合は一致する要素の 1 つを指す `Result.Ok(index)` を返します。見つからなかった場合は、両端を含む挿入位置を示す `Result.Err(index)` を返します。

`sort_by` と `sort_by_key` は等しい要素の元の順序を保持します（安定ソート）。これらは借用された要素を比較してスワップによって移動させるため、アフィン型の要素やキーも利用できます。一時記憶領域はスライスの長さに比例し、整数の位置を保持します。

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` は元の値を借用し、各要素にクローンして書き込みます。`fill(42)` のような整数リテラルは自動的に借用されます。`copy_from` と `copy_from_slice` はスライスの長さが等しいことと `Copy` 要素であることを要求します。

`rows.as_slice().chunks(2)` は `rows` から借用します。`[11, 13, 17]` に対して `next()` を続けて呼び出すと、`[11, 13]`、次に `[17]`、次に `Maybe.None` が得られます。`rows` が生存している限り、2 番目のチャンクを取得した後でも最初のチャンクを読み取ることができます。インタプリタは `chunks_exact` の最初のチャンク、スライディングウィンドウ、または述語区切りの最初の要素も返します。macOS では、ネイティブコンパイルが `binary_search_by_key` のスライスメソッドターゲットや `sort_by` 内のコンパレータ呼び出しを拒否する場合があります。

---

## 実装の概要 {#implementation-summary}

| コレクション | デフォルト実装 | 備考 |
|---|---|---|
| `List<T>` | 拡張可能な連続バッファ、成長率 = 2 | `@repr(contiguous, growth = N)` で上書き可能 |
| `Map<K,V>` | ソースでは Robin Hood プロービング、インタプリタでは別のストレージ | [Map のサポート](#map-support)を参照。単一の共有エントリ表現はまだ確立されていません。 |
| `Set<T>` | Swiss-set | `Map` と同じ |
| `BTreeMap<K,V>` | 最小次数 6 の B-tree | ノードあたり最大 11 キー |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | `T: Ord` により順序付け |
| `BinaryHeap<T>` | 配列ベースの二分ヒープ | 4 分木ヒープは評価中 |
| `Deque<T>` | リングバッファ | 回転はポインタ更新のみ |

---

## 関連項目 {#see-also}

- **[base](/ja/docs/stdlib/base)** — `Iterator` プロトコルとアダプタ。
- **[text](/ja/docs/stdlib/text)** — `Text`（意味論上の「Unicode スカラーのコレクション」）。
- **[sync](/ja/docs/stdlib/sync)** — ロック用ラッパー（`Mutex<List<T>>` など）。
- **[言語仕様 → パターン](/ja/docs/language/patterns)** — これらの型に対するスライス、レコード、レストパターン。

---

## キャッシュ {#caches}

### `LruCache<K, V>` {#lrucache}

等しいキーを挿入すると値が置換され、以前の値が返されます。`get` は一致したエントリを最も最近使用された位置（MRU）へ移動します。`peek` は位置を変更しません。どちらも所有されたコピーを返すため `V: Clone` を要求します。キーには `Hash + Eq` が必要です。`remove` はアフィン値を含め、格納されていた値を呼び出し元へ移動します。

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 100 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` は読み取り専用の `size()`、`hits()`、`misses()`、および `evicted()` カウンタを提供します。どちらのキャッシュも 1 未満の容量は 1 にクランプし、`clear()` を跨いでもカウンタを保持します。

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` は容量とデフォルトの生存期間を設定します。`insert_with_ttl` は個々のエントリの生存期間を設定します。`get` は単調増加クロックによる期限を確認し、エントリが生存している間は格納された値への参照を返します。明示的に型付けされた `Maybe<&V>` を保持する前にはクエリを束縛しておき、キャッシュを変更する前にその参照の使用を終了させてください。

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` は削除されたエントリ数を返します。期限切れのエントリを削除した検索またはパージは `expired()` を増加させます。容量による追い出しは `evicted()` を増加させます。残りの統計情報は `LruCache` と同じアクセサを使用します。

macOS ネイティブビルドでは、最初の `insert(5, 19)` は両キャッシュで完了し、LRU はサイズ 1 を報告しますが、その後の `get(&5)` がどちらのキャッシュでも誤った結果を返すことがあります。インタプリタでは両方とも 19 を取得できます。

---

## 確率的スケッチ {#probabilistic-sketches}

Bloom / HLL / Count-Min の 3 種セットは、「X は存在するか？」「異なる要素はいくつあるか？」「どのくらいの頻度で出現するか？」に対して有界メモリで応答します。フィルタごとに CSPRNG 由来の鍵を用いた HMAC-SHA256 鍵付きハッシュを使用するため、敵対的入力によっても理論上の誤差境界を超える偏りは生じません。

:::caution{title="3 つとも Tier 0 では構築できません"}
確認済みです。`BloomFilter.new(...)`、`HyperLogLog.new(12)`、および `CountMinSketch.with_target(...)` はいずれもコンストラクタで停止します。

```text
Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

原因は上の段落で説明した CSPRNG 鍵にあります。3 つとも `random.secure.fill_secure` からシードを取得しますが、標準ライブラリ内部からのその呼び出しが解決されません。自分のプログラムから同じ関数を直接呼び出す分には動作し（`fill_secure(&mut buf)` は 4 バイトの `List<Byte>` を 4 バイトとも非ゼロで埋めます）、乱数生成自体には問題がなく、モジュールの結線側に問題があります。これらのコンストラクタに何を渡してもこの問題を回避することはできません。

以下で説明する内容は意図された API サーフェスであり、適合性表が示すエラーバリアントのカバレッジは実際のテストに基づくものですが、通常の実行パスはまだ機能しません。
:::

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // 想定要素数
    1000,      // 目標偽陽性率 × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // アトミックな check-and-set
bf.clear();                                 // 新しい HMAC 鍵を生成
```

Kirsch-Mitzenmacher 二重ハッシュ法を使用します。1 回の HMAC 呼び出し → 2 つの 64 ビット半値 → `h1 + i × h2 mod m` による k 個のプローブオフセットを生成します。典型的な操作時間はエンドツーエンドで ~150 ns です。

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 誤差 0.81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// プロセス間でマージ可能なスケッチは 32 バイトの鍵を共有します。
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

小規模範囲向けの線形計数補正を備えた Flajolet ら（2007）のアルゴリズムです。精度 `p ∈ [4, 16]` によってメモリ量と精度を制御します。p=14 は Redis の PFCOUNT のデフォルト値です。

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// 信頼度 99.9% (1 - δ) で誤差 ≤ 0.1% (ε) — 76 KiB。

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // 過大評価はあり得るが過小評価はしない
```

Cormode & Muthukrishnan（2005）のアルゴリズムです。幅 w = ⌈e / ε⌉、深さ d = ⌈ln(1/δ)⌉ となります。飽和演算を行う u32 セルを使用しているため、40 億回を超える観測が集中するホットアイテムでもラップアラウンドしません。

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` は容量を最小 1 にクランプします。`offer(item)` は最初の `capacity()` 個の要素をそのまま保持します。満杯になった後は、OS の乱数ソースから偏りのない順位（rank）を抽選します。その順位が容量未満であれば、新しい要素がそのスロットを置き換えます。戻り値はこの `offer` によって要素が保持されたかどうかを示します。`n` 個の要素を観測した後、各要素が保持される確率は `min(1, capacity / n)` となります。

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` は保持されているサンプル数をカウントし、`seen()` は入力が破棄された呼び出しも含めて受け付けた `offer` の呼び出し回数をカウントします。このカウンタは `UInt64` の全範囲をサポートします。`UInt64.MAX` 回の観測後にさらに要素を `offer` すると、サンプルが変更される前にパニックします。

`reset()` は保持されている要素をドロップし、容量を保ったままカウントを 0 にリセットします。`take()` はリザーバを消費し、アフィン型レコードを含むサンプルを所有された `List<T>` へ移動します。サンプル要素は `Clone` を必要としません。

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // デフォルト 160 仮想ノード (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama 互換の位置導出を行います。仮想ノードの位置は `sha256(node_name + "-" + decimal(vnode_idx))[..8]` をリトルエンディアンの u64 として計算します。memcached Ketama、Redis ring_hash、および Envoy の `ring_hash` ロードバランサとワイヤー互換性があります。

ノードを 1 つ追加または削除した際に移動するエントリは `key_count / node_count` のみです（コンシステントハッシングの性質）。`nodes_for_key(key, N)` は優先順に N 個の異なるノードを返します（最初にプライマリ、続いてレプリカ）。

---

## `UnionFindInt` と `UnionFind<T>` — 素集合データ構造（Disjoint-Set Union） {#unionfindint-and-unionfind-disjoint-set-union}

エッジの到着に合わせて連結成分を追跡するには、素集合フォレスト（disjoint-set forest）を使用します。`union` が成功すると 2 つの連結成分が統合されます。すでに同じ成分にあるペアで `union` を繰り返すと `false` を返します。クエリにより、所属判定、成分サイズ、またはすべてのメンバが共有する代表元を調べることができます。

### 密な整数キー {#dense-integer-keys}

`UnionFindInt.new(n)` は `0..n` の各整数に対して 1 つずつ連結成分を作成します。共有借用では `representative` を使ってフォレストを検査できます。排他借用を使うと、`find` が経路圧縮（path compression）も同時に行うため、後続のクエリが高速化されます。

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### ジェネリックキー {#generic-keys}

`UnionFind<T>` は `Hash` と `Eq` を実装するキーを受け入れます。異なるキーはそれぞれ 1 回だけ格納し、ハッシュ衝突は等価比較を用いて解決します。内部では密な整数フォレストが連結成分を追跡します。所有されたキーを返す `find` のみが `T: Clone` を要求します。

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` はキーを登録し、`union` は両端点を登録します。クエリは未登録のキーを単一要素の成分として扱い、登録済みキーの数は変更しません。`union` の後に代表元は変化する可能性があるため、所属関係のテストには `same_set` を使用してください。

### 操作コスト {#operation-costs}

| 操作 | 密フォレスト |
| --- | --- |
| 共有借用を通じた `representative` | ランクによる結合（union by rank）により最悪 `O(log n)` |
| `find`、`union`、`same_set`、`component_size` | 経路圧縮により償却 `O(α(n))` |
| `len`、`component_count` | `O(1)` |
| `UnionFindInt` 上の `clear` | `O(n)` |

ジェネリック版の操作では、さらにクエリされた各キーのハッシュ計算と、同じハッシュを共有するキー同士の比較が行われます。すべてのキーが同じハッシュを持つ場合、1 回の検索で登録されているすべてのキーを走査する可能性があります。

---

## コレクションにおける未解決の不具合 {#open-defects-in-collections}

記録されているデータ入りマップの検証コントロールでは、3 つの失敗系統が特定されています。これらの結果はテスト済みのインタプリタサーフェスに適用されるものであり、完全なネイティブカバレッジを示すものではありません。

| 不具合 | 発生する箇所 | 根拠 |
|---|---|---|
| ソースレイアウトへのアクセスが失敗し得る：`entry`、`get_key_value`、`get_or_default`、`remove_entry`、`into_keys`、`into_values`、`invert` | データが入ったマップを含む。メソッドおよびパスに依存 | フィールドアクセスの失敗。[Map のサポート](#map-support)を参照 |
| `clone` と `partition` がトラップを起こし得る | マップのコピーおよび分割時 | `Map.clone` および `Map.partition` におけるヌル逆参照 |
| `extend` がレシーバ上で `next` をまったく見つけられない | マップ同士のマージ時 | イテレータが期待される箇所にマップ自体が渡される |

`entry` にはデータが入ったマップに対する失敗コントロールも存在します。空のマップであることだけが失敗の十分な理由ではありません。

基本的な検索および更新操作はインタプリタでのカバレッジがあります。これはすべての entry 操作、イテレータヘルパー、容量変更、またはネイティブ実行パスの正当性を保証するものではありません。[Map のサポート](#map-support)を参照してください。

`keys_list()` や `values_list()` を含むキーおよび値イテレータは、インタプリタでの実行カバレッジがあります。マップのコピーは依然として別個の制限事項であり、`core.base.data` の `Data.merge` は `Map.clone` を呼び出すためその不具合に遭遇する可能性があります。

### 回避策 {#workarounds}

`to_entries()` は正常に応答するため、ペアを返す検索はその結果に対するフィルタとして記述できます。`entry` 形式のコードについては、検索と更新を分けることが操作に適合する場合、`get` の後に `insert` を使用してください。

### 焦点を絞った動作確認済みコントロール {#focused-working-controls}

以下の挙動には個別の実行コントロールが存在します。

* **ミス時の `Map.get`** は `Maybe.None` を返します。
* **`Map.get_mut`** はミス時に `Maybe.None` を返し、ヒット時に可変参照を返します。インタプリタ上では、スカラー値の置換およびネストされたバリアントの変更が後続の検索から観測できます。
* **`Map.contains_key`** は存在するキーに対して `true`、存在しないキーに対して `false` を返します。
* **`Text` の等価性**は、バイト単位で同一のリテラルでは `true`、異なるものでは `false` になります。
* **`Text.from_utf8_unchecked`** は、`as_bytes().len()` が `len()` と一致する Text（2 バイト入力で 2 バイト出力）を構築します。
* **`Reservoir.offer`** は `random_u64` によって提供される OS のエントロピーを使用します。

関連する API と実行バックエンドを評価する際は、実行可能なコントロールおよびリンクされたモジュールごとの監査結果を参照してください。

## コレクションのアーキテクチャ {#collection-architecture}

すべてのコレクションが同程度に完成しているわけではありません。以下は、現在インタプリタ上で動作するものと、動作しない箇所で代わりに何を使うべきかのまとめです。

| モジュール | 状態 | まだ動作しない機能 |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) で置換、所有権移動、カウントオーバーフローについて説明しています。 |
| `toposort` | partial | [グラフコレクション](#graph-collections)で順序付けと macOS ネイティブカバレッジについて説明しています。 |
| `heap` | usable | `Heap.into_inner` がジェネリックなレシーバでディスパッチされない |
| `set` | usable | `into_list` と `extract_if` |
| `map` | partial | [Map のサポート](#map-support)で検索、変更、entry、およびイテレータの制限について説明しています。 |
| `list` | usable | `List.of`、`from_elem`、`fill`、およびシャッフル用ヘルパー |
| `slice` | usable | `position` が誤ったメソッドにディスパッチされる |
| `multiset` | limited | `iter()` がラッパー経由でディスパッチされない |
| `trie` | partial | インタプリタは完全一致およびプレフィックス操作をサポートしています。macOS ネイティブ実行には固定長配列キーと最長一致プレフィックス検索に関する制限があります。[バイトトライ](#byte-trie) |
| `btree` | partial | インタプリタは、ノード分割とマージを跨いだ挿入、可変検索、格納エントリの削除、および両端からの抽出をサポートしています。macOS でのネイティブ実行では、複数のノード分割を伴うマップの拡張中にフォールトすることがあります。 |
| `bloom` / `hyperloglog` / `count_min` | limited | 共通して利用しているハッシュヘルパーがモジュール境界を跨いで解決されない |
| `alias_sampler` | limited | 同じ解決不具合により構築がブロックされている |

3 つの確率的データ構造と `alias_sampler` は、4 つの別個の問題ではなく **1 つの**同じ原因を共有しています。モジュール境界を跨ぐ呼び出しが、呼び出し元のモジュール側ではなく生成元モジュール内の数値 ID によって解決されるため、プログラムが直接マウントしていないモジュールを推移的に経由して到達する標準ライブラリ本体が、無関係な関数に解決されてしまうことがあります。これは単一の修正で済む問題であり、修正されれば 4 つすべてが同時に動作するようになります。
