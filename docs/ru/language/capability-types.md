---
sidebar_position: 28
title: Типы возможностей
description: Типобезопасное ограничение возможностей с помощью T with [Read, Write, ...].
locale: "ru"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/ru/docs/language/capability-types"
---

# Типы возможностей {#capability-types}

В Verum есть два взаимодополняющих механизма внедрения зависимостей:

- **Контексты** (`using [Database, Logger]`) — *какие* ресурсы
  нужны функции.
- **Возможности** (`Database with [Read]`) — *что* функции
  разрешено делать с ресурсом, который у неё уже есть.

Типы возможностей сужают эффективный API типа на уровне системы типов,
ещё до любого места вызова. `Database with [Read]` **не может** вызвать
`.write(...)` — не из-за проверки во время выполнения, а потому, что
разрешение методов отказывается находить этот символ.

## Быстрый старт {#quick-start}

Выразите явную границу возможностей уже сейчас с помощью `context`, `using [...]` и `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Сравнение трёх уровней возможностей {#three-capability-layers-compared}

| Механизм | Синтаксис / Модуль | Когда применяется | Что контролирует |
|---|---|---|---|
| **Система контекстов (DI)** | `using [Database, Logger]` + `provide` | Связывание на этапе компиляции + поиск в контексте задачи | *Доступные* сервисные зависимости функции |
| **Типы возможностей** | `Database with [Read]` | Разрешение методов на этапе компиляции (0 ns) | *Допустимые операции* на дескрипторе в области видимости (только сужение) |
| **CBGR `epoch_caps` и `PermissionRouter`** | Биты возможностей `ThinRef` / `core.security.permission` | Проверка границ памяти/ОС во время выполнения | Права чтения/записи/делегирования указателя и политика ресурсов хостовой ОС |

## Синтаксис {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Пример:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) работает (возможность Read предоставляет .query)
    // db.write(...) отклоняется на этапе проверки типов
}
```

## Встроенный словарь возможностей {#the-built-in-capability-vocabulary}

Из грамматики:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

В качестве пользовательской возможности может выступать любой `identifier`,
поэтому пользовательский код не ограничен встроенным списком — встроенные
имена представляют собой лишь известные компилятору соглашения, которые
использует стандартная библиотека.

## Подтипизация {#subtyping}

Тип возможностей с **надмножеством** возможностей является подтипом типа
с меньшим их набором:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Список возможностей должен содержать хотя бы одну возможность — пустой `T with []` отклоняется парсером с ошибкой `error<E076>` (если квалификатор возможностей не нужен, используйте просто `T`).

Это основа **автоматического ограничения** (attenuation) в местах вызова.
Вам никогда не нужно писать преобразование — компилятор проверяет, что все
возможности, требуемые вызываемой функцией, являются подмножеством тех,
которые предоставляет вызывающая сторона.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // вызывает fn log_stats(db: Database with [Read])
    migrate(db);        // вызывает fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // вызывает fn purge(db: Database with [Admin])
}
```

Все три внутренних вызова получают подтип того типа, который они требуют.

## Композиция через объединение {#composition-via-union}

Отдельный элемент списка возможностей может быть **объединением** с `|`,
означающим «достаточно любой из этих возможностей»:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` — это один слот возможности, который удовлетворяется любым
из двух вариантов. Объединение в списке возможностей отличается от
перечисления двух отдельных возможностей:

```verum
[Read | Execute]       // один слот, требуется одна из двух возможностей
[Read, Execute]        // два слота, требуются обе возможности
```

:::caution{title="Форма объединения пока не компилируется"}

Форма с запятой реализована, а форма объединения — ещё нет. `Resource with
[Read, Execute]` разбирается успешно, тогда как `Resource with [Read | Execute]`
сообщает `unclosed delimiter ']'` — парсер считывает по одному идентификатору
на слот возможности и останавливается на `|`. Альтернатива присутствует в
грамматике (`capability_or_expr`), так что это пробел в парсере, а не отказ
от самой возможности языка.
Пока эта поддержка не добавлена, записывайте требование в виде списка
через запятую или в виде двух перегрузок.

:::

