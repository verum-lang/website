---
sidebar_position: 10
title: "三個正交軸線 — 權能、屬性、上下文"
description: "為何 Verum 具備三個獨立的靜態追蹤維度、各自追蹤什麼，以及為何將它們合併會是一種範疇錯誤。"
slug: "/zh-tw/docs/architecture-types/orthogonality"
locale: "zh-tw"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# 三個正交軸線 — 權能、屬性、上下文 {#three-orthogonal-axes-capability-property-context}

對 Verum 常見的一種誤解是：*「權能（capabilities）、計算屬性（properties）與上下文系統（context system）都在描述函式做什麼 — 它們肯定是同一件事的三種語法吧？」*
並非如此。這三者是**正交的**：各自追蹤不同的面向、在不同的階段執行、付出不同的執行成本，也因為不同的原因而失敗。
將它們混為一談是一種範疇錯誤，會使程式碼庫以隱晦的方式陷入規格不足的境地。

本頁透過範例說明為何 Verum 將這三者保持區分、它們如何協作，以及每一者各自能攔截哪些其他兩者無法捕捉的臭蟲。

## 1. 三個軸線 — 一覽 {#1-the-three-axes-at-a-glance}

| 軸線 | 所在位置 | 追蹤內容 | 階段 | 成本 | 失敗模式 |
|------|----------|----------|------|------|----------|
| **權能（Capability）** | `@arch_module(exposes: [...], requires: [...])` | Cog *被允許*做什麼 | 編譯期架構階段 | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — 主體行使了超出其明確 `requires` 約束的權能 |
| **計算屬性（Property）** | 函式型別上攜帶的 `PropertySet`（`pure fn` 檢查） | 函式*主體*實際上做什麼 | 編譯期函式型別階段 | 0 ns | `E503` — `pure fn` 呼叫了 `IO`、`Async`、`Mutates`、`FFI` 或 `Spawns` 操作 |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 執行期*現在*必須注入哪些提供者 | 編譯期 DI 簽章；執行期查表 | ~5–30 ns | `E600` / `E613` — 呼叫端缺少 `provide` 或 `using [...]` 中有未宣告的上下文 |

三個軸線、三個階段、三種失敗表面 — 之所以如此選擇，是因為它們對應到審查者對一個函式提出的三個不同的*工程問題*：

- *「這在系統的這個部分是被允許的嗎？」* — 權能（Capability）。
- *「這個函式實際上計算了什麼？」* — 計算屬性（Property）。
- *「這個函式在呼叫當下需要什麼？」* — 上下文（Context）。

單一機制無法同時回答這三個問題，而不在其中至少兩個面向喪失精確度。

## 2. 正交性的展示 {#2-the-orthogonality-demonstrated}

考慮四個函式，各自帶有三條軸線的不同組合：

### 2.1 純算術 — 三者皆無 {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **權能（Capability）：** 無 — 純粹計算。
- **計算屬性（Property）：** `{Pure}` — 無 I/O、非同步、變異或外部讀寫。
- **上下文（Context）：** 無 — 不需要任何提供者。

最簡單的函式。三條軸線皆為零。型別檢查器會分別確認每一項；其中任何一項都不會隱含其他兩項。

### 2.2 日誌記錄 — 屬性 + 上下文，cog 層級權能 {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **權能（Capability）：** 當 *cog* 釘選其架構權能表面時，會在 `requires` 中宣告 `Capability.Read(ResourceTag.Logger)`（或於 `@arch_module(...)` 內拼寫為 `Capability.Custom("logger")` 的標準自訂權能，對應 `core.architecture.types.Capability` 中的 Verum 變體 `Capability.CustomCapability("logger")`）。函式本身並不引入新的架構宣告。
- **計算屬性（Property）：** `{IO}` — 主體透過 `Logger` 執行 I/O。
- **上下文（Context）：** `using [Logger]` — 執行期必須注入一個 `Logger` 提供者。

