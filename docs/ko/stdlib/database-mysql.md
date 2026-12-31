---
sidebar_position: 43
title: "core.database.mysql — 순수 Verum MySQL 8 드라이버"
description: "libmysqlclient나 FFI 심(shim) 없이 구현한 순수 Verum 기반 MySQL 8 바이너리 프로토콜 드라이버입니다. 아핀 트랜잭션, COM_STMT_PREPARE/EXECUTE 프리페어드 스테이트먼트, caching_sha2_password 인증, GTID 집합 대수 및 binlog CDC 스트리밍을 지원합니다."
status: partial
status_detail: "Ring 5(도메인). core-tests/database/mysql의 인터프리터 커버리지에는 auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder 및 wire/{backend, frame, frontend, types}가 포함되며, 실시간 비동기 binlog 스트리밍 및 네트워크 경로는 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/ko/docs/stdlib/database-mysql"
---

# `core.database.mysql` — 순수 Verum MySQL 8 드라이버 {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — 순수 Verum MySQL 8.0 바이너리 프로토콜 드라이버**

`core.database.mysql`(코드명 **spindle (mysql backend)**)은
MySQL 8.0 바이너리 프로토콜의 순수 Verum 구현입니다. 인코더와 디코더는
`libmysqlclient` FFI 심(shim)을 사용하지 않습니다. 다만 기반이 되는
[네트워크 런타임](./net.md)의 의존성까지 제거되는 것은 아닙니다.