## Объявление уточнённых типов {#declaring-refined-types}

Используйте `type`, чтобы дать имя конкретному ограничению:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Ограничение принудительно проверяется, а имя является простым идентификатором"}
`with [...]` реально работает и ПРИНУДИТЕЛЬНО ПРОВЕРЯЕТСЯ — вызов метода,
который отбрасывается ограничением, отклоняется:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Сгруппированное имя объявления с точкой — `type File.Read is ...` —
недоступно: `type_def` принимает простой `identifier`, а не путь
(`grammar/verum.ebnf`), и парсер подтверждает это сообщением `error<E044>:
expected `is` keyword in type definition`. Вместо группировки используйте
префикс — `FileRead`, `DatabaseReadOnly`, `DbAdmin`, как уже делается в
`core/` и `core-tests/`.
:::

Префикс — это только соглашение об именовании; во время выполнения он не
имеет никакого значения. Смысл несёт именно список возможностей.

После этого граница функции может оперировать суженным именем:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Взаимодействие с системой контекстов {#interaction-with-the-context-system}

Контексты (`using [...]`) и типы с ограниченными возможностями (`T with [...]`) комбинируются ортогонально: запрашивайте контекст в `using [...]` (при необходимости преобразуя его через метод контекста, например `Database.readonly()`), а значения с квалификатором возможностей передавайте через типизированные параметры:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger и условный Analytics внедряются через `using` (DI)
    // `db` сужается на уровне типов с помощью `with [Read]`
}
```

Обратите внимание, что `with [...]` является квалификатором выражения типа и не разбирается парсером непосредственно внутри предложения `using [...]`; сужайте внедряемые контексты либо через преобразованный метод контекста (например, `using [Database.readonly()]`), либо передавая параметр с квалификатором возможностей.

## Протоколы стандартной библиотеки, учитывающие возможности {#stdlib-protocols-that-respect-capabilities}

Протоколы в стандартной библиотеке параметризуются по требуемым ими
возможностям. Типичный шаблон:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` не может принять `DatabaseReadOnly` — ограничение протокола
запрещает это.

## Проверка возможностей на границах {#capability-assertion-at-call-sites}

Внутри обычного кода Verum проверка возможностей полностью статична — типы
параметров функций (`db: Database with [Read, Write]`) обеспечивают ограничение
на этапе компиляции без каких-либо макросов или приведений времени выполнения.

На нетипизированных границах (таких как дескрипторы FFI или внешние
дескрипторы) оберните границу в проверяющий конструктор, который валидирует
права и возвращает `Result`, несущий суженный тип возможностей:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

После конструирования статическое отношение подтипизации автоматически проносит
набор возможностей через каждый последующий вызов.

## Связь с `&T`, `&mut T` и уровнями ссылок {#relationship-with-t-mut-t-and-tiers}

Ограничение возможностей не зависит от уровней ссылок. Вы можете свободно
комбинировать их:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Когда список возможностей относится к целевому типу ссылки, используйте
скобки: `&(T with [R])`. Вариант без скобок `&T with [R]` разбирается как
«ссылка на T, затем расширить с [R]» — две разные синтаксические позиции
с тем же итоговым эффектом, но предпочтительнее явные скобки.

## Примеры {#examples}

### Файловый дескриптор только для чтения {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) здесь вызовет ошибку типов.
}
```

### Миграция только для администратора {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Вызывающая сторона без прав администратора **даже не сможет назвать тип
аргумента функции**, не имея `[Read, Write, Admin]` в области видимости;
типы возможностей выявляют нарушения привилегий на границе функции.

### Минимальный логгер без прав авторизации {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Предполагается, что Logger потенциально несёт [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() вызовет ошибку типов
}
```

## Грамматика {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Смотрите также {#see-also}

- **[Система контекстов](/ru/docs/language/context-system)** — `using [...]`, DI.
- **[Ссылки](/ru/docs/language/references)** — трёхуровневые ссылки.
- **[Типы](/ru/docs/language/types)** — место типов возможностей в грамматике типов.
- **[`stdlib/security`](/ru/docs/stdlib/security)** — примитивы с поддержкой возможностей.
