---
sidebar_position: 43
title: "core.database.mysql — sterownik MySQL 8 w czystym Verum"
description: "Implementacja protokołu binarnego MySQL 8 w czystym Verum — bez libmysqlclient i bez warstwy FFI. Transakcje afiniczne, zapytania przygotowane COM_STMT_PREPARE/EXECUTE, uwierzytelnianie caching_sha2_password, algebra zbiorów GTID oraz strumieniowanie CDC z binloga."
status: partial
status_detail: "Pierścień 5 (domena). Pokrycie w interpreterze w core-tests/database/mysql obejmuje auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder oraz wire/{backend, frame, frontend, types}; asynchroniczne strumieniowanie binloga na żywo oraz ścieżki sieciowe wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/pl/docs/stdlib/database-mysql"
---

# `core.database.mysql` — sterownik MySQL 8 w czystym Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Pierścień 5 (`domain`) — Sterownik protokołu binarnego MySQL 8.0 w czystym Verum**

`core.database.mysql` — nazwa kodowa **spindle (backend mysql)** — to
implementacja protokołu binarnego MySQL 8.0 w czystym Verum. Jej koder
i dekoder nie korzystają z warstwy FFI `libmysqlclient`. Nie usuwa to
jednak zależności leżącego pod spodem [środowiska uruchomieniowego sieci](./net.md).

