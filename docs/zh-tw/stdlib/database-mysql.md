---
sidebar_position: 43
title: "core.database.mysql — 純 Verum 實作的 MySQL 8 驅動程式"
description: "純 Verum 實作的 MySQL 8 二進位協定 — 不依賴 libmysqlclient，無需 FFI 墊片。支援仿射（affine）交易、COM_STMT_PREPARE/EXECUTE 預備陳述式、caching_sha2_password 驗證、GTID 集合代數與 binlog CDC 串流。"
status: partial
status_detail: "Ring 5（領域層）。core-tests/database/mysql 中的直譯器涵蓋範圍包含 auth/caching_sha2、adapter、async_binlog、async_binlog_consumer、async_connection、async_pool、async_prepared_session、async_typed_database、binlog、binlog_rows、config、connection、decimal_codec、error、gtid、json_binary、load_data_csv、pool、prepared、stmt_cache、transaction、typed_database、typed_prepared、typed_row、wkb_decoder 與 wire/{backend, frame, frontend, types}；即時非同步 binlog 串流與網路路徑需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/zh-tw/docs/stdlib/database-mysql"
---

# `core.database.mysql` — 純 Verum 實作的 MySQL 8 驅動程式 {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5（`domain`）— 純 Verum MySQL 8.0 二進位協定驅動程式**

`core.database.mysql` — 代號 **spindle (mysql backend)** — 是 MySQL 8.0 二進位協定的純 Verum 實作。其編碼器與解碼器不使用 `libmysqlclient` FFI 墊片（shim）。這並不會移除底層[網路執行期](./net.md)的相依性。

