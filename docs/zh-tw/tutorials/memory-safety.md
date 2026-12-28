---
sidebar_position: 10
title: 記憶體安全（CBGR）
description: 以三種方式實作雙向鏈結串列，深入理解 Tier 0、Tier 1 與 Tier 2 參考。
locale: "zh-tw"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/zh-tw/docs/tutorials/memory-safety"
---

# 教學：以 CBGR 實現記憶體安全 {#tutorial-memory-safety-with-cbgr}

CBGR（基於權能與世代的參考，Capability-Based Generational References）是 Verum 的記憶體安全系統。與單一所有權模型（如 Rust）或垃圾回收器（如 Go）不同，CBGR 提供**三個參考層級（tier）**，分別具備不同的成本與安全權衡。

本教學將透過一個小型專案來實作：**雙向鏈結串列（DLL）**，並分別以三種方式（每個層級一種）完成。在教學結束時，你將會了解每個層級適用的時機，以及編譯器如何自動在它們之間進行提升（promotion）。

**時間：45 分鐘。**

**先備知識：**[Hello, World](/zh-tw/docs/getting-started/hello-world)，具備 `&T` 的基本概念。

## 參考層級一覽 {#the-reference-tiers-at-a-glance}

| 層級   | 語法            | 執行時期成本                              | 不變式提供者               |
|--------|-----------------|-------------------------------------------|----------------------------|
| Tier 0 | `&T`            | < 15 ns 設計目標                          | CBGR 世代計數器            |
| Tier 1 | `&checked T`    | 0 ns                                      | 編譯器逃逸分析             |
| Tier 2 | `&unsafe T`     | 0 ns                                      | 開發者，須附 `// SAFETY: …` |

規範性參考請參閱 [language/references](/zh-tw/docs/language/references)。

## 步驟 1 —— 建立專案 {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

建立 `src/lib.vr`：

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tier 0 —— 全程使用普通的 &T
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

雙向鏈結串列的每個節點有*兩個*連結（向前與向後）—— 這正是單一所有權指標圖（pointer graph）會變得棘手的經典範例。將節點儲存在底層的 `List<Node<T>>` 中並以索引連結，可保持所有權單一且明確，同時每次走訪都能產生普通的 Tier 0 `&Node<T>` 與 `&T` 參考。

## 步驟 2 —— Tier 0：受管雙向鏈結串列 {#step-2-tier-0-the-managed-dll}

在 `src/t0.vr` 中實作預設的 `DllT0`：

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

在 `src/main.vr` 中將各模組串接起來，使專案能夠建置與執行：

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

執行：

```bash
$ verum run
len = 3, sum = 60
```

`node_iter` 中的每一個 `&self` 與 `&Node<T>` 都是 **Tier 0 參考** —— 由 CBGR 世代與時期檢查（設計目標 < 15 ns）提供保護。在雙向鏈結串列走訪的情境下，這能防止釋放後使用（use-after-free）與參考失效，同時免去手動撰寫生命週期註記的負擔。

### 檢查產生的程式碼 {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

分析器能夠證明為區域性（local）的每一個參考都會免費**提升至 Tier 1**；而被保留在 Tier 0 的參考則會附上無法提升的原因 —— 在此例中，是因為它們逃逸出了作用域。這份報告是逐函式產出的，且針對整個專案執行，而非單一檔案。

## 步驟 3 —— Tier 1：明確指定 `&checked` {#step-3-tier-1-explicit-checked}

有時你會想明確斷言使用 Tier 1，讓逃逸分析的結果直接顯現出來：

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` 要求編譯器的逃逸分析必須證明該參考無法逃逸出其作用域。若逃逸分析無法證明其區域性，編譯便會失敗並輸出診斷訊息；可執行 `verum analyze --escape` 來檢視參考為何停留在 Tier 0。

## 步驟 4 —— Tier 2：用於 C-ABI 路徑的 `&unsafe` 與原生指標 {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

若要讓雙向鏈結串列的記憶體配置編譯為相容 C-ABI 的結構，請降至原生指標（`*mut T`）與 Tier 2 `&unsafe` 參考：

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: 必須在擁有 `self` 獨占存取權時呼叫；沒有外部指標與
    //         `self.head` 產生別名（alias）；配置的節點於 `Drop` 中透過 `cbgr_dealloc` 回收。
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: 串列中的每個節點皆由 `cbgr_alloc` 配置並透過 `ptr_write` 初始化；
            //         `RawDll` 獨占擁有每個節點，因此讀出節點會先執行 `T` 的解構子，
            //         再透過 `cbgr_dealloc` 釋放底層記憶體區塊。
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Tier 2 `&unsafe T` / `&unsafe mut T` 參考與原生 `*const T` / `*mut T` 指標完全不帶執行時期 CBGR 檢查。每次解參考都必須位於 `unsafe` 區塊或 `unsafe fn` 中，且你必須使用 `// SAFETY:` 註解記錄安全不變式。

