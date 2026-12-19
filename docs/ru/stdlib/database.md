---
title: "core.database — нативный SQLite (кодовое имя «loom»)"
description: "Реализация SQLite 3.x на чистом Verum — 8-уровневый стек хранения (от L0 VFS до L7 API) с пейджером на базе акторов, кэшем страниц на арене CBGR, WAL + журналом отката и инвариантами B-дерева и WAL, верифицированными через SMT."
status: undocumented
locale: "ru"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/ru/docs/stdlib/database"
---

# `core.database` — нативный SQLite («loom») {#core-database-native-sqlite-loom}

`core.database.sqlite.native` — кодовое имя **loom** — представляет собой
реализацию SQLite 3.x на чистом Verum. Она не содержит ни строчки кода на C;
каждый уровень, от виртуальной файловой системы до интерпретатора VDBE,
написан на Verum с использованием аренного аллокатора, асинхронного рантайма и
дерева супервизоров стандартной библиотеки для оркестрации.

loom существует потому, что реализация SQLite на C предполагает однопроцессную
POSIX-подобную среду — встраивание его внутрь рантайма Verum даёт нам:

- **Структурированную конкурентность.** Пейджер представляет собой актор,
  контролируемый деревом супервизоров стандартной библиотеки; задачи
  чекпоинтера, записи в WAL и курсоров работают под управлением тех же
  механизмов времени жизни, что и любая другая подсистема Verum.
- **Кэш страниц на базе арены.** Страницы размещаются в арене CBGR (ссылки
  с поколениями и возможностями) с тегами поколений и эпох, поэтому
  заблудившийся курсор после перезапуска пейджера завершается с безопасной
  ошибкой, а не возвращает устаревшие байты.
- **Машинно-проверяемые инварианты.** Балансировка B-дерева, контрольные
  суммы заголовка WAL и согласованность слотов страниц снабжены контрактами
  `@verify`, которые слой SMT доказывает на этапе сборки.
- **Тестируемость.** `MockVfs` с внедрением сбоев реализует тот же протокол
  `VfsProtocol`, что и промышленная реализация `PosixVfs`, благодаря чему
  детерминированное симуляционное тестирование (DST) в сопоставлении с реальным
  SQLite является первоклассным режимом тестирования.

## Архитектура {#architecture}

Кодовая база организована сверху вниз в восемь слоёв (от L0 — VFS до L7 —
публичного API) с одним правилом: каждый уровень зависит только от уровней
ниже него. Подробный разбор в
[`Loom — глубокий разбор движка SQLite`](./database-sqlite-architecture)
рассматривает каждый слой в отдельности; диаграмма ниже даёт общий обзор.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Сессия: Connection, SchemaCache, TxMode"]
    L5["L5 SQL: лексер, парсер, резолвер, планировщик, кодогенератор"]
    L4["L4 VDBE: регистровая SSA-ВМ байткода, 89 опкодов"]
    L3["L3 B-дерево: курсоры, разметка страниц, балансировка"]
    L2["L2 Записи: varint, аффинность типов, сопоставление"]
    L1["L1 Пейджер: актор, кэш страниц, WAL + журнал отката"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ортогональные оси:

| Ось | Зона ответственности |
|-----|----------------------|
| **S** — Супервизия (Supervision) | Дерево супервизоров над пейджером и чекпоинтером; распространение сбоев через `core.runtime.supervisor` |
| **O** — Наблюдаемость (Observability) | Спаны `core.tracing` вокруг каждого уровня; счётчики и гистограммы `core.metrics` |
| **V** — Верификация (Verification) | Типы-уточнения `@verify` + инварианты B-дерева и WAL, доказываемые через SMT |
| **T** — Тестирование (Testing) | DST, фаззинг (`vcs/fuzz/sqlite/`), дифференциальное тестирование против C-SQLite |

## Повторное использование стандартной библиотеки {#stdlib-reuse}

loom намеренно спроектирован *не* как изолированный монолит. Он использует:

| Примитив стандартной библиотеки | Где применяется |
|---------------------------------|-----------------|
| `core.encoding.varint` | Кодирование varint в SQLite (заголовки записей, rowid) |
| `core.collections.{btree, map}` | Упорядоченные отображения в памяти (временные таблицы, сортировщик) |
| `core.collections.list`, `core.collections.map` | Буферы страниц во владении и поиск по номеру страницы в кэше пейджера |
| `core.async.{nursery, channel}` | Почтовый ящик актора пейджера и воркер чекпоинтера |
| `core.runtime.supervisor` | Супервизия пейджера и чекпоинтера |
| `core.tracing`, `core.metrics` | Наблюдаемость |
| `core.sys.locking`, `core.sys.durability` | Платформенный ввод-вывод, блокировки POSIX, `fsync` / `fdatasync` |

## Открытие базы данных {#opening-a-database}

`Database.from_connection(connection)` принимает во владение открытое
соединение `SqliteNativeConnection`, сохраняя его режим доступа и любую активную
транзакцию.

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Три уровня полномочий — только чтение / чтение-запись / администратор (DDL).
    let mut db: Database = open_readwrite()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)".into())?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')".into())?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id".into())?;
    for row in rows.iter() {
        let _id = row[0].as_int();
        let _name = row[1].as_text();
    }
    Ok(())
}
```

### Уровни полномочий {#capability-levels}

| Режим | Может выполнять SELECT | Может выполнять INSERT / UPDATE / DELETE | Может выполнять CREATE / DROP / ALTER |
|-------|------------------------|------------------------------------------|---------------------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

Попытка выполнить операцию, превышающую выданные полномочия, немедленно
завершается ошибкой `DbError.DbReadonly` или `DbError.DbAuthDenied` — она
обнаруживается *до* попадания выражения в VDBE, так что никакой частичный эффект
не может просочиться.

## L7 — публичный API {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Аффинный дескриптор транзакции — см. раздел «Аффинный тип Transaction» ниже.
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // аффинное потребление
}
```

### Аффинный тип `Transaction` {#affine-transaction}

`Transaction` объявлен как `affine`: он допускает **не более одного
потребляющего использования**. Само объявление не требует обязательного
потребления до выхода из области видимости. Более строгое локальное требование
потребления выражается с помощью `linear` или `@must_consume`; данные
дескрипторы транзакций не имеют ни того, ни другого. См.
[линейность](/ru/docs/language/linearity).