一個*使用*上下文的函式會帶有執行期 DI 需求，同時 cog 會另外釘選架構權能。具有計算屬性的函式並不一定需要上下文（例如，由直接檔案操作所引發、且不具任何上下文提供者的 `{IO}`）。

### 2.3 直接寫檔 — 權能 + 屬性，無上下文 {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **權能（Capability）：** Cog 的架構釘選計入了 `Capability.Write(ResourceTag.File("/tmp/dump"))`。
- **計算屬性（Property）：** `{IO, Fallible}` — 主體執行可能會失敗的檔案 I/O。
- **上下文（Context）：** 無 — `write_bytes` 是 `core.io.file` 中的自由函式，而非從 `using [...]` 取得的提供者。

在此，權能與屬性同步出現，而上下文則沒有。該函式透過無狀態程式庫層存取檔案；執行期上下文串列為空。

### 2.4 完整三元組 — gRPC 外連 + DI + 屬性 {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **權能（Capability）：** Cog 釘選了 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`（用於外連 gRPC）、`Capability.Read(ResourceTag.Logger)` 以及 `@arch_module(...)` 中的 `Capability.Custom("tracing")`（在 Verum 的 `Capability` 列舉中表示為 `Capability.CustomCapability("tracing")`，並登錄於 `core.architecture.capability_ontology`）。
- **計算屬性（Property）：** `{Async, Fallible, IO}`。
- **上下文（Context）：** `using [FraudClient, Logger, Tracer]`。

三條軸線皆為非平凡。每一條都會捕捉到不同類別的臭蟲：

- *權能*捕捉：cog 的 `requires` 釘選未允許外連 gRPC，但主體卻行使了它 — `ATS-V-AP-001`。
- *計算屬性*捕捉：`pure fn` 呼叫了 `fetch_score` — 計算屬性錯誤（`E503`）。
- *上下文*捕捉：呼叫端未 `provide` 一個 `FraudClient` — 上下文檢查錯誤（`E600`）。

移除任何一條軸線，都會讓其中一類臭蟲悄悄溜過。

## 3. 為何不將它們統一？ {#3-why-not-unify-them}

一個很自然的設計直覺是：「這看起來很冗餘；我們把這三者合併成單一機制吧」。反對這樣做的理由如下：

### 3.1 不同的抽象層級 {#3-1-different-abstraction-levels}

- **權能**存在於 *cog* 層級 — 關於編譯單元的靜態架構事實。
- **計算屬性**存在於*函式*層級 — 關於特定函式主體與被呼叫端的靜態事實。
- **上下文**存在於*呼叫*層級 — 每次呼叫透過 `provide` 作用域解析的動態相依性。

每一者在不同的作用域都具有意義。在其中任一作用域使用單一軸線，都會在其他作用域遺失資訊。

### 3.2 不同的受眾 {#3-2-different-audiences}

- 權能面向**架構師／稽核人員**：「這個 cog 可以做什麼？」
- 計算屬性面向**呼叫端**：「呼叫此函式時我應該預期什麼？」
- 上下文面向**執行期／維運人員**：「我必須接上哪些提供者？」

統一的機制會迫使每個受眾從針對其他人的資訊中篩選所需內容。

### 3.3 不同的成本結構 {#3-3-different-cost-profiles}

- 權能與計算屬性檢查皆為純編譯期進行；零成本。
- 上下文解析發生於執行期 — 每次呼叫查尋提供者約耗費 5–30 ns。

將上下文提升至架構層級（權能）會喪失其動態分派；將權能降級至執行期則會喪失編譯期強制執行力。成本的不對稱迫使兩者必須分離。

### 3.4 不同的失敗復原方式 {#3-4-different-failure-recoveries}

- 權能失敗是*架構*缺陷 — cog 的實際呼叫超出了其宣告的 `requires` 釘選。
- 計算屬性不符是*函式合約*錯誤 — `pure fn` 違反了其純粹性邊界。
- 上下文解析失敗是*接線（wiring）*錯誤 — 外圍作用域未 `provide` 所需的相依性。

