---
title: パーサー木のためのアリーナ
description: 一括確保・一括解放により、リクエストスコープの処理でオブジェクト単位の CBGR をバイパスします。
locale: "ja"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/ja/docs/cookbook/arenas"
---

# アリーナ {#arenas}

アリーナはバンプポインタを進めることで O(1) でメモリを確保し、個々の要素を解放することなく、1 回の `reset()` 呼び出しですべてのオブジェクトを一括で無効化します。

`GenerationalArena` は `Drop` を実装**しません**。メモリは明示的な `destroy()` によって解放され、`reset()` はリタイア済みの拡張チャンクを解放しつつアクティブバッファを再利用のために保持し、世代（generation）をインクリメントします。どちらも束縛がスコープを抜けただけでは自動的には実行されません。

**アリーナを使うべき場面：**

- 単一のパース処理内で生成されるパース木。
- 単一フレーム内で使われるゲームループ上のオブジェクト。
- 単一の HTTP リクエスト内にスコープが限定されたメモリ確保。
- 明確に定義された「バッチ単位のライフタイム」を持つあらゆるデータ。

---

## クイックスタート {#quick-start}

拡張可能な `GenerationalArena` からバイト列を確保し、ポインタの所有権と確保回数を確認した上で、`reset()` によってバッチ全体を O(1) で無効化し、`destroy()` で背後にあるバッファを解放します：

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="スロットマップではなくバイトアリーナです"}
`GenerationalArena` は**ジェネリックではなく**、`ArenaHandle<T>`、`insert`、`get`、`get_mut`、`remove` といった API はありません。バイトチャンク上のバンプアロケータであり、`alloc` は生の**アドレス**（`Int`）を返し、単一の共有世代カウンタが `reset()` 時にすべての未解放参照を一括で無効化します。
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// 固定サイズのアリーナ（拡張なし）:
let mut fixed = GenerationalArena.new(4096);       // 容量はバイト単位

// 無制限のチャンク固定拡張を行う拡張可能アリーナ（max_capacity = 0）:
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 失敗時は 0
let aligned = arena.alloc_aligned(64, 32);         // このパスでは自動拡張されない

arena.used()        // 生存中の全チャンクにわたる確保済みバイト数
arena.capacity()    // 生存中の全チャンクにわたるバイト容量
arena.remaining()   // 拡張前のアクティブチャンク内残余バイト数
arena.alloc_count() // 前回のリセット以降の個別割り当て回数
arena.generation()  // このアリーナを指す ThinRef に刻む世代スタンプ
arena.contains_ptr(addr)                           // アクティブ + リタイア済みチャンクを確認
```

拡張可能なアリーナのアクティブチャンクが満杯になると、`alloc` は**チャンク固定拡張**（chunked pinning growth）を使用します。すなわち、既存のメモリを移動・解放するのではなく、ゼロ初期化された新しいチャンクを確保し、直前のチャンクをその場に固定します。そのため、既存の生ポインタおよび内部リージョンハンドルは、`restore()` で巻き戻されるか、`reset()` で無効化されるか、`destroy()` で解放されるまで、拡張の前後でも正確なアドレスで有効なまま保たれます。`ArenaConfig.custom` で `max_capacity = 0` を設定すると無制限拡張が許可され、正の `max_capacity` を設定すると生存中の全チャンク合計容量の上限となります。

`alloc_aligned` は自動拡張を**行いません**。アライメント済み要求がアクティブチャンクの容量を超える場合、新しく確保されるチャンクが保証するベースアライメントは任意の呼び出し側アライメントではなく `ARENA_ALIGNMENT`（8 バイト）のみであるため、`0` を返します。より大きなアライメントが必要な場合は、あらかじめ十分なサイズでアリーナを確保してください。

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

世代番号は、無効なポインタを気づかれずにダングリングさせるのではなく、*検出可能*にするための仕組みです。`arena.generation()` はアリーナメモリ上に構築される `ThinRef` に刻印する値であり、`reset()` の後にその参照に対して CBGR（ケイパビリティ付き世代参照）チェックが走ると、再利用されたバイト列を読む代わりに `UseAfterFreeError` で失敗するようになります。

```verum
arena.reset();      // リタイア済みチャンクを解放し、アクティブチャンクの `used` を 0 に巻き戻し、
                    // アクティブバッファを再利用のために保持し、世代をインクリメントする
arena.destroy();    // すべてのチャンク（リタイア済み + アクティブ）を解放する
```

---

## コンテキストスコープ付きのアロケーション {#context-scoped-allocation}

`GenerationalArena` は `Allocator` を実装**しない**ため、`AllocationContext` に束縛することはできません。`Allocator` を実装するバンプアロケータは `MemStackAllocator` です。`Allocator` の実装型は `GlobalAllocator`、`TieredAllocator`、`SimpleAllocator`、`MemStackAllocator` の 4 つです。

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` は式ではなく文（STATEMENT）です。ブロックは値を返さないため、
    // 結果はブロックの外側で宣言した束縛を通じて外へ持ち出します。
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // 次のパースに向けて O(1) で巻き戻し
    Result.Ok(ast.unwrap())
}
```

`provide` ブロックの内部では、`using [AllocationContext]` を宣言している関数が自身のメモリ確保を `bump` 経由で行います。ブロックの外に出ると、囲むプロバイダに戻ります。`bump.bytes_used()` と `bump.peak()` で、そのバッチ処理が予約領域を実際にどれだけ消費したかを確認できます。

---

## ネストされたスコープ — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

アリーナのスコープはレキシカルではなく明示的に管理され、ネストはスナップショットの保存と復元を使って実現します。

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // `mark` 以降のチャンクを解放し、アクティブなバンプポインタを巻き戻す
```

