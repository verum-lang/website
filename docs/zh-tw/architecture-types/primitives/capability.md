---
sidebar_position: 2
title: "Capability — 一等可能性"
description: "Capability 原語：每項架構權限皆為一個值，在組合過程中守恆，且與上下文系統正交。"
slug: "/zh-tw/docs/architecture-types/primitives/capability"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — 一等可能性 {#capability-first-class-possibility}

**權能（capability）** 是一種一等的架構權限：一個型別為 `Capability`
的值，經由顯式宣告、在 cog 組合過程中保持守恆，並於編譯時期進行檢查。權能回答的是
*「這個 cog 可以做什麼？」* — 而非*「執行時期必須接入哪些提供者（provider）」*
（那是[上下文系統](../../language/context-system.md)的職責），也不是
*「函式主體帶有什麼樣的計算屬性」*（那是[計算屬性](../../language/functions.md#purity-and-computational-properties)的職責）。

這三個軸向的正交性已記錄於[三個正交軸向](../orthogonality.md)。本頁將聚焦於 Capability 原語本身。

## 1. Capability 型別 {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

這九個變體涵蓋了完整的架構權限面向。每個變體都攜帶足夠的承載資訊（payload），讓稽核人員能夠區分同一種類下的兩個不同權能 — 例如 `Read(File("./config"))` 與 `Read(File("./users"))` 是彼此區別的。

支援的變體型別描述了每項權能的*目標（targets）*：

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (程式庫名稱, 符號)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // 截止期限長度（毫秒）

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix 紀元秒數
    | AfterDuration(Int)     // 持續時間（毫秒）
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 個 `NetProtocol` 變體涵蓋了 ATS-V 在架構層追蹤的標準傳輸協定集合。HTTP 家族將 `Http`（HTTP/1.x）與 `Http2`、`Http3` 區分開來，是因為針對部署組態的稽核檢查各自不同 — `Http2` 涉及 Rapid-Reset CVE-2023-44487 攻擊面、`Http3` 引入了 QUIC 傳輸層考量，而 `Http`（1.x）則有其自身的運作特性。`WebSocket`、`Mqtt` 與 `Amqp` 變體涵蓋了雙向訊息佇列風格的協定，其方向語意通常為 `Bidirectional`。

## 2. 兩個欄位 — `exposes` 與 `requires` {#2-the-two-slots-exposes-vs-requires}

一個 cog 的 `Shape` 攜帶兩個各自獨立撰寫的約束條件：

- **`requires`** 限制該元件所需的權能。編譯器會將推論出的函式主體使用情況與此約束進行比對。若出現未在顯式需求中列出的已辨識使用行為，將觸發 `AP-001 CapabilityEscalation`。
- **`exposes`** 描述提供給其他元件進行組合的權能。它不會賦予函式主體額外的權限，且單憑主體使用情況推論並不會驗證此對外提供的表面。

省略欄位表示對該表面不施加約束。顯式提供空串列則會將其約束為空。像是 `foundation` 或 `lifecycle` 等中繼資料並不隱含 `requires: []`。權能宣告不會安裝執行時期的上下文提供者；那是[上下文系統](../../language/context-system.md)中 `provide` 與 `using` 的職責。

## 3. 跨組合的權能守恆 {#3-capability-conservation-across-composition}

結構化組合檢查會將消費者的需求與提供者所暴露的權能進行比對。這檢查的是所提供的架構值；它本身並不證明實作確實交付了這些權能、執行時期提供者已安裝，或替換元件能保留行為與資源所有權。

編譯器的權能推論會另外透過已解析的呼叫傳播事實。將輔助函式設為私有並不會移除它所需的權能。未解析的呼叫與開放列（open rows）在查詢中仍保持可見，且無法從不完整的圖中推論出其不存在。健全的實作對應性宣稱還需要針對所選程式碼、組態與邊界合約的證據。

## 4. 便利建構函式 {#4-ergonomic-constructors}

在以程式化方式建構 `Capability`、`Boundary` 或 `ModuleShape` 值的 Verum 程式碼中（例如 Verum 端的稽核輔助函式、測試夾具或形狀建構器），反覆撰寫 `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` 會顯得冗長。標準程式庫在 [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 中提供了十三個**便利權能建構器（ergonomic capability builders）**與兩個 **`ExpirationPolicy` 建構器**，可直接回傳標準 `Capability` 變體。

:::note{title="屬性語法與程式庫建構器"}
在 `@arch_module(requires: [...], exposes: [...])` 屬性中，核心剖析器（`verum_kernel::arch_parse::parse_capability`）會直接從 AST 剖析**標準 `Capability.<Variant>(...)` 建構式形式**。請在 `@arch_module(...)` 註記內使用標準建構式，並在程式庫層級建構 `Capability` 值的 Verum 程式碼中使用 `capability_*` 函式。
:::

### 4.1 網路權能建構器 {#4-1-network-capability-builders}

| 建構器 | 等價標準形式 | 用途 |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 入站（舊版用戶端） |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 入站（瀏覽器與現代 CLI） |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 入站（QUIC） |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | 出站 HTTP（任何版本，抽象） |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC 伺服器 |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket 伺服器 |

### 4.2 持久化權能建構器 {#4-2-persistence-capability-builders}

| 建構器 | 等價標準形式 | 用途 |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL 連線（例如 `"postgres"`、`"mysql/main"`） |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | 檔案系統 / 物件儲存 URI（例如 `"s3://bucket/prefix/"`） |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams 主題 |

### 4.3 生成權能建構器 {#4-3-spawn-capability-builders}

| 建構器 | 等價標準形式 | 用途 |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | 結構化並行生成（標準預設值） |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | 由維運人員控制關閉的長期執行背景程式 |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | 具明確截止期限的工作執行者 |

### 4.4 時限權能建構器 {#4-4-time-bound-capability-builders}

| 建構器 | 等價標準形式 | 用途 |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | 在具型別持續時間後到期的權能（工作階段、簽章 URL 租約） |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | 直接搭配 `Capability.TimeBound(...)` 使用的底層 `ExpirationPolicy` 形式 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 用於絕對截止時間的底層 `ExpirationPolicy` 形式 |

### 4.5 屬性宣告與程式庫建構 {#4-5-attribute-declaration-vs-library-construction}

在 `@arch_module(...)` 中使用**標準**變體建構式的模組宣告（由 `arch_parse` 直接剖析）：

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

使用來自 `core.architecture.types` 的便利建構器在 **Verum 程式庫程式碼**中建構完全相同的權能串列：

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

兩者皆產生完全相同的標準 `Capability` 變體值。跨端釘選套件（[cross-side-pin](../cross-side-pin.md)，透過 `pin_capability_variants_aligned`）會於 `core/architecture/types.vr` 與 `verum_kernel` 之間釘選這九個 `Capability` 變體、`capability_tag` 與 `CapabilitySchema`；而十三個 `capability_*` 與兩個 `expiration_*` 輔助建構器則是直接建構於這些變體之上的純 Verum 便利建構式。

### 4.6 何時應直接使用標準變體 {#4-6-when-to-use-canonical-variants-directly}

有三種情況必須或適合使用標準建構式：

1. **`@arch_module(...)` 屬性**：核心屬性剖析器會直接比對標準 `Capability.<Variant>(...)` 建構式形式。
2. **模式比對**：走訪 `exposes` 或 `requires` 的稽核消費者會針對 `Capability.Read(...)`、`Capability.Network(...)` 等進行比對。
3. **罕見形狀**：`Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)` 沒有對應的建構器 — 標準建構式涵蓋了完整的 `NetProtocol × NetDirection` 空間。

## 5. 基於列的權能推論 {#5-row-based-capability-inference}

編譯器透過基於列的遞移分析（`verum_kernel::arch_capability_inference` 與 `phase_ats_v`）從函式主體推論所需權能：

- 直接呼叫已註冊於 `canonical_ontology()` 中的路徑（例如 `core.io.fs.read_file`、`core.net.tcp.connect`、`core.shell.exec`、`core.security.random.bytes`、`core.io.fs.fsync`）會產生 `computed` 權能原子（capability atoms）。
- 呼叫邊會跨本機輔助函式（包含互遞迴強連通分量 SCC）以及工作階段中先前已編譯的模組遞移地傳播摘要。
- 透過協定參數進行的呼叫會將該協定的 `@max_shape(...)` 上界貢獻為一項 `cited` 事實；未解析的被呼叫端與開放回呼列（open callback rows）會被明確揭露，而非加以猜測。

當模組撰寫了 `@arch_module(requires: [...])` 時，任何超出該釘選範圍的推論權能皆會觸發 `ATS-V-AP-001 CapabilityEscalation`。您可以直接透過以下命令檢視推論出的表面、撰寫的釘選、權限提升、無效權限（dead rights）與未解析的呼叫：

```bash
verum arch query --at src/avatar_store.vr --json
```

完整的查詢合約請參閱 [ATS-V-2 推論優先架構](../ats-v2-direction.md#what-ships-today)。

## 6. `consumes` 欄位 {#6-the-consumes-field}

在 `ModuleShape` 上緊鄰 `exposes` 與 `requires` 的是 `consumes: List<Text>`，用於宣告由該 cog 消耗的有界資源（例如熵或運算預算）：

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

`requires` 列出該 cog 主體被允許使用的權能，而 `consumes` 則追蹤明確的消耗項目。為防止自由格式的字串注入下游會計帳目（`AT-5` 閉包 `kernel_arch_consumes_format_check`），每個項目都必須符合標準文法：

```text
<resource_kind>/<positive_int> <unit>
```

其中 `<unit>` 為 `{bytes, ops, ms, ns}` 之一。格式錯誤的項目將以 `Error` 嚴重度觸發 [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)。

| 範例項目 | 意義 |
|---------------|---------|
| `"randomness/16384 bytes"` | 16 384 位元組的密碼學隨機性 |
| `"compute/1000000 ops"` | 1 000 000 次有界運算操作 |
| `"deadline/50 ms"` | 50 毫秒的截止期限預算 |
| `"timer/500 ns"` | 500 奈秒的計時器預算 |

## 7. 權能 — 屬性 — 上下文：三者之正交性 {#7-capability-property-context-the-orthogonality}

一個常見的誤解是：「權能與副作用是一樣的東西，只是寫在架構層級而已」。事實並非如此。這三個概念彼此*正交*，並扮演不同的角色。

| 軸向 | 所在位置 | 檢查時機 | 成本 |
|------|----------------|-------------------|------|
| **權能（Capability）** | `@arch_module(requires: [...], exposes: [...])` | 編譯時期架構檢查 | 0 ns |
| **屬性（Property）** | `fn f(...) -> T {...}` 攜帶 `PropertySet`（`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …） | 編譯時期函式型別檢查 | 0 ns |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 編譯時期相依注入簽章、執行時期查詢 | ~5–30 ns 查詢 |

一個函式可以同時：

- 屬於一個其 `requires` 允許 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` 的 cog。
- 攜帶計算屬性 `{Async, Fallible, IO}`（它的主體實際上執行可能失敗的非同步 I/O）。
- 要求上下文 `using [Logger, MetricsSink]`（執行時期必須提供這些提供者）。

三個軸向各自涵蓋不同的面向：

- 主體在 cog 撰寫的 `requires` 釘選之外執行網路 I/O 的函式，會觸發 `ATS-V-AP-001 CapabilityEscalation`。
- 主體執行 I/O 的 `pure fn`，屬於計算屬性錯誤（`E503`，由型別檢查捕獲，而非 ATS-V）。
- 函式帶有 `using [Logger]` 而其呼叫端未 `provide` `Logger`，屬於上下文解析錯誤（`E600`，由上下文系統捕獲，而非 ATS-V）。

完整討論請參閱[三個正交軸向](../orthogonality.md)。

## 8. 次結構數量 {#8-substructural-quantity}

權能的多重性（multiplicity）— 一個繫結是被抹除、恰好使用一次，還是可自由使用 — *並未*在 `Capability` 變體內部表達。Verum 透過 `@quantity(0 | 1 | omega)` 在繫結上實施定量型別理論（Quantitative Type Theory, QTT）紀律：

| 數量 | 意義 |
|----------|---------|
| `0` | 已抹除 — 僅限編譯時期／證明用的繫結，執行時期零次使用 |
| `1` | 線性 — 繫結必須恰好使用一次 |
| `omega` | 無限制 — 繫結可自由使用（預設值） |

權能*繫結*會繼承其繫結位置（binding site）的數量紀律。線性權能 — 僅可執行恰好一次的權能 — 是在 `@quantity(1)` 下進行繫結（違規行為對應至 `verum_kernel::arch_anti_pattern` 中的 `AP-002 CapabilityLeak` 與 `AP-016 CapabilityDuplication`，目前透過核心測試／探針進行驗證，尚未接線至 `PhaseInputs` 或 `verum audit --arch-corpus`）。`Capability` *型別*本身保持精簡（九個變體），並將多重性委派給既有的次結構表面。

## 9. 權能與上下文系統 — 銜接兩者 {#9-capability-and-the-context-system-bridging-the-two}

上下文系統（`using [Database, Logger]`）是 Verum 的執行時期相依注入（DI）機制；權能原語則是 Verum 的編譯時期架構機制。兩者以不對稱的方式協同運作：

```text
context    →  capability  : using [Database, Logger] 促使將這些資源釘選於 requires 中
capability ↛  context     : 宣告權能並不會安裝或隱含執行時期提供者
```

當一個 cog 的函式仰賴 `Database` 與 `Logger` 時，會在 `@arch_module(requires: [...])` 中記錄對應的架構釘選 — 例如 `Capability.Read(ResourceTag.Database("main"))` 與 `Capability.Read(ResourceTag.Logger)` — 而呼叫端則以 `provide` 供給執行時期實作。權能宣告永遠不會合成執行時期提供者，且執行時期的 `provide` 區塊永遠不會放寬 cog 所撰寫的 `@arch_module(requires: [...])` 釘選。

## 10. 自訂權能 {#10-custom-capabilities}

當程式碼庫需要超越八個內建變體的權能標籤時，會在 Verum 端使用 `Capability.CustomCapability(Text)`（並在 `@arch_module(...)` 內部使用 `Capability.Custom("tag")`）。

為封堵攻擊向量 `AT-1`（`core.architecture.anti_patterns` 中的 `kernel_arch_capability_ontology_check`），自訂權能標籤**並非**未經驗證的任意字串：在 `@arch_module(...)` 宣告中使用的每個自訂標籤都必須註冊於標準權能本體論（`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`）或語料庫擴充的登錄檔中。七個基準已註冊的自訂標籤為：

- `"logger"`、`"metrics"`、`"tracing"`（可觀測性）
- `"config_read"`、`"config_admin"`（組態；`config_admin` 設定了 `transfers_privilege: true`）
- `"supervisor_spawn"`（結構化並行監督）
- `"kernel_intrinsic"`（核心卸載叫用；`transfers_privilege: true`）

未註冊的自訂標籤會在 ATS-V 階段遭到拒絕，而不會作為未經檢查的特權靜默通過。

## 11. 實作範例 — 權能流向 {#11-worked-example-capability-flow}

考慮一個三層 cog 堆疊：

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP 邊界)             (頭像邏輯)                (S3 網路呼叫)
```

其架構形狀如下：

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 注意：不對外暴露 Network — 將 s3_client 封裝於內部
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

架構檢查所確認的事項：

1. `storage.s3_client` 在 `requires` 中釘選了出站 TCP，並在 `exposes` 中提供該權能。
2. `app.avatar_store` 與 `storage.s3_client` 組合（後者的 `exposes` 滿足出站 TCP 需求），並且僅向上游呼叫端暴露資料庫讀寫權能，而不重新暴露 `Network`。
3. `app.web_handler` 與 `app.avatar_store` 組合（後者的 `exposes` 滿足 `web_handler` 的資料庫需求），並對外暴露入站 HTTP。

稽核人員閱讀這三個 Shape 即可看見跨堆疊的預期權能封裝；`verum arch query` 則會針對每個 cog 所撰寫的 `requires` 釘選驗證其主體。

## 12. 權能與安全性邊界 {#12-capability-and-security-boundaries}

ATS-V 權能是一種*架構*紀律，而非沙箱（sandbox）。它們告訴稽核人員*程式被允許做什麼*；單靠它們本身無法阻止惡意 cog 觸及系統呼叫層。有關執行時期沙箱化，請參閱 [security/regions](../../stdlib/security/regions.md) 與 [security/labels](../../stdlib/security/labels.md)，它們在相同的權能詞彙表下實作了執行時期的標籤流控制（label-flow control）。

架構權能與執行時期區域（regions）會協同運作：一個宣告了 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` 的 cog 若在執行時期被剝奪網路存取權限的區域內執行，其在架構上是良好型別的（well-typed），但*將會*觸發執行時期檢查失敗。這兩層是各自獨立的品質閘道。

## 13. 交叉參考 {#13-cross-references}

- [三個正交軸向](../orthogonality.md) — 權能／屬性／上下文。
- [Boundary](./boundary.md) — 跨越 cog 邊界的內容。
- [Shape](./shape.md) — 彙總承載者。
- [ATS-V-2 推論優先架構](../ats-v2-direction.md) — 基於列的權能推論與 `verum arch query`。
- [反模式 AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [上下文系統](../../language/context-system.md) — 將相依性暴露為提供者的執行時期 DI 機制。
- [函式 — 純粹性與計算屬性](../../language/functions.md#purity-and-computational-properties) — 函式層級的計算屬性系統。
- [安全性權能](../../stdlib/security/capabilities.md) — 執行時期標籤流強制執行機制。