在以下情況使用 Tier 2：

- 你需要特定的記憶體配置（`@repr(C)`）以供 FFI 使用。
- 你正在實作低階資料結構（例如無鎖佇列），而 CBGR 的檢查正是你*試圖消除*的開銷。
- 你自己掌握安全證明，並且能夠明確闡述它。

## 步驟 5 —— 編譯器何時自動提升 {#step-5-when-the-compiler-promotes-automatically}

Verum 的 CBGR pass 會對每一個 `&T` 執行逃逸分析。若該參考無法逃逸出其所屬函式的作用域，就會在靜默狀態下自動提升至 Tier 1：

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // 自動提升為 Tier 1
    *r
}                            // r 無法逃逸 —— 0 ns
```

對比以下情況：

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // 發生逃逸 —— 但是透過移動（move），而非借用
}
```

或是：

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // 遭到拒絕 —— &x 逃逸，x 已被捨棄
}                            // 編譯器會攔截此問題
```

編譯器會透過 `verum analyze --escape` 印出提升或拒絕的原因。

## 步驟 6 —— 建置與基準測試 {#step-6-build-and-benchmark}

將三個層級全部接進 `src/main.vr`，並搭配一個單元測試與基準測試，讓 `verum run`、`verum test` 與 `verum bench` 能同時演練 Tier 0、Tier 1（`sum_t1`）與 Tier 2（`RawDll`）：

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` 由 `main` 獨佔擁有；節點由 `Drop` 回收。
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

在 `verum.toml` 的 `[runtime]` 底下設定專案的 CBGR 原則，或從命令列使用 `--refs` / `--cbgr` 覆寫：

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

使用 `verum build` 與 `verum bench` 比較三種安全模式：

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` 將每個 `&T` 保留在 Tier 0 並啟用執行時期 CBGR 驗證（設計為 < 15 ns 的檢查上限）。
- `mixed`（預設值）會自動將可證明未逃逸的參考提升至 Tier 1（`0 ns`），同時將逃逸的參考保留在 Tier 0。
- `checked` 要求逃逸分析在編譯時期證明每個 `&T` 皆安全，並拒絕無法提升的參考。

## 你學到了什麼 {#what-you-learned}

- **Tier 0**（`&T`）是預設值 —— 執行時期 CBGR 世代／時期驗證（< 15 ns 設計目標），適合無須手動生命週期註記的一般程式碼。
- **Tier 1**（`&checked T`）是逃逸分析成功時 Tier 0 所**編譯成的目標**。當你想確保函式簽章為零成本時，可使用此明確寫法。
- **Tier 2**（`&unsafe T`）與原生指標（`*const T` / `*mut T`）專為需要自行承擔安全證明的 FFI 與低階程式碼而設。
- 編譯器的 **CBGR pass** 會在安全時自動提升，並透過 `verum analyze --escape` 回報結果。
- `[runtime].cbgr_mode` 資訊清單欄位與 `--refs` / `--cbgr` CLI 旗標可依每次建置或基準測試執行選擇原則。

## 延伸閱讀 {#further-reading}

- **[language/memory-model](/zh-tw/docs/language/memory-model)** —— 所有權模型全貌。
- **[language/references](/zh-tw/docs/language/references)** —— 完整的參考語法與語意。
- **[language/cbgr](/zh-tw/docs/language/cbgr)** —— CBGR 運作機制。
- **[architecture/cbgr-internals](/zh-tw/docs/architecture/cbgr-internals)** —— `ThinRef` / `FatRef` 記憶體配置、世代計數器語意。
- **[cookbook/references](/zh-tw/docs/cookbook/references)** —— 任務導向的參考實用配方。
- **[cookbook/arenas](/zh-tw/docs/cookbook/arenas)** —— 具備分塊釘選成長（chunked pinning growth）與 O(1) 世代重設的位元組撞針配置區（byte bump arena），可作為逐節點堆積配置的替代方案。
- **[cookbook/shared-ownership](/zh-tw/docs/cookbook/shared-ownership)** —— `Shared<T>`、`Weak<T>`。
