---
sidebar_position: 2
title: "Повноваження (Capability) — можливість першого класу"
description: "Примітив Capability: кожен архітектурний дозвіл є значенням, зберігається при композиції й ортогональний системі контекстів."
slug: "/uk/docs/architecture-types/primitives/capability"
locale: "uk"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Повноваження (Capability) — можливість першого класу {#capability-first-class-possibility}

**Повноваження (capability)** — це архітектурний дозвіл першого класу:
значення типу `Capability`, оголошене явно, яке зберігається при композиції
`cog` і перевіряється під час компіляції. Повноваження відповідають на
запитання *«що цьому `cog` дозволено робити?»* — а не *«що цьому `cog`
дозволено робити під час виконання»* (це [система
контекстів](../../language/context-system.md)) і не *«які побічні ефекти
насправді несе тіло функції»* (це [система
властивостей](../../language/type-properties.md)).

Ортогональність цих трьох осей задокументовано на сторінці
[Три ортогональні осі](../orthogonality.md). Ця сторінка зосереджена
безпосередньо на самому примітиві `Capability`.

## 1. Тип повноваження {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Дев'ять варіантів покривають усю поверхню архітектурних дозволів.
Кожен варіант несе достатньо даних, щоб аудитори могли розрізнити два
повноваження одного виду — `Read(File("./config"))` відрізняється від
`Read(File("./users"))`.

Допоміжні типи варіантів описують *цілі* кожного повноваження:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (ім'я_бібліотеки, символ)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);          // крайній термін у unix-часі

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // секунди
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 варіантів `NetProtocol` охоплюють канонічний набір дротових протоколів,
які ATS-V відстежує на архітектурному рівні. Сімейство HTTP розрізняє
`Http` (HTTP/1.1), `Http2` та `Http3`, оскільки перевірки протоколу аудиту
проти розгорнутої конфігурації різняться — `Http2` несе поверхню атаки
Rapid-Reset CVE-2023-44487, `Http3` додає міркування транспорту QUIC, а
`Http` (1.1) має власну історичну смугу CVE. Варіанти `WebSocket` / `Mqtt` /
`Amqp` охоплюють двонаправлені протоколи в стилі черг повідомлень, де
семантика напрямку є `Bidirectional`.

## 2. Два слоти — `exposes` проти `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` модуля `cog` містить два незалежно задавані обмеження:

- **`requires`** обмежує повноваження, яких потребує компонент. Компілятор
  порівнює виведене використання в тілі з цим обмеженням. Розпізнане
  використання поза явним `requires` спричиняє `AP-001 CapabilityEscalation`.
- **`exposes`** описує повноваження, які надаються іншим компонентам для
  композиції. Це не дає тілу додаткових дозволів, і саме виведення
  використання в тілі не верифікує цю запропоновану поверхню.

Пропущене поле не накладає жодного обмеження на відповідну поверхню.
Явний порожній список обмежує її бути порожньою. Метадані на зразок
`foundation` чи `lifecycle` не імплікують `requires: []`. Оголошення
повноважень не встановлюють провайдерів контексту часу виконання; це роль
`provide` та `using` у [системі
контекстів](../../language/context-system.md).

## 3. Збереження повноважень при композиції {#3-capability-conservation-across-composition}

Структурна перевірка композиції порівнює вимоги споживача з відкритими
(`exposes`) повноваженнями постачальника. Вона перевіряє надані архітектурні
значення; сама по собі вона не доводить, що реалізація забезпечує ці
повноваження, що провайдер часу виконання встановлено або що заміна
компонента зберігає поведінку й володіння ресурсами.

Виведення повноважень у компіляторі окремо поширює факти через розв'язані
виклики. Зроблення допоміжної функції приватною не усуває потрібних їй
повноважень. Нерозв'язані виклики та відкриті рядки залишаються видимими
в запиті, і їхню відсутність не можна вивести з неповного графа. Коректне
твердження про відповідність реалізації також потребує свідчень для
обраного коду, конфігурації та контракту межі.

## 4. Ергономічні конструктори {#4-ergonomic-constructors}

Більшість продукційних `cog`-ів складають свої списки `exposes` / `requires`
вручну, і багаторазове написання `Capability.Network(NetProtocol.Http2,
NetDirection.Inbound)` є надто багатослівним і затьмарює намір. Стандартна
бібліотека постачає набір **ергономічних функцій-конструкторів** у
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
які безпосередньо породжують канонічні значення `Capability`. Це синтаксичний
цукор — наведені вище канонічні конструктори варіантів залишаються
доступними для програмного конструювання та зіставлення зі зразком.

### 4.1 Конструктори мережевих повноважень {#4-1-network-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Вхідний HTTP/1.1 (застарілі клієнти) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Вхідний HTTP/2 (браузери + сучасні CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Вхідний HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Вихідний HTTP (будь-яка версія, абстрактно) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC-сервер |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket-сервер |

### 4.2 Конструктори повноважень персистентності {#4-2-persistence-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL-з'єднання (напр., `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Файлова система / URI об'єктного сховища (напр., `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Топік Kafka / NATS / Redis-Streams |

### 4.3 Конструктори повноважень породження задач {#4-3-spawn-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Породження структурованої конкурентності (канонічне за замовчуванням) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Тривало виконуваний демон із завершенням під керуванням оператора |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Воркер із явним крайнім терміном |

### 4.4 Конструктори обмежених у часі повноважень {#4-4-time-bound-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Повноваження, дія якого спливає після типізованої тривалості (сесії, оренди підписаних URL) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Базова форма `ExpirationPolicy` для прямого використання з `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Базова форма `ExpirationPolicy` для абсолютних крайніх термінів |

### 4.5 Порівняння ідіоматичної та канонічної форм {#4-5-idiomatic-vs-canonical-comparison}

Оголошення обробника реєстру з використанням **канонічних** конструкторів
варіантів:

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Те саме оголошення з використанням **ергономічних конструкторів** (ідіоматично):

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

Дві еквівалентні поверхні — однаковий скомпільований `Shape`. Ворота аудиту,
парсер ядра та тести-фіксатори не розрізняють ці дві форми — обидві
знижуються до тих самих значень варіантів `Capability`. Авторам `cog`
рекомендовано використовувати ергономічні конструктори для найчастіших
випадків (HTTP, база даних, spawn, time-bound) і залишати канонічні
конструктори варіантів для незвичних поєднань протоколу й напрямку або
програмної генерації.

### 4.6 Коли використовувати канонічні варіанти напряму {#4-6-when-to-use-canonical-variants-directly}

Ергономічні конструктори покривають найчастіші випадки. Три ситуації
вимагають канонічної форми:

1. **Зіставлення зі зразком**: споживач пакета аудиту, який обходить гілки
   `exposes`, повинен робити `match` за `Capability.Read(...)` /
   `Capability.Network(...)` тощо — без конструкторів.
2. **Програмне конструювання**: код, що синтезує повноваження під час
   виконання (тестові фікстури, відтворення пакета аудиту), може надавати
   перевагу явному конструктору задля прозорості.
3. **Рідкісні форми**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` не має конструктора — протоколи черг
   повідомлень трапляються досить рідко, тож канонічна форма є єдиним шляхом.

Дисципліна фіксаторів ([cross-side-pin](../cross-side-pin.md)) перевіряє,
що кожен конструктор існує зі стабільною сигнатурою та повертає
задокументовану канонічну форму. Додавання нового конструктора потребує
синхронного оновлення фіксатора.

## 5. Виведення повноважень з імпортів (`mount`) {#5-capability-inference-from-mounts}

Компілятор Verum може *виводити* потрібні повноваження з графа імпортів.
Модуль `cog`, який імпортує (`mount`) `core.io.fs`, автоматично отримує
`Capability.Read(ResourceTag.File("**"))` як вимогу, оскільки відкриті
повноваження `core.io.fs` переходять до кожного, хто його імпортує.

Виведення є консервативним — виведені повноваження додаються до
фактичного списку `requires` модуля `cog`, але *оголошені* `requires` та
`exposes` залишаються визначальними. Якщо виведені вимоги перевищують те,
що оголосив `cog`, рушій виведення видає підказку:

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

Підказка має інформаційний характер; прибрати її можна або (а) явно
перелічивши повноваження, або (б) ізолювавши `mount` усередині приватного
підмодуля `cog`, чий `Shape` інкапсулює це повноваження.

## 6. Поле `consumes` {#6-the-consumes-field}

Поруч із `exposes` і `requires` розташоване поле `Shape.consumes`:

```verum
public consumes: List<Text>,    // теґи ресурсів, які СПОЖИВАЮТЬСЯ
```

Тоді як `requires` перелічує повноваження, які має забезпечити середовище
виконання — зазвичай *поновлювані* (`Logger` зберігається між викликами), —
`consumes` перелічує повноваження, які *витрачаються*. Модуль `cog`, що
споживає `"randomness/4 bytes"`, здійснює одноразове зняття з пулу ентропії
середовища виконання; архітектурна система типів відстежує це зняття, щоб
аудитор міг обчислити сумарний бюджет випадковості програми, обійшовши
граф імпортів.

Рядки `consumes` мають вільний формат для майбутньої розширюваності.
Канонічний словник:

| Теґ | Значення |
|-----|----------|
| `"randomness/N"` | N байтів криптографічної випадковості |
| `"clock/monotonic"` | одне зчитування монотонного годинника |
| `"deadline/N seconds"` | N секунд бюджету крайнього терміну батьківської задачі |
| `"file_descriptor/N"` | N виділень файлових дескрипторів |
| `"network_socket/N"` | N мережевих сокетів |

## 7. Повноваження — властивість — контекст: ортогональність {#7-capability-property-context-the-orthogonality}

Поширене хибне прочитання: «повноваження — це те саме, що й побічний ефект,
лише записаний архітектурно». Ні, це не так. Ці три концепції є
*ортогональними* й виконують різні ролі.

| Вісь | Де живе | Коли перевіряється | Вартість |
|------|---------|--------------------|----------|
| **Повноваження (Capability)** | `@arch_module(exposes: [...])` | архітектурна під час компіляції | 0 нс |
| **Властивість (Property)** | `fn f(...) -> T {...}` несе `PropertySet` (Pure / IO / Async / Fallible / Mutates) | перевірка типів функцій під час компіляції | 0 нс |
| **Контекст (Context)** | клаузула `using [Database, Logger]` на `fn` | сигнатура DI під час компіляції, пошук під час виконання | ~5–30 нс на пошук |

Функція може водночас:

- Архітектурно *відкривати* (`exposes`) `Capability.Network(Grpc, Outbound)`
  (`cog` має право здійснювати вихідні gRPC-виклики).
- Нести властивість `{Async, Fallible, IO}` (її тіло фактично виконує
  асинхронне введення/виведення, яке може завершитися помилкою).
- Вимагати контекст `using [Logger, MetricsSink]` (середовище виконання
  повинне надати цих провайдерів).

Кожна з трьох осей охоплює окремий аспект:

- Функція, тіло якої *виконує* мережеве введення/виведення, але чий `cog`
  НЕ відкриває `Network`, спричиняє `AP-001 CapabilityEscalation`.
- Функція з `{Pure}`, тіло якої фактично виконує введення/виведення, — це
  помилка типів властивостей (перехоплюється перевіряльником типів значень,
  а не ATS-V).
- Функція з `using [Logger]`, у точці виклику якої не надано через `provide`
  провайдера `Logger`, — це помилка розв'язання контексту (перехоплюється
  системою контекстів, а не ATS-V).

Детальний розбір див. у [Три ортогональні осі](../orthogonality.md).

## 8. Субструктурна кількість {#8-substructural-quantity}

«Лінійність» повноваження — чи можна його використати один раз, кілька
разів, чи ніколи не дублювати? — *не* виражається всередині варіанта
`Capability`. Verum уже містить дисципліну субструктурної логіки на
зв'язуваннях через `@quantity(0|1|omega)`:

| Кількість | Значення |
|-----------|----------|
| `0` | зв'язування може не використовуватися (релевантна логіка) |
| `1` | зв'язування має бути використане рівно один раз (лінійне) |
| `omega` | зв'язування може використовуватися довільно (необмежене) |

*Зв'язування* повноваження (значення, яке утримує повноваження під час
виконання) успадковує кількісну дисципліну навколишньої форми зв'язування.
Лінійне повноваження — таке, яке можна застосувати рівно один раз —
зв'язується під `@quantity(1)`. Сам *тип* повноваження при цьому не
змінюється.

Така декомпозиція зберігає `Capability` компактним (дев'ять варіантів)
і делегує лінійність наявній субструктурній поверхні. ATS-V не запроваджує
жодного нового кількісного механізму.

## 9. Повноваження та система контекстів — міст між двома {#9-capability-and-the-context-system-bridging-the-two}

Система контекстів (`using [Database, Logger]`) — це механізм DI часу
виконання у Verum; примітив повноважень — це архітектурний механізм
часу компіляції у Verum. Вони взаємодіють за однобічним правилом
трансляції:

```text
context  →  capability    : кожен запис контексту імплікує повноваження Read(<ресурс>)
capability ↛ context       : повноваження НЕ імплікує контекст (надлишкове оголошення допустиме)
```

Функція, оголошена з `using [Database, Logger]`, повинна в охоплювальному
`cog` перелічувати щонайменше:

- `Capability.Read(ResourceTag.Database(name))` для `Database`
- `Capability.Read(ResourceTag.Logger)` для `Logger`

Якщо у списку `exposes` модуля `cog` бракує одного з них, перевіряльник
типів видає діагностику `CapabilityEscalation` *у точці виклику, яка
використовує контекст*, а не лише на оголошенні `cog`. Це гарантує, що
діагностика вказує на проблемний код.

## 10. Користувацькі повноваження {#10-custom-capabilities}

Кодові бази, яким потрібні теґи повноважень поза канонічним набором,
використовують `Capability.CustomCapability(Text)`. Текст має вільний
формат і бере участь у збереженні повноважень так само, як канонічні
варіанти. Угода: додавайте префікс простору імен `cog` до користувацьких
теґів, напр., `"my_app/admin_console"`.

Користувацькі повноваження є другорядними в тому сенсі, що ворота аудиту
не вміють їх інтерпретувати. Користувацьке повноваження з'являється
дослівно у звітах `verum audit --arch-discharges`; відповідальність за
розуміння його змісту лежить на аудиторах.

## 11. Практичний приклад — потік повноважень {#11-worked-example-capability-flow}

Розгляньмо стек із трьох модулів `cog`:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (межа HTTP)             (логіка аватарів)         (мережеві виклики S3)
```

Архітектурні форми:

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // ПРИМІТКА: НЕ відкриває Network — інкапсулює s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Що підтверджує перевіряльник типів:

1. `storage.s3_client` відкриває вихідний TCP. ✓
2. `app.avatar_store` імпортує `s3_client`, який транзитивно додає
   вихідний TCP — але `avatar_store` *не* відкриває вихідний `Network`.
   Отже, тіло повинно *інкапсулювати* мережеві виклики за функціями,
   поверхня яких оперує лише значеннями `Avatar`. Компілятор обходить
   тіло `cog`; якщо будь-яка публічна функція повертає або приймає
   мережевий тип (`TcpStream`, `GrpcChannel` тощо), спрацьовує
   `AP-001 CapabilityEscalation`.
3. `app.web_handler` відкриває вхідний HTTP і компонується з
   `avatar_store`. Публічна поверхня `web_handler` — це HTTP; вона
   *не* бачить нижніх викликів S3. ✓

Композиція є коректно типізованою на архітектурному рівні. Аудитор
читає три `Shape` і бачить архітектурний намір, не читаючи жодного
тіла функції.

## 12. Повноваження та межі безпеки {#12-capability-and-security-boundaries}

Повноваження ATS-V — це *архітектурна* дисципліна, а не пісочниця
(sandbox). Вони повідомляють аудиторам, *що програма може робити*; самі
по собі вони не заважають зловмисному `cog` дістатися рівня системних
викликів. Щодо ізоляції під час виконання див.
[security/regions](../../stdlib/security/regions.md) та
[security/labels](../../stdlib/security/labels.md), які реалізують
керування потоком міток під час виконання в тому самому словнику
повноважень.

Архітектурні повноваження та регіони часу виконання співпрацюють: `cog`,
що оголошує `Capability.Network(Tcp, Outbound)` і виконується всередині
регіону, який забирає мережевий доступ під час виконання, є коректно
типізованим архітектурно, але *спрацює* перевірка часу виконання. Ці два
рівні є незалежними воротами якості.

## 13. Перехресні посилання {#13-cross-references}

- [Три ортогональні осі](../orthogonality.md) — Повноваження /
  Властивість / Контекст.
- [Boundary](./boundary.md) — що перетинає край `cog`.
- [Shape](./shape.md) — агрегований носій.
- [Антипатерн AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Антипатерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Система контекстів](../../language/context-system.md) — механізм DI
  часу виконання, що надає повноваження як провайдерів.
- [Властивості типів](../../language/type-properties.md) — система
  обчислювальних властивостей на рівні функцій.
- [Повноваження безпеки](../../stdlib/security/capabilities.md) —
  примусовий контроль потоків міток під час виконання.
