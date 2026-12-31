---
sidebar_position: 43
title: "core.database.mysql — trình điều khiển MySQL 8 thuần Verum"
description: "Triển khai thuần Verum cho giao thức nhị phân MySQL 8 — không dùng libmysqlclient, không lớp đệm FFI. Giao dịch affine, câu lệnh chuẩn bị trước COM_STMT_PREPARE/EXECUTE, xác thực caching_sha2_password, đại số tập hợp GTID và truyền luồng binlog CDC."
status: partial
status_detail: "Ring 5 (miền ứng dụng). Độ bao phủ trình thông dịch trong core-tests/database/mysql bao gồm auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder và wire/{backend, frame, frontend, types}; truyền luồng binlog bất đồng bộ trực tiếp và các đường dẫn mạng cần xác thực riêng."
locale: "vi"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/vi/docs/stdlib/database-mysql"
---

# `core.database.mysql` — trình điều khiển MySQL 8 thuần Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — Trình điều khiển giao thức nhị phân MySQL 8.0 bằng Verum thuần túy**

`core.database.mysql` — tên mã **spindle (mysql backend)** — là một triển khai
thuần Verum cho giao thức nhị phân MySQL 8.0. Bộ mã hóa và bộ giải mã của nó
không sử dụng lớp đệm FFI `libmysqlclient`. Điều này không loại bỏ các phần
phụ thuộc của [hệ thống thực thi mạng](./net.md) bên dưới.