Adapter implementuje międzybazowe protokoły zdefiniowane w
`core.database.common.protocol` (`Adapter`, `Connection`, afiniczny
`Transaction`, `Pool`, `Row`, `Params`), dzięki czemu kod obsługi jest
przenośny między backendami SQLite / Postgres / MySQL — zobacz
[tabelę możliwości międzybazowych](./database#postgres-mysql-parity-surface).

## Wybór powierzchni sterownika MySQL {#choosing-a-mysql-driver-surface}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Synchroniczne zapytania, uwierzytelnianie `caching_sha2_password` i jawne pulowanie | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Nieblokujące połączenia asynchroniczne, pule, buforowane sesje przygotowane i typowane uchwyty | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Jawne transakcje lub transakcje o zakresie wywołania zwrotnego, poziomy izolacji i punkty zapisu (savepoint) | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Parametryzowane zapytania przygotowane protokołu binarnego (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Masowe `LOAD DATA LOCAL INFILE`, strumieniowanie CDC z binloga i punkty kontrolne GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Dekodowanie binarnego typu `DECIMAL` MySQL oraz przestrzennego WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Kod niezależny od dostawcy, przenośny między SQLite, PostgreSQL i MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Szybki start {#quick-start}

### Czysty konstruktor konfiguracji (uruchamialny bez serwera bazy danych) {#pure-mysql-config}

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

### Nawiązywanie połączenia i wykonywanie zapytania {#connecting-and-querying}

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

## Warstwy architektoniczne {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLICZNE API        MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SESJA                zapytania przygotowane (binarne)   │
├─────────────────────────────────────────────────────────────┤
│ L5  POLECENIA            COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  UWIERZYTELNIANIE     caching_sha2_password (domyślne)   │
├─────────────────────────────────────────────────────────────┤
│ L3  RAMKI SIECIOWE       MysqlPacket (z prefiksem długości) │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  przez core.net.tls                 │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  przez core.net.tcp.TcpStream       │
└─────────────────────────────────────────────────────────────┘
```

## Nawiązywanie połączenia {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` przyjmuje pięć pól połączenia pozycyjnie.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` przyjmuje NUMERYCZNY identyfikator kolacji, a nie nazwę —
// wartością domyślną jest 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Lub dla tymczasowej lokalnej instancji:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Posiadany `MysqlConfig` implementuje `Send` i może zostać przeniesiony do wątku, który otwiera połączenie.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` zwraca uchwyt po zakończeniu uwierzytelniania. Jego klony współdzielą identyfikator połączenia z powitania serwera. Aktor roboczy zachowuje zgłaszaną przez serwer liczbę zmodyfikowanych wierszy. `cancel_running_query().await` otwiera drugie połączenie z użyciem oryginalnych poświadczeń i wysyła `KILL QUERY` z tym identyfikatorem. `close().await` wysyła `COM_QUIT` w sesji podstawowej.

`with_connect_timeout_ms` ustawia limit czasu połączenia TCP w milisekundach.
Wartość domyślna to 10 000. Przekroczenie czasu próby połączenia zwraca `DbError.TimedOut`
z fazą `TpConnect`. Odrzucone połączenie zwraca `DbError.ConnectionFailed`
z przyczyną `CekConnectRefused`.

`AsyncMysqlPool.launch` przyjmuje dodatnie maksimum oraz minimum z przedziału
od zera do tego maksimum. Minimum równe zero uruchamia pustą pulę i odracza
pierwsze połączenie do momentu pobrania z puli. Nieprawidłowy rozmiar zwraca błąd
adaptera `ASYNC_POOL` przed otwarciem połączenia.

Synchroniczne pobrania z `MysqlPool` wymagają jawnego zwolnienia jako zdrowego
połączenia lub jego odrzucenia. `AsyncMysqlPoolGuard` wykorzystuje inną ścieżkę
zwrotu opartą na kanale; własność afiniczna nie zapewnia automatycznego sprzątania.
Zobacz [pule połączeń i zwalnianie](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` zwraca `Database<AsyncMysqlPool, DbReadWriteTx>`.
Zaimportuj `AsyncMysqlTransactions` z `core.database.mysql`, aby wywołać `begin().await`
lub `begin_with_opts(&opts).await`. Obie metody zwracają `AsyncMysqlTxScope`. Wykonuj
zapytania na `tx.conn_ref()` i kończ zakres przez `tx.commit().await` lub `tx.rollback().await`.

Zaimportuj `AsyncMysqlReadDatabase` dla `query_simple` oraz `AsyncMysqlWriteDatabase` dla
`execute_simple`. Uchwyt `DbRead` może odpytywać wiersze. Rozpoczęcie transakcji wymaga
`CanTx`, a wykonanie zapisu wymaga `CanWrite`.

Wykonanie prostego zapytania zwraca `MySimpleQueryResult`. Wywołaj `result.rows()`, aby
pożyczyć wiersze w kolejności serwera. Zapytanie bez pasujących wierszy zwraca pustą listę.

## Afiniczny `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` jest zadeklarowany jako `affine`, bez wymogu
`@must_consume`: dopuszcza co najwyżej jedno użycie konsumujące. Wywołujący
muszą jawnie kończyć ręczne transakcje za pomocą `commit_tx` lub `rollback_tx`
i obsłużyć zwrócony błąd. Ten modyfikator nie odrzuca każdego pominiętego
wywołania końcowego ani nie ustanawia sprzątania przy wyjściu z zakresu. Zobacz
[własność transakcji i ograniczenia sprzątania](./database#affine-transaction).

`with_transaction` podejmuje próbę zatwierdzenia dla zwykłego wyniku `Ok` wywołania
zwrotnego oraz wycofania typu best-effort dla `Err`, zachowując oryginalny błąd
ciała funkcji, jeśli wycofanie również się nie powiedzie. Nie instaluje osłony
przed paniką ani anulowaniem. Wywołania końcowe konsumują token nawet w przypadku
błędu; przed ponownym użyciem odzyskaj lub odrzuć połączenie. Opcje specyficzne
dla MySQL są następujące:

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

`MyTxOpts` utrzymuje swoje pola jako prywatne i wybiera poziom izolacji oraz tryb dostępu przez `my_tx_opts_default()`, `.with_isolation(...)` oraz `.with_mode(...)`:

| Opcja | Wartości |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (domyślny dla sterownika), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (domyślny), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` zwraca dwa polecenia w kolejności wykonania.
Na przykład opcje serializable read-only tworzą
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`, a po nim
`START TRANSACTION READ ONLY`. Sterownik synchroniczny czeka na pierwszą
odpowiedź przed wysłaniem drugiego polecenia tym samym połączeniem. Sterownik
asynchroniczny wykonuje oba kroki w jednym żądaniu aktora. Oba zwracają uchwyt
transakcji dopiero po zaakceptowaniu obu poleceń przez serwer. Ustawienie izolacji
dotyczy wyłącznie następnej transakcji. [Charakterystyka transakcji MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Zapytania przygotowane (protokół binarny) {#prepared-statements-binary-protocol}

3–5× szybsze niż protokół tekstowy `COM_QUERY` przy powtarzanych zapytaniach
ORAZ jedyna bezpieczna powierzchnia dla wartości parametryzowanych (konkatenacja
w protokole tekstowym otwiera drogę do wstrzykiwania SQL).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int emituje SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` oraz `invalidate(&sql)` porównują oryginalny tekst
SQL. Białe znaki wewnątrz wartości ujętej w cudzysłów są istotne. `insert(statement)`
używa kodu SQL zapisanego przez zapytanie przygotowane i zwraca każdy wyparty
uchwyt serwera do zamknięcia przez wywołującego.

`AsyncMysqlPreparedSession.query_cached` utrzymuje zapytania przygotowane dla
jednego połączenia fizycznego. Klony tego połączenia mogą korzystać z tej samej sesji.
Jeśli MySQL zwróci `ER_UNKNOWN_STMT_HANDLER` (1243), sesja ponownie przygotowuje
SQL i wykonuje go raz z oryginalnymi wartościami parametrów. Drugi błąd
1243 lub dowolny inny błąd wykonania trafia do wywołującego.

`StmtParam` obejmuje zestaw typów protokołu binarnego:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 z prefiksem długości
    | SpBlob(List<Byte>);    // surowe bajty z prefiksem długości
```

Stałe `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) pokrywają bajty typów pól
w protokole sieciowym.

`typed_prepared_rows(&result, &stmt)` konwertuje każdy wiersz przy użyciu typów
kolumn zapisanych podczas przygotowania zapytania. Pusty wynik daje pustą listę.
Aby zdekodować pojedynczy surowy wiersz zwrócony przez `parse_binary_row`, użyj
`typed_prepared_row(&row, &column_types)`.

Czytnik pakietów pobiera prefiks długości dla każdego pola o zmiennej szerokości.
Typowany dekoder zachowuje pozycje NULL, odczytuje pola liczb całkowitych ze znakiem
oraz zmiennoprzecinkowe IEEE, a zawartość BLOB zwraca jako bajty. Pole tekstowe
zwraca tekst dla poprawnego UTF-8 i bajty dla pozostałych danych wejściowych.
Wiersz o różnej liczbie wartości i typów kolumn zwraca `PREPARED_ROW_ARITY`.
Komórka numeryczna o nieprawidłowym rozmiarze zwraca `PREPARED_CELL`.

Wywołanie `execute_prepared` z niewłaściwą liczbą parametrów zwraca
`DbError.Adapter` z kodem `PARAM_COUNT_MISMATCH`.

Obsługa CAP_DEPRECATE_EOF: MySQL 8+ pomija pośrednie pakiety EOF
między ColumnDefinitions, więc sterownik warunkowo wywołuje `recv_packet`
dla EOF wyłącznie wtedy, gdy ta zdolność NIE została wynegocjowana.

## Dekodowanie typowanych wierszy binloga {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` odczytuje współdzielony wycinek
wartości kolumn binloga. Przekaż `row.as_slice()` do `T.from_mysql_row`, gdy masz
`DecodedRow`. Aby zdekodować jedną kolumnę, wywołaj `decode_field<T>(row.as_slice(), index)`.
Indeksy zaczynają się od zera. Dekoder otrzymuje jednokolumnowy widok oryginalnego
wiersza. Indeks poniżej zera lub poza ostatnią kolumną zwraca `DbError.Adapter`
z kodem `MYSQL_TYPED_ROW_DECODE`.

## Dekodowanie geometrii przestrzennej (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` dekoduje binarne wartości geometryczne przesyłane w kolumnach `GEOMETRY` MySQL oraz w zdarzeniach wierszy binloga do obiektów `JsonValue` GeoJSON zgodnych z RFC 7946 (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` oraz `GeometryCollection`):

- `decode_wkb(bytes)` oraz `decode_ewkb(bytes)` obsługują nagłówki kolejności bajtów zarówno little-endian (`1`), jak i big-endian (`0`) (w tym zagnieżdżone geometrie o mieszanej kolejności bajtów), flagi typów na wyższych bitach PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) oraz przesunięcia ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` parsuje 4-bajtowy prefiks SRID little-endian z MySQL przed właściwą zawartością WKB i dołącza pole EPSG `crs`, gdy SRID jest niezerowy (zachowując dowolny wewnętrzny SRID z EWKB, jeśli jest już obecny).
- Obcięte bufory, nieprawidłowe znaczniki kolejności bajtów oraz nieznane kody typów geometrii zwracają `DbError.Adapter` z kodem `WKB_DECODE`.

## Binarne pola dziesiętne {#binary-decimal-fields}

`core.database.mysql.decimal_codec` zapisuje wartości `Decimal` i `BigDecimal` ze znakiem do pola MySQL `DECIMAL(precision, scale)` przez `encode_mysql_decimal` i `encode_mysql_decimal_from_bigdecimal`. Obie funkcje zwracają `Bool`. Obcinają nadmiarowe cyfry ułamkowe w kierunku zera i zwracają `false`, jeśli część całkowita przekracza szerokość kolumny.

`mysql_decimal_byte_length` zwraca rozmiar pola w bajtach lub zero dla nieprawidłowej deklaracji. Precyzja mieści się w zakresie od 1 do 65, a skala od 0 do 30, maksymalnie do wartości precyzji. `decode_mysql_decimal_to_bigdecimal` zachowuje współczynnik ze znakiem oraz zadeklarowaną skalę. Obcięte pole, nieprawidłowa deklaracja lub grupa cyfr zbyt duża dla swojej szerokości zwraca `DbError`. Zdarzenia wierszy binloga używają tego samego dekodera pól. [Format składowania DECIMAL w MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Uwierzytelnianie `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — domyślna wtyczka MySQL 8.
Ścieżka:

