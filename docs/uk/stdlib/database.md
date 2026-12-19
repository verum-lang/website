---
title: core.database — нативний SQLite (кодова назва «loom»)
description: Реалізація SQLite 3.x на чистому Verum — 8-рівневий стек збереження (від L0 VFS до L7 API) з акторним пейджером, кешем сторінок на арені CBGR, WAL + журналом відкату та інваріантами B-дерева і WAL, верифікованими через SMT.
status: undocumented
locale: "uk"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/uk/docs/stdlib/database"
---

# `core.database` — нативний SQLite («loom») {#core-database-native-sqlite-loom}

`core.database.sqlite.native` — кодова назва **loom** — це реалізація
SQLite 3.x на чистому Verum. Вона не містить жодного рядка коду на C; кожен рівень —
від віртуальної файлової системи до інтерпретатора VDBE — написаний на Verum і використовує
аренний алокатор стандартної бібліотеки, асинхронне середовище виконання та дерево супервізії
для оркестрації.

loom існує тому, що C-реалізація SQLite орієнтована на POSIX-подібну
однопроцесну модель — натомість вбудовування в середовище виконання Verum дає нам:

- **Структуровану конкурентність.** Пейджер є актором під наглядом дерева
  супервізорів стандартної бібліотеки; завдання контрольних точок (checkpointer), записувача WAL та
  курсорів працюють під тими самими механізмами часу життя, що й будь-яка інша
  підсистема Verum.
- **Кеш сторінок на базі арени.** Сторінки розміщуються в арені CBGR (посилання з поколіннями та повноваженнями) з
  тегами епох поколінь, тому заблукалий курсор після перезапуску пейджера
  безпечно завершується з помилкою, замість того щоб повертати застарілі байти.
- **Машинно-перевірені інваріанти.** Балансування B-дерева, контрольні суми
  заголовка WAL та узгодженість слотів сторінок мають контракти `@verify`, які
  рівень SMT розв'язує під час збірки.
- **Тестованість.** `MockVfs` з ін'єкцією збоїв реалізує той самий протокол
  `VfsProtocol`, що й робоча `PosixVfs`, тож детерміноване симуляційне
  тестування (DST) відносно реального SQLite є повноцінним режимом тестування.

## Архітектура {#architecture}