每種錯誤類別都需要不同的補救紀律。

## 4. 它們如何協作 — 蘊含鏈 {#4-how-they-cooperate-the-implication-chain}

這三條軸線在失敗時彼此獨立，但在充分性上互相關聯：

```text
context     →  capability   :  using [Database] 促使在 requires 中釘選 Read(Database)
property    →  capability   :  主體的 {IO} / Reads(Network) / Writes(FileSystem) 反映 cog 的 I/O
capability  ↛  property     :  宣告某項權能並不意味著每個函式主體都會使用它
property    ↛  context      :  主體的 {IO} 並不意味著需要由上下文驅動的 DI
```

編譯器現今如何檢查邊界：

- 基於列的權能推論（`phase_ats_v` 與 `verum arch query`）會從函式主體中已識別的原語呼叫提取權能原子，將它們遞移地傳播至已解析的呼叫與協定 `@max_shape` 邊界，並依據作者撰寫的 `@arch_module(requires: [...])` 釘選進行判定。
- `exposes` 獨立宣告在組合期間提供給同儕 cog 的表面介面（`B.requires ⊆ A.exposes`）；它不會放寬主體被允許行使的範圍。
- 當推論出的表面介面處於封閉狀態時，過度宣告會另行以 `dead_rights` 呈現；而相對於明確 `requires` 釘選的宣告不足，則是 `AP-001` 權限升級錯誤。

## 5. 編譯期／執行期切分 {#5-the-compile-time-runtime-split}

編譯期工作以循序階段進行：

