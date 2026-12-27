---
sidebar_position: 2
title: 意味的誠実さ
description: 型名は値の格納方法ではなく、値が何を意味するかを名乗ります。
locale: "ja"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/ja/docs/foundations/semantic-honesty"
---

# 意味的誠実さ {#semantic-honesty}

> 型名とは**値がどのように格納されているか**ではなく、**値が何を意味するか**についての約束です。

この単一の原則を一貫して適用していることが、Verum のコードが現在の姿で読める理由であり、言語の[設計原則](/ja/docs/foundations/principles)の 2 番目にあたります。このページでは、それが何を意味し、どのようなコストを伴い、何を禁じているのかを説明します。

## クイックスタート {#quick-start}

実行可能なスニペットで Verum の意味的な語彙（`Text`、`List`、`Map`、`Maybe`）を直接体験してみましょう。

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## 実装寄りの名前がもたらす問題 {#the-problem-with-operational-names}

多くのシステム言語では、既定のコレクションは `Vec<T>`（Rust）、`vector<T>`（C++）、`ArrayList<T>`（Java）と呼ばれます。名前はメモリ配置 — 連続記憶域上の可変長配列 — を表しています。

しかし API の利用者がメモリ配置を気にする場面は稀です。利用者が気にするのは次の点です。

- 順序が保たれること。
- 末尾への追加が償却 O(1) で行えること。
- O(1) でインデックス参照できること。

記憶域が連続しているか、幾何級数的に拡張されるか、ヒープに割り当てられるかは関心事ではありません。それらは実装上の選択です。

名前が*実装そのもの*になると、3 つのコストが積み上がります。

1. **リファクタリングに伴う改名。** 先頭への追加も必要になったため `Vec` を `VecDeque` に変更すると、単に順序付きコレクションであることしか気にしない呼び出し元まですべて書き換える羽目になります。
2. **実装が漏れる公開 API。** `fn process(xs: &Vec<Int>)` というシグネチャは、関数本体がバッファ形状や容量に一切依存していなくても、別のバッキング表現を渡すことを禁じてしまいます。
3. **ドキュメントのドリフト。** 型名が振る舞いの保証ではなくマイクロ最適化のヒントになり下がります。読み手は `HashMap` が平均 O(1) のために選ばれたのか、それとも作者が他のマップ型を知らなかっただけなのか判別できません。

名前が*意味そのもの*であれば、実装は進化でき、実際に進化します。

## Verum における命名 {#how-verum-names-things}

| 概念                           | 型                      | 避けた実装寄りの名前      |
|--------------------------------|-------------------------|---------------------------|
| 順序付きコレクション           | `List<T>`               | `Vec`, `ArrayList`        |
| キーと値の写像                 | `Map<K, V>`             | `HashMap`, `Dict`         |
| 順序なし集合                   | `Set<T>`                | `HashSet`                 |
| 順序付き写像                   | `BTreeMap<K, V>`        | `TreeMap`                 |
| 両端キュー                     | `Deque<T>`              | `VecDeque`                |
| 優先度付きキュー               | `BinaryHeap<T>`         | `PriorityQueue`           |
| UTF-8 テキスト                 | `Text`                  | `String`, `str`           |
| 所有ヒープ割り当て             | `Heap<T>`               | `Box`                     |
| アトミック参照カウント割り当て | `Shared<T>`             | `Arc`, `Rc`, `shared_ptr` |
| 省略可能な値                   | `Maybe<T>`              | `Option`, `Optional`      |
| 失敗しうる結果                 | `Result<T, E>`          | —                         |
| 内部可変性セル                 | `Cell<T>`, `RefCell<T>` | —                         |
| 管理されたスコープ付き参照     | `&T`                    | `*const T`, `*mut T`      |
| 生バイトバッファ要素           | `Byte`, `Bytes`         | `u8`, `Vec<u8>`           |

### 悩ましいケース {#the-tough-cases}

上の表にも、なお実装の色合いを残す名前がいくつかあります。

