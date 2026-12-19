---
title: パーサー木のためのアリーナ
description: 一括確保・一括解放により、リクエストスコープの処理でオブジェクト単位の CBGR をバイパスします。
locale: "ja"
canonicalId: "cookbook/arenas"
canonicalSha256: "e34d83948c19ae0f"
slug: "/ja/docs/cookbook/arenas"
---

# アリーナ {#arenas}

アリーナとは、O(1) でメモリを確保し、個々の要素を解放することなく、1 回の呼び出しですべてのオブジェクトを一括で無効化するメモリブロックです。

`GenerationalArena` は `Drop` を実装**しません**。バッファは明示的な `destroy()` によって解放され、`reset()` は世代（generation）をインクリメントしつつバッファ自体は保持します。どちらもスコープを抜けるだけでは実行されません。

**アリーナを使うべき場面：**

- 単一のパース処理内で生成されるパース木。
- 単一フレーム内で使われるゲームループ上のオブジェクト。
- 単一の HTTP リクエスト内にスコープが限定されたメモリ確保。
- 明確に定義された「バッチ単位のライフタイム」を持つあらゆるデータ。

---

## `GenerationalArena` {#generationalarena}

:::caution{title="スロットマップではなくバイトアリーナです"}
`GenerationalArena` は**ジェネリックではなく**、`ArenaHandle<T>`、`insert`、`get`、`get_mut`、`remove` といった API は存在しません（以前のバージョンのこのページではそれらを解説していました）。実際に提供されているのはバイトバッファ上のバンプアロケータであり、**アドレス**（`Int`）を返し、単一の共有世代カウンタによってすべての未解放参照を一括で無効化します。
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

let mut arena = GenerationalArena.new(4096);       // 容量はバイト単位

let addr = arena.alloc(64);                        // 収まらない場合は 0
let aligned = arena.alloc_aligned(64, 32);         // このパスでは自動拡張されない

arena.used()        // 払い出し済みバイト数     arena.capacity()
arena.remaining()   // capacity - used          arena.alloc_count()
arena.generation()  // このアリーナを指す ThinRef に刻む世代スタンプ
arena.contains_ptr(addr)                           // このアドレスは本アリーナの領域内か
```

設定が許可している場合、`alloc` はバッファを拡張しますが、`alloc_aligned` は拡張しません。拡張によってベースアドレスが移動すると、新しいベースアドレスが呼び出し元の要求したアライメントを満たさなくなる可能性があるためです。アライメントが必要な場合は、あらかじめ十分なサイズでアリーナを確保してください。

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

世代番号は、無効なポインタを単なるダングリングポインタにせず、*検出可能*にするための仕組みです。`arena.generation()` はアリーナメモリ上に構築される `ThinRef` に刻印する値であり、`reset()` の後にその参照に対して CBGR（ケイパビリティ付き世代参照）チェックが走ると、再利用されたバイト列を読む代わりに `UseAfterFreeError` で失敗するようになります。

```verum
arena.reset();      // O(1): 世代をインクリメントし、`used` を 0 に巻き戻す
                    // バッファ自体は保持されて再利用される
arena.destroy();    // バッファをアロケータへ返却する
```

---

## コンテキストスコープ付きのアロケーション {#context-scoped-allocation}

`GenerationalArena` は `Allocator` を実装**しない**ため、`provide` で供給することはできません。`Allocator` を実装するバンプアロケータは `MemStackAllocator` です。`Allocator` の実装型は `GlobalAllocator`、`TieredAllocator`、`SimpleAllocator`、`MemStackAllocator` の 4 つです。

```verum
mount core.mem.MemStackAllocator;

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` は式ではなく文（STATEMENT）です。ブロックは値を返さないため、
    // 結果はブロックの外側で宣言した束縛を通じて外へ持ち出します。
    let mut ast: Maybe<Ast> = Maybe.None;
    provide Allocator = bump in {
        ast = Maybe.Some(parse_body(source));   // 内部の Heap.new はすべてバンプ確保になる
    }
    bump.reset();                      // 次のパースに向けて O(1) で巻き戻し
    Result.Ok(ast.unwrap())
}
```

`provide` ブロックの内部では、すべての `Heap.new(...)` によるメモリ確保がこのバンプアロケータを経由します。ブロックの外に出ると、通常の CBGR アロケーションに戻ります。`bump.used()` と `bump.peak()` で、そのバッチ処理が予約領域を実際にどれだけ消費したかを確認できます。

