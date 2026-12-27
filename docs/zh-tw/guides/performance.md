---
sidebar_position: 5
title: 效能
description: 量測、理解並提升 Verum 的執行效能。
locale: "zh-tw"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/zh-tw/docs/guides/performance"
---

# 效能 {#performance}

Verum 程式碼開箱即快（歸功於 LLVM AOT 與 CBGR 逃逸分析），並可透過有針對性的調校達到極致效能。本指南說明如何量測效能，以及應將最佳化心力投入何處。

## 快速開始 {#quick-start}

明確將熱點內層迴圈的切片或固定陣列參數提升為 Tier 1 `&checked` 參考，讓逃逸分析保證零 CBGR 檢查開銷：

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Verum 的執行速度 {#the-speed-of-verum}

開箱即可預期以下表現：

| 工作負載 | 相較於 C 的基準線 |
|---|---|
| 緊湊數值迴圈 | 1× —— 齊平 |
| 指標密集型結構 | 1× —— 齊平（由階層分析消除 CBGR 檢查） |
| 非同步／IO 密集型伺服器 | 與 Rust tokio 相當 |
| 數學／張量運算 | 搭配 SIMD ≥1× |
| 配置器密集型工作負載 | Mimalloc 等級 |

與 C 齊平是每一類工作負載的驗收基準——任何低於 1× 的基準測試都會被視為待修復的缺陷，而非對外宣稱的目標。當全程式最佳化（融合、去虛擬化、邊界檢查消除）掌握比 C 編譯器更多的全域資訊時，獲得超越齊平的成果正是設計初衷。

具體數據在該區間內的變動幅度，取決於 CBGR（基於權能與世代的參考）逃逸分析在你特定程式碼中提升參考的比例。

## 先行量測 {#measure-first}

```bash
verum bench                              # 執行所有 @bench 函式
verum profile --cpu [file.vr]            # 編譯器耗費時間
verum profile --memory [file.vr]         # 編譯器參考階層與靜態成本模型
verum profile --compilation [file.vr]    # 各編譯階段耗時
verum analyze --escape                   # 參考階層提升報告
verum analyze --refinement               # 精化覆蓋率
verum build --timings                    # 各階段編譯時間
```

以零參數的 `@bench` 函式撰寫基準測試（`verum bench` 會在 `benches/`、`tests/` 與 `src/` 中探索它們）：

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` 會在暖機階段與量測階段呼叫每個零參數的 `@bench` 函式，並計算中位數與信賴區間。（針對 `verum bench` 之外的程式化程式碼內計時框架，`core.runtime.Bencher` 提供了 `Bencher.new()` 與 `.iter(...)`。）

在完成效能剖析之前，切勿進行微最佳化。特別要注意：

- **CBGR 的額外負荷通常為零**（已自動提升為 `&checked T`）。
- **LLVM 在 `[optimization] level = 3`（release 建置）時會積極進行內聯**。
- **`Iterator.fold` 通常與手寫迴圈一樣快。**

## 前 5 大效能提升手段 {#the-top-5-wins}

### 1. 開啟 release 模式 {#1-turn-on-release-mode}

```bash
verum build --release
```

預設的 debug 建置速度會慢上 2–20×。這是幅度最大的單一收益，務必在 release 建置上進行效能量測。

### 2. 在 release 設定檔中啟用 LTO {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # 較少的轉譯單元 = 更佳的內聯效果

[lto]
enabled = true
mode = "thin"          # 或使用 "full" 以高出許多的編譯成本換取額外幾個百分點
```

`thin` LTO 能以約 2× 的編譯時間（相較於關閉 LTO）換取絕大部分的效能收益。`full` LTO 則會以 5–10× 的編譯時間換取額外幾個百分點的提升。

### 3. 指定目標 CPU 架構 {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # 針對你將實際部署的機器
# 或針對特定的指令集架構基準：
target_cpu = "x86_64-v3"
```

`native` 會解鎖 AVX2 / AVX-512 / BMI / FMA 等目標機器支援的所有指令集。若要將 release 執行檔發佈至異質硬體環境，請在熱點函式上使用 `@multiversion`（見下文）。

### 4. CBGR 階層提升 {#4-cbgr-tier-promotion}

如果 `verum analyze --escape` 顯示熱點函式的提升率偏低，請改寫程式碼以便編譯器能證明其作用域僅限於局部範圍。常見的逃逸原因包含：

- 將參考儲存在生命週期超出當前作用域的記錄中（請改用 `Heap<T>` 取得所有權，或用 `Shared<T>` 共享）。
- 將參考傳遞給不透明函式（編譯器無法看見該函式對它做了什麼）。
- 從一個所有輸入皆為擁有值的函式中回傳參考（該參考沒有可借用的來源）。

改寫完成後，可明確標註請求 `&checked T`——編譯器將會確認該提升是否確實成立。

### 5. 選擇正確的資料結構 {#5-choose-the-right-data-structure}

- **小數量 n 的線性掃描**：在集合大到足以攤平雜湊成本之前，`List<T>` 會勝過 `Set<T>`。經驗法則：< 16 個項目時，優先使用 `List`。
- **有序走訪 + 查找**：使用 `BTreeMap` 取代 `Map`。這與 Rust 中的 O(log n) 與 O(1) 權衡相同。
- **生產者／消費者**：優先使用 `channel`（MPSC），而非 `Mutex<List<T>>` + `Condvar`。

## 針對性最佳化 {#targeted-optimisations}

### 透過 `core.simd` 使用顯式 SIMD {#explicit-simd-via-core-simd}

使用顯式 SIMD 需要已知的部署目標平台。平台 CPU 特性查詢目前尚未具備可執行的實作，因此 `@cfg(target_has_feature("avx2"))` 無法證明目標機器支援 AVX2。請僅在部署目標明確保證支援時，才選用對應的指令。

請參閱 [`simd`](/zh-tw/docs/stdlib/simd)。

### 使用 `@multiversion` 進行執行期 CPU 分派 {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="單一版本編譯"}

`@multiversion` 至少需要一個具名 `variant = "features"` 項目；前端會記錄其變體，但編譯器僅會產出單一編譯主體，而不會產生執行期 CPUID 分派。請將預設實作撰寫得本身即完整且正確，因為它將是唯一會被執行的版本。

:::

### `@inline(always)` 與 `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

請節制使用——LLVM 自身的啟發式演算法已經相當優秀。僅在效能剖析顯示確實有影響的情況下使用。

### 迴圈展開與向量化提示 {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // 位置計數 N，或 @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // 或位置形式 @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### 設定檔導向最佳化 {#profile-guided-optimisation}

`verum build` 不支援設定檔導向最佳化（`--pgo`）。針對 release 建置，請改用連結期最佳化（LTO）與建置設定檔：

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` 支援 `--release`、`--profile <NAME>`、`--lto thin|full`，以及 `--emit-*` 檢視旗標（`--emit-llvm`、`--emit-asm`、`--emit-bc`、`--emit-vbc`）；命令列並不接受 `--pgo` 與 `--opt-level`。

## 記憶體／配置 {#memory-allocation}

### 有意識地使用 `Shared<T>`／`Heap<T>` {#use-shared-heap-deliberately}

每一次 `Heap.new`／`Shared.new` 都是一次記憶體配置。針對在熱路徑上建立大量短生命週期堆積值的場景，請考慮：

1. **在迴圈疊代之間重複使用的區域緩衝區**。
2. **競技場配置器（Arena）**（`core.mem.arena.GenerationalArena`）—— 具備分塊固定成長（chunked pinning growth）與 O(1) 批次重置的非泛型位元組碰撞指標配置器（byte bump arena）。

### 參數中優先使用 `&[T]` 而非 `List<T>` {#prefer-t-over-list-in-parameters}

接受 `&List<T>` 會要求呼叫端必須持有具體的 `List`；接受 `&[T]` 則更具通用性，允許呼叫端傳入切片、陣列或 `List` 的子範圍。

### 已知大小時預先配置記憶體 {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

對照：

```verum
let out: List<_> = iter.map(transform).collect();   // 亦會透過 size_hint() 正確配置大小
```

若迭代器能提供精確的大小提示（size hint），第二種寫法在效能上可以達到同等水準。建議對兩種寫法都進行效能剖析。

## 非同步效能 {#async-performance}

### 切勿在持有 `Mutex` 鎖定守護期間執行 `await` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` 為同步操作並會阻塞作業系統執行緒。在持有其 `MutexGuard` 期間跨越 `.await` 邊界會阻塞背景工作執行緒並序列化其他任務。應改為收集所需的資料、釋放鎖定守護，然後再進行 `await`：

```verum
// 不建議
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // 跨越 .await 時會阻塞工作執行緒
guard.commit(data);

// 建議
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### 針對 CPU 密集型工作使用 `spawn_blocking` {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

這會保留一個執行緒池執行緒來執行運算，讓非同步執行器能繼續處理其他任務。

### 選擇合適的執行器 {#pick-the-right-executor}

在 `verum.toml` 的 `[runtime].async_scheduler` 下組態非同步排程器。`work_stealing` 為預設值（亦支援 `multi_threaded`）。針對對延遲敏感的單執行緒工作負載（遊戲、GUI、嵌入式系統），請選擇 `single_threaded`——它能消除每次任務喚醒時的跨執行緒同步額外負荷。

## 驗證效能 {#verification-performance}

### 快取 SMT 證明 {#cache-smt-proofs}

預設為啟用——快取結果以驗證義務的 SMT-LIB 指紋作為索引鍵。跨建置的平均命中率通常約為 85%。使用以下指令查看統計：

```bash
verum smt-stats
```

### 避免無界量詞 {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` 會迫使求解器自行合成觸發條件（trigger）。只要可行，請為量詞加上界限：`forall x in 0..n. P(x)`。

### 反射常用述詞 {#reflect-common-predicates}

與其將 10 行的述詞內聯至 50 個不同的精化型別中，不如將其抽取出成為反射函式（reflected function）。求解器便能跨多個驗證義務重用該公理。

## 編譯期效能 {#compile-time-performance}

如果 `verum build` 在全新建置（clean build）時速度過慢：

```toml
[profile.dev]
codegen_units = 256      # 更高的平行度
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` 會顯示時間耗費在何處。常見熱點包含：

- 大量使用泛型的程式碼中的語意分析與 CBGR 逃逸分析。
- 當許多 `@verify(formal)` 函式帶有龐大驗證義務時的形式驗證階段。
- 當 LTO 設為 `full` 時的原生 AOT 降階（VBC 至 LLVM）。

## 延伸閱讀 {#see-also}

- **[intrinsics](/zh-tw/docs/stdlib/intrinsics)** —— 底層效能原語。
- **[simd](/zh-tw/docs/stdlib/simd)** —— 可攜式向量化。
- **[疑難排解](/zh-tw/docs/guides/troubleshooting)** —— 當效能嚴重低落時。
- **[架構 → 執行期階層](/zh-tw/docs/architecture/runtime-tiers)**
  —— 直譯器／AOT 執行模型、CBGR 安全階層與五種執行期設定檔。