Вызывающий код обязан явно завершить вручную открытую транзакцию с помощью
`commit_tx` или `rollback_tx` и обработать возвращённую ошибку. Это требование
использования API, а не гарантия, выводимая из модификатора `affine`. Ранний
выход (`return`), паника или отмена задачи могут обойти завершающий вызов.
Автоматический откат и освобождение ресурсов на таких путях не подтверждены
для обоих бэкендов исполнения. Потребление токена также не доказывает, что
операция базы данных завершилась успешно: терминальный вызов может вернуть ошибку
уже после принятия владения.

```verum
public type affine Transaction is {
    started_at_depth: Int,    // снимок глубины транзакции для проверки корректности
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Глубоко эшелонированная защита: `commit_tx` проверяет глубину транзакции на
соединении (поддерживаемую каждым эквивалентом серверного `ReadyForQuery`) и
отказывается выполняться, если осталась незакрытая точка сохранения (savepoint)
— возвращая `DbMisuse(...)` вместо повреждения состояния транзакции.

### Транзакции с ограниченной областью действия {#scoped-transactions}

`Database.with_transaction(work)` принимает владение открытым соединением и
возвращает его обратно вместе с результатом. Этот метод запускает отложенную
(deferred) транзакцию. `with_transaction_immediate(work)` запускает немедленную
(immediate) транзакцию. Если транзакция уже открыта, вызывающий код получает то
же соединение и ошибку `DbMisuse`. Ранее открытая транзакция остаётся активной.

Реализуйте протокол `SqliteTransactionWork`, объявите связанный тип `Output` и
реализуйте `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`.
Результат может переносить как данные во владении, так и ссылку, предоставленную
вызывающим кодом и переживающую транзакцию.

Во время `run` вызов `session.execute(&sql)` выполняет SQL на исходном
соединении. `session.query_all(&sql)` считывает строки во владение, а
`session.inspect(observer)` передаёт базу данных во временное пользование
синхронному наблюдателю, возвращающему `Result<(), SqliteApiDbError>`. Внешняя
операция управляет границами транзакции. Попытка выполнить `BEGIN`, `COMMIT`,
`ROLLBACK`, `SAVEPOINT` или `RELEASE` через `session.execute` возвращает
`DbMisuse`.

Сессия транзакции закрывается до того, как соединение будет возвращено.
Удержанная сессия при последующем использовании возвращает `DbMisuse`.
Результат `Ok` фиксирует изменённые строки. Ошибка фиксации возвращается
вызывающему коду. Результат `Err` откатывает изменения строк и сохраняет ошибку
операции. Изменения схемы, такие как `CREATE TABLE`, переживают откат в
каталоге в памяти нативного соединения.

Следующий обработчик создаёт таблицу и записывает платёж. Вызывающий код
использует возвращённое соединение для чтения зафиксированной суммы `41`.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### Онлайн-резервное копирование {#online-backup}

`backup_to_path_in_one_go` копирует зафиксированные страницы SQLite, закрывает
файл назначения и заново открывает готовый файл. Функция возвращает открытый
объект `Database` или ошибку копирования, финализации, закрытия либо повторного
открытия.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

Для ограниченного по объёму копирования функция `backup_init_to_path(&source, path)`
открывает файл назначения. `backup_init_into(&source, destination)` принимает
существующую доступную для записи базу данных. Возвращаемая аффинная сессия
`BackupSession` владеет этим назначением. Передавайте одно и то же исходное
соединение в каждый вызов `backup_step`. Используйте `from_n_pages(n)` для
запроса пакета страниц. Ноль запрашивает отсутствие работы, а отрицательное
значение — копирование всех оставшихся страниц. `session.page_count()` и
`session.remaining()` сообщают прогресс в страницах.

Успешный завершающий шаг записывает подготовленные страницы, изменяет размер
назначения до размера источника, проверяет его физический размер и применяет
настроенную политику синхронизации назначения. После этих операций он
возвращает `BoDone`. Сбой ввода-вывода возвращает `BoFailed`. И `backup_finish`,
и `backup_abandon` передают находящееся во владении назначение вызывающему
коду. Прерванная сессия может содержать неполные страницы. Её файл остаётся
под монопольной блокировкой до закрытия возвращённой базы назначения.
`Database.close()` сбрасывает ожидающие страницы и освобождает базовый
дескриптор. Он возвращает единичный тип (`()`). Ошибка ввода-вывода при
финализации может оставить файл назначения записанным частично.

Вспомогательные функции открытия файлов используют страницы размером 4096 байт.
Источник обязан использовать журнал отката (rollback journal), а размер страницы
в его заголовке должен совпадать с размером пейджера. Используйте то же имя
пути, которое SQLite применяет для каждой базы данных и её журналов. Пакет
копирования удерживает разделяемую (shared) блокировку SQLite на источнике.
Между пакетами изменение числа страниц или счётчика изменений в заголовке
SQLite перезапускает копирование заново, включая фиксацию транзакции, которая
сохраняет прежний размер файла. Назначение удерживает монопольную (exclusive)
блокировку SQLite от инициализации до финальной синхронизации. Конфликтующая
блокировка, активная транзакция источника или грязный (dirty) пейджер
возвращают `DbBusy` при инициализации.

Операция отвергает источник или назначение с соседним файлом `-journal` или
`-wal`, включая журналы, сохранившиеся после сбоя. Завершите восстановление
средствами SQLite перед копированием. Источник в режиме WAL и изменения SQL,
удерживаемые в каталоге в памяти или строковом хранилище соединения, также
возвращают `DbUnsupported`. Копирование, при котором источник и назначение
являются одним и тем же файлом, возвращает `DbMisuse`.

### Хуки уровня соединения {#connection-level-hooks}

Восемь поверхностей наблюдения (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) подключаются через
`Database.set_*_hook`. Побеждает последний зарегистрированный подписчик.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` срабатывает *до* того, как соединение окончательно завершит
`COMMIT`; значение `CdAbort(msg)` превращает его в принудительный `ROLLBACK`.
Хук обновления (update-hook) срабатывает из опкодов Insert / Update / Delete
уровня L4 VDBE — журнал мутаций записывается на время исполнения программы и
воспроизводится мостом обратной записи L6, так что подписчики получают кортежи
`(op, schema, table, rowid)` для каждой зафиксированной мутации строки.

