---
sidebar_position: 22
title: "redis（Redis 用戶端）"
description: "位於 Ring 5 的多用途 Redis 用戶端 — RESP2/RESP3 編解碼器、具備流暢 RedisConfig 建構器的連線池化 TCP 用戶端、46 個具型別指令、Streams、Pub/Sub 發佈、MULTI/EXEC 交易與 Lua 指令碼。"
status: partial
status_detail: "全部 16 種 RespValue 變體的 RESP2/RESP3 線路編解碼以及 PubSubMessage、StreamEntry 與 TxResult 型別已在 core-tests/redis/{protocol,codec,pubsub,stream,transaction} 下具備直譯器涵蓋；線上 TCP 伺服器整合與原生 AOT 一致性仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/zh-tw/docs/stdlib/redis"
---

# `core.redis` — 多用途 Redis 用戶端 {#core-redis-multi-purpose-redis-client}

`core.redis` 是位於 **Ring 5（領域層）** 的多用途 Redis 用戶端，透過 TCP（`core.net.tcp`）以 RESP3（支援自動降級為 RESP2）通訊。它結合了受號誌（semaphore）限制的連線池與具型別包裝函式，涵蓋字串、鍵與 TTL、串列、雜湊表、集合、有序集合、Streams、Pub/Sub 發佈、管線化 `MULTI`/`EXEC` 交易以及伺服器端 Lua 指令碼。

## 選擇 Redis API {#choosing-a-redis-api}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 與後端無關、具備 TTL 與計數器的鍵值快取 | [`core.cache`](/zh-tw/docs/stdlib/cache)（`RedisCacheAdapter`） | `core.cache` |
| 連線池化 TCP 設定、`HELLO 3` / RESP2 降級、原始 `exec` / `exec_bytes` 以及管線化批次 | `RedisConfig`、`connect` / `connect_url`、`exec_pipeline` | `core.redis.client` |
| 具型別字串、鍵與 TTL、串列、雜湊表、集合、有序集合與伺服器管理（46 個包裝函式） | `get_text`、`set_ex`、`incr`、`hset`、`zadd`、`scan` 等 | `core.redis.commands` |
| 僅供附加的事件日誌、消費者群組與訊息確認 | `StreamEntry`、`xadd`、`xread`、`xreadgroup`、`xack`、`xgroup_create` | `core.redis.stream` |
| 不可分割的 `MULTI`/`EXEC` 區塊、Pub/Sub 發佈，或伺服器端 Lua 指令碼 | `transaction_run`、`publish`、`script_load`、`eval`、`evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| 無須即時通訊端即可直接進行 RESP2/RESP3 線路成框與解碼 | `RespValue`、`encode`、`encode_command`、`Cursor`、`decode` | `core.redis.protocol` |

## 快速開始 {#quick-start}

### 純用戶端組態與 RESP3 編碼器（不需伺服器即可執行） {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### 透過連線中的 Redis 伺服器執行非同步計數器與管線 {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // 在單一連線池連線上於一次往返內傳送多個指令。
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## 模組配置 {#module-layout}

| 模組 | 匯出內容 |
| --- | --- |
| `core.redis` | 根目錄重新匯出：`RedisClient`、`RedisConfig`、`RedisError`、`redis_config_default`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline`、`RespValue`、`RespError`、`PubSubMessage`、`publish`、`TxResult`、`transaction_run`、`StreamEntry`、`xadd`、`xrange`、`xread`、`xreadgroup`、`xack`、`xgroup_create`、`script_load`、`eval`、`evalsha`、`script_exists`、`script_flush`。 |
| `core.redis.protocol` | RESP2/RESP3 線路編解碼器：`RespValue`、`RespError`、`encode`、`encode_command`、`encode_command_text`、`Cursor`、`cursor_new`、`decode`。 |
| `core.redis.client` | 連線池化 TCP 用戶端、`RedisConfig` 與流暢建構器、`RedisError`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline`。 |
| `core.redis.commands` | 46 個具型別 `async` 指令包裝函式，涵蓋字串、鍵與 TTL、串列、雜湊表、集合、有序集合與伺服器管理。 |
| `core.redis.stream` | `StreamEntry`（具 `id()` / `fields()` 存取子）、`xadd`、`xrange`、`xread`、`xreadgroup`、`xack`、`xgroup_create`。 |
| `core.redis.pubsub` | `PubSubMessage` 代數資料型別與 `publish`。 |
| `core.redis.transaction` | `TxResult` 與 `run_simple`（在根目錄重新匯出為 `transaction_run`）。 |
| `core.redis.script` | `script_load`、`eval`、`evalsha`、`script_exists`、`script_flush`。 |

## 用戶端組態與連線池 {#client-configuration-and-connection-pool}

`RedisConfig` 將所有欄位保持私有，並衍生 `Clone` 與 `Debug`。請從 `redis_config_default()` 開始（預設連線至 `127.0.0.1:6379`、資料庫 `0`、`pool_size = 16`、`command_timeout_ms = 5_000`、`connect_timeout_ms = 5_000`、`tls = false`、`cluster_mode = false`、`max_redirects = 6`），再鏈式呼叫流暢的 `with_*` 建構器：

| 建構器／方法 | 簽章 | 備註 |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | 標準的單節點預設組態。 |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | 設定 `"host:port"` 端點。 |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | 選用的 Redis 6+ ACL 使用者名稱。 |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | 選用的 `AUTH` 密碼。 |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | 交握後透過 `SELECT` 選取的邏輯資料庫編號。 |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | 最大並行指令／管線數（號誌許可數）。 |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | 每個通訊端讀寫逾時時間（毫秒）。 |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | TCP 連線逾時預算（毫秒）。 |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | 目前會在開啟通訊端前以 `RedisError.Network` 拒絕（TLS 傳輸尚未接線）。 |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | 將 `MOVED` / `ASK` 回覆作為 `RedisError.Backend` 浮現，供呼叫端處理。 |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | 隨 `HELLO 3 ... SETNAME` 傳送的用戶端名稱。 |
| `address` | `fn address(&self) -> &Text` | 借用已設定的 `"host:port"` 字串。 |

### 連線與底層執行 {#connecting-and-low-level-execution}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | 開啟初始 TCP 連線、協商 `HELLO 3`（若伺服器不認識 `HELLO` 則退回 RESP2 `AUTH`）、選取非零 `db`，並初始化 LIFO 連線池。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | 剖析 `redis://[user[:pass]@]host:port[/db]`（`db` 介於 `0..=15`）。`rediss://` 會將 `tls = true` 並在連線前以 `RedisError.Network` 失敗。 |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | 在連線池連線上執行單一文字引數指令。 |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | 位元組安全的單一指令執行。 |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | 在單一連線池連線上寫入所有 `commands` 並依序讀取所有回覆。 |

