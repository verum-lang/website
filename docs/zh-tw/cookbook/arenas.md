---
title: "用於剖析樹的 Arena 配置器"
description: "批次配置、批次釋放。針對請求生命週期的工作，略過逐物件的 CBGR 檢查。"
locale: "zh-tw"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/zh-tw/docs/cookbook/arenas"
---

# Arena 配置器 {#arenas}

Arena 透過推進指標（bump-pointer）以 O(1) 時間完成記憶體配置，不個別釋放單一項目，而是在單次呼叫 `reset()` 時將所有物件一併失效。

`GenerationalArena` **沒有**實作 `Drop`：記憶體必須透過明確呼叫 `destroy()` 來釋放，而 `reset()` 則會釋放已汰換的成長區塊（growth chunk）、保留作用中緩衝區供重複使用，並遞增世代編號（generation）。當變數繫結離開作用域時，這兩者都不會自動發生。

**何時適合使用 Arena：**

- 單次剖析作業內的剖析樹（parse tree）。
- 遊戲迴圈單一影格（frame）內的物件。
- 單次 HTTP 請求生命週期內的配置。
- 任何具備明確「批次生命週期」的工作。

---

## 快速入門 {#quick-start}

從可成長的 `GenerationalArena` 配置位元組、確認指標所有權與配置次數、透過 `reset()` 在 O(1) 時間內使整批配置失效，並以 `destroy()` 釋放底層緩衝區：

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

:::caution{title="這是位元組 Arena，而非 Slotmap"}
`GenerationalArena` **不是泛型型別**，也沒有 `ArenaHandle<T>`、`insert`、`get`、`get_mut` 或 `remove`。它是建立在位元組區塊上的推進指標配置器：`alloc` 會傳回原始**位址**（`Int`），且在呼叫 `reset()` 時，單一共用世代計數器會立即讓所有仍存在的參考全部失效。
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// 固定大小 Arena（不會成長）：
let mut fixed = GenerationalArena.new(4096);       // 容量單位為「位元組」

// 採用無上限分塊固定（chunked pinning）的可成長 Arena（max_capacity = 0）：
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 失敗時傳回 0
let aligned = arena.alloc_aligned(64, 32);         // 此路徑不會觸發自動成長

arena.used()        // 所有存活區塊中已配置的位元組數
arena.capacity()    // 所有存活區塊的總位元組容量
arena.remaining()   // 作用中區塊在下次成長前剩餘的位元組數
arena.alloc_count() // 自上次 reset 以來的個別配置次數
arena.generation()  // 供指向此 Arena 的 ThinRef 使用的世代戳記
arena.contains_ptr(addr)                           // 檢查作用中與已汰換的區塊
```

當可成長 Arena 的作用中區塊填滿時，`alloc` 會使用**分塊固定成長（chunked pinning growth）**：配置一個新的歸零區塊，並將先前的區塊固定在原地，而不是搬移或釋放先前的記憶體。因此，既有的原始指標與內部區域控制代碼在成長過程中仍會維持原本的精確位址與有效性，直到透過 `restore()` 回捲、透過 `reset()` 失效，或透過 `destroy()` 釋放為止。在 `ArenaConfig.custom` 中設定 `max_capacity = 0` 可允許無上限成長；任何正值的 `max_capacity` 則會限制所有存活區塊的總合併容量。

`alloc_aligned` **不會**觸發自動成長：若對齊後的需求超過作用中區塊的容量，它會直接傳回 `0`，因為新配置的區塊僅保證 `ARENA_ALIGNMENT`（8 位元組）的基礎對齊，而非任意呼叫端指定的對齊方式。若需要較高的對齊需求，請預先規劃足夠的 Arena 容量：

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

世代編號能讓過期指標成為*可偵測的錯誤*，而非無聲地成為懸置指標（dangling pointer）。`arena.generation()` 會提供寫入建立於 Arena 記憶體上之 `ThinRef` 的戳記值，確保在呼叫 `reset()` 後，針對該參考進行的 CBGR（基於權能與世代的參考）檢查會以 `UseAfterFreeError` 失敗，而不會讀取到被重複利用的位元組。

```verum
arena.reset();      // 釋放已汰換區塊、將作用中區塊的 `used` 重設為 0、
                    // 保留作用中緩衝區供重複使用，並遞增世代編號
