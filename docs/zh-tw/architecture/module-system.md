---
sidebar_position: 17
title: 模組系統
description: "說明載入器、登錄表、ID 配置器、關鍵字規則與方法解析如何在 Verum 編譯過程中協同運作。"
locale: "zh-tw"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/zh-tw/docs/architecture/module-system"
---

# 模組系統 {#module-system}

模組子系統是將 `core.mesh.xds.resources` 這類點分隔路徑解析為 (a) 磁碟上具體檔案與
(b) 對匯入端可見的穩定匯出項目集合的唯一事實來源。為確保其正確性，必須維持三個相互連動的不變量：

1. **每個模組只有一個正規鍵（canonical key）。** 給定的原始碼檔案在正規化之後，不論是透過哪一種匯入形式抵達，都必須只能由唯一一個點分隔路徑定址。
2. **每個模組只有一個 `ModuleId`。** 即使多個子系統各自獨立請求解析同一模組，它們都必須對同一個數值 `ModuleId` 達成一致。
3. **每次編譯只有一個 `ModuleRegistry`。** 登錄表可以有多個*檢視*（透過 `Shared<RwLock<…>>`
   控制碼），但其背後的狀態必須是單一權威記錄。

違反上述三者中的任何一項，都會產生同一類型的症狀：
`Conflicting export: 'X' already exported from ModuleId(Y)`
警告，也就是同一個名稱與同一個原始碼檔案在不同的 ID 下重複出現兩次。

## 快速開始 {#quick-start}

明確掛載 `core.collections.map.Map`，並執行一個透過 Verum 正規模組登錄表解析的自包含單字計數器：

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## 三大子系統 {#the-three-subsystems}

| 子系統 | Crate | 角色 |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | 在磁碟上尋找 `.vr` 檔案、進行語法剖析並快取 AST |
| `ModuleRegistry` | `verum_modules` | 擁有已載入的 `ModuleInfo` 並負責 ID 配置 |
| `Session` | `verum_compiler` | 擁有權威登錄表與 ID 配置器 |

每次編譯皆錨定於單一 `Session`。每一個載入器與每一個下游使用端（型別推論、VBC（Verum
位元組碼）程式碼產生、驗證）皆透過該 session 的控制碼進行讀取。

## 正規化 —— 確保不變量 #1 {#canonicalisation-ensuring-invariant-1}

同一個檔案可能出現在兩個點分隔路徑之下：

- 原始碼中所宣告的*絕對*形式：
  `module core.mesh.xds.resources;`
- 從檔案系統推導出的*相對*形式（載入器的根目錄為 `core/`，因此由檔案系統推導出的鍵為 `mesh.xds.resources`）。

兩者必須解析為同一個鍵。在 `ModuleLoader` 與 `ModuleRegistry` 上設定 `cog_name`
可強制執行這一點：任何首個區段符合 cog 名稱的路徑，都會透過剝除該區段來進行正規化。
`CompilationPipeline::new_core` 與 `CompilationPipeline::new` 皆會在整個 session
共用的登錄表與每一個從該 session 衍生出的載入器上固定 `cog_name = "core"`，因此所有載入器看到的都是同一套正規化規則。

## 統一 ID 配置 —— 確保不變量 #2 與 #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

`FileId` 與 `ModuleId` 的配置由 `Session` 集中擁有，使獨立的載入器絕不會核發相互衝突的 ID：

- `Session` 擁有：
  - `next_file_id: Shared<AtomicU32>` —— 權威的 `FileId` 配置器。
  - 權威的 `ModuleRegistry` 控制碼，其擁有負責 `ModuleId` 配置的 `ModuleRegistry::next_id: Shared<AtomicU32>`。
- `ModuleLoader` 各自維護獨立的 `next_file_id` 與 `next_module_id` 計數器，並透過
  `set_file_id_allocator` 與 `set_module_id_allocator` 接收共享配置器。
- `Session::create_module_loader` 會將兩個共享配置器接線至它所建立的每一個載入器。
- `Session::module_id_allocator()` 與 `Session::file_id_allocator()` 會將
  `Shared<AtomicU32>` 控制碼分發給在其他地方建立的次要載入器（例如 `CompilationPipeline::new` 的 `lazy_resolver`）。

