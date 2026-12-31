---
sidebar_position: 43
title: "core.database.mysql — 純粋 Verum 製 MySQL 8 ドライバ"
description: "MySQL 8 バイナリプロトコルの純粋 Verum 実装 — libmysqlclient 不要、FFI シム不要。アフィントランザクション、COM_STMT_PREPARE/EXECUTE プリペアドステートメント、caching_sha2_password 認証、GTID 集合代数、および binlog CDC ストリーミング。"
status: partial
status_detail: "Ring 5（domain）。core-tests/database/mysql におけるインタープリタカバレッジには、auth/caching_sha2、adapter、async_binlog、async_binlog_consumer、async_connection、async_pool、async_prepared_session、async_typed_database、binlog、binlog_rows、config、connection、decimal_codec、error、gtid、json_binary、load_data_csv、pool、prepared、stmt_cache、transaction、typed_database、typed_prepared、typed_row、wkb_decoder、および wire/{backend, frame, frontend, types} が含まれます。ライブの非同期 binlog ストリーミングおよびネットワーク経路には個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/ja/docs/stdlib/database-mysql"
---

# `core.database.mysql` — 純粋 Verum 製 MySQL 8 ドライバ {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5（`domain`）— 純粋 Verum による MySQL 8.0 バイナリプロトコルドライバ**

`core.database.mysql`（コードネーム **spindle (mysql backend)**）は、MySQL 8.0 バイナリプロトコルの純粋 Verum 実装です。エンコーダおよびデコーダは `libmysqlclient` の FFI シムを使用しません。なお、これによって基盤となる[ネットワークランタイム](./net.md)の依存関係が取り除かれるわけではありません。