arena.destroy();    // 釋放所有區塊（已汰換與作用中區塊）
```

---

## 上下文作用域配置 {#context-scoped-allocation}

`GenerationalArena` **沒有**實作 `Allocator`，因此無法繫結至 `AllocationContext`。實作 `Allocator` 的推進指標配置器是 `MemStackAllocator` —— 四個 `Allocator` 實作分別為 `GlobalAllocator`、`TieredAllocator`、`SimpleAllocator` 與 `MemStackAllocator`。

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` 是陳述式（statement），而非運算式：該區塊沒有回傳值，
    // 因此結果需透過區塊外宣告的變數繫結傳出。
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // O(1) 回捲以供下次剖析使用
    Result.Ok(ast.unwrap())
}
```

在 `provide` 區塊內，宣告 `using [AllocationContext]` 的函式會將其記憶體配置導向 `bump`。離開該區塊後，外層的提供者（provider）會恢復作用。`bump.bytes_used()` 與 `bump.peak()` 會回報該批次作業實際消耗了多少預留空間。

---

## 巢狀作用域 —— `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Arena 的作用域是顯式控制而非詞法作用域（lexical），巢狀結構透過儲存與還原快照來實現：

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // 釋放標記點之後的區塊，並回捲作用中的推進指標
```

如果 Arena 在建立 `mark` 之後曾成長，`restore` 會跨區塊邊界回捲：它會釋放目前的作用中區塊以及任何更新的已汰換區塊、讓快照當時的區塊重新成為作用中區塊，並將推進指標與 `alloc_count` 還原。`restore` 會傳回 `Bool`，當快照已經過期（例如屬於不同的 Arena、期間曾呼叫過 `reset()` 或 `destroy()`，或是來自已捨棄回捲分支的快照）時會傳回 **`false`**。請務必檢查回傳值而不要忽略它：回傳 `false` 表示並未執行回滾。

:::warning{title="restore 的效力比 reset 弱"}
`restore` 在回捲時**不會**遞增世代編號。因此，指向被回滾區間的原始參考雖然在位址上已失效（且被釋放的區塊會解除映射），但在 CBGR 檢查中仍會被視為世代**有效**。唯有 `reset()` 會遞增世代編號，讓過期參考變得可偵測。請僅在沒有任何參考會逃逸出快照標記範圍時才使用 `restore`。
:::

---

## 設計模式 —— 搭配 Arena 的剖析器 {#pattern-parser-with-arena}

由於 Arena 處理的是位元組與位址，建立在其上的具型別樹狀結構會採用與任何索引式樹（index-based tree）相同的方式：節點存放在 `List` 中，而 Arena 負責支撐整個批次的生命週期，而非個別節點。剖析器傳遞的節點識別身分是索引，而非 Arena 控制代碼。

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

將這段剖析流程包裹在 `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)` 中，即可讓具備上下文感知能力的記憶體配置呈現 Arena 形態：預先配置一塊空間以取代逐次配置的 CBGR 設定，並在結束時以 O(1) 時間完成回捲。`NodeId` 保持為 `Copy`，因此樹狀結構完全不需要生命週期標註。

---

## 效能 {#performance}

當物件體積小且共享明確的批次生命週期時，Arena 的效能優於逐物件的堆積（heap）配置：它以連續固定區塊上的推進指標配置，以及 `reset()` 時的單次世代遞增，來換取省略 N 次個別配置與 N 個 CBGR 標頭的開銷。請在目標層級上對你的工作負載進行基準測試（`verum bench`），以量化相較於 `Heap<T>` 與 `List<T>` 儲存的效能提升。

---

## 常見陷阱 {#pitfalls}

- **切勿在呼叫 `reset()` 或 `destroy()` 後繼續持有位址。** 帶有舊世代戳記的參考在下次解參考時會使 CBGR 檢查失敗 —— 這正是 Arena 的正常保護機制，而非需要繞過的臭蟲。
- **`alloc` 在失敗時傳回 `0`** 而非 `Result`。請務必檢查回傳值是否為 `0`。可成長的設定會透過分塊固定進行擴充，不會移動既有的配置；`alloc_aligned` 則永不自動成長，且若作用中區塊無法容納對齊後的需求便會傳回 `0`。
- **當快照過期時 `restore` 會傳回 `false`**（例如在 `reset()` 之後或來自已捨棄的回捲分支），並在不遞增世代編號的情況下釋放快照之後配置的區塊。切勿忽略這個 `Bool` 回傳值。
- **請明確呼叫 `destroy()`。** `GenerationalArena` 沒有實作 `Drop`。
- **Arena 預設不具備執行緒安全性（thread-safe）。** 請為每個執行緒配置獨立的 Arena，或透過 `Shared<Mutex<GenerationalArena>>` 保護共享存取。
- **請勿將 Arena 用於生命週期超越該批次的資料。** 必須逃逸出批次作用域的結果，應在 Arena 重設或結束之前複製到一般的 `Heap` / `Shared` 儲存空間。

---

## 延伸閱讀 {#see-also}

- **[mem → arena](/zh-tw/docs/stdlib/mem#generationalarena)**
- **[mem → 配置器協定](/zh-tw/docs/stdlib/mem#allocator-protocol)** —— `provide AllocationContext` 實際上的需求規格。
- **[mem → 權能](/zh-tw/docs/stdlib/mem#capabilities)** —— 與世代編號一同寫入的權能位元。
- **[效能指南](/zh-tw/docs/guides/performance)** —— 何時該選用 Arena。