Bộ tiếp hợp (adapter) này triển khai các giao thức liên nhà cung cấp được định nghĩa trong
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
affine, `Pool`, `Row`, `Params`) để mã xử lý có thể di chuyển linh hoạt
giữa các backend SQLite / Postgres / MySQL — xem
[bảng năng lực liên nhà cung cấp](./database#postgres-mysql-parity-surface).

## Chọn bề mặt trình điều khiển MySQL {#choosing-a-mysql-driver-surface}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Truy vấn đồng bộ, xác thực `caching_sha2_password` và pooling tường minh | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Kết nối bất đồng bộ không chặn, pool, phiên chuẩn bị trước có bộ nhớ đệm và tay cầm định kiểu | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Giao dịch tường minh hoặc theo phạm vi callback, mức độ cô lập và điểm lưu (savepoint) | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Câu lệnh chuẩn bị trước có tham số trên giao thức nhị phân (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Nạp hàng loạt `LOAD DATA LOCAL INFILE`, truyền luồng binlog CDC và đánh dấu điểm kiểm tra GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Giải mã kiểu `DECIMAL` nhị phân MySQL và hình học không gian WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Mã độc lập nhà cung cấp, khả chuyển giữa SQLite, PostgreSQL và MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Bắt đầu nhanh {#quick-start}

### Trình dựng cấu hình thuần túy (chạy được mà không cần máy chủ cơ sở dữ liệu) {#pure-mysql-config}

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

### Kết nối và chạy truy vấn {#connecting-and-querying}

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

## Các tầng kiến trúc {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API CÔNG KHAI        MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  PHIÊN LÀM VIỆC       câu lệnh chuẩn bị trước (nhị phân)  │
├─────────────────────────────────────────────────────────────┤
│ L5  LỆNH                 COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  XÁC THỰC             caching_sha2_password (mặc định)    │
├─────────────────────────────────────────────────────────────┤
│ L3  KHUNG TRUYỀN         MysqlPacket (tiền tố độ dài)        │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  qua core.net.tls                    │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  qua core.net.tcp.TcpStream          │
└─────────────────────────────────────────────────────────────┘
```

## Mở kết nối {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` nhận năm trường kết nối theo đúng vị trí.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` nhận mã collation DẠNG SỐ, không phải tên —
// mặc định là 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Hoặc dùng cho một phiên bản cục bộ dùng tạm:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Một `MysqlConfig` thuộc quyền sở hữu triển khai `Send` và có thể di chuyển sang luồng mở kết nối.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` trả về một handle sau khi xác thực. Các bản sao (clone) của nó dùng chung ID kết nối từ lời chào ban đầu của máy chủ. Worker bảo toàn số hàng bị ảnh hưởng từ máy chủ. `cancel_running_query().await` mở một kết nối thứ hai bằng thông tin xác thực ban đầu và gửi `KILL QUERY` với ID đó. `close().await` gửi `COM_QUIT` trên phiên chính.

`with_connect_timeout_ms` thiết lập ngân sách thời gian kết nối TCP tính bằng mili-giây. Mặc định là 10.000. Một lần thử kết nối hết hạn trả về `DbError.TimedOut` với pha `TpConnect`. Kết nối bị từ chối trả về `DbError.ConnectionFailed` với nguyên nhân `CekConnectRefused`.

`AsyncMysqlPool.launch` nhận một giá trị tối đa dương và một giá trị tối thiểu từ không đến mức tối đa đó. Giá trị tối thiểu bằng không khởi tạo một pool rỗng và trì hoãn kết nối đầu tiên cho đến khi mượn (checkout). Kích thước không hợp lệ trả về lỗi bộ tiếp hợp `ASYNC_POOL` trước khi mở kết nối.

Các lượt mượn từ `MysqlPool` đồng bộ yêu cầu thao tác giải phóng (release) tường minh ở trạng thái khỏe mạnh hoặc loại bỏ (discard). `AsyncMysqlPoolGuard` sử dụng một đường trả về dựa trên kênh (channel) khác; quyền sở hữu affine không thiết lập việc dọn dẹp tự động. Xem [nhóm kết nối (pool) và giải phóng](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` trả về một `Database<AsyncMysqlPool, DbReadWriteTx>`. Mount `AsyncMysqlTransactions` từ `core.database.mysql` để gọi `begin().await` hoặc `begin_with_opts(&opts).await`. Cả hai đều trả về `AsyncMysqlTxScope`. Chạy các câu lệnh trên `tx.conn_ref()` và kết thúc phạm vi bằng `tx.commit().await` hoặc `tx.rollback().await`.

Mount `AsyncMysqlReadDatabase` cho `query_simple` và `AsyncMysqlWriteDatabase` cho `execute_simple`. Một handle `DbRead` có thể truy vấn các hàng. Bắt đầu một giao dịch yêu cầu `CanTx`, và thực thi một thao tác ghi yêu cầu `CanWrite`.

Việc thực thi một truy vấn đơn giản trả về `MySimpleQueryResult`. Gọi `result.rows()` để mượn các hàng theo thứ tự của máy chủ. Một truy vấn không có hàng khớp trả về danh sách rỗng.

## `MysqlTransaction` affine {#affine-mysqltransaction}

`MysqlTransaction` được khai báo là `affine`, không có yêu cầu `@must_consume`: nó cho phép tối đa một lần sử dụng tiêu thụ. Người gọi phải kết thúc các giao dịch thủ công một cách tường minh thông qua `commit_tx` hoặc `rollback_tx` và xử lý lỗi trả về. Bổ từ này không từ chối mọi lệnh gọi kết thúc bị bỏ quên hoặc thiết lập dọn dẹp khi thoát phạm vi. Xem [quyền sở hữu giao dịch và giới hạn dọn dẹp](./database#affine-transaction).

`with_transaction` thử commit khi hàm gọi lại (callback) trả về kết quả `Ok` thông thường và rollback theo nỗ lực tốt nhất khi gặp `Err`, giữ lại lỗi gốc của thân hàm nếu rollback cũng thất bại. Nó không cài đặt bộ bảo vệ chống panic hoặc hủy bỏ (cancellation). Các lệnh gọi kết thúc tiêu thụ token ngay cả khi gặp lỗi; hãy khôi phục hoặc loại bỏ kết nối trước khi tái sử dụng. Các tùy chọn riêng cho MySQL như sau:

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

`MyTxOpts` giữ các trường ở phạm vi riêng tư và chọn mức cô lập cùng chế độ truy cập qua `my_tx_opts_default()`, `.with_isolation(...)` và `.with_mode(...)`:

| Tùy chọn | Giá trị |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (mặc định của trình điều khiển), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (mặc định), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` trả về hai lệnh theo thứ tự thực thi. Ví dụ: tùy chọn serializable read-only tạo ra `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` theo sau là `START TRANSACTION READ ONLY`. Trình điều khiển đồng bộ chờ phản hồi đầu tiên trước khi gửi lệnh thứ hai trên cùng kết nối. Trình điều khiển bất đồng bộ thực hiện cả hai bước trong một yêu cầu actor. Cả hai chỉ trả về handle giao dịch sau khi máy chủ chấp nhận cả hai lệnh. Thiết lập cô lập chỉ áp dụng cho giao dịch tiếp theo. [Đặc tả giao dịch MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Câu lệnh chuẩn bị trước (giao thức nhị phân) {#prepared-statements-binary-protocol}

Nhanh hơn 3–5× so với giao thức văn bản `COM_QUERY` trên các truy vấn lặp lại VÀ là bề mặt an toàn duy nhất cho các giá trị có tham số (việc ghép chuỗi trong giao thức văn bản tạo nguy cơ SQL injection).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int phát ra SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` và `invalidate(&sql)` so sánh văn bản SQL gốc. Khoảng trắng bên trong một giá trị được đặt trong dấu nháy có ý nghĩa phân biệt. `insert(statement)` sử dụng chuỗi SQL được ghi nhận bởi câu lệnh đã chuẩn bị và trả về bất kỳ handle máy chủ nào bị thay thế để người gọi đóng lại.

`AsyncMysqlPreparedSession.query_cached` giữ các câu lệnh chuẩn bị trước cho một kết nối vật lý. Các bản sao của kết nối đó có thể dùng chung phiên này. Nếu MySQL trả về `ER_UNKNOWN_STMT_HANDLER` (1243), phiên sẽ chuẩn bị lại SQL và thực thi lại một lần với các giá trị tham số ban đầu. Lỗi 1243 lần thứ hai hoặc bất kỳ lỗi thực thi nào khác sẽ được chuyển tới người gọi.

`StmtParam` bao phủ tập kiểu của giao thức nhị phân:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 mã hóa độ dài
    | SpBlob(List<Byte>);    // byte thô mã hóa độ dài
```

Các hằng số `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`, `MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) bao phủ các byte kiểu trường trên đường truyền.

`typed_prepared_rows(&result, &stmt)` chuyển đổi mọi hàng bằng các kiểu cột được ghi nhận khi câu lệnh được chuẩn bị. Kết quả rỗng tạo ra danh sách rỗng. Để giải mã một hàng thô đơn lẻ do `parse_binary_row` trả về, hãy dùng `typed_prepared_row(&row, &column_types)`.

Trình đọc gói tin tiêu thụ tiền tố độ dài cho từng trường có độ dài biến thiên. Bộ giải mã định kiểu bảo toàn vị trí NULL, đọc các trường số nguyên có dấu và số thực dấu phẩy động IEEE, và trả về nội dung BLOB dưới dạng các byte. Một trường chuỗi trả về văn bản đối với UTF-8 hợp lệ và trả về byte đối với đầu vào khác. Một hàng có số lượng giá trị và kiểu cột khác nhau trả về `PREPARED_ROW_ARITY`. Ô số có kích thước sai trả về `PREPARED_CELL`.

Lệnh gọi `execute_prepared` với sai số lượng tham số trả về `DbError.Adapter` kèm mã `PARAM_COUNT_MISMATCH`.

Nhận biết `CAP_DEPRECATE_EOF`: MySQL 8+ bỏ qua các gói tin EOF trung gian giữa các `ColumnDefinition`, vì vậy trình điều khiển chỉ gọi `recv_packet` có điều kiện cho một EOF khi năng lực này KHÔNG được thương lượng.

## Giải mã các hàng binlog định kiểu {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` đọc một lát cắt (slice) dùng chung gồm các giá trị cột binlog. Truyền `row.as_slice()` cho `T.from_mysql_row` khi bạn có một `DecodedRow`. Để giải mã một cột, hãy gọi `decode_field<T>(row.as_slice(), index)`. Chỉ số bắt đầu từ không. Bộ giải mã nhận một khung nhìn một cột của hàng ban đầu. Chỉ số nhỏ hơn không hoặc vượt quá cột cuối cùng trả về `DbError.Adapter` với mã `MYSQL_TYPED_ROW_DECODE`.

## Giải mã hình học không gian (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` giải mã các giá trị hình học nhị phân trong các cột `GEOMETRY` của MySQL và các sự kiện hàng binlog thành các đối tượng `JsonValue` chuẩn RFC 7946 GeoJSON (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` và `GeometryCollection`):

- `decode_wkb(bytes)` và `decode_ewkb(bytes)` xử lý cả phần đầu thứ tự byte little-endian (`1`) và big-endian (`0`) (bao gồm các hình học lồng nhau có thứ tự byte hỗn hợp), các cờ kiểu bit cao PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`), và các độ lệch ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` phân tích tiền tố SRID little-endian 4 byte của MySQL đứng trước phần thân WKB và gắn một thành phần EPSG `crs` khi SRID khác không (giữ nguyên mọi SRID EWKB bên trong nếu đã có).
- Các bộ đệm bị cắt cụt, dấu hiệu thứ tự byte không hợp lệ và mã kiểu hình học không xác định trả về `DbError.Adapter` với mã `WKB_DECODE`.

## Trường decimal nhị phân {#binary-decimal-fields}

`core.database.mysql.decimal_codec` ghi các giá trị `Decimal` và `BigDecimal` có dấu vào một trường MySQL `DECIMAL(precision, scale)` thông qua `encode_mysql_decimal` và `encode_mysql_decimal_from_bigdecimal`. Cả hai trả về một `Bool`. Chúng cắt bỏ các chữ số thập phân dư thừa hướng về không và trả về `false` nếu phần nguyên vượt quá độ rộng cột.

`mysql_decimal_byte_length` trả về kích thước trường tính bằng byte, hoặc không đối với khai báo không hợp lệ. Độ chính xác (`precision`) nằm trong khoảng từ 1 đến 65 và bậc thập phân (`scale`) từ 0 đến 30, tối đa bằng độ chính xác. `decode_mysql_decimal_to_bigdecimal` bảo toàn hệ số có dấu và bậc thập phân đã khai báo. Một trường bị cắt cụt, khai báo không hợp lệ hoặc nhóm chữ số quá lớn so với độ rộng sẽ trả về một `DbError`. Các sự kiện hàng binlog sử dụng cùng bộ giải mã trường này. [Định dạng lưu trữ DECIMAL của MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Xác thực `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — plugin mặc định của MySQL 8. Quy trình:

1. Máy chủ gửi thử thách đã xáo trộn trong gói Handshake ban đầu.
2. Máy khách tính `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Máy chủ có bộ xác minh mật khẩu đã lưu đệm có thể trả về `AuthMoreData(0x03)` theo sau là gói OK. `AuthMoreData(0x04)` yêu cầu xác thực đầy đủ. Trình điều khiển gửi mật khẩu bên trong TLS hoặc yêu cầu khóa công khai RSA của máy chủ trên kết nối văn bản thuần.

Bắt tay ban đầu để lộ plugin xác thực được máy chủ quảng bá. Bộ giải mã X.509 trích xuất mô-đun không dấu và số mũ từ khóa công khai RSA mã hóa DER. Trình điều khiển kết nối cũng yêu cầu bộ tiếp hợp luồng MySQL để hoàn tất xác thực.

## Bề mặt giao thức truyền dẫn {#wire-protocol-surface}

Các trình tạo khung và trình phân tích nằm trong `core.database.mysql.wire`:

| Mô-đun | Bề mặt |
|---|---|
| `wire.frame` | `try_parse_packet` trả về `None` khi khung chưa hoàn chỉnh. Với khung hoàn chỉnh, `outcome.into_parts()` trả về gói tin và số byte cần tiêu thụ từ đầu vào. `MysqlPacket.sequence()` và `payload()` để lộ byte thứ tự và phần tải (payload). |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, các byte kiểu trường `MY_TYPE_*`, và các bộ mã hóa tham số cho giao thức nhị phân EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Cờ năng lực (`CAP_*`), cờ trạng thái (`STATUS_*`), mã lệnh `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Bộ giải mã gói tin kiểm tra độ dài tiêu đề tối thiểu trước khi đọc thẻ của nó (`MyFrameError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`). Khớp `MyFrameError.FeShort { wanted, available }` cho tiêu đề bị cắt cụt. Khi thẻ thuộc về một loại gói tin khác, `MyFrameError.FeUnexpectedHeader { expected, actual }` mang theo cả hai byte trên đường truyền.

Tập năng lực `SPINDLE_CLIENT_FLAGS` thương lượng tất cả 11 cờ:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Truyền luồng tệp cục bộ (local infile) {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` gửi câu lệnh SQL được cung cấp đến actor kết nối và chờ xác nhận trước khi trả về một trình ghi (writer). Gọi `writer.cancel(&reason).await` chuyển lý do đó đến actor và chờ một phản hồi hủy riêng biệt. Nếu hộp thư yêu cầu hoặc kênh phản hồi của nó đóng lại trong quá trình mở, lệnh gọi trả về `DbError.Adapter` với mã `ACTOR_CLOSED`.

## Tiêu thụ sự kiện binlog bất đồng bộ {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` bọc một luồng hiện có. `next_change().await` của nó trả về `BcTableMap` khi có lược đồ (schema) đến. Đối với một sự kiện hàng, nó trả về `BcRowsRaw` cho đến khi ID bảng tương ứng có lược đồ, sau đó trả về `BcRowsDecoded` kèm các hàng và ảnh chụp (snapshot) lược đồ của chúng. Một ánh xạ bảng đến sau cho cùng ID sẽ chi phối các hàng tiếp theo. Một thay đổi đã giải mã trước đó vẫn giữ nguyên ảnh chụp ban đầu. Lỗi giải mã hàng trả về `BcTerminated`, và các sự kiện không liên quan giữ nguyên phần tải gốc trong `BcOther`.

## Tắt binlog bất đồng bộ {#asynchronous-binlog-shutdown}

Một `AsyncMysqlBinlogStream` và các bản sao của nó tiêu thụ một luồng sự kiện duy nhất. Gọi `close().await` yêu cầu tắt, ngắt thao tác đọc socket đang chờ, và xả hết các sự kiện chưa đọc. Mỗi bản sao nhận cùng kết quả kết thúc. Lỗi máy chủ hoặc lỗi giải mã đã được báo cáo bởi `next_event_message()` cũng có thể lấy từ `close()`. Hủy (drop) handle cuối cùng sẽ yêu cầu tắt và ngắt thao tác đọc.

Khi hàng đợi sự kiện binlog đầy, worker nhường quyền (yield) cho đến khi trình đọc tạo ra chỗ trống. Các sự kiện giữ nguyên thứ tự trên đường truyền. Trong trình thông dịch, việc đọc từ một socket máy chủ đang rảnh vẫn có thể chiếm dụng luồng gửi yêu cầu.

## Đại số tập hợp GTID và sao chép tiếp tục từ vị trí lệch {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (được xuất lại từ `core.database.mysql`)
hiện thực phân tích cú pháp, định dạng, đại số tập hợp và tuần tự hóa nhị phân
trên đường truyền cho tập hợp GTID MySQL chuẩn tắc đối với các sự kiện
`COM_BINLOG_DUMP_GTID` và `ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Phân tích nghiêm ngặt: trả về DbError khi UUID hoặc khoảng không hợp lệ
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Thành phần | Chữ ký / Phương thức | Ghi chú |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Khoảng đóng trong bộ nhớ `[start, end]` (`end >= start`); chuyển thành nửa mở `[start, end + 1)` trên đường truyền nhị phân |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Các khoảng đã sắp xếp, không chồng lấn, gộp tối đa theo từng UUID nguồn |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Tập hợp sắp xếp theo UUID chuẩn tắc với đại số tập hợp đầy đủ |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Khứ hồi dạng văn bản `uuid:1-100:200` của MySQL; báo các lỗi `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` và `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Được xuất lại thành `encode_gtid_wire` / `decode_gtid_wire` cho tải trọng nhị phân `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Vị trí bắt đầu có cấu trúc được tiêu thụ bởi `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` và `BinlogConfig.from_gtid` |

Hãy ưu tiên `BinlogConfig.try_from_gtid_text(server_id, text)` hoặc
`BinlogConfig.from_gtid_set(server_id, set)` khi tải các điểm kiểm tra (checkpoint)
từ bộ lưu trữ bền vững; `BinlogConfig.from_gtid` âm thầm lùi về một
`GtidSet` rỗng khi gặp lỗi phân tích cú pháp.

## Các giới hạn hiện tại {#current-limitations}

* Với `MtmDisable`, luồng đọc và ghi TCP trực tiếp. Việc nâng cấp TLS tiêu thụ kết nối. Kết nối được mã hóa yêu cầu một trình cung cấp runtime cho quá trình bắt tay và các thao tác bản ghi.
* Phát hiện tô-pô sao chép nhóm (group replication) và định tuyến đọc chính/phụ chưa được hiện thực.

Xem thêm: [stdlib → database](./database.md) cho bề mặt liên nhà cung cấp, và [stdlib → database (postgres)](./database-postgres.md) cho triển khai tương ứng.