이 어댑터는 `core.database.common.protocol`에 정의된 크로스 벤더 프로토콜
(`Adapter`, `Connection`, 아핀 `Transaction`, `Pool`, `Row`, `Params`)을
구현하므로, 핸들러 코드는 SQLite / Postgres / MySQL 백엔드 전반에서 이식 가능합니다.
자세한 내용은 [크로스 벤더 기능 표](./database#postgres-mysql-parity-surface)를 참고하십시오.

## MySQL 드라이버 표면 선택하기 {#choosing-a-mysql-driver-surface}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 동기 쿼리, `caching_sha2_password` 인증 및 명시적 커넥션 풀링 | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| 논블로킹 비동기 연결, 커넥션 풀, 캐시된 프리페어드 세션 및 타입 지정 핸들 | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| 명시적 또는 콜백 범위 트랜잭션, 격리 수준 및 세이브포인트 | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| 매개변수화된 바이너리 프로토콜 프리페어드 스테이트먼트(`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| 대량 `LOAD DATA LOCAL INFILE`, binlog CDC 스트리밍 및 GTID 체크포인팅 | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| MySQL 바이너리 `DECIMAL` 및 공간 WKB/EWKB → GeoJSON 디코딩 | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| SQLite, PostgreSQL, MySQL 전반에 이식 가능한 벤더 중립 코드 | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## 빠른 시작 {#quick-start}

### 순수 설정 빌더 (데이터베이스 서버 없이 실행 가능) {#pure-mysql-config}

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

### 연결 및 쿼리 실행 {#connecting-and-querying}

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

## 아키텍처 계층 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              프리페어드 스테이트먼트(바이너리 프로토콜) │
├─────────────────────────────────────────────────────────────┤
│ L5  COMMANDS             COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (기본값)       │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          MysqlPacket (길이 접두사 프레임)     │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  core.net.tls 경유                    │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  core.net.tcp.TcpStream 경유          │
└─────────────────────────────────────────────────────────────┘
```

## 연결 열기 {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new`는 다섯 개의 연결 필드를 위치 인자로 받습니다.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set`은 이름이 아니라 숫자 콜레이션 ID를 받습니다 —
// 기본값은 255 (utf8mb4_0900_ai_ci)입니다.
let cfg = cfg.with_character_set(255);

// 또는 일회성 로컬 인스턴스용 설정:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

소유된 `MysqlConfig`는 `Send`를 구현하며 연결을 여는 스레드로 이동할 수 있습니다.

`core.database.mysql.async_connection.connect(&cfg, capacity).await`는 인증 완료 후
핸들을 반환합니다. 복제된 핸들은 서버 인사(greeting) 패킷에서 받은 연결 ID를 공유합니다.
워커는 서버의 영향받은 행(affected-row) 수를 보존합니다. `cancel_running_query().await`는
기존 자격 증명을 사용해 두 번째 연결을 열고 해당 ID와 함께 `KILL QUERY`를 전송합니다.
`close().await`는 기본 세션에서 `COM_QUIT`을 전송합니다.

`with_connect_timeout_ms`는 밀리초 단위로 TCP 연결 제한 시간을 설정합니다. 기본값은
10,000입니다. 제한 시간이 만료된 연결 시도는 `TpConnect` 단계와 함께 `DbError.TimedOut`을
반환합니다. 거부된 연결은 `CekConnectRefused` 원인과 함께 `DbError.ConnectionFailed`를
반환합니다.

`AsyncMysqlPool.launch`는 양수인 최댓값과 0 이상 최댓값 이하인 최솟값을 받습니다.
최솟값이 0이면 빈 풀로 시작하여 첫 번째 체크아웃 시점까지 연결 생성을 지연합니다.
크기가 유효하지 않으면 연결을 열기 전에 어댑터 오류 `ASYNC_POOL`을 반환합니다.

동기식 `MysqlPool` 체크아웃은 정상 반납(healthy) 또는 폐기(discard) 해제를 명시적으로
호출해야 합니다. `AsyncMysqlPoolGuard`는 이와 다른 채널 기반 반환 경로를 사용하며,
아핀 소유권이 자동 정리를 보장하지는 않습니다. 자세한 내용은
[연결 풀과 해제](./database#connection-pools-and-release)를 참고하십시오.

`async_mysql_database_from_pool(pool)`은 `Database<AsyncMysqlPool, DbReadWriteTx>`를 반환합니다.
`core.database.mysql`에서 `AsyncMysqlTransactions`를 마운트하면 `begin().await` 또는
`begin_with_opts(&opts).await`를 호출할 수 있습니다. 두 메서드 모두 `AsyncMysqlTxScope`를
반환합니다. `tx.conn_ref()`에서 문장을 실행하고 `tx.commit().await` 또는
`tx.rollback().await`로 스코프를 종료합니다.

`query_simple`을 사용하려면 `AsyncMysqlReadDatabase`를, `execute_simple`을 사용하려면
`AsyncMysqlWriteDatabase`를 마운트합니다. `DbRead` 핸들은 행을 조회할 수 있습니다.
트랜잭션을 시작하려면 `CanTx`가 필요하고, 쓰기를 실행하려면 `CanWrite`가 필요합니다.

단순 쿼리를 실행하면 `MySimpleQueryResult`가 반환됩니다. `result.rows()`를 호출하면
서버 순서대로 행 목록을 차용할 수 있습니다. 일치하는 행이 없는 쿼리는 빈 리스트를 반환합니다.

## 아핀 `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction`은 `@must_consume` 요구 사항 없이 `affine`으로 선언되어,
최대 한 번의 소비적 사용만 허용합니다. 호출자는 `commit_tx` 또는 `rollback_tx`를 통해
수동 트랜잭션을 명시적으로 종료하고 반환된 오류를 처리해야 합니다. 이 수정자만으로
누락된 종료 호출을 모두 거부하거나 스코프 이탈 시 자동 정리를 수행하지는 않습니다.
자세한 내용은 [트랜잭션 소유권과 정리 한계](./database#affine-transaction)를 참고하십시오.

`with_transaction`은 콜백이 일반적인 `Ok` 결과를 반환하면 커밋을 시도하고,
`Err`를 반환하면 최선형(best-effort) 롤백을 시도하며, 롤백까지 실패한 경우에도
원래 본문 오류를 유지합니다. 이 함수는 패닉이나 취소 가드를 설치하지 않습니다.
종료 호출은 오류가 발생하더라도 토큰을 소비하므로, 재사용하기 전에 연결을 복구하거나
폐기해야 합니다. MySQL 전용 옵션은 다음과 같습니다.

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

`MyTxOpts`는 필드를 비공개로 유지하며 `my_tx_opts_default()`, `.with_isolation(...)`, 및 `.with_mode(...)`를 통해 단일 트랜잭션의 격리 수준과 접근 모드를 선택합니다:

| 옵션 | 값 |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (드라이버 기본값), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (기본값), `MyAmReadOnly` |

`MyTxOpts.begin_statements()`는 실행 순서대로 두 명령을 반환합니다.
예를 들어 직렬화 가능 읽기 전용 옵션은
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` 다음에
`START TRANSACTION READ ONLY`를 생성합니다. 동기 드라이버는 같은 연결에서
두 번째 명령을 보내기 전에 첫 번째 응답을 기다립니다. 비동기 드라이버는
하나의 액터 요청에서 두 단계를 모두 수행합니다. 두 드라이버 모두 서버가 두 명령을
모두 수락한 후에만 트랜잭션 핸들을 반환합니다. 격리 수준 설정은 다음 트랜잭션에만
적용됩니다. [MySQL 트랜잭션 특성](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## 프리페어드 스테이트먼트(바이너리 프로토콜) {#prepared-statements-binary-protocol}

반복 쿼리에서 `COM_QUERY` 텍스트 프로토콜보다 3–5배 빠르며,
매개변수화된 값을 안전하게 전달할 수 있는 유일한 경로입니다(텍스트 프로토콜
문자열 연결은 SQL 인젝션 위험을 초래합니다).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int는 SpLongLong / MY_TYPE_LONGLONG을 생성함)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)`과 `invalidate(&sql)`은 원본 SQL 텍스트를
비교합니다. 따옴표로 묶인 값 내부의 공백은 유의미한 문자로 취급됩니다. `insert(statement)`는
프리페어드 스테이트먼트에 기록된 SQL을 사용하며, 캐시에서 밀려난 서버 핸들이 있으면
호출자가 닫을 수 있도록 반환합니다.

`AsyncMysqlPreparedSession.query_cached`는 하나의 물리적 연결에 대한
프리페어드 스테이트먼트를 유지합니다. 해당 연결의 복제본도 동일한 세션을 사용할 수 있습니다.
MySQL이 `ER_UNKNOWN_STMT_HANDLER` (1243)를 반환하면, 세션은 SQL을 다시 준비(prepare)하고
원래 매개변수 값으로 한 번 더 실행합니다. 두 번째 1243 오류나 기타 실행 오류는
호출자에게 그대로 전달됩니다.

`StmtParam`은 바이너리 프로토콜 타입 집합을 포괄합니다.

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // length-encoded UTF-8
    | SpBlob(List<Byte>);    // length-encoded raw bytes
```

