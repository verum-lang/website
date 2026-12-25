---
sidebar_position: 7
title: "快取"
description: "抽象快取子系統 — CacheBackend 協定、值與錯誤模型、具型別輔助函式，以及 Redis 轉接器。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/zh-tw/docs/stdlib/cache"
---

# `core.cache` — 抽象快取子系統 {#core-cache-abstract-cache-subsystem}

`core.cache` 提供與後端無關的快取介面。取用端針對 `CacheBackend` 協定進行程式設計，並在建構時期選擇具體的轉接器（目前提供基於 `core.redis` 的 `RedisCacheAdapter`）。

這將「快取什麼」（協定介面）與「存放在哪裡」（後端實作）分離開來，讓呼叫端程式碼能保持獨立於特定的儲存體之外。

## 配置結構 {#layout}

| 檔案 | 內容 |
|---|---|
| `mod.vr` | 公開重新匯出（`CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl`、具型別輔助函式） |
| `types.vr` | `CacheBackend` 協定、值／TTL／錯誤模型與泛型輔助函式 |
| `adapters/mod.vr` | 轉接器模組總匯 |
| `adapters/redis.vr` | 基於 `core.redis` 的 `RedisCacheAdapter` |

組合紀律：轉接器不會重新實作協定層級的關注點。它們委派給底層的多用途子系統（例如用於 Redis 的 `core.redis`），並僅公開符合 `CacheBackend` 形狀的介面。新增其他後端應置於 `core/cache/adapters/<name>.vr`，無須變更呼叫端程式碼。

## 值模型 {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 原始位元組酬載
    | TextValue(Text)                // UTF-8 字串（通常為 JSON）
    | Counter(Int)                   // 單調計數器 — INCR/DECR 不可分割操作
    | StringSet(List<Text>);         // 字串集合（標記／失效群組）

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // 無過期時間
    | Seconds(Int { >= 1 })          // N 秒後過期
    | Millis(Int { >= 1 });          // 亞秒級精度

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` 亦匯出三個值／TTL 檢視輔助函式：

- `cache_value_kind(&CacheValue) -> Text` — 傳回 `"Bytes"`、`"TextValue"`、`"Counter"` 或 `"StringSet"`。
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — 若為 `Persistent` 則傳回 `Maybe.None`，`Millis` 則透過 `(ms + 999) / 1000` 無條件進位至整數秒。
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — 若為 `Persistent` 則傳回 `Maybe.None`，否則傳回毫秒數。

後端保真度說明：在 `RedisCacheAdapter` 中，`set` 會將 `Bytes`、`TextValue`（UTF-8）與 `Counter`（十進位文字）編碼為 Redis 字串值，而 `get` / `mget` 會將儲存的值以 `CacheValue.Bytes` 傳回。將 `CacheValue.StringSet` 傳遞給 `RedisCacheAdapter.set` 或 `set_if_absent` 會傳回 `CacheError.Encoding`；若要使用 Redis 集合，請直接呼叫 `core.redis.commands.sadd`。

## 錯誤模型 {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // 鍵不存在或已過期
    | Network(Text)                                          // 後端連線可達性問題
    | Encoding(Text)                                         // 序列化／反序列化失敗
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 值超出後端限制
    | InvalidKey(Text)                                       // 鍵違反後端約束
    | Backend(Text);                                         // 一般性後端專屬失敗
```

後端會在 `CacheError.TypeMismatch` 的公開 `expected` 與 `found` 欄位中回報所請求與實際儲存的型別。`RedisCacheAdapter` 會完整保留兩個欄位來轉換 `RedisError.TypeMismatch`，直接映射 `NotFound` 與 `Network`，並將 `Auth`、`InvalidReply`、`RedirectLoop` 與 `Backend` 失敗包裝於 `CacheError.Backend` 中。

`Display` 與 `Debug` 會為每個變體格式化輸出以供日誌記錄。

## CacheBackend 協定 {#cachebackend-protocol}

每個具體後端都會實作以下八個 `async` 原語：

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| 原語 | 用途 |
|---|---|
| `get(&self, key)` | 依鍵擷取值；若鍵不存在或已過期則傳回 `Maybe.None` |
| `set(&self, key, value, ttl)` | 搭配 TTL 儲存值；若鍵已存在則取代之 |
| `set_if_absent(&self, key, value, ttl)` | 僅當鍵不存在時儲存；成功儲存時傳回 `true` |
| `delete(&self, key)` | 刪除鍵；傳回移除的鍵數量（`0` 或 `1`） |
| `mget(&self, keys)` | 擷取多個鍵；依請求順序為每個鍵傳回對應項目 |
| `incr_by(&self, key, delta)` | 不可分割計數器遞增；若不存在則從 `0` 開始建立 |
| `expire(&self, key, ttl)` | 更新 TTL（`Persistent` 會移除過期時間）；若鍵不存在則傳回 `false` |
| `ping(&self)` | 健康檢查來回測試 |

更高階的操作在 `core.cache` 中以獨立的泛型 `async` 函式提供（而非協定預設方法）：

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>`（若鍵存在，依序執行 `get` 與 `delete`）

請使用 `from_client(client: RedisClient)` 或 `connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` 來建構 `RedisCacheAdapter`（`core.cache.adapters.redis`）。請注意，當請求有限的 TTL 時，`RedisCacheAdapter.set_if_absent` 會先呼叫 `set_nx` 再呼叫 `pexpire`（兩個 Redis 命令，而非單一 `SET ... NX PX`）。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
|---|---|---|
| `mod.vr` | **未文件化** | 僅重新匯出 |
| `types.vr` | **僅限迴歸測試** | 協定、值／錯誤模型與輔助函式 — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **未文件化** | 委派給 `core.redis` |

## 新增後端的轉接器合約 {#adapter-contract-for-new-backends}

若要新增後端 `XYZ`：

1. 新增 `core/cache/adapters/xyz.vr`。
2. 為 `XyzAdapter` 實作 `CacheBackend`。
3. 將協定層級的關注點（連線池、重試、敏感資訊遮罩）委派給 `core.xyz`（多用途子系統）。
4. 僅對外提供符合 `CacheBackend` 形狀的方法。
5. 在 `core-tests/cache/xyz/` 下新增迴歸測試，針對後端存根（stub）驗證完整的原語集合。

`CacheBackend` 協定即為邊界：呼叫端與所選用的轉接器保持解耦，而每個轉接器則專注於將 `CacheBackend` 呼叫轉換至其底層用戶端。
