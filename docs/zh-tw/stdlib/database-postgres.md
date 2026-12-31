---
sidebar_position: 42
title: "core.database.postgres — 純 Verum 實作的 PostgreSQL 驅動程式"
description: "純 Verum 實作的 PostgreSQL v3 線路協定 — 不依賴 libpq，無需 FFI 墊片。支援仿射（affine）交易、查詢取消、LISTEN/NOTIFY、COPY 串流傳輸、SCRAM-SHA-256 驗證，以及具備預備陳述式快取的擴展協定。"
status: partial
status_detail: "Ring 5（領域層）。core-tests/database/postgres 中的直譯器涵蓋範圍包含 auth/scram、adapter、base_backup、composite_registry、config、connection、copy、error、extended、migrations、notify、pg_prepared_session、pg_stmt_cache、pgoutput、pipeline、pool、async_pool、replication、replication_tracker、row、stmt_cache、transaction、typed_database、typed_row、wire/* 與 async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}；即時網路 I/O 與原生 AOT 對等性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/zh-tw/docs/stdlib/database-postgres"
---

# `core.database.postgres` — 純 Verum 實作的 PostgreSQL 驅動程式 {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5（`domain`）— 純 Verum PostgreSQL v3 線路協定驅動程式**

`core.database.postgres` — 代號 **spindle (postgres backend)** — 是 PostgreSQL v3 線路協定的純 Verum 實作。協定編碼器與解碼器皆以 Verum 撰寫，無需 `libpq` FFI 墊片（shim）。這並不會移除底層[網路執行期](./net.md)的相依性。

