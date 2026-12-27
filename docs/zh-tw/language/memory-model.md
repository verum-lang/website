---
sidebar_position: 10
title: 記憶體模型
description: "Verum 的記憶體模型 — 預設依值複製、可選擇啟用的仿射（affine）與線性（linear）所有權、三層式 CBGR 參考、值複製語意，以及配置器架構。"
locale: "zh-tw"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/zh-tw/docs/language/memory-model"
---

# 記憶體模型 {#memory-model}

Verum 的記憶體模型圍繞著一個核心問題設計：**如何在開發的第一天，就無需與生命週期標註搏鬥，同時獲得有保證的記憶體安全性？**

## 第一天的心智模型 {#the-day-1-mental-model}

三條規則涵蓋了您撰寫的幾乎所有 Verum 程式：

1. **一般值預設依值複製。** 數值、記錄（`Point`）、`List<T>` 與 `Text` 皆為不受限的（unrestricted）型別——指派 `let b = a` 或將 `a` 傳入函式時，會保留 `a` 並使其擁有獨立的持有儲存空間。您不需要為了撰寫日常程式碼而與借用檢查器搏鬥。
2. **堆積配置與單次使用所有權為顯式且可選擇啟用（opt-in）。** 需要獨佔的堆積配置時使用 `Heap<T>`，需要原子參考計數的共享所有權時使用 `Shared<T>`，而當資源（檔案描述子、socket、交易）不得被複製或默默丟棄時，則使用 `type affine` / `type linear`。
3. **參考分為三個層級。** 預設使用 `&T`（Tier 0，由 CBGR（基於權能與世代的參考）進行世代檢查，目標預算 `< 15 ns`，無需生命週期標註）。逃逸分析（escape analysis）會自動將未逃逸的參考升級為 `&checked T`（Tier 1，`0 ns`）。將 `&unsafe T`（Tier 2，`0 ns`）保留給 `unsafe` 程式碼中的手動安全性證明。

