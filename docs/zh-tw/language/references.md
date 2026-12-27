---
sidebar_position: 11
title: 參考
description: "Verum 文件：參考。"
locale: "zh-tw"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/zh-tw/docs/language/references"
---

# 參考 {#references}

Verum 具有三個參考層級，外加原始指標。參考語法選擇的是一種安全性義務；它並不決定執行後端，也不會轉移所參考值的所有權。

| 形式 | 由誰建立有效性？ |
|---|---|
| `&T` / `&mut T` | 受控參考在需要時使用執行期 CBGR（基於權能與世代的參考）驗證。 |
| `&checked T` / `&checked mut T` | 編譯器必須建立所需的證明。 |
| `&unsafe T` / `&unsafe mut T` | 由程式設計師負責確保有效性。 |

這些層級獨立於直譯器／原生[執行模式](/zh-tw/docs/architecture/runtime-tiers)。以下說明的配置描述的是 CBGR 執行期結構，並非每個降階參考的穩定外部函式 ABI。

## 所有權與借用一覽 {#ownership-and-borrowing-at-a-glance}

| 形式 | 所有權 | 安全檢查 | 典型用途 |
|---|---|---|---|
| `T` | 擁有的值（傳值複製／針對 `affine` 則為移動） | 編譯期 | 預設的資料傳遞與區域值 |
| `&T` / `&mut T` | 借用的受控參考 | CBGR 標頭檢查（約 1.2–1.7 ns；`< 15 ns` 預算） | 各處預設的借用方式 |
| `&checked T` / `&checked mut T` | 借用的靜態參考 | 編譯器逃逸證明（0 ns） | 經證明為區域性的熱迴圈 |
| `&unsafe T` / `&unsafe mut T` | 借用的未檢查參考 | 由程式設計師保證安全（0 ns） | 經稽核的不安全內部實作與核心模組 |
| `Heap<T>` | 獨佔的堆積配置 | CBGR 標頭 + 確定性釋放 | 遞迴型別、穩定釘選的記憶體位址 |
| `Shared<T>` | 原子參考計數的堆積擁有者 | 原子參考計數 + CBGR | 跨任務共享的不可變／內部可變狀態 |
| `*const T` / `*mut T` | 原始 C-ABI 指標 | 解參考時需要 `unsafe` | FFI 邊界（`extern "C"`）與 MMIO |

## Tier 0 — `&T`（受控） {#tier-0-t-managed}

預設層級。為一個 16 位元組的參考（`ThinRef<T>`），包含：

- 一個 8 位元組的物件指標；
- 一個 4 位元組的世代標籤；
- 4 位元組的紀元／權能中繼資料。

對於非固定大小型別（切片、`dyn Protocol`），參考為 32 位元組的 `FatRef<T>`，額外攜帶長度或虛擬方法表指標。

**每次解參考**都會針對物件標頭執行一次 CBGR 檢查，設計目標預算為 `< 15 ns`（當逃逸分析將該參考升級為 `&checked T` 時會消除為 `0 ns`）。若世代已遞增，該檢查會以 `UseAfterFreeError` 中止執行。

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**當編譯器能證明該參考不可能懸置時**，逃逸分析可以為其使用點選擇已檢查層級，並消除執行期驗證。升級是基於實際參考資料流的編譯期決策；僅憑簡短範例本身並不能證明會觸發升級。

傳值記錄可以持有可變參考。例如，若記錄欄位 `entry.current` 的型別為 `&mut Cell`，則接收 `self` 的方法可以對 `self.current.value` 賦值。替換 `self.current` 中的參考本身則需要對該記錄的可變存取權。透過 `&Entry` 借用記錄會授予沿著該路徑的讀取存取權。

## Tier 1 — `&checked T`（零成本） {#tier-1-checked-t-zero-cost}

