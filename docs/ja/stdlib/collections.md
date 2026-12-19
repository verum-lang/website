---
sidebar_position: 2
title: コレクション
description: "List、Map、Set、Deque、BinaryHeap、BTreeMap、BTreeSet — 意味論的に誠実なすべてのコレクション。"
status: partial
locale: "ja"
canonicalId: "stdlib/collections"
canonicalSha256: "4e8fb8f10ed4c0e1"
slug: "/ja/docs/stdlib/collections"
---

# `core.collections` — List、Map、Set、Deque {#core-collections-lists-maps-sets-deques}

意味論的に誠実なデータ構造です。開発者はプロトコルに対してコードを記述し、コンパイラが実装を選択します。

## モジュールのステータス {#module-status}

各 `core.collections.*` モジュールには明示的な適合性ステータスが付与されており、現在信頼して使用できる機能と開発中の機能を区別できるようになっています。
このステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタープリタ）および `verum test --aot`（Tier 1 LLVM AOT）の両方で `core-tests/collections/<module>/` を実行して検証された、モジュール API サーフェスの真理値表です。

:::note{title="バックエンドのカバレッジ"}

モジュールのステータスは適合性カバレッジを記録するものであり、すべてのコレクション操作においてインタープリタとネイティブ実行の結果が一致することを保証するものではありません。モジュールごとの監査では異なるサブセットが対象となるため、実行モードを選択する際は API 固有のバックエンド制限を参照してください。

**既知の制限:** ネイティブの `List<Byte>` アロケーションでは、縮小後に再拡張するパスで無効なハンドルを返す場合があります。このパスが検証されるまで、本番環境でネイティブのバイト配列リサイズに依存しないでください。
空および非空の `List<Byte>` と `List<Int>` に対する縮小、push、reserve、および値保持のチェックはインタープリタで合格しています。これらの結果は対象の操作をカバーするものであり、すべての `List` メソッドや他のコレクションを保証するものではありません。