此配接器（adapter）實作了 `core.database.common.protocol` 中定義的跨廠商協定（`Adapter`、`Connection`、仿射（`affine`）`Transaction`、`Pool`、`Row`、`Params`），使處理常式程式碼可在 SQLite / Postgres / MySQL 後端之間移植 — 請參閱[跨廠商功能對照表](./database#postgres-mysql-parity-surface)。

## 選擇 MySQL 驅動程式介面 {#choosing-a-mysql-driver-surface}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 同步查詢、`caching_sha2_password` 驗證與明確連線池 | `core.database.mysql.{connection, pool}` | `MysqlConfig`、`connect`、`MysqlConnection`、`MysqlPool`、`MySimpleQueryResult` |
| 非阻塞非同步連線、連線池、快取預備工作階段與具型別控制代碼 | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`、`AsyncMysqlPool`、`AsyncMysqlPreparedSession`、`async_mysql_database_from_pool` |
| 明確或回呼作用域交易、隔離層級與儲存點 | `core.database.mysql.transaction` | `with_transaction`、`MysqlTransaction`、`MyTxOpts`、`AsyncMysqlTxScope`、`savepoint` |
| 參數化二進位協定預備陳述式（`COM_STMT_PREPARE` / `EXECUTE`） | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`、`prepare`、`execute_prepared`、`typed_prepared_rows`、`MysqlStmtCache` |
| 大量 `LOAD DATA LOCAL INFILE`、binlog CDC 串流與 GTID 檢查點 | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`、`AsyncMysqlBinlogStream`、`attach_table_map_cache`、`GtidSet`、`parse_gtid_set`、`BinlogConfig` |
| MySQL 二進位 `DECIMAL` 與空間幾何 WKB/EWKB → GeoJSON 解碼 | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`、`decode_mysql_decimal_to_bigdecimal`、`decode_wkb`、`decode_geometry_with_srid`、`MysqlTypedRow` |
| 可於 SQLite、PostgreSQL 與 MySQL 之間移植的廠商無關程式碼 | [`core.database.common`](./database) | `Adapter`、`Connection`、`Transaction`、`Pool`、`DbError` |

## 快速入門 {#quick-start}

### 純組態建構器（無需資料庫伺服器即可執行） {#pure-mysql-config}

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

### 連線與執行查詢 {#connecting-and-querying}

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

## 架構分層 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              prepared statements (binary proto)  │
├─────────────────────────────────────────────────────────────┤
│ L5  COMMANDS             COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (default)     │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          MysqlPacket (length-prefixed)        │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                     │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream           │
└─────────────────────────────────────────────────────────────┘
```

## 開啟連線 {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` 依位置接收五個連線欄位。
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` 接收「數值型」定序（collation）ID，而非名稱 —
// 預設值為 255（utf8mb4_0900_ai_ci）。
let cfg = cfg.with_character_set(255);

// 或者，建立臨時用的本機測試實例：
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

擁有所有權的 `MysqlConfig` 實作了 `Send`，可移動至開啟連線的執行緒中。

`core.database.mysql.async_connection.connect(&cfg, capacity).await` 會在驗證完成後傳回控制代碼（handle）。其複本共用來自伺服器問候封包（server greeting）的連線 ID。背景工作執行緒（worker）會保留伺服器回傳的受影響列數。`cancel_running_query().await` 會使用原始憑證開啟第二條連線，並發送帶有該 ID 的 `KILL QUERY`。`close().await` 則會在主要工作階段上發送 `COM_QUIT`。

`with_connect_timeout_ms` 用於設定以毫秒為單位的 TCP 連線逾時預算，預設值為 10,000。連線逾時會傳回階段為 `TpConnect` 的 `DbError.TimedOut`；連線遭拒則會傳回原因為 `CekConnectRefused` 的 `DbError.ConnectionFailed`。

`AsyncMysqlPool.launch` 接收一個正數的最大連線數，以及介於 0 與該最大值之間的最小連線數。最小值為 0 時會啟動空連線池，並將第一條連線延後至實際借出（checkout）時才建立。若大小無效，會在開啟連線之前傳回配接器錯誤 `ASYNC_POOL`。

同步版 `MysqlPool` 的借出需要明確的健康歸還或捨棄釋放（healthy or discard release）。`AsyncMysqlPoolGuard` 採用不同的通道型歸還路徑；仿射（`affine`）所有權並不會建立自動清理機制。請參閱[連線池與釋放](./database#connection-pools-and-release)。

`async_mysql_database_from_pool(pool)` 會傳回 `Database<AsyncMysqlPool, DbReadWriteTx>`。從 `core.database.mysql` 掛載 `AsyncMysqlTransactions` 即可呼叫 `begin().await` 或 `begin_with_opts(&opts).await`，兩者都會傳回 `AsyncMysqlTxScope`。在 `tx.conn_ref()` 上執行陳述式，並使用 `tx.commit().await` 或 `tx.rollback().await` 結束作用域。

掛載 `AsyncMysqlReadDatabase` 以使用 `query_simple`，並掛載 `AsyncMysqlWriteDatabase` 以使用 `execute_simple`。`DbRead` 控制代碼可用於查詢資料列；啟動交易需要 `CanTx`，而執行寫入則需要 `CanWrite`。

執行簡單查詢會傳回 `MySimpleQueryResult`。呼叫 `result.rows()` 可依伺服器順序借用資料列；若無符合的資料列，則傳回空串列。

## 仿射 `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` 宣告為 `affine`，且沒有 `@must_consume` 要求：它允許至多一次消耗性使用。呼叫端必須透過 `commit_tx` 或 `rollback_tx` 明確結束手動交易，並處理傳回的錯誤。此修飾詞不會拒絕所有被遺忘的終止呼叫，也不會建立作用域離開時的自動清理機制。請參閱[交易所有權與清理限制](./database#affine-transaction)。

`with_transaction` 會在回呼傳回一般 `Ok` 結果時嘗試提交（commit），在 `Err` 時進行盡力回溯（best-effort rollback），且若回溯亦失敗，仍保留原本的主體錯誤。它不會安裝 panic 或取消防護（cancellation guard）。即使發生錯誤，終止呼叫仍會消耗權杖（token）；再次使用該連線前，請先復原或捨棄之。MySQL 專屬選項如下：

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

`MyTxOpts` 將其欄位保持私有，並透過 `my_tx_opts_default()`、`.with_isolation(...)` 與 `.with_mode(...)` 選擇隔離等級與存取模式：

| 選項 | 值 |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead`（驅動程式預設值）、`MyTkReadCommitted`、`MyTkReadUncommitted`、`MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite`（預設值）、`MyAmReadOnly` |

`MyTxOpts.begin_statements()` 會依執行順序傳回兩道命令。例如，可序列化唯讀選項會產生 `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`，接著產生 `START TRANSACTION READ ONLY`。同步驅動程式會在同一條連線上等待第一個回覆後，才發送第二道命令；非同步驅動程式則在單一 actor 請求中執行這兩個步驟。兩者皆在伺服器接受兩道命令後才傳回交易控制代碼。此隔離設定僅適用於下一筆交易。[MySQL 交易特性](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## 預備陳述式（二進位協定） {#prepared-statements-binary-protocol}

在重複查詢上比 `COM_QUERY` 文字協定快 3–5 倍，同時也是參數化數值的唯一安全介面（文字協定字串串接會引發 SQL 注入風險）。

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY（param_int 會產生 SpLongLong / MY_TYPE_LONGLONG）

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` 與 `invalidate(&sql)` 會比對原始 SQL 文字。引號內的空白字元具有意義。`insert(statement)` 會使用預備陳述式所記錄的 SQL，並傳回任何被逐出的伺服器控制代碼，交由呼叫端關閉。

`AsyncMysqlPreparedSession.query_cached` 會為單一實體連線保留預備陳述式。該連線的複本均可使用同一工作階段。若 MySQL 傳回 `ER_UNKNOWN_STMT_HANDLER` (1243)，該工作階段會重新準備 SQL，並以原始參數值重新執行一次。若再次出現 1243 或發生任何其他執行錯誤，則直接傳遞給呼叫端。

`StmtParam` 涵蓋二進位協定的型別集合：

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // 長度前綴 UTF-8
    | SpBlob(List<Byte>);    // 長度前綴原始位元組
```

`MY_TYPE_*` 常數（`MY_TYPE_TINY=0x01`、`MY_TYPE_LONGLONG=0x08`、`MY_TYPE_VAR_STRING=0xFD`、`MY_TYPE_BLOB=0xFC` 等）涵蓋欄位型別線路位元組（wire bytes）。

`typed_prepared_rows(&result, &stmt)` 會使用準備陳述式時記錄的欄位型別來轉換每一列。空結果會產生空串列。若要解碼 `parse_binary_row` 傳回的單一原始資料列，請使用 `typed_prepared_row(&row, &column_types)`。

封包讀取器會消耗每個可變寬度欄位的長度前綴。型別化解碼器會保留 NULL 位置、讀取有號整數與 IEEE 浮點數欄位，並以位元組形式傳回 BLOB 內容。字串欄位對於有效的 UTF-8 會傳回文字，其餘輸入則傳回位元組。若資料列的數值數量與欄位型別數量不符，會傳回 `PREPARED_ROW_ARITY`。尺寸不正確的數值儲存格則會傳回 `PREPARED_CELL`。

呼叫 `execute_prepared` 時若參數數量錯誤，會傳回錯誤碼為 `PARAM_COUNT_MISMATCH` 的 `DbError.Adapter`。

支援 `CAP_DEPRECATE_EOF`：MySQL 8+ 會在 `ColumnDefinitions` 之間略過中繼的 EOF 封包，因此驅動程式僅在尚未協商該能力時才條件式執行 `recv_packet` 接收 EOF。

## 解碼型別化 binlog 資料列 {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` 會讀取 binlog 欄位值的共用切片（slice）。當您擁有 `DecodedRow` 時，請將 `row.as_slice()` 傳遞給 `T.from_mysql_row`。若要解碼單一欄位，請呼叫 `decode_field<T>(row.as_slice(), index)`。索引從零開始。解碼器會收到原始資料列的單一欄位檢視。索引小於零或超過最後一個欄位時，會傳回錯誤碼為 `MYSQL_TYPED_ROW_DECODE` 的 `DbError.Adapter`。

## 空間幾何解碼（WKB / EWKB → GeoJSON） {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` 會將 MySQL `GEOMETRY` 欄位與 binlog 資料列事件中承載的二進位幾何值，解碼為 RFC 7946 GeoJSON `JsonValue` 物件（`Point`、`LineString`、`Polygon`、`MultiPoint`、`MultiLineString`、`MultiPolygon` 與 `GeometryCollection`）：

- `decode_wkb(bytes)` 與 `decode_ewkb(bytes)` 同時支援小端序（`1`）與大端序（`0`）位元組序標頭（包含混合位元組序的巢狀幾何物件）、PostGIS EWKB 高位元型別旗標（`EWKB_FLAG_Z`、`EWKB_FLAG_M`、`EWKB_FLAG_SRID`），以及 ISO WKB Z/M/ZM 偏移量（`+1000`、`+2000`、`+3000`）。
- `decode_geometry_with_srid(bytes)` 會剖析 WKB 主體前的 MySQL 4 位元組小端序 SRID 前綴，並在 SRID 非零時附加 EPSG `crs` 成員（若內部 EWKB 已包含 SRID 則予以保留）。
- 遭截斷的緩衝區、無效的位元組序標記以及未知的幾何型別代碼，皆會傳回錯誤碼為 `WKB_DECODE` 的 `DbError.Adapter`。

## 二進位十進位欄位 {#binary-decimal-fields}

`core.database.mysql.decimal_codec` 透過 `encode_mysql_decimal` 與 `encode_mysql_decimal_from_bigdecimal` 將有號的 `Decimal` 與 `BigDecimal` 值寫入 MySQL `DECIMAL(precision, scale)` 欄位。兩者皆傳回 `Bool`。它們會將多餘的小數位數向零截斷，且若整數部分超過欄位寬度則傳回 `false`。

`mysql_decimal_byte_length` 會傳回欄位大小（以位元組為單位），若宣告無效則傳回零。精確度（precision）範圍為 1 至 65，小數位數（scale）範圍為 0 至 30（且不超過精確度）。`decode_mysql_decimal_to_bigdecimal` 會保留有號係數與宣告的小數位數。欄位遭截斷、宣告無效或數字群組超出其寬度時，會傳回 `DbError`。Binlog 資料列事件使用相同的欄位解碼器。[MySQL DECIMAL 儲存格式](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` 驗證 {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — MySQL 8 預設外掛程式。驗證流程：

1. 伺服器在初始 Handshake 中發送隨機混亂挑戰（scrambled challenge）。
2. 用戶端計算 `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`。
3. 具有快取密碼驗證器的伺服器可能會傳回 `AuthMoreData(0x03)`，接著傳回 OK 封包。`AuthMoreData(0x04)` 則會要求完整驗證。驅動程式會在 TLS 內部發送密碼，或在明文連線上請求伺服器的 RSA 公鑰。

初始交握會揭露伺服器通告的驗證外掛程式。X.509 解碼器會從 DER 編碼的 RSA 公鑰中擷取無號模數（modulus）與指數（exponent）。連線驅動程式也需要 MySQL 串流配接器才能完成驗證。

## 線路協定介面 {#wire-protocol-surface}

訊框（frame）建構器與解析器位於 `core.database.mysql.wire` 之下：

| 模組 | 介面 |
|---|---|
| `wire.frame` | `try_parse_packet` 在訊框不完整時傳回 `None`。對於完整訊框，`outcome.into_parts()` 會傳回封包及要從輸入中消耗的位元組數。`MysqlPacket.sequence()` 與 `payload()` 會揭露序列位元組與酬載（payload）。 |
| `wire.frontend` | `handshake_response`、`com_query`、`com_ping`、`com_quit`、`com_init_db`、`com_reset_connection`、`com_stmt_prepare`、`com_stmt_execute`、`com_stmt_close`、`com_stmt_reset`、`auth_switch_response`、`MY_TYPE_*` 欄位型別位元組，以及二進位 EXECUTE 協定的參數編碼器 |
| `wire.backend` | `parse_initial_handshake`、`parse_ok`、`parse_err`、`parse_auth_switch`、`parse_auth_more`、`parse_column_def`、`parse_stmt_prepare_ok`、`parse_binary_row`、`classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | 能力旗標（`CAP_*`）、狀態旗標（`STATUS_*`）、`COM_*` 操作碼、`SPINDLE_CLIENT_FLAGS` |

封包解碼器在讀取標籤前會先檢查最小標頭長度（`MyFrameError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`）。若標頭遭截斷，可比對 `MyFrameError.FeShort { wanted, available }`。當標籤屬於其他封包型別時，`MyFrameError.FeUnexpectedHeader { expected, actual }` 會同時攜帶兩個線路位元組。

能力集合 `SPINDLE_CLIENT_FLAGS` 會協商全部 11 個旗標：
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH | CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB | CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF | CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`。

## 串流傳輸本機 infile {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` 會將提供的 SQL 發送至連線 actor，並等待其確認後才傳回寫入器（writer）。呼叫 `writer.cancel(&reason).await` 會將該原因傳遞給 actor，並等待獨立的取消回覆。若請求信箱或其回覆通道在開啟期間關閉，呼叫會傳回錯誤碼為 `ACTOR_CLOSED` 的 `DbError.Adapter`。

## 消耗非同步 binlog 事件 {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` 會包裝現有的串流。其 `next_change().await` 在收到結構描述（schema）時會傳回 `BcTableMap`。對於資料列事件，在相符的資料表 ID 尚未取得結構描述前會傳回 `BcRowsRaw`，取得後則傳回帶有資料列及其結構描述快照的 `BcRowsDecoded`。相同 ID 的較新資料表對應（table map）會套用至後續的資料列；較早解碼的變更仍會保留其原始快照。資料列解碼錯誤會傳回 `BcTerminated`，無關的事件則會在 `BcOther` 中保留其原始酬載。

## 非同步 binlog 關閉 {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` 及其複本共用並消耗單一事件串流。呼叫 `close().await` 會請求關閉、中斷尚未完成的 Socket 讀取，並排空未讀取的事件。每個複本都會收到相同的終止結果。`next_event_message()` 先前已回報的伺服器或解碼錯誤，也可透過 `close()` 取得。卸除（drop）最後一個控制代碼會請求關閉並中斷讀取。

當 binlog 事件佇列已滿時，背景工作執行緒會讓出（yield）執行權，直到讀取器騰出空間為止。事件會保留其線路順序。在直譯器中，從閒置的伺服器 Socket 讀取時，仍可能會佔用提交工作的執行緒。

## GTID 集合代數與從偏移量恢復複寫 {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid`（自 `core.database.mysql` 重新匯出）實作了正準 MySQL GTID 集合的解析、格式化、集合代數，以及用於 `COM_BINLOG_DUMP_GTID` 與 `ET_PREVIOUS_GTIDS` 事件的二進位線路序列化。

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // 嚴格解析：若 UUID 或區間格式錯誤則回傳 DbError
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| 項目 | 簽章／方法 | 備註 |
|---|---|---|
| `GnoInterval` | `new(start, end)`、`singleton(gno)`、`contains(&self, gno)`、`count(&self)` | 記憶體內的閉區間 `[start, end]`（`end >= start`）；於二進位線路上轉換為半開區間 `[start, end + 1)` |
| `GnoIntervalSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(gno)`、`add(iv)`、`clone()` | 每個來源 UUID 下已排序、不重疊且最大程度合併的區間集合 |
| `GtidSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(&uuid, gno)`、`add_gtid(uuid, gno)`、`add_interval(uuid, iv)`、`union(&other)`、`intersect(&other)`、`subtract(&other)`、`clone()` | 依 UUID 排序的正準集合，支援完整集合代數 |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | 來回轉換 MySQL 的 `uuid:1-100:200` 文字格式；錯誤時回報 `GTID_PARSE_BAD_UUID`、`GTID_PARSE_BAD_INTERVAL`、`GTID_PARSE_EMPTY_INTERVAL` 與 `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | 重新匯出為 `encode_gtid_wire` / `decode_gtid_wire`，用於 `COM_BINLOG_DUMP_GTID` 二進位酬載（`GTID_DECODE_TRUNCATED`、`GTID_DECODE_BAD_INTERVAL`） |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | 由 `BinlogConfig.from_gtid_set`、`BinlogConfig.try_from_gtid_text` 與 `BinlogConfig.from_gtid` 使用的結構化起始位置 |

從持久儲存體載入檢查點時，建議優先使用 `BinlogConfig.try_from_gtid_text(server_id, text)` 或 `BinlogConfig.from_gtid_set(server_id, set)`；`BinlogConfig.from_gtid` 在解析失敗時會靜默退回為空的 `GtidSet`。

## 目前限制 {#current-limitations}

* 在 `MtmDisable` 模式下，串流會直接讀寫 TCP。TLS 升級會消耗連線。加密連線需要執行期提供者（runtime provider）來處理交握與記錄操作。
* 尚未實作群組複寫（Group replication）拓撲偵測與主/從（primary/secondary）讀取路由。

另請參閱：[stdlib → database](./database.md) 以了解跨廠商介面，以及 [stdlib → database (postgres)](./database-postgres.md) 以了解姊妹實作。
