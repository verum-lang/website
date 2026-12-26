---
sidebar_position: 13
title: 模組
description: "Verum 文件：模組。"
locale: "zh-tw"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/zh-tw/docs/language/modules"
---

# 模組 {#modules}

預設情況下，Verum 的模組路徑遵循目錄結構：每個 `.vr` 檔案是一個模組；每個包含 `mod.vr` 的目錄也是一個模組；匯入則透過 `mount` 明確指定。

## 檔案即模組 {#file-module}

```
src/
├── main.vr           // 模組 `my_cog.main`（應用程式進入點）
├── lib.vr            // 模組 `my_cog.lib`
├── util.vr           // 模組 `my_cog.util`
├── http/
│   ├── mod.vr        // 模組 `my_cog.http`
│   ├── client.vr     // 模組 `my_cog.http.client`
│   └── server.vr     // 模組 `my_cog.http.server`
```

清單中的 cog 名稱會提供命名空間前綴。連字號（`-`）會轉為底線（`_`）。檔案以其主檔名作為路徑節點，除非檔名為 `mod.vr`，此時則由所在的目錄提供模組路徑。進入點函式會在自身檔案所屬的模組中進行檢查，並適用與其同層模組相同的可見度規則。[演練一個雙檔案範例](/zh-tw/docs/getting-started/project-structure#mounting-modules)。

請在 `src/http.vr` 和 `src/http/mod.vr` 中擇一檔案定義 `my_cog.http`。如果兩個檔案都定義了此模組，`verum check` 和 `verum run` 會回報 `E_MODULE_PATH_COLLISION` 錯誤並停止執行。請只保留一處定義，或將另一處移到不同的模組路徑下。

明確且完整限定的 `module` 宣告會提供該檔案所宣告的命名空間。進入點檔案會將此識別身分一致地用於匯入與協定一致性檢查，且無法取代已在相同宣告模組識別身分下載入的其他原始碼。

原始碼型別檢查對標準程式庫與專案程式碼適用相同的規則。將檔案置於 `core/` 下（包含含有 `mod.vr` 的目錄），並不會抑制型別錯誤，也不會接受未解析的方法與欄位。相依項目必須先解析至其宣告，才能檢查其使用處。單一原始碼檔案檢查通過，並不代表整個程式庫封存檔已完成建置與驗證。

## `mount` — 匯入 {#mount-import}

具名掛載（named mount）會從模組中選取宣告。在名為 `my-project` 的 cog 中，`mount my_project.model.{read};` 會讓呼叫端可以使用 model 中的 `read` 函式。掛載函式同時會保留其簽章中的型別；這些型別會在宣告該函式的檔案中解析（包含透過該檔案自身的掛載來解析）。呼叫端中的同名型別無法替換回傳型別。

使用者模組會隱含收到一個私有的 `mount core.prelude.*;`。這會在進入點檔案與匯入的專案模組中提供如 `Result` 等名稱，而不會將其重新匯出。若要停用某個檔案的隱含掛載，請直接在其模組標頭加上 `@no_implicit_prelude`：

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

明確的掛載在該模組中仍然有效。對於其他程式庫項目，請從其所屬模組掛載該宣告。像 `mount core.*;` 這類萬用字元掛載會請求整個根模組的匯出項目，並可能大幅增加編譯工作量。

封裝後的檢查器也能解析 prelude 以外的部分公開封存檔常數。例如，`fn main() { print(WAL_MAGIC_LE); }` 不需掛載即可通過檢查。當相依關係必須明確表達時，請使用具名掛載；僅查看檔案的掛載清單可能會遺漏這些環境既有（ambient）名稱。

## 可見度 {#visibility}

原始碼定義的關聯常數在經過匯入與重新命名繫結後，仍會保留其宣告型別與可見度。匯入一個型別並不會公開其私有常數。若區域值與型別名稱相同，則該區域值優先；成員存取會使用該值，而非型別建構子。

每個[記錄欄位](/zh-tw/docs/language/types#field-visibility)都有各自的可見度。型別或模組別名，以及工廠函式所回傳的值，皆會保留原本的欄位權限。編譯器會從宣告模組開始解析 `pub(in path)` 中的相對路徑。

可見度修飾詞適用於個別宣告。`public` 與 `pub` 為等價拼法；未標記的宣告則為私有。語法也接受受限的公開形式：`internal`、`protected` 與明確的 `private`。

當匯出的項目到達目前的模組存取檢查器時，會套用以下規則：

| 修飾詞 | 模組存取檢查器中的規則 |
|--------|----------------------|
| （無）或 `private` | 僅限定義模組。 |
| `pub(super)` | 僅限直屬父模組；不會賦予同層或更遠祖先模組的存取權。 |
| `pub(in path)` | 指定的模組及其子樹。 |
| `pub(cog)` | 同一 cog 內的模組。 |
| `public` 或 `pub` | 任何模組。 |
| `internal` | 目前實作中僅限定義模組。 |
| `protected` | 目前實作中僅限定義模組。 |

**實作限制：** `internal` 被剖析為獨立的修飾詞，而非 `pub(cog)` 的別名。雖然它表達了在 cog 內部的預期可見度，但模組檢查器目前並未賦予它與 `pub(cog)` 相同的存取權。同樣地，`protected` 在此檢查中也不會賦予子模組或實作型別存取權。請參閱[可見度剖析器](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs)、[宣告模型](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)與 [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs)。

:::caution{title="不同編譯器路徑下的匯入可見度並不一致"}

一般的原始碼匯出擷取會保留受限宣告與其存取原則。具名匯入與直接萬用字元匯入會將這些原則套用至匯入端模組：`public(cog)` 輔助函式可在其 cog 內使用，但在另一個 cog 中仍不可存取。匯入單一公開函式並不會將該模組的私有函式帶入呼叫端的裸名稱作用域。

已編譯的程式庫同樣會保留名義型別（nominal types）與型別別名的宣告作用域。`core` 下的同層模組可透過完整限定路徑指名 `public(in core)` 型別，或將其掛載至區域別名；`core` 以外的模組無論使用哪種寫法，都會收到可見度或匯入錯誤。

編譯器將此保留宣告的擷取機制用於原始碼 cog 相依項目與跨檔案模組註冊。然而，另一條獨立的專案檔案載入路徑會將原本非公開的宣告視為公開而放入其匯出表中。因此，透過某一條路徑接受匯入，並不代表私有輔助函式在每一條編譯路徑下都維持隱藏。這些是目前實作上的限制。

相關的邊界位於 [`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs)、[相依項目與專案檔案載入](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)與[跨檔案註冊](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs)。

此外，在[程式碼產生器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs)中還有一條獨立的名稱解析備援路徑：失敗的限定查找可能會改為繫結至裸名稱。系統會以 `[mount-fallback]` 警告標示該路徑。透過此路徑成功呼叫，並不代表所寫的模組路徑或其可見度已確實受到遵守。

:::

## 協定一致性 {#protocol-coherence}

對於任何 `implement P for T`，`P` 與 `T` 之中至少必須有一者定義在提供該實作的 cog 內。這就是**孤兒規則（orphan rule）**。若無此規則，兩個不同的 cog 可能會各自提供 `implement Display for ThirdPartyType`，使下游使用者在呼叫時面臨實例歧義。

Verum 的 `CoherenceChecker` 會在編譯時期依 `[protocols].coherence` 設定（預設為 `strict`，亦提供 `lenient` 與 `unchecked`）檢查四項保證：

1. **孤兒檢查（Orphan）** — 上述的 `P`/`T` 共置規則。目前，不重疊的孤兒實作會回報 `[coherence]` 警告，而非使編譯失敗。
2. **重疊偵測（Overlap detection）** — 兩個在未標註 `@specialize` 的情況下可同時套用至相同具體型別的 implement 區塊，在預設 `strict` 模式下會被拒絕並報錯 `error<E405>`（在 `lenient` 模式下則降級為警告）。
3. **特化檢查（Specialisation checking）** — `implement<T: A> P for List<T>` 與更具體的 `implement<T: A + B> P for List<T>` 會構成良基（well-founded）階層結構；若出現菱形衝突則會被標記。
4. **跨 cog 衝突偵測（Cross-cog conflict detection）** — 當兩個相依 cog 同時提供實作時，連結器會標記衝突，而非靜默擇一使用。

若您需要為外部型別實作外部協定，請使用 newtype 包裝該型別：

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## 重新匯出 {#re-exports}

```verum
public mount .self.internal.Tool;    // 使 `Tool` 成為此模組公開 API 的一部分
public mount .self.util.*;            // 重新匯出 `util` 中所有公開項目
```

重新匯出（re-exports）讓您能夠從較深層的內部結構建構扁平的公開 API。

重新匯出會保留原本的名義型別識別身分，包括其泛型參數。在 VBC（Verum 位元組碼）原始碼編譯中，命名空間掛載或命名空間別名可用於限定透過該公開 API 暴露的型別。重新命名匯入不會改變型別，也不會將私有宣告變成公開。即使另一個模組宣告了相同的短名稱，遺漏或具歧義的匯出型別仍會被拒絕。程式庫中繼資料會在具名匯入、萬用字元匯入與重新匯出鏈中保留標準宣告模組。重新載入宣告時會使用這些繫結，而非在呼叫端解析其型別名稱。未解析的明確重新匯出無法由第二個萬用字元匯入中的同名型別替代。前述特定載入器的可見度限制仍然適用。

萬用字元（無論是掛載或重新匯出）會帶入目標模組的公開型別、協定、常數與自由函式：

* `mount core.prelude.*` 接著使用 `range(0, 5)` — 可運作；
* `mount core.base.iterator.*` 接著使用 `range(0, 5)` — 可運作；
* `mount core.text.format.*` 接著使用 `println_empty()` — 可運作。

上述記錄的特定載入器可見度限制仍然適用。

## 不經匯入直接使用名稱 {#using-a-name-without-mounting-it}

完整限定路徑本身即是一個運算式，因此名稱可以單次直接使用，而完全不需將其引入作用域：

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

這會針對該次出現執行與 `mount` 相同的解析過程：模組會被載入，項目會比照掛載方式解析，但該短名稱在之後**不會**保留於繫結中。撰寫一次 `core.a.b.NAME` 並不會讓 `NAME` 在下一行變得可見——若需如此，請掛載它。

當某個名稱被使用超過一次時，建議使用 `mount`；而當僅有單一參考、且匯入會使檔案看起來具有實際上並不存在的相依性時，使用完整限定形式便能展現其價值。

兩種寫法載入的模組相同，編譯時間也相同，因此選擇純粹取決於可讀性。

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // 自由函式，透過萬用字元進入作用域
    let e: Range<Int> = r;    // 型別亦同
}
```

固有方法（inherent methods，例如 `List.push`）並非模組層級名稱，永遠不會由掛載引入——它們是透過接收者（receiver）來存取的。

## 模組層級項目 {#module-level-items}

以下項目在模組作用域中為有效宣告：

- `type T is ...` — 型別定義。
- `fn ...` — 函式。
- `const X: T = v;` — 常數。
- `static X: T = v;` — 靜態變數（若為 `mut` 則需要 `unsafe`）。
- `implement ...` — 協定實作。
- `module M { ... }` — 行內子模組。
- `extern "C" { ... }` — FFI 宣告。
- `context ...` — 上下文定義。
- `mount ...` — 匯入。
- `public mount ...` — 重新匯出。

## 循環模組 {#cyclic-modules}

系統允許循環 `mount` — 編譯器會透過宣告順序推論與延遲精細化（delayed elaboration）來解析循環。實務上的限制在於，循環的**型別**定義需要透過間接層（`Heap<T>` 或 `Shared<T>`）來打破無限大小的循環：

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

當循環無法被解析時，診斷訊息會包含一份根據實際相依圖產生的排序**打破策略（break strategies）**清單：

| 策略 | 編譯器建議您採取的做法 |
|------|----------------------|
| `ExtractInterface` | 將共用協定提取至雙方共同相依的新模組中。 |
| `InvertDependency` | 改為傳入回呼（callback）或提供者，而非直接匯入。 |
| `LazyInit` | 將初始化延後至首次使用的輔助函式。 |
| `MergeModules` | 將兩個緊密耦合的模組合併為單一模組。 |
| `MoveItems` | 重新配置造成循環的項目，以打破該相依邊。 |
| `RuntimeDependency` | 透過執行時期分派（`dyn` / `@injectable`）接受此循環。 |

策略會依重構複雜度排序為 1–4 級（`MoveItems` 為 1；`LazyInit` 與 `MergeModules` 為 2；`ExtractInterface` 與 `InvertDependency` 為 3；`RuntimeDependency` 為 4），讓您能挑選成本最低且合適的方案。

## 條件式模組 {#conditional-modules}

模組可透過 `@cfg` 屬性進行條件控制；載入器會略過述詞求值為 false 的模組，完全不進行剖析，藉此將相依圖維持在最小規模。

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

這可用於選用後端、平台專屬程式碼，以及特定執行時期層級的實作，且不會產生 IFDEF 風格的雜訊。

## 語言設定檔 {#language-profiles}

每個 cog 都會選擇一個**設定檔（profile）**，用以約束所適用的語言特性與驗證預設值。設定檔宣告於 `Verum.toml`（亦接受舊版小寫的 `verum.toml`）中的 `[language]` 區段，並會傳播至該 cog 的所有模組。

| 設定檔 | `unsafe` | 驗證預設值 | 典型目標 |
|--------|----------|-----------|----------|
| `application` | 預設禁止 | 執行時期檢查 + 精化 | 服務、CLI 工具、應用程式 |
| `systems` | 允許 | 執行時期檢查 + 精化 | 配置器、驅動程式、引擎 |
| `research` | 預設禁止 | 啟用形式化驗證 | 相依型別、大量證明的程式碼（`cubical`、`hott`） |

裸機（bare-metal）與無執行時期（no-runtime）目標是透過目標／執行時期設定與條件式編譯屬性（例如 `@cfg(runtime = "embedded")`）另外組態，而非作為第四種 `[language]` 設定檔值。

## 增量與平行載入 {#incremental-and-parallel-loading}

模組載入器會快取已剖析的原始碼；編譯器分析則會另外追蹤模組相依性與項目雜湊值。標準程式庫編譯可使用有界的工作執行緒池（bounded worker pool）來檢查彼此獨立的原始碼模組，並透過 `verum stdlib precompile --threads N` 進行設定。所有選定的原始碼都必須通過檢查，才會輸出封存檔，且最終診斷訊息會保留原始碼順序。

這些屬於不同的階段：平行載入並不代表編譯器的每個通道（pass）都會平行執行，也不代表會有固定的加速倍率。關於快取邊界、工作執行緒控制與效能分析，請參閱[增量編譯](/zh-tw/docs/architecture/incremental-compilation)。

## 私有性是以項目為單位，而非檔案 {#privacy-is-by-item-not-by-file}

`public` 標記了宣告預期的匯出 API。該模組同時必須能夠解析，且該項目必須能到達其匯出表。請參閱[可見度限制](#visibility)以了解目前原始碼匯入與專案檔案載入之間的差異；單靠修飾詞本身並不能保證每條完整限定存取路徑都會強制執行相同的邊界。

## `cog` — 套件 {#cog-the-package}

cog 是散佈的基本單位。cog 描述於 `Verum.toml`（亦接受舊版小寫的 `verum.toml`）；請參閱 **[Cog 套件](/zh-tw/docs/tooling/cog-packages)** 與 **[verum.toml 參考](/zh-tw/docs/reference/verum-toml)**。

在完整限定路徑中，`cog` 從目前套件的根目錄開始。例如，`cog.api` 指名其 `api` 項目。在值運算式中的裸 `cog` 則會讀取該名稱的區域繫結，因此 `&cog` 會借用它。同樣的區別也適用於裸 `super` 與從父模組開始的路徑（例如 `super.api`）。

## 保留模組名稱 {#reserved-module-names}

- `core` — 內建標準程式庫。
- `std` — 編譯時期作為 `core` 的別名。
- `meta` — 編譯時期標準程式庫。
- `intrinsics` — 編譯器內建函式（intrinsics）。

這些名稱無法被遮蔽。

## 遮蔽與棄用警告 {#shadowing-and-deprecation-warnings}

| 代碼 | 意義 |
|------|------|
| W001 | `PreludeShadowing` — 區域宣告遮蔽了同名的 prelude 項目 |
| W002 | `UnusedImport` — 該匯入未帶入任何被使用的項目 |
| W003 | `GlobImportShadowing` — 相同的名稱來自兩個萬用字元掛載 |
| W004 | `DeprecatedItem` — 所匯入的項目已標記 `@deprecated` |
| W005 | `SelfShadowing` — 定義遮蔽了外層作用域中的同名定義 |
| W006 | `ModuleNameCollision` — 同一個模組名稱同時由檔案與行內宣告定義 |

每個代碼皆可在發生警告的模組或項目上以 `@allow(W0NN)` 個別抑制。

## 延伸閱讀 {#see-also}

- **[工具鏈 → cog 套件](/zh-tw/docs/tooling/cog-packages)** — 模組如何對應至散佈單位。
- **[參考 → verum.toml](/zh-tw/docs/reference/verum-toml)** — 設定檔宣告、功能閘門（feature gates）、相依語法。
- **[架構 → 增量編譯](/zh-tw/docs/architecture/incremental-compilation)** — 快取與平行載入機制。
- **[實戰手冊 → 加入驗證](/zh-tw/docs/cookbook/adding-verification)** — 跨模組精化契約。