每次 `exec`、`exec_bytes` 或 `exec_pipeline` 呼叫都會為整個往返持有一個號誌許可；若發生通訊端 I/O 或解碼失敗，系統會捨棄該連線而非歸還至連線池，並釋放其許可。

### `RedisError` {#rediserror}

`RedisError` 實作 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`：`NotFound(Text)`、`Network(Text)`、`Auth(Text)`、`InvalidReply(Text)`、`TypeMismatch { public expected: Text, public found: Text }`、`RedirectLoop { public hops: Int }` 以及 `Backend(Text)`。

## 具型別指令（`core.redis.commands`） {#typed-commands-core-redis-commands}

`core.redis.commands` 中的所有 46 個指令函式皆為 `pub async fn`，以 `client: &RedisClient` 作為第一個參數，並回傳 `Result<T, RedisError>`。位元組安全的變更操作接收 `&[Byte]`、`&[List<Byte>]` 或 `&[(Text, List<Byte>)]`（用於 `mset`），並經由 `exec_bytes` 派送。

### 字串（16 個函式） {#strings-16-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### 鍵與 TTL（9 個函式） {#keys-and-ttl-9-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### 串列（6 個函式） {#lists-6-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### 雜湊表（5 個函式） {#hashes-5-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### 集合（4 個函式） {#sets-4-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### 有序集合（3 個函式） {#sorted-sets-3-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### 伺服器與管理（3 個函式） {#server-and-admin-3-functions}

| 函式 | 參數（接在 `client` 之後） | 回傳 `T` |
| --- | --- | --- |
| `ping` | *（無）* | `()` |
| `flushdb` | *（無）* | `()` |
| `dbsize` | *（無）* | `Int` |

## Redis Streams（`core.redis.stream`） {#redis-streams-core-redis-stream}

`StreamEntry` 衍生了 `Eq`、`Clone` 與 `Debug`，宣告了公開的 `id: Text` 與 `fields: List<(Text, List<Byte>)>` 欄位，並同時提供唯讀存取子：

- `entry.id(&self) -> &Text` — 伺服器指派的串流 ID（例如 `"1700000000000-0"`）。
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — 依插入順序排列的欄位／值配對。

| 函式 | 精確簽章 | 說明 |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | 附加一筆項目；傳入 `id = &"*"` 由伺服器指派 ID。 |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | 讀取 `start` 與 `end` 之間（例如 `"-"` 至 `"+"`）的歷史項目。 |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 讀取一或多對 `(stream_name, last_id)`；逾時或 nil 回覆時回傳空串列。 |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | 建立消費者群組，並可選擇是否一併建立串流（`MKSTREAM`）。 |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 以 `group` 中的 `consumer` 身分消費 `(stream_name, id_or_">")` 項目。 |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | 確認已處理的項目 ID；回傳已確認的數量。 |

### Streams 消費者群組範例 {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub（`core.redis.pubsub`） {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` 定義了 `PubSubMessage` 和型別與 `publish` 函式：

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` 會發送位元組安全的 `PUBLISH` 指令，並回傳收到該訊息的訂閱者數量。

:::warning{title="僅支援發佈端 — 無訂閱者迴圈"}
`core.redis.pubsub` 目前僅公開 `publish` 與 `PubSubMessage` 型別。獨立連線的 `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` 迴圈尚未實作，且連線池化的 `RedisClient` 在一般請求／回覆讀取期間會略過頻外（out-of-band）的 `RespValue.Push(_)` 訊框。
:::

## 交易（`core.redis.transaction`） {#transactions-core-redis-transaction}

`run_simple`（在 `core.redis` 重新匯出為 **`transaction_run`**）會在單一連線池連線上將選用的 `WATCH`、`MULTI`、所有排入佇列的指令與 `EXEC` 作為單一管線批次送出：

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` 實作 `Clone`、`Debug`、`PartialEq` 與 `Eq`。由於 `run_simple` 將 `WATCH`、`MULTI`、指令與 `EXEC` 一起管線化送出，因此無法在 `WATCH` 與 `MULTI` 之間讀取中間值。若需互動式的比較並交換（compare-and-swap）迴圈，請使用 Lua 指令碼（`eval` / `evalsha`）以達到單次往返的原子性。

