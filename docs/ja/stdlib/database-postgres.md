---
sidebar_position: 42
title: "core.database.postgres — 純粋 Verum 製 PostgreSQL ドライバ"
description: "PostgreSQL v3 ワイヤプロトコルの純粋 Verum 実装 — libpq も FFI シムも不要。アフィン・トランザクション、クエリキャンセル、LISTEN/NOTIFY、COPY ストリーミング、SCRAM-SHA-256 認証、プリペアドステートメントキャッシュ付き拡張プロトコル。"
status: partial
status_detail: "Ring 5（domain）。core-tests/database/postgres におけるインタプリタカバレッジには、auth/scram、adapter、base_backup、composite_registry、config、connection、copy、error、extended、migrations、notify、pg_prepared_session、pg_stmt_cache、pgoutput、pipeline、pool、async_pool、replication、replication_tracker、row、stmt_cache、transaction、typed_database、typed_row、wire/*、および async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database} が含まれます。ライブネットワーク I/O およびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/ja/docs/stdlib/database-postgres"
---

# `core.database.postgres` — 純粋 Verum 製 PostgreSQL ドライバ {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5（`domain`）— 純粋 Verum 製 PostgreSQL v3 ワイヤプロトコルドライバ**

`core.database.postgres`（コードネーム **spindle (postgres backend)**）は、PostgreSQL の v3 ワイヤプロトコルを純粋な Verum で実装したものです。プロトコルのエンコーダおよびデコーダは `libpq` の FFI シムを使用せずに Verum で記述されています。ただし、基盤となる[ネットワークランタイム](./net.md)自体の依存関係を取り除くものではありません。