```verum
type Point is { x: Float, y: Float };          // 不受限：依值複製
type affine FileHandle is { fd: Int };         // 選擇啟用：僅限移動的資源

fn distance_sq(p: &Point) -> Float {           // Tier 0 借用（&T）— 未逃逸時自動升級
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // 值複製：a 與 b 彼此獨立
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b 不受影響

    let d = distance_sq(&b);                   // 借用而不複製
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // 獨佔堆積擁有者
    let shared: Shared<Point> = Shared.new(a); // 原子參考計數擁有者
    let shared2 = shared.clone();              // 共享同一份配置
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

關於這三大支柱背後的底層 VBC（Verum 位元組碼）／LLVM 規則，請參閱
**[CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals)** 與
**[值複製契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**。

## 所有權與值 {#ownership-and-values}

複製一個值、借用它與轉移一個資源各自遵循不同的契約。`Heap<T>` 宣告對某次配置的獨佔所有權；`Shared<T>` 則提供多個指向同一份配置的所有權控制代碼（handle）。參考僅借用存取權，在被複製時不會成為擁有者。

### 複製深度 {#copy-depth}

**[值複製契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
遵循所宣告的所有權。受支援的具型別複製會複製其擁有的組成部分，同時保留顯式的借用與共享關係：

| 被複製的值 | 複製深度契約 |
|--------------------|---------------------|
| 純量或不可變文字 | 保留原值。 |
| 記錄、變體或元組 | 獨立的儲存空間，擁有的欄位依其宣告進行複製。 |
| 固定陣列 | 獨立的元素，每個元素依其宣告型別進行複製。 |
| 受支援的集合儲存空間（`List<T>`、`Map<K, V>`、`Deque<T>`） | 獨立的底層儲存空間，並複製已初始化的擁有元素。 |
| 參考（`&T`、`&mut T`、…） | 指向同一被參考者的另一個參考；複製參考不會延長被參考者的生命週期。 |
| `Shared<T>` | 指向同一份配置的另一個所有權控制代碼，並遞增強參考計數。 |

舉例來說，複製後的記錄會獨立擁有其巢狀記錄：

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

宣告為 `P.Output` 的擁有欄位，其複製與清理規則取決於為 `P` 所選取的實作。若 `Output` 是記錄，當外圍值被複製時，其欄位也會獲得獨立的儲存空間。若 `Output` 為仿射（affine）型別，外圍值同樣需要進行所有權轉移。若缺少關聯型別資訊或資訊模糊不清，執行期將拒絕授權該次複製。

參考欄位或共享控制代碼會保留其顯式的共享邊界。因此，複製任意物件圖並非深度隔離的快照（snapshot）。執行期會拒絕透過擁有儲存空間形成的循環，並強制執行工作量與配置限制；它不會走訪任意原始指標，也不會默默接受缺少所有權宣告的情況。

單次使用資源遵循該型別的
**[仿射或線性紀律](/zh-tw/docs/language/linearity)**。這些規則不允許複製獨佔資源或建立第二個銷毀義務。受支援的原始碼邊界與目前限制說明於[下方](#move-vs-copy)。

## 參考：三個層級 {#references-the-three-tiers}

### `&T` — 受管理（Tier 0，預設） {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **它是什麼**：受 CBGR 檢查的參考。
- **大小**：固定大小型別為 16 位元組（`ThinRef<T>`）；非固定大小型別（切片、`dyn`）與內部借用為 32 位元組（`FatRef<T>`）。
- **目標成本**：每次解參考執行一次世代／時期驗證，設計預算為 `< 15 ns`（每當逃逸分析將其升級為 Tier 1 時，成本即消除為 `0 ns`）。
- **安全性**：會在執行期偵測釋放後使用（use-after-free）與重複釋放（double-free）。

這是預設選項。請優先使用 `&T`，並讓編譯器自動將未逃逸的參考升級。

### `&checked T` — 編譯器驗證，零成本（Tier 1） {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **它是什麼**：編譯器已靜態證明不可能懸空（dangle）的參考。
- **大小**：8 位元組（指標寬度）。
- **執行期成本**：`0 ns`。
- **取得方式**：凡是逃逸分析能證明安全的地方，皆會自動將 `&T` 升級為 `&checked T`。當您希望編譯器強制執行該證明或拒絕不安全程式碼時，也可以顯式寫出 `&checked T`。

### `&unsafe T` — 未檢查，零成本（Tier 2） {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **它是什麼**：由手動安全性證明支撐的未檢查參考。
- **大小**：8 位元組。
- **執行期成本**：`0 ns`。
- **安全性**：由程式設計師保證——解參考時需要 `unsafe` 區塊。

用於 FFI、配置器以及不變量依賴逃逸分析範圍之外原因而成立的內層迴圈。

### 選擇層級 {#choosing-a-tier}

```text
default-safe:        use &T
speed-critical:      use &T, let escape analysis promote to &checked T (or write &checked T to pin it)
FFI / manual proofs: use &unsafe T inside unsafe, with a // SAFETY: comment
```

完整的層級強制轉型規則、VBC 操作碼與逃逸分析細節，請參閱
**[參考](/zh-tw/docs/language/references)** 與
**[CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals)**。

## 可變性 {#mutability}

參考預設為不可變。可變變體如下：

```verum
&mut T            // 可變受管理參考（Tier 0）
&checked mut T    // 可變已檢查參考（Tier 1）
&unsafe mut T     // 可變不安全參考（Tier 2）
```

**別名規則（Aliasing rules）**：

- 多個 `&T` 參考可以共存——讀取可自由共享。
- `&mut T` 參考具有獨佔性——在它存在期間，不得存在指向同一值的其他參考。

這些屬於別名要求。世代檢查能為其所驗證的存取建立存活證明（liveness），但本身並不足以保證獨佔存取或正確的資源清理。關於目前的生命週期限制，請參閱
**[參考 → 資源生命週期](/zh-tw/docs/language/references#resource-lifetime)**。

## 原始指標 {#raw-pointers}

```verum
*const T        // 不可變原始指標
*mut T          // 可變原始指標
*volatile T     // volatile 讀取（MMIO）
*volatile mut T // volatile 寫入（MMIO）
```

原始指標是純粹的位址——沒有大小中繼資料、沒有生命週期，也沒有世代檢查。它們透過 `extern "C"` 與 `ffi` 區塊與 C 互通；解參考需要 `unsafe`。

由輔助函式傳回的元素指標會保留其在記錄陣列中的位置。對於多欄位記錄 `Reading`，透過 `*mut Reading` 讀取或寫入欄位會存取所選元素的該欄位，而 `*const Reading` 則允許讀取這些欄位。

在 macOS 原生建置上，當目標位址來自 `base.offset(i)` 時，泛型 `ptr_write` 可能會使多欄位記錄處於部分初始化狀態。在已配置的元素上進行個別欄位指派，則能在兩個執行層級上可靠地初始化該記錄。

## 堆積配置 {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // 遞增原子參考計數
```