此配接器（adapter）實作了 `core.database.common.protocol` 中定義的跨廠商協定（`Adapter`、`Connection`、仿射（`affine`）`Transaction`、`Pool`、`Row`、`Params`），使處理常式程式碼可在 SQLite / Postgres / MySQL 後端之間移植 — 請參閱[跨廠商功能對照表](./database#postgres-mysql-parity-surface)。

## 選擇 PostgreSQL 驅動程式介面 {#choosing-a-postgres-driver-surface}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 同步單連線查詢、SCRAM 驗證與明確連線池 | `core.database.postgres.{connection, pool}` | `PgConfig`、`connect`、`PgConnection`、`PgPool`、`PgRow`（`Row`）、`cancel_running_query` |
| 非阻塞非同步查詢、連線池與具型別資料庫控制代碼 | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`、`AsyncPgPool`、`AsyncPgPoolGuard`、`async_database_from_pool`、`AsyncPgPreparedSession` |
| 明確或回呼作用域的 ACID 交易與儲存點 | `core.database.postgres.transaction` | `with_transaction`、`PgTransaction`、`PgTxOpts`、`AsyncPgTxScope`、`savepoint` |
| 高吞吐量預備陳述式、用戶端管線處理與大量 `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`、`PgPipeline`、`PipelineHandle`、`copy_in`、`copy_out` |
| 即時發布／訂閱通知（`LISTEN`/`NOTIFY`）、基礎備份與邏輯 CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`、`AsyncPgListener`、`AsyncBaseBackupSession`、`AsyncPgReplicationConnection`、`decode_pgoutput`、`LsnTracker` |
| 可於 SQLite、PostgreSQL 與 MySQL 之間移植的廠商無關程式碼 | [`core.database.common`](./database) | `Adapter`、`Connection`、`Transaction`、`Pool`、`DbError` |

## 快速入門 {#quick-start}

### 純組態建構器（無需資料庫伺服器即可執行） {#pure-pg-config}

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

### 連線與執行查詢 {#connecting-and-querying}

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

## 架構分層 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  EXTENDED PROTOCOL    Parse / Bind / Execute / Sync;      │
│                          per-connection prepared cache       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, channel bind    │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          frontend / backend / message types  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                    │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream           │
└─────────────────────────────────────────────────────────────┘
```

## 開啟連線 {#opening-a-connection}

明文直譯器連線支援 SCRAM 驗證、預備查詢、二進位與文字參數、SQL 錯誤復原，以及明確關閉。遭拒的驗證與 TLS 拒絕也會釋放其 TCP Socket。

直譯器驗證涵蓋了登錄檔（registry）的 PostgreSQL 儲存路徑：跨全新處理程序的寫入與讀取、精確儲存位元組、相同重試、衝突記錄，以及在受限發佈者角色下的競爭寫入者。這確立了受測的儲存行為；完整的 HTTP 發佈、當機復原與持續的連線池工作階段重用仍須經應用程式驗證。以 PostgreSQL 為後端的登錄檔發佈尚未達到生產就緒狀態。原生編譯目前仍會拒絕跨控制流的緊密配置陣列（packed-array）讀取。TLS 連線需要另外的端對端驗證。

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` 依位置接收五個連線欄位。
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// 或者，建立臨時用的本機測試實例：
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

擁有所有權的 `PgConfig` 實作了 `Send`，可移動至開啟連線的執行緒中。

`AsyncPgPool.launch` 接收一個正數的最大連線數，以及介於 0 與該最大值之間的最小連線數。最小值為 0 時會啟動空連線池，並將第一條連線延後至實際借出（checkout）時才建立。若大小無效，會在開啟連線之前傳回配接器錯誤 `ASYNC_POOL`。

同步版 `PgPool` 的借出需要明確的健康歸還或捨棄釋放（healthy or discard release）。非同步防護（guard）具有獨立的通道型歸還路徑；其仿射（`affine`）宣告並不會建立自動清理機制。請參閱[連線池與釋放](./database#connection-pools-and-release)。

`async_database_from_pool(pool)` 會傳回 `Database<AsyncPgPool, DbReadWriteTx>`。從 `core.database.postgres` 掛載 `AsyncPgTransactions` 即可呼叫 `begin().await` 或 `begin_with_opts(&opts).await`，兩者都會傳回 `AsyncPgTxScope`。在 `tx.conn_ref()` 上執行陳述式，並使用 `tx.commit().await` 或 `tx.rollback().await` 結束作用域。

掛載 `AsyncPgReadDatabase` 以使用 `query_simple`，並掛載 `AsyncPgWriteDatabase` 以使用 `execute_simple`。`DbRead` 控制代碼可用於查詢資料列；啟動交易需要 `CanTx`，而執行寫入則需要 `CanWrite`。

## 仿射 `PgTransaction` {#affine-pgtransaction}

`PgTransaction` 遵循與 SQLite 控制代碼相同的宣告式仿射紀律：至多一次消耗性使用，且沒有 `@must_consume` 要求。呼叫端必須透過 `commit_tx` 或 `rollback_tx` 結束手動交易並處理錯誤；未使用的控制代碼不會僅因其為仿射型別而遭拒絕。請參閱[交易所有權與清理限制](./database#affine-transaction)。

`with_transaction` 會在回呼傳回 `Ok` 後嘗試提交（commit），或在 `Err` 後進行盡力回溯（best-effort rollback）。回溯失敗不會取代原本的主體錯誤。此輔助函式與仿射宣告皆不建立 panic 與取消時的清理機制。

非同步交易 API 會在連線 actor 確認 `BEGIN` 後傳回 `AsyncPgTransaction`。提交與回溯會消耗該權杖（token）。若信箱拒絕請求或回覆通道關閉，交易與儲存點（savepoint）輔助函式會傳回錯誤碼為 `ACTOR_CLOSED` 的配接器錯誤。若回覆在送出後遺失，呼叫端無法從該錯誤推斷資料庫的實際結果。

`core.database.postgres.async_connection.connect(&cfg, capacity).await` 會在伺服器進入 `ReadyForQuery` 後傳回控制代碼。其複本會將請求提交至同一個主要工作階段。`execute(&sql).await` 會傳回伺服器的命令標籤。`cancel_running_query().await` 會開啟獨立的 Socket，並發送來自 `BackendKeyData` 的處理程序 ID 與密鑰（secret）。若伺服器省略該金鑰，取消操作會傳回 `CANCEL_NO_KEY`。

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// 建議做法 — 回呼組合子。
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` 將其欄位保持私有，並透過 `pg_tx_opts_default()`、`.with_isolation(...)`、`.with_mode(...)` 與 `.with_deferrable(...)` 建構交易選項：

| 選項 | 值 |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted`（預設值）、`PgTkRepeatableRead`、`PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite`（預設值）、`PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone`（預設值）、`PgDfDeferrable`、`PgDfNotDeferrable` |

縱深防禦：`commit_tx` 會檢查 `conn.tx_status()`（由伺服器端每個 `ReadyForQuery` 驅動），若連線處於 `TxFailedTransaction`（Postgres 在發生錯誤後要求執行 ROLLBACK）或 `TxIdle`（沒有進行中的交易），便會拒絕發送命令 — 直接浮現 `DbMisuse(...)`，而非觸發無聲警告 NOTICE。

對於伺服器已結束交易的 `TxIdle` 狀態，`rollback_tx` 會立即傳回 `Ok`。否則它會發送 `ROLLBACK`（此操作可能會失敗）。即使這兩個終止函式傳回錯誤，仍會消耗該控制代碼；再次使用連線前請先復原或捨棄之，切勿嘗試重複使用該權杖。在手動程式碼中，請在傳回之前先處理查詢錯誤，避免提前使用 `?` 跳過回溯嘗試。

## 查詢取消 {#query-cancellation}

Postgres 協定 §6.1.7：取消請求必須透過*獨立的* TCP 連線傳送（原本的 Socket 正被執行中的查詢佔用）。驅動程式會從啟動時的 `BackendKeyData` 訊框擷取 `(process_id, secret_key)`，並提供兩個進入點：

```verum
// 便利函式 — 使用連線儲存的 backend_key。
conn.cancel_running_query(&"localhost", 5432)?;

// 獨立函式 — 適用於在 PgConnection 之外持有該元組的呼叫端
// （連線池保留項目、監督看門狗、稽核記錄重播）。
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

傳入 `Maybe.Some(local_addr)` 可將取消 Socket 繫結至特定本機端點；傳入 `Maybe.None` 則由作業系統選擇來源位址。兩種形式都會同時解析主機名稱與連接埠，包括 IPv6 字面值。成功傳回代表驅動程式已寫入完整請求；PostgreSQL 不會傳送回覆，且該查詢可能已經完成。

`PgConnection.cancel_running_query` 在可用時會使用主要連線的本機 IP 與 IPv6 介面範圍（interface scope）。作業系統會為取消 Socket 配置獨立的本機連接埠，使主要工作階段得以保持連線。

## LISTEN / NOTIFY {#listen-notify}

```verum
// 訂閱。
conn.listen(&"orders_channel")?;

// 發佈（依 SQL 標準對酬載進行單引號跳脫）。
conn.notify(&"orders_channel", &"order_id=42")?;

// 排空所有待處理的線路層級 NotificationResponse 項目。
let pending = conn.take_notifications();
let _pending_count = pending.len();

// 阻塞直到連線上至少收到一則通知。
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` 為內部線路訊框（其欄位為私有，且存取子的作用域僅限於 `core.database.postgres`）。若需在應用程式層級使用 `Notification` 上公開的 `channel`、`payload` 與 `sender_pid` 欄位進行發佈／訂閱，請使用 `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream`（同步）或 `connect_listener_async` / `AsyncPgListener`（非同步，請參閱[非同步監聽器與基礎備份](#asynchronous-listeners-and-base-backups)）。

實作方式：每當伺服器在查詢回合之間推送 `BmNotification(...)` 訊框時，`read_message` 會自動將其解多工至 `conn.notifications`。高層呼叫端僅會看到同步的回應串流；通知會在背景透明累積。

## COPY FROM / TO — 批次串流傳輸 {#copy-from-to-bulk-streaming}

在大量資料匯入時，比管線化的 `INSERT` 還要快 5–10 倍，因為伺服器略過了逐列的 Parse+Bind 來回行程：

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// 批次匯入 — 每個 List<Text> 項目為一列，以 Tab 分隔。
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// 批次匯出。
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

`PgConnection` 上的驅動程式方法（較底層）：

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — 自動補上換行符號結尾
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — 於串流中途中止
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS 驗證 {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` 實作了 SCRAM-SHA-256，並在驗證成功前先核對伺服器簽章。當 TLS 啟用且伺服器提供 `SCRAM-SHA-256-PLUS` 時，驅動程式會使用伺服器憑證雜湊進行通道繫結（channel binding）；若缺少憑證雜湊，驗證將會失敗。

用戶端要求依序出現的 nonce、salt 與 iteration 屬性，拒絕不支援的強制擴充與重複的驗證屬性，並要求伺服器 nonce 必須延伸用戶端 nonce。格式錯誤的挑戰會使用戶端停留在失敗狀態。獨立的密碼學測試向量涵蓋了純文字與通道繫結的證明及伺服器驗證。

明文密碼與 MD5 挑戰會在執行期遭到拒絕。使用 `trust` 的伺服器可能會在沒有密碼挑戰的情況下傳送驗證成功；請設定伺服器以要求 SCRAM。本模組不提供 `@allow_legacy_auth` 選擇加入（opt-in）機制。

`PgConfig.with_connect_timeout_ms(ms)` 會針對解析後的位址設定 TCP 連線期限。設為 0 會選擇阻塞式 TCP 連線嘗試。TLS 協商與 SCRAM 驗證會使用已連線串流的阻塞式讀寫。

`PtmDisable` 使用明文傳輸。其他模式會先在 TCP 連線上發送 `SSLRequest`。`PtmAllow` 會接受伺服器的明文拒絕。其餘模式在伺服器拒絕 TLS 時會回報 `TLS_REJECTED_BY_SERVER`。若伺服器接受但 TLS 提供者失敗，驅動程式則回報 `TLS_HANDSHAKE_FAILED`。`PtmVerifyCa` 與 `PtmVerifyFull` 皆會要求完整的憑證驗證（包含主機名稱）。

## 擴展協定 {#extended-protocol}

`core.database.postgres.extended` 涵蓋 Parse / Bind / Describe / Execute / Sync。位於 `core.database.postgres.pg_stmt_cache` 的每條連線 LRU 快取預設可容納 128 個預備陳述式。快取命中時會略過 Parse。

`PgStmtCache.lookup(&sql)` 與 `invalidate(&sql)` 會比對原始 SQL 文字。引號內的空白字元具有意義。`insert(statement)` 會使用預備陳述式所記錄的 SQL，並傳回任何被逐出的伺服器控制代碼，交由呼叫端關閉。

請將 `AsyncPgPreparedSession` 與單一實體連線（包含其非同步控制代碼的複本）搭配使用。若執行時回報 SQLSTATE `26000`（`invalid_sql_statement_name`），`query_cached` 會重新準備 SQL，並以原始型別化參數重新執行一次。若再次出現 `26000` 或發生任何其他執行錯誤，則直接傳遞給呼叫端。

### 管線批次 {#pipeline-batches}

`PgPipeline.submit` 接收編碼後的請求並傳回仿射 `PipelineHandle`。連線驅動程式會寫入帶有單一尾端 `Sync` 的批次，並依提交順序將回覆路由至對應的控制代碼。驅動連線推進（pump）後，呼叫一次 `handle.wait()` 即可取得其結果。控制代碼可以與提交時不同的順序收集。

在線路層級上，當有 `Sync` 回合尚未完成時，`flush_into` 會傳回零。`ErrorResponse` 會送達失敗的陳述式。到達 `ReadyForQuery` 時，同一批次中後續傳送的陳述式會收到 `PIPELINE_ABORTED`。在排清（flush）之後排入佇列的陳述式仍可用於下一批次。若提前出現 `ReadyForQuery` 且缺少終止回覆，受影響的陳述式會產生 `PIPELINE_INCOMPLETE`。關閉或卸除管線會喚醒所有未完成的控制代碼。

## 線路協定介面 {#wire-protocol-surface}

訊框（frame）建構器與解析器位於 `core.database.postgres.wire` 之下：

| 模組 | 介面 |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` 讀取長度前綴訊框。`into_frame()` 傳回解碼後的 `PgFrame`。`into_parts()` 傳回訊框以及從輸入消耗的位元組數（包含標籤與長度欄位）。 |
| `wire.frontend` | `startup`、`simple_query`、`parse`、`bind`、`execute`、`sync`、`flush`、`terminate`、`cancel_request`、`copy_data`、`copy_done`、`copy_fail`、SCRAM 輔助函式 |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`；`BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` 等 |
| `wire.types` | `BE_*` / `FE_*` 位元組常數、`TX_*` 狀態位元組、`AUTH_*` SASL 子代碼 |

在 `DataRow` 中，欄位長度 `-1` 表示 SQL NULL，長度 `0` 表示存在的空值。兩個資料列解碼器都會拒絕遭截斷的欄位、其他負長度，以及宣告欄位之後的多餘位元組。`parse_data_row_arena(payload, formats, arena)` 會在每次資料列的 `ArenaScope` 內執行，將每個非 NULL 欄位解碼為包裝於 `ArenaWireRow` 中的 `ArenaSlice`，存入連線的 `SpindleArena`；因此失敗的資料列會回溯其部分配置。

請使用產生這些資料列的同一個 `SpindleArena` 來讀取以 arena 為後端的資料列。由於 `SpindleArena` 委派給 `GenerationalArena` 的分塊釘選成長（chunked pinning growth）機制，擴充 arena 時會配置新的區塊並將先前的區塊就地釘選，而不會搬移或釋放先前的記憶體；因此解碼後的 `ArenaSlice` 值與 `ArenaWireRow` 結果在單列內與多列間的 arena 成長過程中，都會在其底層位址維持有效。捨棄查詢作用域（`ArenaScope.discard` / `with_query_scope`）會將快照倒回至該作用域內新增的所有區塊之前，並使該作用域內所做的配置（包含存在的空欄位）失效，同時保留先前作用域的配置仍可讀取。重置（`SpindleArena.reset()`，在連線池連線健康釋放時執行）會釋放退役區塊、重用作用中緩衝區並推進共用世代，使重置前的所有 `ArenaSlice` 與 `ArenaWireRow` 過期失效；`destroy()` 則會釋放所有區塊並使所有切片失效。若要在作用域倒回或 arena 重置後保留欄位位元組，請在切片仍有效時呼叫 `slice.to_owned(&arena)`。

## 二進位型別編解碼器 {#binary-type-codecs}

`core.database.postgres.wire.codec` 承載了 PostgreSQL 內建純量、陣列、範圍與複合型別的線路層級二進位編解碼器。編解碼器將編碼與解碼路徑分離，使參數繫結（Verum 值 → PG 位元組）與資料列解碼（PG 位元組 → Verum 值）能依各型別獨立演進。

分派表 `supports_binary` 針對二進位路徑所能承載的每個型別皆傳回 `true`；不在表中的型別會退回文字 `FmtText` 表示法，使連線不至於卡在冷門 OID 上。

### 涵蓋範圍矩陣 {#coverage-matrix}

| PG 型別 | 解碼 | 編碼 | 備註 |
|---|---|---|---|
| `BOOL` / `BYTEA` | ✓ | ✓ | 直接傳遞（Pass-through）。 |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | 網路位元組序（Network-byte-order）。 |
| `FLOAT4` / `FLOAT8` | ✓ | ✓ | IEEE 754。 |
| `TEXT` / `VARCHAR` | ✓ | ✓ | UTF-8。 |
| `UUID` | ✓ | ✓ | 16 位元組。 |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | 微秒精確度的 Postgres 紀元（epoch）。 |
| `INTERVAL` | ✓ | ✓ | `(months, days, µs)` 三元組。 |
| `JSON` / `JSONB` | ✓ | ✓ | 保留 JSONB 版本位元組。 |
| `INET` / `CIDR` | ✓ | ✓ | 家族位元組 + 前綴長度。 |
| **`NUMERIC`** | ✓ | ✓ | 整數快速路徑加上 `Decimal` / `BigDecimal` / 文字二進位編碼器。 |
| **`tsvector`** | ✓ | — | 二進位解碼；編碼於伺服器端透過 `to_tsvector` 進行。 |
| **`composite` / `record`** | ✓ | ✓ | 透過 `decode_composite` / `encode_composite` 處理每欄的 `(type_oid, ArenaSlice)`。 |
| 上述所有 `T` 的 **`array<T>`** | ✓ | ✓ | 標頭 + 逐元素分派。 |
| `range<T>` | ✓ | ✓ | `(lower, upper, flags)`。 |

線路編解碼器涵蓋 PostgreSQL 內建純量、陣列與複合型別，包括 `NUMERIC` 與 `tsvector`。對於內建型別，參數繫結會直接使用這些編解碼器，不會退回 `FmtText`。

### 數值參數 {#numeric-parameters}

整數請使用 `encode_numeric_from_int`。十進位與文字編碼器接受相同的輸出緩衝區與可變連線 arena。每個編碼器都會傳回布林值，表示參數是否已寫入。二進位解碼器則接收輸入切片及其 arena。

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### 讀取全文檢索向量 {#reading-a-text-search-vector}

呼叫 `decode_tsvector(&slice, &arena)` 並在傳回的向量上使用 `lexemes()`。每個詞位（lexeme）都會將其文字揭露為 arena 切片，並將其位置揭露為借用的序列。已剝離位置的詞位會具有空序列。PostgreSQL 的位置從 1 開始計算單字。權重 D、C、B 與 A 分別對應數值 0、1、2 與 3。

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### 複合欄位 {#composite-fields}

呼叫 `decode_composite(&slice, &arena)` 以讀取二進位記錄。解碼後的值會揭露 `field_count()` 與 `into_fields()`。每個欄位透過 `type_oid()` 提供其 PostgreSQL 型別 OID。其消耗性的 `into_parts()` 會傳回 OID 與選用的 arena 切片；缺少切片代表 SQL NULL。讀取存在的欄位時，請使用相同的 arena。

`encode_composite(buf, arena, fields)` 會透過可變 `SpindleArena` 將欄位序列寫入 `ArenaWireBuf`。

若要進行型別化存取，`decode_composite_at` 會回傳包裝了 `TypedValue.TvComposite(TypedComposite)` 的 `Result<TypedValue, DbError>`。內部的 `TypedComposite` 其 `arity()` 與 `field_at(index)` 方法會依 PostgreSQL 宣告順序揭露欄位。即使欄位值為 SQL NULL，每個欄位仍會保留其線路型別 OID。

搭配連線與 `CompositeRegistry` 使用 `populate_from_pg_type`，即可依名稱查詢欄位。非同步連線則使用 `populate_from_pg_type_async`。未限定的型別名稱會遵循連線的搜尋路徑（search path）。包含結構描述限定詞與引號的識別字會遵循 PostgreSQL 的型別名稱語法。單一目錄查詢會讀取可見型別及其排序欄位，包括零屬性複合型別的空配置。驅動程式會在解碼完每一列後註冊該快照。

當名稱存在、元數（arity）相符且該欄位的 OID 與結構描述一致時，`field_by_name` 會借用所選欄位。存在的 SQL NULL 其欄位的 `value()` 為 `Maybe.None`。若名稱缺失、元數過時或 OID 不符，查詢本身會傳回 `Maybe.None`。

## 錯誤模型 {#error-model}

後端酬載解碼器在遇到格式錯誤的回覆時會傳回 `BackendDecodeError`。驅動程式透過 `dberr_from_pg` 轉譯伺服器的 `ErrorResponse` 訊息。SQLSTATE 類別 `08` 會產生 `DbError.ConnectionFailed`，類別 `28` 會產生 `DbError.AuthFailed`。其他類別則產生帶有 SQLSTATE、伺服器訊息與選用數值陳述式位置的 `DbError.QueryFailed`。缺少或無效的 SQLSTATE 會使用 `XX000`。

當步驟失敗且清理成功時，遷移執行器（migration runner）會傳回原本的 `DbError`。若記錄失敗、回溯先前的步驟或釋放鎖定時亦發生錯誤，執行器會傳回錯誤碼為 `migration_cleanup_failed` 的配接器錯誤。其訊息會保留兩個原因並指明清理階段。此合併錯誤從 `is_retryable()` 會傳回 `false`。

## 解碼型別化線路資料列 {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` 會讀取 `TypedValue` 的共用切片與選用的資料列描述。若要解碼單一欄位，請呼叫 `decode_field<T>(cells, index, desc)`。索引從零開始。解碼器會收到原始資料列的單一欄位檢視與所提供的描述。索引小於零或超過最後一個欄位時，會傳回錯誤碼為 `TYPED_ROW_DECODE` 的 `DbError.Adapter`。

## 型別化資料列外觀 — `PgRow`（重新匯出為 `core.database.postgres.Row`） {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow`（定義於 `core.database.postgres.row`，並從傘狀模組重新匯出為 `core.database.postgres.Row`）是針對 `PgConnection.simple_query` 與 `execute_prepared_typed` 所傳回線路層級 `(RowDescription, List<WireValue>)` 配對的欄位名稱索引檢視。十一個型別化 getter 涵蓋了已註冊的 PostgreSQL 純量與文字陣列家族，並在每條路徑上提供個別 OID 防護、嚴格 NULL 紀律，以及 TEXT + BINARY 線路格式支援。

```verum
mount core.database.postgres.{Row};
// Equivalent defining path: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // 可為空的 BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // 可為空的 TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // 可為空的 BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

全部十一個型別化 getter：

| 方法 | 回傳型別 | OID 家族 | 線路格式 | NULL 處理 |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT + BINARY 匯流處理） | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT + BINARY 匯流處理） | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f`（TEXT）或 `0x00`/`0x01`（BINARY） | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f`（TEXT）或 `0x00`/`0x01`（BINARY） | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`、`INT4`、`INT8` | 十進位文字（TEXT）或符號擴展大端序（BINARY） | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`、`INT4`、`INT8` | 十進位文字（TEXT）或符號擴展大端序（BINARY） | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | 依 `bytea_output=hex` 呈現 `\x<hex>`（TEXT）或原始位元組（BINARY） | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | 依 `bytea_output=hex` 呈現 `\x<hex>`（TEXT）或原始位元組（BINARY） | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 正規化 PostgreSQL 文字或自 PG 紀元起之 int64 微秒（BINARY） | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 正規化 PostgreSQL 文字或自 PG 紀元起之 int64 微秒（BINARY） | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009)、`_varchar` (1015)、`_bpchar` (1014) | `{a,b,"c"}` 字面值（TEXT）或一維二進位陣列（空陣列可有 0 個維度） | 欄位 NULL 回傳 `DbError.DecodeFailed`；NULL 元素摺疊為 `""`，而加引號的 `"NULL"` 保留其文字 |

此外還提供內省方法：`column_count()`、`column_index(name) -> Maybe<Int>`、`is_null(name) -> Bool`，以及用於配接器接線的 `PgRow.new(description, values)`（`PgRow` 衍生了 `Clone` 與 `Debug`）。型別家族不符時透過 `DbError.DecodeFailed { fault: DecodeFault { column_index, column_name, expected_type, found_oid, detail } }` 回報錯誤；未知欄位名稱則回報帶有配接器代碼 `PG_ROW_COL_NOT_FOUND` 的 `DbError.Adapter(AdapterSpecific)`。

**NULL 紀律。** 當欄位為 SQL-NULL 時，`get_X` 會傳回錯誤；`get_X_opt` 則傳回 `Result.Ok(Maybe.None)`。查詢可為空欄位的呼叫端**必須**使用 `_opt` 形式 — 在 NULL 欄位上使用 `get_text` 屬於程式設計錯誤。

## 參數化查詢 API — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

`AsyncPgPoolGuard` 上的四個方法會先準備並執行陳述式，接著無論執行成功或發生執行錯誤皆會嘗試 `close_prepared`。每個 `PgRow` 會保留其欄位的二進位值與 SQL null。時間戳記 getter 會針對 PostgreSQL 紀元前後的微秒傳回奈秒值，並對無限大時間戳記回報解碼錯誤。請一直持有該防護直到操作完成、擷取其結果，然後在傳遞一般查詢錯誤之前明確嘗試釋放。`release().await` 不會傳回傳遞確認或健康評斷；panic 與取消清理仍受限於[連線池限制](./database#connection-pools-and-release)。

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// 擷取結果，確保一般查詢錯誤不會跳過釋放動作。
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| 方法 | 成功結果 |
|---|---|
| `query` | 以 `List<PgRow>` 傳回所有資料列。 |
| `query_one` | 第一筆 `PgRow`；若無可用資料列則回報 SQLSTATE `02000`。 |
| `query_one_opt` | 以 `Maybe<PgRow>` 傳回第一筆資料列，空結果則為 `Maybe.None`。沒有描述資訊的資料列會產生配接器錯誤。 |
| `execute_with_params` | 以 `Text` 傳回命令標籤，例如 `UPDATE 3`。 |

另提供四個無參數委派方法轉發至內部的 `AsyncPgConnection`：`execute(sql)`、`simple_query(sql)`、`ping()`、`prepare(sql)`。

**參數編碼。** 呼叫端傳入 `List<Maybe<TypedValue>>` — 通常透過 `core.database.postgres.wire.typed` 中的 `Tv*` 建構子建構。`Maybe.None` 會編碼為 SQL NULL；`Maybe.Some(value)` 則會經過個別 OID 的二進位編碼器，最終寫入 Bind 訊框的參數區段。

**結果投影。** 來自 `execute_prepared_typed` 的 `List<List<TypedValue>>` 中每個儲存格，都會透過 `core.database.postgres.wire.typed.encode_result_cells` 編碼為二進位格式的 `WireValue`（`WireFormat.FmtBinary`），並保留 SQL NULL，使 `PgRow` 能夠透過統一的 OID 檢查 getter 一致地處理簡單查詢 TEXT 結果與預備陳述式二進位結果。

## 非同步監聽器與基礎備份 {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` 會在背景工作執行緒完成驗證並組態好 Socket 後傳回控制代碼。呼叫 `subscribe(channel, capacity).await` 以建立本機接收器，然後呼叫 `listen(channel).await` 向 PostgreSQL 註冊該通道。從每則通知中讀取 `channel`、`payload` 與 `sender_pid`。

`AsyncPgListener` 在讀取下一個訊框之前，會先派送在 `LISTEN` 或 `UNLISTEN` 命令確認期間收到的通知。每個佇列仍有空間的相符訂閱者都會收到一份複本；佇列已滿時則會捨棄該訂閱者的複本。當所有命令傳送端都中斷連線時，監聽器會向 PostgreSQL 發送 `Terminate` 訊息並關閉 Socket。

每個表空間（tablespace）項目都會回報其 PostgreSQL OID（`oid`）、來源路徑（`location`），以及以 1024 位元組區塊為單位的估計大小（`size_kb`）。表空間區塊會在 `BseTsChunk { ts_idx, bytes }` 中攜帶其從零開始的索引與位元組。

複製的 `AsyncBaseBackupSession` 控制代碼共用並消耗單一事件串流。呼叫 `close().await` 會排空未讀取的事件並傳回背景工作執行緒的終止結果。即使某個讀取端已消耗了 `BseFailed`，每個控制代碼仍能取得原本的資料庫錯誤。卸除最後一個控制代碼會中斷尚未完成的 Socket 讀取。

在直譯器中，監聽器會在 Socket 讀取之間讓出執行權，因此呼叫端可以在同一條連線上進行訂閱、發送命令及接收通知。當備份事件佇列已滿時，背景工作執行緒會讓出執行權直到讀取器騰出空間。表空間區塊、資訊清單（manifest）區塊與最終事件會保留其協定順序。在直譯器中，來自備份 Socket 的未完成讀取仍可能會佔用提交工作的執行緒。

## 串流複寫 {#streaming-replication}

當 PostgreSQL 傳送 `CopyBothResponse` 時，複寫連線便會進入串流模式。第一個 WAL 訊框仍保留給讀取器取用。非同步連線的複本共用同一個 Socket，讀取操作會依需求拉取訊框。交握與命令使用同步傳輸，而閒置的串流讀取會在定時嘗試之間釋放工作階段鎖定。

`AsyncPgReplicationConnection.attach_cancellation_token` 與 `LsnTracker.attach_cancellation_token` 接收 `&CancellationToken`。呼叫端可傳入 `source.token()` 並透過 `source.cancel()` 保留控制權。連線也接受已經處於取消狀態的權杖。關閉連線會撤銷其尚未完成的註冊。

關閉運作中的複寫工作階段會發送一個 PostgreSQL `Terminate` 訊框並釋放 Socket。若寫入訊框失敗，`close().await` 會傳回傳輸錯誤。後續的讀取會回報該終止錯誤一次，然後傳回 `Maybe.None`。在共用工作階段上第二次執行關閉將會成功。

針對使用 `pgoutput` 的邏輯複寫，每筆資料列變更都會攜帶解碼該變更時生效的關聯（relation）描述。`PgoRelationCache.record` 會依關聯 ID 儲存描述子並傳回 `Shared<RelationMessage>`。查詢會共用同一個描述子。較新的結構描述宣告會取代快取項目。即使在快取釋放後，已遞交的事件仍會保留其先前的欄位名稱與型別 OID。

`decode_pgoutput` 每次讀取單一酬載。串流起始會區分第一區段與延續區段。串流中止則攜帶頂層交易 ID 與已中止的子交易 ID；從協定版本 4 起啟用平行串流時，PostgreSQL 會發送包含 WAL 位置與中止時間戳記兩者的選用 `position`。解碼器會拒絕格式錯誤的旗標、不完整的配對，以及已識別訊息上的多餘位元組，並保留未知訊息標籤的酬載。[PostgreSQL 邏輯複寫訊息格式](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html)。

當消費者收到 WAL 時呼叫 `update_received`，持久化儲存後呼叫 `confirm_flush`，下游套用後呼叫 `confirm_apply`。追蹤器會回報截至已確認排清（flush）位置為止的已套用前綴。其關閉程序會等待週期性回饋停止，並在最終狀態訊框寫入 Socket 後傳回。PostgreSQL 會在 `pg_stat_replication` 中將回報的位置揭露為 `write_lsn`、`flush_lsn` 與 `replay_lsn`。

## 目前限制 {#whats-not-in-this-module-yet}

* 連線池復原力模式（自動重連 + 重試）。
* `pgvector` 型別化編解碼器。

另請參閱：[stdlib → database](./database.md) 以了解跨廠商介面，以及 [stdlib → database (mysql)](./database-mysql.md) 以了解姊妹實作。