このアダプタは `core.database.common.protocol` で定義されたベンダー共通プロトコル（`Adapter`、`Connection`、アフィンな `Transaction`、`Pool`、`Row`、`Params`）を実装しているため、ハンドラコードを SQLite / Postgres / MySQL バックエンド間で移植できます。[ベンダー共通機能表](./database#postgres-mysql-parity-surface)を参照してください。

## PostgreSQL ドライバサーフェスの選択 {#choosing-a-postgres-driver-surface}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| 同期的な単一接続クエリ、SCRAM 認証、および明示的なプーリング | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| ノンブロッキング非同期クエリ、コネクションプール、および型付きデータベースハンドル | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| 明示的またはコールバックスコープの ACID トランザクションおよびセーブポイント | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| 高スループットなプリペアドステートメント、クライアント側パイプライン、および一括 `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| リアルタイム pub/sub 通知（`LISTEN`/`NOTIFY`）、ベースバックアップ、および論理 CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| SQLite、PostgreSQL、および MySQL 間で移植可能なベンダー非依存コード | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## クイックスタート {#quick-start}

### 純粋な設定ビルダー（データベースサーバーなしで実行可能） {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### 接続とクエリの実行 {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## アーキテクチャ層 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  公開 API             PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  セッション           cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  拡張プロトコル       Parse / Bind / Execute / Sync;     │
│                          接続ごとのプリペアドキャッシュ     │
├─────────────────────────────────────────────────────────────┤
│ L4  認証                 SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  ワイヤフレーム       frontend / backend / メッセージ型  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  core.net.tls 経由                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  core.net.tcp.TcpStream 経由        │
└─────────────────────────────────────────────────────────────┘
```

## 接続の確立 {#opening-a-connection}

平文のインタプリタ接続は、SCRAM 認証、プリペアドクエリ、バイナリおよびテキストパラメータ、SQL エラーからの復旧、および明示的なクローズに対応しています。認証拒否や TLS 拒否の場合にも TCP ソケットは解放されます。

インタプリタでの検証はレジストリの PostgreSQL ストレージパスを網羅しています。すなわち、別プロセスをまたぐ書き込みと読み取り、格納バイト列の厳密な一致、同一リトライ、競合レコード、および制限付きパブリッシャーロール下での競合ライターです。これによりテスト済みのストレージ動作は確立されていますが、完全な HTTP パブリッシュ、クラッシュリカバリ、および持続的なプール済みセッションの再利用については引き続きアプリケーション側での検証が必要です。PostgreSQL ベースのレジストリパブリッシュは本番環境向けではありません。ネイティブコンパイルは依然として制御フローをまたぐパック配列の読み取りを拒否します。TLS 接続には別途エンドツーエンドの検証が必要です。

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` は 5 つの接続フィールドを位置引数として受け取ります。
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// あるいは、使い捨てのローカルインスタンス向け：
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

所有権を持つ `PgConfig` は `Send` を実装しており、接続を開くスレッドへムーブできます。

`AsyncPgPool.launch` は正の最大値と、0 からその最大値までの最小値を受け付けます。最小値に 0 を指定すると空のプールを起動し、最初の接続をチェックアウト時まで遅延させます。不正なサイズを指定すると、接続を開く前にアダプタエラー `ASYNC_POOL` を返します。

同期版の `PgPool` のチェックアウトでは、正常返却または破棄としての明示的な解放が必要です。非同期ガードにはチャネルベースの別個の返却パスがあり、そのアフィン宣言によって自動クリーンアップが保証されているわけではありません。[接続プールと解放](./database#connection-pools-and-release)を参照してください。

`async_database_from_pool(pool)` は `Database<AsyncPgPool, DbReadWriteTx>` を返します。`core.database.postgres` から `AsyncPgTransactions` をマウントすると、`begin().await` または `begin_with_opts(&opts).await` を呼び出せます。どちらも `AsyncPgTxScope` を返します。`tx.conn_ref()` 上で文を実行し、`tx.commit().await` または `tx.rollback().await` でスコープを終了してください。

`query_simple` を使う場合は `AsyncPgReadDatabase` を、`execute_simple` を使う場合は `AsyncPgWriteDatabase` をマウントしてください。`DbRead` ハンドルは行のクエリを実行できます。トランザクションの開始には `CanTx` が、書き込みの実行には `CanWrite` が必要です。

## アフィンな `PgTransaction` {#affine-pgtransaction}

`PgTransaction` は SQLite ハンドルと同じ宣言上のアフィン規律に従います。すなわち、消費的使用は最大 1 回までですが、`@must_consume` 要件はありません。呼び出し側は `commit_tx` または `rollback_tx` を通じて手動トランザクションを終了し、エラーを処理する必要があります。未使用のハンドルが単にアフィンであるという理由だけで拒否されることはありません。[トランザクションの所有権とクリーンアップの制限](./database#affine-transaction)を参照してください。

`with_transaction` は、コールバックが `Ok` を返した後にコミットを試み、`Err` を返した後にはベストエフォートのロールバックを試みます。ロールバックの失敗が元の本体エラーを上書きすることはありません。パニックやキャンセル時のクリーンアップは、このヘルパーによってもアフィン宣言によっても保証されていません。

非同期トランザクション API は、接続アクターが `BEGIN` を確認応答した後に `AsyncPgTransaction` を返します。コミットとロールバックはそのトークンを消費します。メールボックスがリクエストを拒否した場合や応答チャネルが閉じた場合、トランザクションおよびセーブポイントのヘルパーはコード `ACTOR_CLOSED` のアダプタエラーを返します。送信後に応答が失われた場合、呼び出し側はそのエラーからデータベース側の結果を推論することはできません。

`core.database.postgres.async_connection.connect(&cfg, capacity).await` は、サーバが `ReadyForQuery` に到達した後にハンドルを返します。クローンは同じプライマリセッションにリクエストを送信します。`execute(&sql).await` はサーバのコマンドタグを返します。`cancel_running_query().await` は別のソケットを開き、`BackendKeyData` から取得したプロセス ID とシークレットを送信します。サーバがこのキーを省略していた場合、キャンセルは `CANCEL_NO_KEY` を返します。

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// 推奨 — コールバックコンビネータ。
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` はフィールドを非公開に保持し、`pg_tx_opts_default()`、`.with_isolation(...)`、`.with_mode(...)`、および `.with_deferrable(...)` を介してトランザクションオプションを構築します。

| オプション | 値 |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted`（既定）、`PgTkRepeatableRead`、`PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite`（既定）、`PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone`（既定）、`PgDfDeferrable`、`PgDfNotDeferrable` |

多層防御：`commit_tx` は `conn.tx_status()`（サーバ側のすべての `ReadyForQuery` によって駆動されます）を確認し、接続が `TxFailedTransaction`（Postgres はエラー後に ROLLBACK を要求します）または `TxIdle`（進行中のトランザクションなし）の状態にある場合は実行を拒否し、暗黙的な警告 NOTICE を出す代わりに `DbMisuse(...)` を返します。

`rollback_tx` は、サーバがすでにトランザクションを終了している `TxIdle` に対しては即座に `Ok` を返します。それ以外の場合は `ROLLBACK` を送信しますが、これは失敗する可能性があります。どちらの終端関数も、エラーを返したときでさえハンドルを消費します。トークンを再利用しようとするのではなく、再利用前に接続を復旧または破棄してください。手動コードでは、途中の `?` によってロールバックの試行がスキップされないよう、リターンする前にクエリエラーを処理してください。

## クエリのキャンセル {#query-cancellation}

Postgres プロトコル §6.1.7：キャンセルは*別個*の TCP 接続で送信しなければなりません（元のソケットは実行中のクエリによって占有されているためです）。ドライバは起動時の `BackendKeyData` フレームから `(process_id, secret_key)` を記録し、2 つのエントリポイントを提供します。

```verum
// 簡易版 — 接続に保存された backend_key を使用します。
conn.cancel_running_query(&"localhost", 5432)?;

// スタンドアロン版 — PgConnection の外でタプルを保持する呼び出し側向け
// （プール予約、スーパーバイザウォッチドッグ、監査ログリプレイなど）。
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

キャンセルソケットを特定のローカルエンドポイントにバインドするには `Maybe.Some(local_addr)` を渡します。`Maybe.None` を渡すと OS が送信元アドレスを選択します。どちらの形式も IPv6 リテラルを含めホスト名とポートをまとめて解決します。成功の返却はドライバが完全なリクエストを書き込んだことを意味します。PostgreSQL は応答を返さず、クエリがすでに完了している場合もあります。

`PgConnection.cancel_running_query` は、利用可能な場合、プライマリ接続のローカル IP と IPv6 インターフェーススコープを使用します。OS はプライマリセッションの接続を維持できるよう、キャンセルソケットに別のローカルポートを割り当てます。

## LISTEN / NOTIFY {#listen-notify}

```verum
// 購読します。
conn.listen(&"orders_channel")?;

// 発行します（SQL 標準に従いペイロードをシングルクォートでエスケープします）。
conn.notify(&"orders_channel", &"order_id=42")?;

// 保留中のすべてのワイヤレベル NotificationResponse エントリを取り出します。
let pending = conn.take_notifications();
let _pending_count = pending.len();

// 接続上に少なくとも 1 件の通知が到着するまでブロックします。
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` は内部のワイヤフレームです（そのフィールドは非公開であり、アクセサは `core.database.postgres` にスコープ限定されています）。`Notification` 上の公開フィールド `channel`、`payload`、および `sender_pid` を用いたアプリケーションレベルの pub/sub には、`core.database.postgres.notify.NotifyDispatcher` / `NotificationStream`（同期）または `connect_listener_async` / `AsyncPgListener`（非同期、[非同期リスナーとベースバックアップ](#asynchronous-listeners-and-base-backups)を参照）を使用してください。

実装：`read_message` は、クエリラウンドの合間にサーバが `BmNotification(...)` フレームをプッシュするたびに、それを自動的に `conn.notifications` へ逆多重化（demux）します。上位レベルの呼び出し側には同期的なレスポンスストリームのみが見え、通知は透過的に蓄積されます。

## COPY FROM / TO — バルクストリーミング {#copy-from-to-bulk-streaming}

サーバが行ごとの Parse+Bind ラウンドトリップを省略するため、パイプライン化された `INSERT` と比べてもバルク取り込みが 5〜10 倍高速になります。

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// バルク取り込み — List<Text> の各エントリが 1 行、タブ区切り。
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// バルクエクスポート。
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

`PgConnection` 上のドライバメソッド（低レベル）：

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — 改行文字を自動付与
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — ストリーム途中での中止
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS 認証 {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` は SCRAM-SHA-256 を実装し、認証が成功する前にサーバ署名を検証します。TLS が有効であり、かつサーバが `SCRAM-SHA-256-PLUS` を提示した場合、ドライバはチャネルバインディングにサーバ証明書ハッシュを使用します。証明書ハッシュが欠落している場合、認証は失敗します。

クライアントは順序付けられた nonce・salt・iteration 属性を要求し、未対応の必須拡張や重複する認証属性を拒否し、さらにサーバの nonce がクライアントの nonce を拡張したものであることを要求します。不正な形式のチャレンジを受信すると、クライアントは失敗状態のままになります。独立した暗号テストベクタにより、通常の証明、チャネルバインドされた証明、およびサーバ検証が網羅されています。

平文パスワード（cleartext）および MD5 チャレンジは実行時に拒否されます。`trust` を使用しているサーバはパスワードチャレンジなしで認証成功を返すことができるため、サーバ側で SCRAM を要求するよう設定してください。`@allow_legacy_auth` のようなオプトイン機能はありません。

`PgConfig.with_connect_timeout_ms(ms)` は、解決済みアドレス群に対する TCP 接続のタイムアウト期限を設定します。0 を指定するとブロッキング TCP 接続試行が選択されます。TLS ネゴシエーションと SCRAM 認証は、接続済みストリームのブロッキング読み書きを使用します。

`PtmDisable` は平文を使用します。他のモードでは最初に TCP 接続上で SSLRequest を送信します。`PtmAllow` はサーバによる平文へのフォールバック拒否を受容します。残りのモードは、サーバが TLS を拒否した場合に `TLS_REJECTED_BY_SERVER` を報告します。サーバが受理したにもかかわらず TLS プロバイダが失敗した場合、ドライバは `TLS_HANDSHAKE_FAILED` を報告します。`PtmVerifyCa` と `PtmVerifyFull` のどちらも、ホスト名を含む完全な証明書検証を要求します。

## 拡張プロトコル {#extended-protocol}

`core.database.postgres.extended` は Parse / Bind / Describe / Execute / Sync を網羅しています。`core.database.postgres.pg_stmt_cache` にある接続ごとの LRU は既定で 128 個のプリペアドステートメントを保持します。キャッシュヒット時は Parse をスキップします。

`PgStmtCache.lookup(&sql)` と `invalidate(&sql)` は元の SQL テキストを比較します。クォートされた値の中の空白も区別されます。`insert(statement)` はプリペアドステートメントに記録された SQL を使用し、追い出されたサーバハンドルがあれば呼び出し側がクローズできるようそれを返します。

1 つの物理接続（その非同期ハンドルのクローンを含む）に対して 1 つの `AsyncPgPreparedSession` を使用してください。実行時に SQLSTATE `26000`（`invalid_sql_statement_name`）が報告された場合、`query_cached` は SQL を再プリペアし、元の型付きパラメータで 1 回だけ再実行します。2 回目の `26000` またはその他の実行エラーは呼び出し側へ返されます。

### パイプラインバッチ {#pipeline-batches}

`PgPipeline.submit` はエンコード済みリクエストを受け取り、アフィンな `PipelineHandle` を返します。接続ドライバは末尾に 1 つの Sync を付けたバッチを書き込み、送信順に対応するハンドルへ応答をルーティングします。接続を駆動（pump）した後、`handle.wait()` を 1 回呼び出して結果を取得してください。ハンドルは送信順とは異なる順序で回収しても構いません。

ワイヤレベルでは、Sync ラウンドが未完了の間、`flush_into` はゼロを返します。`ErrorResponse` は失敗した文に到達します。`ReadyForQuery` の時点で、同じバッチ内で後続として送信された文は `PIPELINE_ABORTED` を受け取ります。フラッシュ後にキューへ積まれた文は、次のバッチで利用可能なまま残ります。終端応答が欠落したまま早期に `ReadyForQuery` が届いた場合、影響を受けた文には `PIPELINE_INCOMPLETE` が生成されます。パイプラインをクローズまたはドロップすると、待機中のハンドルが起床されます。

## ワイヤプロトコルの公開インターフェース {#wire-protocol-surface}

フレームビルダーとパーサは `core.database.postgres.wire` 配下に配置されています。

| モジュール | 公開インターフェース |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` は長さプレフィックス付きフレームを読み取ります。`into_frame()` はデコードされた `PgFrame` を返します。`into_parts()` はフレームと、タグおよび長さフィールドを含めて消費した入力バイト数を返します。 |
| `wire.frontend` | `startup`、`simple_query`、`parse`、`bind`、`execute`、`sync`、`flush`、`terminate`、`cancel_request`、`copy_data`、`copy_done`、`copy_fail`、SCRAM ヘルパー |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`；`BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` 等 |
| `wire.types` | `BE_*` / `FE_*` バイト定数、`TX_*` ステータスバイト、`AUTH_*` SASL サブコード |

`DataRow` において、カラム長 `-1` は SQL NULL を表し、長さ `0` は空の値が存在することを表します。どちらの行デコーダも、途中で途切れたカラム、`-1` 以外の負の長さ、および宣言されたカラムの後に続く余分なバイトを拒否します。`parse_data_row_arena(payload, formats, arena)` は、非 NULL の各カラムを接続の `SpindleArena` 内に `ArenaWireRow` でラップされた `ArenaSlice` としてデコードし、行ごとの `ArenaScope` 内で実行するため、失敗した行はその部分的な割り当てをロールバックします。

アリーナを裏付けとする行は、それを生成したのと同じ `SpindleArena` を用いて読み取ってください。`SpindleArena` は `GenerationalArena` のチャンク固定拡張（chunked pinning growth）に委譲しているため、アリーナが拡張される際は既存のメモリを移動・解放するのではなく、新しいチャンクを割り当てて直前のチャンクをその場に固定します。その結果、デコード済みの `ArenaSlice` 値および `ArenaWireRow` 結果は、単一行内および複数行にわたるアリーナ拡張の前後でもそれぞれのバッキングアドレスで生存し続けます。クエリスコープを破棄する（`ArenaScope.discard` / `with_query_scope`）と、そのスコープ内で追加されたチャンクをまたいでスナップショットが巻き戻され、スコープ内で行われた割り当て（存在する空フィールドを含む）は失効する一方、それ以前のスコープの割り当ては引き続き読み取り可能なまま残ります。リセット（プールされた接続が正常に解放される際に実行される `SpindleArena.reset()`）は、リタイア済みチャンクを解放し、アクティブバッファを再利用し、共有世代を進めることでリセット前のすべての `ArenaSlice` と `ArenaWireRow` を失効させます。また、`destroy()` は全チャンクを解放してすべてのスライスを無効化します。スコープの巻き戻しやアリーナのリセット以降もカラムバイト列を保持するには、スライスが有効な間に `slice.to_owned(&arena)` を呼び出してください。

## バイナリ型コーデック {#binary-type-codecs}

`core.database.postgres.wire.codec` には、PostgreSQL の組み込みスカラ型、配列、範囲、および複合型に対応するワイヤレベルのバイナリコーデックが含まれています。コーデックはエンコードパスとデコードパスを分離しているため、パラメータバインディング（Verum 値 → PG バイト列）と行デコード（PG バイト列 → Verum 値）を型ごとに独立して発展させることができます。

ディスパッチテーブル `supports_binary` はバイナリパスで運べるすべての型に対して `true` を返します。テーブルに含まれない型はテキスト表現 `FmtText` にフォールバックするため、特殊な OID によって接続が詰まることはありません。

### カバレッジマトリクス {#coverage-matrix}

| PG 型 | デコード | エンコード | 備考 |
|---|---|---|---|
| `BOOL` / `BYTEA` | ✓ | ✓ | パススルー。 |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | ネットワークバイトオーダ。 |
| `FLOAT4` / `FLOAT8` | ✓ | ✓ | IEEE 754。 |
| `TEXT` / `VARCHAR` | ✓ | ✓ | UTF-8。 |
| `UUID` | ✓ | ✓ | 16 バイト。 |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | マイクロ秒精度の Postgres エポック。 |
| `INTERVAL` | ✓ | ✓ | `(months, days, µs)` の 3 つ組。 |
| `JSON` / `JSONB` | ✓ | ✓ | JSONB バージョンバイトを保持。 |
| `INET` / `CIDR` | ✓ | ✓ | ファミリバイト + プレフィックス。 |
| **`NUMERIC`** | ✓ | ✓ | 整数高速パスに加えて、`Decimal` / `BigDecimal` / テキストのバイナリエンコーダ。 |
| **`tsvector`** | ✓ | — | バイナリデコード。エンコードはサーバ側で `to_tsvector` を使用。 |
| **`composite` / `record`** | ✓ | ✓ | `decode_composite` / `encode_composite` によるフィールドごとの `(type_oid, ArenaSlice)`。 |
| 上記すべての `T` に対する **`array<T>`** | ✓ | ✓ | ヘッダ + 要素ごとのディスパッチ。 |
| `range<T>` | ✓ | ✓ | `(lower, upper, flags)`。 |

ワイヤコーデックは、`NUMERIC` や `tsvector` を含む PostgreSQL 組み込みのスカラ型、配列型、および複合型を網羅しています。パラメータバインディングでは、組み込み型について `FmtText` へフォールバックすることなくこれらのコーデックを使用します。

### 数値パラメータ {#numeric-parameters}

整数値には `encode_numeric_from_int` を使用してください。Decimal エンコーダとテキストエンコーダは、同じ出力バッファと可変な接続アリーナを受け取ります。それぞれパラメータが書き込まれたかどうかを示す真偽値を返します。バイナリデコーダは入力スライスとそのアリーナを受け取ります。

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### テキスト検索ベクタの読み取り {#reading-a-text-search-vector}

`decode_tsvector(&slice, &arena)` を呼び出し、返されたベクタに対して `lexemes()` を使用します。各語彙素（lexeme）は、そのテキストをアリーナスライスとして、出現位置を借用シーケンスとして公開します。位置情報が除去された（stripped）語彙素は空のシーケンスを持ちます。PostgreSQL の単語位置は 1 から数えます。重み D、C、B、A はそれぞれ値 0、1、2、3 を持ちます。

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### 複合型フィールド {#composite-fields}

バイナリレコードを読み取るには `decode_composite(&slice, &arena)` を呼び出します。デコードされた値は `field_count()` と `into_fields()` を公開します。各フィールドは `type_oid()` によってその PostgreSQL 型 OID を提供します。消費型の `into_parts()` は、OID と省略可能なアリーナスライスを返します。スライスが不在の場合は SQL NULL を意味します。存在するフィールドを読み取る際は同じアリーナを使用してください。

`encode_composite(buf, arena, fields)` は可変な `SpindleArena` を通じて一連のフィールドを `ArenaWireBuf` に書き込みます。

型付きアクセスには、`decode_composite_at` が `TypedValue.TvComposite(TypedComposite)` をラップした `Result<TypedValue, DbError>` を返します。内側の `TypedComposite` の `arity()` メソッドと `field_at(index)` メソッドは、PostgreSQL の宣言順でフィールドを公開します。各フィールドは値が SQL NULL であってもワイヤ型 OID を保持します。

名前でフィールドを検索するには、接続と `CompositeRegistry` を用いて `populate_from_pg_type` を使用してください。非同期接続では `populate_from_pg_type_async` を使用します。修飾されていない型名は接続の `search_path` に従います。スキーマ修飾された識別子やクォートされた識別子は PostgreSQL の型名構文に従います。単一のカタログクエリによって、属性数がゼロの複合型の空レイアウトを含め、可視な型とその順序付きフィールド群が読み取られます。ドライバはすべての行をデコードした後にスナップショットを登録します。

`field_by_name` は、名前が存在し、アリティ（フィールド数）が一致し、かつそのフィールドの OID がスキーマと一致する場合に、選択されたフィールドを借用します。存在する SQL NULL は、`value()` が `Maybe.None` を返すフィールドとなります。名前が存在しない、アリティが古い、または OID が一致しない場合は、検索自体が `Maybe.None` を返します。

## エラーモデル {#error-model}

バックエンドペイロードデコーダは、不正な応答に対して `BackendDecodeError` を返します。ドライバは `dberr_from_pg` を通じてサーバの `ErrorResponse` メッセージを変換します。SQLSTATE クラス `08` は `DbError.ConnectionFailed` を生成し、クラス `28` は `DbError.AuthFailed` を生成します。その他のクラスは、SQLSTATE、サーバメッセージ、および省略可能な数値の文内位置を含む `DbError.QueryFailed` を生成します。SQLSTATE が欠落または不正な場合は `XX000` が使用されます。

マイグレーションランナーは、ステップが失敗してクリーンアップが成功した場合は元の `DbError` を返します。失敗の記録、先行ステップのロールバック、またはロックの解放も失敗した場合、ランナーはコード `migration_cleanup_failed` のアダプタエラーを返します。そのメッセージは両方の原因を保持し、クリーンアップフェーズの名前を示します。この複合エラーは `is_retryable()` から `false` を返します。

## 型付きワイヤ行のデコード {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` は、`TypedValue` の共有スライスと省略可能な行記述を読み取ります。1 つのカラムをデコードするには `decode_field<T>(cells, index, desc)` を呼び出してください。インデックスは 0 から始まります。デコーダは元の行の 1 カラム分のビューと、渡された記述を受け取ります。0 未満または最終カラムを超えるインデックスを指定すると、コード `TYPED_ROW_DECODE` の `DbError.Adapter` を返します。

## 型付き行ファサード — `PgRow`（`core.database.postgres.Row` として再エクスポート） {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow`（`core.database.postgres.row` で定義され、アンブレラモジュールから `core.database.postgres.Row` として再エクスポート）は、`PgConnection.simple_query` および `execute_prepared_typed` が返すワイヤレベルの `(RowDescription, List<WireValue>)` ペアに対する、カラム名をキーとしたビューです。11 個の型付きゲッターが登録済みの PostgreSQL スカラ型およびテキスト配列ファミリをカバーしており、すべてのパスで OID ごとのガード、厳格な NULL 規律、および TEXT + BINARY ワイヤフォーマットの両方に対応しています。

```verum
mount core.database.postgres.{Row};
// 同等の定義元パス: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // NULL 許容 BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // NULL 許容 TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // NULL 許容 BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

11 個の型付きゲッターすべて：

| メソッド | 戻り値型 | OID ファミリ | ワイヤフォーマット | NULL の扱い |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT + BINARY を統一処理） | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT + BINARY を統一処理） | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f`（TEXT）または `0x00`/`0x01`（BINARY） | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f`（TEXT）または `0x00`/`0x01`（BINARY） | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`、`INT4`、`INT8` | 10 進テキスト（TEXT）または符号拡張ビッグエンディアン（BINARY） | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`、`INT4`、`INT8` | 10 進テキスト（TEXT）または符号拡張ビッグエンディアン（BINARY） | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `bytea_output=hex` に準じた `\x<hex>`（TEXT）または生バイト列（BINARY） | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `bytea_output=hex` に準じた `\x<hex>`（TEXT）または生バイト列（BINARY） | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 正規化された PostgreSQL テキストまたは PG エポックからの int64 µs（BINARY） | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 正規化された PostgreSQL テキストまたは PG エポックからの int64 µs（BINARY） | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009)、`_varchar` (1015)、`_bpchar` (1014) | `{a,b,"c"}` リテラル（TEXT）または 1 次元バイナリ配列（空配列は次元数 0 の場合あり） | カラム NULL では `DbError.DecodeFailed`。NULL 要素は `""` になり、クォートされた `"NULL"` はそのテキストを保持 |

加えてイントロスペクション用として、`column_count()`、`column_index(name) -> Maybe<Int>`、`is_null(name) -> Bool`、およびアダプタ配線用の `PgRow.new(description, values)` があります（`PgRow` は `Clone` と `Debug` を導出します）。型ファミリの不一致に対しては `DbError.DecodeFailed { fault: DecodeFault { column_index, column_name, expected_type, found_oid, detail } }` を返し、未知のカラム名に対してはアダプタコード `PG_ROW_COL_NOT_FOUND` を伴う `DbError.Adapter(AdapterSpecific)` を返します。

**NULL 規律。** `get_X` はカラムが SQL-NULL の場合にエラーを返し、`get_X_opt` は `Result.Ok(Maybe.None)` を返します。NULL 許容カラムをクエリする呼び出し側は**必ず** `_opt` 形式を使用しなければなりません。NULL カラムに対して `get_text` を使用するのはプログラマの誤りです。

## パラメータ化クエリ API — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

`AsyncPgPoolGuard` の 4 つのメソッドは、文をプリペアして実行した後、実行結果と実行エラーのどちらの場合でも `close_prepared` を試行します。各 `PgRow` はそのカラムのバイナリ値と SQL NULL を保持します。タイムスタンプゲッターは PostgreSQL エポック前後のマイクロ秒に対してナノ秒を返し、無限大のタイムスタンプに対してはデコードエラーを報告します。操作が完了するまでガードを保持してその結果を受け取り、通常のクエリエラーを伝播する前に必ず明示的な解放を試みてください。`release().await` は配信確認や健全性判定を返しません。パニックやキャンセル時のクリーンアップは引き続き[プールの制限事項](./database#connection-pools-and-release)に従います。

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// 通常のクエリエラーで解放がスキップされないよう、結果を一旦受け取ります。
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| メソッド | 成功時の結果 |
|---|---|
| `query` | すべての行を `List<PgRow>` として返します。 |
| `query_one` | 最初の `PgRow` を返します。行が 1 件もない場合は SQLSTATE `02000` を報告します。 |
| `query_one_opt` | 最初の行を `Maybe<PgRow>` として返し、結果が空の場合は `Maybe.None` を返します。記述なしで行が返された場合はアダプタエラーを生成します。 |
| `execute_with_params` | `UPDATE 3` などのコマンドタグを `Text` として返します。 |

さらに、内側の `AsyncPgConnection` へ転送する 4 つのパラメータなし委譲メソッド、`execute(sql)`、`simple_query(sql)`、`ping()`、`prepare(sql)` があります。

**パラメータエンコード。** 呼び出し側は通常 `core.database.postgres.wire.typed` の `Tv*` コンストラクタで構築した `List<Maybe<TypedValue>>` を渡します。`Maybe.None` は SQL NULL としてエンコードされ、`Maybe.Some(value)` は OID ごとのバイナリエンコーダを通って Bind フレームのパラメータセクションに出力されます。

**結果の射影。** `execute_prepared_typed` が返す `List<List<TypedValue>>` の各セルは、`core.database.postgres.wire.typed.encode_result_cells` によって SQL NULL を保持したままバイナリ形式の `WireValue`（`WireFormat.FmtBinary`）にエンコードされるため、`PgRow` は統合された OID チェック付きゲッターを通じて簡易クエリの TEXT 結果とプリペアドステートメントのバイナリ結果の両方を処理します。

## 非同期リスナーとベースバックアップ {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` は、ワーカーが認証およびソケット設定を完了した後にハンドルを返します。`subscribe(channel, capacity).await` を呼び出してローカル受信側を作成し、次に `listen(channel).await` を呼び出して PostgreSQL にチャネルを登録してください。各通知から `channel`、`payload`、および `sender_pid` を読み取れます。

`AsyncPgListener` は、`LISTEN` または `UNLISTEN` コマンドの確認応答中に受信した通知を、次のフレームを読み取る前に配信します。キューに空きがある一致するすべての購読者がコピーを受け取ります。キューが満杯の場合、その購読者のコピーは破棄されます。すべてのコマンド送信側が切断されると、リスナーは PostgreSQL に `Terminate` メッセージを送信してソケットを閉じます。

各テーブルスペースエントリは、その PostgreSQL OID（`oid`）、ソースパス（`location`）、および 1024 バイトブロック単位の推定サイズ（`size_kb`）を報告します。テーブルスペースチャンクは、0 始まりのインデックスとバイト列を `BseTsChunk { ts_idx, bytes }` に保持します。

クローンされた `AsyncBaseBackupSession` ハンドルは単一のイベントストリームを消費します。`close().await` を呼び出すと未読のイベントを排出し、ワーカーの終了結果を返します。1 つのリーダーが `BseFailed` を消費した後であっても、すべてのハンドルが元のデータベースエラーを取得できます。最後のハンドルがドロップされると、実行中のソケット読み取りが中断されます。

インタプリタでは、リスナーはソケット読み取りの合間に yield するため、呼び出し側は同じ接続上で購読、コマンド発行、および通知の受信を行えます。バックアップイベントキューが満杯の場合、ワーカーはリーダーが空きを作るまで yield します。テーブルスペースチャンク、マニフェストチャンク、および最終イベントはプロトコル順序を保持します。インタプリタにおいて、バックアップソケットからの未完了の読み取りが送信元スレッドを占有し続ける場合があります。

## ストリーミングレプリケーション {#streaming-replication}

レプリケーション接続は、PostgreSQL が `CopyBothResponse` を送信した時点でストリーミングモードに入ります。最初の WAL フレームもリーダーから引き続き読み取り可能です。非同期接続のクローンはソケットを共有します。読み取りはオンデマンドでフレームを引き出します。ハンドシェイクとコマンドは同期トランスポートを使用し、アイドル時のストリーミング読み取りはタイムアウト付き試行の合間にセッションロックを解放します。

`AsyncPgReplicationConnection.attach_cancellation_token` と `LsnTracker.attach_cancellation_token` は `&CancellationToken` を受け取ります。呼び出し側は `source.token()` を渡し、`source.cancel()` を通じて制御を保持できます。接続はすでにキャンセル済みのトークンも受け付けます。接続を閉じると、未処理の登録は取り下げられます。

稼働中のレプリケーションセッションを閉じると、PostgreSQL の `Terminate` フレームを 1 つ送信してソケットを解放します。フレームの書き込みに失敗した場合、`close().await` はトランスポートエラーを返します。後続の読み取りは終了エラーを 1 回報告した後、`Maybe.None` を返します。共有セッションに対する 2 回目のクローズは成功します。

`pgoutput` を用いた論理レプリケーションでは、各行変更はその変更がデコードされた時点で有効なリレーション記述を保持します。`PgoRelationCache.record` はリレーション ID ごとに記述子を格納し、`Shared<RelationMessage>` を返します。検索はその同じ記述子を共有します。後続のスキーマ通知はキャッシュエントリを置き換えます。すでに配信済みのイベントは、キャッシュが解放された後であっても以前のカラム名と型 OID を保持します。

`decode_pgoutput` は一度に 1 つのペイロードを読み取ります。ストリーム開始メッセージは最初のセグメントと継続セグメントを区別します。ストリーム中止メッセージはトップレベルトランザクション ID と中止されたサブトランザクション ID を保持します。その省略可能な `position` には WAL 位置と中止タイムスタンプの両方が含まれます。PostgreSQL はプロトコルバージョン 4 以降で並列ストリーミングが有効な場合にこのペアを送信します。デコーダは不正なフラグ、不完全なペア、および認識されたメッセージにおける余分なバイトを拒否します。未知のメッセージタグのペイロードは保持されます。[PostgreSQL 論理レプリケーションメッセージ形式](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html)。

コンシューマが WAL を受信した時点で `update_received` を、永続ストレージへのフラッシュ完了後に `confirm_flush` を、下流への適用後に `confirm_apply` を呼び出してください。トラッカーは確認済みフラッシュ位置までの適用済みプレフィックスを報告します。そのシャットダウン処理は定期的なフィードバックの停止を待ち、最終ステータスフレームがソケットに書き込まれた時点で完了します。PostgreSQL は報告されたこれらの位置を `pg_stat_replication` の `write_lsn`、`flush_lsn`、および `replay_lsn` として公開します。

## 現在の制限事項 {#whats-not-in-this-module-yet}

* 接続プールのレジリエンスパターン（自動再接続およびリトライ）。
* `pgvector` の型付きコーデック。

関連項目：ベンダー共通のインターフェースについては [stdlib → database](./database.md) を、姉妹実装については [stdlib → database (mysql)](./database-mysql.md) を参照してください。
