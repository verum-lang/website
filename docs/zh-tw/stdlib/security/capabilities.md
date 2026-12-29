---
sidebar_position: 14
title: "capabilities — 權限閘控與邊界"
description: "透過 core.security.permission 進行執行時期權限閘控、值層級權能限制、編譯器分類註解的限制，以及與執行時期分類標籤的區別。"
status: partial
status_detail: "Ring 5（領域層）。core-tests/security/permission 已在直譯器下通過；值層級權能限制與編譯器分類註解分別作為獨立機制運作，且原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/zh-tw/docs/stdlib/security/capabilities"
---

# 權能、權限閘控與分類邊界 {#capabilities-permission-gating-and-classification-boundaries}

**Ring 5（`domain`）— `core.security.permission` 執行時期閘控與語言層級權能邊界**

Verum 將安全性審查中常被混淆的四種機制明確區分開來。了解每種機制實際強制執行的邊界，能避免錯誤依賴未受支援的註解：

| 機制 | 模組 / 語法 | 實際作用 |
|---|---|---|
| **執行時期權限路由器** | `core.security.permission` | 透過主機／直譯器 `PermissionRouter` 路由明確的執行時期權限檢查 `(PermissionScope, target_id)`，並具備快取決策與遙測計數器 |
| **值層級權能限制** | `T with [Read, Write]` | 在型別層級縮減允許對值執行的操作（絕不授予新的權限） |
| **執行時期分類標籤** | `core.security.labels` | 攜帶執行時期 `Label` 值與明確的 `flows_to` / `join` 比較 |
| **編譯器分類註解** | `@classification`、`@declassify` | 在較高的 `mls_level` 下進行靜態宣告與上下文邊界檢查；與執行時期標籤各自獨立 |

:::warning{title="沒有 core.security.capabilities 模組或 @cap(...) 合約"}
`core.security.capabilities` **並非**標準程式庫模組，且 `@cap(...)` 也**不是**內建授權屬性。未識別的屬性可能會在發出警告的情況下通過編譯，而不強制執行任何策略。請查閱[屬性登錄表](/zh-tw/docs/reference/attribute-registry)確認受識別的屬性，並使用 `core.security.permission` 進行執行時期權限檢查。
:::

---

## `core.security.permission` — 執行時期權限路由器 {#core-security-permission-runtime-permission-router}

`core.security.permission` 公開連接至執行時期 `PermissionRouter` 的標準程式庫橋接介面。受閘控的系統操作——原始系統呼叫、檔案系統存取、網路繫結／連線、行程控制、原始記憶體操作、密碼學主機 RNG／HSM 呼叫與特權時鐘——在執行前會先將 `(scope, target_id)` 配對送經此路由器。`Deny` 決策會將該操作短路為結構化的 `PermissionDenied` 錯誤。

### 快速入門 — 閘控檔案系統與網路操作 {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

將具體操作包裝在回傳 `Result` 的輔助函式後方：

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

範圍（scope）將目標識別碼命名空間分區，使一個命名空間中的決策不會別名化或汙染另一個命名空間（例如 `(PermissionScope.Syscall, 99)` 與 `(PermissionScope.FileSystem, 99)` 會佔用不同的快取鍵）。

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| 變體 | 線路標籤 | 典型 `target_id` 慣例 |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | 平台系統呼叫編號 |
| `PermissionScope.FileSystem` | `1_u32` | 已解析路徑的穩定雜湊（`stable_path_id`） |
| `PermissionScope.Network` | `2_u32` | `"host:port"` 的穩定雜湊（`stable_address_id`） |
| `PermissionScope.Process` | `3_u32` | 行程 / 訊號操作種類 |
| `PermissionScope.Memory` | `4_u32` | 原始記憶體區域種類或大小分類 |
| `PermissionScope.Cryptography` | `5_u32` | 密碼學演算法或主機 RNG / HSM 標籤 |
| `PermissionScope.Time` | `6_u32` | 特權時鐘識別碼（例如 `clock_settime`） |

`PermissionScope` 上的方法：

- `name(self) -> Text` — 回傳穩定的變體名稱（`"Syscall"`、`"FileSystem"` …）。
- `to_wire_tag(self) -> UInt32` — 將範圍對應至其 `0..=6` 線路標籤。
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — 反向對應；對未識別的標籤回傳 `Maybe.None`。

### `PermissionDecision` 與 `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` 將其 `scope`、`target_id` 與 `policy` 欄位維持為私有；呼叫端可透過 `.message(self) -> Text` 格式化拒絕訊息。

| 型別 | 方法 | 簽章 | 行為 |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `Allow` 時為 `true`，`Deny` 時為 `false` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `Deny` 時為 `true`，`Allow` 時為 `false` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | 建構 `policy: Maybe.None` 的拒絕錯誤 |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | 建構歸因於具名原則規則的拒絕錯誤 |
| `PermissionDenied` | `message` | `fn(self) -> Text` | 格式化為 `"permission denied: <Scope>(<target_id>)"`，若存在規則歸因則一併附加 |

### 路由檢查與目標 ID 輔助函式 {#routing-checks-and-target-id-helpers}