Кодова база структурована зверху донизу у вісім шарів (від L0 — VFS
до L7 — публічний API) за єдиним правилом: кожен рівень залежить лише від
рівнів, розташованих нижче за нього. Детальний розбір у
[`Loom — глибокий огляд рушія SQLite`](./database-sqlite-architecture)
розглядає кожен рівень окремо; діаграма нижче дає загальний огляд.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Сесія: Connection, SchemaCache, TxMode"]
    L5["L5 SQL: лексер, парсер, резолвер, планувальник, кодогенерація"]
    L4["L4 VDBE: регістрова SSA-ВМ байткоду, 89 опкодів"]
    L3["L3 B-дерево: курсори, розмітка сторінок, балансування"]
    L2["L2 Записи: varint, спорідненість типів, порівняння (collation)"]
    L1["L1 Пейджер: актор, кеш сторінок, WAL + журнал відкату"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ортогональні осі:

| Вісь | Призначення |
|------|-------------|
| **S** — Супервізія | Дерево супервізії над пейджером та checkpointer; поширення збоїв через `core.runtime.supervisor` |
| **O** — Спостережуваність | Інтервали `core.tracing` навколо кожного рівня; лічильники та гістограми `core.metrics` |
| **V** — Верифікація | Типи-уточнення `@verify` + інваріанти B-дерева та WAL, доведені через SMT |
| **T** — Тестування | DST, фазинг (`vcs/fuzz/sqlite/`), диференціальне тестування проти C-SQLite |

## Повторне використання стандартної бібліотеки {#stdlib-reuse}

loom свідомо *не* є ізольованим монолітом. Він використовує:

| Примітив стандартної бібліотеки | Де застосовується |
|----------------------------------|-------------------|
| `core.encoding.varint` | Кодування varint у SQLite (заголовки записів, rowid) |
| `core.collections.{btree, map}` | Впорядковані відображення в пам'яті (тимчасові таблиці, сортувальник) |
| `core.collections.list`, `core.collections.map` | Буфери сторінок у власності та пошук за номером сторінки в кеші пейджера |
| `core.async.{nursery, channel}` | Поштова скринька актора пейджера + робітник контрольних точок |
| `core.runtime.supervisor` | Супервізія пейджера та checkpointer |
| `core.tracing`, `core.metrics` | Спостережуваність |
| `core.sys.locking`, `core.sys.durability` | Платформний ввід/вивід, блокування POSIX, `fsync` / `fdatasync` |

## Відкриття бази даних {#opening-a-database}

`Database.from_connection(connection)` переймає володіння відкритим `SqliteNativeConnection`, зберігаючи його режим доступу та будь-яку активну транзакцію.

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Три рівні повноважень — лише читання / читання-запис / адміністрування (DDL).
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

### Рівні повноважень {#capability-levels}

| Режим | Може SELECT | Може INSERT / UPDATE / DELETE | Може CREATE / DROP / ALTER |
|-------|-------------|-------------------------------|----------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

Спроба виконати операцію, що перевищує надані повноваження, негайно завершується з помилкою
`DbError.DbReadonly` або `DbError.DbAuthDenied` — вона виявляється *до того*, як
інструкція потрапить до VDBE, тож жоден частковий побічний ефект не може просочитися.

## L7 — публічний API {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Афінний дескриптор транзакції — див. розділ нижче.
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

    public fn close(self);                                        // афінне поглинання
}
```

### Афінна `Transaction` {#affine-transaction}

`Transaction` оголошена як `affine`: вона допускає **щонайбільше одне поглинальне
використання**. Оголошення не вимагає обов'язкового поглинання до виходу з області видимості.
`linear` або `@must_consume` виражають сильніше локальне зобов'язання щодо поглинання;
ці дескриптори транзакцій не мають жодного з них. Див.
[лінійність](/uk/docs/language/linearity).

Викликачі повинні явно завершувати відкриту вручну транзакцію за допомогою
`commit_tx` або `rollback_tx` та обробляти повернуту помилку. Це вимога до
використання API, а не гарантія, виведена з `affine`. Передчасний вихід (`return`),
паніка або скасування можуть обійти завершальний виклик. Автоматичний відкат і
очищення ресурсів на таких шляхах не гарантуються для обох бекендів виконання.
Поглинання токена також не доводить, що операція з базою даних
успішно завершилася: завершальний виклик може повернути помилку після переймання володіння.

```verum
public type affine Transaction is {
    started_at_depth: Int,    // знімок глибини транзакції для перевірки узгодженості
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Глибокий захист: `commit_tx` перевіряє глибину транзакції з'єднання
(яка оновлюється кожним еквівалентом серверного `ReadyForQuery`) і
відмовляється виконувати фіксацію, якщо залишилася незакрита точка збереження — повертає
`DbMisuse(...)`, замість того щоб пошкодити стан транзакції.

### Транзакції з визначеною областю дії {#scoped-transactions}

`Database.with_transaction(work)` переймає володіння відкритим з'єднанням і повертає його разом із результатом. Вона розпочинає відкладену (deferred) транзакцію. `with_transaction_immediate(work)` розпочинає негайну (immediate) транзакцію. Якщо транзакція вже відкрита, викликач отримує те саме з'єднання та помилку `DbMisuse`. Попередньо відкрита транзакція залишається активною.

Реалізуйте `SqliteTransactionWork`, оголосіть його асоційований тип `Output` та реалізуйте `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Результат може містити дані у власності або посилання, передане викликачем, яке переживає транзакцію.

Під час виконання `run` виклик `session.execute(&sql)` виконує SQL на вихідному з'єднанні. `session.query_all(&sql)` зчитує рядки у власності, а `session.inspect(observer)` позичає базу даних синхронному спостерігачеві, який повертає `Result<(), SqliteApiDbError>`. Зовнішня операція володіє керуванням транзакцією. Виконання `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` або `RELEASE` через `session.execute` повертає `DbMisuse`.

Сесія транзакції закривається до повернення з'єднання. Збережена сесія повертає `DbMisuse` при подальшому використанні. Результат `Ok` фіксує змінені рядки. Помилка фіксації повертається викликачу. Результат `Err` відкочує зміни рядків і зберігає помилку з операції. Зміни схеми, такі як `CREATE TABLE`, зберігаються після відкату в каталозі в пам'яті нативного з'єднання.

Цей зворотний виклик створює таблицю та записує платіж. Викликач використовує повернуте з'єднання, щоб прочитати зафіксовану суму `41`.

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

### Оперативне резервне копіювання {#online-backup}

`backup_to_path_in_one_go` копіює зафіксовані сторінки SQLite, закриває
цільову базу даних і повторно відкриває готовий файл. Вона повертає відкритий `Database` або
помилку копіювання, фіналізації, закриття чи повторного відкриття.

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

Для обмеженого за порціями копіювання `backup_init_to_path(&source, path)` відкриває призначення.
`backup_init_into(&source, destination)` приймає наявну базу даних із правом запису.
Повернута афінна `BackupSession` володіє цим призначенням. Передавайте те саме вихідне
з'єднання до кожного `backup_step`. Використовуйте `from_n_pages(n)`, щоб запросити пакет.
Нуль означає відсутність роботи, а від'ємне значення запитує всі решту сторінок.
`session.page_count()` та `session.remaining()` повідомляють прогрес у сторінках.

Успішний завершальний крок записує підготовлені сторінки, змінює розмір призначення до
розміру джерела, перевіряє його фізичний розмір і застосовує налаштовану для призначення
політику синхронізації. Після цих операцій він повертає `BoDone`.
Збій вводу/виводу повертає `BoFailed`. Обидві функції `backup_finish` та `backup_abandon`
передають призначення у власність викликачу. Перервана сесія може
містити частково записані сторінки. Її файл залишається ексклюзивно заблокованим, доки повернуте
призначення не буде закрито. `Database.close()` скидає очікувані сторінки та звільняє
базовий дескриптор. Вона повертає unit. Збій вводу/виводу під час фіналізації може
залишити файл призначення частково записаним.

Допоміжні функції відкриття файлів використовують сторінки по 4096 байтів. Джерело має використовувати
журналювання відкату (rollback journal), а розмір сторінки в його заголовку має збігатися з пейджером. Використовуйте той самий
шлях до файлу, який SQLite використовує для кожної бази даних та її журналів. Пакет утримує
спільне блокування SQLite на джерелі. Між пакетами зміна кількості сторінок або
лічильника змін у заголовку SQLite перезапускає копіювання, включно з фіксацією, яка зберігає
той самий розмір файлу. Призначення утримує ексклюзивне блокування SQLite від
ініціалізації до фінальної синхронізації. Конфліктне блокування, активна
транзакція в джерелі або брудний (dirty) пейджер повертають `DbBusy` під час ініціалізації.

Операція відхиляє джерело або призначення, поруч із якими є `-journal` або
`-wal`, включно з журналами, що залишилися після збою. Виконайте відновлення за допомогою
SQLite перед копіюванням. Джерело в режимі WAL та зміни SQL, що зберігаються в каталозі в пам'яті або
сховищі рядків з'єднання, також повертають `DbUnsupported`. Копіювання, у якому
джерело та призначення є тим самим файлом, повертає `DbMisuse`.

### Хуки рівня з'єднання {#connection-level-hooks}

Вісім точок спостереження (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) підключаються
через `Database.set_*_hook`. Діє останній підписник.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` спрацьовує *до того*, як з'єднання завершить фіксацію COMMIT;
`CdAbort(msg)` перетворює її на примусовий ROLLBACK. Хук оновлення (update-hook)
спрацьовує з опкодів L4 VDBE Insert / Update / Delete — журнал
мутацій фіксується для кожного запуску програми та відтворюється мостом зворотного запису L6,
тож підписники отримують кортежі `(op, schema, table, rowid)`
для кожної зафіксованої мутації рядка.

### Типізована поверхня PRAGMA {#typed-pragma-surface}

Звичайний виклик `db.execute("PRAGMA cache_size = 1000")` працює, але втрачає
безпеку типів — одрук у назві (`cach_size`) у SQLite на C тихо перетворюється на порожню операцію.
Типізована поверхня використовує перелічуваний тип `PragmaKind`, тому одруки стають
*помилками компіляції*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Узагальнена поверхня (`pragma_get` / `pragma_set`) повертає та приймає
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
для викликачів, яким потрібно зберігати значення абстрактно (драйвер CLI,
REPL, відтворення журналу аудиту).

`pragmas.dispatch.execute` також приймає `PragmaConfig` у пам'яті.
Вона розпізнає імена без урахування регістру та приймає або присвоєний
регістр, або аргумент у дужках. Читання `pragma_list` повертає
імена з того самого каталогу, що використовується для пошуку. Некоректні значення повертають
`PrError` і зберігають попереднє налаштування. Наприклад, `page_size`
приймає степені двійки від 512 до 65536. Операції, що потребують даних сторінок або
схеми, включно з `integrity_check`, повертають `PrError` у цій точці входу.

### Інкрементний ввід/вивід BLOB {#incremental-blob-i-o}

Відкриває дескриптор для комірки BLOB або TEXT у таблиці з rowid. Операції читання копіюють запитаний діапазон байтів. Операції запису зберігають тип збереження та початкову довжину в байтах. Запис у TEXT, який призвів би до невалідного UTF-8, повертає `DbDataTypeMismatch` і залишає комірку недоторканою.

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

`blob_bytes` повертає розмір, зафіксований під час відкриття. Порожня операція все одно перевіряє дескриптор, зміщення та дозвіл на запис. Невдалий виклик `blob_reopen` робить дескриптор недійсним. Нативне сховище рядків наразі ідентифікує рядки за позицією, тому закривайте дескриптори перед видаленням або перевпорядкуванням рядків у таблиці.

### Кешування ідентифікаторів скомпільованих інструкцій {#caching-compiled-statement-ids}

Модуль `core.database.sqlite.native.stmt_cache.cache` надає
`StatementCache<P>` для викликачів, які призначають цілочисельні ідентифікатори скомпільованим
інструкціям. Створіть кеш через `cache_new(capacity, lru())`, `lfu()` або `fifo()`
із сусіднього модуля `policy`. Кеш володіє переданою політикою. Щоб
обрати політику під час виконання, передайте `borrow_policy(policy)` із живим
`&dyn EvictionPolicy`.

`insert` і `lookup` приймають текст SQL та монотонну мітку часу в наносекундах.
Влучання оновлює мітку часу запису та лічильник повторних використань. Вставка еквівалентного
ключа замінює ідентифікатор його програми та фіксує повторне використання. LRU витісняє запис із найстарішою
міткою часу. LFU витісняє найменш використовуваний запис і вирішує нічиї за міткою часу.
FIFO обирає за порядком вставки. Власна політика може перевіряти
`evictable()`, `use_count()` та `last_used_ns()` для кожного кандидата.
Заповнений кеш повертає `CeNoSpace`, якщо політика відмовляється витісняти або
обирає закріплений чи позадіапазонний запис.

`pin` захищає запис від витіснення та `clear_unpinned()`.
`stats_snapshot()` повідомляє про влучання, промахи, витіснення, кількість закріплених записів та ємність.
`CacheKey.positional_parameter_count()` та `named_parameter_count()`
повертають кількість анонімних позиційних заповнювачів і унікальних іменованих параметрів.

### Читання постінгів FTS5 {#reading-fts5-postings}

Модуль `core.database.sqlite.native.fts5.index` приймає входження
через `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` переміщує поточний словник термів до сегмента L0. Наступний виклик
`lookup(&term)` об'єднує відповідні входження з кожного сегмента та
активного буфера у порядку зростання ідентифікатора рядка, стовпця та позиції токена.
`PostingList.get(index)` повертає опціональне входження з цими трьома
координатами. `term_frequency()` підраховує входження, а `unique_rowids()`
підраховує унікальні знакові ідентифікатори рядків.

### Фасад адаптера Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` адаптує явні дескриптори транзакцій, резервне копіювання, хуки, PRAGMA та операції з BLOB до `core.database.common.error.DbError`. Використовуйте `begin_tx`, `commit_tx` та `rollback_tx` на адаптері. Використовуйте `core.database.sqlite.native.l7_api.Database` для транзакційної роботи з визначеною областю дії.

### Пули з'єднань та звільнення {#connection-pools-and-release}

`SqlitePool`, `PgPool` та `MysqlPool` володіють конфігураціями своїх адаптерів.
`launch` перевіряє обмеження та відкриває налаштовану мінімальну кількість
з'єднань. Мінімум рівний нулю відкладає першу спробу з'єднання до
виклику `acquire`. Коли адаптер повертає помилку відкриття, пул передає її
викликачу. Власний `ConnectionPool<C>` приймає синхронну фабрику.

Успішний виклик `acquire`
повертає афінний `PooledConnection<C>` зі свіжим ідентифікатором видачі. Його
з'єднання та арена подорожують разом. Повернення здорового виданого з'єднання робить
те саме з'єднання доступним для повторного використання, включно зі змінами, зробленими через
`conn_mut()`.

Обидва методи звільнення поглинають виданий екземпляр. Обирайте спосіб звільнення на кожному
шляху повернення, включно з обробкою помилок.

| Виклик | Поведінка після захоплення блокування пулу | Обмеження |
|---|---|---|
| `release_healthy()` | Скидає арену з'єднання, повертає з'єднання та арену в чергу, зменшує лічильник видач, а потім сповіщає очікувача. | Викликач сам передає висновок про справність; цей виклик не виконує перевірку стану. |
| `release_discard(reason)` | Знищує арену, відмовляється від значення з'єднання, зменшує лічильник видач, а потім сповіщає очікувача. | Немає явного виклику закриття постачальника драйвера; відкидання значення не доводить, що його базові ресурси були закриті. |

Обидва методи повертають `()`. Отруєне (poisoned) блокування перешкоджає оновленню черги та лічильників. Вихід з області видимості, паніка та скасування можуть залишити видане з'єднання
неповернутим. Припиніть нові запити перед викликом `drain`. Він очікує повернення
виданих з'єднань до настання граничного терміну та знищує арени вільних
з'єднань. Очищення з'єднання на боці драйвера залежить від типу з'єднання.

`pool.stats()` повертає `PoolStatsSnapshot`. Його поле `idle` підраховує припарковані
з'єднання. `in_use` підраховує видані з'єднання та резервування, чия
фабрика ще відкриває з'єднання. `total` є їхньою сумою. `total_acquired`
підраховує успішні видачі, `total_timeouts` підраховує тайм-аути отримання, а
`total_errors` підраховує невдалі виклики фабрики. Кожне здорове звільнення збільшує
`total_arena_resets`. Отруєне блокування пулу дає знімок з усіма сімома
полями, встановленими в нуль. [Пул з'єднань](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` — це окреме афінне представлення
протоколу. Воно надає конструктор та методи доступу, але не має `release`,
`with_connection` чи реалізації `Drop`. Воно не є конкретним дескриптором,
який повертають ці синхронні пули.

Асинхронні пули PostgreSQL та MySQL використовують інші афінні обгортки-вартові:
`AsyncPgPoolGuard` та `AsyncMysqlPoolGuard`. Їхній явний `release().await`
намагається надіслати повідомлення в канал; їхні оголошені тіла `Drop` намагаються виконати неблокувальний
`try_send`. Обидва ігнорують результат надсилання, і жоден не приймає рішення щодо справності чи
відкидання. Ці реалізації не гарантують успішне повернення
чи коректний час виклику деструктора між інтерпретатором і нативним виконанням,
особливо у разі паніки або скасування. Див. шляхи звільнення у
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` та
`core/database/mysql/async_pool.vr` для поведінки на рівні вихідного коду.

### Спостереження за передачами COPY {#observing-copy-transfers}

Записувачі PostgreSQL COPY та масової передачі MySQL надають `CopyMetricsSnapshot`. Його методи `chunks_sent()` та `bytes_sent()` підраховують успішні записи. `cancellations()` повідомляє про події скасування. `last_write_us()` повертає час останнього запису в мікросекундах від епохи Unix, з нулем під час ініціалізації.

`CopyMetrics.clone()` спільно використовує живі лічильники. Знімок зберігає скопійовані числа й утримує свої значення під час подальшої передачі. Кожен лічильник зчитується незалежно під час конкурентних записів. `microseconds_since_last_write()` повертає `-1` до першого запису та обмежує минулий час нулем, якщо системний годинник перевівся назад.

### Повторні спроби операцій із базою даних {#retrying-a-database-operation}

Використовуйте `run_with_retry_sync(policy, body)` для операції, яку можна безпечно виконати повторно. Тіло повертає `Result<R, DbError>`. Виконавець повертає перший успіх або вихідну помилку, коли `DbError.is_retryable()` дорівнює false чи бюджет спроб вичерпано. `RetryPolicy.default()` допускає п'ять спроб включно з першою, `aggressive()` допускає десять, а `disabled()` запускає тіло один раз. [Політика повторних спроб](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Кожна повторна спроба обирає затримку між нулем та поточною експоненційною стелею. `policy.with_seed(seed)` відтворює однакові затримки при кожному запуску. Нульове початкове значення (seed) обирає послідовність за замовчуванням. Синхронний виконавець очікує перед наступною спробою. Асинхронний `run_with_retry` приймає таке саме тіло та очікує таймер (`await`). Варіанти `run_with_retry_inspect_sync` і `run_with_retry_inspect` викликають спостерігача перед кожною повторною спробою, передаючи номер невдалої спроби (починаючи з одиниці), повідомлення про помилку та обрану затримку в мілісекундах. [Виконавці повторних спроб](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Адаптивне визначення розміру пулу {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` стартує з одного з'єднання на процесор, із мінімумом у одне. Стеля за замовчуванням удвічі перевищує початковий розмір та обмежена `Int.MAX`. Передавайте затримки отримання з'єднання в мілісекундах до `record_acquire_latency`. Після спостереження додатньої затримки `tick()` порівнює згладжену затримку з мінімальною зафіксованою затримкою. Різниця менше 3 мс збільшує рекомендацію на одиницю, а різниця понад 6 мс зменшує її на одиницю. Значення від 3 до 6 мс утримують поточний розмір. `resize_count()` підраховує зміни рекомендованого розміру. [Конфігурація розміру](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Супервізор пулу](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Дескриптори пулу, типізовані за повноваженнями {#capability-typed-pool-handles}

`Database<P, C>` утримує спільний пул типу `P`. Його маркер `C` обирає методи адаптера, які обробник може викликати. Адаптер позичає базовий пул для видачі з'єднання. Застосунки можуть перевіряти маркер через `capability_name()`, а прапорці часу виконання — через `capabilities().has(flag)`.

Використовуйте `SqliteConnection.query_all(&sql)`, щоб прочитати кожен рядок у порядку результатів. `query_first(&sql)` зупиняється після першого рядка й повертає порожній список, коли запит не дає жодного рядка. Обидва методи приймають спільне посилання на з'єднання. Вони читають результати SELECT та каталожні PRAGMA. Запис, поданий через будь-який із методів запиту, повертає SQLSTATE `25006`. Використовуйте `SqliteConnection.execute` для внесення змін.

Підключайте протоколи операцій з `core.database.sqlite` під час використання
`Database<SqlitePool, C>`. Маркер `C` визначає, які операції
дескриптор може викликати.

| Протокол | Потрібне повноваження | Операції |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Успішний запит із нульовою кількістю рядків повертає порожній список з `query_rows` та
`Maybe.None` з `query_first`. Кожна транзакція утримує одну видачу з пулу,
поки `commit()` або `rollback()` не поглине її `SqliteTxScope<SqlitePool>`.
Анонімна база даних SQLite в пам'яті належить одному з'єднанню. Пул
із максимумом в одиницю зберігає її таблиці між здоровими звільненнями. Відкидання
такого з'єднання призводить до того, що наступна видача відкриває нову базу даних.
[З'єднання SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Пулові операції SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Адміністративний дескриптор може звузитися до доступу читання/запису/транзакцій або лише до читання. Він також може явно делегувати COPY. Отриманий дескриптор `DbCopy` несе READ, WRITE та COPY. Він може звузитися до `DbRead`. Дескриптор сповіщень PostgreSQL несе READ та NOTIFY. Створіть його з пулу за допомогою `notify_database_from_pool`. Сервер баз даних забезпечує дотримання привілеїв автентифікованої ролі для тексту SQL, надісланого методом. [Дескриптор бази даних](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Маркери повноважень](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Знімки каталогу {#catalog-snapshots}

PostgreSQL та MySQL надають `introspect_schema(conn, schema)` у модулі `introspect`
кожного адаптера. Результатом є `core.database.common.schema.SchemaSnapshot`.
Використовуйте `snapshot.table("", name)`, щоб знайти таблицю в захопленій схемі за замовчуванням,
або передайте ім'я схеми явно. `schema_diff.diff(before, after)` повертає
впорядкований список змін і залишає обидва вхідні знімки доступними для викликача.

Складені зовнішні ключі зберігають кожен локальний стовпець у парі з відповідним
зовнішнім стовпцем, на який він посилається. Адаптер PostgreSQL зчитує ці пари в порядку обмеження,
включно з випадками, коли зовнішній ключ перелічує стовпці посилання в іншому порядку,
ніж унікальний індекс.

SQLite надає `introspect(&mut conn)` у `core.database.sqlite.introspect`.
Він зчитує версію рушія з `sqlite_version()` та перевіряє клас збереження
і позицію полів каталогу. Відсутня версія, пошкоджений рядок або відома
таблиця без метаданих стовпців повертають помилку бази даних. Нативний рушій SQL
досі не має генерації рядків для каталожних PRAGMA, тому повний живий знімок
схеми SQLite залишається недоступним.

### Записи журналу міграцій {#migration-journal-entries}

Незалежний від постачальника протокол `MigrationStore` у
`core.database.common.migrations.store` переймає володіння
`JournalEntry`, переданим до `upsert_entry(entry)` та
`execute_step(sql, entry)`. Адаптер може зберегти рядок у своєму журналі після
завершення виклику. Інструкція, передана до `execute_step`, є спільним
`&Text`. Виконавець позичає її з плану міграції як для кроків накочування,
так і для кроків відкату.

Нативний адаптер SQLite повідомляє `migration_atomicity_unavailable` перед
виконанням транзакційного кроку, оскільки зміни схеми зберігаються після відкату. Коли
`transactional` встановлено в `false`, він виконує SQL, а потім записує
запис журналу. Збій SQL містить код `migration_sql` та
базове діагностичне повідомлення SQLite.

### Таблиця паритету з Postgres та MySQL {#postgres-mysql-parity-surface}

Ті самі архітектурні патерни поширюються й на інші бекенди:

| Можливість | SQLite | Postgres | MySQL |
|---|---|---|---|
| Афінна транзакція | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| Скасування запиту | (sqlite3_interrupt) | ✓ `cancel_running_query` | (KILL — очікується) |
| Pub/Sub LISTEN/NOTIFY | (немає еквівалента) | ✓ `listen` / `notify` / `take_notifications` | (binlog — очікується) |
| Масове завантаження COPY | (пакетна транзакція) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — очікується) |
| Підготовлені інструкції | ✓ `prepare` | ✓ розширений протокол | ✓ `prepare` / `execute_prepared` |
| Оперативне резервне копіювання | ✓ `backup_*` | (pg_basebackup — на боці сервера) | (mysqldump — на боці сервера) |
| Хуки | ✓ commit/rollback/update | (логічна реплікація — сервер) | (binlog — сервер) |
| Типізована Pragma | ✓ `pragma_*` | (немає еквівалента) | (немає еквівалента) |
| Ввід/вивід BLOB | ✓ `blob_*` | (великі об'єкти — очікується) | (серверний BLOB) |

### `SqliteApiDbError` — тегована сума типів у стилі SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Під цим модулем живуть два різні типи помилок, і різниця між ними
має значення під час `match`. Цей тип належить loom, розташований у
`core.database.sqlite.native.l7_api` і називається
**`SqliteApiDbError`**. МІЖАДАПТЕРНИЙ `DbError`
(`core/database/common/error.vr`) — це зовсім інша сума типів:
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — і саме її підіймає адаптер Postgres або MySQL.

Адаптери можуть створювати `DbError.QueryFailed` зі значенням `SqlState` із
`SqlState.parse`, яке приймає п'ять великих літер ASCII або цифр.
`state.code()` позичає провалідований текст. Для специфічної для постачальника помилки
`AdapterSpecific.new(adapter, code, message, retryable)` записує власний код
адаптера та діагностичне повідомлення. Його методи доступу `code()` і `message()` позичають
ці значення. Повідомлення постачальника можуть містити подробиці з боку сервера.

Адаптер SQLite зберігає нативне повідомлення для `IOERR` та `CANTOPEN`.
Обидва дають невідтворювану для повтору помилку `DbError.Adapter`. Конкуренція за блокування (`BUSY` або
`LOCKED`) дозволяє повторну спробу. Перервана інструкція дає `DbError.Cancelled`,
а порушення обмеження несе SQLSTATE `23000`.

Сервіси можуть використовувати `DbError.is_retryable()` для рішень про повторну спробу та
`as_constraint_violation()` для структурованих порушень обмежень.
Повернуте порушення надає `kind()` і `detected_at()`, а також опціональні
`column()` і `predicate()`. Клієнтське уточнення надає свої стовпець і
предикат. Серверне порушення виводить свій вид із SQLSTATE і може
надати взяте в лапки ім'я обмеження у `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // конкуренція за блокування; повторити спробу
    | DbLocked                     // блокування утримує інша транзакція
    | DbOutOfMemory
    | DbReadonly                   // спроба запису на з'єднанні лише для читання
    | DbInterrupted                // скасування користувачем
    | DbIoError(Text)              // помилка базової VFS
    | DbCorrupt(Text)              // порушення контрольної суми сторінки / формату
    | DbFull                       // диск переповнений
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // порушення контракту API (помилка викликача)
    | DbAuthDenied
    | DbBindRange(Int)             // індекс параметра поза діапазоном
    | DbNotADatabase
    | DbCompileError(CompileError) // парсер / резолвер / планувальник
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // можливість SQL ще не реалізована
```

Відображення помилок L6 у `SqliteApiDbError` виконується у
`db_error_from_conn` —
`ConnectionError.NotWritable` з L6 стає `DbReadonly`, `NotAdmin`
стає `DbAuthDenied` і так далі. Помилки виконання нижнього рівня VDBE
огортаються в `DbStmtError`.

## L0 — віртуальна файлова система {#l0-virtual-filesystem}

Протокол `VfsProtocol` абстрагує сховище; робочий і тестовий коди
працюють із цією поверхнею однаково.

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

Кожен постачальник оголошує свій асоційований тип `File`. Спільні типи-записи
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` та `ShmLockFlags`
відкривають свої поля, щоб постачальники могли зчитувати запити та повідомляти про можливості.
`VfsError` надає `kind` і `message`, щоб викликачі могли обробляти збої сховища.
`flags_default`, `flags_rwc`, `flags_ro`, `sync_default`, `sync_full` та
`device_flags_default` постачають відповідні початкові значення.

| Бекенд | Призначення |
|--------|-------------|
| `MemDbVfs` | Чисто в пам'яті для баз даних `:memory:` та прогонів DST |
| `MockVfs` | Ін'єкція збоїв — `pwrite_returns_short`, `fsync_fails`, заплановані затримки — для тестування детермінізму |
| `PosixVfs` | Продакшн-бекенд для Linux / macOS; `open` + `pread` + `pwrite` + `fsync` + дорадче блокування POSIX |
| `Win32Vfs` | Очікується — файлові дескриптори Win32 + `LockFileEx` |

### П'ятистановий автомат блокувань SQLite {#five-state-sqlite-locking}

Файловий скінченний автомат блокувань SQLite змодельовано у `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (читання)
    Shared --> Reserved: acquire_reserved (намір запису)
    Reserved --> Pending: acquire_pending (очікування ексклюзивного)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` відповідають
константам байтових зміщень у специфікації формату файлів SQLite, тож
формат на диску сумісний в обидва боки з C-SQLite.

## L1 — пейджер (актор) {#l1-pager-actor}

Пейджер володіє кешем сторінок та журналом WAL / відкату. Він працює
як супервізований актор — кожен `read` / `write` / `begin_tx` / `commit`
проходить через типізовану поштову скриньку, що означає:

- Конкурентні читачі спільно користуються знімком через WAL без блокування.
- Некоректний запит ніколи не призводить до паніки актора — перевірки інваріантів виконуються
  до фіксації мутації.
- Контрольні точки (checkpointing) виконуються на окремому сусідньому акторі; зворотний тиск (backpressure) передається
  через розмір поштової скриньки актора, а не через глобальний м'ютекс.

## L2 — рівень записів {#l2-record-layer}

Записи у форматі varint із правилами зведення «спорідненості типів» (type affinity) SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Правила порівняння (collation) підключаються
через протокол `Collation`; `BINARY`, `NOCASE` та
`RTRIM` постачаються вбудовано.

## L4 — VDBE {#l4-vdbe}

VDBE — це регістрова SSA віртуальна машина байткоду, та сама
абстрактна машина, яку використовує C-реалізація SQLite. Програми, скомпільовані на
L5, виконуються на L4 через `PreparedStatement.step()`, який повертає одне з таких значень:

```verum
public type StepResult is
    | Done                     // інструкція завершена
    | Row(Int, Int)            // початок рядка + кількість стовпців; викличте column(i) для читання
    | Yield                    // передача керування співпрограми (рекурсивні CTE, тригери)
    | ExecError(Int, Text);    // розширений код помилки SQLite + повідомлення
```

Опціональний конвеєр SSA підіймає регістрову програму за допомогою
`lift_vdbe_to_ssa(&program)`. Він повертає `Result<SsaProgram, Text>`.
Успішну програму можна оптимізувати або передати до `lower_ssa_to_vdbe`.
На розгалуженні чи циклі читання регістра використовує значення з того ребра, яке
фактично увійшло в блок. Читання регістра до його першого запису використовує
початкове значення з `VdbeState`. Свіжі стани ініціалізують регістри як
SQL `NULL`, а `set_reg` може надати явний вхід перед виконанням.
Підняття повертає помилку з адресою інструкції, коли стикається з
непідтримуваною операцією, наприклад прив'язкою позиційного параметра.

## L5 — фронтенд SQL {#l5-sql-frontend}

Класичний конвеєр: лексер → парсер → AST → резолвер (прив'язка імен +
спорідненість типів) → планувальник (вартісна модель простору пошуку) → кодогенерація
(байткод VDBE). Наразі підтримує:

| Категорія | Поверхня |
|-----------|----------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (з'єднання, підзапити, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Вирази | арифметика, порівняння, `IS NULL`, `IN (…)`, `CASE … WHEN`, вбудовані скалярні функції |

Нативний SQL-парсер приймає `ON CONFLICT … DO NOTHING` та
`ON CONFLICT … DO UPDATE SET …` в `INSERT`. Він зберігає порядок
умов конфлікту, їхні предикати `WHERE` та вирази на кшталт
`excluded.name`. Виконання будь-якої з цих форм через нативну базу даних повертає
помилку планування до зміни будь-яких рядків.

Розширені можливості SQL (рекурсивні CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) представлені через каталог `core.database.sqlite.native`
— рушій розпізнає структури ключових слів і повертає
структуровану діагностику *unsupported feature* (непідтримувана можливість), щоб викликачі могли її виявити й
перейти на запасний варіант, а не аварійно завершитися посеред запиту.

## L6 — сесія {#l6-session}

`Connection` зберігає:

- відкритий `SqliteFile` (через L0)
- дескриптор пейджера (посилання на актор)
- `SchemaCache` — каталог таблиць / індексів / тригерів у пам'яті,
  що оновлюється за допомогою DDL
- скінченний автомат стану транзакції (`TxState.Autocommit` / `Deferred` /
  `Immediate` / `Exclusive`)

`PreparedStatement.sql_text()` позичає вихідний SQL зі скомпільованої
програми. Він зберігає пробіли та коментарі між скиданнями інструкції.
SQLite розпізнає кожне ім'я таблиці за каталогом з'єднання під час
підготовки інструкції. Читання, вставки, оновлення та видалення звертаються до рядків
цієї таблиці. Складений запит може читати кілька таблиць на одному з'єднанні.
Кожна підготовлена інструкція зчитує знімок рядків у пам'яті для коренів своїх таблиць.
Закриття або повторне відкриття курсора зберігає зміни інструкції.
Після того як ручний записувач досягне `StepResult.Done`, передайте інструкцію до
`Database.flush_statement`. Вона повертає інструкцію у разі успіху. Невдала
інструкція залишає рядки з'єднання недоторканими. Якщо інша інструкція
змінила той самий корінь, підготуйте записувач знову з найновіших рядків.

API транзакцій з'єднання відновлює свої рядки в пам'яті при відкаті
та зберігає їх при фіксації. Курсор у пам'яті ідентифікує рядок таблиці за
його позицією. Видалення попереднього рядка може змінити повідомлюваний ROWID рядка.

### Постачальники віртуальних таблиць {#virtual-table-providers}

Постачальник реалізує `VirtualTable` з `core.database.sqlite.native.vtabs.protocol`.
Його методи `create` та `connect` повертають `VtabSchema` з описом стовпців,
їхньої спорідненості та того, які стовпці приховані. У `best_index` постачальник зчитує
обмеження та запитане впорядкування з `IndexInfo`. Для кожного обмеження, яке він
приймає, він задає відповідний запис `constraint_usage`. Додатне значення
`arg_slot` призначає аргумент (індексований із одиниці) методу `filter` курсора. Нуль
залишає обмеження невикористаним. Встановлюйте `omit` лише тоді, коли курсор самостійно забезпечує
дотримання обмеження.

## Спостережуваність {#observability}

Кожен рівень випускає інтервали трасування:

| Рівень | Ім'я інтервалу |
|--------|----------------|
| L7 | `db.prepare`, `db.execute`, `db.query` |
| L5 | `sql.compile`, `sql.plan` |
| L4 | `vdbe.run`, `vdbe.opcode.<NAME>` (умовно при SQLITE_DEBUG) |
| L1 | `pager.read`, `pager.write`, `pager.checkpoint`, `wal.append` |
| L0 | `vfs.read`, `vfs.write`, `vfs.fsync` |

Лічильники метрик:

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds` (гістограма)
- `pager_cache_hits_total`, `pager_cache_misses_total`, `pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## Інвентаризація каталогів {#catalogue-inventory}

Окрім восьми рівнів виконання, loom постачає ~360 модулів *каталогів* —
чистих визначень даних + предикатів поверхні SQLite.
Кожен каталог кодує одну відому можливість (прагму, C-API,
вбудовану функцію SQL, сімейство опкодів) як типізовані суми типів + класифікатори
+ чисті допоміжні функції, щоб рівні планувальника / VDBE / API могли посилатися на них
дослівно, а набір тестів відповідності міг зафіксувати конкретні байти / коди /
значення за замовчуванням.

Каталоги умовно згруповані за темами:

| Тема | Приклади | Кількість |
|------|----------|-----------|
| **Поверхня C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **Оператори SQL / вбудовані функції** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **Деталі vtab** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **Елементи планувальника / VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **Нутрощі пейджера / WAL / B-дерева** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **Сесії / changeset / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **Розширення JSON1 / FTS5 / RTree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **Кодування / значення / типи** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **Поверхня DDL / DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **Діагностика / інтроспекція** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **Різне / каталоги хвиль 1–30** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

Будівник рядків SQLite рахує байти. Якщо додавання перевищило б його ліміт, будівник зберігає попередній вміст і повідомляє `SQLITE_TOOBIG`. Подальші додавання зберігають цю помилку до виклику `reset`. Це стосується як додавання тексту, так і повторюваних окремих байтів.

Використовуйте `finish_bytes`, щоб перейняти володіння списком байтів, включно із вбудованими NUL-байтами або невалідним UTF-8. Використовуйте `finish`, щоб отримати текстовий результат. Він валідує накопичені байти та повертає `FErr(SQLITE_MISMATCH)` для невалідного UTF-8.

## Пофайловий перелік за рівнями {#layer-by-layer-file-inventory}

| Рівень | Файли | Основне |
|--------|-------|---------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Пейджер**   | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Записи**    | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-дерево**  | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Сесія**     | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

Сам рушій налічує приблизно 62 файли; разом із каталогами та
допоміжними модулями повне SQLite-сумісне дерево становить ~1 400 файлів.

## Правила іменування {#naming-conventions}

Автори каталогів дотримуються невеликої, але суворої дисципліни іменування, яка
підтримує чистоту графа імпортів і запобігає випадковому затіненню
типів стандартної бібліотеки:

1. **Зарезервовані імена — ніколи не використовуйте повторно як тип каталогу.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, а також конструктори
   варіантів `Ok`, `Err`, `Some`, `None`. Оголошення `public type Result is
   | RNull | RText` всередині каталогу тихо затінює
   `core.Result<T, E>` для будь-якого сусіднього модуля, що імпортує обидва, і
   подальше повідомлення про помилку виглядає як `"Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]"` — це легко проґавити. Використовуйте
   імена з префіксом проєкту, наприклад `JournalSizeResult`,
   `OctetLengthResult`, `CacheflushResult`.
2. **Імена модулів — однина, `snake_case`, ≤ 24 символів.** Надавайте перевагу
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), коли модуль відображає поверхню C-API,
   або `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`), коли він відображає окрему можливість.
3. **Варіанти — із префіксом домену.** Перелік `Mode`, який може співіснувати
   з іншим `Mode` із сусіднього модуля, отримує варіанти з префіксами:
   `LmNormal` / `LmExclusive` для `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` для `journal_mode_pragma_api.JournalMode`.
4. **Ім'я підмодуля `mod_`** — коли природне ім'я (`mod`,
   `module`, `iter`, `next`) конфліктує з ключовим словом Verum або протоколом
   стандартної бібліотеки — див. `concat_ws_fn.fn_`, `format_fn.spec_`.

Запобіжник у CI обходить дерево каталогів під час кожного запуску та завершується з помилкою,
якщо будь-яке зарезервоване ім'я перевизначене.

## Збірка та покриття {#build-coverage}

| Поверхня | Покриття |
|----------|----------|
| Каталоги / типізована поверхня | ~1 400 файлів `.vr`, ~368 модулів каталогів на 8 рівнях рушія; 511 димових тестів `@test: typecheck-pass` проходять успішно |
| Тести відповідності часу виконання | 5 димових тестів `@test: run-*`: `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Диференціальний корпус проти C-SQLite | 4 фікстури SQL у `vcs/differential/sqlite/cross-impl/sql/` (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`); драйвер у `vcs/differential/sqlite/compare.sh` |
| Бенчмарки продуктивності | 1 макрофікстура у `vcs/benchmarks/macro/db_query.vr` |
| Верифікація | `@verify` доводить інваріанти балансування B-дерева + заголовка WAL |

## Гігієна збірки {#build-hygiene}

Два запобіжники CI забезпечують дотримання найкритичніших інваріантів:

1. **Гігієна іменування.** Запобіжник CI обходить
   `core/database/sqlite/native/` і завершується з помилкою, коли будь-який каталог
   визначає `public type X is …` для будь-якого імені з множини
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — усі вони живуть у стандартній бібліотеці й тихо затінюють її
   при перевизначенні.

2. **Детермінізм кодогенерації VBC (байткод Verum).** Запобіжник CI запускає два дочірні
   процеси `vtest` на фіксованій фікстурі та перевіряє побайтову ідентичність
   сигнатур `(exit code, stderr)`. Конструкція із двома процесами
   навмисна — кожен дочірній процес отримує свіже початкове значення геш-таблиці (seed), тому будь-яка
   новододана невпорядкована ітерація в конвеєрі кодогенерації
   спрацює на цьому тесті.

## Відомі обмеження {#known-limitations}

* **Багатосторінковий цикл пейджера (round-trip)** — `memdb_pager_roundtrip.vr`
  оголошений як `@test: typecheck-pass`, а не `run-*`: багатосторінковий
  round-trip не завершується у зафіксованому контрольному прогоні. Перевірка типів тривала
  менше секунди, але виконання не дало жодного виводу протягом трьох хвилин,
  включно з першим `print` у `main`. Причина залишається невідомою;
  це не вказує на вузьке місце пейджера чи зростання колекції.

  Окремий контрольний тест `List<Byte>.push` на 512 000 елементів завершився за
  лічені секунди. Відтворити порівняння можна так:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Це зафіксовані контрольні вимірювання, а не гарантія продуктивності. Односторінковий
  контрольний тест `page_roundtrip.vr` завершився успішно; він не підтверджує багатосторінкове покриття.

* **`PosixVfs`** — готова до промислової експлуатації: реальні шляхи БД проходять через
  `safe_open_raw`, щоб обійти рекурсію в інтерпретаторі Рівня 0 під час
  зведення параметра `&[Byte]`. Усі 5 критичних примітивів L0
  (`random_bytes`, `current_time`, `file_size`, `truncate`,
  `access`) прив'язані до реальних системних викликів; інтеграція з `core.sys.locking` і
  `core.sys.durability` на місці. Шлях shm
  (`MappedFileShm`) для міжпроцесного WAL-індексу все ще очікує реалізації.

* **Паритет формату файлів із C-SQLite** — діагностична обв'язка в
  локальному ігнорованому Git діагностичному стенді наскрізно відкриває реальні файли SQLite 3.x
  через продакшн-шлях VFS; повний ланцюжок
  `parse_header → schema_walker → SELECT` є наступним
  кроком діагностики (`DIAG-3..6` у черзі завдань).

* **Зведення параметра `&[T]` в інтерпретаторі VBC** — інтерпретатор
  Рівня 0 рекурсивно заглиблюється до глибини 16384 при передачі зрізу як
  аргумента функції. Обхідний шлях: надати паралельну точку входу `_raw`,
  яка приймає `&Byte` замість `&[Byte]`; `PosixVfs.open` маршрутизується
  через `safe_open_raw` саме з цієї причини. Справжнє виправлення полягає в
  механізмі передачі зрізу як аргумента у VBC — очікує в
  `RUNTIME-3-DEEPER`.

* **Міжмодульні методи `impl`-блоків стандартної бібліотеки.** Функція
  `compile_module_items_lenient` кодогенератора VBC може тихо відкидати методи `impl`-блоків,
  тіла яких посилаються на міжмодульні функції, яких
  немає в області видимості в місці виклику. Відкинуті методи проявляються під час
  завантаження модуля як попередження такого вигляду

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Обхідний шлях: додайте відсутній модуль до списку `mount` споживача
  (наприклад, `mount core.database.sqlite.native.l5_sql.{parse_one}`
  поруч із `mount core.database.sqlite.native.l7_api.*`).

## Див. також {#see-also}

- [`Loom — глибокий огляд рушія SQLite`](./database-sqlite-architecture) —
  пошаровий розбір восьмирівневого стека від L0 (VFS)
  до L7 (публічний API), фактичних контрактів на кожній висхідній межі
  та поверхні каталогів, що розташована поруч із рушієм.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL v3 на чистому
  Verum: SCRAM-SHA-256, розширений протокол, афінна
  `PgTransaction`, скасування запиту, LISTEN/NOTIFY, потоковий COPY.
- [`core.database.mysql`](./database-mysql) — драйвер бінарного протоколу
  MySQL 8.0 на чистому Verum: `caching_sha2_password`, підготовлені інструкції
  `COM_STMT_PREPARE`, афінна `MysqlTransaction`.
- [`stdlib/encoding`](/uk/docs/stdlib/encoding) — де розміщений кодек varint.
- [`stdlib/runtime`](/uk/docs/stdlib/runtime) — примітиви дерева супервізії,
  які використовує актор пейджера.
- [`stdlib/mem`](/uk/docs/stdlib/mem) — арена CBGR, на якій базується кеш сторінок.