實務規則：**編譯期間建立的每一個 `ModuleLoader`，都必須透過
`session.create_module_loader()` 建構，或透過 setter 明確掛載兩個配置器**。單獨呼叫
`ModuleLoader::new(path)` 會建立私有計數器，並違反不變量 #2。

## 單一登錄表，而非複本 —— 不變量 #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` 的型別為 `Shared<parking_lot::RwLock<ModuleRegistry>>`
—— 與 `Session` 所擁有的控制碼型別完全相同。`TypeChecker::set_module_registry`
會複製該共享控制碼（僅增加參考計數），而非複製登錄表內容，因此透過 session
登錄的延遲載入模組會立即對型別檢查可見，不會發生快照偏移（snapshot drift）。

## 匯出重複消除 —— 另一半拼圖 {#export-deduplication-the-other-half}

當不變量 #1–#3 成立時，`ExportTable::add_export` 便能正確地消除重複項目。其規則如下：

- 相同名稱 + 相同種類 + 相同 `source_module` → 無操作（重新匯出的重複消除）。
- 相同名稱 + 一個 `Module`、一個非 `Module` → 非模組項目勝出（例如 `public module panic;` + `public mount .panic.panic;`）。
- 相同名稱 + `Type` 與 `Function` + **相同** `source_module` → 同一模組內的*變體與型別命名空間衝突*。會發出精準診斷訊息：

  > 變體建構子 `Cluster` 與同一模組中宣告的 `type Cluster` 衝突 —— 變體會扁平化至父模組的命名空間；請重新命名變體或該型別

- 其他情況 → **真正的**衝突。不同的 `source_module` 搭配相同的名稱與種類，代表兩個確實不同的模組都匯出了同一名稱；匯入端作用域無法消除歧義。會發出：

  > 匯出衝突：`Cluster` 已從 `ModuleId(N)` 作為型別匯出；兩者在匯入作用域中皆解析為相同名稱 —— 請重新命名其中之一，或將其中之一置於非公開的重新匯出後方

:::caution{title="此規則未涵蓋的情況"}

請依字面意義解讀最後一個子句：*兩者在**匯入作用域**中皆解析為相同名稱*。只有在匯入端會產生歧義時才會引發衝突 —— 而不是當兩個模組單純宣告了相同名稱時。

在一個包含三個模組的標準程式庫中實測：其中兩個模組各自宣告 `public type S`，第三個模組未 mount
兩者任一方而直接使用裸名稱，結果編譯封裝時發出**零個**匯出衝突診斷並順利完成。宣告層對此毫無異議。

實際上發生事情的是再往下一層的型別表（type table），而且它是靜默發生的。該表以 *(簡單名稱, 種類)*
配對作為識別鍵 —— 其自身的一致性檢查規定兩個具有相同名稱與種類的項目必須共享同一個 id
—— 因此兩個同名的記錄在那裡並不構成衝突，而是同一個型別被註冊了兩次。最終哪一個宣告會存活下來，取決於型別兩半各自不同的規則：id
由最後一次宣告決定，而欄位配置（field layout）則由第一次註冊決定。一個模組可能拿到自己的建構子，卻輸出另一個模組的欄位數量。

若要檢查標準程式庫模組中重複的型別名稱：

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

該模式會略過型別名稱前可選的型別修飾詞（`affine`、`linear`、`unique`、`shared`），要求出現
`is` 以排除協定關聯型別宣告（`type Item;`），並比對大寫開頭的型別識別字。

若兩份宣告之間沒有共用的欄位名稱，衝突會在程式碼輸出處明顯報錯失敗，因為編譯器會拒絕猜測未知的欄位偏移量。若兩者之間共用了欄位名稱，則屬於靜默失敗的子集，因為該名稱*確實*存在於存活下來的配置中，只是位於錯誤的索引位置。

:::

## AST 走訪備援機制中的可見度檢查 {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` 在匯出表備援而走訪模組 AST 時，會強制檢查
`Visibility::Public`。私有宣告對匯入端仍保持不可見，與明確匯出表的行為一致，藉此防止對私有型別的傳遞性參考洩漏至匯入端的作用域中。

## 不變量摘要 {#invariant-summary}