- **`Heap<T>`** — 獨佔、具所有權的堆積配置。
- **`Shared<T>`** — 具原子參考計數且受 CBGR 追蹤的共享配置。

`Heap<T>` 與 `Shared<T>` 皆可在 VBC 直譯器與原生 AOT 執行環境中運作。

## 釋放與解構函式 {#drops-and-destructors}

`Drop` 協定定義了具所有權值的清理邏輯：

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

正確的資源所有權決定了哪個作用域或消耗性呼叫負責清理。僅複製值或依值傳遞引數，本身並不會建立擁有獨立解構函式的新擁有者。位元組碼編譯器支援從已證明的直接區域變數與受支援的新建聚合建構式進行顯式仿射傳回。將所有權轉移給函式或方法引數並不會證明其傳回值的所有權：在確立含資源的結果產生器之前，將拒絕傳回該結果（包括在另一個建構式內傳回）。當呼叫端清理其餘區域變數時，仍可傳回不受限的結果。延遲清理或逃逸清理也會限制這些傳回路徑。一般原生擁有物件的銷毀仍受限於
**[資源生命週期限制](/zh-tw/docs/language/references#resource-lifetime)**。


## 移動與複製 {#move-vs-copy}

對於一般可複製的值，從具名位置（named place）進行受支援的複製會保留來源可用：`let b = a` 會讓 `b` 擁有自己獨立的外層值。全新的暫時值則會直接轉移，無需額外複製。此區別獨立於 `Copy` 協定以及 `affine` 或 `linear` 資源轉移之外；未實作 `Copy` 並不代表每次指派或引數傳遞都會自動移動所有權。

透過可變參考進行指派會替換呼叫端槽位（slot）中的值。在 `*slot = next` 中，新值會在舊擁有者的解構函式執行前成為可見狀態，而新擁有者則會在其自身的生命週期結束時被銷毀。當另一個函式轉送該參考時亦同。覆寫存活中的 `linear` 值會遺失其尚未履行的義務，因此檢查器會拒絕該指派（包含透過欄位進行的指派）。

顯式的 `.clone()` 會遵循所選型別的複製契約。對於未宣告 `clone` 方法的一般記錄，檢查器在允許 VM 複製外層記錄前，會檢查其欄位型別。若包含獨佔參考、仿射資源或具有可寫入儲存空間的巢狀記錄，則會阻止此隱式複製。若要讓巢狀值擁有獨立的擁有者，請定義一個 `clone` 方法來建構外層值並複製其擁有的欄位。具有可變接收者（mutable receiver）的已宣告方法需要獨佔存取權。逐欄位的複製仍會保留顯式的共享邊界：複製 `Shared<T>` 會保留同一份單元（cell），而複製參考則保留同一位被參考者。關於獨立的衍生產生器規則，請參閱
**[衍生 → Clone](/zh-tw/docs/language/meta/derives#clone)**。

具有完整參數宣告的同步原始碼呼叫，會在引數邊界建立擁有者。可複製的位置透過已宣告的值複製保留呼叫端的擁有者；仿射值會轉移所有權，而全新的暫時值則直接傳遞。不可變與可變的值參數在傳回時皆會進行清理。被傳回的參數會保留其義務，而被傳回的欄位或元素則會在其外圍參數被清理前先行複製。參考與原始位址不會轉移其被參考者的所有權。

直譯器僅在檢查過實際產生器、語意簽章與存活環境憑證（live environment receipt）後，才會複製函式與空閉包（包含儲存於記錄與變體中的）；僅有函式型別並不足夠。原生的區域複製與呼叫同樣需要確切的空環境產生器；暫存器覆寫、控制流匯合（join）以及使此資訊失效的中間操作皆無法重複使用它。閉包主體會獨立於其產生的名稱之外，顯式宣告其環境與使用者參數。

**實作限制：** 部分受執行期攔截的集合引數與重複初始化路徑仍使用較舊的複製產生器。目前仍不支援在原生聚合型別內部複製可呼叫物件（callable），因為其酬載尚未保留所需的產生器證據。若捕獲的閉包環境沒有已證明的所有權生命週期，在複製與擁有參數清理期間將遭到拒絕。原生可呼叫物件清理仍需要環境所有權憑證。不相容的封存檔呼叫慣例會在所選主體執行前遭到拒絕；僅有宣告本身並不足以證明清理安全。這些邊界尚未涵蓋所有集合 API、閉包生命週期或原生銷毀流程。

參數清理同樣不構成對參考生命週期的證明。檢查器可能會接受儲存在呼叫端持有狀態中、指向依值參數的參考；這並不會延長該參數的生命週期。承諾快照隔離（snapshot isolation）的 API 必須明確說明如何處理參考、共享控制代碼與可變巢狀元件；通用的 `.clone()` 或成功的外層複製皆無法建立該承諾。

關於跨 VBC 與 LLVM 的完整降階（lowering）規格，請參閱
**[值複製契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
與
**[傳回參考契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**。

## 總結 {#summary}

| 概念 | 語法 | 所有權／執行期成本 |
|---------|--------|--------------------------|
| 一般值 | `let b = a;` | 依值複製（獨立的持有儲存空間） |
| 仿射／線性型別 | `type affine T`, `type linear T` | 編譯期僅限移動／必須消耗（`0 ns`） |
| 受管理參考（Tier 0） | `&T`, `&mut T` | `< 15 ns` CBGR 檢查目標（升級後為 `0 ns`） |
| 已檢查參考（Tier 1） | `&checked T`, `&checked mut T` | `0 ns`（編譯器證明安全） |
| 不安全參考（Tier 2） | `&unsafe T`, `&unsafe mut T` | `0 ns`（於 `unsafe` 中手動證明） |
| 原始指標 | `*const T`, `*mut T` | `0 ns`，需要 `unsafe` |
| 獨佔堆積配置 | `Heap<T>` | 1 次堆積配置 + CBGR 標頭 |
| 共享堆積控制代碼 | `Shared<T>` | 1 次堆積配置 + 原子參考計數 |

## 配置器內部實作 {#allocation-internals}

原生配置設計採用了**受 mimalloc 啟發的配置器**，針對 `Heap<T>`、`Shared<T>` 與集合底層儲存空間提供三層階層尺度。產生的 AOT 配置遵循
**[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)**
（Linux/FreeBSD 上使用直接 OS 系統呼叫、macOS 上使用 `libSystem`、Windows 上使用 `kernel32`/`ntdll`）。主機直譯器可使用主機程式庫，同時維持相同的值與生命週期語意。下方結構描述的是配置模型，而非穩定的表示法 ABI。

### 三層架構 {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap（堆積）** — 執行緒區域（thread-local），儲存在 TLS 上下文槽位中。擁有 73 個分頁佇列加上一個用於 `≤ 1 KiB` 配置的直接存取陣列。快速路徑上無鎖。
- **Segment（區段）** — 一個 32 MiB 區塊，由單次 `mmap`（Linux）／`mach_vm_allocate`（macOS）／`VirtualAlloc`（Windows）支撐。追蹤其 512 × 64 KiB 切片中哪些已提交（committed）以及哪些排定清除（purging）。
- **Page（分頁）** — 每個分頁僅服務單一大小類別。包含三條空閒串列：執行緒區域（`free`）、延遲區域（`local_free`）與跨執行緒（`xthread_free`，具原子性）。

### 73 種大小類別（每個倍頻程 4 個子區間） {#73-size-classes-12-5-spacing}

| 範圍             | 類別數  | 間距 |
|------------------|---------|------|
| 8 – 64 B         | 8       | 精確 8 位元組區間 |
| 80 – 1 024 B     | 16      | 對數級距，每個倍頻程 4 個區間 |
| 1 280 B – 64 KiB | 24      | 對數級距，每個倍頻程 4 個區間 |
| 80 KiB – 4 MiB   | 24      | 對數級距，每個倍頻程 4 個區間 |
| 5 MiB            | 1       | 最高一般區間（`5 242 880` B） |
| > 5 MiB          | —       | `huge` 區間 — 專用區段 |

配置類別：

| 類別   | 大小     | 分頁大小 |
|--------|----------|-----------|
| small  | ≤ 8 KiB  | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large  | ≤ 5 MiB  | 專用 |
| huge   | > 5 MiB  | 專用區段 |

### 快速路徑（約 7 道指令） {#fast-path-7-instructions}

小型配置的指令序列為：從 TLS 載入 `CURRENT_HEAP`，以字組大小索引直接存取陣列，彈出執行緒區域空閒串列的頭部，並遞增 `used`。無原子操作、無鎖、無系統呼叫。

### 跨執行緒釋放 {#cross-thread-frees}

釋放不屬於目前執行緒的區塊時，會透過單次 CAS 將該區塊推入 `page.xthread_free`。擁有該分頁的執行緒會在下次從該分頁進行配置時惰性排空該串列。這使釋放路徑保持對稱，且不會在每次釋放時都引發快取線彈跳（cache line bouncing）。

### 區段棄置 {#segment-abandonment}

當執行緒結束時，其區段會被**棄置（abandoned）**而非立即釋放——其 `thread_id` 會被設為 0。另一個將區塊歸還至已棄置區段的執行緒，可透過 CAS 聲明所有權，並將該區段的存活分頁回收至自己的堆積中。

### 延遲清除 {#lazy-purging}

當分頁清空時，其切片會連同時間戳記一併加入 `purge_mask`。在 10 ms 寬限視窗期滿後，清除行程會發出 `madvise(MADV_FREE)`（Linux）、`MADV_FREE`（macOS）或 `VirtualFree(MEM_DECOMMIT)`（Windows），讓工作集記憶體在短暫的配置尖峰期間維持常駐。

### CBGR 整合 {#cbgr-integration}

配置會傳回三元組 `(ptr, generation, epoch)`：

- **`ptr`** 識別槽位，
- **`generation`** 為分頁基底世代加上區塊的世代計數器，
- **`epoch`** 為分頁初始化時儲存的時期（專用大型配置則使用其區段標頭中的世代與時期）。

`ThinRef<T>` 以 16 位元組儲存 `(ptr, generation, epoch_caps)`（非固定大小與內部參考則使用 32 位元組的 `FatRef<T>`）。在解參考時，驗證路徑會原子性地載入配置標頭中合併的 `generation` 與 `epoch` 字組，若其中任一值已推進則觸發 trap。釋放區塊會遞增其槽位世代，因此任何尚未釋出的參考在下一次解參考時都會偵測到不符。

### 效能目標 {#performance-targets}

| 操作                            | 目標預算 |
|---------------------------------|---------------|
| 小型配置，熱路徑                | `< 20 ns` |
| 小型配置，冷路徑（新分頁）      | `< 100 ns` |
| 大型配置                        | `< 5 µs` |
| 執行緒區域釋放                  | `< 15 ns` |
| 跨執行緒釋放                    | `< 50 ns` |
| CBGR 解參考驗證                 | `< 15 ns`（升級為 `&checked T` 時為 `0 ns`） |
| 記憶體額外開銷                  | `< 5 %` |

擴展性：執行緒區域快速路徑在最多約 32 核心前皆無競爭地執行；超過該規模後，主要效能取決於已棄置區段的回收。

## 延伸閱讀 {#see-also}

- **[心智模型與對照表](/zh-tw/docs/getting-started/mental-model)** — 依值複製預設與三層式參考一覽。
- **[參考](/zh-tw/docs/language/references)** 與 **[CBGR](/zh-tw/docs/language/cbgr)** — 面向使用者的參考與 CBGR 指南。
- **[線性型別](/zh-tw/docs/language/linearity)** — `affine` 與 `linear` 次結構資源型別。
- **[CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals)** — 標頭、權能位元、逃逸分析階段與 VBC 操作碼。
- **[本質函式、值複製與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — VBC/LLVM 值複製與傳回參考契約。
- **[執行期層級 → 記憶體成本](/zh-tw/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — 跨執行期層級的配置器成本核算。
