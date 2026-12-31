---
sidebar_position: 42
title: "core.database.postgres — sterownik PostgreSQL w czystym Verum"
description: "Implementacja protokołu sieciowego PostgreSQL v3 w czystym Verum — bez libpq i bez warstwy FFI. Transakcje afiniczne, anulowanie zapytań, LISTEN/NOTIFY, strumieniowanie COPY, uwierzytelnianie SCRAM-SHA-256 oraz protokół rozszerzony z pamięcią podręczną zapytań przygotowanych."
status: partial
status_detail: "Pierścień 5 (domain). Pokrycie w interpreterze w core-tests/database/postgres obejmuje auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* oraz async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; sieciowe we/wy na żywo oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/pl/docs/stdlib/database-postgres"
---

# `core.database.postgres` — sterownik PostgreSQL w czystym Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Pierścień 5 (`domain`) — sterownik protokołu sieciowego PostgreSQL v3 w czystym Verum**

`core.database.postgres` — nazwa kodowa **spindle (backend postgres)** —
to implementacja protokołu sieciowego PostgreSQL v3 w czystym Verum.
Koder i dekoder protokołu są napisane w Verum, bez warstwy FFI `libpq`.
Nie usuwa to jednak zależności leżącego pod spodem
[środowiska uruchomieniowego sieci](./net.md).