| 防止的失敗模式 | 根本原因 | 強制機制 |
|---|---|---|
| 跨不同 ID 出現 `Conflicting export: 'X' from ModuleId(N)` | 平行運作的 ID 配置器 | 統一的 `Session` 計數器 |
| 同一檔案被註冊兩次 | 未正規化的 cog 前綴 | `cog_name` 剝除 |
| 解析匯入的 `type X { Y }` 時出現 `type not found: Y` | 私有型別可見度洩漏 | 僅限公開項目的 AST 走訪 |
| 延遲載入後型別檢查器中的模組集合過時 | 複製的登錄表快照 | 共享的 `RwLock<ModuleRegistry>` 控制碼 |

## 公開型別名稱唯一性 —— 變體表契約 {#public-type-name-uniqueness-variant-table-contract}

支撐每一個和型別模式比對的變體建構子表是以**簡單名稱**為鍵，而非限定路徑（qualified path）。在同一個建置組態中同時啟用的兩筆
`public type Foo is …` 宣告，會將兩者的變體都註冊在同一個 `Foo` 鍵下；第二次註冊會靜默遮蔽第一次的變體，並在後續執行期於遠離重複宣告處的位置引發
*「method `Foo.X` not found」* panic。

一項涵蓋整個標準程式庫的棘輪檢查（ratchet）會在所有 `core/` 範圍內強制執行唯一性。該檢查具備 `@cfg`
感知能力 —— 位於互斥 `@cfg(...)` 屬性（`target_os`、`target_arch`、`runtime`）之後的型別**不會**發生碰撞，可以共用同一個簡單名稱。當跨
cfg 變體確實需要平行實作時，請將各自置於專屬的 `@cfg(...)` 之後並重複使用相同的簡單名稱。

當兩個實作需要在相同概念名稱下保有不同型別時，`core/` 採用以下命名紀律：

  * 為較局部／較非典範的實作加上**領域前綴**；涵蓋範圍較廣的實作保留裸名稱。範例：跨供應商的
    `core.database.common.error.DbError` 保留 `DbError`；位於
    `core.database.sqlite.native.l7_api.database` 的 SQLite 原生錯誤則命名為 `SqliteApiDbError`。

  * 針對線路協定（wire protocol）加上**供應商前綴**：`Pg…`（Postgres）、`My…`（MySQL）。範例：`PgFrame` /
    `MyFrameError` / `MySimpleQueryResult`。

  * 針對 sqlite 原生型別加上**層級前綴**：高階 API 介面使用 `Sqlite…`（例如 `SqliteValue` —— 儲存格型別），C-API
    介面使用 `SqliteApi…`（例如 `SqliteApiValue`、`SqliteApiDbError`），`sqlite3_stmt_status`／計數器種類使用
    `SqliteStat…`（例如 `SqliteStatStmtKind`）。

  * 針對標記型別（marker type）加上**功能後綴**：交易模式標記使用 `…Mode`（`SessionMode`、`TransactionMode`、`StatementMode`）。

  * **典範名稱**保留給涵蓋範圍較廣的型別：`Frame` → `core.term.render.frame`（TUI 繪製 Frame，為終端機第 3
    層的核心）；`core.database.postgres.wire.frame` 則成為 `PgFrame`。

## 保留字與參數名稱 {#reserved-keywords-and-parameter-names}

在 `grammar/verum.ebnf` 中，全語法無條件保留的核心關鍵字僅有 **3 個**：`let`、`fn` 與 `is`。

在**綁定與參數位置**（`let <name> = ...`、`fn f(<name>: T)` 與模式綁定）中，剖析器（`verum_fast_parser::pattern`）總共會拒絕
**54 個關鍵字 token**：包括 **3 個核心保留字**（`let`、`fn`、`is`）以及 **51 個額外關鍵字**：

- **45 個由 `is_reserved_keyword_token` 以 `E071` 拒絕的額外 token**：控制流程關鍵字（`if`、`else`、`match`、`for`、`while`、`loop`、`return`、`break`、`continue`）、宣告與修飾詞關鍵字（`type`、`mount`、`where`、`async`、`const`、`static`、`public`、`private`、`pub`、`unsafe`、`extern`、`ffi`、`defer`、`errdefer`、`try`、`throw`、`throws`、`finally`、`affine`、`linear`、`tensor`、`decreases`），以及詞法保留字（`as`、`in`、`checked`、`cofix`、`coinductive`、`inductive`、`inject`、`lift`、`move`、`quote`、`typeof`、`unknown`、`view`、`with`）。在綁定位置使用上述任何字詞會發出精準診斷訊息：

  > `mount` 為保留字，此處不可作為識別字使用 —— 請重新命名為 `mount_` 或類似名稱