`MY_TYPE_*` 상수(`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC` 등)는 필드 타입
와이어 바이트를 나타냅니다.

`typed_prepared_rows(&result, &stmt)`는 문장을 준비(prepare)할 때 기록된
컬럼 타입을 사용하여 모든 행을 변환합니다. 빈 결과는 빈 리스트를 생성합니다.
`parse_binary_row`가 반환한 단일 원시 행을 디코딩하려면
`typed_prepared_row(&row, &column_types)`를 사용합니다.

패킷 리더는 가변 폭 필드마다 길이 접두사를 소비합니다.
타입이 지정된 디코더는 NULL 위치를 보존하고, 부호 있는 정수 및 IEEE 부동소수점
필드를 읽으며, BLOB 콘텐츠를 바이트로 반환합니다. 문자열 필드는 유효한 UTF-8이면
텍스트로, 그 외의 입력이면 바이트로 반환합니다. 값의 개수와 컬럼 타입의 개수가 다른 행은
`PREPARED_ROW_ARITY` 오류를 반환합니다. 크기가 잘못된 숫자 셀은
`PREPARED_CELL` 오류를 반환합니다.

매개변수 개수가 잘못된 상태로 `execute_prepared`를 호출하면
코드가 `PARAM_COUNT_MISMATCH`인 `DbError.Adapter`를 반환합니다.

`CAP_DEPRECATE_EOF` 지원: MySQL 8 이상에서는 `ColumnDefinitions` 사이의
중간 EOF 패킷을 건너뛰므로, 드라이버는 해당 기능이 협상되지 않은 경우에만
조건부로 EOF를 `recv_packet`으로 수신합니다.

## 타입이 지정된 binlog 행 디코딩 {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow`는 binlog 컬럼 값의 공유 슬라이스를
읽습니다. `DecodedRow`가 있는 경우 `row.as_slice()`를 `T.from_mysql_row`에 전달하십시오.
단일 컬럼을 디코딩하려면 `decode_field<T>(row.as_slice(), index)`를 호출합니다.
인덱스는 0부터 시작합니다. 디코더는 원본 행의 1컬럼 뷰를 받습니다.
인덱스가 0보다 작거나 마지막 컬럼을 벗어나면 코드가 `MYSQL_TYPED_ROW_DECODE`인
`DbError.Adapter`를 반환합니다.

## 공간 기하 디코딩 (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder`는 MySQL `GEOMETRY` 컬럼과 binlog 행 이벤트에 담긴 바이너리 기하(geometry) 값을 RFC 7946 GeoJSON `JsonValue` 객체(`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` 및 `GeometryCollection`)로 디코딩합니다.