一個原始 8 位元組指標，附帶該指標在使用期間持續存活的**編譯期證明**。

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` 表達的是對「經編譯器證明的參考」之需求。它在生命週期與別名事實可供分析的邊界處相當實用。它不是能讓任意記憶體變安全的轉型，而且當指標源自不安全程式碼時，它也不會免除呼叫者的義務。

`&checked T` 通常用於：
- 熱路徑，即使每次解參考的 CBGR 檢查在累積後也會成為可測量的負擔（每影格數十億次疊代）；
- 函式邊界，呼叫端自然會提供短生命週期的參考；
- 泛型數值／疊代器程式碼，編譯器的逃逸分析在此類情境下相當穩健。

## Tier 2 — `&unsafe T`（由您證明） {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` 具有與 `&checked T` 相同的 8 位元組配置，但不需要編譯器證明。建立、傳遞與儲存它都是安全的；**解參考**它則需要 `unsafe { ... }` 區塊。

您在以下情況會使用 `&unsafe T`：
- 與 C 程式碼介接；
- 編譯器確實無法驗證您已知成立的屬性（例如，來自記憶體映射區域的指標）；
- 在 `core.mem` 內部撰寫基礎原語。

在應用程式碼中，`&unsafe T` 應屬罕見 —— 通常僅限於單一函式內，並附上說明該義務的註解。

## 作為方法接收者的層級 {#tiers-as-method-receivers}

方法的接收者取用層級的方式與其他任何參考相同：

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tier 0
    fn read_fast(&checked self) -> Int { self.value } // Tier 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tier 2
}
```

這三者皆為方法，呼叫方式完全相同 —— `c.read_fast()`。層級改變的是參考安全性義務；方法查找仍然使用接收者的宣告型別。
擁有型接收者（`%self`）與傳值接收者（`self`）也是方法；唯有完全沒有接收者的函式才是關聯函式，以 `Counter.new()` 的形式呼叫。

## 強制轉型規則 {#coercion-rules}

```
&checked T   ≤   &T             （自動放寬）
&unsafe T    ≤   &checked T     （需要 `unsafe`）
&T           ↛   &checked T     （需要證明）
&T           ↛   &unsafe T      （需要 `unsafe`）
```

## 透過包裝器存取目標 — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` 將包裝器關聯至一個 `Target`，並提供指向該目標的參考。欄位存取、索引與方法查找都可以沿用此關係。明確寫法 `(*wrapper).method()` 會在原始碼中顯式呈現這個中間解參考步驟。

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

在此宣告中，`Boxy<Item>` 具有 `Target = Item`。它不會變成 `Item`：包裝器仍保留自己的型別以及宣告於其上的任何方法。接收者自身擁有的方法優先於透過 `Deref` 鏈進行查找。可變操作還需要對應的可變參考與 `DerefMut` 合約；僅有 `Deref` 並不會授予變更權限。

使用 `&*guard` 來借用 `Deref` 實作的目標。若繫結是可變的且其型別實作了 `DerefMut`，`&mut *guard` 會獨佔地借用同一目標。在借用結束後，透過該參考寫入的內容依然可透過該守護器看見。

呼叫端的泛型邊界決定了包裝器上是否提供條件實作。對於在具備 `T: Clone` 約束的函式中的 `value: &Maybe<T>`，`value.clone()` 會回傳 `Maybe<T>`。存在的值會複製其承載資料一次；空值則回傳 `None`。

即使包裝器本身為擁有值，`Deref` 的目標仍是借用而來的。因此，呼叫一個以傳值方式接收仿射或線性目標的方法，需要 `Deref` 所無法提供的所有權。接收 `&self` 的方法則可以反覆檢視該目標。這項區別同樣適用於參考別名與巢狀解參考。

`Heap<T>` 與 `Shared<T>` 在標準程式庫中宣告了此關係。當仿射守護器實作 `Drop` 時，透過其 `Deref` 或 `DerefMut` 實作取得的參考只能在該守護器存活期間使用。即使該守護器儲存的是指向生命週期比它更長之資料的參考，此規則同樣適用。請在守護器離開作用域之前讀取或更新受保護的值。

