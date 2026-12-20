---
sidebar_position: 22
title: redis
description: "多目的 Redis サブシステム — RESP3 クライアント + コマンド + pub/sub + ストリーム + トランザクション + スクリプティング。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/ja/docs/stdlib/redis"
---

# `core.redis` — 多目的 Redis サブシステム {#core-redis-multi-purpose-redis-subsystem}

Redis クライアントは TCP 上で RESP2 および RESP3 コマンドを送信します。標準ライブラリは、キャッシュ、pub/sub、ストリーム、トランザクション、およびスクリプティング向けのコマンドヘルパを提供します。

## アーキテクチャ構成 {#architectural-composition}

プロトコルモジュールがコマンドのエンコードと応答のデコードを行います。クライアントはセマフォを使用して同時リクエスト数を制限し、アイドル状態の TCP コネクションのプールを使用します。各コマンドまたはパイプラインは、最終的な応答を受け取るまで 1 つのパーミット（許可）を保持します。ソケットの読み取り、書き込み、またはデコードに失敗すると、その接続は破棄されパーミットが解放されます。次のリクエストは新しい接続を開くことができます。

下位の標準ライブラリサブシステムと**合成**されています：

| 依存先 | 提供するもの |
|---|---|
| `core.net.tcp` | トランスポート |
| `core.async` | 並行処理 |
| `core.sync.{rwlock, semaphore}` | プールプリミティブ |

新しい低レベルプリミティブはゼロであり、すべてのプロトコル上の関心事は正規サブシステムに委譲されています。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `protocol.vr` | RESP2 / RESP3 フレーミング（`RespValue`、`RespError`、`encode`、`decode`） |
| `client.vr` | `RedisClient`、`RedisConfig`、`RedisError`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline` |
| `commands.vr` | 一般的なコマンドセットに対する型付きラッパ |
| `pubsub.vr` | `PubSubMessage`、`publish` + サブスクライバループ |
| `transaction.vr` | `TxResult`、MULTI/EXEC スクリプティング |
| `stream.vr` | `StreamEntry`、`xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`、`eval`、`evalsha`、`script_exists`、`script_flush` |

## RESP プロトコルモデル {#resp-protocol-model}

```verum
// RESP2 ではなく RESP3: 16 個の選択肢があり、null 性（nullity）は
// ペイロード内の `Maybe` ではなく独立したバリアントとして表現される。
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"（末尾に _）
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
    | Push(List<RespValue>)               // 帯域外、pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // 問題のバイト値を保持
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` は `PartialEq` を実装しています。2 つの応答はバリアントが一致し、かつペイロードが等しい場合に等価と判定されます。配列、集合、マップは格納されたエントリを順序通りに比較します。NaN ペイロードを持つ `Double` は、ネストされた応答の内部にある場合を含め、自身と等しくありません。

`Error_` と `Nil_` の 2 つの名前は末尾にアンダースコアを持っています。裸の名前がプレリュードと衝突するためです。

null 性はペイロード内の `Maybe` ではなくバリアントです。`NullBulk` と `NullArray` は空の `BulkString` や空の `Array` とは区別されます。これは Redis が行っている区別であり、`Maybe<List<Byte>>` では平坦化されて失われてしまうものです。

すべてのパースエラーは観測した対象を明示します。`InvalidPrefix` はそのバイトを保持し、`TooDeep` と `TooLarge` は値と上限の両方を保持します — そのため呼び出し側はフレームを再読み取りすることなく失敗を報告できます。`InvalidFrame` のような包括的エラーや `IntegerOverflow` は存在しません。

デコーダはバイナリセーフです：`BulkString` は `List<Byte>` を保持し、非 UTF-8 ペイロードをバイト単位でそのまま保持します。UTF-8 変換は上位層のコマンド境界で行われます。

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port"、単一フィールド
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

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError> using [Logger];
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError> using [Logger];
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` は名前解決されたエンドポイント群全体に対して 1 つの接続時間予算を提供します。`command_timeout_ms` はブロッキングソケットの読み取りおよび書き込みタイムアウトを個別に設定します。パイプラインは複数回の読み取りにまたがる場合があります。