- `decode_wkb(bytes)`와 `decode_ewkb(bytes)`는 리틀 엔디안(`1`) 및 빅 엔디안(`0`) 바이트 순서 헤더(엔디안이 혼합된 중첩 기하 객체 포함), PostGIS EWKB 상위 비트 타입 플래그(`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`), 그리고 ISO WKB Z/M/ZM 오프셋(`+1000`, `+2000`, `+3000`)을 모두 처리합니다.
- `decode_geometry_with_srid(bytes)`는 WKB 본문 앞에 오는 MySQL의 4바이트 리틀 엔디안 SRID 접두사를 파싱하며, SRID가 0이 아닌 경우 EPSG `crs` 멤버를 추가합니다(내부 EWKB SRID가 이미 존재하면 이를 보존합니다).
- 잘린 버퍼, 유효하지 않은 바이트 순서 표식 및 알 수 없는 기하 타입 코드는 코드가 `WKB_DECODE`인 `DbError.Adapter`를 반환합니다.

## 바이너리 decimal 필드 {#binary-decimal-fields}

`core.database.mysql.decimal_codec`은 `encode_mysql_decimal`과 `encode_mysql_decimal_from_bigdecimal`을 통해 부호 있는 `Decimal` 및 `BigDecimal` 값을 MySQL `DECIMAL(precision, scale)` 필드에 씁니다. 두 함수 모두 `Bool`을 반환합니다. 초과한 소수 자릿수는 0 방향으로 버리며(truncate), 정수 부분이 컬럼 폭을 초과하면 `false`를 반환합니다.

`mysql_decimal_byte_length`는 필드의 바이트 크기를 반환하며, 선언이 유효하지 않으면 0을 반환합니다. 정밀도(precision)는 1에서 65까지이며, 자릿수(scale)는 0에서 30까지이면서 정밀도를 초과할 수 없습니다. `decode_mysql_decimal_to_bigdecimal`은 부호 있는 가수부(coefficient)와 선언된 자릿수(scale)를 보존합니다. 잘린 필드, 유효하지 않은 선언 또는 폭에 비해 너무 큰 자릿수 그룹은 `DbError`를 반환합니다. binlog 행 이벤트도 동일한 필드 디코더를 사용합니다. [MySQL DECIMAL 저장 형식](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` 인증 {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — MySQL 8 기본 플러그인입니다.
동작 경로:

1. 서버가 초기 핸드셰이크에서 스크램블된 챌린지를 전송합니다.
2. 클라이언트가 `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`을 계산합니다.
3. 캐시된 암호 검증기(verifier)를 보유한 서버는 `AuthMoreData(0x03)` 다음에 OK 패킷을
   반환할 수 있습니다. `AuthMoreData(0x04)`는 전체 인증을 요청합니다.
   드라이버는 TLS 내부로 암호를 전송하거나 평문 연결에서는 서버의 RSA 공개 키를
   요청합니다.

초기 핸드셰이크는 서버가 알린 인증 플러그인을 노출합니다.
X.509 디코더는 DER로 인코딩된 RSA 공개 키에서 부호 없는 모듈러스(modulus)와 지수(exponent)를
추출합니다. 또한 연결 드라이버가 인증을 완료하려면 MySQL 스트림 어댑터가 필요합니다.

## 와이어 프로토콜 인터페이스 {#wire-protocol-surface}

프레임 빌더와 파서는 `core.database.mysql.wire` 아래에 위치합니다.

| 모듈 | 인터페이스 |
|---|---|
| `wire.frame` | `try_parse_packet`은 프레임이 불완전할 때 `None`을 반환합니다. 완전한 프레임의 경우 `outcome.into_parts()`는 패킷과 입력에서 소비해야 할 바이트 수를 반환합니다. `MysqlPacket.sequence()`와 `payload()`는 시퀀스 바이트와 페이로드를 노출합니다. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, `MY_TYPE_*` 필드 타입 바이트, 및 바이너리 EXECUTE 프로토콜용 매개변수 인코더 |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | 기능 플래그 (`CAP_*`), 상태 플래그 (`STATUS_*`), `COM_*` 연산 코드, `SPINDLE_CLIENT_FLAGS` |

패킷 디코더는 태그를 읽기 전에 최소 헤더 길이를 확인합니다(`MyFrameError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현함). 잘린 헤더에 대해서는
`MyFrameError.FeShort { wanted, available }`와 매칭하십시오. 태그가 다른 패킷 타입에 속하면
`MyFrameError.FeUnexpectedHeader { expected, actual }`에 두 와이어 바이트가 모두 담깁니다.

