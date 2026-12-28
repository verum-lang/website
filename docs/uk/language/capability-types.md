---
sidebar_position: 28
title: "Типи повноважень"
description: "Типобезпечне звуження повноважень за допомогою T with [Read, Write, ...]."
locale: "uk"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/uk/docs/language/capability-types"
---

# Типи повноважень {#capability-types}

Verum має два взаємодоповнювальні механізми впровадження залежностей:

- **Контексти** (`using [Database, Logger]`) — *які* ресурси потрібні
  функції.
- **Повноваження** (`Database with [Read]`) — *що* функції дозволено
  робити з ресурсом, який вона вже має.

Типи повноважень звужують ефективний API типу на рівні типів ще до
будь-якого виклику. `Database with [Read]` **не може** викликати
`.write(...)` — не через перевірку під час виконання, а тому, що
розділення методів відмовляється знаходити цей символ.

## Швидкий старт {#quick-start}

Виражайте явну межу повноважень уже сьогодні за допомогою `context`, `using [...]` та `provide`:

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

## Порівняння трьох рівнів повноважень {#three-capability-layers-compared}

| Механізм | Синтаксис / Модуль | Коли застосовується | Що контролює |
|---|---|---|---|
| **Система контекстів (DI)** | `using [Database, Logger]` + `provide` | Зв’язування під час компіляції + локальний пошук у задачі | *До яких* сервісних залежностей функція має доступ |
| **Типи повноважень** | `Database with [Read]` | Розділення методів під час компіляції (0 нс) | *Які операції* видимі на дескрипторі, що вже є в області видимості (лише ослаблення) |
| **CBGR `epoch_caps` і `PermissionRouter`** | Біти повноважень `ThinRef` / `core.security.permission` | Перевірка пам’яті та межі ОС під час виконання | Права читання/запису/делегування вказівника й політика ресурсів хостової ОС |

## Синтаксис {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Приклад:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) працює (повноваження Read надає .query)
    // db.write(...) відхиляється під час перевірки типів
}
```

## Вбудований словник повноважень {#the-built-in-capability-vocabulary}

Із граматики:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Будь-який `identifier` може слугувати користувацьким повноваженням, тож код
користувача не обмежений вбудованим переліком — вбудовані назви є лише
домовленостями, відомими компілятору, якими користується стандартна бібліотека.

## Підтипізація {#subtyping}

Тип повноважень із **надмножиною** повноважень є підтипом типу з
меншою їх кількістю:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Списки повноважень мають містити принаймні одне повноваження — порожнє `T with []` відхиляється парсером із помилкою `error<E076>` (використовуйте звичайний `T`, коли кваліфікатор повноважень не потрібен).

Це основа **автоматичного звуження** у точках виклику. Вам ніколи не
доведеться писати перетворення — компілятор перевіряє, що всі повноваження,
яких вимагає викликувана функція, є підмножиною тих, що надає викликач.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // викликає fn log_stats(db: Database with [Read])
    migrate(db);        // викликає fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // викликає fn purge(db: Database with [Admin])
}
```

Усі три внутрішні виклики отримують підтип того, чого вони вимагають.

## Композиція через об'єднання {#composition-via-union}