**已知限制：** 透過 `Deref` 使用的限定包裝器接收者、鏈式方法結果與巢狀欄位，在某些組建中仍有編譯器缺口。特別是，直接存取在直譯器中能運作，並不代表匯入的泛型鏈在原生編譯中能保留其型別。尚在驗證中的修正並不構成全面的相容性保證。

## 限定型別識別 {#qualified-type-identity}

限定名稱同時識別宣告模組與型別。掛載該型別會為該識別引入一個局部拼寫：

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

此處 `Shared<AtomicBool>` 指向與限定拼寫相同的型別引數，因為明確的掛載將 `AtomicBool` 解析至該宣告。`Shared<Int>` 則是不同的具現化。兩個互不相關的模組即使宣告了相同短名稱的型別，也不會讓這些型別可以互換。

相同的識別規則適用於參考內部與巢狀泛型引數。請在模組邊界使用明確掛載或限定名稱，以清楚標明預期的宣告；加上限定名稱並不會執行型別轉換。參見[模組](/zh-tw/docs/language/modules)。

**已知限制：** 匯入的簽章與原始碼限定參考參數在某些編譯器路徑中仍有不完整的型別識別傳播。切勿為了讓不相關的型別被接受而縮短型別名稱，也不要將欄位猜測診斷訊息當作編譯器已選出正確記錄配置的證據。

## 資源生命週期 {#resource-lifetime}

當函式參數或回傳值需要 `Int` 時，它可以接收借用的整數。例如，宣告為 `fn slot(n: &Int) -> Int` 的函式可以回傳 `n`，呼叫端也可將其結果用作陣列索引。以此方式傳遞的無約束記錄會提供一份獨立複本。選定型別為 `&T` 的參數則會保留該參考及其存取權限。

記錄可以持有指向呼叫端所擁有儲存空間的切片。對於欄位 `data: &[Int]`，`&cursor.data[i]` 會借用該儲存空間中的一個元素。`&cursor.data[start..end]` 會以相同的生命週期邊界借用一個範圍。只要底層支援儲存空間保持存活，局部的 cursor 便能回傳這兩個值的其中之一。取得 `&cursor.data` 則是借用 cursor 本身中的描述元欄位。具有多個回傳路徑的方法必須在每一個回傳分支上都滿足生命週期邊界。

方法可以借用儲存在清單中之元素的欄位。例如，當 `row = &rows[i]` 時，`row.0` 上的 `clone` 方法可以回傳一個持有對自身欄位參考的值。在該複本持有該參考期間，來源清單必須保持存活。

接收 `@noescape &mut self` 與 `@noescape other: &Holder<T>` 的方法，可以回傳已經儲存在任一 holder 中的參考。這兩個借用都在呼叫回傳時結束。只要被參考的值保持存活，呼叫端便可以在使用結果的同時再次借用接收者。

輪詢框架可以透過獨佔參考持有工作器，並將一個獨立的暫存欄位傳遞給該工作器的方法。若工作器回傳的是它自己原本就持有的 `&Int`，呼叫端就可以在框架被消耗後繼續保留該參考，但原始整數必須保持存活。若工作器將指向暫存欄位的參考儲存在自身狀態中，該參考的生命週期就會超過擁有暫存欄位的框架。即使該方法回傳的是擁有型整數，編譯器也會拒絕該次呼叫。泛型呼叫端會檢查所選定的工作器實作，包括從已編譯封存檔匯入協定與框架的情況。

在變體中回傳的閉包會保留每個擷取的值。宣告為 `fn command(&self) -> Job` 的具體協定方法可以用 `let n = self.n` 複製 `Int` 欄位，並回傳 `Job.Run(move || n)`。該指令可以在模型離開作用域之後執行。若 `n` 是型別為 `&Int` 的欄位，複製該欄位會保留原始參考；其指向目標必須在該指令最後一次使用前持續存活。對 `Int` 欄位取得 `&self.n` 會借用模型本身，並在指令持有該借用期間阻止對該欄位的變更。當呼叫端從已編譯封存檔匯入實作時，這些生命週期檢查同樣適用。