```text
   ┌─────────────────────────────────────┐
   │  第 1 階段：值型別檢查                │
   │  (Hindley-Milner + 精化型別)         │
   │                                     │
   │  → 檢查計算屬性                      │
   │  → 檢查上下文簽章 (E6xx)             │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  第 2 階段：ATS-V 架構檢查            │
   │  (phase_ats_v: Shape + 列推論)       │
   │                                     │
   │  → 檢查權能紀律                      │
   │  → 檢查邊界與生命週期釘選             │
   │  → 檢查證明誠實輸入                  │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  第 3 階段：反模式目錄                │
   │  (46 項 RFC 編碼檢查)                │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

值型別檢查與 ATS-V 架構檢查是彼此獨立的層級；46 項模式目錄會取用剖析後的 `Shape`、推論出的權能表面、跨 cog 登錄表與證明誠實輸入。

在執行期，*唯有*上下文系統的 DI 會持續存在。權能與計算屬性皆會被抹除；它們僅存在於編譯期。

## 6. 具體的診斷表面 {#6-concrete-diagnostic-surfaces}

每條軸線都有各自具備穩定錯誤代碼的診斷家族：

### 6.1 權能診斷 — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 計算屬性診斷 — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 上下文診斷 — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

請參閱[詞彙表](/zh-tw/docs/reference/glossary)與[反模式概觀](./anti-patterns/overview.md)以取得標準術語與 `ATS-V-AP-NNN` 登錄表。

## 7. 實作範例 — 同一段程式碼，三種視角 {#7-worked-example-the-same-code-three-perspectives}

從每條軸線檢視單一函式：

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

從每個角度看同一個函式：

| 角度 | 它告訴我們什麼 |
|------|----------------|
| **架構師**（權能軸） | 此 cog 的 `requires` 釘選允許外連 gRPC、讀取 `users` 資料庫、記錄日誌以及讀取 `fraud` 組態；其 `exposes` 表面向同儕提供資料庫讀取能力。 |
| **呼叫端**（計算屬性軸） | 此函式帶有 `{Async, Fallible, IO}` — 它會暫停（suspend）、可能回傳 `Err`，並執行 I/O。 |
| **維運人員**（上下文軸） | 在執行期，呼叫端必須 `provide` 一個 `FraudClient`、一個 `Logger` 與一個 `Config` 提供者。 |

三個受眾、三個獨立的規格，全部由同一段程式碼承載。三者之中沒有任何一項能在不遺失資訊的情況下從其他兩項推導出來。

## 8. 應用正交性 — 選擇正確的軸線 {#8-the-orthogonality-applied-choosing-the-right-axis}

給程式碼審查者的指引：

- *「這個 cog 絕不應該寫入磁碟。」* → **權能（Capability）**約束。透過 `@arch_module(requires: [...])` 表達，並仰賴 `AP-001`（以及 `verum arch query`）來強制執行。
- *「這個函式不得執行 I/O 或變異呼叫端狀態。」* → **計算屬性（Property）**約束。將函式標記為 `pure fn`，讓編譯器拒絕 `IO`、`Async`、`Mutates`、`ReadsExternal`、`WritesExternal`、`FFI` 與 `Spawns`。
- *「這個呼叫現在就需要一個日誌記錄器。」* → **上下文（Context）**約束。在函式上透過 `using [Logger]` 表達。

選擇符合粒度層級的軸線。權能約束套用於 cog 中的*所有*程式碼；計算屬性約束套用於*單一*函式；上下文約束套用於*單次*呼叫。

## 9. 釐清常見困惑 {#9-common-confusions-resolved}

### 「`using [Logger]` 不就已經是一種權能了嗎？」 {#isn-t-using-logger-already-a-capability}

不是。`using [Logger]` 是一種*執行期 DI 繫結* — 呼叫端必須透過 `provide` 提供一個 `Logger` 提供者。對應的架構權能則是 `Capability.Read(ResourceTag.Logger)`（或 `@arch_module(...)` 中拼寫為 `Capability.Custom("logger")`、在 `core.architecture.types.Capability` 中表示為 `Capability.CustomCapability("logger")` 的項目），它是 `@arch_module(...)` 中的編譯期架構許可。兩者位於不同的層級，回答不同的問題。

### 「這不就是代數效應（algebraic effects）嗎？」 {#aren-t-algebraic-effects-exactly-this}

Verum **沒有**代數效應。計算屬性系統在編譯期以零處理常式機制追蹤 `PropertySet`（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`、`Allocates`、`Deallocates`、`ReadsExternal`、`WritesExternal`、`FFI`、`Spawns`，加上帶有資源標籤的 `Reads` / `Writes` / `SpawnsKind`）。上下文系統則是具有靜態需求檢查的相依性注入，而非代數效應處理常式。將計算屬性稱為「代數效應」會同時誤述這兩種機制。

### 「為何不把權能放在函式上，而是放在 cog 上？」 {#why-not-put-capabilities-on-functions-instead-of-cogs}

每個函式的權能列確實作為*推論出的*檢視而存在（`verum arch query` 會輸出每個函式的 `functions[].atoms` 與 `open_over` 列變數，而協定介面縫隙會透過 `@max_shape(...)` 約束實作）。主要的*已宣告*權能釘選位於 cog 層級，因為架構審查是以 cog 為粒度的 — 稽核人員檢視模組與組合縫隙，而非在每個私有輔助函式上維護重複的標註。

## 10. 交叉參考 {#10-cross-references}

- [權能原語](./primitives/capability.md) — 架構許可型別。
- [函式 — 純粹性與計算屬性](../language/functions.md#purity-and-computational-properties) — 函式層級的 `pure fn` 與 `PropertySet` 檢查。
- [上下文系統](../language/context-system.md) — 執行期 DI 機制（`context`、`provide`、`using`）。
- [ATS-V-2 推論優先架構](./ats-v2-direction.md) — 基於列的權能推論與 `verum arch query`。
- [反模式 AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001)。
- [反模式 AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) — 跨越組合鏈的多跳權能升級。
- [驗證 → 健全性閘門](../verification/soundness-gates.md) — 跨版本的稽核層級驗證閘門。