### Типизированный интерфейс PRAGMA {#typed-pragma-surface}

Необработанный вызов `db.execute("PRAGMA cache_size = 1000")` работает, но
теряет типобезопасность — опечатки в именах (`cach_size`) в C-версии SQLite
молча ничего не делают. Типизированный интерфейс использует перечисление
`PragmaKind`, поэтому опечатки превращаются в *ошибки компиляции*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Обобщённый интерфейс (`pragma_get` / `pragma_set`) возвращает и принимает
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
для вызывающего кода, которому требуется хранить значение абстрактно (драйвер
CLI, REPL, воспроизведение журнала аудита).

`pragmas.dispatch.execute` также принимает `PragmaConfig` в памяти. Он
разрешает имена без учёта регистра и принимает либо присвоенный регистр, либо
аргумент в круглых скобках. Чтение `pragma_list` возвращает имена из того же
каталога, который используется для поиска. Недопустимые значения возвращают
`PrError` и сохраняют предыдущую настройку. Например, `page_size` принимает
степени двойки от 512 до 65536. Операции, требующие данных страниц или схемы,
включая `integrity_check`, возвращают `PrError` в этой точке входа.

### Инкрементальный ввод-вывод BLOB {#incremental-blob-i-o}

Открывает дескриптор для ячейки типа BLOB или TEXT в таблице с rowid. Чтения
копируют запрошенный диапазон байтов. Записи сохраняют тип хранения и исходную
байтовую длину. Запись TEXT, приводящая к недопустимой последовательности UTF-8,
возвращает `DbDataTypeMismatch` и оставляет ячейку нетронутой.

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` возвращает размер, зафиксированный при открытии. Пустая операция
всё равно проверяет дескриптор, смещение и разрешение на запись. Неудавшийся
вызов `blob_reopen` делает дескриптор недействительным. Нативное строковое
хранилище в настоящее время идентифицирует строки по позиции, поэтому закрывайте
дескрипторы до удаления или переупорядочивания строк в таблице.

### Кэширование идентификаторов скомпилированных выражений {#caching-compiled-statement-ids}

Модуль `core.database.sqlite.native.stmt_cache.cache` предоставляет
`StatementCache<P>` для вызывающего кода, который назначает целочисленные
идентификаторы скомпилированным выражениям. Создайте кэш с помощью
`cache_new(capacity, lru())`, `lfu()` или `fifo()` из соседнего модуля `policy`.
Кэш владеет переданной политикой. Чтобы выбрать политику во время исполнения,
передайте `borrow_policy(policy)` с живой ссылкой `&dyn EvictionPolicy`.

`insert` и `lookup` принимают текст SQL и монотонную метку времени в
наносекундах. Попадание обновляет метку времени записи и счётчик повторного
использования. Вставка эквивалентного ключа заменяет идентификатор его
программы и регистрирует повторное использование. LRU вытесняет запись с самой
старой меткой времени. LFU вытесняет наименее используемую запись, разрешая
равенство по метке времени. FIFO выбирает по порядку вставки. Пользовательская
политика может инспектировать `evictable()`, `use_count()` и `last_used_ns()` на
каждом кандидате. Полный кэш возвращает `CeNoSpace`, если политика отказывается
вытеснять или выбирает закреплённую либо выходящую за границы запись.

`pin` защищает запись от вытеснений и `clear_unpinned()`. `stats_snapshot()`
сообщает количество попаданий, промахов, вытеснений, закреплённых записей и
ёмкость. `CacheKey.positional_parameter_count()` и `named_parameter_count()`
возвращают количество вхождений безымянных заполнителей и число различных
именованных параметров.

### Чтение списков вхождений FTS5 {#reading-fts5-postings}

Модуль `core.database.sqlite.native.fts5.index` принимает вхождения через
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
переносит текущий словарь термов в сегмент L0. Последующий `lookup(&term)`
сливает совпадающие вхождения из каждого сегмента и живого буфера в порядке
возрастания rowid, столбца и позиции токена. `PostingList.get(index)` возвращает
опциональное вхождение с этими тремя координатами. `term_frequency()`
подсчитывает вхождения, а `unique_rowids()` подсчитывает различные знаковые
идентификаторы строк.

### Фасад адаптера Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` адаптирует явные дескрипторы транзакций,
резервное копирование, хуки, PRAGMA и операции над BLOB к
`core.database.common.error.DbError`. Используйте `begin_tx`, `commit_tx` и
`rollback_tx` на адаптере. Для транзакционной работы с ограниченной областью
действия используйте `core.database.sqlite.native.l7_api.Database`.

### Пулы соединений и освобождение {#connection-pools-and-release}

`SqlitePool`, `PgPool` и `MysqlPool` владеют своими конфигурациями адаптеров.
`launch` проверяет ограничения и открывает настроенное минимальное количество
соединений. Минимум, равный нулю, откладывает первую попытку подключения до
вызова `acquire`. Когда адаптер возвращает ошибку открытия, пул передаёт её
вызывающему коду. Пользовательский `ConnectionPool<C>` принимает синхронную
фабрику.

Успешный `acquire` возвращает аффинный `PooledConnection<C>` со свежим
идентификатором выдачи (checkout ID). Его соединение и арена перемещаются
вместе. Возврат здоровой выдачи делает то же самое соединение доступным для
повторного использования, включая изменения, внесённые через `conn_mut()`.

Оба метода освобождения потребляют выдачу. Выбирайте способ завершения на
каждом пути возврата, включая пути обработки ошибок.

| Вызов | Поведение после захвата блокировки пула | Ограничения |
|---|---|---|
| `release_healthy()` | Сбрасывает арену соединения, возвращает соединение и арену в очередь, уменьшает счётчик выданных соединений, затем уведомляет ожидающий поток. | Оценку исправности предоставляет вызывающий код; этот вызов не выполняет проверку работоспособности. |
| `release_discard(reason)` | Уничтожает арену, освобождает значение соединения, уменьшает счётчик выданных соединений, затем уведомляет ожидающий поток. | Явный вызов закрытия драйвера поставщика отсутствует; отбрасывание значения не доказывает, что его базовые ресурсы были закрыты. |