- `BTreeMap<K, V>` —「B 木」は具体的なデータ構造です。
- `BinaryHeap<T>` —「二分ヒープ」は具体的なデータ構造です。
- `Shared<T>` — アトミック参照カウントを持つ単一のハンドル（`core.base.memory`）。`Arc` / `Rc` の二分を持ち込まずにスレッド間の共有所有を表現し、非所有ハンドルには `Weak<T>` を用います。
- `Cell<T>` と `RefCell<T>` — `core.base.cell` は値置換による内部可変性（`Cell<T>`）と実行時動的借用検査（`RefCell<T>`）の明確な区別を、`OnceCell<T>` および `LazyCell<T>` とともに提供します。

原則は「データ構造を決して名前に出すな」という硬直したものではなく、*合理的に変わりうる実装詳細に名前を縛り付けない*というものです。`Map<K, V>` の内部ハッシュ戦略は公開シグネチャを一切改名せずに進化でき、名前は変わりません。一方 `BTreeMap<K, V>` では「B 木」そのものが本質です。順序付き走査、対数時間の範囲探索、キャッシュ挙動を求めて B 木を選ぶのであり、単に `OrderedMap` と呼ぶと選択の動機となったアルゴリズム契約を隠してしまいます。

### `Heap` 対 `Box` {#heap-vs-box}

`Heap<T>` はヒープ上の所有割り当てです。その名前は誠実です。*値はヒープ上に存在する*とそのまま伝えます。スマートポインタを自称することも、借用チェッカに魔法のように関与すると主張することもしません。ヒープ上の値を生かし続ける仕組みそのものです。

`Box<T>` は同じ意味論を持ちますが、それを使う言語では配置場所ではなく格納容器（*箱*）を前景化します。Verum が `Heap<T>` を選ぶのは、言語の他の部分が値が*どこに*生きるかという生存期間で語るのに対し、`Box` がレイアウトで語るからです。

## 日常の開発で実感する効果 {#consequences-you-feel-every-day}

### テストが明快になる {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

このシグネチャは背後のメモリ配置について何も要求しません。モック、プロパティ生成器、テストフィクスチャはアロケータやバッファ戦略ではなく意味契約を中心に自由に組み立てられます。

### ドキュメントが短くなる {#documentation-is-shorter}

API ドキュメントが自然な文章として読めます。「ユーザーのリストを返す」は正確でありかつ簡潔です。`List<T>` のドキュメントを「ヒープ上に割り当てられた所有済みの連続可変長バッファ」と書き始める必要はありません。Verum の `List<T>` はそのまま `T` のリストだからです。

### リファクタリングが局所化する {#refactoring-is-local}

先頭追加を O(1) にしたくなって内部の `List` を `Deque` へ変えても、変更は定義とキュー意味論に依存する箇所にとどまります。反復するだけのコードは変わりません。

### 検証が容易になる {#verification-is-easier}

篩型述語はバッファ形状ではなく論理的性質 — `self.is_sorted()` や `self.len() > 0` — を語ります。検証エンジンは `Vec<T, A: Allocator>` よりも `List<T>` についてずっと自然に推論できます。`Allocator` パラメータは論理的情報を持たず、すべてのコレクションシグネチャにそれを露出すると決めた言語設計の副産物にすぎません。

### ターゲット横断の表現の自由 {#representation-freedom-across-targets}

利用者コードが固定の記憶構造ではなく意味契約で `List<T>` や `Map<K, V>` を名指すため、標準ライブラリ実装やターゲットプロファイルは呼び出し元のシグネチャを壊さずに内部表現やアロケータ基盤を調整できます。この自由は*利用者が不要なレイアウト約束を書き込まなかった*からこそ成り立ちます。

## エスケープハッチ {#the-escape-hatches}

FFI 境界、キャッシュ局所性のマイクロ最適化、特定のアライメントなど、レイアウトが本当に重要な場面のために、Verum は明示的な抜け道を用意しています。

### より狭いケイパビリティ契約を要求する {#request-a-narrower-capability-contract}

```verum
// リソース型やコンテキスト型を必要最小限のケイパビリティへ絞り込む:
type ReadOnlyDb is Database with [Read];
```

ケイパビリティの縮約は API に許される操作を絞り込みつつケイパビリティ部分型付けを保ちます。より広い権限集合（例：`Database with [Read, Write]`）を持つ呼び出し元は、`Database with [Read]` を要求する箇所へそのまま渡せます。