- **6 個在模式位置具備固定非綁定語意的 token**：`mut`、`ref`、`true`、`false`、`self` 與 `Self`。

其餘情境關鍵字（例如
`module`、`protocol`、`implement`、`meta`、`context`、`provide`、`using`、`spawn`、`select`、`await`、`stream`、`set`、`gen`、`requires`、`ensures`、`invariant`
與證明 DSL 關鍵字）在無歧義的情況下可作為綁定與參數識別字。完整關鍵字分類請參閱**[參考 → 關鍵字](/zh-tw/docs/reference/keywords)**。

## 模式中的位元組字串常值 {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` 可直接獲得支援：詞法分析器會產生
`TokenKind::ByteString`，而模式剖析器會在 `parse_literal_pattern` 與常值或範圍分派中處理它。

## 賦值目標上的智慧指標自動解參考 {#smart-pointer-auto-deref-on-assignment-target}

透過智慧指標接收者進行的欄位賦值（例如 `g.val = 100`，其中 `g: MutexGuard<Inner>`）遵循與欄位讀取相同的自動解參考規則。

`assignment_target_type` 的 field 分支（`crates/verum_types/src/infer/env.rs`）會透過 `protocol_checker.try_find_associated_type(ty, "Target")`
走訪 `Deref.Target` 關聯型別鏈，直到出現具備所請求欄位的型別（或未再定義更多 `Target`）為止，上限為 8
跳。標準程式庫的 `Deref`／`DerefMut` 協定宣告是唯一事實來源 —— 沒有硬編碼的智慧指標清單。組合鏈會自然串接：`Shared<Mutex<T>>` →
`Mutex<T>` → `T`。

## 協定方法層級型別參數的作用域界定 {#protocol-method-level-type-param-scoping}

如下方的協定宣告：

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

當註冊實作（impl）時，會有兩層泛型同時運作：

- impl 層級參數（例如 `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`）
- 方法層級參數（`map` 上的 `B`、`F`）

若兩層共用同一拼寫（`F` 即為常見例子），必須由三道防護共同協作以在結構上將兩者區分開來：

1. **在協定註冊時期**，每個方法層級泛型都會於專屬作用域中綁定至一個全新的 `TypeVar`。若未這麼做，`fn map<B, F>`
   會降階為 `Type::Named("B")` / `Type::Named("F")` 而非 `Type::Var(fresh)` —— 屆時將無法與 impl
   作用域中獨立出現的同名參考區分開來。

2. **`ProtocolMethod.type_param_names`** 會記錄方法層級泛型名稱清單。這不會用於協定定義本身的傳輸層級，但會在後續任何對該方法簽章進行代換時被讀取。

3. **`lookup_all_protocol_methods`** 會在呼叫 `substitute_type_params` 之前，從 impl 層級的
   `subst_map` 中修剪掉方法層級名稱。這能防止以 Named 為鍵的 impl 層級綁定捕獲到同名、且同樣以 Named 為鍵的方法層級參考。

`generalize_ordered` 也同樣進行了強化：新增的 `generalize_with_vars` 變體可直接接收有序的 `TypeVar`
清單，不進行基於名稱的查詢，適用於呼叫端（如 `register_impl_block`）已同時持有 impl 層級與方法層級 `TypeVar`
並需要位置對齊保證的情境。

### 位置對齊重排 {#positional-alignment-reordering}

當 impl 宣告的型別參數數量多於 `for_type` 所提及的參數時，多出的參數必須置於位置對齊槽位**之後**。範例：

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- 宣告順序：`[I, B, F]`。
- `for_type = MappedIter<I, F>` —— 僅有 2 個槽位。
- 在任何呼叫端，`receiver.args.len()` = 2。

若 `scheme.vars` 依宣告順序儲存，`bind_limit = 2` 會將 `receiver.args[0]` 綁定至 `I`，並將
`receiver.args[1]` 綁定至 `B` —— 完全錯誤：`F` 的槽位被跳過，而 `B` 則被閉包型別污染。`Maybe<B>` 隨後在呼叫
`.next()` 時會浮現為 `Maybe<fn(Int) -> Int>`，導致使用者程式碼因誤導性的「expected Int, found fn(Int) -> Int」而失敗。

