---
sidebar_position: 2
title: "Повноваження (Capability) — можливість першого класу"
description: "Примітив Capability: кожен архітектурний дозвіл є значенням, зберігається при композиції й ортогональний системі контекстів."
slug: "/uk/docs/architecture-types/primitives/capability"
locale: "uk"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Повноваження (Capability) — можливість першого класу {#capability-first-class-possibility}

**Повноваження (capability)** — це архітектурний дозвіл першого класу:
значення типу `Capability`, оголошене явно, яке зберігається при
композиції когів і перевіряється під час компіляції. Повноваження
відповідають на запитання *«що цьому когу дозволено робити?»* — а не
*«яких провайдерів потрібно підключити під час виконання»* (це
[система контекстів](../../language/context-system.md)) і не *«які
обчислювальні властивості несе тіло функції»* (це
[обчислювальні властивості](../../language/functions.md#purity-and-computational-properties)).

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
    | Deadlined(Int);        // тривалість крайнього терміну в мілісекундах

public type ExpirationPolicy is
    | AtUnixTime(Int)        // секунди епохи Unix
    | AfterDuration(Int)     // тривалість у мілісекундах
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

12 варіантів `NetProtocol` охоплюють канонічний набір дротових
протоколів, які ATS-V відстежує на архітектурному рівні. Сімейство HTTP
розрізняє `Http` (HTTP/1.x), `Http2` та `Http3`, оскільки перевірки
аудиту проти розгорнутої конфігурації різняться — `Http2` несе поверхню
атаки Rapid-Reset CVE-2023-44487, `Http3` додає міркування транспорту
QUIC, а `Http` (1.x) має власний операційний профіль. Варіанти
`WebSocket`, `Mqtt` та `Amqp` охоплюють двонаправлені протоколи в стилі
черг повідомлень, де семантика напрямку зазвичай є `Bidirectional`.

## 2. Два слоти — `exposes` проти `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` кога несе два незалежно задавані обмеження:

- **`requires`** обмежує повноваження, яких потребує компонент.
  Компілятор порівнює виведене використання в тілі з цим обмеженням.
  Розпізнане використання поза явним `requires` спричиняє
  `AP-001 CapabilityEscalation`.
- **`exposes`** описує повноваження, які надаються іншим компонентам для
  композиції. Воно не надає тілу додаткових дозволів, і саме виведення
  використання в тілі не верифікує цю запропоновану поверхню.

Пропущене поле не накладає жодного обмеження на відповідну поверхню.
Явний порожній список обмежує її бути порожньою. Метадані на зразок
`foundation` чи `lifecycle` не імплікують `requires: []`. Оголошення
повноважень не встановлюють провайдерів контексту часу виконання; це
роль `provide` та `using` у
[системі контекстів](../../language/context-system.md).

## 3. Збереження повноважень при композиції {#3-capability-conservation-across-composition}

Структурна перевірка композиції порівнює вимоги споживача з відкритими
(`exposes`) повноваженнями постачальника. Вона перевіряє надані
архітектурні значення; сама по собі вона не доводить, що реалізація
забезпечує ці повноваження, що провайдер часу виконання встановлено або
що заміна компонента зберігає поведінку й володіння ресурсами.

Виведення повноважень у компіляторі окремо поширює факти через
розв'язані виклики. Зроблення допоміжної функції приватною не усуває
потрібних їй повноважень. Нерозв'язані виклики та відкриті рядки
залишаються видимими в запиті, і їхню відсутність не можна вивести з
неповного графа. Коректне твердження про відповідність реалізації також
потребує свідчень для обраного коду, конфігурації та контракту межі.

## 4. Ергономічні конструктори {#4-ergonomic-constructors}

У коді Verum, який програмно конструює значення `Capability`, `Boundary`
або `ModuleShape` (наприклад, допоміжні функції аудиту на боці Verum,
тестові фікстури чи конструктори форм), багаторазове написання
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` є надто
багатослівним. Стандартна бібліотека постачає тринадцять **ергономічних
конструкторів повноважень** і два **конструктори `ExpirationPolicy`** у
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
які безпосередньо повертають канонічні варіанти `Capability`.

:::note{title="Синтаксис атрибутів проти бібліотечних конструкторів"}
В атрибутах `@arch_module(requires: [...], exposes: [...])` парсер ядра
(`verum_kernel::arch_parse::parse_capability`) розбирає **канонічні
форми конструкторів `Capability.<Variant>(...)`** безпосередньо з AST.
Використовуйте канонічні конструктори всередині анотацій
`@arch_module(...)`, а функції `capability_*` — у коді Verum, що
конструює значення `Capability` на рівні бібліотеки.
:::

### 4.1 Конструктори мережевих повноважень {#4-1-network-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_http_inbound()` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` | Вхідний HTTP/1.1 (застарілі клієнти) |
| `capability_http2_inbound()` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` | Вхідний HTTP/2 (браузери + сучасні CLI) |
| `capability_http3_inbound()` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` | Вхідний HTTP/3 (QUIC) |
| `capability_http_outbound()` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` | Вихідний HTTP (будь-яка версія, абстрактно) |
| `capability_grpc_inbound()` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` | gRPC-сервер |
| `capability_websocket_inbound()` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` | WebSocket-сервер |

### 4.2 Конструктори повноважень персистентності {#4-2-persistence-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL-з'єднання (напр., `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)` | `Capability.Persist(PersistenceMedium.Disk(path))` | Файлова система / URI об'єктного сховища (напр., `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` | Топік Kafka / NATS / Redis-Streams |

### 4.3 Конструктори повноважень породження задач {#4-3-spawn-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_spawn_structured()` | `Capability.Spawn(TaskLifetime.ScopedToParent)` | Породження структурованої конкурентності (канонічне за замовчуванням) |
| `capability_spawn_detached()` | `Capability.Spawn(TaskLifetime.Detached)` | Тривало виконуваний демон із завершенням під керуванням оператора |
| `capability_spawn_deadlined(d: &Duration)` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` | Воркер із явним крайнім терміном |

### 4.4 Конструктори обмежених у часі повноважень {#4-4-time-bound-capability-builders}

| Конструктор | Еквівалентна канонічна форма | Призначення |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Повноваження, дія якого спливає після типізованої тривалості (сесії, оренди підписаних URL) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Базова форма `ExpirationPolicy` для прямого використання з `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Базова форма `ExpirationPolicy` для абсолютних крайніх термінів |

### 4.5 Оголошення в атрибуті проти конструювання на рівні бібліотеки {#4-5-attribute-declaration-vs-library-construction}

Оголошення модуля з використанням **канонічних** конструкторів варіантів
у `@arch_module(...)` (розбирається безпосередньо `arch_parse`):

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

Конструювання того самого списку повноважень у **бібліотечному коді
Verum** за допомогою ергономічних конструкторів із
`core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Обидва підходи породжують точно ті самі канонічні значення варіантів
`Capability`. Міжсторонній набір тестів-фіксаторів
([cross-side-pin](../cross-side-pin.md) через
`pin_capability_variants_aligned`) фіксує дев'ять варіантів
`Capability`, `capability_tag` і `CapabilitySchema` між
`core/architecture/types.vr` і `verum_kernel`; тринадцять допоміжних
конструкторів `capability_*` і два `expiration_*` є зручними
конструкторами на чистому Verum, побудованими безпосередньо поверх цих
варіантів.

### 4.6 Коли використовувати канонічні варіанти напряму {#4-6-when-to-use-canonical-variants-directly}

Три ситуації вимагають або віддають перевагу канонічним конструкторам:

1. **Атрибути `@arch_module(...)`**: парсер атрибутів ядра зіставляє
   канонічні форми конструкторів `Capability.<Variant>(...)`
   безпосередньо.
2. **Зіставлення зі зразком**: споживач аудиту, який обходить `exposes`
   або `requires`, зіставляє `Capability.Read(...)`,
   `Capability.Network(...)` тощо.
3. **Нетипові форми**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` не має бібліотечного конструктора —
   канонічні конструктори покривають увесь простір
   `NetProtocol × NetDirection`.

## 5. Рядкове виведення повноважень {#5-row-based-capability-inference}

Компілятор виводить потрібні повноваження з тіл функцій за допомогою
транзитивного аналізу на основі рядків
(`verum_kernel::arch_capability_inference` та `phase_ats_v`):

- Прямі виклики шляхів, зареєстрованих у `canonical_ontology()`
  (наприклад, `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`),
  породжують атоми повноважень із джерелом `computed`.
- Ребра викликів транзитивно поширюють зведення через локальні
  допоміжні функції (включно із взаємно рекурсивними компонентами
  сильної зв'язності) та раніше скомпільовані модулі в сесії.
- Виклики через протокольні параметри додають обмеження `@max_shape(...)`
  протоколу як факт із джерелом `cited`; нерозв'язані виклики й відкриті
  рядки зворотних викликів виводяться явно, а не вгадуються.

Коли модуль задає `@arch_module(requires: [...])`, будь-яке виведене
повноваження поза цим фіксатором спричиняє
`ATS-V-AP-001 CapabilityEscalation`. Перевіряйте виведену поверхню,
задані фіксатори, ескалації, зайві права (`dead_rights`) і нерозв'язані
виклики напряму командою:

```bash
verum arch query --at src/avatar_store.vr --json
```

Повний контракт запитів див. у розділі
[Архітектура ATS-V-2 з пріоритетом виведення](../ats-v2-direction.md#what-ships-today).

## 6. Поле `consumes` {#6-the-consumes-field}

Поруч із `exposes` і `requires` у `ModuleShape` розташоване поле
`consumes: List<Text>`, яке оголошує обмежені ресурси, що витрачаються
когом (такі як ентропія або бюджети обчислень):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Тоді як `requires` перелічує повноваження, дозволені для тіла кога,
`consumes` відстежує явні записи витрат. Щоб запобігти ін'єкції рядків
довільного формату в подальший облік (закриття `AT-5`
`kernel_arch_consumes_format_check`), кожен запис ПОВИНЕН відповідати
канонічній граматиці:

```text
<resource_kind>/<positive_int> <unit>
```

де `<unit>` є одним із `{bytes, ops, ms, ns}`. Некоректно оформлені
записи спричиняють
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
із рівнем серйозності `Error`.

| Приклад запису | Значення |
|----------------|----------|
| `"randomness/16384 bytes"` | 16 384 байтів криптографічної випадковості |
| `"compute/1000000 ops"` | 1 000 000 обмежених обчислювальних операцій |
| `"deadline/50 ms"` | 50 мілісекунд бюджету крайнього терміну |
| `"timer/500 ns"` | 500 наносекунд бюджету таймера |

## 7. Повноваження — властивість — контекст: ортогональність {#7-capability-property-context-the-orthogonality}

Поширене хибне прочитання: «повноваження — це те саме, що й побічний
ефект, лише записаний архітектурно». Ні, це не так. Ці три концепції є
*ортогональними* й виконують різні ролі.

| Вісь | Де живе | Коли перевіряється | Вартість |
|------|---------|--------------------|----------|
| **Повноваження (Capability)** | `@arch_module(requires: [...], exposes: [...])` | архітектурна під час компіляції | 0 нс |
| **Властивість (Property)** | `fn f(...) -> T {...}` несе `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | перевірка типів функцій під час компіляції | 0 нс |
| **Контекст (Context)** | клаузула `using [Database, Logger]` на `fn` | сигнатура DI під час компіляції, пошук під час виконання | ~5–30 нс на пошук |

Функція може водночас:

- Належати до кога, чий `requires` дозволяє
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Нести обчислювальні властивості `{Async, Fallible, IO}` (її тіло
  фактично виконує асинхронне введення/виведення, яке може завершитися
  помилкою).
- Вимагати контекст `using [Logger, MetricsSink]` (середовище виконання
  повинне надати цих провайдерів).

Кожна з трьох осей охоплює окремий аспект:

- Функція, тіло якої виконує мережеве введення/виведення поза заданим у
  когу фіксатором `requires`, спричиняє
  `ATS-V-AP-001 CapabilityEscalation`.
- Функція `pure fn`, тіло якої виконує введення/виведення, — це помилка
  обчислювальних властивостей (`E503`, перехоплюється перевіркою типів,
  а не ATS-V).
- Функція з `using [Logger]`, у точці виклику якої не надано через
  `provide` провайдера `Logger`, — це помилка розв'язання контексту
  (`E600`, перехоплюється системою контекстів, а не ATS-V).

Повний розбір див. у [Три ортогональні осі](../orthogonality.md).

## 8. Субструктурна кількість {#8-substructural-quantity}

Кратність повноваження — чи зв'язування стирається, використовується
рівно один раз чи використовується вільно — *не* виражається всередині
варіанта `Capability`. Verum несе дисципліну кількісної теорії типів
(QTT) на зв'язуваннях через `@quantity(0 | 1 | omega)`:

| Кількість | Значення |
|-----------|----------|
| `0` | стерте — зв'язування лише часу компіляції / доведення, нуль використань під час виконання |
| `1` | лінійне — зв'язування має бути використане рівно один раз |
| `omega` | необмежене — зв'язування може використовуватися вільно (за замовчуванням) |

*Зв'язування* повноваження успадковує кількісну дисципліну свого місця
зв'язування. Лінійне повноваження — таке, яке можна застосувати рівно
один раз — зв'язується під `@quantity(1)` (порушення відповідають
`AP-002 CapabilityLeak` і `AP-016 CapabilityDuplication` у
`verum_kernel::arch_anti_pattern`, які перевіряються через тести/зонди
ядра та ще не підключені до `PhaseInputs` або
`verum audit --arch-corpus`). Сам *тип* `Capability` залишається
компактним (дев'ять варіантів) і делегує кратність наявній
субструктурній поверхні.

## 9. Повноваження та система контекстів — міст між двома {#9-capability-and-the-context-system-bridging-the-two}

Система контекстів (`using [Database, Logger]`) — це механізм DI часу
виконання у Verum; примітив повноважень — це архітектурний механізм
часу компіляції у Verum. Вони взаємодіють асиметрично:

```text
context    →  capability  : using [Database, Logger] мотивує фіксацію цих ресурсів у requires
capability ↛  context     : оголошення повноваження НЕ встановлює та НЕ імплікує провайдера часу виконання
```

Ког, чиї функції спираються на `Database` і `Logger`, фіксує відповідні
архітектурні обмеження в `@arch_module(requires: [...])` — такі як
`Capability.Read(ResourceTag.Database("main"))` та
`Capability.Read(ResourceTag.Logger)`, — тоді як точки виклику надають
реалізації часу виконання через `provide`. Оголошення повноважень
ніколи не синтезують провайдерів часу виконання, а блоки `provide` під
час виконання ніколи не розширюють заданий у когу фіксатор
`@arch_module(requires: [...])`.

## 10. Користувацькі повноваження {#10-custom-capabilities}

Кодові бази, яким потрібні теги повноважень поза вісьмома вбудованими
варіантами, використовують `Capability.CustomCapability(Text)` на боці
Verum (і `Capability.Custom("tag")` усередині `@arch_module(...)`).

Для закриття вектора атак `AT-1` (`kernel_arch_capability_ontology_check`
у `core.architecture.anti_patterns`) користувацькі теги повноважень **не**
є довільними неперевіреними рядками: кожен користувацький тег, ужитий в
оголошенні `@arch_module(...)`, має бути зареєстрований у канонічній
онтології повноважень
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
або в розширеному реєстрі корпусу. Сім базових зареєстрованих
користувацьких тегів:

- `"logger"`, `"metrics"`, `"tracing"` (спостережуваність)
- `"config_read"`, `"config_admin"` (конфігурація; `config_admin`
  встановлює `transfers_privilege: true`)
- `"supervisor_spawn"` (нагляд структурованої конкурентності)
- `"kernel_intrinsic"` (виклик розрядки в ядрі;
  `transfers_privilege: true`)

Незареєстровані користувацькі теги відхиляються на фазі ATS-V, а не
проходять мовчки як неперевірені привілеї.

## 11. Практичний приклад — потік повноважень {#11-worked-example-capability-flow}

Розгляньмо стек із трьох когів:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (межа HTTP)             (логіка аватарів)         (мережеві виклики S3)
```

Архітектурні форми:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // ПРИМІТКА: НЕ відкриває Network — інкапсулює s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Що підтверджують архітектурні перевірки:

1. `storage.s3_client` фіксує вихідний TCP у `requires` і пропонує його
   в `exposes`.
2. `app.avatar_store` компонується зі `storage.s3_client` (чий `exposes`
   задовольняє вимогу вихідного TCP) і відкриває споживачам вищого рівня
   лише читання/запис бази даних без повторного розкриття `Network`.
3. `app.web_handler` компонується з `app.avatar_store` (чий `exposes`
   задовольняє вимоги бази даних для `web_handler`) і відкриває вхідний
   HTTP.

Аудитор читає три `Shape` і бачить заплановану інкапсуляцію повноважень
у всьому стеку; `verum arch query` перевіряє тіло кожного кога проти
його заданого фіксатора `requires`.

## 12. Повноваження та межі безпеки {#12-capability-and-security-boundaries}

Повноваження ATS-V — це *архітектурна* дисципліна, а не пісочниця
(sandbox). Вони повідомляють аудиторам, *що програма може робити*; самі
по собі вони не заважають зловмисному когу дістатися рівня системних
викликів. Щодо ізоляції під час виконання див.
[security/regions](../../stdlib/security/regions.md) та
[security/labels](../../stdlib/security/labels.md), які реалізують
керування потоком міток під час виконання в тому самому словнику
повноважень.

Архітектурні повноваження та регіони часу виконання співпрацюють: ког,
що оголошує `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
і виконується всередині регіону, який забирає мережевий доступ під час
виконання, є коректно типізованим архітектурно, але *спрацює* перевірка
часу виконання. Ці два рівні є незалежними гейтами якості.

## 13. Перехресні посилання {#13-cross-references}

- [Три ортогональні осі](../orthogonality.md) — Повноваження /
  Властивість / Контекст.
- [Boundary](./boundary.md) — що перетинає край кога.
- [Shape](./shape.md) — агрегований носій.
- [Архітектура ATS-V-2 з пріоритетом виведення](../ats-v2-direction.md)
  — рядкове виведення повноважень та `verum arch query`.
- [Антипатерн AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Антипатерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Система контекстів](../../language/context-system.md) — механізм DI
  часу виконання, що надає залежності як провайдерів.
- [Функції — чистота та обчислювальні властивості](../../language/functions.md#purity-and-computational-properties)
  — система обчислювальних властивостей на рівні функцій.
- [Повноваження безпеки](../../stdlib/security/capabilities.md) —
  примусовий контроль потоків міток під час виконання.