---

## ネストされたスコープ — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

:::caution{title="`new_region` は存在しません"}
`core.security.new_region` も `Region<'_, T>` も存在しません。以前このセクションで説明されていたクロージャスコープ形式は実装されませんでした。
:::

アリーナのスコープはレキシカルではなく明示的に管理され、ネストは保存したバンプ位置を使って実現します。

```verum
type ArenaSnapshot is { used: Int, alloc_count: Int, generation: Int };

let mut arena = GenerationalArena.new(64 * 1024);
let mark = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

arena.restore(mark);      // `mark` 以降に確保されたものはすべて破棄される
```

`restore` は `Bool` を返し、スナップショットが古くなっている場合（つまり、途中で `reset()` が呼ばれて世代が進んだ場合）は **false** を返します。戻り値を捨てずに必ず確認してください。ここで `false` が返った場合、ロールバックは行われておらず、バンプポインタは `reset` が置いた位置のままです。

:::warning{title="`restore` は `reset` より弱い保証です"}
`restore` は世代をインクリメント**せずに**バンプポインタを巻き戻します。そのため、巻き戻された領域を指す参照はアドレスとしては無効になりますが、世代としては**有効なまま**残ります。その結果、CBGR チェックを通過してしまい、その後アリーナが別の用途に払い出したバイト列を読み取ってしまう恐れがあります。古い参照を検出可能にするのは `reset()` です。`restore` は、マークを跨いで参照が保持されていないことが明確に確認できる箇所でのみ使用してください。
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

このパース処理を `provide Allocator = bump` で包むことで、アロケーションの挙動がアリーナ型になります。`List` が拡張されるたびに CBGR 確保を行う代わりに、最初に一括で領域を予約し、最後に O(1) で巻き戻せます。`NodeId` は `Copy` のままであるため、いずれにしても木構造にライフタイムは絡みません。

---

## パフォーマンス {#performance}

以前このページには、`Heap<Node>`（ノード単位）の 145 ms / 88 MB に対して `GenerationalArena` が 82 ms / 42 MB（M3 Max 上）という比較表や、さらにその前には `new_region` の行も掲載されていました。しかしいずれの行も存在しない API を計測したものだったため、数値を修正するのではなく表全体を削除しました。実際に提供されているアリーナで比較計測が行われるまでは、代替の数値はここには記載しません。

それでも本質的な構図は変わりません。オブジェクトが小さくライフタイムが明確なスコープに収まる場合、N 回の個別確保と N 回の CBGR スタンプ付与を、1 回の領域予約と 1 回の世代インクリメントに置き換えられるため、アリーナはオブジェクト単位のヒープ確保より高速になります。

---

## 落とし穴 {#pitfalls}

- **`reset()` や `destroy()` を越えてアドレスを保持しない。** 古い世代でスタンプされた参照は、次の参照外しで CBGR チェックに失敗します。これはバグではなく、アリーナが正しく機能している証拠ですので、回避しようとしないでください。
- **`alloc` は失敗時に `Result` を返さず `0` を返します。** 必ず確認してください。さらに `alloc_aligned` は拡張せずにそのまま失敗を返します。
- **`restore` は `reset()` によってスナップショットが無効化されると `false` を返します。** この `Bool` 値を無視しないでください。
- **アリーナはデフォルトではスレッドセーフではありません。** 複数のタスクから同じアリーナへ確保する場合は `Shared<Mutex<GenerationalArena>>` を使用してください。
- **バッチを超えて生き残るデータにアリーナを使わない。** スコープ外へ持ち出す結果は、アリーナが終了する前に通常の `Heap` / `Shared` ストレージへコピーする必要があります。

---

## 関連項目 {#see-also}

- **[mem → arena](/ja/docs/stdlib/mem#generationalarena)**
- **[mem → allocator プロトコル](/ja/docs/stdlib/mem#allocator-protocol)** — `provide Allocator` が実際に要求する仕様。
- **[mem → ケイパビリティ](/ja/docs/stdlib/mem#capabilities)** — 世代番号とともに刻印されるケイパビリティビット。
- **[パフォーマンス](/ja/docs/guides/performance)** — アリーナを使うべきタイミング。
