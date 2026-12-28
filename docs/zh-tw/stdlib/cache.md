---
sidebar_position: 7
title: "快取"
description: "後端無關的快取子系統 — CacheBackend 協定、CacheValue 與 CacheTtl 模型、具型別非同步輔助函式、MemoryCache 記憶體內 LRU／TTL 配接器，以及基於 core.redis 的 RedisCacheAdapter。"
status: partial
status_detail: "core-tests/cache/types 涵蓋 CacheValue、CacheTtl 與 CacheError，而 core-tests/cache/memory 在直譯器上測試 MemoryCache（全部八個 CacheBackend 原語、LRU 逐出、單調 TTL 過期與具型別非同步輔助函式）；RedisCacheAdapter 的即時網路來回測試需要外部 Redis 伺服器。"
locale: "zh-tw"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/zh-tw/docs/stdlib/cache"
---

# `core.cache` — 抽象快取子系統 {#core-cache-abstract-cache-subsystem}

`core.cache` 定義了一個與後端無關的快取介面，並乾淨地劃分於兩個 Ring 層之間：

- **`core.cache` 與 `core.cache.types`** 位於 **Ring 3（`runtime`）** — 提供 `CacheBackend` 協定、`CacheValue`、`CacheTtl`、`CacheError` 與泛型非同步輔助函式，不對任何具體網路儲存體產生相依性。
- **`core.cache.adapters`** 位於 **Ring 5（`domain`）** — 將 `CacheBackend` 繫結至具體儲存後端：[`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory)（執行緒安全的記憶體內 LRU + 單調 TTL 快取，亦從 `core.cache` 重新匯出）與建構於 [`core.redis`](/zh-tw/docs/stdlib/redis) 之上的 `RedisCacheAdapter`。

應用程式碼針對 `C: CacheBackend` 撰寫程式，並在啟動時選擇具體配接器。配接器絕不會重新實作線路訊框或連線池；它們直接委派給底層子系統。

## 快速入門 {#quick-start}

### 純粹的值與 TTL 輔助函式（無須伺服器即可執行） {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### 基於 `CacheBackend` 的泛型旁路快取輔助函式 {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // 計算或從主要儲存體擷取資料，接著快取 5 分鐘。
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### 使用 `MemoryCache` 的記憶體內快取（無須伺服器即可執行） {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### 連線 `RedisCacheAdapter` 並降階使用 `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text 寫入 UTF-8 位元組；get_text 同時解碼 TextValue 與 UTF-8 Bytes。
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // 透過 CacheBackend 進行原子計數器遞增。
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // 借用底層 RedisClient 以執行如 SADD 等 Redis 專屬命令。
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## 選擇快取模式 {#choosing-a-caching-pattern}

| 需求 | API | 備註 |
|---|---|---|
| 快取 UTF-8 字串或 JSON 酬載 | 搭配 `CacheTtl` 使用 `get_text` / `set_text` | 讀取時同時接受 `TextValue` 與 UTF-8 `Bytes` |
| 快取原始二進位資料 | `get_bytes` / `set_bytes` | 避免 UTF-8 驗證的額外開銷 |
| 原子性速率限制或命中計數器 | `cache.incr_by(&key, delta)` | 回傳更新後的有號 `Int` 計數器 |
| 單次讀取後隨即清除 | `get_and_delete` | 適用於一次性權杖（token）或 nonce 快取 |
| 後端專屬的 Redis 命令（`SADD`、streams、pub/sub） | `cache.client()` + `core.redis.commands` | 乾淨地降階呼叫，不繞過連線管理 |

## 模組配置 {#module-layout}

| 模組 | Ring | 匯出項目 |
| --- | --- | --- |
| `core.cache` | 3 | 根節點重新匯出 `CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl`、`MemoryCache`、`get_text`、`get_bytes`、`set_text`、`set_bytes`、`get_and_delete`、`cache_value_kind`、`ttl_to_seconds`、`ttl_to_millis`。 |
| `core.cache.types` | 3 | 協定、值／TTL／錯誤定義，以及泛型非同步輔助函式。 |
| `core.cache.adapters` | 5 | 重新匯出 `MemoryCache`、`RedisCacheAdapter`、`from_client`、`connect_url`。 |
| `core.cache.adapters.memory` | 5 | `MemoryCache` 執行緒安全的記憶體內 LRU + 單調 TTL `CacheBackend` 實作。 |
| `core.cache.adapters.redis` | 5 | 實作 `CacheBackend` 並建構於 `core.redis.RedisClient` 之上的 `RedisCacheAdapter`。 |

## 值與 TTL 模型 {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` 衍生了 `Eq`、`Clone` 與 `Debug`：

| 變體 | 酬載 | 典型用途 |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | 原始二進位酬載或由位元組導向儲存體回傳的線路層級位元組。 |
| `TextValue` | `(Text)` | UTF-8 文字（例如序列化的 JSON）。 |
| `Counter` | `(Int)` | 搭配原子 `incr_by` 使用的有號整數計數器。 |
| `StringSet` | `(List<Text>)` | 標記或失效群組成員。 |

`cache_value_kind(v: &CacheValue) -> Text` 會回傳 `"Bytes"`、`"TextValue"`、`"Counter"` 或 `"StringSet"`。

### `CacheTtl` {#cachettl}

`CacheTtl` 衍生了 `Eq` 與 `Debug` 並實作 `Clone`。精化整數酬載會拒絕非正數的過期時間：

| 變體 | 酬載 | 意義 |
| --- | --- | --- |
| `Persistent` | *（無）* | 永不過期；持續保留直到被覆寫或逐出。 |
| `Seconds` | `(Int { >= 1 })` | 至少在 1 秒後過期。 |
| `Millis` | `(Int { >= 1 })` | 至少在 1 毫秒後過期。 |

| 輔助函式 | 簽章 | 行為 |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | 對 `Persistent` 回傳 `Maybe.None`；透過 `(ms + 999) / 1000` 將 `Millis(ms)` 無條件進位。 |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | 對 `Persistent` 回傳 `Maybe.None`；將 `Seconds(s)` 乘以 `1000`。 |

## 錯誤分類體系 {#error-taxonomy}

`CacheError` 實作 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`（跨變體與酬載的結構相等）：

| 變體 | 欄位／酬載 | 意義 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 鍵不存在或已過期。 |
| `Network` | `(Text)` | 後端無法連線或傳輸失敗。 |
| `Encoding` | `(Text)` | 值無法為後端編碼，或快取位元組並非有效 UTF-8。 |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | 儲存的值種類與請求的具型別輔助函式或 Redis 鍵型別不符。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 值超過後端大小上限。 |
| `InvalidKey` | `(Text)` | 鍵違反後端命名約束。 |
| `Backend` | `(Text)` | 通用或未映射的後端錯誤（驗證失敗、回覆格式錯誤、重新導向迴圈）。 |

## `CacheBackend` 協定 {#cachebackend-protocol}

每個具體後端皆實作八個 `async` 原語：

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

| 原語 | 成功時回傳 | 語意 |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | 當鍵不存在或已過期時回傳 `Maybe.None`。 |
| `set` | `()` | 以 `ttl` 儲存或覆寫項目。 |
| `set_if_absent` | `Bool` | 僅在鍵不存在時儲存；若且唯若新寫入成功時回傳 `true`。 |
| `delete` | `Int` | 已移除的鍵數量（`0` 或 `1`）。 |
| `mget` | `List<Maybe<CacheValue>>` | 依輸入順序為每個請求的鍵回傳一個項目。 |
| `incr_by` | `Int` | 原子地加上 `delta`（將不存在的鍵初始化為 `0`）；回傳新的計數。 |
| `expire` | `Bool` | 更新 TTL（`Persistent` 會移除過期時間）；若鍵不存在則回傳 `false`。 |
| `ping` | `()` | 後端健康檢查來回測試。 |

## 具型別非同步輔助函式 {#typed-async-helper-functions}

`core.cache` 匯出了五個建構於 `CacheBackend` 之上的泛型獨立 `async` 函式：

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | 同時接受 `CacheValue.TextValue` 與有效的 UTF-8 `CacheValue.Bytes`（使透過 `RedisCacheAdapter` 儲存的值可直接來回讀取）。若 UTF-8 無效則回傳 `CacheError.Encoding`，若為 `Counter` 或 `StringSet` 則回傳 `CacheError.TypeMismatch`。 |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | 回傳 `CacheValue.Bytes` 酬載，若為任何其他變體則回傳 `CacheError.TypeMismatch`。 |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | 將 `value` 包裝於 `CacheValue.TextValue` 中並委派給 `c.set`。 |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | 將 `value` 包裝於 `CacheValue.Bytes` 中並委派給 `c.set`。 |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | 呼叫 `c.get(key).await?`，若存在則接著呼叫 `c.delete(key).await?`（兩次操作，而非伺服器端的原子性 `GETDEL`）。 |

## 記憶體內配接器（`core.cache.adapters.memory`） {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache`（亦直接從 `core.cache` 重新匯出）提供零網路、執行緒安全（`Send` + `Sync`）的 `CacheBackend`，底層以 `Mutex` 支援單調時鐘（`Instant`）TTL 過期與可選的有界容量 LRU 逐出。

| 項目 | 簽章 | 行為 |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | 建立無界記憶體內快取（`Default` 委派至此）。 |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | 將活躍項目限制為 `max_entries`（若 `< 1` 則觸發 panic）；會先清除已過期項目，再逐出最近最少存取的項目。 |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | 回收已過期項目並回傳目前的活躍數量。 |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | 有界時回傳 `Maybe.Some(cap)`，無界時回傳 `Maybe.None`。 |
| `purge_expired` | `fn purge_expired(&self) -> Int` | 立即移除所有已過期項目並回傳回收的數量。 |
| `clear` | `fn clear(&self)` | 移除所有已儲存的項目。 |

`MemoryCache` 會保留確切的 `CacheValue` 變體（`Bytes`、`TextValue`、`Counter`、`StringSet`）。對活躍的非 `Counter` 項目呼叫 `incr_by` 會回傳 `CacheError.TypeMismatch { expected: "Counter", found }`，而對已過期的鍵呼叫 `set_if_absent` 會將其視為不存在並成功寫入。

## Redis 配接器（`core.cache.adapters.redis`） {#redis-adapter-core-cache-adapters-redis}

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *（私有 `inner: RedisClient`）* | 委派給 `core.redis.commands` 的 `CacheBackend` 實作。 |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | 包裝已連線的 `RedisClient`。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | 透過 `core.redis.connect_url(url).await` 連線並包裝為 `RedisCacheAdapter`。 |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | 借用底層 `RedisClient` 以執行 `CacheBackend` 以外的命令（集合、雜湊、有序集合、串流、發布／訂閱、Lua 腳本）。 |

### Redis 值保真度與注意事項 {#redis-value-fidelity-and-caveats}

- **值編碼：** `set` 與 `set_if_absent` 會將 `Bytes`、`TextValue`（UTF-8）與 `Counter`（十進位文字）儲存為 Redis 字串值。`get` 與 `mget` 一律回傳 `CacheValue.Bytes`；請使用 `get_text` 透明地解碼 UTF-8 字串。
- **拒絕 `StringSet`：** 將 `CacheValue.StringSet` 傳遞給 `RedisCacheAdapter.set` 或 `set_if_absent` 會回傳 `CacheError.Encoding`。針對原生 Redis 集合，請使用 `adapter.client()` 搭配 `core.redis.commands.sadd` / `smembers`。
- **`set_if_absent` 上的非原子 TTL：** 當 `ttl` 為有限時間時，`RedisCacheAdapter.set_if_absent` 會先發送 `SET ... NX`，接著發送 `PEXPIRE`（兩道 Redis 命令，而非單一原子性的 `SET ... NX PX`）。若在兩道命令之間斷線，該鍵可能會在沒有 TTL 的情況下持續存在。
- **錯誤映射：** `RedisError.NotFound`、`Network` 與 `TypeMismatch { expected, found }` 為一對一映射；`Auth`、`InvalidReply`、`RedirectLoop` 與 `Backend` 則映射至 `CacheError.Backend`。

### 分散式租約取得與批次查詢 {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` 與 `mget` 在任何 `CacheBackend` 上皆支援簡單的租約取得與批次讀取：

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## 並行與記憶體語意 {#concurrency-and-memory-semantics}

- **共用存取：** `RedisCacheAdapter` 委派給 `RedisClient`，後者透過 `RwLock` 保護其閒置 TCP 連線池並以 `Semaphore` 限制同時在途（in-flight）的請求數量。所有 `CacheBackend` 方法皆接收 `&self`，允許跨非同步任務並行共用。
- **借用輸入：** 鍵（`&Text`）、值（`&CacheValue`）與過期設定（`&CacheTtl`）皆透過受 CBGR 檢查的參考傳遞，使失敗的呼叫或唯讀查詢避免不必要的所有權轉移。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 僅根節點重新匯出。 |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`、`CacheTtl`、`CacheError` 與 `Display` 涵蓋率。 |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — 全部八個 `CacheBackend` 方法、LRU 逐出、TTL 過期、具型別非同步輔助函式、`Send`／`Sync` 與 `CacheError: Clone` 的直譯器涵蓋率。 |
| `adapters/redis.vr` | **undocumented** | 委派給 `core.redis` 的薄型配接器。 |

## 新後端的配接器合約 {#adapter-contract-for-new-backends}

1. 新增 `core/cache/adapters/<name>.vr` 並實作 `CacheBackend`。
2. 將線路協定、連線池與重試機制委派給底層儲存模組，而非在配接器內部複製傳輸邏輯。
3. 將儲存錯誤映射至 `CacheError`，不可遺失 `TypeMismatch` 欄位名稱或吞掉失敗。
4. 在 `core-tests/cache/<name>/` 下新增針對後端 stub 測試全部八個協定方法的迴歸測試套件。

## 另請參閱 {#see-also}

- [`core.redis`](/zh-tw/docs/stdlib/redis) — 完整的 Redis 用戶端、具型別命令、串流、交易與 Lua 腳本。
- [`core.storage`](/zh-tw/docs/stdlib/storage) — 抽象物件儲存協定。
- [`core.search`](/zh-tw/docs/stdlib/search) — 抽象搜尋索引協定。
- [`core.async`](/zh-tw/docs/stdlib/async) — `CacheBackend` 所使用的非同步執行模型。
