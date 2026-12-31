---
sidebar_position: 22
title: "redis"
description: "Ring 5 の多目的 Redis クライアント — RESP2/RESP3 コーデック、流暢な RedisConfig ビルダー付きプール済み TCP クライアント、46 個の型付きコマンド、Streams、Pub/Sub パブリッシュ、MULTI/EXEC トランザクション、および Lua スクリプティング。"
status: partial
status_detail: "全 16 種類の RespValue バリアントにわたる RESP2/RESP3 ワイヤエンコードおよびデコード、PubSubMessage、StreamEntry、および TxResult 型は core-tests/redis/{protocol,codec,pubsub,stream,transaction} にわたりインタプリタ下でカバーされています。ライブ TCP サーバー統合およびネイティブ AOT パリティは引き続き追跡中です。"
locale: "ja"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/ja/docs/stdlib/redis"
---

# `core.redis` — 多目的 Redis クライアント {#core-redis-multi-purpose-redis-client}

`core.redis` は **Ring 5（domain）** に位置する多目的 Redis クライアントであり、TCP（`core.net.tcp`）上で RESP3（自動 RESP2 フォールバック付き）を話します。セマフォで上限管理されたコネクションプールと、文字列、キー/TTL、リスト、ハッシュ、セット、ソート済みセット、ストリーム、Pub/Sub パブリッシュ、パイプライン化された `MULTI`/`EXEC` トランザクション、およびサーバーサイド Lua スクリプティング向けの型付きラッパーを組み合わせて提供します。

## Redis API の選択 {#choosing-a-redis-api}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| TTL とカウンタを備えたバックエンド非依存のキー／バリューキャッシュ | [`core.cache`](/ja/docs/stdlib/cache)（`RedisCacheAdapter`） | `core.cache` |
| プール済み TCP 構成、`HELLO 3` / RESP2 フォールバック、生コマンド `exec` / `exec_bytes`、およびパイプラインバッチ | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| 型付き文字列、キー/TTL、リスト、ハッシュ、セット、ソート済みセット、およびサーバー管理（46 ラッパー） | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` など | `core.redis.commands` |
| 追記専用イベントログ、コンシューマーグループ、および確認応答 | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| アトミックな `MULTI`/`EXEC` ブロック、Pub/Sub パブリッシュ、またはサーバーサイド Lua スクリプト | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| ライブソケットを用いない直接の RESP2/RESP3 ワイヤフレーミングおよびデコード | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## クイックスタート {#quick-start}

### 純粋なクライアント設定と RESP3 エンコーダ（サーバーなしで実行可能） {#pure-redis-config-and-resp3}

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

### ライブ Redis サーバー上の非同期カウンタとパイプライン {#async-counter-and-pipeline}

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

    // プールされた 1 本の接続で 1 ラウンドトリップ内に複数コマンドを送信します。
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## モジュール構成 {#module-layout}

| モジュール | 内容 |
| --- | --- |
| `core.redis` | ルート再エクスポート: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`。 |
| `core.redis.protocol` | RESP2/RESP3 ワイヤコーデック: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`。 |
| `core.redis.client` | プール済み TCP クライアント、`RedisConfig` + 流暢なビルダー、`RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`。 |
| `core.redis.commands` | 文字列、キー/TTL、リスト、ハッシュ、セット、ソート済みセット、およびサーバー管理にわたる 46 個の型付き `async` コマンドラッパー。 |
| `core.redis.stream` | `StreamEntry`（`id()` / `fields()` アクセサ付き）、`xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`。 |
| `core.redis.pubsub` | `PubSubMessage` ADT および `publish`。 |
| `core.redis.transaction` | `TxResult` および `run_simple`（ルートでは `transaction_run` として再エクスポート）。 |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`。 |

## クライアント設定とコネクションプール {#client-configuration-and-connection-pool}

`RedisConfig` はすべてのフィールドを非公開に保持し、`Clone` と `Debug` を導出します。`redis_config_default()`（`127.0.0.1:6379` に接続、データベース `0`、`pool_size = 16`、`command_timeout_ms = 5_000`、`connect_timeout_ms = 5_000`、`tls = false`、`cluster_mode = false`、`max_redirects = 6`）から始め、流暢な `with_*` ビルダーをチェーンしてください。

| ビルダー / メソッド | シグネチャ | 備考 |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | 正規のデフォルト単一ノード設定。 |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | `"host:port"` エンドポイントを設定。 |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | オプションの Redis 6+ ACL ユーザー名。 |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | オプションの `AUTH` パスワード。 |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | ハンドシェイク後に `SELECT` で選択される論理 DB。 |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | 最大同時実行コマンド／パイプライン数（セマフォパーミット）。 |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | ソケット単位の読み取りおよび書き込みタイムアウト（ミリ秒）。 |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | TCP 接続タイムアウトバジェット（ミリ秒）。 |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | 現在はソケットを開く前に `RedisError.Network` で拒否されます（TLS トランスポートは未接続）。 |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | `MOVED` / `ASK` 応答を呼び出し側処理用の `RedisError.Backend` として表面化させます。 |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | `HELLO 3 ... SETNAME` で送信されるクライアント名。 |
| `address` | `fn address(&self) -> &Text` | 設定された `"host:port"` 文字列を借用します。 |