Окремий елемент повноважень може бути **об'єднанням** через `|`, що означає
«достатньо будь-якого з цих повноважень»:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` — це один слот повноважень, який задовольняється будь-яким із двох.
Об'єднання у списку повноважень відрізняється від переліку двох окремих
повноважень:

```verum
[Read | Execute]       // один слот, потрібне одне з двох
[Read, Execute]        // два слоти, потрібні обидва
```

:::caution{title="Форма об'єднання ще не компілюється"}

Форма з комою реалізована; форма об'єднання — ні. `Resource with
[Read, Execute]` розбирається успішно, а `Resource with [Read | Execute]`
повідомляє `unclosed delimiter ']'` — парсер зчитує по одному ідентифікатору на
слот повноважень і зупиняється на `|`. Альтернація є у граматиці
(`capability_or_expr`), тож це прогалина в парсері, а не рішення проти
цієї можливості.
Поки це не буде реалізовано, записуйте вимогу через кому або як два перевантаження.

:::

## Оголошення уточнених типів {#declaring-refined-types}

Використовуйте `type`, щоб дати ім'я певному звуженню:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Звуження примусово перевіряється, а ім'я є простим ідентифікатором"}
`with [...]` є реальним і ПРИМУСОВО ПЕРЕВІРЯЄТЬСЯ — виклик методу,
який відкидається звуженням, відхиляється:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Згруповане ім'я оголошення з крапкою — `type File.Read is ...` — недоступне:
`type_def` приймає простий `identifier`, а не шлях (`grammar/verum.ebnf`),
і парсер це підтверджує, повідомляючи `error<E044>:
expected `is` keyword in type definition`. Натомість використовуйте префікси
замість групування — `FileRead`, `DatabaseReadOnly`, `DbAdmin` — саме так уже
пишуть у `core/` і `core-tests/`.
:::

Префікс — це лише домовленість про іменування; він не має жодного значення під час
виконання. Зміст несе сам список повноважень.

Межа функції тоді може оперувати вузьким іменем:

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

## Взаємодія із системою контекстів {#interaction-with-the-context-system}

Контексти (`using [...]`) і типи зі звуженими повноваженнями (`T with [...]`) поєднуються ортогонально: запитуйте контекст у `using [...]` (за потреби перетворюючи його через метод контексту, наприклад `Database.readonly()`), а значення з кваліфікатором повноважень передавайте через типізовані параметри:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger і умовний Analytics впроваджуються через `using` (DI)
    // `db` звужений на рівні типів через `with [Read]`
}
```

Зауважте, що `with [...]` є кваліфікатором виразу типу й не розбирається безпосередньо всередині клаузи `using [...]`; звужуйте впроваджені контексти або через метод перетворення контексту (наприклад, `using [Database.readonly()]`), або передаючи параметр типу з кваліфікатором повноважень.

## Протоколи стандартної бібліотеки, що поважають повноваження {#stdlib-protocols-that-respect-capabilities}

Протоколи у стандартній бібліотеці узагальнені за своєю вимогою до
повноважень. Типовий шаблон:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` не може прийняти `DatabaseReadOnly` — обмеження протоколу
забороняє це.

## Перевірка повноважень на межах {#capability-assertion-at-call-sites}

У звичайному коді Verum перевірка повноважень є суто статичною — типи
параметрів функцій (`db: Database with [Read, Write]`) примусово забезпечують
звуження під час компіляції без жодного макросу чи приведення типів часу виконання.

На нетипізованих межах (таких як дескриптори FFI або зовнішні описувачі)
обгорніть межу в перевірений конструктор, який валідує дозволи й повертає
`Result` зі звуженим типом повноважень:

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

Після конструювання статичне відношення підтипізації автоматично проводить
набір повноважень крізь кожен наступний виклик.

## Зв'язок із `&T`, `&mut T` і рівнями {#relationship-with-t-mut-t-and-tiers}

Звуження повноважень не залежить від рівнів посилань. Ви можете
вільно їх комбінувати:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Коли список повноважень стосується цільового типу посилання, ставте дужки:
`&(T with [R])`. Форма без дужок `&T with [R]` розбирається як
«посилання на T, потім розширити за допомогою `[R]`» — дві різні синтаксичні
позиції з тим самим підсумковим ефектом, але явні дужки кращі.

## Приклади {#examples}

### Дескриптор файлу лише для читання {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) тут є помилкою типів.
}
```

### Міграція лише з правами адміністратора {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Викликач без прав адміністратора **не може навіть назвати тип аргументу функції**,
не маючи `[Read, Write, Admin]` в області видимості; типи повноважень
виявляють порушення привілеїв на межі функції.

### Мінімальний логер без доступу до автентифікації {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Вважається, що Logger потенційно містить [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() є помилкою типів
}
```

## Граматика {#grammar}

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

## Див. також {#see-also}

- **[Система контекстів](/uk/docs/language/context-system)** — `using [...]`, DI.
- **[Посилання](/uk/docs/language/references)** — трирівневі посилання.
- **[Типи](/uk/docs/language/types)** — де типи повноважень розміщуються в граматиці типів.
- **[`stdlib/security`](/uk/docs/stdlib/security)** — примітиви з урахуванням повноважень.