### 固定長配列や `@repr(C)` レイアウトへ降りる {#drop-to-fixed-arrays-or-repr-c-layouts}

固定のパック済み連続レイアウトが必要なときや C ABI 境界を跨ぐときは、レイアウトの選択を明示します。

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

`@repr(C)` 属性と生ポインタ `*mut Byte` によりレイアウト上の約束が明示され、意味的な `List<Byte>` を装うことはありません。レイアウト自体が契約の一部である場面では、固定長スタック配列 `[T; N]` やスライス `&[T]` も連続メモリを直接表現します。

### 性能のために階層参照を使う {#use-a-tiered-reference-for-performance}

実行時参照チェックからの最も一般的な脱出口は[3 層参照システム](/ja/docs/language/references)です。エスケープ解析で CBGR チェック不要と証明できる箇所では `&List<T>` を `&checked List<T>` に昇格でき、安全性証明を自前で担う場合は `&unsafe List<T>` を使えます。

## 意味的誠実さでは*ない*もの {#what-semantic-honesty-is-not}

- 「どこにも実装名を書かない」ことではありません。B 木が本質であるときには B 木と呼びます。
- 「あらゆる箇所で抽象プロトコルを使う」ことではありません。抽象コレクションプロトコルだけでジェネリック化された関数は、コンパイル時間と可読性の両面で高くつきがちです。意味的に誠実な具象型が既定であり、ジェネリックプロトコルは一般化のための手段です。
- 「利用者コードで実装寄りの名前を禁じる」ことではありません。プログラムが本当に `SwissTable` を必要とするなら `SwissTable` と名付けて構いません。この原則が適用されるのは*標準ライブラリの公開サーフェス*です。

## 引き受けるコスト {#what-we-pay-for}

意味的誠実さは無償ではありません。具体的には次のコストを払います。

- **標準ライブラリ側の明示的なプロトコル配線。** `List<T>` は `Index<Int>`、`IndexMut<Int>`、`Length`、`IntoIterator`、`FromIterator<T>`、`Extend<T>` を実装しており、ジェネリック関数は具体的な記憶戦略に結合せずに必要な振る舞い特性へ依存できます。
- **意味型と FFI レイアウト型の明確な分離。** C ABI 境界を跨ぐ際は、すべての標準コレクションが C 互換レイアウトを持つと仮定するのではなく、明示的な `@repr(C)` レコード、パック済み `[Byte; N]` 配列、または生ポインタを用います。
- **学習コスト。** `Vec` / `HashMap` / `Option` に慣れた学習者は名前の対応付けに 1〜2 分かかります。しかしその後は元の言語よりも速く Verum のコードを読めるようになります。

このトレードオフは意図的なものです。標準ライブラリ側の小さな規律によって、言語の寿命全体にわたる利用者コードの書き換えコストを大きく削減できます。

## この原則が現れる場所 {#where-the-rule-shows-up}

- **コレクション** — [`stdlib/collections`](/ja/docs/stdlib/collections)（`List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`）。
- **メモリ** — [`stdlib/mem`](/ja/docs/stdlib/mem)（CBGR 参照とアロケータ）および [`stdlib/base`](/ja/docs/stdlib/base)（`Heap`、`Shared`、`Weak`）。
- **テキスト** — [`stdlib/text`](/ja/docs/stdlib/text)（`String` ではなく `Text`）。
- **エラーと省略可能値** — [`stdlib/base`](/ja/docs/stdlib/base)（`Option` ではなく `Maybe` と `Result`）。
- **アロケーション** — [`cookbook/arenas`](/ja/docs/cookbook/arenas)。

## 関連項目 {#see-also}

- **[設計原則](/ja/docs/foundations/principles)** — 原則 2。
- **[他言語との比較](/ja/docs/foundations/comparisons)** — Rust、Swift、Haskell と並べたときの違い。
- **[言語概要](/ja/docs/language/overview)** — 型スタックにおける意味的誠実さの位置付け。
- **[`stdlib/collections`](/ja/docs/stdlib/collections)** — コレクション一覧。