| 函式 | 簽章 | 用途 |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | 慣用的相容於 `?` 之權限閘門 |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | 具型別的 `Allow` / `Deny` 結果，無須建構 `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | 不需要錯誤上下文時的布林快速檢查 |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | 低階 `@intrinsic("permission_check_wire")`，回傳 `0_u32`（Allow）或 `1_u32`（Deny） |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | 路徑字串的決定性非密碼學 FNV-1a 64 位元雜湊 |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | `"host:port"` 的無配置 FNV-1a 64 位元雜湊 |

### 路由器可觀測性 — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` 在不進行配置的情況下從路由器讀取五個執行時期計數器，讓測試與正式環境稽核得以驗證快取行為，並確認主機原則是否確實被觸發。

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 基點（basis points）
    stats.observed_active_policy()
}
```

`PermissionStats` 將其五個計數器欄位維持為私有；外部呼叫端可透過 `cache_hits()`、`cache_hit_rate_bps()`、`observed_active_policy()` 或底層 `permission_stats_read_wire(0..=4)` 進行檢視：

| 項目 | 簽章 | 備註 |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | 將五個路由器計數器（`total`、`last_entry_hits`、`map_hits`、`policy_invocations`、`denials`）擷取快照至不透明的 `PermissionStats` |
| `permission_clear_stats` | `fn()` | 將全部五個計數器重設為零，同時保留 `(scope, target_id)` 決策快取 |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | 回傳 `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | 以基點（basis points）表示的快取命中率（`0..=10000`；當 `total == 0` 時回傳 `0`） |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | 當 `policy_invocations > 0` 或 `denials > 0` 時為 `true` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | 低階 `@intrinsic` 計數器選擇器（`0..=4`；超出範圍回傳 `0`）與重設 |

### 語意與注意事項 {#semantics-and-pitfalls}

- **預設路由器為全部允許（allow-all）。** 除非嵌入端或主機執行期安裝了明確的原則，否則 `check_permission` 會回傳 `Result.Ok(())`。切勿在未設定主機原則的情況下假設 `check_permission` 會拒絕操作。
- **熱路徑快取。** 對同一個 `(scope, target_id)` 重複進行檢查會命中單項目快速快取或後備對映表。呼叫 `permission_clear_stats()` 僅會重設計數器；已快取的決策仍維持有效。
- **非密碼學目標雜湊。** `stable_path_id` 與 `stable_address_id` 使用 64 位元 FNV-1a 作為快速的決定性快取鍵。請在雜湊前先正規化路徑（解析 `.`、`..` 與符號連結），使等價路徑對應至相同的 `target_id`。

---

## 值層級的權能限制 {#capability-restrictions-on-values}

語言本身提供了一種獨立的權能限制型別形式 `T with [Read, Write]`，用來描述對既有值的限制，而非授予函式權限。請參閱[權能衰減](/zh-tw/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)與[權能限制型別](/zh-tw/docs/language/types#capability-restricted-types)。

值層級的權能限制不會驗證使用者身分，也不會從執行時期安全標籤推導權限。應用程式碼必須在執行特權操作前明確驗證憑證並強制執行授權原則。

## 執行時期標籤與降級解密 {#runtime-labels-and-declassification}

[`core.security.labels`](/zh-tw/docs/stdlib/security/labels) 提供執行時期分類標籤。`Labeled<T>` 持有執行時期 `Label` 欄位，而非型別層級標籤參數，且未匯出任何 `declassify` 擷取器或自動稽核掛鉤。其 `combine` 回呼函式會接收原始值，且未受限制不得記錄或匯出這些值；請直接審查回呼函式的副作用。

## 編譯器分類註解 {#compiler-classification-annotations}

編譯器對 `@classification` 與 `@declassify` 的處理方式，與 `core.security.permission` 及執行時期 `Labeled<T>` 標籤皆各自獨立。在分類下流走訪器（down-flow walker）中，函式上的 `@declassify` 會導致該函式的主體被略過；它不會解包 `Labeled<T>`、不要求執行時期權限檢查，也不證明釋放該資料是安全的。

一般編譯管線會在較高的 `mls_level` 下強制執行宣告與上下文邊界檢查。呼叫分類走訪器尚未整合進該管線，且其分類輔助資料不提供詞法或匯入簽章追蹤。因此，通過宣告檢查並不能確立無干擾性（noninterference），也無法防止所有跨程序資訊洩漏。

註解讀取器與走訪器位於 [`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs) 與 [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)。在安全性審查期間，請將執行時期權限路由（`core.security.permission`）、值層級權能型別、執行時期 `Label` 比較與編譯器分類註解視為各自獨立的機制。

## 另請參閱 {#see-also}

- [`core.security.labels`](/zh-tw/docs/stdlib/security/labels) — 執行時期分類標籤、`flows_to` 與 `join`
- [`core.security.regions`](/zh-tw/docs/stdlib/security/regions) — Tofte-Talpin 區域演算模型
- [安全性指南](/zh-tw/docs/guides/security) — 應用程式安全性實務
- [權能限制型別](/zh-tw/docs/language/types#capability-restricted-types) — 值層級 `T with [...]` 型別語法
- [屬性登錄表](/zh-tw/docs/reference/attribute-registry) — 受識別的編譯器屬性
