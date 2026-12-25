---
sidebar_position: 22
title: "redis（Redis 子系統）"
description: "多用途 Redis 子系統 — RESP3 客戶端 + 指令 + 發布/訂閱 + 串流 + 交易 + 指令碼。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/zh-tw/docs/stdlib/redis"
---

# `core.redis` — 多用途 Redis 子系統 {#core-redis-multi-purpose-redis-subsystem}

Redis 客戶端透過 TCP 傳送 RESP2 與 RESP3 指令。標準程式庫提供快取、發布/訂閱（pub/sub）、串流（streams）、交易（transactions）與指令碼（scripting）的指令輔助函式。

## 架構組成 {#architectural-composition}

協定模組負責編碼指令並解碼回覆。客戶端使用信號量（semaphore）來限制並行請求數，並維護閒置 TCP 連線集區。每個指令或管線（pipeline）都會持有一個許可，直到收到最終回覆為止。若發生 socket 讀取、寫入或解碼失敗，系統會捨棄該連線並釋放其許可，下一個請求即可開啟新連線。

**建構於**底層標準程式庫子系統之上：

| 相依項目 | 提供功能 |
|---|---|
| `core.net.tcp` | 傳輸層 |
| `core.async` | 並行機制 |
| `core.sync.{rwlock, semaphore}` | 連線集區原語 |

完全不引入新的低階原語 — 每個協定層面的處理皆委派給正準子系統。

## 檔案配置 {#layout}

| 檔案 | 內容 |
|---|---|
| `protocol.vr` | RESP2 / RESP3 訊框封裝（`RespValue`、`RespError`、`encode`、`decode`） |
| `client.vr` | `RedisClient`、`RedisConfig`、`RedisError`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline` |
| `commands.vr` | 常見指令集的強型別包裝函式 |
| `pubsub.vr` | `PubSubMessage`、`publish` + 訂閱者迴圈 |
| `transaction.vr` | `TxResult`、MULTI/EXEC 交易指令碼 |
| `stream.vr` | `StreamEntry`、`xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`、`eval`、`evalsha`、`script_exists`、`script_flush` |

## RESP 協定模型 {#resp-protocol-model}

```verum
// RESP3（而非 RESP2）：共十六個分支，且空值以獨立變體表示，
// 而非在承載資料中使用 `Maybe`。
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (trailing _)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // out-of-band, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // carries the offending byte
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` 實作了 `PartialEq`。當兩個回覆的變體相符且其承載資料相等時，兩者比較為相等。陣列、集合與映射會依序比較其儲存的項目。帶有 NaN 承載資料的 `Double` 與自身比較為不相等，包括巢狀回覆內的情況。

有兩個名稱帶有尾隨底線 — `Error_` 與 `Nil_` — 因為不帶底線的名稱會與序言（prelude）衝突。

空值是一個獨立變體，而不是承載資料中的 `Maybe`：`NullBulk` 與 `NullArray` 不同於空的 `BulkString` 或 `Array`，這是 Redis 本身區分的語意，若使用 `Maybe<List<Byte>>` 則會將其扁平化而失去區別。

每個剖析錯誤都會明確指出所見的異常。`InvalidPrefix` 攜帶該位元組，`TooDeep` 與 `TooLarge` 則同時攜帶實際值與上限 — 因此呼叫端無需重新讀取訊框即可回報失敗。這裡沒有籠統的 `InvalidFrame`，也沒有 `IntegerOverflow`。

解碼器具備二進位安全性：`BulkString` 持有 `List<Byte>` 並逐位元組保留非 UTF-8 承載資料。UTF-8 轉換發生在上層指令邊界。

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", one field
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>;
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>;
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` 為解析後的端點提供單一連線逾時預算。`command_timeout_ms` 則分別設定阻塞式 socket 的讀取與寫入逾時。一個管線可能會跨越多個讀取操作。

TCP 傳輸請使用 `redis://`。使用 `rediss://` URL 或設定 `tls = true` 會在客戶端開啟 socket 或傳送憑證之前直接回傳網路錯誤。客戶端會使用 `HELLO 3` 協商 RESP3。若伺服器回報 `HELLO` 為未知指令，則會觸發 RESP2 驗證。驗證被拒時會將錯誤回傳給呼叫端。