### 接続と低レベル実行 {#connecting-and-low-level-execution}

| 関数 | シグネチャ | 挙動 |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | 初期 TCP 接続を開き、`HELLO 3` をネゴシエート（`HELLO` が不明な場合は RESP2 `AUTH` にフォールバック）し、0 以外の `db` を選択して LIFO プールを初期化します。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | `redis://[user[:pass]@]host:port[/db]`（`db` は `0..=15`）をパースします。`rediss://` は `tls = true` を設定し、接続前に `RedisError.Network` で失敗します。 |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | プールされた接続上でテキスト引数コマンドを 1 つ実行します。 |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | バイナリセーフな単一コマンド実行。 |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | プールされた 1 本の接続上で、すべての `commands` を書き込み、すべての応答を順番に読み取ります。 |

`exec`、`exec_bytes`、または `exec_pipeline` の各呼び出しは、そのラウンドトリップ全体にわたって 1 つのセマフォパーミットを取得します。ソケット I/O またはデコードに失敗した場合、その接続はプールに返却されずに破棄され、パーミットが解放されます。

### `RedisError` {#rediserror}

`RedisError` は `Display`、`Debug`、`Clone`、`PartialEq`、および `Eq` を実装します。バリアントは `NotFound(Text)`、`Network(Text)`、`Auth(Text)`、`InvalidReply(Text)`、`TypeMismatch { public expected: Text, public found: Text }`、`RedirectLoop { public hops: Int }`、および `Backend(Text)` です。

## 型付きコマンド（`core.redis.commands`） {#typed-commands-core-redis-commands}

`core.redis.commands` 内の 46 個のコマンド関数はすべて `pub async fn` であり、第 1 引数に `client: &RedisClient` を受け取り、`Result<T, RedisError>` を返します。バイナリセーフな変更操作は `&[Byte]`、`&[List<Byte>]`、または `&[(Text, List<Byte>)]`（`mset` 用）を受け取り、`exec_bytes` 経由でルーティングされます。

### 文字列（16 関数） {#strings-16-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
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

### キーと TTL（9 関数） {#keys-and-ttl-9-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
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

### リスト（6 関数） {#lists-6-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### ハッシュ（5 関数） {#hashes-5-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### セット（4 関数） {#sets-4-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### ソート済みセット（3 関数） {#sorted-sets-3-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### サーバーと管理（3 関数） {#server-and-admin-3-functions}

| 関数 | パラメータ（`client` 以降） | 戻り値 `T` |
| --- | --- | --- |
| `ping` | *(なし)* | `()` |
| `flushdb` | *(なし)* | `()` |
| `dbsize` | *(なし)* | `Int` |

## Redis Streams（`core.redis.stream`） {#redis-streams-core-redis-stream}

`StreamEntry` は `Eq`、`Clone`、および `Debug` を導出し、公開フィールド `id: Text` および `fields: List<(Text, List<Byte>)>` を宣言するとともに、読み取り専用アクセサも公開します。

- `entry.id(&self) -> &Text` — サーバーが割り当てたストリーム ID（例: `"1700000000000-0"`）。
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — 挿入順のフィールド／値ペア。

| 関数 | 正確なシグネチャ | 説明 |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | エントリを追記します。サーバー割り当て ID の場合は `id = &"*"` を渡します。 |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | `start` から `end`（例: `"-"` から `"+"`）までの履歴エントリを読み取ります。 |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 1 つ以上の `(stream_name, last_id)` ペアを読み取ります。タイムアウト／nil 応答の場合は空リストを返します。 |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | コンシューマーグループを作成します。オプションでストリームも作成します（`MKSTREAM`）。 |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | `group` 内の `consumer` として `(stream_name, id_or_">")` エントリを消費します。 |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | 処理済みエントリ ID を確認応答（ack）し、確認応答された件数を返します。 |

### Streams コンシューマーグループの例 {#streams-consumer-group-example}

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

`core.redis.pubsub` は `PubSubMessage` 直和型と `publish` 関数を定義します。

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

`publish` はバイナリセーフな `PUBLISH` コマンドを送信し、メッセージを受信したサブスクライバ数を返します。

:::warning{title="パブリッシャのみ — サブスクライバループはありません"}
`core.redis.pubsub` は現在 `publish` と `PubSubMessage` 型のみを公開しています。専用接続を用いた `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` ループは実装されておらず、プールされた `RedisClient` は通常のリクエスト／リプライ読み取り中に帯域外の `RespValue.Push(_)` フレームをスキップします。
:::

## トランザクション（`core.redis.transaction`） {#transactions-core-redis-transaction}