Adapter implementuje międzybazowe protokoły zdefiniowane w
`core.database.common.protocol` (`Adapter`, `Connection`, afiniczny
`Transaction`, `Pool`, `Row`, `Params`), dzięki czemu kod obsługi jest
przenośny między backendami SQLite / Postgres / MySQL — zobacz
[tabelę możliwości międzybazowych](./database#postgres-mysql-parity-surface).

## Wybór powierzchni sterownika PostgreSQL {#choosing-a-postgres-driver-surface}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Synchroniczne zapytania na pojedynczym połączeniu, uwierzytelnianie SCRAM i jawne pulowanie | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Nieblokujące zapytania asynchroniczne, pule połączeń i typowane uchwyty bazodanowe | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Jawne transakcje ACID lub transakcje o zakresie wywołania zwrotnego oraz punkty zapisu (savepoint) | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Wysokowydajne zapytania przygotowane, potokowanie po stronie klienta i masowe `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Powiadomienia pub/sub w czasie rzeczywistym (`LISTEN`/`NOTIFY`), bazowe kopie zapasowe i logiczne CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Kod niezależny od dostawcy, przenośny między SQLite, PostgreSQL i MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Szybki start {#quick-start}

### Czysty konstruktor konfiguracji (uruchamialny bez serwera bazy danych) {#pure-pg-config}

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

### Nawiązywanie połączenia i wykonywanie zapytania {#connecting-and-querying}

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

## Warstwy architektoniczne {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLICZNE API        PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESJA                cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOKÓŁ ROZSZERZONY Parse / Bind / Execute / Sync;     │
│                          pamięć podręczna zapytań na poł.   │
├─────────────────────────────────────────────────────────────┤
│ L4  UWIERZYTELNIANIE     SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  RAMKI SIECIOWE       frontend / backend / typy komun.   │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  przez core.net.tls                 │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  przez core.net.tcp.TcpStream       │
└─────────────────────────────────────────────────────────────┘
```

## Nawiązywanie połączenia {#opening-a-connection}

Otwarte połączenia w interpreterze obsługują uwierzytelnianie SCRAM, zapytania
przygotowane, parametry binarne i tekstowe, odzyskiwanie po błędach SQL oraz
jawne zamykanie. Odrzucone uwierzytelnianie i odmowa TLS również zwalniają
swoje gniazda TCP.

Walidacja w interpreterze obejmuje ścieżkę przechowywania PostgreSQL w rejestrze:
zapisy i odczyty w świeżych procesach, dokładne zapisane bajty, identyczne
ponowienia, kolidujące rekordy oraz konkurujących piszących w ramach ograniczonej
roli publikującej. Potwierdza to przetestowane zachowanie warstwy składowania;
pełne publikowanie HTTP, odzyskiwanie po awarii oraz długotrwałe ponowne użycie
sesji z puli nadal wymagają walidacji na poziomie aplikacji. Publikowanie
rejestru oparte na PostgreSQL nie jest gotowe do użytku produkcyjnego.
Kompilacja natywna nadal odrzuca odczyty spakowanych tablic przez przepływ
sterowania. Połączenia TLS wymagają osobnej walidacji end-to-end.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` przyjmuje pięć pól połączenia pozycyjnie.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Lub dla tymczasowej lokalnej instancji:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Posiadany `PgConfig` implementuje `Send` i może zostać przeniesiony do wątku, który otwiera połączenie.

`AsyncPgPool.launch` przyjmuje dodatnie maksimum oraz minimum z przedziału
od zera do tego maksimum. Minimum równe zero uruchamia pustą pulę i odracza
pierwsze połączenie do momentu pobrania z puli. Nieprawidłowy rozmiar zwraca błąd
adaptera `ASYNC_POOL` przed otwarciem połączenia.

Synchroniczne pobrania z `PgPool` wymagają jawnego zwolnienia jako zdrowego
połączenia lub jego odrzucenia. Strażnicy asynchroniczni mają osobne ścieżki
zwrotu oparte na kanale; automatyczne sprzątanie nie jest ustanowione przez ich
deklarację afiniczną. Zobacz [pule połączeń i zwalnianie](./database#connection-pools-and-release).

`async_database_from_pool(pool)` zwraca `Database<AsyncPgPool, DbReadWriteTx>`.
Zaimportuj `AsyncPgTransactions` z `core.database.postgres`, aby wywołać `begin().await`
lub `begin_with_opts(&opts).await`. Obie metody zwracają `AsyncPgTxScope`. Wykonuj
zapytania na `tx.conn_ref()` i kończ zakres przez `tx.commit().await` lub `tx.rollback().await`.

Zaimportuj `AsyncPgReadDatabase` dla `query_simple` oraz `AsyncPgWriteDatabase` dla
`execute_simple`. Uchwyt `DbRead` może odpytywać wiersze. Rozpoczęcie transakcji wymaga
`CanTx`, a wykonanie zapisu wymaga `CanWrite`.

## Afiniczny `PgTransaction` {#affine-pgtransaction}

`PgTransaction` podlega tej samej zadeklarowanej dyscyplinie afinicznej co
uchwyt SQLite: co najwyżej jedno użycie konsumujące, bez wymogu `@must_consume`.
Wywołujący muszą kończyć ręczne transakcje za pomocą `commit_tx` lub `rollback_tx`
i obsłużyć błędy; nieużyty uchwyt nie jest odrzucany tylko dlatego, że jest
afiniczny. Zobacz [własność transakcji i ograniczenia sprzątania](./database#affine-transaction).

`with_transaction` podejmuje próbę zatwierdzenia po tym, jak wywołanie zwrotne
zwróci `Ok`, lub wycofania typu best-effort po `Err`. Niepowodzenie wycofania
nie zastępuje oryginalnego błędu ciała funkcji. Sprzątanie po panice i anulowaniu
nie jest ustanowione przez ten pomocnik ani przez deklarację afiniczną.

Asynchroniczne API transakcji zwraca `AsyncPgTransaction` po tym, jak aktor
połączenia potwierdzi `BEGIN`. Zatwierdzenie i wycofanie konsumują ten token.
Pomocniki transakcji i punktów zapisu zwracają błąd adaptera z kodem
`ACTOR_CLOSED`, jeśli skrzynka pocztowa odrzuci żądanie lub zamknie się kanał
odpowiedzi. Jeśli odpowiedź zostanie utracona po wysłaniu, wywołujący nie może
wywnioskować wyniku w bazie danych na podstawie tego błędu.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` zwraca uchwyt po osiągnięciu przez serwer stanu `ReadyForQuery`. Klony wysyłają żądania do tej samej sesji podstawowej. `execute(&sql).await` zwraca znacznik polecenia serwera. `cancel_running_query().await` otwiera osobne gniazdo i wysyła identyfikator procesu oraz sekret z `BackendKeyData`. Jeśli serwer pominął klucz, anulowanie zwraca `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Zalecane — kombinator z wywołaniem zwrotnym.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` utrzymuje swoje pola jako prywatne i buduje opcje transakcji przez `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` oraz `.with_deferrable(...)`:

| Opcja | Wartości |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (domyślny), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (domyślny), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (domyślny), `PgDfDeferrable`, `PgDfNotDeferrable` |

Obrona w głąb: `commit_tx` sprawdza `conn.tx_status()` (sterowany przez
każdy komunikat `ReadyForQuery` po stronie serwera) i odmawia wykonania, jeśli
połączenie jest w stanie `TxFailedTransaction` (Postgres wymaga ROLLBACK
po błędzie) lub `TxIdle` (brak aktywnej transakcji) — zgłasza
`DbMisuse(...)` zamiast emitowania cichego ostrzeżenia NOTICE.

`rollback_tx` zwraca `Ok` natychmiast dla `TxIdle`, gdzie serwer już
zakończył transakcję. W przeciwnym razie wysyła `ROLLBACK`, które może
zawieść. Obie funkcje końcowe konsumują uchwyt nawet wtedy, gdy zwrócą
błąd; przed ponownym użyciem odzyskaj lub odrzuć połączenie zamiast próbować
ponownie użyć tego tokenu. W kodzie ręcznym obsługuj błędy zapytań przed powrotem,
aby wczesne `?` nie pominęło próby wycofania.

## Anulowanie zapytań {#query-cancellation}

Protokół Postgres §6.1.7: anulowanie musi podróżować *osobnym*
połączeniem TCP (oryginalne gniazdo jest zajęte przez aktywne
zapytanie). Sterownik przechwytuje `(process_id, secret_key)` z
początkowej ramki `BackendKeyData` i udostępnia dwa punkty wejścia:

```verum
// Wygodne — używa zapamiętanego backend_key połączenia.
conn.cancel_running_query(&"localhost", 5432)?;

// Samodzielne — dla wywołujących trzymających krotkę poza PgConnection
// (rezerwacje w puli, watchdogi nadzorujące, odtwarzanie dziennika audytu).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Przekaż `Maybe.Some(local_addr)`, aby powiązać gniazdo anulowania z lokalnym
punktem końcowym. Przy `Maybe.None` system operacyjny wybiera adres źródłowy.
Obie formy rozwiązują nazwę hosta i port razem, w tym literały IPv6. Pomyślny
powrót oznacza, że sterownik zapisał kompletne żądanie. PostgreSQL nie wysyła
odpowiedzi i może już zakończyć zapytanie.

`PgConnection.cancel_running_query` używa lokalnego adresu IP połączenia
podstawowego oraz zakresu interfejsu IPv6, gdy jest dostępny. System operacyjny
przydziela osobny lokalny port dla gniazda anulowania, aby sesja podstawowa
mogła pozostać połączona.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Subskrypcja.
conn.listen(&"orders_channel")?;

// Publikacja (zabezpiecza apostrofy w ładunku zgodnie ze standardem SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Pobranie wszystkich oczekujących wpisów NotificationResponse z warstwy sieciowej.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Blokowanie do momentu nadejścia co najmniej jednego powiadomienia na połączeniu.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` jest wewnętrzną ramką sieciową (jej pola są prywatne, a akcesory mają zakres ograniczony do `core.database.postgres`). Dla publikacji/subskrypcji na poziomie aplikacji z publicznymi polami `channel`, `payload` oraz `sender_pid` na typie `Notification` użyj `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (synchronicznie) albo `connect_listener_async` / `AsyncPgListener` (asynchronicznie, zobacz [Asynchroniczni słuchacze i kopie zapasowe bazowe](#asynchronous-listeners-and-base-backups)).

Implementacja: `read_message` automatycznie demultipleksuje ramki
`BmNotification(...)` do `conn.notifications`, ilekroć serwer prześle jedną
z nich między rundami zapytań. Wywołujący wyższego poziomu widzą wyłącznie
synchroniczne strumienie odpowiedzi; powiadomienia gromadzą się w sposób
przezroczysty.

## COPY FROM / TO — strumieniowanie zbiorcze {#copy-from-to-bulk-streaming}

5–10× szybsze nawet od potokowego `INSERT` przy ładowaniu zbiorczym, ponieważ
serwer pomija cykle Parse+Bind dla każdego wiersza:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Ładowanie zbiorcze — jeden wiersz na wpis List<Text>, rozdzielane tabulatorami.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Eksport zbiorczy.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Metody sterownika na PgConnection (niższy poziom):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — automatycznie kończy znakiem nowej linii
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — przerwanie w trakcie strumienia
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Uwierzytelnianie SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implementuje SCRAM-SHA-256 i weryfikuje
podpis serwera przed pomyślnym zakończeniem uwierzytelniania. Gdy TLS jest aktywny,
a serwer oferuje `SCRAM-SHA-256-PLUS`, sterownik używa skrótu certyfikatu serwera
do wiązania kanału (channel binding); brak skrótu certyfikatu powoduje błąd uwierzytelniania.

Klient wymaga uporządkowanych atrybutów nonce, salt i iteration, odrzuca
nieobsługiwane rozszerzenia obowiązkowe oraz zduplikowane atrybuty uwierzytelniania,
a także wymaga, aby nonce serwera rozszerzał nonce klienta. Niepoprawne wyzwania
pozostawiają klienta w stanie błędu. Niezależne wektory kryptograficzne pokrywają
zwykłe i powiązane z kanałem dowody oraz weryfikację serwera.

Wyzwania z hasłem otwartym (cleartext) i MD5 są odrzucane w czasie wykonania.
Serwer używający `trust` może wysłać potwierdzenie uwierzytelnienia bez wyzwania
hasłem; skonfiguruj serwer tak, aby wymagał SCRAM. Nie ma opcji wyboru `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` ustawia termin połączenia TCP
dla rozwiązanych adresów. Zero wybiera blokujące próby połączenia TCP.
Negocjacja TLS i uwierzytelnianie SCRAM używają blokujących odczytów i zapisów
połączonego strumienia.

`PtmDisable` używa tekstu otwartego. Pozostałe tryby najpierw wysyłają SSLRequest
na połączeniu TCP. `PtmAllow` akceptuje odmowę TLS przez serwer w trybie otwartym.
Pozostałe tryby zgłaszają `TLS_REJECTED_BY_SERVER`, gdy serwer odmawia TLS. Jeśli
serwer akceptuje, a dostawca TLS zawiedzie, sterownik zgłasza
`TLS_HANDSHAKE_FAILED`. Zarówno `PtmVerifyCa`, jak i `PtmVerifyFull` żądają pełnej
weryfikacji certyfikatu, w tym nazwy hosta.

## Protokół rozszerzony {#extended-protocol}

`core.database.postgres.extended` obejmuje Parse / Bind / Describe /
Execute / Sync. Pamięć podręczna LRU dla pojedynczego połączenia w
`core.database.postgres.pg_stmt_cache` przechowuje domyślnie 128 zapytań
przygotowanych. Trafienie w pamięci podręcznej pomija Parse.

`PgStmtCache.lookup(&sql)` oraz `invalidate(&sql)` porównują oryginalny tekst
SQL. Białe znaki wewnątrz wartości ujętej w cudzysłów są istotne. `insert(statement)`
używa kodu SQL zapisanego przez zapytanie przygotowane i zwraca każdy wyparty
uchwyt serwera do zamknięcia przez wywołującego.

Używaj `AsyncPgPreparedSession` z jednym połączeniem fizycznym, w tym klonami
jego asynchronicznego uchwytu. Jeśli wykonanie zgłosi SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` ponownie przygotowuje SQL
i wykonuje go raz z oryginalnymi typowanymi parametrami. Drugi błąd `26000`
lub dowolny inny błąd wykonania trafia do wywołującego.

### Partie potokowe {#pipeline-batches}

`PgPipeline.submit` przyjmuje zakodowane żądanie i zwraca afiniczny `PipelineHandle`. Sterownik połączenia zapisuje partię z jednym końcowym Sync i kieruje odpowiedzi do ich uchwytów w kolejności zgłoszenia. Po przepompowaniu połączenia wywołaj `handle.wait()` raz, aby pobrać wynik. Uchwyty mogą być odbierane w kolejności innej niż kolejność zgłoszenia.

Na poziomie sieciowym `flush_into` zwraca zero, gdy trwa runda Sync. ErrorResponse trafia do zapytania, które zawiodło. Przy ReadyForQuery późniejsze zapytania wysłane w tej samej partii otrzymują `PIPELINE_ABORTED`. Zapytania zakolejkowane po opróżnieniu pozostają dostępne dla następnej partii. Przedwczesny ReadyForQuery z brakującą odpowiedzią końcową daje `PIPELINE_INCOMPLETE` dla dotkniętych zapytań. Zamknięcie lub porzucenie potoku wybudza oczekujące uchwyty.

## Powierzchnia protokołu sieciowego {#wire-protocol-surface}

Konstruktory i parsery ramek znajdują się w `core.database.postgres.wire`:

| Moduł | Powierzchnia |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` odczytuje ramkę z prefiksem długości. `into_frame()` zwraca zdekodowany `PgFrame`. `into_parts()` zwraca ramkę oraz liczbę bajtów wejściowych, które skonsumowała, łącznie ze znacznikiem i polem długości. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, pomocniki SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / itd. |
| `wire.types` | Stałe bajtowe `BE_*` / `FE_*`, bajty statusu `TX_*`, podkody SASL `AUTH_*` |

W `DataRow` długość kolumny wynosząca `-1` oznacza SQL NULL, a długość zero oznacza obecną wartość pustą. Oba dekodery wierszy odrzucają obcięte kolumny, inne ujemne długości oraz nadmiarowe bajty po zadeklarowanych kolumnach. `parse_data_row_arena(payload, formats, arena)` dekoduje każdą niepustą względem NULL kolumnę do `SpindleArena` połączenia jako `ArenaSlice` opakowany w `ArenaWireRow`, działając wewnątrz per-wierszowego `ArenaScope`, dzięki czemu niepowodzenie wiersza wycofuje jego częściowe alokacje.

Odczytuj wiersze oparte na arenie za pomocą tej samej `SpindleArena`, która je utworzyła. Ponieważ `SpindleArena` deleguje do przypinanego fragmentowanego wzrostu `GenerationalArena`, powiększanie areny alokuje świeży fragment i przypina poprzednie fragmenty w miejscu zamiast przenosić lub zwalniać wcześniejszą pamięć; zdekodowane wartości `ArenaSlice` i wyniki `ArenaWireRow` pozostają żywe pod swoimi adresami bazowymi zarówno podczas wzrostu wewnątrz wiersza, jak i między wierszami. Odrzucenie zakresu zapytania (`ArenaScope.discard` / `with_query_scope`) cofa migawkę przez wszelkie fragmenty dodane wewnątrz tego zakresu i unieważnia alokacje wykonane w jego obrębie (w tym obecne puste pola), pozostawiając alokacje z wcześniejszych zakresów czytelne. Resetowanie (`SpindleArena.reset()`, uruchamiane przy zdrowym zwolnieniu połączenia z puli) zwalnia wycofane fragmenty, ponownie używa aktywnego bufora i zwiększa współdzieloną generację, dzięki czemu każdy wcześniejszy `ArenaSlice` i `ArenaWireRow` staje się nieaktualny; `destroy()` zwalnia wszystkie fragmenty i unieważnia wszystkie wycinki. Aby zachować bajty kolumny poza cofnięciem zakresu lub resetem areny, wywołaj `slice.to_owned(&arena)`, gdy wycinek jest żywy.

## Binarne kodeki typów {#binary-type-codecs}

`core.database.postgres.wire.codec` zawiera binarny kodek warstwy sieciowej
dla wbudowanych typów skalarnych, tablic, zakresów oraz typów złożonych
PostgreSQL. Kodek rozdziela ścieżki kodowania i dekodowania, aby wiązanie
parametrów (wartość Verum → bajty PG) i dekodowanie wierszy (bajty PG → wartość Verum)
mogły rozwijać się niezależnie dla każdego typu.

Tablica dyspozycji `supports_binary` zwraca `true` dla każdego typu,
który może przenieść ścieżka binarna; typy spoza tablicy przechodzą do
reprezentacji tekstowej `FmtText`, dzięki czemu połączenie nigdy nie
utknie na egzotycznym OID.

### Macierz pokrycia {#coverage-matrix}

| Typ PG             | Dekod. | Kodow. | Uwagi |
|--------------------|--------|--------|-------|
| `BOOL` / `BYTEA`   | ✓      | ✓      | Przekazanie bezpośrednie. |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Porządek bajtów sieciowy. |
| `FLOAT4` / `FLOAT8`| ✓      | ✓      | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓      | ✓      | UTF-8. |
| `UUID`             | ✓      | ✓      | 16 bajtów. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | Epoka Postgres z precyzją µs. |
| `INTERVAL`         | ✓      | ✓      | Trójka (miesiące, dni, µs). |
| `JSON` / `JSONB`   | ✓      | ✓      | Zachowany bajt wersji JSONB. |
| `INET` / `CIDR`    | ✓      | ✓      | Bajt rodziny + prefiks. |
| **`NUMERIC`**      | ✓      | ✓      | Szybka ścieżka całkowita oraz binarne kodery `Decimal` / `BigDecimal` / tekstowe. |
| **`tsvector`**     | ✓      | —      | Dekodowanie binarne; kodowanie po stronie serwera przez `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓  | `(type_oid, ArenaSlice)` na pole przez `decode_composite` / `encode_composite`. |
| **`array<T>`** dla każdego `T` powyżej | ✓ | ✓ | Nagłówek + dyspozycja per element. |
| `range<T>`         | ✓      | ✓      | `(lower, upper, flags)`. |

Kodeki sieciowe obejmują wbudowane typy skalarne, tablicowe i złożone
PostgreSQL, w tym `NUMERIC` i `tsvector`. Wiązanie parametrów używa tych
kodeków bez cofania się do `FmtText` dla typów wbudowanych.

### Parametry numeryczne {#numeric-parameters}

Użyj `encode_numeric_from_int` dla liczb całkowitych. Kodery dziesiętne i tekstowe przyjmują ten sam bufor wyjściowy oraz mutowalną arenę połączenia. Każdy zwraca wartość logiczną wskazującą, czy parametr został zapisany. Dekoder binarny przyjmuje wejściowy wycinek i swoją arenę.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Odczyt wektora wyszukiwania tekstowego {#reading-a-text-search-vector}

Wywołaj `decode_tsvector(&slice, &arena)` i użyj `lexemes()` na zwróconym wektorze. Każdy leksem udostępnia swój tekst jako wycinek areny oraz swoje pozycje jako pożyczoną sekwencję. Odcedzony (stripped) leksem ma pustą sekwencję. Pozycje w PostgreSQL liczą słowa od jednego. Wagi D, C, B i A mają odpowiednio wartości 0, 1, 2 i 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Pola złożone {#composite-fields}

Wywołaj `decode_composite(&slice, &arena)`, aby odczytać rekord binarny. Zdekodowana wartość udostępnia `field_count()` oraz `into_fields()`. Każde pole podaje swój OID typu PostgreSQL przez `type_oid()`. Jego konsumująca metoda `into_parts()` zwraca OID oraz opcjonalny wycinek areny. Brak wycinka oznacza SQL NULL. Używaj tej samej areny podczas odczytu obecnego pola.

`encode_composite(buf, arena, fields)` zapisuje sekwencję pól do `ArenaWireBuf` przez mutowalną `SpindleArena`.

Aby uzyskać typowany dostęp, `decode_composite_at` zwraca `Result<TypedValue, DbError>` opakowujące `TypedValue.TvComposite(TypedComposite)`. Metody `arity()` oraz `field_at(index)` wewnętrznego typu `TypedComposite` udostępniają pola w kolejności deklaracji w PostgreSQL. Każde pole zachowuje swój OID typu sieciowego nawet wtedy, gdy jego wartością jest SQL NULL.

Użyj `populate_from_pg_type` z połączeniem oraz `CompositeRegistry`, aby wyszukiwać pola po nazwie. Połączenie asynchroniczne używa `populate_from_pg_type_async`. Niekwalifikowana nazwa typu podąża za ścieżką wyszukiwania (search path) połączenia. Identyfikatory kwalifikowane schematem oraz ujęte w cudzysłów są zgodne ze składnią nazw typów PostgreSQL. Pojedyncze zapytanie do katalogu odczytuje widoczny typ i jego uporządkowane pola, w tym pusty układ typu złożonego bez atrybutów. Sterownik rejestruje migawkę po zdekodowaniu każdego wiersza.

`field_by_name` pożycza wybrane pole, gdy nazwa istnieje, arności są zgodne i OID tego pola odpowiada schematowi. Obecny SQL NULL ma pole, którego `value()` wynosi `Maybe.None`. Brakująca nazwa, nieaktualna arność lub niezgodny OID powodują, że samo wyszukiwanie zwraca `Maybe.None`.

## Model błędów {#error-model}

Dekodery ładunków backendu zwracają `BackendDecodeError` dla niepoprawnych odpowiedzi. Sterownik tłumaczy komunikaty `ErrorResponse` serwera za pomocą `dberr_from_pg`. Klasa SQLSTATE `08` daje `DbError.ConnectionFailed`, a klasa `28` daje `DbError.AuthFailed`. Pozostałe klasy dają `DbError.QueryFailed` z kodem SQLSTATE, komunikatem serwera i opcjonalną numeryczną pozycją w zapytaniu. Brakujący lub nieprawidłowy SQLSTATE używa `XX000`.

Wykonawca migracji zwraca oryginalny `DbError`, gdy krok zawiedzie, a sprzątanie się powiedzie. Jeśli zapisanie niepowodzenia, wycofanie wcześniejszego kroku lub zwolnienie blokady również zawiedzie, wykonawca zwraca błąd adaptera z kodem `migration_cleanup_failed`. Jego komunikat zachowuje obie przyczyny i nazywa fazę sprzątania. Połączony błąd zwraca `false` z `is_retryable()`.

## Dekodowanie typowanych wierszy sieciowych {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` odczytuje współdzielony wycinek
`TypedValue` oraz opcjonalny opis wiersza. Aby zdekodować jedną kolumnę, wywołaj
`decode_field<T>(cells, index, desc)`. Indeksy zaczynają się od zera. Dekoder
otrzymuje jednokolumnowy widok oryginalnego wiersza i dostarczony opis.
Indeks poniżej zera lub poza ostatnią kolumną zwraca `DbError.Adapter`
z kodem `TYPED_ROW_DECODE`.

## Fasada typowanego wiersza — `PgRow` (reeksportowana jako `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (zdefiniowany w `core.database.postgres.row` i reeksportowany z
modułu zbiorczego jako `core.database.postgres.Row`) jest widokiem indeksowanym
nazwami kolumn nad parą poziomu sieciowego `(RowDescription, List<WireValue>)`
zwracaną przez `PgConnection.simple_query` i `execute_prepared_typed`. Jedenaście
typowanych getterów pokrywa zarejestrowane rodziny skalarów i tablic tekstowych
PostgreSQL ze strażnikami per-OID, ścisłą dyscypliną NULL oraz obsługą formatów
sieciowych TEXT + BINARY na każdej ścieżce.

```verum
mount core.database.postgres.{Row};
// Równoważna ścieżka definiująca: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL z dopuszczalnym NULL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT z dopuszczalnym NULL
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA z dopuszczalnym NULL
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Wszystkie jedenaście typowanych getterów:

| Metoda | Typ zwracany | Rodzina OID | Formaty sieciowe | Obsługa NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY zbiegają się) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY zbiegają się) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) lub `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) lub `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Tekst dziesiętny (TEXT) lub big-endian z rozszerzeniem znaku (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Tekst dziesiętny (TEXT) lub big-endian z rozszerzeniem znaku (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` wg `bytea_output=hex` (TEXT) lub surowe bajty (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` wg `bytea_output=hex` (TEXT) lub surowe bajty (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Znormalizowany tekst PostgreSQL lub int64 µs od epoki PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Znormalizowany tekst PostgreSQL lub int64 µs od epoki PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | literał `{a,b,"c"}` (TEXT) lub tablica binarna 1-D (pusta tablica może mieć 0 wymiarów) | `DbError.DecodeFailed` dla NULL kolumny; elementy NULL zamieniają się w `""`, podczas gdy ujęty w cudzysłów `"NULL"` zachowuje swój tekst |

Dodatkowo introspekcja: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` do podpinania
adaptera (`PgRow` wyprowadza `Clone` i `Debug`). Błędy przez `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` dla
niezgodności rodziny typów oraz `DbError.Adapter(AdapterSpecific)` z kodem adaptera
`PG_ROW_COL_NOT_FOUND` dla nieznanych nazw kolumn.

**Dyscyplina NULL.** `get_X` zwraca błąd, gdy kolumna ma wartość SQL-NULL;
`get_X_opt` zwraca `Result.Ok(Maybe.None)`. Wywołujący odpytujący kolumny z
dopuszczalnym NULL MUSZĄ używać formy `_opt` — użycie `get_text` na kolumnie
NULL jest błędem programisty.

## Parametryzowane API zapytań — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Cztery metody na `AsyncPgPoolGuard` przygotowują i wykonują zapytanie,
a następnie próbują wykonać `close_prepared` zarówno po wyniku wykonania,
jak i po błędzie wykonania. Każdy `PgRow` zachowuje binarne wartości swoich
kolumn oraz wartości SQL null. Getter znacznika czasu zwraca nanosekundy dla
mikrosekund przed i po epoce PostgreSQL, a dla nieskończonych znaczników czasu
zgłasza błąd dekodowania. Zachowaj strażnika do zakończenia operacji, przechwyć
jej wynik, a następnie jawnie spróbuj zwolnić przed propagacją zwykłego błędu
zapytania. `release().await` nie zwraca potwierdzenia dostarczenia ani werdyktu
o stanie zdrowia; sprzątanie po panice i anulowaniu nadal podlega
[ograniczeniom puli](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Przechwyć wynik, aby zwykły błąd zapytania nie pominął zwolnienia.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Metoda | Wynik powodzenia |
|---|---|
| `query` | Wszystkie wiersze jako `List<PgRow>`. |
| `query_one` | Pierwszy `PgRow`; zgłasza SQLSTATE `02000`, gdy brak dostępnego wiersza. |
| `query_one_opt` | Pierwszy wiersz jako `Maybe<PgRow>`, z `Maybe.None` dla pustego wyniku. Wiersze dostarczone bez opisu powodują błąd adaptera. |
| `execute_with_params` | Znacznik polecenia jako `Text`, taki jak `UPDATE 3`. |

Ponadto cztery delegacje bez parametrów przekazujące wywołanie do wewnętrznego
`AsyncPgConnection`: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Kodowanie parametrów.** Wywołujący przekazuje `List<Maybe<TypedValue>>` —
zwykle tworzoną przez konstruktory `Tv*` z
`core.database.postgres.wire.typed`. `Maybe.None` koduje się jako SQL NULL;
`Maybe.Some(value)` przechodzi przez binarny koder per-OID i trafia do
sekcji parametrów ramki Bind.

**Projekcja wyników.** Każda komórka z `List<List<TypedValue>>` zwracanego
przez `execute_prepared_typed` jest kodowana do `WireValue` w formacie binarnym
(`WireFormat.FmtBinary`) za pomocą `core.database.postgres.wire.typed.encode_result_cells`,
zachowując wartości SQL NULL, dzięki czemu `PgRow` obsługuje zarówno wyniki TEXT
prostych zapytań, jak i wyniki binarne zapytań przygotowanych za pośrednictwem
swoich ujednoliconych getterów ze sprawdzaniem OID.

## Asynchroniczni słuchacze i kopie zapasowe bazowe {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` zwraca uchwyt po tym, jak aktor roboczy uwierzytelni się i skonfiguruje gniazdo. Wywołaj `subscribe(channel, capacity).await`, aby utworzyć lokalnego odbiorcę, a następnie `listen(channel).await`, aby zarejestrować kanał w PostgreSQL. Odczytuj `channel`, `payload` i `sender_pid` z każdego powiadomienia.

`AsyncPgListener` dostarcza powiadomienia otrzymane podczas potwierdzania polecenia `LISTEN` lub `UNLISTEN`, zanim odczyta kolejną ramkę. Każdy pasujący subskrybent z miejscem w swojej kolejce otrzymuje kopię. Pełna kolejka porzuca kopię tego subskrybenta. Gdy wszyscy nadawcy poleceń rozłączą się, słuchacz wysyła do PostgreSQL komunikat `Terminate` i zamyka gniazdo.

Każdy wpis przestrzeni tabel podaje swój OID PostgreSQL (`oid`), ścieżkę źródłową (`location`) oraz szacowany rozmiar w blokach 1024-bajtowych (`size_kb`). Fragment przestrzeni tabel niesie swój indeks liczony od zera oraz swoje bajty w `BseTsChunk { ts_idx, bytes }`.

Sklonowane uchwyty `AsyncBaseBackupSession` konsumują jeden strumień zdarzeń. Wywołanie `close().await` opróżnia nieprzeczytane zdarzenia i zwraca wynik końcowy aktora roboczego. Każdy uchwyt może pobrać oryginalny błąd bazy danych nawet po tym, jak jeden czytelnik skonsumuje `BseFailed`. Porzucenie ostatniego uchwytu przerywa oczekujący odczyt z gniazda.

W interpreterze słuchacz ustępuje wykonania między odczytami z gniazda, dzięki czemu wywołujący mogą subskrybować, wydawać polecenia i odbierać powiadomienia na tym samym połączeniu. Gdy kolejka zdarzeń kopii zapasowej jest pełna, aktor roboczy ustępuje wykonania, dopóki czytelnik nie zwolni miejsca. Fragmenty przestrzeni tabel, fragmenty manifestu i zdarzenie końcowe zachowują swoją kolejność protokołu. W interpreterze oczekujący odczyt z gniazda kopii zapasowej nadal może zajmować wątek zgłaszający.

## Replikacja strumieniowa {#streaming-replication}

Połączenie replikacyjne wchodzi w tryb strumieniowy, gdy PostgreSQL wyśle
`CopyBothResponse`. Pierwsza ramka WAL pozostaje dostępna dla czytelnika.
Klony asynchronicznego połączenia współdzielą gniazdo. Odczyty pobierają ramki
na żądanie. Uzgadnianie i polecenia używają transportu synchronicznego, a
bezczynne odczyty strumieniowe zwalniają blokadę sesji między próbami z limitem czasu.

`AsyncPgReplicationConnection.attach_cancellation_token` oraz
`LsnTracker.attach_cancellation_token` przyjmują `&CancellationToken`. Wywołujący
może przekazać `source.token()` i zachować kontrolę przez `source.cancel()`.
Połączenie akceptuje już anulowany token. Zamknięcie połączenia wycofuje
jego oczekujące rejestracje.

Zamknięcie aktywnej sesji replikacji wysyła jedną ramkę PostgreSQL `Terminate`
i zwalnia gniazdo. Jeśli zapis ramki zawiedzie, `close().await` zwraca błąd
transportu. Kolejny odczyt zgłasza błąd końcowy raz, a następnie zwraca
`Maybe.None`. Drugie zamknięcie na współdzielonej sesji kończy się powodzeniem.

Dla replikacji logicznej z `pgoutput` każda zmiana wiersza niesie opis relacji
obowiązujący w chwili dekodowania zmiany. `PgoRelationCache.record` zapisuje
deskryptor według identyfikatora relacji i zwraca `Shared<RelationMessage>`.
Wyszukanie współdzieli ten sam deskryptor. Późniejsze ogłoszenie schematu zastępuje
wpis w pamięci podręcznej. Już dostarczone zdarzenia zachowują swoje poprzednie
nazwy kolumn i OID typów, nawet po zwolnieniu pamięci podręcznej.

`decode_pgoutput` odczytuje jeden ładunek na raz. Rozpoczęcie strumienia
odróżnia pierwszy segment od kontynuacji. Przerwanie strumienia niesie
identyfikator transakcji najwyższego poziomu oraz identyfikator przerwanej
podtransakcji. Jego opcjonalne `position` zawiera zarówno pozycję WAL, jak
i znacznik czasu przerwania. PostgreSQL wysyła tę parę, gdy od wersji 4
protokołu włączone jest równoległe strumieniowanie. Dekoder odrzuca niepoprawne
flagi, niepełne pary i nadmiarowe bajty w rozpoznanych komunikatach. Zachowuje
ładunek nieznanych znaczników komunikatów.
[Formaty komunikatów replikacji logicznej PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Wywołaj `update_received`, gdy konsument otrzyma WAL, `confirm_flush` po
trwałym zapisie oraz `confirm_apply` po zastosowaniu po stronie odbiorcy.
Śledzenie raportuje zastosowany prefiks aż do potwierdzonej pozycji opróżnienia.
Jego zamknięcie czeka na zatrzymanie okresowego sprzężenia zwrotnego i wraca po
zapisaniu końcowej ramki statusu do gniazda. PostgreSQL udostępnia zgłaszane
pozycje jako `write_lsn`, `flush_lsn` i `replay_lsn` w `pg_stat_replication`.

## Obecne ograniczenia {#whats-not-in-this-module-yet}

* Wzorce odporności puli połączeń (automatyczne ponowne łączenie + ponawianie).
* Typowany kodek `pgvector`.

Zobacz także: [stdlib → bazy danych](./database.md) dla powierzchni
międzybazowej oraz
[stdlib → bazy danych (mysql)](./database-mysql.md) dla
bliźniaczej implementacji.