修正方式：在形成 scheme 時，依 impl 層級的 TypeVar 是否出現在 `for_type.free_vars()` 中進行分區：

1. **第一區塊** —— 出現在 `for_type` 中的 impl TypeVar，依宣告順序排列。`receiver.args` 會依位置綁定至此處。
2. **第二區塊** —— 未出現在 `for_type` 中的 impl TypeVar。維持自由狀態；於實際呼叫期間透過約束或合一（unification）推斷。
3. **第三區塊** —— 方法層級 TypeVar（方法自身的 `<U>`）。

`impl_var_count` 儲存第一區塊的大小 —— 因此 `bind_limit = impl_var_count` 會與
`receiver.args.len()` 對齊。此邏輯已同時套用於 `register_impl_block_inner` 的 Inherent 與 Protocol 分支。

迴歸測試涵蓋：`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` —— 即
`once_with(|| 5).map(|x| x*10).next()` 的重現案例。

## 智慧指標接收者呼叫協定方法 {#smart-pointer-receivers-calling-protocol-methods}

### 方法解析進入點的自動解參考級聯 {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` 在執行方法查詢之前，會先走訪接收者的 `Deref.Target` 鏈（上限為 8
跳）。一旦目前層級擁有該方法，級聯就會立刻停止 —— 因此 `mutex.lock()` 仍會綁定至 `Mutex`，而非內部的
`T`。當解開後產生 `Type::DynProtocol`（本質上為非定長型別 unsized）時，接收者會被包裝為 `&dyn ...`，因為
dyn-protocol 必須位於參考之後才能作為有效的方法接收者。

輔助函式 `type_or_dyn_has_method` 會在結構上回答「此型別在此層級是否擁有該方法？」，不對任何智慧指標型別做特例處理
—— 它只會查詢固有方法表（inherent methods table）、協定實作集合，以及（針對 dyn-protocol）協定宣告。沒有硬編碼的
Heap/Shared/MutexGuard 清單：完全由標準程式庫的 `Deref.Target` 關聯型別宣告驅動整條級聯。

### Dyn-protocol 方法查詢 {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` 現已將 `Type::DynProtocol { bounds }`
作為一級接收者處理：當未註冊具體實作時（對裸 dyn 而言永遠如此），方法簽章會直接從每一個受限協定的
`ProtocolDecl.methods` 提供。這與 `(&dyn Protocol).method(...)` 一貫的分派方式互相呼應；dyn-protocol
型別現已成為查詢路徑中的一等公民。

### 診斷備援提示 {#diagnostic-fallback}

直接透過 `Heap<dyn P>.method()` 分派已完整串接級聯與級聯後解析（見下文）。殘留的 `MethodNotFound`
提示仍作為安全網保留：當上游條件阻止級聯在特定呼叫端傳播時，使用者會獲得指向明確解參考變通方法的指引，而非只有一句靜默的「no method named …」：

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

在正常情況下，`Heap<dyn P>` / `Shared<dyn P>` 不再觸發此診斷；若輸出中出現該診斷，即表示級聯中存在錯誤，應予以回報。

### 級聯後的 dyn-protocol 解析 {#post-cascade-dyn-protocol-resolution}

對於 `Heap<dyn P>` / `Shared<dyn P>`，級聯最終會落在 `&dyn P`，但**早期** DynProtocol 分支（僅比對裸
`DynProtocol` 接收者）執行於級聯之前，因此受包裝的形式原本會錯過它。**級聯後**解析鏡像了該早期分支的邏輯：

1. 從 `recv_ty` 剝除一層參考（`&T`、`&checked T`、`&unsafe T`、`Ownership<T>`）。
2. 若剝除後的型別為 `Type::DynProtocol { bounds, .. }`，則迭代 `bounds` 並從
   `protocol_checker.get_method_type(protocol_name, method)` 取得該方法。
3. 對引數進行型別檢查並回傳該協定的方法型別。

結合級聯機制，這閉合了整條解析鏈：

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` 同樣會剝除一層參考，使級聯的終止條件與級聯後解析器達成一致：若 `&dyn P`
已經擁有該方法，級聯就會停止，而不會徒勞地繼續走訪更深層的 target。

迴歸測試涵蓋：`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` 涵蓋了全部三種形式 ——
`Heap<dyn P>`、`Shared<dyn P>` 與直接的 `&dyn P`。