`run_simple`（`core.redis` から **`transaction_run`** として再エクスポート）は、任意の `WATCH`、`MULTI`、すべてのキュー済みコマンド、および `EXEC` を 1 本のプール接続上の単一パイプラインバッチとして送信します。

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

`TxResult` は `Clone`、`Debug`、`PartialEq`、および `Eq` を実装しています。`run_simple` は `WATCH`、`MULTI`、コマンド群、および `EXEC` をまとめてパイプライン送信するため、`WATCH` と `MULTI` の間で中間値を読み取ることはできません。対話的な compare-and-swap ループには、単一ラウンドトリップの原子性を得るために Lua スクリプティング（`eval` / `evalsha`）を使用してください。

## Lua スクリプティング（`core.redis.script`） {#lua-scripting-core-redis-script}

5 つのヘルパーはすべて `async` であり、`core.redis` で再エクスポートされます。

| 関数 | 正確なシグネチャ | 説明 |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Lua スクリプトをサーバーキャッシュにロードし、その SHA-1 16 進ダイジェストを返します。 |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | `KEYS` とバイナリセーフな `ARGV` を用いてサーバー側で `source` を評価します。 |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 事前にロードされたスクリプトを SHA-1 ダイジェストで実行します。 |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | `sha` がサーバー上にキャッシュされているかを確認します。 |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | サーバー側のスクリプトキャッシュをクリアします。 |

## RESP2 / RESP3 ワイヤコーデック（`core.redis.protocol`） {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` は 16 種類すべての RESP2/RESP3 フレーム形状を `RespValue`（`@derive(PartialEq, Clone, Debug)`）としてモデル化します。具体的には `SimpleString(Text)`、`Error_(Text)`、`Integer(Int)`、`BulkString(List<Byte>)`、`NullBulk`、`NullArray`、`Array(List<RespValue>)`、`Boolean(Bool)`、`Double(Float)`、`BigNumber(Text)`、`BulkError { public code: Text, public message: Text }`、`VerbatimString { public format: Text, public content: Text }`、`MapValue(List<(RespValue, RespValue)>)`、`SetValue(List<RespValue>)`、`Push(List<RespValue>)`、および `Nil_` です。

`Error_` と `Nil_` はプレリュードとの衝突を避けるため末尾にアンダースコアを付けています。`NullBulk`（`$-1\r\n`）、`NullArray`（`*-1\r\n`）、および `Nil_`（`_\r\n`）は、空の `BulkString` / `Array` とは区別されます。

- **エンコード:** `encode(&RespValue) -> List<Byte>`、`encode_command(&List<List<Byte>>) -> List<Byte>`、`encode_command_text(&[Text]) -> List<Byte>`。
- **デコード:** `cursor_new(bytes: List<Byte>) -> Cursor`（`Cursor` は `Clone` と `Debug` を導出）、`decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`、および `Cursor.remaining_bytes(&self) -> List<Byte>`。ネスト深度の上限は 64、バルク文字列の上限は 512 MiB です。
- **`RespError`（8 バリアント、`Display`、`Debug`、`Clone`、`PartialEq`、`Eq`）:** `UnexpectedEof`、`InvalidPrefix(Byte)`、`InvalidUtf8(Text)`、`InvalidInteger(Text)`、`InvalidBulkLength(Int)`、`InvalidArrayLength(Int)`、`TooDeep { depth: Int, limit: Int }`、`TooLarge { size: Int, limit: Int }`。

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) および [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — 全 16 バリアントの RESP2/RESP3 エンコード／デコード往復、コマンドエンコード、パイプライン化された `Cursor`、および `RespError` をインタプリタ下でカバー。 |
| `client.vr` | **undocumented** | TCP トランスポート、RESP3/RESP2 ハンドシェイク、セマフォ上限付き LIFO コネクションプール、およびパイプライン処理。 |
| `commands.vr` | **undocumented** | 文字列、キー、リスト、ハッシュ、セット、ソート済みセット、およびサーバー管理にわたる 46 個の型付きコマンドラッパー。 |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage` バリアントおよび `publish` サーフェスをインタプリタ下でカバー。 |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` およびパイプライン化された `run_simple`（`transaction_run`）サーフェスをインタプリタ下でカバー。 |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry` アクセサおよびストリームコマンドサーフェスをインタプリタ下でカバー。 |
| `script.vr` | **undocumented** | `script_load`、`eval`、`evalsha`、`script_exists`、および `script_flush`。 |

## 関連項目 {#see-also}

- [`core.cache`](/ja/docs/stdlib/cache) — `CacheBackend` 抽象化および `RedisCacheAdapter`。
- [`core.net`](/ja/docs/stdlib/net) — `RedisClient` の基盤となる `TcpStream` トランスポート。
- [`core.sync`](/ja/docs/stdlib/sync) — コネクションプールを支える `RwLock` および `Semaphore` プリミティブ。
- [`core.async`](/ja/docs/stdlib/async) — 非同期ランタイムモデル。