기능 집합 `SPINDLE_CLIENT_FLAGS`는 11개 플래그 모두를 협상합니다:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## 로컬 infile 스트리밍 {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await`는 제공된 SQL을 연결 액터로 전송하고 확인 응답을 기다린 후 writer를 반환합니다. `writer.cancel(&reason).await`를 호출하면 해당 사유를 액터에 전달하고 별도의 취소 응답을 기다립니다. 열기 도중 요청 메일박스나 응답 채널이 닫히면 이 호출은 코드가 `ACTOR_CLOSED`인 `DbError.Adapter`를 반환합니다.

## 비동기 binlog 이벤트 소비 {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)`은 기존 스트림을 감쌉니다. `next_change().await`는 스키마가 도착하면 `BcTableMap`을 반환합니다. 행 이벤트의 경우 일치하는 테이블 ID에 대한 스키마가 있을 때까지 `BcRowsRaw`를 반환하고, 그 이후에는 행과 스키마 스냅샷이 담긴 `BcRowsDecoded`를 반환합니다. 동일한 ID에 대한 후속 테이블 맵은 이후의 행에 적용됩니다. 이전에 디코딩된 변경 사항은 원래의 스냅샷을 유지합니다. 행 디코딩 오류가 발생하면 `BcTerminated`를 반환하며, 관련 없는 이벤트는 원래 페이로드를 `BcOther`에 보존합니다.

## 비동기 binlog 종료 {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream`과 그 복제본은 하나의 이벤트 스트림을 소비합니다. `close().await`를 호출하면 종료를 요청하고, 대기 중인 소켓 읽기를 중단하며, 읽지 않은 이벤트를 모두 비웁니다(drain). 각 복제본은 동일한 종료 결과를 받습니다. `next_event_message()`에서 이미 보고된 서버 또는 디코딩 오류도 `close()`에서 확인할 수 있습니다. 마지막 핸들을 드롭(drop)하면 종료를 요청하고 읽기를 중단합니다.

binlog 이벤트 큐가 가득 차면 워커는 리더가 공간을 확보할 때까지 양보(yield)합니다. 이벤트는 와이어 순서를 유지합니다. 인터프리터에서는 유휴 서버 소켓에서 읽는 작업이 여전히 제출 스레드를 점유할 수 있습니다.

## GTID 집합 대수 및 오프셋 기반 복제 재개 {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid`(`core.database.mysql`에서 재내보내기됨)는
`COM_BINLOG_DUMP_GTID` 및 `ET_PREVIOUS_GTIDS` 이벤트를 위한 정규 MySQL
GTID 집합 파싱, 포맷팅, 집합 대수 및 바이너리 와이어 직렬화를 구현합니다.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // 엄격한 파싱: 잘못된 UUID 또는 구간에 대해 DbError 반환
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| 항목 | 시그니처 / 메서드 | 비고 |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | 인메모리 폐구간 `[start, end]`(`end >= start`); 바이너리 와이어에서는 반개구간 `[start, end + 1)`로 변환됩니다. |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | 소스 UUID당 정렬되고 겹치지 않으며 최대로 병합된 구간 집합입니다. |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | 전체 집합 대수를 지원하는 UUID 기준 정규 정렬 집합입니다. |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | MySQL의 `uuid:1-100:200` 텍스트 형식과 왕복 변환하며 `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL`, `GTID_PARSE_MISSING_COLON` 오류를 보고합니다. |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | `COM_BINLOG_DUMP_GTID` 바이너리 페이로드용으로 `encode_gtid_wire` / `decode_gtid_wire`로 재내보내기됩니다(`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`). |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` 및 `BinlogConfig.from_gtid`가 소비하는 구조화된 시작 위치입니다. |

영속 저장소에서 체크포인트를 불러올 때는
`BinlogConfig.try_from_gtid_text(server_id, text)` 또는
`BinlogConfig.from_gtid_set(server_id, set)`을 사용하십시오.
`BinlogConfig.from_gtid`는 파싱 오류 시 조용히 빈 `GtidSet`으로 폴백합니다.

## 현재 제한 사항 {#current-limitations}

* `MtmDisable`을 사용하면 스트림이 TCP를 직접 읽고 씁니다. TLS 업그레이드는
  연결을 소비합니다. 암호화된 연결에는 핸드셰이크 및 레코드 연산을 위한 런타임
  제공자가 필요합니다.
* 그룹 복제(Group Replication) 토폴로지 감지와 primary/secondary 읽기 라우팅은
  구현되어 있지 않습니다.

참고: 크로스 벤더 인터페이스는 [stdlib → database](./database.md)를,
자매 구현은 [stdlib → database (postgres)](./database-postgres.md)를
참고하십시오.