1. Serwer wysyła losowe wyzwanie (scramble) w początkowym uzgadnianiu Handshake.
2. Klient oblicza `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Serwer z buforowanym weryfikatorem hasła może zwrócić `AuthMoreData(0x03)`,
   a następnie pakiet OK. `AuthMoreData(0x04)` żąda pełnego uwierzytelniania.
   Sterownik wysyła hasło wewnątrz TLS albo żąda publicznego klucza RSA
   serwera na połączeniu otwartym.

Początkowe uzgadnianie udostępnia wtyczkę uwierzytelniania ogłaszaną przez
serwer. Dekoder X.509 wydobywa moduł bez znaku oraz wykładnik z zakodowanego
w DER publicznego klucza RSA. Sterownik połączenia wymaga również adaptera
strumienia MySQL do ukończenia uwierzytelniania.

## Powierzchnia protokołu sieciowego {#wire-protocol-surface}

Konstruktory i parsery ramek znajdują się w `core.database.mysql.wire`:

| Moduł | Powierzchnia |
|---|---|
| `wire.frame` | `try_parse_packet` zwraca `None`, dopóki ramka jest niekompletna. Dla kompletnej ramki `outcome.into_parts()` zwraca pakiet oraz liczbę bajtów do pobrania z wejścia. `MysqlPacket.sequence()` i `payload()` udostępniają bajt sekwencji i ładunek. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, bajty typów pól `MY_TYPE_*` oraz kodery parametrów dla protokołu binarnego EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Flagi możliwości (`CAP_*`), flagi statusu (`STATUS_*`), kody operacji `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Dekoder pakietów sprawdza minimalną długość nagłówka przed odczytaniem jego znacznika (`MyFrameError` implementuje `Display`, `Debug`, `PartialEq` i `Eq`). Dopasuj `MyFrameError.FeShort { wanted, available }` dla obciętego nagłówka. Gdy znacznik należy do innego typu pakietu, `MyFrameError.FeUnexpectedHeader { expected, actual }` zawiera oba bajty sieciowe.