`mark` 以降にアリーナが拡張していた場合、`restore` はチャンク境界をまたいで巻き戻します。すなわち、現在のアクティブチャンクとそれ以降の新しいリタイア済みチャンクを解放し、スナップショット元のチャンクを再びアクティブにしたうえで、バンプポインタと `alloc_count` を復元します。`restore` は `Bool` を返し、スナップショットが古くなっている場合（別のアリーナ、途中の `reset()` または `destroy()`、あるいは破棄された巻き戻し分岐からのスナップショット）は **`false`** を返します。戻り値を捨てずに必ず確認してください。`false` が返った場合、ロールバックは実行されていません。

:::warning{title="restore は reset より弱い保証です"}
`restore` は世代をインクリメント**せずに**巻き戻します。そのため、巻き戻された領域を指す生参照はアドレスとしては無効（解放されたチャンクはアンマップ済み）になりますが、CBGR チェックに対しては世代としては**有効なまま**残ります。世代をインクリメントして古い参照を検出可能にするのは `reset()` です。`restore` は、スナップショットマークを越えて参照が脱出しない場合にのみ使用してください。
:::

---

## パターン — アリーナを使ったパーサー {#pattern-parser-with-arena}

アリーナはバイトとアドレスを扱うため、その上に型付きの木構造を構築する場合は一般的なインデックスベースの木と同じ方法をとります。すなわち、ノードは `List` に格納し、アリーナは個々のノードではなくバッチ全体のライフタイムを支えます。パーサーが引き回すノードの識別子はアリーナハンドルではなくインデックスです。

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

このパース処理を `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)` で包むことで、コンテキスト対応のアロケーションの挙動がアリーナ型になります。割り当てごとの CBGR セットアップの代わりに、最初に一括で領域を予約し、最後に O(1) で巻き戻せます。`NodeId` は `Copy` のままであるため、木構造にライフタイム注釈は不要です。

---

## パフォーマンス {#performance}

オブジェクトが小さく明確なバッチライフタイムを共有する場合、アリーナはオブジェクト単位のヒープ確保より高い性能を発揮します。N 回の個別確保と N 個の CBGR ヘッダを、連続した固定チャンク上のバンプポインタ割り当てと `reset()` 時の 1 回の世代インクリメントに置き換えられるためです。対象ティアでワークロードをベンチマーク（`verum bench`）し、`Heap<T>` や `List<T>` ベースの格納方式と比較して実際の効果を測定してください。

---

## 落とし穴 {#pitfalls}

- **`reset()` や `destroy()` を越えてアドレスを保持しない。** 古い世代でスタンプされた参照は、次の参照外しで CBGR チェックに失敗します。これはバグではなく、アリーナが正しく機能している証拠ですので、回避しようとしないでください。
- **`alloc` は失敗時に `Result` ではなく `0` を返します。** 必ず `0` かどうかを確認してください。拡張可能な設定では既存の割り当てを移動することなくチャンク固定拡張を行います。一方、`alloc_aligned` は一切拡張せず、アクティブチャンクにアライメント要求が収まらない場合は `0` を返します。
- **`restore` はスナップショットが古い場合（`reset()` 後や破棄済みの巻き戻し分岐など）に `false` を返し**、スナップショット以降に確保されたチャンクを世代インクリメントなしで解放します。この `Bool` 値を無視しないでください。
- **`destroy()` を明示的に呼び出す。** `GenerationalArena` には `Drop` 実装がありません。
- **アリーナはデフォルトではスレッドセーフではありません。** スレッドごとに 1 つのアリーナを使用するか、共有アクセスを `Shared<Mutex<GenerationalArena>>` で保護してください。
- **バッチを超えて生き残るデータにアリーナを使わない。** スコープ外へ持ち出す結果は、アリーナがリセットまたは終了する前に通常の `Heap` / `Shared` ストレージへコピーする必要があります。

---

## 関連項目 {#see-also}

- **[mem → arena](/ja/docs/stdlib/mem#generationalarena)**
- **[mem → allocator プロトコル](/ja/docs/stdlib/mem#allocator-protocol)** — `provide AllocationContext` が実際に要求する仕様。
- **[mem → ケイパビリティ](/ja/docs/stdlib/mem#capabilities)** — 世代番号とともに刻印されるケイパビリティビット。
- **[パフォーマンス](/ja/docs/guides/performance)** — アリーナを使うべきタイミング。