啟用 `cluster_mode` 時，`exec` 會將伺服器的 `MOVED` 或 `ASK` 回覆回報為 `RedisError.Backend`，由呼叫端自行決定是否跟隨重導向。`RedisError.RedirectLoop` 攜帶公開的 `hops` 計數。`RedisError.TypeMismatch` 攜帶公開的 `expected` 與 `found` 型別名稱。預設組態會連線至 `127.0.0.1:6379`，選擇資料庫 0，並允許 16 個並行指令。兩個逾時設定預設皆為 5000 毫秒。

## 指令執行介面 {#command-execution-surface}

| 函式 | 用途 |
|---|---|
| `exec(client, args)` | 文字引數與已解碼的 `RespValue` 回覆 |
| `exec_bytes(client, args)` | 以 `List<List<Byte>>` 傳入二進位引數與已解碼的 `RespValue` 回覆 |
| `exec_pipeline(client, batches)` | 在單一集區連線上取得有序的 `List<RespValue>` 回覆 |

建議以 `commands.vr` 中的強型別包裝函式作為進入點 — 它們封裝了常見指令集（`GET`、`SET`、`INCR`、`LPUSH`、`ZADD` 等）的引數格式化與回覆剖析。僅當您需要尚未包裝的指令或非標準回覆格式時，才需降階使用原始的 `exec`。

## Streams（事件佇列） {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| 函式 | 參數 | 回傳型別 |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


串流語意符合 Redis 5+：依串流鍵值區分的僅附加日誌（append-only log）、消費者群組確認機制（consumer-group acknowledgement），以及首次建立群組時可選用的 `MKSTREAM`。強型別的 `xread` / `xreadgroup` 會在底層 socket 上阻塞等待，直到收到回覆或 socket 逾時；呼叫端則對結果進行 await。

## Pub/Sub（發布/訂閱） {#pub-sub}

```verum
// 使用和型別而非記錄型別：串流除了承載資料外，還會傳送訂閱/取消訂閱的確認訊息，
// 消費者必須針對收到的訊息進行模式比對。
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

訂閱操作會透過專用連線（與指令連線集區分開）從 `RedisClient` 消費訊息 — Redis 發布/訂閱語意要求該連線在收到 UNSUBSCRIBE 之前持續維持於訂閱模式。

## 交易 {#transactions}

透過 `transaction.run_simple` 執行 `MULTI` / `EXEC`，該函式在 `core.redis` 中以 **`transaction_run`** 別名重新匯出 — `mount core.redis.{...}` 所見的即為此別名，其回傳 `TxResult`。若需樂觀並行控制（基於 WATCH 的 CAS），請降階使用原始 `exec` 並手動編排 — 目前沒有對應的強型別包裝函式。

## 指令碼（Lua） {#scripting-lua}

```verum
// 以下五個函式皆為 `async`。
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

標準的 SCRIPT LOAD / EVALSHA 往返流程；`script_load` 會回傳指令碼的 SHA，並由 `evalsha` 接收以執行最佳化的快速路徑。

## 實作狀態 {#status}

| 檔案 | 狀態 |
|---|---|
| `protocol.vr` | **僅迴歸測試（regression-only）** — RESP2 + RESP3 訊框封裝已完成 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP 傳輸、連線集區指令與管線 |
| `commands.vr` | **未完整記錄（undocumented）** — 常見指令已包裝；長尾指令待補 — 尚無一致性測試套件 |
| `pubsub.vr` | **未驗證（unverified）** — publish + 訂閱者迴圈 — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **未驗證（unverified）** — 已包裝 MULTI/EXEC；基於 WATCH 的 CAS 待補 — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **未驗證（unverified）** — 完整的 XADD/XREAD/XREADGROUP/XACK 介面 — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **未完整記錄（undocumented）** — 完整的 SCRIPT LOAD/EVAL/EVALSHA 介面 — 尚無一致性測試套件 |

## 與 `core.cache` 整合 {#integration-with-core-cache}

`core.cache.adapters.redis` 是抽象快取配接器，透過 `CacheBackend` 協定重新暴露 `core.redis` 的一個子集。與其他所有配接器遵循相同的組合原則 — 將協定層面的處理委派給 `core.redis`，僅向上層暴露符合 `CacheBackend` 形狀的方法。