Zestaw możliwości `SPINDLE_CLIENT_FLAGS` negocjuje wszystkie 11 flag:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Strumieniowanie pliku local infile {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` wysyła podany kod SQL do aktora połączenia i czeka na jego potwierdzenie przed zwróceniem obiektu zapisującego. Wywołanie `writer.cancel(&reason).await` dostarcza ten powód do aktora i czeka na osobną odpowiedź anulowania. Jeśli skrzynka żądań lub jej kanał odpowiedzi zamknie się podczas otwierania, wywołanie zwraca `DbError.Adapter` z kodem `ACTOR_CLOSED`.

## Konsumowanie asynchronicznych zdarzeń binloga {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` opakowuje istniejący strumień. Jego `next_change().await` zwraca `BcTableMap`, gdy nadejdzie schemat. Dla zdarzenia wiersza zwraca `BcRowsRaw`, dopóki pasujący identyfikator tabeli nie ma schematu, a następnie `BcRowsDecoded` wraz z wierszami i migawką ich schematu. Późniejsza mapa tabeli dla tego samego identyfikatora obowiązuje dla kolejnych wierszy. Wcześniejsza zdekodowana zmiana zachowuje swoją oryginalną migawkę. Błąd dekodowania wiersza zwraca `BcTerminated`, a niepowiązane zdarzenia zachowują swój oryginalny ładunek w `BcOther`.

## Asynchroniczne zamykanie binloga {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` i jego klony konsumują jeden strumień zdarzeń. Wywołanie `close().await` żąda zamknięcia, przerywa oczekujący odczyt z gniazda i opróżnia nieprzeczytane zdarzenia. Każdy klon otrzymuje ten sam wynik końcowy. Błąd serwera lub dekodowania zgłoszony już przez `next_event_message()` jest również dostępny z `close()`. Porzucenie ostatniego uchwytu żąda zamknięcia i przerywa odczyt.

Gdy kolejka zdarzeń binloga jest pełna, aktor roboczy ustępuje wykonania, dopóki czytelnik nie zwolni miejsca. Zdarzenia zachowują swoją kolejność sieciową. W interpreterze odczyt z bezczynnego gniazda serwera nadal może zajmować wątek zgłaszający.

## Algebra zbiorów GTID i replikacja z wznawianiem od offsetu {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (re-eksportowany z `core.database.mysql`)
implementuje kanoniczne parsowanie zbiorów GTID MySQL, formatowanie, algebrę zbiorów
oraz binarną serializację sieciową dla zdarzeń `COM_BINLOG_DUMP_GTID` i
`ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Ścisłe parsowanie: zwraca DbError przy niepoprawnych UUID lub przedziałach
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Element | Sygnatura / Metody | Uwagi |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Domknięty w pamięci przedział `[start, end]` (`end >= start`); tłumaczony na półotwarty `[start, end + 1)` w protokole binarnym |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Posortowane, rozłączne, maksymalnie scalone przedziały dla każdego źródłowego UUID |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Kanoniczny zbiór posortowany po UUID z pełną algebrą zbiorów |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Dwukierunkowa konwersja tekstowej postaci MySQL `uuid:1-100:200`; zgłasza `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` oraz `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Re-eksportowane jako `encode_gtid_wire` / `decode_gtid_wire` dla binarnych ładunków `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Strukturalna pozycja startowa konsumowana przez `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` oraz `BinlogConfig.from_gtid` |

Podczas wczytywania punktów kontrolnych z trwałego magazynu wybieraj
`BinlogConfig.try_from_gtid_text(server_id, text)` lub
`BinlogConfig.from_gtid_set(server_id, set)`; `BinlogConfig.from_gtid` w razie
błędu parsowania po cichu wycofuje się do pustego `GtidSet`.

## Obecne ograniczenia {#current-limitations}

* Z `MtmDisable` strumień czyta i zapisuje TCP bezpośrednio. Aktualizacja do
  TLS konsumuje połączenie. Połączenia szyfrowane wymagają dostawcy środowiska
  uruchomieniowego do obsługi uzgadniania i operacji na rekordach.
* Wykrywanie topologii replikacji grupowej oraz trasowanie odczytów
  primary/secondary nie są zaimplementowane.

Zobacz także: [stdlib → bazy danych](./database.md) dla powierzchni
międzybazowej oraz
[stdlib → bazy danych (postgres)](./database-postgres.md) dla
bliźniaczej implementacji.