このアダプタは `core.database.common.protocol` に定義されたクロスベンダープトコル（`Adapter`、`Connection`、アフィン `Transaction`、`Pool`、`Row`、`Params`）を実装しているため、ハンドラコードは SQLite / Postgres / MySQL バックエンド間で移植可能です。[クロスベンダー機能比較表](./database#postgres-mysql-parity-surface)を参照してください。

## MySQL ドライバサーフェスの選択 {#choosing-a-mysql-driver-surface}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| 同期クエリ、`caching_sha2_password` 認証、および明示的なプーリング | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| ノンブロッキング非同期接続、プール、キャッシュ済みプリペアドセッション、および型付きハンドル | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| 明示的またはコールバックスコープのトランザクション、分離レベル、およびセーブポイント | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| パラメータ化されたバイナリプロトコルのプリペアドステートメント（`COM_STMT_PREPARE` / `EXECUTE`） | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| 一括 `LOAD DATA LOCAL INFILE`、binlog CDC ストリーミング、および GTID チェックポイント管理 | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| MySQL バイナリ `DECIMAL` および空間 WKB/EWKB → GeoJSON デコード | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| SQLite、PostgreSQL、および MySQL 間で移植可能なベンダー非依存コード | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## クイックスタート {#quick-start}

### 純粋な設定ビルダー（データベースサーバーなしで実行可能） {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### 接続とクエリの実行 {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## アーキテクチャ層 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  公開 API             MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  セッション           プリペアドステートメント（バイナリ）│
├─────────────────────────────────────────────────────────────┤
│ L5  コマンド             COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING      │
├─────────────────────────────────────────────────────────────┤
│ L4  認証                 caching_sha2_password（デフォルト） │
├─────────────────────────────────────────────────────────────┤
│ L3  ワイヤフレーム       MysqlPacket（長さプレフィックス付き）│
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  core.net.tls 経由                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  core.net.tcp.TcpStream 経由        │
└─────────────────────────────────────────────────────────────┘
```

## 接続を開く {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` は 5 つの接続フィールドを位置引数で受け取ります。
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` は名前ではなく数値の照合順序 ID を受け取ります —
// デフォルトは 255 (utf8mb4_0900_ai_ci) です。
let cfg = cfg.with_character_set(255);

// あるいは、使い捨てのローカルインスタンス向けには:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

所有された `MysqlConfig` は `Send` を実装しており、接続を開くスレッドへムーブできます。

`core.database.mysql.async_connection.connect(&cfg, capacity).await` は認証後にハンドルを返します。そのクローンはサーバのグリーティングから得た接続 ID を共有します。ワーカーはサーバ側の影響行数（affected-row count）を保持します。`cancel_running_query().await` は元の認証情報を使って 2 本目の接続を開き、その ID を指定して `KILL QUERY` を送信します。`close().await` はプライマリセッション上で `COM_QUIT` を送信します。

`with_connect_timeout_ms` は TCP 接続のタイムアウト上限をミリ秒単位で設定します。デフォルトは 10,000 です。期限切れになった接続試行はフェーズ `TpConnect` を伴う `DbError.TimedOut` を返します。拒否された接続は原因 `CekConnectRefused` を伴う `DbError.ConnectionFailed` を返します。

`AsyncMysqlPool.launch` は正の最大値と、0 からその最大値までの最小値を受け取ります。最小値 0 は空のプールを開始し、最初の接続を貸し出し（checkout）まで遅延させます。無効なサイズは接続を開く前にアダプタエラー `ASYNC_POOL` を返します。

同期版 `MysqlPool` の貸し出しでは、正常返却または破棄を明示的に行う必要があります。`AsyncMysqlPoolGuard` は異なるチャネルベースの返却パスを使用します。アフィン所有権は自動クリーンアップを確立するものではありません。[接続プールと解放](./database#connection-pools-and-release)を参照してください。

`async_mysql_database_from_pool(pool)` は `Database<AsyncMysqlPool, DbReadWriteTx>` を返します。`core.database.mysql` から `AsyncMysqlTransactions` をマウントすると、`begin().await` または `begin_with_opts(&opts).await` を呼び出せます。どちらも `AsyncMysqlTxScope` を返します。`tx.conn_ref()` 上でステートメントを実行し、`tx.commit().await` または `tx.rollback().await` でスコープを終了します。

`query_simple` には `AsyncMysqlReadDatabase` を、`execute_simple` には `AsyncMysqlWriteDatabase` をマウントしてください。`DbRead` ハンドルは行をクエリできます。トランザクションの開始には `CanTx` が、書き込みの実行には `CanWrite` が必要です。

簡易クエリを実行すると `MySimpleQueryResult` が返ります。`result.rows()` を呼び出すとサーバ順に行を借用できます。一致する行がないクエリは空のリストを返します。

## アフィン `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` は `affine` として宣言されており、`@must_consume` 要件はありません。つまり、最大 1 回の消費的使用を許可します。呼び出し側は `commit_tx` または `rollback_tx` を通じて手動トランザクションを明示的に完了させ、返されたエラーを処理する必要があります。この修飾子は、終端呼び出しの忘れをすべて拒否するわけではなく、スコープ終了時のクリーンアップを確立するものでもありません。[トランザクションの所有権とクリーンアップの制限](./database#affine-transaction)を参照してください。

`with_transaction` は、コールバックが通常の `Ok` を返した場合にコミットを試み、`Err` の場合にはベストエフォートでロールバックを行い、ロールバックも失敗したときは元の本体エラーを保持します。パニックガードやキャンセルガードは設置しません。終端呼び出しはエラー時であってもトークンを消費するため、再利用する前に接続を回復または破棄してください。MySQL 固有のオプションは次のとおりです。

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts` はフィールドを非公開に保持し、`my_tx_opts_default()`、`.with_isolation(...)`、`.with_mode(...)` を介して分離レベルとアクセスモードを選択します。

| オプション | 値 |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead`（ドライバのデフォルト）、`MyTkReadCommitted`、`MyTkReadUncommitted`、`MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite`（デフォルト）、`MyAmReadOnly` |

`MyTxOpts.begin_statements()` は 2 つのコマンドを実行順に返します。たとえばシリアライズ可能な読み取り専用オプションでは、`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` に続いて `START TRANSACTION READ ONLY` が生成されます。同期ドライバは同一接続上で 2 つ目のコマンドを送信する前に最初の応答を待ちます。非同期ドライバは 1 回のアクターリクエスト内で両方のステップを実行します。どちらも、サーバが両方のコマンドを受け入れた後にのみトランザクションハンドルを返します。分離設定は次のトランザクションにのみ適用されます。[MySQL トランザクション特性](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## プリペアドステートメント（バイナリプロトコル） {#prepared-statements-binary-protocol}

反復クエリにおいて `COM_QUERY` テキストプロトコルより 3〜5 倍高速であり、かつパラメータ化された値を安全に扱う**唯一の**公開インタフェースです（テキストプロトコルでの文字列連結は SQL インジェクションを招きます）。

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY（param_int は SpLongLong / MY_TYPE_LONGLONG を出力）

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` と `invalidate(&sql)` は元の SQL テキストを比較します。引用符で囲まれた値内部の空白も区別されます。`insert(statement)` はプリペアドステートメントに記録された SQL を使用し、追い出されたサーバハンドルがあれば呼び出し側がクローズできるようにそれを返します。

`AsyncMysqlPreparedSession.query_cached` は 1 本の物理接続に対してプリペアドステートメントを保持します。その接続のクローンも同じセッションを使用できます。MySQL が `ER_UNKNOWN_STMT_HANDLER` (1243) を返した場合、セッションは SQL を再度プリペアし、元のパラメータ値で 1 回実行します。2 回目の 1243 またはその他の実行エラーは呼び出し側へ返されます。

`StmtParam` はバイナリプロトコルの型セットを網羅します。

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 リトルエンディアン
    | SpLong(Int)            // i32 リトルエンディアン
    | SpLongLong(Int64)      // i64 リトルエンディアン
    | SpDouble(Float64)      // IEEE 754 倍精度 リトルエンディアン
    | SpFloat(Float)         // IEEE 754 単精度 リトルエンディアン
    | SpString(Text)         // 長さエンコード済み UTF-8
    | SpBlob(List<Byte>);    // 長さエンコード済み生バイト列
```

`MY_TYPE_*` 定数（`MY_TYPE_TINY=0x01`、`MY_TYPE_LONGLONG=0x08`、`MY_TYPE_VAR_STRING=0xFD`、`MY_TYPE_BLOB=0xFC` など）がフィールド型のワイヤバイトをカバーします。

`typed_prepared_rows(&result, &stmt)` は、ステートメントのプリペア時に記録されたカラム型を用いてすべての行を変換します。空の結果は空のリストになります。`parse_binary_row` が返す単一の生行をデコードするには、`typed_prepared_row(&row, &column_types)` を使用してください。

パケットリーダは各可変幅フィールドの長さプレフィックスを消費します。型付きデコーダは NULL の位置を保持し、符号付き整数および IEEE 浮動小数点フィールドを読み取り、BLOB の内容をバイト列として返します。文字列フィールドは有効な UTF-8 に対してはテキストを返し、それ以外の入力に対してはバイト列を返します。値の数とカラム型の数が異なる行は `PREPARED_ROW_ARITY` を返します。サイズが不正な数値セルは `PREPARED_CELL` を返します。

パラメータ数の誤った `execute_prepared` 呼び出しは、コード `PARAM_COUNT_MISMATCH` を伴う `DbError.Adapter` を返します。

CAP_DEPRECATE_EOF 対応: MySQL 8 以降では ColumnDefinition 間の中間 EOF パケットが省略されるため、ドライバはこのケイパビリティがネゴシエートされ**なかった**場合にのみ条件付きで EOF に対する `recv_packet` を行います。

## 型付きバイナリログ行のデコード {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` はバイナリログ（binlog）カラム値の共有スライスを読み取ります。`DecodedRow` がある場合は `row.as_slice()` を `T.from_mysql_row` に渡してください。単一のカラムをデコードするには `decode_field<T>(row.as_slice(), index)` を呼び出します。インデックスは 0 から始まります。デコーダには元の行の 1 カラム分のビューが渡されます。0 未満または最終カラムを超えるインデックスは、コード `MYSQL_TYPED_ROW_DECODE` を伴う `DbError.Adapter` を返します。

## 空間ジオメトリのデコード（WKB / EWKB → GeoJSON） {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` は、MySQL の `GEOMETRY` カラムおよびバイナリログの行イベントに含まれるバイナリジオメトリ値を、RFC 7946 GeoJSON の `JsonValue` オブジェクト（`Point`、`LineString`、`Polygon`、`MultiPoint`、`MultiLineString`、`MultiPolygon`、および `GeometryCollection`）へとデコードします：

- `decode_wkb(bytes)` および `decode_ewkb(bytes)` は、リトルエンディアン（`1`）およびビッグエンディアン（`0`）双方のバイトオーダーヘッダ（エンディアンが混在するネストされたジオメトリを含む）、PostGIS EWKB の上位ビット型フラグ（`EWKB_FLAG_Z`、`EWKB_FLAG_M`、`EWKB_FLAG_SRID`）、および ISO WKB の Z/M/ZM オフセット（`+1000`、`+2000`、`+3000`）に対応しています。
- `decode_geometry_with_srid(bytes)` は、WKB 本体の前にある MySQL 独自の 4 バイト・リトルエンディアン SRID プレフィックスをパースし、SRID が 0 以外のときに EPSG の `crs` メンバを付与します（内部の EWKB SRID がすでに存在する場合はそれを保持します）。
- 切り詰められたバッファ、無効なバイトオーダーマーカ、および不明なジオメトリ型コードは、コード `WKB_DECODE` を伴う `DbError.Adapter` を返します。

## バイナリ DECIMAL フィールド {#binary-decimal-fields}

`core.database.mysql.decimal_codec` は、`encode_mysql_decimal` および `encode_mysql_decimal_from_bigdecimal` を通じて符号付き `Decimal` および `BigDecimal` 値を MySQL の `DECIMAL(precision, scale)` フィールドへ書き込みます。どちらも `Bool` を返します。余剰の小数桁はゼロ方向へ切り捨てられ、整数部がカラム幅を超える場合は `false` を返します。

`mysql_decimal_byte_length` はフィールドサイズをバイト単位で返し、無効な宣言に対しては 0 を返します。精度（precision）は 1 から 65、スケール（scale）は 0 から 30 かつ精度以下の範囲です。`decode_mysql_decimal_to_bigdecimal` は符号付き仮数と宣言されたスケールを保持します。切り詰められたフィールド、無効な宣言、または幅に対して大きすぎる桁グループは `DbError` を返します。バイナリログの行イベントも同じフィールドデコーダを使用します。[MySQL DECIMAL ストレージ形式](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` 認証 {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — MySQL 8 のデフォルトプラグインです。
経路は次のとおりです。

1. サーバが初期ハンドシェイクでスクランブルされたチャレンジを送信します。
2. クライアントが `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)` を計算します。
3. キャッシュされたパスワード検証子を持つサーバは `AuthMoreData(0x03)` に続けて OK パケットを返すことがあります。`AuthMoreData(0x04)` は完全認証を要求します。ドライバは TLS 内部でパスワードを送信するか、平文接続上でサーバの RSA 公開鍵を要求します。

初期ハンドシェイクは、サーバが通知した認証プラグインを公開します。X.509 デコーダは DER エンコードされた RSA 公開鍵から符号なしモジュラスと指数を抽出します。また、接続ドライバは認証を完了するために MySQL ストリームアダプタを必要とします。

## ワイヤプロトコル公開インタフェース {#wire-protocol-surface}

フレームビルダーとパーサは `core.database.mysql.wire` 配下に配置されています。

| モジュール | 公開インタフェース |
|---|---|
| `wire.frame` | `try_parse_packet` はフレームが不完全な間は `None` を返します。完全なフレームに対しては、`outcome.into_parts()` がパケットと入力から消費すべきバイト数を返します。`MysqlPacket.sequence()` と `payload()` はシーケンスバイトとペイロードを公開します。 |
| `wire.frontend` | `handshake_response`、`com_query`、`com_ping`、`com_quit`、`com_init_db`、`com_reset_connection`、`com_stmt_prepare`、`com_stmt_execute`、`com_stmt_close`、`com_stmt_reset`、`auth_switch_response`、`MY_TYPE_*` フィールド型バイト、およびバイナリ EXECUTE プロトコル用パラメータエンコーダ |
| `wire.backend` | `parse_initial_handshake`、`parse_ok`、`parse_err`、`parse_auth_switch`、`parse_auth_more`、`parse_column_def`、`parse_stmt_prepare_ok`、`parse_binary_row`、`classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | ケイパビリティフラグ（`CAP_*`）、ステータスフラグ（`STATUS_*`）、`COM_*` オペコード、`SPINDLE_CLIENT_FLAGS` |

パケットデコーダはタグを読み取る前に最小ヘッダ長を検査します（`MyFrameError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します）。切り詰められたヘッダには `MyFrameError.FeShort { wanted, available }` をマッチさせてください。タグが別のパケット種別に属する場合は、`MyFrameError.FeUnexpectedHeader { expected, actual }` が両方のワイヤバイトを保持します。

ケイパビリティセット `SPINDLE_CLIENT_FLAGS` は 11 個のフラグすべてをネゴシエートします。
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## ローカルファイル読み込みのストリーミング {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` は指定された SQL を接続アクターに送信し、ライタを返す前にその確認応答（acknowledgement）を待ちます。`writer.cancel(&reason).await` を呼び出すと、その理由がアクターへ送信され、個別のキャンセル応答を待ちます。オープン中にリクエストメールボックスまたはその応答チャネルが閉じられた場合、呼び出しはコード `ACTOR_CLOSED` を伴う `DbError.Adapter` を返します。

## 非同期バイナリログイベントの消費 {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` は既存のストリームをラップします。その `next_change().await` はスキーマが到着すると `BcTableMap` を返します。行イベントに対しては、一致するテーブル ID がスキーマを持つまでは `BcRowsRaw` を返し、スキーマを取得した後は行とそのスキーマスナップショットを含む `BcRowsDecoded` を返します。同一 ID に対する後続のテーブルマップは、それ以降の行に適用されます。すでにデコード済みの変更は元のスナップショットを保持します。行のデコードエラーは `BcTerminated` を返し、関係のないイベントは元のペイロードを `BcOther` に保持します。

## 非同期バイナリログのシャットダウン {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` とそのクローンは単一のイベントストリームを消費します。`close().await` を呼び出すとシャットダウンが要求され、待機中のソケット読み取りが中断され、未読のイベントが排出されます。各クローンは同じ終端結果を受け取ります。`next_event_message()` がすでに報告したサーバエラーまたはデコードエラーは、`close()` からも取得可能です。最後のハンドルをドロップするとシャットダウンが要求され、読み取りが中断されます。

バイナリログイベントキューが満杯のとき、ワーカーはリーダーが空きを作るまでイールド（yield）します。イベントはワイヤ順序を保持します。インタプリタでは、アイドル状態のサーバソケットからの読み取りが依然として送信元スレッドを占有する場合があります。

## GTID 集合代数とオフセット再開型レプリケーション {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid`（`core.database.mysql` から再エクスポート）は、`COM_BINLOG_DUMP_GTID` および `ET_PREVIOUS_GTIDS` イベント向けの規範的な MySQL GTID 集合のパース、フォーマット、集合代数、およびバイナリワイヤシリアライズを実装します。

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // 厳密なパース: 不正な UUID や区間に対して DbError を返す
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| 項目 | シグネチャ / メソッド | 備考 |
|---|---|---|
| `GnoInterval` | `new(start, end)`、`singleton(gno)`、`contains(&self, gno)`、`count(&self)` | メモリ上の閉区間 `[start, end]`（`end >= start`）。バイナリワイヤ上では半開区間 `[start, end + 1)` に変換されます |
| `GnoIntervalSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(gno)`、`add(iv)`、`clone()` | ソース UUID ごとにソート済み・非重複・最大限にマージされた区間集合 |
| `GtidSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(&uuid, gno)`、`add_gtid(uuid, gno)`、`add_interval(uuid, iv)`、`union(&other)`、`intersect(&other)`、`subtract(&other)`、`clone()` | 完全な集合代数を備えた規範的 UUID ソート済み集合 |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | MySQL の `uuid:1-100:200` テキスト形式を往復変換。`GTID_PARSE_BAD_UUID`、`GTID_PARSE_BAD_INTERVAL`、`GTID_PARSE_EMPTY_INTERVAL`、および `GTID_PARSE_MISSING_COLON` を報告します |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | `COM_BINLOG_DUMP_GTID` バイナリペイロード向けに `encode_gtid_wire` / `decode_gtid_wire` として再エクスポート（`GTID_DECODE_TRUNCATED`、`GTID_DECODE_BAD_INTERVAL`） |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | `BinlogConfig.from_gtid_set`、`BinlogConfig.try_from_gtid_text`、および `BinlogConfig.from_gtid` が受け取る構造化された開始位置 |

永続ストレージからチェックポイントを読み込む際は `BinlogConfig.try_from_gtid_text(server_id, text)` または `BinlogConfig.from_gtid_set(server_id, set)` を使用してください。`BinlogConfig.from_gtid` はパースエラー時に暗黙のうちに空の `GtidSet` にフォールバックします。

## 現在の制限事項 {#current-limitations}

* `MtmDisable` では、ストリームは TCP を直接読み書きします。TLS アップグレードは接続を消費します。暗号化接続では、ハンドシェイクおよびレコード操作のためにランタイムプロバイダが必要です。
* グループレプリケーショントポロジ検出およびプライマリ／セカンダリ読み取りルーティングは実装されていません。

関連項目: クロスベンダー公開インタフェースについては [stdlib → database](./database.md)、姉妹実装については [stdlib → database (postgres)](./database-postgres.md) を参照してください。