參考借用的是對值的存取權；資源擁有者決定該值如何被銷毀。傳遞 `&T`、解參考包裝器或轉型位址都不會建立新的擁有者。因此，參考有效性檢查無法取代正確的 `Drop` 行為。

資源紀律屬於值本身，而非指向它的參考。對仿射或線性值的參考進行模式比對或重新借用，不會消耗該擁有者。從借用的儲存空間按值讀取資源會被拒絕，包括透過欄位、元組元素、索引以及隱含引數轉換。參考層級不會移除這項所有權要求。

**已知限制：** 通用的原生擁有型物件銷毀與鎖定守護器釋放尚不完整。直譯器互斥鎖檢查也可能在守護器仍在作用域內時回報鎖已釋放。在擁有者生命週期不正確的情況下，借用存取仍可能看似正常；請在每個後端中驗證守護器在整個使用與清理期間的所有權。

透過延遲初始化存取子使用原生借用結果時，在成功初始化之後仍可能失敗。`root_supervisor()` 存取子鏈即為受影響的案例之一。僅檢查儲存的值並不能驗證透過整個呼叫鏈回傳的參考。參見[執行期涵蓋範圍](/zh-tw/docs/stdlib/runtime#submodule-status-overview)。


## 複製擁有值 {#copying-owned-values}

明確呼叫 `.clone()` 會使用所選定的方法及其宣告合約。當成對型別 `(A, B)` 的兩個組成元素都實作 `Clone` 協定時，該成對型別即實作 `Clone` 協定。複製一個成對值會呼叫每個組成元素的實作並保留其位置。要求 `T: Clone` 的泛型程式碼會同時檢查兩個見證。

當 `T` 實作 `Clone` 時，固定大小陣列 `[T; N]` 即實作 `Clone`。複製該陣列會依索引遞增順序為每個索引呼叫一次元素方法，並將每個結果放入相同長度的新陣列中。空陣列不會呼叫任何元素方法，但仍要求 `T: Clone`。

當沒有已宣告的方法適用時，編譯器可以允許對完整配置已知的無約束值進行結構化複製。巢狀記錄、元組、和型別承載資料與固定大小陣列會獨立複製其擁有的組成元素：

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

結果為 `73`：修改 `copied.item` 不會影響 `original.item`。參考欄位會保留其參考與生命週期；複製外圍記錄並不會複製其指向目標，也不會讓局部借用逃逸。

getter 可以回傳包含共享控制代碼保留複本的記錄。例如，消耗 `CancellationTokenSource.token()` 所回傳的權杖後，來源端仍可用於呼叫 `cancel()`。儲存在控制代碼中的參考會保留其原始生命週期。攜帶指向局部值之參考的控制代碼必須保持在該值的生命週期之內。

結構化複製需要每個擁有組成元素都具備許可。仿射與線性資源、可變參考、未知可呼叫物擷取以及不透明儲存空間都會被拒絕。因此，泛型函式不能假設每個可能的 `T` 都支援此操作。集合與共享控制代碼方法仍保留其各自宣告的所有權合約；結構化複製規則並非任意物件圖的通用快照。

失敗的所有權檢查會指出複製值或共享閉包擷取所需的證據。缺少 VBC 宣告時，會指出位元組碼所需描述元的型別名稱。缺少欄位型別時，即使外層值包含多個記錄，也會指向宣告該欄位的記錄與欄位。仿射或線性所有權診斷訊息則會指明施加該約束的組成元素。當複製會違反該約束時，請借用該組成元素或轉移其擁有者。

## 可變參考 {#mutable-references}

每個層級都有對應的可變變體。

```verum
&mut T            // 獨佔，經 CBGR 檢查
&checked mut T    // 獨佔，零成本
&unsafe mut T     // 獨佔，由您證明
```

每個層級都適用標準別名規則：只要存在可變參考，就不能同時存在指向同一值的任何其他層級參考。

獨佔參考可以在結果中傳遞。被取出的參考會使原始擁有者保持在借用狀態。在這裡，內部區塊會先釋放第一次借用，然後程式碼才再次借用同一筆堆積配置。若讓兩個參考同時存活，第二次呼叫就會產生借用錯誤。

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

記錄可以擁有一份堆積配置清單。若其欄位為 `children: List<Heap<Node<T>>>`，呼叫 `bucket.children[0].as_mut()` 會借用儲存的節點。在控制代碼存活期間，所選取的子節點會保持在借用狀態。當控制代碼離開作用域後，呼叫端即可更新兄弟欄位，例如 `bucket.keys`。透過該控制代碼附加至節點的參考，其生命週期必須足以讓該節點保留它。

原生 Tier 1 AOT 會在可變與共享的方法及函式呼叫之間保留借用的元組元素儲存槽。借用清單中所儲存元組的元素（`&mut rows[i].1` 或 `&rows[i].1`）、借用直接位於堆疊上的元組、在諸如 `Maybe<&mut T>` 的變體中回傳可變元素參考，以及透過唯讀 `&self` 方法傳遞可變借用，皆會為欄位更新、完整值替換與降權共享讀取保留儲存槽識別。

## 內部可變性 {#interior-mutability}

有時您需要透過不可變參考來進行變更（快取、延遲初始化）。標準程式庫透過以下型別提供此能力：

- `Cell<T>` — 基於複製的內部可變性，`!Sync`。
- `RefCell<T>` — 在執行期進行借用檢查，`!Sync`。
- `OnceCell<T>` — 僅能寫入一次，`!Sync`。
- `AtomicInt`、`AtomicBool`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64`、`AtomicPtr<T>` — 無鎖原子型別（`core.sync.atomic`），`Sync`。
- `Mutex<T>` / `RwLock<T>` — 具備鎖定機制，`Sync`。

這些型別攜帶變更 API；對外而言，它們的參考依然是 `&T`。

## 資料結構中的參考 {#references-in-data-structures}

將參考儲存在記錄中並不會延長指向目標的生命週期。編譯器會拒絕已知的局部儲存逃逸，包括由 `match` 選取的參考以及透過回傳資料攜帶的參考。受控參考在解參考時也會接受 CBGR 檢查。當資料結構必須讓其內容保持存活時，請使用擁有型欄位：

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

記錄可以借用另一個已經持有共享參考的記錄。例如，若 `handle.cell` 指向一個局部記錄，而 `cell.loan` 持有呼叫端提供的參考，讀取 `handle.cell.loan` 會複製該參考。它可以比這兩個記錄活得更久。若所選欄位持有指向局部整數的參考，編譯器會拒絕回傳它。

和型別欄位可以持有呼叫端提供的共享參考。對於 `type Slot is Missing | Held(&Int);`，setter 可以指派 `self.slot = Slot.Held(input);`。只要原始指向目標保持存活，呼叫端便能回傳該記錄。若將指向即將離開作用域之局部變數的參考一併回傳，則會產生生命週期錯誤。

當記錄需要讓某個值在建立它的作用域之外仍保持存活時，請使用諸如 `Shared<T>` 的擁有型別。即使具備明確生命週期參數，借用參考也不會轉移所有權或延長指向目標的生命週期。前述的資源清理限制仍適用於原生執行。

## 疊代期間的借用 {#borrowing-during-iteration}

當沒有參考逃逸時，為 `for` 疊代對象建立的受控借用會隨迴圈一同結束。之後即可變更該集合：

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

若將元素參考儲存在外部變數或資料結構中，會使來源集合在迴圈結束後仍維持借用狀態。透過函式傳遞該參考並不會移除此義務。指向暫時疊代儲存空間的參考，無法儲存在生命週期長於該儲存空間的位置。

### 暫時借用與陳述式生命週期 {#temporary-borrows-and-statement-lifetime}

對暫時值的借用只要在同一陳述式內被消耗即屬有效（例如，將 `Text.from("hello").as_bytes()` 或 `&['a', 'e', 'i']` 直接傳入呼叫）。若使借用存活超過建立其暫時擁有者的陳述式，將會以 `E312` 拒絕；當借用必須跨越多個後續陳述式時，請先將擁有者繫結至具名變數：

```verum
// 有效：暫時借用在同一陳述式內被消耗。
let len = Text.from("hello").as_bytes().len();

// 有效：具名擁有者的生命週期長於借用切片。
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## 取得位址 {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // 需要證明
let u: &unsafe Int  = &unsafe x;    // 明確指定
```

取址運算子遵循儲存空間的層級。對局部變數取 `&x` 一律取得 `&T`；若分析成功，編譯器可能會將其升級為 `&checked T`。

## 原始指標 {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

原始指標可以跨越 FFI 邊界，並可透過明確的指標轉型產生。它們不攜帶受控生命週期；對其解參考屬於 `unsafe`。轉型並不會讓來源配置保持存活。

使用原始指標的時機：
- 與接受 `void*` / `T*` 的 C API 進行 FFI；
- 記憶體映射 I/O（`*volatile` 變體禁止編譯器重新排序）；
- 記憶體子系統本身的實作。

## 參考上的權能位元 {#capability-bits-on-references}

每個 `ThinRef` / `FatRef` 的 `epoch_caps` 字組皆攜帶 8 個取自 CBGR 權能集合的權能位元：

| 位元 | 名稱 | 意義 |
|-----|------|---------|
| 0 | `READ` | 允許讀取 |
| 1 | `WRITE` | 允許寫入 |
| 2 | `EXECUTE` | 目標可被呼叫 |
| 3 | `DELEGATE` | 可交由另一個上下文處理 |
| 4 | `REVOKE` | 持有者可撤銷複本 |
| 5 | `BORROWED` | 此為借用，而非擁有者 |
| 6 | `MUTABLE` | `&mut` 語意 |
| 7 | `NO_ESCAPE` | 最佳化提示 — 參考不可能逃逸 |

權能只會**單調遞減**：`Database with [READ]` 參考的 `WRITE` 位元已被清除，且永遠無法重新取得。明確的執行期參考降權（`r.attenuate(Capability.ReadOnly)` 與 `r.attenuate(Capability.ReadWrite)`）會在 Tier 0（VBC 直譯器）與 Tier 1（原生 AOT）之間編碼權威性的 CBGR 權能位元遮罩（`READ` 或 `READ | WRITE`）。將可變參考降權為 `Capability.ReadOnly` 會移除 `ThinRef`、`FatRef`、投影儲存槽與暴露欄位借用上的寫入權限；而對唯讀或已降權的參考呼叫 `Capability.ReadWrite` 降權，則絕不會將其放寬回可寫狀態。不受支援的權能（例如單純的 `WriteOnly` 或自訂領域權能）以及偽造或未知的連線權能遮罩，會在程式碼生成、位元組碼解碼、Tier 0 分派與 Tier 1 降階階段被明確拒絕。執行期的權能檢查只需一次 AND 加一次分支（約 1 ns）。

## 危險指標協定 {#hazard-pointer-protocol}

在讀取端從 `ThinRef` 載入世代與實際解參考該指標之間的時間差內，配置器可能會釋放目標並遞增世代。CBGR 透過**危險指標**（`core/mem/hazard.vr`）以及由 `ThinRef<T>.try_deref` 與 `deref_thin` 回傳的具作用域 `affine` `ThinRefGuard<T>` 值來防止此競爭條件：

1. 在拒絕空指標與缺少讀取權能後，讀取端會在讀取配置中繼資料之前，先以 `SeqCst` 順序將目標位址發布至每執行緒危險儲存槽。
2. 完整的 CBGR 世代與紀元驗證會在包含 AOT 在內的每個執行層級上執行（沒有僅檢查空指標的旁路）。
3. 成功時，`try_deref` / `deref_thin` 會回傳一個具作用域的 `affine` `ThinRefGuard<T>`（實作 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 與 `Drop`），在所有讀取期間持續保留已發布的危險儲存槽直到釋放，從而將衍生借用靜態繫結至該守護器的作用域。
4. `Heap<T>.drop` 與 `cbgr_dealloc` 會透過 `core/mem/hazard.vr` 協調回收：世代會立即被撤銷，而若有任何危險儲存槽正保護著該目標，承載資料的銷毀與實體釋放將會延遲，並在最後一個保護中的守護器釋放時確定性地回收。

## 每個層級的 VBC 操作碼 {#vbc-opcodes-per-tier}

每個層級都會降階為獨立的 VBC 指令，使層級決策能從編譯器一路保留至執行器：

| 操作碼 | 十六進位 | 層級 | 執行期行為 |
|--------|-----|------|-------------------|
| `Ref` | 0x70 | 0 | 建立 Tier 0 受控參考（`&src`） |
| `RefMut` | 0x71 | 0 | 建立 Tier 0 可變受控參考（`&mut src`） |
| `Deref` | 0x72 | — | 帶 CBGR 驗證的解參考（`< 15 ns` 目標） |
| `DerefMut` | 0x73 | — | 帶 CBGR 驗證的可變解參考 |
| `ChkRef` | 0x74 | — | 明確驗證守護 |
| `RefChecked` | 0x75 | 1 | 0 ns — 經編譯器證明安全 |
| `RefUnsafe` | 0x76 | 2 | 0 ns — 不安全，由使用者擔保 |
| `DropRef` | 0x77 | — | 釋放參考（帳務管理） |

後端在降階這些指令時必須保留層級與被參考值的位址。指向欄位的參考在傳遞給其他函式時，仍必須定址該欄位；其內容值不能替代其位址。參見 **[CBGR 內部機制 → VBC 層級操作碼](/zh-tw/docs/architecture/cbgr-internals#vbc-tier-opcodes)**。

## 逃逸分析升級模型 {#escape-analysis-promotion-model}

編譯器的逃逸分析套件（`verum_cbgr`）會將每個參考分類為四種逃逸狀態之一：

| 狀態 | 意義 | 層級決策 |
|-------|---------|---------------|
| `NoEscape` | 參考可證明停留在局部範圍 | → Tier 1 (`RefChecked`) |
| `MayEscape` | 無法定論 | → Tier 0 (`Ref`) |
| `Escapes` | 儲存至堆積位置、被回傳等 | → Tier 0 (`Ref`) |
| `Unknown` | 分析失敗 | → Tier 0 (`Ref`，保守處理) |

唯有 `NoEscape` 符合升級資格。當較簡單的分析無法定論時，系統會叫用 SMT 別名分析（`smt_alias_verification.rs`）。在慣用程式碼上的典型升級率為 60–95 %。

## 實戰範例 — 全三層級 {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tier 0 (&T)：參考 `data` 可能會逃逸至 Logger 中
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tier 1 (&checked)：編譯器證明 `record` 不可能
        // 逃逸出迴圈主體。此處無 CBGR 開銷。
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tier 2 (&unsafe)：指向記憶體映射緩衝區的原始指標。
    // 我們知道該緩衝區在此次呼叫期間持續存活，因為呼叫端
    // 持有 mmap 守護器。
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## 延伸閱讀 {#see-also}

- **[記憶體模型](/zh-tw/docs/language/memory-model)** — 所有權、可變性、釋放與配置器內部機制。
- **[CBGR](/zh-tw/docs/language/cbgr)** — 世代檢查如何運作。
- **[CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals)** — 標頭配置、8 權能位元系統與編譯期分析套件。
- **[實用指南 → 參考](/zh-tw/docs/cookbook/references)** — 實務上何時使用各個層級。