Оба метода возвращают `()`. Отравленная блокировка (poisoned lock) не позволяет
обновить очередь и счётчики. Выход из области видимости, паника или отмена
способны оставить выдачу невозвращённой. Остановите новые выдачи перед вызовом
`drain`. Он ожидает завершения активных выдач до истечения таймаута и
уничтожает арены простаивающих соединений. Очистка соединений уровня поставщика
зависит от конкретного типа соединения.

`pool.stats()` возвращает `PoolStatsSnapshot`. Его поле `idle` подсчитывает
припаркованные соединения. `in_use` подсчитывает выданные соединения и
резервирования, фабрика которых ещё открывает соединение. `total` — их сумма.
`total_acquired` подсчитывает успешные выдачи, `total_timeouts` — таймауты
ожидания выдачи, а `total_errors` — неудачные вызовы фабрики. Каждый здоровый
возврат увеличивает `total_arena_resets`. Отравленная блокировка пула даёт
снимок, в котором все семь полей равны нулю. [Пул соединений](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` — отдельное аффинное представление
протокола. Оно предоставляет конструктор и аксессоры, но не имеет реализации
`release`, `with_connection` или `Drop`. Это не тот конкретный дескриптор,
который возвращается данными синхронными пулами.

Асинхронные пулы PostgreSQL и MySQL используют другие аффинные охранники:
`AsyncPgPoolGuard` и `AsyncMysqlPoolGuard`. Их явный метод `release().await`
пытается отправить сообщение в канал; объявленные тела `Drop` пытаются
выполнить неблокирующий `try_send`. Оба метода игнорируют результат отправки, и
ни один не принимает признак исправности или отбрасывания. Эти реализации не
подтверждают успешный возврат или корректное время вызова деструктора при
интерпретации и нативном исполнении, особенно при панике или отмене. См. пути
освобождения в `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` и `core/database/mysql/async_pool.vr` для
изучения поведения на уровне исходного кода.

### Наблюдение за передачей COPY {#observing-copy-transfers}

Модули массовой записи PostgreSQL COPY и MySQL предоставляют
`CopyMetricsSnapshot`. Его методы `chunks_sent()` и `bytes_sent()` подсчитывают
успешные записи. `cancellations()` сообщает о событиях отмены.
`last_write_us()` возвращает время последней записи в микросекундах с начала
эпохи Unix и ноль при инициализации.

`CopyMetrics.clone()` разделяет живые счётчики. Снимок содержит скопированные
числа и сохраняет свои значения по мере продолжения передачи. Каждый счётчик
считывается независимо во время конкурентных записей.
`microseconds_since_last_write()` возвращает `-1` до первой записи и
ограничивает прошедшее время нулём, если системные часы сдвинулись назад.

### Повторная попытка операции с базой данных {#retrying-a-database-operation}

Используйте `run_with_retry_sync(policy, body)` для операции, которую можно
безопасно выполнить повторно. Тело возвращает `Result<R, DbError>`. Исполнитель
возвращает первый успешный результат либо исходную ошибку, когда
`DbError.is_retryable()` возвращает false или исчерпан бюджет попыток.
`RetryPolicy.default()` допускает пять попыток, включая первую, `aggressive()`
допускает десять, а `disabled()` запускает тело один раз. [Политика повторов](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Каждая повторная попытка выбирает задержку между нулём и текущим
экспоненциальным потолком. `policy.with_seed(seed)` воспроизводит одинаковые
задержки при каждом запуске. Нулевое начальное значение (seed) выбирает
последовательность по умолчанию. Синхронный исполнитель ждёт перед следующей
попыткой. Асинхронный `run_with_retry` принимает то же тело и ожидает таймер.
Варианты `run_with_retry_inspect_sync` и `run_with_retry_inspect` вызывают
наблюдателя перед каждой повторной попыткой с номером неудачной попытки
(начиная с единицы), сообщением об ошибке и выбранной задержкой в
миллисекундах. [Исполнители повторов](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Адаптивный расчёт размера пула {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` стартует с одного
соединения на каждый ЦП, но не менее одного. Потолок по умолчанию равен
удвоенному начальному размеру, ограниченному `Int.MAX`. Передавайте задержки
получения соединения в миллисекундах в `record_acquire_latency`. После
наблюдения положительной задержки `tick()` сравнивает сглаженную задержку с
минимальной зафиксированной задержкой. Разница менее 3 мс увеличивает
рекомендацию на единицу, а разница более 6 мс уменьшает её на единицу. Значения
от 3 до 6 мс включительно сохраняют текущий размер. `resize_count()` подсчитывает
изменения рекомендованного размера. [Конфигурация расчёта размера](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Супервизор пула](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Дескрипторы пула, типизированные по возможностям {#capability-typed-pool-handles}

`Database<P, C>` хранит разделяемый пул типа `P`. Его маркер `C` выбирает
методы адаптера, которые может вызывать обработчик. Адаптер заимствует базовый
пул на время выдачи соединения. Приложения могут инспектировать маркер через
`capability_name()`, а флаги времени исполнения — через
`capabilities().has(flag)`.

Используйте `SqliteConnection.query_all(&sql)` для чтения всех строк в порядке
результата. `query_first(&sql)` останавливается после первой строки и возвращает
пустой список, если запрос не дал строк. Оба метода принимают разделяемую
ссылку на соединение. Они читают результаты `SELECT` и каталожные `PRAGMA`.
Запрос на изменение, отправленный через любой из этих методов чтения, возвращает
SQLSTATE `25006`. Для изменений используйте `SqliteConnection.execute`.

Импортируйте протоколы операций из `core.database.sqlite` при работе с
`Database<SqlitePool, C>`. Маркер `C` определяет, какие операции может вызывать
дескриптор.

| Протокол | Требуемые полномочия | Операции |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Успешный запрос с нулём строк возвращает пустой список из `query_rows` и
`Maybe.None` из `query_first`. Каждая транзакция удерживает одну выдачу из пула
до тех пор, пока `commit()` или `rollback()` не потребит её
`SqliteTxScope<SqlitePool>`. Анонимная база данных SQLite в памяти принадлежит
одному соединению. Пул с максимумом в одно соединение сохраняет её таблицы при
здоровых возвратах. Отбрасывание этого соединения заставляет следующую выдачу
открыть новую базу данных.
[Соединение SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Пулированные операции SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Дескриптор администратора можно сузить до доступа чтение/запись/транзакции или
только чтение. Также он может явно делегировать `COPY`. Итоговый дескриптор
`DbCopy` несёт полномочия READ, WRITE и COPY. Его можно сузить до `DbRead`.
Дескриптор уведомлений PostgreSQL несёт полномочия READ и NOTIFY. Создайте его
из пула с помощью `notify_database_from_pool`. Сервер базы данных проверяет права
аутентифицированной роли для текста SQL, отправляемого методом. [Дескриптор базы данных](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Маркеры полномочий](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Снимки каталога {#catalog-snapshots}

PostgreSQL и MySQL предоставляют `introspect_schema(conn, schema)` в модуле
`introspect` каждого адаптера. Результатом является
`core.database.common.schema.SchemaSnapshot`. Используйте `snapshot.table("", name)`
для поиска таблицы в захваченной схеме по умолчанию или передайте имя схемы
явно. `schema_diff.diff(before, after)` возвращает упорядоченный список
изменений и оставляет оба входных снимка доступными для вызывающего кода.

Составные внешние ключи сохраняют сопоставление каждого локального столбца с
соответствующим ссылочным столбцом. Адаптер PostgreSQL читает эти пары в порядке
объявления ограничения, в том числе когда внешний ключ перечисляет ссылочные
столбцы в ином порядке, чем уникальный индекс.

SQLite предоставляет `introspect(&mut conn)` в `core.database.sqlite.introspect`.
Она читает версию движка из `sqlite_version()` и проверяет класс хранения и
позицию полей каталога. Отсутствующая версия, некорректная строка или известная
таблица без метаданных столбцов возвращают ошибку базы данных. В нативном
SQL-движке всё ещё отсутствует генерация строк для каталожных `PRAGMA`, поэтому
полный живой снимок схемы SQLite пока недоступен.

### Записи журнала миграций {#migration-journal-entries}

Независимый от поставщика протокол `MigrationStore` в
`core.database.common.migrations.store` принимает владение значением
`JournalEntry`, переданным в `upsert_entry(entry)` и
`execute_step(sql, entry)`. Адаптер может сохранить строку в своём журнале после
завершения вызова. Выражение, передаваемое в `execute_step`, — это разделяемая
ссылка `&Text`. Исполнитель миграций заимствует её из плана миграции как для
прямых шагов, так и для шагов отката.

Нативный адаптер SQLite возвращает `migration_atomicity_unavailable` до запуска
транзакционного шага, поскольку изменения схемы переживают откат. Если
`transactional` установлено в `false`, он выполняет SQL, а затем записывает
запись журнала. Сбой SQL несёт код `migration_sql` и исходную диагностику
SQLite.

### Паритет возможностей с Postgres и MySQL {#postgres-mysql-parity-surface}

Те же архитектурные шаблоны распространяются и на другие бэкенды:

| Возможность | SQLite | Postgres | MySQL |
|---|---|---|---|
| Аффинная транзакция | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| Отмена запроса | (sqlite3_interrupt) | ✓ `cancel_running_query` | (KILL — в планах) |
| Pub/sub `LISTEN/NOTIFY` | (нет эквивалента) | ✓ `listen` / `notify` / `take_notifications` | (binlog — в планах) |
| Массовая загрузка `COPY` | (пакет в транзакции) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — в планах) |
| Подготовленные выражения | ✓ `prepare` | ✓ расширенный протокол | ✓ `prepare` / `execute_prepared` |
| Онлайн-резервное копирование | ✓ `backup_*` | (pg_basebackup — на стороне сервера) | (mysqldump — на стороне сервера) |
| Хуки | ✓ commit/rollback/update | (логическая репликация — сервер) | (binlog — сервер) |
| Типизированные Pragma | ✓ `pragma_*` | (нет эквивалента) | (нет эквивалента) |
| Ввод-вывод BLOB | ✓ `blob_*` | (большие объекты — в планах) | (серверный BLOB) |

### `SqliteApiDbError` — размеченная сумма типов в стиле SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

В рамках этого модуля живут два разных типа ошибок, и их различие важно при
сопоставлении в `match`. Этот тип принадлежит движку loom в
`core.database.sqlite.native.l7_api` и называется **`SqliteApiDbError`**.
КРОСС-АДАПТЕРНЫЙ `DbError` (`core/database/common/error.vr`) — это совершенно
другая сумма типов: `ConnectionFailed`, `QueryFailed`, `DecodeFailed`,
`EncodeFailed`, `TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — именно её выбрасывают адаптеры Postgres и MySQL.

Адаптеры могут конструировать `DbError.QueryFailed` с кодом `SqlState` из
`SqlState.parse`, который принимает пять заглавных букв ASCII или цифр.
`state.code()` заимствует валидированный текст. Для ошибки, специфичной для
поставщика, `AdapterSpecific.new(adapter, code, message, retryable)` записывает
собственный код адаптера и диагностическое сообщение. Его аксессоры `code()` и
`message()` заимствуют эти значения. Сообщения поставщика могут содержать
детали со стороны сервера.

Адаптер SQLite сохраняет нативное сообщение для `IOERR` и `CANTOPEN`. Оба кода
дают неповторяемую ошибку `DbError.Adapter`. Конкуренция за блокировку (`BUSY`
или `LOCKED`) допускает повторную попытку. Прерванное выражение даёт
`DbError.Cancelled`, а нарушение ограничения несёт SQLSTATE `23000`.

Сервисы могут использовать `DbError.is_retryable()` для принятия решений о
повторе и `as_constraint_violation()` для получения структурированной информации
о нарушении ограничений. Возвращаемое нарушение предоставляет `kind()` и
`detected_at()`, а также опциональные `column()` и `predicate()`. Тип-уточнение
на стороне клиента предоставляет свои `column` и `predicate`. Нарушение на
стороне сервера выводит `kind` из SQLSTATE и может предоставлять заключённое в
кавычки имя ограничения в `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // конкуренция за блокировку; повторить попытку
    | DbLocked                     // блокировка удерживается другой транзакцией
    | DbOutOfMemory
    | DbReadonly                   // попытка записи в соединении только для чтения
    | DbInterrupted                // отмена пользователем
    | DbIoError(Text)              // сбой нижележащей VFS
    | DbCorrupt(Text)              // нарушение контрольной суммы страницы или формата
    | DbFull                       // диск переполнен
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // нарушение контракта API (ошибка вызывающего кода)
    | DbAuthDenied
    | DbBindRange(Int)             // индекс параметра вне диапазона
    | DbNotADatabase
    | DbCompileError(CompileError) // парсер / резолвер / планировщик
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // возможность SQL ещё не реализована
```

Преобразование ошибок L6 в `SqliteApiDbError` выполняется в
`db_error_from_conn` — ошибка уровня L6 `ConnectionError.NotWritable` становится
`DbReadonly`, `NotAdmin` становится `DbAuthDenied` и так далее. Более
низкоуровневые ошибки выполнения VDBE оборачиваются в `DbStmtError`.

## L0 — виртуальная файловая система {#l0-virtual-filesystem}

Протокол `VfsProtocol` абстрагирует хранилище; промышленный и тестовый код
взаимодействуют с этим интерфейсом единообразно.

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

Каждый провайдер объявляет свой связанный тип `File`. Разделяемые типы-записи
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` и `ShmLockFlags` открывают
свои поля, чтобы провайдеры могли считывать запросы и сообщать о возможностях.
`VfsError` открывает `kind` и `message` для обработки сбоев хранилища
вызывающим кодом. `flags_default`, `flags_rwc`, `flags_ro`, `sync_default`,
`sync_full` и `device_flags_default` предоставляют соответствующие начальные
значения.

| Бэкенд | Назначение |
|--------|------------|
| `MemDbVfs` | Полностью в памяти — для баз `:memory:` и прогонов DST |
| `MockVfs` | Внедрение сбоев — `pwrite_returns_short`, `fsync_fails`, запланированные задержки — для тестирования детерминизма |
| `PosixVfs` | Промышленный бэкенд для Linux / macOS; `open` + `pread` + `pwrite` + `fsync` + рекомендательные блокировки POSIX |
| `Win32Vfs` | В планах — файловые дескрипторы Win32 + `LockFileEx` |

### Модель блокировок SQLite с пятью состояниями {#five-state-sqlite-locking}

Конечный автомат файловых блокировок SQLite смоделирован в
`core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (чтение)
    Shared --> Reserved: acquire_reserved (намерение записи)
    Reserved --> Pending: acquire_pending (ожидание монопольной)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

Константы `PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE`
соответствуют байтовым смещениям в спецификации формата файлов SQLite, благодаря
чему дисковый формат полностью совместим с C-SQLite в обе стороны.

## L1 — пейджер (актор) {#l1-pager-actor}

Пейджер владеет кэшем страниц и журналом WAL / отката. Он работает как актор
под управлением супервизора — каждый вызов чтения / записи / `begin_tx` /
`commit` проходит через типизированный почтовый ящик, что даёт:

- Конкурентные читатели разделяют снимок через WAL без взаимного блокирования.
- Некорректный запрос никогда не вызывает панику актора — проверки инвариантов
  выполняются до фиксации мутации.
- Чекпоинтинг работает на собственном соседнем акторе; противодавление
  (backpressure) передаётся через размер почтового ящика актора, а не через
  глобальный мьютекс.

## L2 — уровень записей {#l2-record-layer}

Записи, закодированные с помощью varint, с правилами приведения «аффинности
типов» SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Правила
сопоставления (collation) подключаются через протокол `Collation`; режимы
`BINARY`, `NOCASE` и `RTRIM` поставляются «из коробки».

## L4 — VDBE {#l4-vdbe}

VDBE — это регистровая SSA-виртуальная машина байткода, та же абстрактная
машина, которую использует реализация SQLite на C. Программы, скомпилированные
уровнем L5, исполняются на L4 через `PreparedStatement.step()`, который
возвращает одно из значений:

```verum
public type StepResult is
    | Done                     // выражение завершено
    | Row(Int, Int)            // начало строки + число столбцов; вызовите column(i) для чтения
    | Yield                    // передача управления корутиной (рекурсивный CTE, триггеры)
    | ExecError(Int, Text);    // расширенный код ошибки SQLite + сообщение
```

Опциональный конвейер SSA поднимает регистровую программу с помощью
`lift_vdbe_to_ssa(&program)`. Он возвращает `Result<SsaProgram, Text>`. Успешная
программа может быть оптимизирована или передана в `lower_ssa_to_vdbe`. На
ветвлении или цикле чтение регистра использует значение с той дуги, по которой
действительно произошёл вход в блок. Чтение регистра до его первой записи
использует его начальное значение из `VdbeState`. Свежие состояния
инициализируют регистры значением SQL `NULL`, а `set_reg` может задать явный
вход до начала исполнения. Подъём (lifting) возвращает ошибку с адресом
инструкции при встрече с неподдерживаемой операцией, например привязкой
позиционного параметра.

## L5 — фронтенд SQL {#l5-sql-frontend}

Классический конвейер: лексер → парсер → AST → резолвер (связывание имён +
аффинность типов) → планировщик (модель стоимости пространства поиска) →
кодогенератор (байткод VDBE). На данный момент охватывает:

| Категория | Поверхность |
|-----------|-------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (соединения, подзапросы, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Выражения | арифметика, сравнения, `IS NULL`, `IN (…)`, `CASE … WHEN`, встроенные скалярные функции |

Нативный парсер SQL принимает `ON CONFLICT … DO NOTHING` и
`ON CONFLICT … DO UPDATE SET …` в инструкции `INSERT`. Он сохраняет порядок
предложений конфликта, их предикаты `WHERE` и выражения вроде `excluded.name`.
Выполнение любой из этих форм через нативную базу данных возвращает ошибку
планирования до изменения каких-либо строк.

Расширенные возможности SQL (рекурсивные CTE, `WITHIN GROUP`, `OVER (…)`, FTS,
RTree) отражены через каталог `core.database.sqlite.native` — движок
распознаёт синтаксические формы ключевых слов и возвращает структурированную
диагностику *неподдерживаемой возможности* (*unsupported feature*), чтобы
вызывающий код мог корректно обработать её или откатиться к резервному пути,
а не аварийно завершиться в середине запроса.

## L6 — сессия {#l6-session}

`Connection` хранит:

- открытый `SqliteFile` (через L0)
- дескриптор пейджера (ссылку на актор)
- `SchemaCache` — каталог таблиц / индексов / триггеров в памяти, обновляемый
  операциями DDL
- конечный автомат транзакций (`TxState.Autocommit` / `Deferred` / `Immediate` /
  `Exclusive`)

`PreparedStatement.sql_text()` заимствует исходный текст SQL из
скомпилированной программы. Он сохраняет пробелы и комментарии между сбросами
выражения. SQLite разрешает имя каждой таблицы по каталогу соединения в момент
подготовки выражения. Чтения, вставки, обновления и удаления адресуются к
строкам этой таблицы. Составной запрос может читать несколько таблиц в рамках
одного соединения. Каждое подготовленное выражение считывает снимок строк в
памяти для корневых узлов своих таблиц. Закрытие или повторное открытие
курсора сохраняет изменения выражения. После того как управляемый вручную
писатель достигает `StepResult.Done`, передайте выражение в
`Database.flush_statement`. В случае успеха он возвращает выражение обратно.
Неудавшееся выражение оставляет строки соединения нетронутыми. Если тот же
корневой узел изменило другое выражение, подготовьте писатель заново на основе
актуальных строк.

API транзакций соединения восстанавливает свои строки в памяти при откате и
сохраняет их при фиксации. Курсор в памяти идентифицирует строку таблицы по её
позиции. Удаление предшествующей строки может изменить возвращаемый ROWID
последующей строки.

### Провайдеры виртуальных таблиц {#virtual-table-providers}

Провайдер реализует протокол `VirtualTable` из
`core.database.sqlite.native.vtabs.protocol`. Его методы `create` и `connect`
возвращают `VtabSchema` с описанием столбцов, их аффинностей и перечнем
скрытых столбцов. В `best_index` провайдер читает ограничения и запрашиваемый
порядок сортировки из `IndexInfo`. Для каждого принимаемого ограничения он
устанавливает соответствующую запись `constraint_usage`. Положительный
`arg_slot` назначает аргумент с нумерацией от единицы для метода `filter`
курсора. Ноль оставляет ограничение неиспользованным. Устанавливайте `omit`
только тогда, когда курсор проверяет ограничение самостоятельно.

## Наблюдаемость {#observability}

Каждый уровень порождает спаны трассировки:

| Уровень | Имя спана |
|---------|-----------|
| L7 | `db.prepare`, `db.execute`, `db.query` |
| L5 | `sql.compile`, `sql.plan` |
| L4 | `vdbe.run`, `vdbe.opcode.<NAME>` (условно при SQLITE_DEBUG) |
| L1 | `pager.read`, `pager.write`, `pager.checkpoint`, `wal.append` |
| L0 | `vfs.read`, `vfs.write`, `vfs.fsync` |

Счётчики метрик:

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds` (гистограмма)
- `pager_cache_hits_total`, `pager_cache_misses_total`, `pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## Инвентарь каталогов {#catalogue-inventory}

В дополнение к восьми уровням исполнения loom поставляет ~360 модулей *каталогов*
— чистые определения данных и предикатов для функциональной поверхности
SQLite. Каждый каталог кодирует одну хорошо известную возможность (pragma,
C-API, встроенную SQL-функцию, семейство опкодов) в виде типизированных сумм
типов, классификаторов и чистых вспомогательных функций, чтобы планировщик,
VDBE и API-слои могли ссылаться на них дословно, а набор тестов соответствия
мог фиксировать конкретные байты, коды и значения по умолчанию.

Каталоги условно сгруппированы по темам:

| Тема | Примеры | Количество |
|------|---------|------------|
| **Поверхность C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **Операторы SQL / встроенные функции** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **Особые случаи vtab** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **Элементы планировщика / VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **Внутренности пейджера / WAL / B-дерева** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **Сессии / changeset / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **Расширения JSON1 / FTS5 / RTree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **Кодирование / значения / типы** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **Поверхность DDL / DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **Диагностика / интроспекция** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **Прочее / каталоги волн 1–30** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

Строковый построитель SQLite подсчитывает байты. Если добавление превысит его
лимит, построитель сохраняет предыдущее содержимое и сообщает `SQLITE_TOOBIG`.
Дальнейшие добавления сохраняют эту ошибку до вызова `reset`. Это относится как
к добавлению текста, так и к повторяющимся одиночным байтам.

Используйте `finish_bytes`, чтобы забрать во владение список байтов, включая
встроенные NUL-символы или некорректный UTF-8. Используйте `finish`, чтобы
прочитать текстовый результат. Он проверяет накопленные байты и возвращает
`FErr(SQLITE_MISMATCH)` при некорректном UTF-8.

## Послойный перечень файлов {#layer-by-layer-file-inventory}

| Уровень | Файлы | Ключевые модули |
|---------|-------|-----------------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Pager**     | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Record**    | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

Сам движок насчитывает примерно 62 файла; вместе с каталогами и
вспомогательными модулями полное SQLite-совместимое дерево составляет ~1 400
файлов.

## Соглашения об именовании {#naming-conventions}

Авторы каталогов придерживаются небольшой, но строгой дисциплины именования,
которая сохраняет граф импортов чистым и предотвращает случайное перекрытие
(shadowing) типов стандартной библиотеки:

1. **Зарезервированные имена — никогда не переиспользовать как тип каталога.**
   `Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, а также
   конструкторы вариантов `Ok`, `Err`, `Some`, `None`. Объявление
   `public type Result is | RNull | RText` внутри каталога незаметно перекрывает
   `core.Result<T, E>` для любого соседнего модуля, импортирующего оба, и
   нижестоящее сообщение об ошибке выглядит как `"Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]"` — такое легко упустить. Используйте имя
   с префиксом проекта, например `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Имена модулей — в единственном числе, `snake_case`, ≤ 24 символов.**
   Предпочитайте `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), когда модуль отражает интерфейс C-API,
   или `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`), когда он
   отражает отдельную возможность.
3. **Варианты — с доменным префиксом.** Перечисление `Mode`, которое может
   сосуществовать с другим `Mode` из соседнего модуля, получает варианты с
   префиксами: `LmNormal` / `LmExclusive` для `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` для `journal_mode_pragma_api.JournalMode`.
4. **Имя подмодуля `mod_`**, когда естественное имя (`mod`, `module`, `iter`,
   `next`) конфликтует с ключевым словом Verum или протоколом стандартной
   библиотеки — см. `concat_ws_fn.fn_`, `format_fn.spec_`.

Защитная проверка в CI обходит дерево каталогов при каждом запуске и падает,
если какое-либо зарезервированное имя переопределено.

## Сборка и покрытие тестами {#build-coverage}

| Поверхность | Покрытие |
|-------------|----------|
| Каталоги / типизированный интерфейс | ~1 400 файлов `.vr`, ~368 модулей каталогов на 8 слоях движка; 511 дымовых тестов `@test: typecheck-pass` проходят успешно |
| Тесты соответствия времени исполнения | 5 дымовых тестов `@test: run-*`: `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Дифференциальный корпус против C-SQLite | 4 SQL-фикстуры в `vcs/differential/sqlite/cross-impl/sql/` (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`); драйвер в `vcs/differential/sqlite/compare.sh` |
| Бенчмарки производительности | 1 макрофикстура в `vcs/benchmarks/macro/db_query.vr` |
| Верификация | `@verify` доказывает инварианты баланса B-дерева и заголовка WAL |

## Гигиена сборки {#build-hygiene}

Две защитные проверки в CI обеспечивают соблюдение наиболее критичных
инвариантов:

1. **Гигиена именования.** Проверка CI обходит `core/database/sqlite/native/` и
   завершается ошибкой, если какой-либо каталог определяет
   `public type X is …` для любого имени из
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — все они живут в стандартной библиотеке и при переопределении
   незаметно перекрывают её типы.

2. **Детерминизм кодогенерации VBC.** Проверка CI порождает два дочерних
   процесса `vtest` на фиксированной фикстуре и проверяет побайтовое совпадение
   сигнатур (код возврата, stderr). Двухпроцессная схема выбрана намеренно —
   каждый дочерний процесс получает свежее начальное значение хэш-таблицы,
   поэтому любая вновь внесённая неупорядоченная итерация в конвейере
   кодогенерации (VBC, байткода Verum) немедленно провалит тест.

## Известные ограничения {#known-limitations}

* **Многостраничный цикл пейджера (round-trip)** — `memdb_pager_roundtrip.vr`
  помечен как `@test: typecheck-pass`, а не `run-*`: многостраничный цикл
  не завершается в контрольном прогоне. Проверка типов заняла менее секунды,
  но исполнение не выдало никакого вывода в течение трёх минут, включая первый
  `print` в `main`. Причина остаётся неустановленной; это не доказывает наличие
  узкого места в пейджере или росте коллекций.

  Отдельный контрольный тест `List<Byte>.push` на 512 000 элементов завершился
  за единицы секунд. Воспроизвести сравнение можно командами:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Это зафиксированные контрольные замеры, а не гарантия производительности.
  Одностраничный контрольный тест `page_roundtrip.vr` завершился успешно; он не
  подтверждает многостраничное покрытие.

* **`PosixVfs`** — готов к промышленному использованию: пути реальных БД
  маршрутизируются через `safe_open_raw` в обход рекурсии интерпретатора
  Уровня 0 при приведении параметра `&[Byte]`. Все 5 критических примитивов L0
  (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`) подключены
  к реальным системным вызовам; интеграция `core.sys.locking` и
  `core.sys.durability` на месте. Путь разделяемой памяти (`MappedFileShm`) для
  межпроцессного индекса WAL пока остаётся в работе.

* **Совместимость формата файлов с C-SQLite** — локальный диагностический стенд
  (игнорируемый Git) открывает реальные файлы SQLite 3.x сквозным образом через
  промышленный путь VFS; полная цепочка `parse_header → schema_walker → SELECT`
  является следующим диагностическим шагом (`DIAG-3..6` в очереди задач).

* **Приведение параметра `&[T]` в интерпретаторе VBC** — интерпретатор Уровня 0
  рекурсирует до глубины 16384 при передаче среза в качестве аргумента функции.
  Обходной путь: предоставление параллельной точки входа `_raw`, принимающей
  `&Byte` вместо `&[Byte]`; `PosixVfs.open` маршрутизируется через
  `safe_open_raw` именно по этой причине. Настоящее исправление относится к
  механизму передачи аргументов-срезов VBC — ожидается в рамках задачи
  `RUNTIME-3-DEEPER`.

* **Межмодульные методы `impl`-блоков в стандартной библиотеке.** Функция
  кодогенерации VBC `compile_module_items_lenient` может молча отбросить
  методы `impl`-блоков, тела которых ссылаются на межмодульные функции,
  отсутствующие в области видимости в точке вызова. Отброшенные методы
  проявляются во время загрузки модуля в виде предупреждений вида

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Обходной путь: добавить недостающий модуль в список `mount` потребителя
  (например, `mount core.database.sqlite.native.l5_sql.{parse_one}` рядом с
  `mount core.database.sqlite.native.l7_api.*`).

## См. также {#see-also}

- [`Loom — глубокий разбор движка SQLite`](./database-sqlite-architecture) —
  послойный разбор восьмиуровневого стека от L0 (VFS) до L7 (публичный API),
  фактические контракты на каждой восходящей границе и поверхность каталогов,
  расположенная рядом с движком.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL v3 на
  чистом Verum: SCRAM-SHA-256, расширенный протокол, аффинный `PgTransaction`,
  отмена запросов, `LISTEN/NOTIFY`, потоковая передача `COPY`.
- [`core.database.mysql`](./database-mysql) — драйвер бинарного протокола
  MySQL 8.0 на чистом Verum: `caching_sha2_password`, подготовленные выражения
  `COM_STMT_PREPARE`, аффинный `MysqlTransaction`.
- [`stdlib/encoding`](/ru/docs/stdlib/encoding) — где расположен кодек varint.
- [`stdlib/runtime`](/ru/docs/stdlib/runtime) — примитивы дерева супервизоров,
  используемые актором пейджера.
- [`stdlib/mem`](/ru/docs/stdlib/mem) — арена CBGR, обеспечивающая работу кэша
  страниц.