TCP トランスポートには `redis://` を使用してください。`rediss://` URL または `tls = true` の場合は、クライアントがソケットを開く前や認証情報を送信する前にネットワークエラーを返します。クライアントは `HELLO 3` によって RESP3 をネゴシエートします。サーバが `HELLO` を未知のコマンドとして報告した場合は RESP2 認証へフォールバックします。認証の拒否は呼び出し元へ返されます。

`cluster_mode` が有効な場合、`exec` はサーバの `MOVED` または `ASK` 応答を `RedisError.Backend` として報告します。それを追跡するかどうかは呼び出し側が選択します。`RedisError.RedirectLoop` は公開フィールド `hops` カウントを保持します。`RedisError.TypeMismatch` は公開フィールド `expected` および `found` 型名を保持します。デフォルト設定は `127.0.0.1:6379` に接続し、データベース 0 を選択し、16 の同時コマンドを許可します。両タイムアウト設定のデフォルトは 5000 ミリ秒です。

## コマンド実行サーフェス {#command-execution-surface}

| 関数 | 目的 |
|---|---|
| `exec(client, args)` | テキスト引数とデコード済み `RespValue` 応答 |
| `exec_bytes(client, args)` | `List<List<Byte>>` としてのバイナリ引数とデコード済み `RespValue` 応答 |
| `exec_pipeline(client, batches)` | 1 つのプール済み接続上での順序付き `List<RespValue>` 応答 |

推奨されるエントリポイントは `commands.vr` 内の型付きラッパです — 一般的なコマンドセット（`GET`、`SET`、`INCR`、`LPUSH`、`ZADD` など）について引数のフォーマットと応答のパースをカプセル化しています。まだラップされていないコマンドや非標準の応答形式が必要な場合にのみ、生の `exec` に降りてください。

## ストリーム（イベントキュー） {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| 関数 | パラメータ | 戻り値 |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


ストリームの意味論は Redis 5+ に一致します：ストリームごとにキー付けされた追記専用ログ、コンシューマグループによる確認応答、初回グループ作成時のオプションの `MKSTREAM`。型付きの `xread` / `xreadgroup` は応答またはソケットタイムアウトまで基盤ソケット上でブロックします。呼び出し側は結果を `await` します。

## Pub/Sub {#pub-sub}

```verum
// レコードではなく直和型: ストリームはペイロードと並んで subscribe/unsubscribe の
// 確認応答も運ぶため、コンシューマはどれを受け取ったかでマッチしなければならない。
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

サブスクリプションは専用接続（コマンドプールとは別 — Redis の pub/sub の意味論では UNSUBSCRIBE まで接続を購読モードに保つ必要があるため）を介して `RedisClient` から消費します。

## トランザクション {#transactions}

`MULTI` / `EXEC` は `transaction.run_simple` 経由で提供され、`core.redis` から **`transaction_run`** という名前で再エクスポートされています — `mount core.redis.{...}` で見えるのはこのエイリアスです。これは `TxResult` を返します。楽観的並行性制御（WATCH ベースの CAS）については、生の `exec` に降りて手動でオーケストレーションしてください — 型付きラッパは存在しません。

## スクリプティング（Lua） {#scripting-lua}

```verum
// 5 つすべてが `async`。
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

標準的な SCRIPT LOAD / EVALSHA ラウンドトリップです。スクリプトの SHA は `script_load` によって返され、最適化された高速パスのために `evalsha` によって消費されます。

## ステータス {#status}

| ファイル | ステータス |
|---|---|
| `protocol.vr` | **regression-only** — RESP2 + RESP3 フレーミング完了 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP トランスポート、プール済みコマンドおよびパイプライン |
| `commands.vr` | **undocumented** — 一般的なコマンドをラップ済み；ロングテールは未定 — 適合性スイートはまだなし |
| `pubsub.vr` | **unverified** — publish + サブスクライバループ — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC をラップ済み；WATCH ベース CAS は未定 — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — 完全な XADD/XREAD/XREADGROUP/XACK サーフェス — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — 完全な SCRIPT LOAD/EVAL/EVALSHA サーフェス — 適合性スイートはまだなし |

## `core.cache` との統合 {#integration-with-core-cache}

`core.cache.adapters.redis` は、`CacheBackend` プロトコルを介して `core.redis` のサブセットを再公開する抽象キャッシュアダプタです。他のすべてのアダプタと同じ合成規律に従い、プロトコルレベルの関心事は `core.redis` に委譲し、上位には `CacheBackend` 形式のメソッドのみを公開します。
