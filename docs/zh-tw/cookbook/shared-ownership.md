---
title: "Shared<T> 與使用 Weak<T> 打破循環"
description: "多擁有者堆積、參考計數，以及在不造成記憶體洩漏的情況下打破循環。"
locale: "zh-tw"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/zh-tw/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` 代表唯一所有權；`Shared<T>` 透過原子參考計數支援多個擁有者；`Weak<T>` 則用於打破參考循環。

## 快速入門 {#quick-start}

透過 `get_mut()` 就地修改唯一擁有的 `Shared<Int>`，再進行複製以跨控制代碼共享唯讀所有權，並觀察 `strong_count()` 的變化：

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### 何時該選用 `Shared` {#when-to-reach-for-shared}

- 多個任務需要讀取同一份資料。
- 你希望當沒有任何對象參考該資料時，它會自動釋放。
- 你無法（或不想）強制指定單一擁有者。

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // 強參考計數遞增為 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

所有的複本都指向同一份承載資料。最後一個強擁有者被銷毀時會連帶釋放該承載資料。弱控制代碼可以比承載資料活得更久，並保留用於存放參考計數的記憶體配置。

### 使用 `get_mut` 取得獨佔存取權 {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

進行共享讀取時請使用 `borrow()`（或 `get()`）。透過 `get_mut()` 寫入則要求必須具有可變控制代碼、僅有一個強擁有者，且弱控制代碼數量為零。`is_unique()` 僅會檢查強參考計數。

在 `core/base/memory.vr` 內部，`get_mut()` 會透過比較並交換（CAS）在弱計數字組（`WEAK_COUNT_LOCKED`）上取得原子鎖定狀態，同時檢查 `strong_count == 1`，以與並行的 `downgrade()` 呼叫進行序列化。若要在 `T: Clone` 時進行寫入時複製（clone-on-write）修改，請使用 `make_unique()`；若要在身為最後一個強擁有者時將 `T` 移出，請使用 `try_unwrap()`。若該值會被多個任務並行更新，請改為共享原子計數器或經過同步保護的容器。

### 若沒有 `Weak`，循環會造成洩漏 {#cycles-leak-without-weak}

子節點透過 `Shared` 指向父節點會產生自動參考計數（ARC）無法打破的參考循環：

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// 父節點擁有子節點；子節點又擁有父節點。兩者的參考計數都不會歸 0。
// 造成記憶體洩漏。
```

### 使用 `Weak` 打破循環 {#break-with-weak}

以下宣告草圖展示了擁有子節點的邊，以及指向父節點的弱連結：

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // 非擁有式參考
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

更新共享節點需要明確的修改 API。上述所有權拓樸並無法讓透過複製控制代碼進行的修改成為合法操作；當原始強控制代碼仍存活時，`clone().get_mut().unwrap()` 無法建立獨佔存取權。

- `s.downgrade() -> Weak<T>` — 建立一個非擁有式的弱控制代碼。
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — 若目標仍存活則回傳 `Some`；若最後一個 `Shared` 已被釋放則回傳 `None`。
- `Weak` 不會讓承載資料的配置保持存活；僅涉及 `Shared` + `Weak` 的循環能夠正確釋放。

### 典型案例 {#typical-cases}

| 關聯性 | 模式 |
|---|---|
| 樹狀結構（父節點擁有子節點） | 父節點使用 `Shared`，子節點使用 `Weak` 反向指標 |
| 觀察者（Observer） | 主體保留 `List<Weak<Observer>>`；觀察者持有 `Shared<Subject>`（或不持有） |
| 對已載入值持有弱參考的快取 | `Map<Key, Weak<Value>>` |
| 具有共享節點的圖（Graph） | `Shared<Mutex<GraphData>>` — 集中管理資料，徹底避免循環 |

### 計數檢視 {#count-inspection}

```verum
let strong = s.strong_count();      // 目前的 Shared 複本數量
let weak = s.weak_count();          // 目前的 Weak 複本數量
```

### 執行緒安全性 {#thread-safety}

- 當 `T: Send + Sync` 時，`Shared<T>` 同時具備 `Send` 與 `Sync`。
- 複製（cloning）與釋放（dropping）皆為原子操作。
- **內部修改仍需要同步機制** — 對於多任務寫入，請將其包裝在 `Mutex<T>` / `RwLock<T>` 中，或使用原子型別（`AtomicInt`、`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`）。

### 常見陷阱 — 無意間建構出循環 {#pitfall-accidentally-constructing-a-cycle}

請務必檢查*雙向指標*：如果 `Shared<Parent>` 持有 `List<Shared<Child>>`，而 `Shared<Child>` 又持有 `Shared<Parent>`，這就構成了循環。這兩條箭頭中**必須**有一條是 `Weak`。

### 為何沒有獨立的單執行緒 `Rc<T>`？ {#why-no-separate-single-threaded-rc}

Verum 只公開一種具原子計數器的參考計數控制代碼 `Shared<T>`。其代價是每次 `.clone()` 需要一次原子 fetch-add，每次釋放需要一次原子 fetch-sub — 在現代 CPU 上通常僅需 1–2 ns，而且相較於周圍的記憶體存取流量，位於同一快取行（cache line）上的無競爭原子操作幾乎是零成本的。

在極少數緊密單執行緒迴圈中確實需要計較原子操作成本的情況下，請優先選用內聯替代方案 — 傳遞 `&T` 參考、將所有權置於父層 `Heap<T>` 背後，或使用 `Cow.Borrowed`。如此一來，成本模型會在型別邊界處明確呈現，而不會隱藏在另一套平行的參考計數型別背後。

### 延伸閱讀 {#see-also}

- **[base → memory](/zh-tw/docs/stdlib/base#heap-shared-cow-pin)** — `Heap`、`Shared`、`Weak`。
- **[mem](/zh-tw/docs/stdlib/mem#shared-atomically-ref-counted)** — 實作細節。
- **[共享狀態](/zh-tw/docs/cookbook/shared-state)** — 多任務修改模式。