## Lua 指令碼（`core.redis.script`） {#lua-scripting-core-redis-script}

五個輔助函式皆為 `async` 並於 `core.redis` 重新匯出：

| 函式 | 精確簽章 | 說明 |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | 將 Lua 指令碼載入伺服器快取並回傳其 SHA-1 十六進位摘要。 |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 在伺服器端搭配 `KEYS` 與位元組安全的 `ARGV` 執行 `source`。 |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 依 SHA-1 摘要執行先前已載入的指令碼。 |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | 檢查 `sha` 是否已快取於伺服器上。 |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | 清除伺服器端的指令碼快取。 |

## RESP2 / RESP3 線路編解碼器（`core.redis.protocol`） {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` 將全部 16 種 RESP2/RESP3 訊框形狀塑模為 `RespValue`（`@derive(PartialEq, Clone, Debug)`）：`SimpleString(Text)`、`Error_(Text)`、`Integer(Int)`、`BulkString(List<Byte>)`、`NullBulk`、`NullArray`、`Array(List<RespValue>)`、`Boolean(Bool)`、`Double(Float)`、`BigNumber(Text)`、`BulkError { public code: Text, public message: Text }`、`VerbatimString { public format: Text, public content: Text }`、`MapValue(List<(RespValue, RespValue)>)`、`SetValue(List<RespValue>)`、`Push(List<RespValue>)` 與 `Nil_`。

`Error_` 與 `Nil_` 帶有結尾底線以避免與前導模組衝突。`NullBulk`（`$-1\r\n`）、`NullArray`（`*-1\r\n`）與 `Nil_`（`_\r\n`）仍與空的 `BulkString` / `Array` 維持區分。

- **編碼**：`encode(&RespValue) -> List<Byte>`、`encode_command(&List<List<Byte>>) -> List<Byte>`、`encode_command_text(&[Text]) -> List<Byte>`。
- **解碼**：`cursor_new(bytes: List<Byte>) -> Cursor`（`Cursor` 衍生了 `Clone` 與 `Debug`）、`decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` 以及 `Cursor.remaining_bytes(&self) -> List<Byte>`。巢狀深度上限為 64，大量字串上限為 512 MiB。
- **`RespError`（8 個變體，`Display`、`Debug`、`Clone`、`PartialEq`、`Eq`）**：`UnexpectedEof`、`InvalidPrefix(Byte)`、`InvalidUtf8(Text)`、`InvalidInteger(Text)`、`InvalidBulkLength(Int)`、`InvalidArrayLength(Int)`、`TooDeep { depth: Int, limit: Int }`、`TooLarge { size: Int, limit: Int }`。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) 與 [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — 全部 16 種變體的 RESP2/RESP3 編解碼往返、指令編碼、管線化 `Cursor` 與 `RespError` 已在直譯器下獲得涵蓋。 |
| `client.vr` | **undocumented** | TCP 傳輸、RESP3/RESP2 交握、受號誌限制的 LIFO 連線池與管線化。 |
| `commands.vr` | **undocumented** | 46 個具型別指令包裝函式，涵蓋字串、鍵、串列、雜湊表、集合、有序集合與伺服器管理。 |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage` 變體與 `publish` 介面已在直譯器下獲得涵蓋。 |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` 與管線化 `run_simple`（`transaction_run`）介面已在直譯器下獲得涵蓋。 |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry` 存取子與串流指令介面已在直譯器下獲得涵蓋。 |
| `script.vr` | **undocumented** | `script_load`、`eval`、`evalsha`、`script_exists` 與 `script_flush`。 |

## 延伸閱讀 {#see-also}

- [`core.cache`](/zh-tw/docs/stdlib/cache) — `CacheBackend` 抽象與 `RedisCacheAdapter`。
- [`core.net`](/zh-tw/docs/stdlib/net) — 支撐 `RedisClient` 的 `TcpStream` 傳輸層。
- [`core.sync`](/zh-tw/docs/stdlib/sync) — 支撐連線池的 `RwLock` 與 `Semaphore` 原語。
- [`core.async`](/zh-tw/docs/stdlib/async) — 非同步執行期模型。