:::

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての要件に加え、適合性インベントリが最高評価として定めるカバレッジ基準（プロパティテストで検証された代数的法則、標準ライブラリ横断の統合検証、およびモジュールの監査結果の反映または対応経路の確立）を満たしています。また、complete にはインタープリタおよびネイティブ AOT バックエンドの両方でのエンドツーエンド検証が必要であり、**stable** のみではこれを満たしません。 |
| **stable** | 対象となるテストスイートがインタープリタで合格しています。ネイティブのカバレッジは別途記載する必要があり、このステータス自体はバックエンド間の同等性を示すものではありません。[共通ステータス規約](./status-convention.md#status-keywords) を参照してください。 |
| **partial** | API の一部のみが測定済みカバレッジを持ちます。使用する前にバックエンド固有の制限事項を確認してください。テストが合格していることや ignore されていないことだけでは、本番環境での安全性は保証されません。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの不具合によってブロックされているモジュールです。公開 API のテストはまだ合格しておらず、バグの形状を固定するための `@ignore` 付きリグレッションテストのみが存在します。昇格されるまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンスのドキュメントは規範的なものですが、モジュールはまだ `core-tests/` の適合性スイートを通過していません。現在のページはソースコードに基づく最善のスナップショットであり、ランタイムの挙動と乖離している可能性があります。 |
| **unverified** | 適合性スイートがこのモジュールに対して実行されていないため、該当行には測定結果がありません。**undocumented** とは異なり、モジュール自体は `core-tests/` に組み込まれていますが、結果を要求するライブネスチェック導入以降の実行結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — インタープリタでの縮小・再拡張および reserve のチェックで Byte と Int の値が保持されます。ネイティブでのバイト配列アロケーションはこのパスにおいて依然として安全ではありません。上記のバックエンド制限を参照してください。その他のメソッドのカバレッジは部分的です。 |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — インタープリタのカバレッジには検索、挿入、削除、および `get_mut` を通じた変更が含まれます。Entry 操作、イテレータヘルパー、およびマップのコピーは未完成です。[Map のサポート状況](#map-support) を参照してください。インタープリタの結果はネイティブのカバレッジを示すものではありません。 |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — 23 個のユニットテスト + 10 個のプロパティテスト + 5 個の統合テスト + 4 個の固定リグレッションテスト。`Set.insert` は `Bool` を返します（以前は `Unit`）。`Set.union` / `Set.intersection` は CBGR（ケイパビリティ付き世代参照）参照の探索対象を自動的にデリファレンスします。 |
| `multiset.vr` | **partial** | コンストラクタ、借用クエリ、多重度（count）の代数、および中断を伴う `retain` がインタープリタで合格しています。ネイティブでアフィンキーの重複挿入を行うと誤った多重度が報告される場合があります。[Multiset](#multiset-hash-bag-with-multiplicities) を参照してください。 |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — アクティブな適合性スイートがインタープリタで合格しています。セクション 8〜14 が追加されました（wrap-around 後の `get` / `get_mut`、`contains`、`clear`+再補充、`with_capacity`、単一要素のエッジケース、連続 `push_front`、空までの `drain` 後の再補充、`push`-`pop` の交互実行）。標準ライブラリ型宣言のフィールド順はランタイムのインターセプト割り当てと一致しています。 |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — 構築、全バリアントにおける `push_pop` と `replace`、`try_push`、単一要素、任意順序での挿入、重複要素、リスト変換、`clear`、一括ドレインがすべてカバーされています。内部実装は生ポインタ読み取りから安全なインデックス付きアクセサへ移行されました。 |
| `btree.vr` | partial | インタープリタは要素を持つマップに対する挿入、可変参照による検索、および削除をサポートしています。テストではルート分割、マージ、およびユーザー定義キーの順序付けを検証しています。[B-tree テスト](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) |
| `slice.vr` | **partial** | 借用アクセス、キーによる検索、アフィン要素の安定ソート、連続チャンク、およびウィンドウイテレータ・分割イテレータの最初の結果がインタープリタでカバーされています。[スライスユーティリティ](#slice-utilities-slice-vr) を参照してください。 |
| `lru.vr` | **partial** | 使用履歴（recency）、ハッシュ衝突、および所有権付きの置換値がインタープリタでカバーされています。[キャッシュ](#caches) を参照してください。 |
| `ttl_cache.vr` | **partial** | 有効な値の借用、期限切れ、パージ、および容量によるエビクションがインタープリタでカバーされています。[キャッシュ](#caches) を参照してください。 |
| `bloom.vr`          | **regression-only** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — `BloomFilter.try_new` とエラーバリアントがカバーされています。 |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — コンストラクタ、精度定数、エラーバリアント、および `merge` における精度不一致ケースがすべてカバーされています。 |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — 構築とエラー代数がカバーされています。 |
| `reservoir.vr` | **partial** | [Reservoir](#reservoir) には充填、一様置換、所有権、リセット、およびストリーム件数上限のカバレッジがあります。 |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — 5 個のユニットテスト + 5 個のプロパティテスト + 2 個の統合テスト + 4 個の PASS-GUARD + 1 個の `@ignore` 付き非空リング固定テスト。空リングのサーフェス（`new` / `with_virtual_nodes` / `node_count` / `position_count` / 空時の `node_for_key` / 空時の `nodes_for_key` / `DEFAULT_VIRTUAL_NODES`）は合格しています。`add_node` の統合テストは `Text.from` の到達可能性対応待ちのため保留中です。 |
| `adjacency_list.vr` | **partial** | 孤立頂点、多重辺、自己ループ、および借用された辺リストがインタープリタでカバーされています。[グラフコレクション](#graph-collections) を参照してください。 |
| `alias_sampler.vr`  | **regression-only** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — 1 個のユニットテスト + 1 個のプロパティテスト + 1 個の統合テスト + 4 個のリグレッションテスト。`AliasSampler` の構築は RNG とラッパーレコードのレイアウト問題によりブロックされています。動作するサーフェスは `AliasError` バリアントです。 |
| `toposort.vr` | **partial** | インタープリタは安定した依存関係順、ハッシュ衝突、重複辺、循環、および所有権付きキーの消費型走査をカバーしています。[グラフコレクション](#graph-collections) を参照してください。 |
| `trie.vr` | **partial** | 完全一致検索、接頭辞列挙、空キー、およびアフィン値の所有権がインタープリタでカバーされています。[バイトトライ](#byte-trie) を参照してください。 |
| `union_find.vr` | 密なフォレストおよび汎用フォレスト | [共有クエリ、経路圧縮、およびキー衝突](#unionfindint-and-unionfind-disjoint-set-union) |

### バイトトライ {#byte-trie}

`Trie<V>` は空キーを含む任意のバイトスライスを受け入れます。`insert` は完全一致があった場合に以前の値を返します。`remove` はその値を呼び出し元へ移動し、より長いキーへの到達可能性を維持します。どちらの操作も `Clone` を実装しない値を受け入れます。`contains` は完全一致するキーのみを判定します。

`get`、`longest_prefix`、`entries_with_prefix` は所有権付きのコピーを返すため `V: Clone` を必要とします。最長接頭辞検索はフォールバックとして空キーを返す場合があります。接頭辞列挙は不定順序で完全なキーを返し、深い分岐を反復的に走査します。

macOS arm64 環境では、2048 バイトのリスト表現されたキーの挿入・列挙・削除がネイティブコードで動作します。複数の関連キーを格納した後に最長接頭辞検索を行うとフォールトが発生する場合があります。また、ネイティブコンパイラは固定長配列キーをバイトスライスへ変換する際に拒否する場合があります。

### グラフコレクション {#graph-collections}

`AdjacencyList<V, L>` は頂点の挿入順を保持します。`add_edge` は両端点を登録し、多重辺を挿入順で保持し、ラベルを辺へとムーブします。孤立頂点に対して `out_edges_ref(&v)` は空のリストを含む `Some` を返します。未知の頂点には `None` を返します。辺リストはグラフから借用されたままとなります。

`TopoGraph<N>` は異なるノードをそれぞれ 1 つずつ格納します。ノードは `Hash + Eq` を実装します。ハッシュが一致した場合、グラフはキーの等価性を比較します。重複する辺は 1 つの前提条件として扱われます。解決可能なノードの各ウェーブは頂点の挿入順に従います。循環がある場合は、循環に依存する前提条件を持つノードも含め、未解決ノードの 0 始まりの挿入位置を示す `"node 0"` のようなラベルを伴う `TopoError.Cycle` を返します。

`toposort()` は所有権付きのコピーを返すため `N: Clone` を必要とします。
`append_sorted(&mut output)` はグラフを消費し、既存の出力プレフィックスの後ろに元の値をムーブします。循環がある場合、出力全体は変更されません。

macOS 環境では、多重辺のラベルを確認するネイティブクライアントや、等しいハッシュを持つレコードキーをソートするネイティブクライアントが、インタープリタと異なる結果を返す場合があります。

### コアデータ構造 {#core-data-structures}

| ファイル | 内容 |
|---|---|
| `list.vr` | `List<T>` + アダプタ（`ListIter`、`Drain`、`Chunks`、`Windows`、…） |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`、`OccupiedEntry`、`VacantEntry`、`MapIter`、`Keys`、`Values`、`Drain` |
| `set.vr` | `Set<T>` + `SetIter`、`SetDrain` |
| `multiset.vr` | `Multiset<T>`（厳密に正の多重度を持つハッシュバッグ）+ `MultisetIter`、`MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`、`DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`、`MinHeap<T>`、`HeapDrainSorted`、`Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`、`BTreeSet<T>`、`BTreeEntry`、範囲イテレータ |
| `slice.vr` | スライスユーティリティ — `slice_iter`、`chunks`、`windows`、`split_at` |

### キャッシュ + 確率的スケッチ {#caches-probabilistic-sketches}

| ファイル | 内容 |
|---|---|
| `lru.vr` | `LruCache<K,V>` — 純粋な容量制限付き LRU |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + エントリごとの TTL |
| `bloom.vr` | `BloomFilter` — 「X は存在するか？」のための確率的集合 |
| `hyperloglog.vr` | `HyperLogLog` — 「異なる要素はいくつあるか？」のためのカーディナリティ推定 |
| `count_min.vr` | `CountMinSketch` — 「X は何回出現したか？」のための頻度推定 |
| `reservoir.vr` | `Reservoir<T>` — Algorithm R による一様ストリーミングサンプリング |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama 互換の分散配置 |

各コレクションは要素型に対して利用可能なプロトコルを宣言しています。
たとえば、`List<T>` は `IntoIterator` を実装しており、`list.iter()` は `Iterator` を実装する `ListIter<T>` を返します。`Set<T>` は反復処理のためにも `T: Hash + Eq` を要求します。クローン、比較、およびハッシュ化の境界条件は各コレクションのセクションに記載されています。等値性が挿入順に依存しないコレクションでは、挿入順序が異なっていても等しいコレクションは同じハッシュ値を生成しなければなりません。

---

## `List<T>` — 動的配列 {#list-dynamic-array}

### 所有ストレージと借用要素 {#owned-storage-and-borrowed-elements}

`List<T>`、`Map<K, V>`、`Set<T>`、および `Deque<T>` は自身のバッキングストレージを所有します。
これらのアロケーションポインタがあるからといって、所有権のある戻り値が呼び出し元のローカル変数を借用することにはなりません。コンパイラはそのストレージと、実際の要素・キー・値の型が運ぶ参照とを区別します。すなわち、`List<Int>` を返すことは、依然として他の値を借用する要素を持つ `List<&Int>` を返すこととは異なります。ネストされたレコードや型エイリアスでもこの区別は維持されます。

アロケーションを所有していても、その内部を指すビューのライフタイムが延長されるわけではありません。
コレクション内部への参照を返すコールバックはコレクションのライフタイムを保持する必要があり、参照を格納するコレクションはその参照先（referent）より長く生存できません。コンパイル済み cog から宣言が提供される場合も同じルールが適用されます。同じ短縮名を持つユーザー定義型が標準コレクションのストレージ契約を継承することはありません。

### 操作 {#operations}

末尾へのプッシュおよびポップは償却 O(1) 時間で動作します。インデックスアクセスは O(1) です。中間への挿入は後続の要素を移動するため O(n) かかります。

| 操作 | 要素の要件 | 結果 |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | 各要素をフォーマットし、隣接する要素間にセパレータを挿入します。空のリストは空のテキストを生成します。 |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | クローンした要素を `T.zero()` から始めて左から右へ加算します。 |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | クローンした要素を `T.one()` から始めて左から右へ乗算します。 |
| `rows.flatten()` | `T: Clone` を満たす `List<List<T>>` | 各行のクローンされた要素を順に収めた新しい `List<T>` を返します。空の行は要素を追加しません。 |

### 構築 {#construction}

| 操作 | 結果 |
| --- | --- |
| `List.new()` | 空のリスト。周囲の `List<T>` 型注釈から要素型を推論できます。 |
| `List.with_capacity(n)` | 指定された要素数分の領域を持つ空のリスト。割り当て失敗時はパニックが発生します。 |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>`。負の容量を指定すると `AllocError.CapacityOverflow` を返します。 |
| `List.from(array)` | 所有権のある配列の要素を元の順序でリストへ移送します。 |
| `List.from_slice(slice)` | 借用されたスライスの要素をクローンしてリストを作成します。 |

アフィン値を含む配列は `List.from` によって消費されます。元の配列を保持したまま要素をクローンするには、`List.from_slice(&values[..])` を使用してください。
また、リストは元の値への独立した排他的参照を保持することもできます。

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

容量の予約に成功しても長さは変わりません。リストが参照を格納している場合、バッファを拡張してもそれらの参照先は維持されます。要素スロットへの借用は、バッファを再配置し得る操作の前に終了している必要があります。
特殊化されたコンストラクタは、要素型が参照である場合も含め、`match` 式の中に直接記述できます。

`[1, 2, 3]` は配列リテラルを構築します。`[0; 10]` はその要素を 10 回繰り返します。
配列リテラルによる構築は、正規のコレクション宣言とそれがサポートする構築操作を使用します。`List` という名前のユーザー型、ジェネリック型引数、または `ArrayCoercible` マーカーだけではその操作は付与されません。

`List<T>` を返す関数やクロージャは、直接生成されたパック済み数値配列を拡張可能な新しいリストへコピーできます。この変換には [戻り値境界における特定の制限](../language/types.md#returning-an-array-as-a-list) があり、すべての配列値式や関数引数に適用されるわけではありません。

### 容量とサイズ {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` および `Deque.len()` は、`pure fn` 内から呼び出すことができ、コンテナがアフィン要素を保持している場合も同様です。どちらもコンテナを借用し、要素を生存させたままにします。

### アクセス {#access}

| 操作 | 結果 | 範囲外または空の場合 |
|---|---|---|
| `xs[i]` | インデックス `i` の要素 | パニック |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

要素をその場で編集するには可変アクセサを使用します。検索に成功すると、呼び出し元はそのスロットへの排他的アクセス権を得ます。その借用の最後の使用が終われば、リストは再び拡張や移動が可能になります。負のインデックスに対しても `None` が返されます。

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

`xs.as_ptr()` は `*const T` を返します。排他的アクセス権がある場合は、`xs.as_mut_ptr()` が `*mut T` を返します。ポインタを使用している間は所有者を生かし、アロケーションを安定させてください。初期化済み範囲には `xs.len()` 個の要素が含まれます。容量が 0 のリストはヌルポインタを返す場合があります。

`List<Byte>.new()`、`List<Byte>.with_capacity(n)`、および `List<Byte>` を出力先として宣言されたリテラルは、連続したバイト列を格納します。ジェネリックコードでも要素型が `Byte` に解決されれば同じレイアウトになります。これらのリストは外部関数へ生のバイトスパンを渡すことができます。

ホストから提供されたリストやバイトコードから読み込まれたリストでは、各バイトをより広い値スロットに保持している場合があります。どちらのポインタメソッドも、複数要素のスパンを発行する前にストライドを確認します。インデックスアクセス、反復処理、および借用スライスもこれらの広いスロットで動作します。そのようなリストから連続したバイト列を得るには、パックされた所有者を作成して要素をコピーしてください。

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

他の要素型についても、外部 API はそれぞれ固有のスカラーまたはレコードのエンコーディングを要求します。Verum の値スロットアロケーションへのポインタは、そのアロケーションの表現をそのまま公開します。

### 変更操作 {#mutation}

| | |
|---|---|
| `xs.push(value)` | 末尾に 1 要素を追加します。 |
| `xs.try_push(value) -> Result<(), AllocError>` | 拡張に失敗するとアロケータエラーを返し、既存の要素と容量を保持します。拒否された値はドロップされます。 |
| `xs.pop() -> Maybe<T>` | 末尾の要素をムーブして取り出します。 |
| `xs.pop_front() -> Maybe<T>` | 先頭の要素をムーブして取り出します。空のリストでは `None` を返します。 |
| `xs.append(&mut other)` | すべての要素を順序通りに末尾へムーブします。空になったリストは容量を保持します。 |
| `xs.split_off(at) -> List<T>` | `at` 以降の接尾辞を新しいリストへムーブします。 |
| `xs.extract_if(predicate) -> List<T>` | 条件に一致する要素を新しいリストへムーブします。どちらのリストも元の順序を保持します。述語がパニックした場合、元のリストはすべての要素を保持します。 |
| `xs.insert(index, value)` | 値をリストへムーブし、後続の要素を 1 つ右へシフトします。 |
| `xs.remove(index) -> T` | 格納されていた要素をムーブして取り出し、後続の要素を左へシフトします。戻り値に含まれる参照は引き続き元の参照先を借用します。 |
| `xs.swap_remove(index) -> T` | `index` の要素をムーブして取り出し、その空きを末尾要素で O(1) 時間で埋めます。 |
| `xs.swap(i, j)` | 2 つの要素をその場で交換します。同じインデックスを指定した場合はリストを変更しません。 |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | イテレータから要素を追加して拡張します |
| `xs.retain(\|x\| pred(x))` | 条件に一致する要素のみを残します |
| `xs.dedup()` | 連続する重複要素を削除します（`T: PartialEq`） |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`、より高速ですが非安定です |
| `xs.reverse()` |  |
| `xs.fill(value)` | 値を借用し、要素ごとに 1 回ずつクローンします。`T: Clone` が必要です。 |
| `xs.fill_with(\|\| make())` | 要素ごとに 1 回ジェネレータを呼び出します。空のリストでは 0 回呼ばれます。 |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap` と `swap_remove` はどちらも範囲外のインデックスでパニックします。これらの `@noescape &mut self` レシーバは、リストの排他的借用をその呼び出しの間だけに限定します。`List<&Int>` から要素を削除した場合でも、返された参照は元の整数を引き続き借用します。

### スライス操作 {#slicing}

```verum
xs[a..b]              // 範囲外でパニック
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

`T: Clone` の場合、`xs.take(n)`、`xs.skip(n)`、および `xs.slice(start, end)` はそれぞれ独立して所有された `List<T>` を返します。これらは選択された位置ごとに、元の順序で要素の `clone()` を 1 回呼び出します。結果が空の場合は要素メソッドを呼び出しません。`slice` の両端の境界はリスト長にクランプされ、終端は排他的（exclusive）です。

### 反復処理 {#iteration}

```verum
xs.iter()                 // ListIter<T>      遅延、Item = &T
xs.iter_mut()             // ListIterMut<T>   遅延、Item = &mut T
xs.into_iter()            // IntoList<T>      遅延、Item = T; xs を消費
xs.drain(start, end)      // Drain<T> 削除された範囲を所有、Item = T

xs.chunks(n)              // List<List<T>>    実体化（MATERIALISED）
xs.chunks_exact(n)        // List<List<T>>    実体化、余りは切り捨て
xs.chunks_exact_remainder(n)  // List<T>      chunks_exact で切り捨てられる部分
xs.windows(n)             // List<List<T>>    実体化
xs.enumerate()            // List<(Int, T)>   実体化
```

所有権を持つリストイテレータはその要素をムーブします。`List<(Int, &Int)>` の場合、各ペアは元の整数への参照を保持します。これらのペアを収集しても、両方の参照は元の順序のまま保持されます。

:::caution{title="要素の代わりにヒープアドレスを返すメソッドがある"}
Tier 0 にて `[1, 2, 3, 4]` で確認したところ、予想外の境界で挙動が分かれています：

| 正しい結果を返す | ポインタまたはそれより悪い結果を返す |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` はヒープ上の無関係な文字列を読み取っています。長さとセパレータ自体は全体を通して正しいため、スモークテストでは見過ごされやすくなっています。つまり、**要素の値だけ**が誤っています。

**なぜこのように挙動が分かれるのか:** `List` の宣言上のレコード型とランタイムレイアウトが一致していません。ランタイムはスロット 0 に `len` を保持しているため、レコードのポインタフィールドからオフセット計算を行う標準ライブラリ本体は `Int` をポインタとして解決してしまいます。正しい答えを返すメソッドは、インタープリタがそれらをネイティブ実装で**インターセプト**しているため、本体のコードが実行されないからです。ポインタに触れる 96 個のメソッドに対して、そのようなインターセプトは 41 個存在します。

この問題が修正されるまでは、上記のインターセプト済みの記法を優先し、使用するリスト返却メソッドは一度出力して結果を確認してください。
:::

`xs.drain(start, end)` は指定された半開区間を即座に削除します。削除された要素が両端から消費されている間も、リスト自体は使用できます。イテレータをドロップすると、残りの各要素が 1 回ずつ解放されます。両方の境界は `0 <= start <= end <= xs.len()` を満たす必要があります。空の範囲を指定した場合、リストはそのまま残ります。

**後半のグループはメモリを割り当てます。** `List` 自体は `Iterator` を実装していません。`chunks`、`windows`、`enumerate` は `List` 自身のメソッドであり、それぞれ戻る前に結果全体を構築するため、100 万要素のリストに対して `xs.chunks(n)` を呼ぶと、すべて消費するかどうかに関わらず 100 万要素分のチャンクが割り当てられます。遅延評価版も存在し、`Iterator` を実装する `iter()` を経由して利用できます：

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — 遅延
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — 遅延
xs.iter().enumerate()     // 遅延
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

### 使用例 {#example}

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

### 注意点 — `swap_remove` は順序を破壊する {#pitfall-swapremove-destroys-order}

`swap_remove(i)` は末尾要素と入れ替えるため O(1) です。順序が重要な場合は `remove(i)`（O(n)）を使用してください。

---

## `Map<K, V>` — ハッシュマップ {#map-hash-map}

`K: Hash + Eq` を持つハッシュマップです。
[ソース実装](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr) はロビンフッド（Robin Hood）探査を使用していますが、インタープリタは別のランタイム表現を使用しています。それに伴う API の制限については [Map のサポート状況](#map-support) を参照してください。

2 つのマップは、挿入順序に関わらず同じキーを含み、対応する各値が等しく比較される場合に等しいとみなされます。`V: PartialEq` で比較がサポートされ、`V: Eq` によりさらに反射的な等値性が与えられます。キーと値は `Debug` を実装していなくても利用できます。

このセクションのシグネチャや呼び出し形式はリファレンス用の抜粋であり、単体で実行可能なプログラムではありません。完全な検索例については、[コレクションクックブック](/ja/docs/cookbook/collections#map-values-and-mutable-access) を参照してください。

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

`get` はキーを値渡しで受け取り、`Maybe` に包まれた `V` を返します。マップの値スロットへの参照を返すわけではありません。これはディープコピーの保証ではなく、参照を含む値は依然として他のオブジェクトとエイリアス関係を持ち得ます。
`get_mut` はキーを借用し、存在する場合に格納された値への可変参照を返します。その参照経由で `*value` を書き換えると、元のマップが更新されます。

エントリの挿入・削除・クリア、容量の予約、縮小、その他テーブルを再構築する操作を行う前には、マップを生かしたまま返された借用を終了してください。これらの操作はスロットを削除または再配置する可能性があります。
`&mut V` を通じて格納値を変更する間、マップ構造に対する同時変更は許可されません。これは妥当性要件であり、無効化された参照の使用がすべて現在検出されるという主張ではありません。

### 変更操作 {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // 存在した場合は古い値を返す
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter は (K, V) を生成
```

`m.insert_if_absent(key, value)` では、キーが未登録の場合に新しく格納された値への可変参照を伴う `Result.Ok` を返します。キーが重複している場合は、格納済みのキーと値を保持し、呼び出し元へ渡された値を `Result.Err` で返します。エントリの削除や容量の予約を行う前に、この可変借用を終了してください。

### Map のサポート状況 {#map-support}

焦点を絞ったインタープリタ検証では、存在するキーと存在しないキー、`get_mut` によるスカラー値の置換、およびネストされたバリアント値内部の変更がカバーされています。後続の `get` は変更されたエントリを観測します。ただし、これにより完全な Map サポートが確立されたわけではありません。

ソース上のメソッドとランタイム表現は、まだ単一のエントリレイアウトを共有していません。ソースではキー、値、ハッシュ、およびプローブ距離を含むスロットを使用する一方、インタープリタではキーと値のペアを格納しています。

`get_key_value` や `remove_entry` をはじめとする、ソースレイアウトにアクセスする Entry API やその他のメソッドは依然として未完成です。失敗は空のマップに限定されません。`get` が成功しても、これらのメソッドが同じテーブルを正しく読み取れるとは限りません。イテレータヘルパーやマップのコピーにも、別途 [未解決の不具合](#open-defects-in-collections) に記載された制限があります。

挿入または更新を行うコードでは、`get` または `get_or` に続けて `insert` を使用してください。[クックブック](../cookbook/collections.md#the-entry-api) にこのパターンが示されています。
これらのインタープリタ結果は、ネイティブ AOT サポート、一般的な Entry API サポート、またはすべての借用無効化ルールの強制を保証するものではありません。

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

### 反復処理 {#iteration-1}

| メソッド | イテレータ | 要素型 |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; マップを消費 |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; エントリを消費 |

マップの drain に対して `next()` を呼び出すごとに、占有されているキーと値のペアが 1 つ呼び出し元へムーブされます。drain を途中でドロップすると残りのエントリもドロップされます。空になったマップは後続の挿入のために容量を保持します。

`keys()` と `values()` はイテレータを返します。`next()` を呼び出して進め、終端に達すると `Maybe.None` を返します。`keys_list()` と `values_list()` は所有権付きの値をリストへ収集するため、対応する要素型に `Clone` を要求します。
キーまたは値のイテレータでは、`len()` が残りのエントリ数を数えます。
`next()` が成功するたびにこのカウントは 1 減ります。空のマップに対するイテレータの長さは 0 です。
これらの操作は非空および空のマップに対してインタープリタのカバレッジを持っています。

この例では、インタープリタは両方のフィールドをその場で読み取り、76 を計算します。
macOS 環境では、ネイティブプログラムがセグメンテーションフォールトで終了します。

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

**反復順序は不定（UNSPECIFIED）です。** `Map` はトゥームストーン（tombstone）を用いたオープンアドレス法を採用しており、`resize` がエントリを移動させるため、順序はハッシュ値および挿入履歴に依存します。実測例として、`zebra, apple, mango, kiwi` を挿入してキーを反復すると `mango kiwi apple zebra` が得られます。`core/collections/map.vr` は順序について何ら保証しておらず、同じ理由から後述の `Hash` 実装も意図的に順序非依存となっています。順序が必要な場合はキーをソートし、テスト内で `Map` の反復結果をリテラルと比較しないでください。

共有反復はマップに所有権を留めます。複数のキーがハッシュを共有する場合でも、返された参照を通じてアフィンキーおよび値を検査できます。`into_iter()` は各キーと値の所有権を呼び出し元へ移譲します。

`iter_mut()` はマップを排他的に借用し、共有キーと可変値を生成します。返された値への書き込みは、後続の `get()` で観測されるエントリを変更します。
`values_mut()` は可変値のみを生成します。イテレータおよびそこから借用されたエントリの使用が終わるまで、マップを生かし続けてください。`drain()` はエントリを削除し、所有権付きのペアを生成します。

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

これらのリファレンススケッチは宣言された Entry API を説明するものであり、上記の [インタープリタの制限](#map-support) がそのまま適用されます。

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

### 注意点 — 反復中の変更 {#pitfall-mutating-while-iterating}

イテレータの使用中にマップの挿入、削除、クリア、またはリサイズを行わないでください。変更内容を収集して反復後に適用するか、`retain` を使用してください。

---

## `Set<T>` — ハッシュセット {#set-hash-set}

`T: Hash + Eq`。

### 構築 {#construction-2}

| コンストラクタ | 結果 |
|---|---|
| `Set.new()` | 空のセット |
| `Set.with_capacity(cap)` | 少なくとも `cap` 個の要素を収容できる空のセット |
| `Set.from(values)` | 配列から重複を除いた値を含むセット |

### サイズとアクセス {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // 格納されている値を返す
```

`s.iter()` はセットを借用し、要素型 `&T` を持ちます。`s.into_iter()` と `s.drain()` はどちらも所有権付きの要素を生成します。重複する値を挿入すると `false` を返し、格納済みのキーを保持します。`Clone` を実装する要素を持つセットをクローンすると、独立したセットが生成されます。macOS 環境では、`Set<Text>` を作成してコピーしたり、カスタムデストラクタを持つキーを格納したりするネイティブプログラムが実行中に終了する場合があります。

セットの drain は削除されたキーをスキップします。終端に達した後、`next()` をさらに呼び出すと `Maybe.None` を返します。

`find(predicate)` は走査順で最初に一致したキーを `Maybe.Some` として返し、一致するキーがない場合は `Maybe.None` を返します。返された参照はセット内の格納キーを借用します。

### 変更操作 {#mutation-2}

```verum
s.insert(value) -> Bool        // 新規要素なら true
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // 削除 + 格納された値を返す
s.replace(value) -> Maybe<T>   // 存在すれば置換
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` は存在しないキーを挿入して `Maybe.None` を返します。等しいキーが存在する場合は、渡されたキーを格納し、以前のキーを `Maybe.Some` で返します。
`into_list()` はセットを消費し、不定順序でキーを返します。返されたリストは格納されていたすべてのキーの所有権を保持します。
どちらの操作も `Hash` と `Eq` を実装するアフィンキーを受け入れます。

### 集合代数 {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — イテレータではなく新しいセット
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**これら 4 つはすべて即時に構築された `Set<T>` をそのまま返します。** たとえば `union` は `self` をクローンし、もう一方の要素を挿入します。遅延ビューではないため `.collect()` する対象はなく、`Set<T>` には `.copied()` もありません。そのため、各操作は `T: Clone` を必要とします。

`a.extend_from_set(&b)` はキーを追加し、両セットに等しいキーがある場合は `a` 側の代表要素を保持します。`a.remove_from_set(&b)` は共通するキーを削除します。`a.symmetric_difference_update(&b)` は共通するキーを削除し、`b` にのみ存在するキーを追加します。各更新操作は呼び出しの間、ソースセットを借用します。

インプレース積集合 `a.retain_from_set(&b)` は、`b` に等しいキーが存在しない `a` のすべてのキーを削除します。生き残った各キーは受け取り側セット内の元の値を保持します。この操作もアフィンキーを受け入れます。

### 使用例 {#example-1}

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

`Eq` および `Hash` の実装は順序非依存です。同じ要素を持ちながら挿入順が異なる 2 つのセットは、等しく比較され、同一のハッシュ値を生成します。実装は背後の `Map<T, ()>` に委譲されるため、セットのセマンティクスはマップの順序非依存な不変条件から自然に導かれます。

---

## `Multiset<T>` — 多重度付きハッシュバッグ {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`。`Set<T>` の一般化であり、すべての要素が整数値 ≥ 1 の**多重度（multiplicity）**を持ちます。すでに存在する値を挿入すると多重度が増加し、削除すると減少し、0 に達するとエントリが削除されます。

`Set<T>` が `Map<T, ()>` で実装されているのとまったく同様に、`Map<T, Int>` をバッキングとしており、同じロビンフッドハッシュ法と同じ償却 O(1) の要素単位操作を提供します。

### 2 つの異なるサイズ {#two-distinct-sizes}

マルチセットには自然な「サイズ」の概念が 2 つあり、その両方が公開されています：

| メソッド | 戻り値 | 計算量 |
|---|---|---|
| `distinct_len()` | 一意な要素数 (= \|support\|) | O(1) |
| `cardinality()` | 多重度の合計 (Σ counts) | O(1) — キャッシュ済み |

選択を強制するため、非推奨の `len()` は提供されて**いません**。`Set.len()` には 1 つの答えしかありませんが、`Multiset.len()` には 2 つの意味があり得るため、呼び出し元に選ばせることで暗黙のサイズ誤認バグを防いでいます。

### 構築 {#construction-3}

| コンストラクタ | 挙動 |
|---|---|
| `Multiset.new()` | 空のバッグを作成します。 |
| `Multiset.with_capacity(cap)` | 異なるキー用のバケットを事前に確保します。 |
| `Multiset.try_with_capacity(cap)` | バッグまたは `AllocError` を返します。容量オーバーフロー時は要求サイズを保持します。 |
| `Multiset.from(values)` | キーの配列を受け取り、各出現回数をカウントします。 |
| `Multiset.from_counts(pairs)` | キーとカウントのペアの配列を受け取ります。正のカウントは合算されます。0 および負のカウントは何も寄与しません。 |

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
m.cardinality()  -> Int        // Σ 多重度
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // v の多重度（存在しない場合は 0）
m.contains(&v) -> Bool         // count(v) > 0
```

### 変更操作 {#mutation-3}

```verum
m.insert(value)            -> Int      // 新しい多重度を返す
m.insert_n(value, n)       -> Int      // n だけ増加; n ≤ 0 は何もしない
m.remove(&value)           -> Int      // 1 減少; 0 で飽和
m.remove_n(&value, n)      -> Int      // n 減少; 0 で飽和
m.remove_all(&value)       -> Int      // 完全に削除; 削除されたカウントを返す
m.clear()
m.retain(|v, count| pred(v, count))    // `cardinality` の整合性を維持
```

失敗を返せる対となるメソッド（`try_insert`、`try_insert_n`、`try_reserve`）は、拡張時にパニックする代わりに `Result<_, AllocError>` を返します。

### 代数演算 {#algebraic-operations}

(ℕ, +, max, min) 上の標準的なマルチセット代数（Knuth TAOCP §4.6.3）：

| 演算 | 要素ごとのセマンティクス | 記法 |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B（マルチセット非交和） |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` はマルチセットの定義に従います（それぞれ全要素で多重度 ≤、≥、共通のサポートを持たない）。

### 反復処理 {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — 一意要素 + 多重度
m.distinct_iter()              // Iterator<&T>                  — 一意要素のみ
m.to_list()       -> List<T>   // 多重度分だけ展開（cardinality 件のエントリ）
m.to_count_list() -> List<(T, Int)>   // 展開なしの (要素, カウント)
```

どちらのカーソルも格納されたキーを貸与（借用）します。代数メソッドで別の所有バッグを作成したり、`to_list` や `to_count_list` で内容を展開したりするには `T: Clone` が必要です。

`retain` の述語が例外を送出した場合、すでに拒否されたエントリは削除されたままになります。バッグは生き残ったキーの正しい合計多重度を維持します。

macOS 環境では、すでに 2 回出現しているアフィンキーをさらに 3 回追加すると、ネイティブ実行ファイルで誤った多重度が返される場合があります。インタープリタでは 5 を返します。

### 統計 {#statistics}

```verum
m.mode() -> Maybe<&T>          // 最大多重度を持つ要素（同数の場合は任意に選択）
```

### Multiset と Set の使い分け {#when-to-choose-multiset-vs-set}

* **Set** — 同一性／所属判定のみ。「x は含まれるか？」
* **Multiset** — 頻度カウント。「x は何回出現したか？」統計的集計、カウント付き重複排除、MVCC バッグセマンティクス、単体的マルチセット構造、フラクタル・ホロン（fractal-holon）のサブホロンマルチセット。

### プロトコル実装 {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone for Multiset<T>;
implement<T: Hash + Eq>         Eq    for Multiset<T>;   // 全要素で同じ多重度
implement<T: Hash + Eq + Debug> Debug for Multiset<T>;   // Multiset {a×2, b×3}
```

マルチセットの等値性は構造的です — 同じサポートと要素ごとの同じ多重度を持ちます。同じ要素を持ち挿入順序が異なる 2 つのマルチセットは等しく比較されます。

---

## `Deque<T>` — 両端キュー {#deque-double-ended-queue}

リングバッファです。両端でのプッシュ・ポップが O(1) です。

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
q[i]                      // 範囲外でパニック
q.iter() / q.iter_mut() / q.into_iter() / q.drain(range)
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

FIFO（`push_back` + `pop_front`）または LIFO（`push_back` + `pop_back`）として使用できます。

`Deque<&Int>` の先頭から要素を取り除くと、格納されていた参照が返されます。その参照は参照先が生存している限り、デックよりも長く生存できます。キューに入れたローカル整数への参照を返すことは拒否されます。

`Deque.from_iter(cursor)` はカーソルを消費し、`next()` が返す順序で各要素を追加します。デックはカーソルが保持していた外部値への参照を維持できます。消費されたカーソル内部への参照はそのストレージより長く生存できないため拒否されます。

`q.split_off(at)` は接尾辞を元の順序のまま新しいデックへムーブします。先頭の `at` 個の要素は `q` に残ります。分割はアフィン要素をサポートしており、`at` が負または `q.len()` を超える場合はパニックします。

`q.truncate(n)` は余分な要素を末尾からドロップし、確保済みの容量を保持します。負の長さを指定するとデックは空になります。

`q.resize(n, &value)` は追加される要素ごとに `value.clone()` を 1 回呼び出します。縮小する場合は末尾から要素をドロップします。`q.intersperse(&separator)` は要素をクローンして新しいデックを作成し、各要素対の間にセパレータのクローンを 1 つずつ挿入します。クローンはソースへの参照を保持する場合があるため、借用された見本（exemplar）は結果内のそのような参照よりも長く生存する必要があります。

`q.fold(seed, step)` は先頭から末尾へ要素を訪問します。`step` の各呼び出しは前のアキュムレータを値渡しで受け取り、現在の要素を借用します。空のデックは `seed` を返します。`seed` が運ぶ参照、要素から借用された参照、またはコールバックによってキャプチャされた参照は、それぞれ元のライフタイムを維持します。

`q.is_sorted()` は論理順序で隣接する要素を比較します。`is_sorted_by` に渡される比較関数および `is_sorted_by_key` に渡されるキー関数は、元の要素を借用します。これらの操作はアフィン要素でも動作します。

`q.extract_if(predicate)` は先頭から末尾へ各要素を訪問します。一致した要素はリストへムーブし、それ以外はデックに残します。どちらも元の順序を保持します。述語が例外を送出した場合、すべての要素は元のスロットに残ります。

`q.dedup()` は連続する等しい値の並びの最初の要素のみを残し、削除した件数を返します。`dedup_by` は等価テストを指定し、`dedup_by_key` は直前に残した要素と現在の要素のキーを比較します。比較関数またはキー関数が例外を送出した場合、デックは元の要素をすべて順序通りに保持します。

---

## `BinaryHeap<T>` / `MinHeap<T>` — 優先度付きキュー {#binaryheap-minheap-priority-queue}

最大ヒープ：`BinaryHeap<T>`。最小ヒープ：`MinHeap<T>`。`T: Ord`。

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
h.drain()                 // 順不同ドレイン; HeapDrain
h.drain_sorted()          // ヒープ順に出力; HeapDrainSorted
h.into_sorted_list() -> List<T>   // 昇順; `to_list` はヒープ順を維持
h.iter()                  // 順不同
```

`push_pop(value)` は、ヒープが空であるか、入力値が現在の最大値以上である場合に入力値をそのまま返します。それ以外の場合は古い最大値を返し、入力値をヒープに保持します。`replace(value)` は常に入力値を保持し、以前の最大値を `Maybe<T>` として返します。非空のヒープにおいて `PeekMut.replace(value)` はガードを消費し、古い最大値を直接返します。これら 3 つの操作はすべて返却される要素の所有権を移譲し、`Ord` を実装するアフィン値を受け入れます。

`BinaryHeap.from_list(items)` はリストを消費し、既存の割り当て領域を使って線形時間でヒープを構築します。`into_sorted_list()` はその割り当て領域内で昇順に並んだ要素を返します。これらの操作および `heap.extract_if(predicate)` はアフィン値を含む要素をムーブします。抽出操作は残された要素に対してヒープ順序を復元します。述語がパニックした場合、ヒープはすべての要素を保持します。

`BinaryHeap.from_iter(cursor)` は要素を収集し、線形時間でヒープを構築します。`extend` および `try_extend` は既存のヒープに要素を挿入します。等しい要素はポップ時にその多重度を維持します。

`heap.iter()` はヒープ順で要素を訪問します。非空の最大ヒープで `next()` を最初に呼び出すと、最大要素への参照が得られます。この参照はヒープを借用しており、それを生成したローカルカーソルよりも長く生存できます。

`heap.top_k(k)` は最大の要素を降順にクローンして返します。
`heap.bottom_k(k)` は最小の要素を昇順にクローンして返します。どちらも `k <= 0` の場合は空リストを返し、重複要素も含めます。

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

「カスタムキーによる最小値」が必要な場合は、値を `Reverse<T>` でラップします：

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
| `implement<T: Ord + Eq>` | `Eq` | `BinaryHeap<T>` | 優先度順で要素を比較 |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | 昇順で要素をハッシュ化 |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |

等値性とハッシュ化は要素の順位に基づいて計算され、ヒープ自体は変更されません。同じ要素と同じ多重度を持つヒープは、挿入順序が異なっていても等しく比較され、同じハッシュ値を生成します。

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — 順序付き {#btreemap-btreeset-ordered}

B ツリーは `K: Ord` で定義された順序でキーを保持します。各ノードは最大 11 個のキーを保持します。ノードが満杯になると、挿入時に分割され、中央のキーとその値が親ノードへ移動します。

挿入と削除はキーと値をムーブします。アフィンキーには `Ord` 実装が必要であり、値もアフィンにできます。等しいキーを挿入すると格納されている値が置換されます。`insert` は以前の値を `Maybe.Some` で返し、エントリ数を維持します。新しいキーを挿入すると `Maybe.None` を返します。`get(&key)` は同じ順序付けを使用し、キーが存在しない場合は `Maybe.None` を返します。

`get_mut(&key)` は既存のキーに対する値への可変参照を返します。借用した値を変更すると、そのエントリがインプレースで更新されます。`remove_entry(&key)` は引数と等しいキーを持つエントリを削除します。返されたペアには格納されていたキーとその値が含まれます。どちらの操作もキーが存在しない場合は `Maybe.None` を返します。`pop_first()` は最小のエントリを削除し、`pop_last()` は最大のエントリを削除します。

`iter_mut()` はキー順でエントリを訪問します。各ペアは同じツリーノードから共有キーと可変値を借用します。値の更新は後の `get` から観測可能であり、キーがその一部フィールドのみで順序付けられている場合も同様です。

`keys_list()` はキーをクローンし、`values_list()` は値をクローンし、`to_entries()` は各ペアの両方のフィールドをクローンします。これら 3 つのリストはすべてキーの順序に従います。クローンは格納されたエントリのフィールドを借用する場合があります。その参照を使用している間はツリーを生かし続けてください。

`filter` と `partition` はキー順でエントリごとに 1 回述語を呼び出します。フィルタリングは述語を通過したエントリのみをクローンします。`fold` も同じ順序でエントリを訪問します。マップされた値は元のエントリのフィールドを借用できます。そのフィールドを使用している間はツリーを生かし続けてください。

`into_iter()` はツリーを消費し、格納されていたエントリをキー順で生成します。マップは `(K, V)` を、セットは `T` を生成します。イテレータをドロップすると残りのエントリもドロップされます。格納されていた参照は参照先が生存している間は使用可能です。エントリを借用しつつ後続の操作のためにツリーを残したい場合は `iter()` を使用してください。

`drain()` はマップを空にし、格納されていたキーと値のペアをキー順で生成します。drain イテレータが使用中でも、マップは新しいエントリを受け入れることができます。`into_keys()` と `into_values()` はマップを消費し、格納されていたキーまたは値を同じ順序で返します。`destination.append(&mut source)` はエントリを宛先へムーブし、ソースを空にします。キーが等しい場合、宛先は自身の格納済みキーを保持し、ソースから値を受け取ります。

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

ここで `previous` は `Maybe.Some(34)`、`current` は `Maybe.Some(73)`、`prices.len()` は `1` になります。

### 共通操作（BTreeMap/BTreeSet 共通） {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` |  |
| `.get(&k) / .get_mut(&k)` |  |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | 昇順にソート |
| `.keys() / .values() / .values_mut()` | マップのみ |
| `.into_iter()` | ツリーを消費し、所有権付きのエントリを生成 |
| `.drain()` | すべてのエントリを排出 |
| `.retain(\|k, v\| pred) / \|v\| pred` |  |
| `.clear()` |  |

### 順序付き操作 {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // 最小
m.last_key_value()  -> Maybe<(&K, &V)>    // 最大
m.pop_first() -> Maybe<(K, V)>
m.pop_last()  -> Maybe<(K, V)>

m.range(lo..hi)                  // 範囲内のイテレータ（共有参照）
m.iter_mut()  m.values_mut()     // 可変反復はマップ全体が対象
m.split_off(&key) -> BTreeMap<K,V>   // 2 つの半分に分割
```

### Entry API {#entry-api}

`Map` の Entry API と同じ形式です（`or_insert`、`or_insert_with`、`and_modify`、`or_default`）。

### 使用例 — ウィンドウ化メトリクス {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … データを投入 …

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
| キー検索 **+** 順序付き反復 | `BTreeMap<K,V>` |
| 集合の所属判定（順序不問） | `Set<T>` |
| 集合の所属判定 **+** 順序付き反復 / 範囲クエリ | `BTreeSet<T>` |
| FIFO/LIFO キュー | `Deque<T>` |
| 優先度付きキュー | `BinaryHeap<T>`（最小ヒープには `Reverse` でラップ） |
| 「単なるリスト」 | `List<T>` |

---

## スライスユーティリティ（`slice.vr`） {#slice-utilities-slice-vr}

> **ステータス: regression-only**.
> `&[T]` は「`T` の連続領域への借用ビュー」を表すソースレベルの型ですが、VBC（Verum バイトコード）ランタイムではスライスのレシーバが `List` 種別を持つため、`implement<T> [T] { ... }` で宣言されつつ `List<T>` にも**存在しない**メソッドは `CallM` 経由でディスパッチされ、`method 'List.<name>' not found` でパニックします。動作するサーフェス（並行して `List<T>` 実装を持つメソッド）は `--interp` で適合性テスト済みです：
>
> | メソッド | 適合性 |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | 合格 |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | 合格 |
> | `min`, `max`, `contains` | 合格 |
> | `iter()` → `SliceIter.next()` | 合格 |
>
> スライス専用のサーフェス（`eq_slice`、`cmp_slice`、`to_list`、`binary_search`、`partition_point`、`position` / `rposition`、`is_sorted`、`starts_with` / `ends_with`）は、`&[T]` に個別のランタイム種別を与える（またはコード生成がレシーバの静的型が `&[T]` のときに `CallM` ではなく `Call(Slice.<m>_fid)` を出力するようにする）アーキテクチャ修正によってブロックされています。
> 不具合は `core-tests/collections/slice/regression_test.vr` §A–§E に固定されています。

`&[T]` は「`T` の連続領域への借用ビュー」のための共有型です。すべてのコレクションの `.iter()` やインデックス操作は、適切な箇所でスライスを生成します。

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // スライディング、サイズ n の WindowsIter
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // サブスライスのイテレータ
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: PartialEq
s.starts_with(&prefix) / s.ends_with(&suffix)
s.as_ptr() / s.as_mut_ptr() -> *const/mut T    // unsafe ブリッジ
```

`List<T>.as_slice()` と `List<T>.as_mut_slice()` を使うと、スライスを受け取る関数と相互運用するための `&[T]` / `&mut [T]` が得られます。

### 分割をまたいだ要素の交換 {#exchanging-elements-across-a-split}

可変スライスに対して `split_at_mut(middle)` を呼ぶと、`middle` より前の部分と `middle` から始まる部分を返します。これら 2 つの部分は同じ所有者を借用しています。それぞれの部分から 1 つずつ要素を取り、同じ呼び出しで `swap` に渡すことができます。0 で分割すると最初の部分が空になり、長さで分割すると 2 番目の部分が空になります。

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

スライスには `swap(a, b)` メソッドもあります。両方のインデックスはそのスライスに対する相対位置です。同じインデックスを指定すると要素はその場に留まり、どちらかのインデックスがスライスの範囲外の場合は境界アサーションが発動します。

### 借用スライスの検索と順序付け {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` は借用されたクエリと、各要素から順序付けられたキーを抽出する関数を受け取ります。スライスはあらかじめそのキーでソートされている必要があります。一致した場合は一致する要素のいずれかの位置で `Result.Ok(index)` を返します。見つからない場合は両端を含む挿入位置で `Result.Err(index)` を返します。

`sort_by` と `sort_by_key` は等しい要素の元の順序を保持します。借用された要素を比較し、スワップによって移動させるため、アフィン要素およびアフィンキーも利用できます。一時ストレージはスライス長に比例し、整数位置を保持します。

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

`fill` は提供された値を借用し、各要素にクローンして代入します。`fill(42)` のような整数は自動的に借用されます。`copy_from` と `copy_from_slice` はスライス長が等しいことと `Copy` 要素であることを要求します。

`rows.as_slice().chunks(2)` は `rows` から借用します。`[11, 13, 17]` に対して `next()` を連続して呼び出すと、`[11, 13]`、次に `[17]`、その次に `Maybe.None` が生成されます。`rows` が生存している間は、2 番目のチャンクを取得した後でも最初のチャンクを読み取ることができます。インタープリタは最初の厳密チャンク（`chunks_exact`）、スライディングウィンドウ、または述語で区切られたスライスも返します。
macOS 環境では、ネイティブコンパイルにおいて `binary_search_by_key` のスライスメソッドターゲットや `sort_by` 内のコンパレータ呼び出しが拒否される場合もあります。

---

## 実装の概要 {#implementation-summary}

| コレクション | デフォルト実装 | 備考 |
|---|---|---|
| `List<T>` | 拡張可能な連続バッファ、倍率 = 2 | `@repr(contiguous, growth = N)` で上書き可能 |
| `Map<K,V>` | ソースではロビンフッド探査、インタープリタでは別ストレージ | [Map のサポート状況](#map-support) を参照。単一の共有エントリ表現はまだ確立されていません。 |
| `Set<T>` | Swiss-set | `Map` と同様 |
| `BTreeMap<K,V>` | 最小次数 6 の B ツリー | ノードあたり最大 11 キー |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | `T: Ord` で順序付け |
| `BinaryHeap<T>` | 配列ベースの二分ヒープ | 4 分木（4-ary）は評価中 |
| `Deque<T>` | リングバッファ | ローテーションはポインタ更新のみ |

---

## 関連項目 {#see-also}

- **[base](/ja/docs/stdlib/base)** — `Iterator` プロトコルとアダプタ。
- **[text](/ja/docs/stdlib/text)** — `Text`（意味論的な「Unicode スカラーのコレクション」）。
- **[sync](/ja/docs/stdlib/sync)** — ロック用ラッパー（`Mutex<List<T>>` など）。
- **[言語仕様 → パターン](/ja/docs/language/patterns)** — これらの型に対するスライス、レコード、残余パターン。

---

## キャッシュ {#caches}

### `LruCache<K, V>` {#lrucache}

等しいキーを挿入するとその値が置換され、以前の値が返されます。
`get` は一致したエントリを最も最近使用された位置へ移動します。
`peek` は位置を変更しません。どちらも所有権付きのコピーを返すため、`V: Clone` を必要とします。キーには `Hash + Eq` が必要です。`remove` はアフィン値を含め、格納されていた値を呼び出し元へムーブします。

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

`stats()` は読み取り専用の `size()`、`hits()`、`misses()`、および `evicted()` カウンタを提供します。どちらのキャッシュも 1 未満の容量は 1 にクランプし、`clear()` をまたいでカウンタを保持します。

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` は容量とデフォルトの有効期間を設定します。`insert_with_ttl` は個別のエントリに有効期間を設定します。
`get` は単調増加（monotonic）な期限を確認し、エントリが有効である間は格納された値への参照を返します。明示的に型付けされた `Maybe<&V>` を保持する前にはクエリ変数を束縛し、キャッシュを変更する前にその参照の使用を終えてください。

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

`purge_expired()` は削除されたエントリ数を返します。期限切れのエントリを削除する検索またはパージは `expired()` をインクリメントします。容量によるエビクションは `evicted()` をインクリメントします。残りの統計情報には `LruCache` と同じアクセサを使用します。

macOS のネイティブビルドでは、どちらのキャッシュでも最初の `insert(5, 19)` は完了し、LRU はサイズ 1 を報告します。しかし、後続の `get(&5)` はどちらのキャッシュでも誤った結果を返す場合があります。インタープリタでは両方から 19 を取得できます。

---

## 確率的スケッチ {#probabilistic-sketches}

Bloom / HLL / Count-Min の 3 種セット — 「X は存在するか？」「異なる要素はいくつあるか？」「どのくらいの頻度で出現したか？」に対して有界メモリで回答します。フィルタごとに CSPRNG 由来の鍵を用いる HMAC-SHA256 キー付きハッシュを採用しており、敵対的入力でも理論上の誤差限界を超えて偏らせることはできません。

:::caution{title="Tier 0 では 3 つとも構築できない"}
検証済みです。`BloomFilter.new(...)`、`HyperLogLog.new(12)`、`CountMinSketch.with_target(...)` はいずれもコンストラクタで停止します：

```text
Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

原因は上記の段落で述べた CSPRNG 鍵にあります。3 つすべてが `random.secure.fill_secure` からシードを取得しますが、標準ライブラリ内部からのその呼び出しが解決されません。同じ関数を自身のプログラムから直接呼び出す分には動作します（`fill_secure(&mut buf)` は 4 バイトの `List<Byte>` を 4 バイトすべて非ゼロで満たします）ため、乱数生成自体は正常であり、モジュールの配線（wiring）側の問題です。これらのコンストラクタに何を渡してもこの問題を回避できません。

以下の記述は意図されたサーフェスを説明するものであり、適合性表が引用しているエラーバリアントのカバレッジは実際のものですが、実行パスはまだ機能していません。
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

Kirsch-Mitzenmacher の二重ハッシュ法：1 回の HMAC 呼び出し → 2 つの 64 ビット半分値 → `h1 + i × h2 mod m` による k 個のプローブオフセット。典型的な操作時間：エンドツーエンドで約 150 ns。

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

小領域向けの線形カウント補正（linear-counting correction）を備えた Flajolet et al. 2007 アルゴリズムです。精度 `p ∈ [4, 16]` がメモリ量と精度を制御し、p=14 は Redis の PFCOUNT のデフォルト値です。

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// 信頼度 99.9% (1 - δ) で誤差 ≤ 0.1% (ε) — 76 KiB。

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // 過大評価はし得るが過小評価はしない
```

Cormode & Muthukrishnan 2005 アルゴリズムです。幅 w = ⌈e / ε⌉、深さ d = ⌈ln(1/δ)⌉。飽和演算を行う u32 セルを採用しており、40 億回を超える観測が発生するホットアイテムでもラップアラウンドしません。

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` は容量を最小 1 にクランプします。`offer(item)` は最初の `capacity()` 個の要素を保持します。満杯になると、OS の乱数ソースから偏りのない順位（rank）を生成します。その順位が容量未満であれば、新しい要素がそのスロットを置換します。戻り値は、この `offer` によってその要素が保持されたかどうかを示します。`n` 個の要素を観測した後、各要素が保持される確率は `min(1, capacity / n)` になります。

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

`len()` は保持されているサンプル数を数え、`seen()` は入力が破棄された呼び出しを含め、受け付けた `offer` 呼び出し回数を数えます。カウンタは `UInt64` の全範囲をサポートします。`UInt64.MAX` 回の観測後にもう 1 つ要素を提供しようとすると、サンプルが変更される前にパニックします。

`reset()` は保持していた要素をドロップし、容量を保持したままカウントを 0 にリセットします。`take()` はリザーバを消費し、アフィンレコードを含むサンプルを所有権付きの `List<T>` へ移送します。サンプル要素に `Clone` は不要です。

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // デフォルトは 160 仮想ノード (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama 互換の位置導出 — 仮想ノードの位置は `sha256(node_name + "-" + decimal(vnode_idx))[..8]` をリトルエンディアン u64 として計算します。memcached Ketama、Redis `ring_hash`、Envoy `ring_hash` ロードバランサとワイヤ互換です。

1 つのノードを追加または削除しても、`key_count / node_count` 個のエントリのみが移動します（コンシステントハッシュ特性）。`nodes_for_key(key, N)` は優先順位順に異なる N 個のノードを返します（最初にプライマリ、続いてレプリカ）。

---

## `UnionFindInt` と `UnionFind<T>` — 素集合データ構造 {#unionfindint-and-unionfind-disjoint-set-union}

辺が到着するにつれて連結成分を追跡するために素集合フォレスト（disjoint-set forest）を使用します。`union` に成功すると 2 つの成分が統合されます。すでに同じ成分に対して再度 `union` を呼ぶと `false` を返します。クエリにより、所属関係、成分のサイズ、またはすべてのメンバーが共有する代表元を調べることができます。

### 密な整数キー {#dense-integer-keys}

`UnionFindInt.new(n)` は `0..n` の各整数に対して 1 つずつ成分を作成します。共有借用では `representative` を使ってフォレストを検査できます。排他的借用を持つ場合、`find` は経路圧縮（path compression）も同時に行い、後続のクエリを高速化します。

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

`UnionFind<T>` は `Hash` と `Eq` を実装するキーを受け入れます。各一意のキーを 1 つずつ格納し、等値性を用いてハッシュ衝突を解決します。成分の追跡には密な整数フォレストを使用します。所有権付きのキーを返す `find` のみが `T: Clone` を必要とします。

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

`make` はキーを登録し、`union` は両端点を登録します。未登録のキーに対するクエリはそのキー自身のみの単一要素集合として扱われ、登録済みキー数は変更されません。`union` の後に代表元が変わることがあります。所属関係の判定には `same_set` を使用してください。

### 操作コスト {#operation-costs}

| 操作 | 密なフォレスト |
| --- | --- |
| 共有借用による `representative` | ランクによる併合により最悪 `O(log n)` |
| `find`, `union`, `same_set`, `component_size` | 経路圧縮により償却 `O(α(n))` |
| `len`, `component_count` | `O(1)` |
| `UnionFindInt` の `clear` | `O(n)` |

ジェネリック版の操作では、クエリされた各キーのハッシュ計算と、同じハッシュを共有するキー同士の比較も行われます。すべてのキーが同じハッシュを持つ場合、検索時に登録済みのすべてのキーを走査する可能性があります。

---

## コレクションにおける未解決の不具合 {#open-defects-in-collections}

記録された非空マップの検証コントロールでは、3 つの失敗パターンが特定されています。
これらの結果はテスト対象のインタープリタサーフェスに適用されるものであり、完全なネイティブカバレッジを示すものではありません。

| 不具合 | 発生する箇所 | 根拠 |
|---|---|---|
| ソースレイアウトへのアクセスが失敗する場合がある：`entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | 非空マップを含む。メソッドと実行パスに依存する | フィールドアクセス失敗。[Map のサポート状況](#map-support) を参照 |
| `clone` および `partition` がトラップする場合がある | マップのコピーおよび分割 | `Map.clone` および `Map.partition` でのヌルデリファレンス |
| `extend` がレシーバ上の `next` をまったく見つけられない | あるマップを別のマップへマージする操作 | イテレータが期待される箇所にマップがそのまま渡される |

`entry` には非空マップでの失敗コントロールも存在します。空のマップであることだけが失敗の原因ではありません。

基本的な検索および更新操作はインタープリタでカバーされています。ただし、これによってすべての entry 操作、イテレータヘルパー、容量変更、またはネイティブ実行パスの正しさが保証されるわけではありません。[Map のサポート状況](#map-support) を参照してください。

`keys_list()` および `values_list()` を含むキーと値のイテレータは、インタープリタでの実行カバレッジを持っています。マップのコピーは別途制限として残っており、`core.base.data` の `Data.merge` は `Map.clone` を呼び出すため、その失敗に遭遇する可能性があります。

### 回避策 {#workarounds}

`to_entries()` は動作するため、ペアを生成する検索はその上のフィルタとして実装できます。
`entry` 型のコードについては、検索と更新を分けて実行できる操作であれば `get` に続けて `insert` を使用してください。

### 焦点を絞った動作確認済みコントロール {#focused-working-controls}

以下の挙動には個別の実行コントロールが存在します：

* **ミス時の `Map.get`** は `Maybe.None` を返します。
* **`Map.get_mut`** はミス時に `Maybe.None`、ヒット時に可変参照を返します。インタープリタでは、スカラー値の置換およびネストされたバリアントの変更が後続の検索から観測可能です。
* **`Map.contains_key`** は存在するキーに対して `true`、存在しないキーに対して `false` を返します。
* **`Text` の等価性** はバイト列が一致するリテラル同士で `true`、異なるもの同士で `false` になります。
* **`Text.from_utf8_unchecked`** は `as_bytes().len()` が `len()` と一致する `Text` を構築します — 2 バイト入力すれば 2 バイト出力されます。
* **`Reservoir.offer`** は `random_u64` が提供する OS のエントロピーを使用します。

関連する API と実行バックエンドを評価する際は、実行可能なコントロールとリンクされたモジュールごとの監査を参照してください。

## コレクションアーキテクチャ {#collection-architecture}

すべてのコレクションが同等に準備できているわけではありません。以下は、現在インタープリタで何が動作し、動作しない箇所で代わりに何を使うべきかの一覧です。

| モジュール | 状態 | まだ動作しない機能 |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) に置換・移送・カウントオーバーフローの説明があります。 |
| `toposort` | partial | [グラフコレクション](#graph-collections) に順序付けと macOS ネイティブのカバレッジの説明があります。 |
| `heap` | usable | `Heap.into_inner` がジェネリックレシーバ上でディスパッチされません |
| `set` | usable | `into_list` および `extract_if` |
| `map` | partial | [Map のサポート状況](#map-support) に検索・変更・entry・イテレータの制限の説明があります。 |
| `list` | usable | `List.of`、`from_elem`、`fill`、およびシャッフルヘルパー |
| `slice` | usable | `position` が誤ったメソッドへディスパッチされます |
| `multiset` | limited | `iter()` がラッパー越しにディスパッチされません |
| `trie` | partial | インタープリタは完全一致および接頭辞操作をサポートします。macOS ネイティブ実行には固定長配列キーと最長接頭辞検索に制限があります。[バイトトライ](#byte-trie) |
| `btree` | partial | インタープリタはノードの分割・マージを伴う挿入、可変参照による検索、格納エントリの削除、両端からの抽出をサポートします。macOS 上のネイティブ実行では、複数のノード分割を伴ってマップが成長するプログラムでフォールトが発生する場合があります。 |
| `bloom` / `hyperloglog` / `count_min` | limited | これらが共有するハッシュヘルパーがモジュール境界を越えて解決されません |
| `alias_sampler` | limited | 同じ解決不具合により構築がブロックされています |

3 つの確率的データ構造と `alias_sampler` が抱えている原因は 4 つではなく**たった 1 つ**です。モジュール境界を越える呼び出しが生成元モジュール内の数値 ID によって解決されるため、推移的に到達した標準ライブラリ本体（プログラムが直接 `mount` しなかったモジュールの関数）が無関係な関数に着地してしまいます。これは単一の修正で解決できる問題であり、修正されれば 4 つすべてが同時に動作するようになります。
