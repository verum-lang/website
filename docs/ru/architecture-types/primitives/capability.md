---
sidebar_position: 2
title: "Capability — возможность первого класса"
description: "Примитив Capability: каждое архитектурное разрешение является значением, сохраняется при композиции и ортогонально системе контекстов."
slug: "/ru/docs/architecture-types/primitives/capability"
locale: "ru"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — возможность первого класса {#capability-first-class-possibility}

**Возможность (capability)** — это архитектурное разрешение первого
класса: значение типа `Capability`, объявляемое явно, сохраняемое при
композиции `cog` и проверяемое во время компиляции. Возможности отвечают
на вопрос *«что этому `cog` разрешено делать?»* — а не *«какие провайдеры
нужно подключить во время выполнения»* (за это отвечает [система
контекстов](../../language/context-system.md)) и не *«какие
вычислительные свойства несёт тело функции»* (за это отвечают
[вычислительные свойства](../../language/functions.md#purity-and-computational-properties)).

Ортогональность этих трёх осей документирована в разделе
[Три ортогональные оси](../orthogonality.md). На этой странице
рассматривается непосредственно примитив `Capability`.

## 1. Тип возможности {#1-the-capability-type}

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

Девять вариантов покрывают всю поверхность архитектурных разрешений.
Каждый вариант несёт достаточно данных, чтобы аудиторы могли различать
две возможности одного и того же вида — `Read(File("./config"))`
отличается от `Read(File("./users"))`.

Вспомогательные типы вариантов описывают *цели* каждой возможности:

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
    | Ffi(Text, Text)        // (имя_библиотеки, символ)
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
    | Deadlined(Int);        // длительность крайнего срока в миллисекундах

public type ExpirationPolicy is
    | AtUnixTime(Int)        // секунды Unix-эпохи
    | AfterDuration(Int)     // длительность в миллисекундах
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

12 вариантов `NetProtocol` покрывают канонический набор сетевых
протоколов, который ATS-V отслеживает на архитектурном уровне. Семейство
HTTP различает `Http` (HTTP/1.x), `Http2` и `Http3`, поскольку проверки
аудита относительно развёрнутой конфигурации различаются — `Http2` несёт
поверхность уязвимости Rapid-Reset CVE-2023-44487, `Http3` вводит
особенности транспорта QUIC, а `Http` (1.x) имеет собственный
эксплуатационный профиль. Варианты `WebSocket`, `Mqtt` и `Amqp`
покрывают двунаправленные протоколы в стиле очередей сообщений, где
семантика направления обычно `Bidirectional`.

## 2. Два слота — `exposes` против `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` для `cog` несёт два независимо задаваемых ограничения:

- **`requires`** ограничивает возможности, необходимые компоненту.
  Компилятор сравнивает выведенное использование в теле функции с этим
  ограничением. Распознанное использование за пределами явного
  требования является `AP-001 CapabilityEscalation`.
- **`exposes`** описывает возможности, предлагаемые другим компонентам
  для композиции. Оно не наделяет тело дополнительными разрешениями, а
  один только вывод использования в теле не верифицирует эту предлагаемую
  поверхность.

Пропущенное поле не накладывает ограничений на соответствующую
поверхность. Явный пустой список ограничивает её пустым множеством.
Метаданные вроде `foundation` или `lifecycle` не подразумевают
`requires: []`. Объявления возможностей не устанавливают провайдеров
контекста времени выполнения; это роль `provide` и `using` в
[системе контекстов](../../language/context-system.md).

## 3. Сохранение возможностей при композиции {#3-capability-conservation-across-composition}

Структурная проверка композиции сравнивает требования потребителя с
экспонируемыми возможностями поставщика. При этом проверяются переданные
архитектурные значения; сама по себе она не доказывает, что реализация
действительно предоставляет эти возможности, что установлен провайдер
времени выполнения или что замена компонента сохраняет поведение и
владение ресурсами.

Вывод возможностей компилятора отдельно распространяет факты через
разрешённые вызовы. Превращение вспомогательной функции в приватную не
удаляет её требуемые возможности. Неразрешённые вызовы и открытые строки
(open rows) остаются видимыми в запросе, и их отсутствие нельзя вывести
из неполного графа. Обоснованное утверждение о соответствии реализации
также требует свидетельств для выбранного кода, конфигурации и
граничного контракта.

## 4. Эргономичные конструкторы {#4-ergonomic-constructors}

В коде Verum, программно конструирующем значения `Capability`, `Boundary`
или `ModuleShape` (например, вспомогательных функциях аудита на стороне
Verum, тестовых фикстурах или сборщиках форм), многократная запись
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` слишком
многословна. Стандартная библиотека поставляет тринадцать **эргономичных
конструкторов возможностей** и два **конструктора `ExpirationPolicy`** в
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
которые напрямую возвращают канонические варианты `Capability`.

:::note{title="Синтаксис атрибутов и библиотечные конструкторы"}
В атрибутах `@arch_module(requires: [...], exposes: [...])` парсер ядра
(`verum_kernel::arch_parse::parse_capability`) разбирает **канонические
формы конструкторов `Capability.<Variant>(...)`** непосредственно из AST.
Используйте канонические конструкторы внутри аннотаций
`@arch_module(...)`, а функции `capability_*` — в коде Verum, который
конструирует значения `Capability` на библиотечном уровне.
:::

### 4.1 Конструкторы сетевых возможностей {#4-1-network-capability-builders}

| Конструктор | Эквивалентная каноническая форма | Применение |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Входящий HTTP/1.1 (устаревшие клиенты) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Входящий HTTP/2 (браузер + современный CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Входящий HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Исходящий HTTP (любая версия, абстрактно) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Сервер gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Сервер WebSocket |

### 4.2 Конструкторы возможностей персистентности {#4-2-persistence-capability-builders}

| Конструктор | Эквивалентная каноническая форма | Применение |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL-подключение (например, `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Файловая система / URI объектного хранилища (например, `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Топик Kafka / NATS / Redis-Streams |

### 4.3 Конструкторы возможностей порождения задач {#4-3-spawn-capability-builders}

| Конструктор | Эквивалентная каноническая форма | Применение |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Порождение со структурированной конкурентностью (канонический вариант по умолчанию) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Долгоживущий демон с остановкой, управляемой оператором |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Исполнитель с явным крайним сроком |

### 4.4 Конструкторы ограниченных по времени возможностей {#4-4-time-bound-capability-builders}

| Конструктор | Эквивалентная каноническая форма | Применение |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Возможность, истекающая через типизированную длительность (сессии, аренда подписанных URL) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Базовая форма `ExpirationPolicy` для прямого использования с `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Базовая форма `ExpirationPolicy` для абсолютных крайних сроков |

### 4.5 Объявление в атрибутах и библиотечное конструирование {#4-5-attribute-declaration-vs-library-construction}

Объявление модуля с использованием **канонических** конструкторов
вариантов в `@arch_module(...)` (разбирается напрямую через `arch_parse`):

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

Конструирование точно такого же списка возможностей в **библиотечном
коде Verum** с помощью эргономичных конструкторов из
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

Оба способа порождают в точности одни и те же канонические значения
вариантов `Capability`. Набор межсторонних фиксаторов
([cross-side-pin](../cross-side-pin.md), через
`pin_capability_variants_aligned`) фиксирует девять вариантов
`Capability`, `capability_tag` и `CapabilitySchema` между
`core/architecture/types.vr` и `verum_kernel`; тринадцать вспомогательных
конструкторов `capability_*` и два конструктора `expiration_*` являются
удобными конструкторами на чистом Verum, построенными непосредственно
поверх этих вариантов.

### 4.6 Когда использовать канонические варианты напрямую {#4-6-when-to-use-canonical-variants-directly}

Три ситуации требуют или делают предпочтительными канонические
конструкторы:

1. **Атрибуты `@arch_module(...)`:** парсер атрибутов ядра сопоставляет
   канонические формы конструкторов `Capability.<Variant>(...)` напрямую.
2. **Сопоставление с образцом:** потребитель аудита, обходящий `exposes`
   или `requires`, сопоставляет с `Capability.Read(...)`,
   `Capability.Network(...)` и т. д.
3. **Редкие формы:** `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` не имеет отдельного конструктора —
   канонические конструкторы покрывают всё пространство
   `NetProtocol × NetDirection`.

## 5. Строчный вывод возможностей {#5-row-based-capability-inference}

Компилятор выводит требуемые возможности из тел функций посредством
строчного транзитивного анализа
(`verum_kernel::arch_capability_inference` и `phase_ats_v`):

- Прямые вызовы путей, зарегистрированных в `canonical_ontology()`
  (например, `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`),
  порождают вычисленные (`computed`) атомы возможностей.
- Рёбра вызовов транзитивно распространяют сводки по локальным
  вспомогательным функциям (включая взаимно рекурсивные компоненты
  сильной связности) и ранее скомпилированным модулям сессии.
- Вызовы через параметры протоколов вносят границу `@max_shape(...)`
  протокола как цитируемый (`cited`) факт; неразрешённые вызываемые
  функции и открытые строки обратных вызовов отображаются явно, а не
  угадываются.

Когда модуль задаёт `@arch_module(requires: [...])`, любая выведенная
возможность за пределами этой фиксации вызывает
`ATS-V-AP-001 CapabilityEscalation`. Просмотреть выведенную поверхность,
заданные фиксации, эскалации, неиспользуемые права и неразрешённые вызовы
можно напрямую с помощью команды:

```bash
verum arch query --at src/avatar_store.vr --json
```

Полный контракт запросов см. в разделе
[Инференс-ориентированная архитектура ATS-V-2](../ats-v2-direction.md#what-ships-today).

## 6. Поле `consumes` {#6-the-consumes-field}

Рядом с `exposes` и `requires` в `ModuleShape` расположено поле
`consumes: List<Text>`, объявляющее ограниченные ресурсы, расходуемые
`cog` (такие как бюджеты энтропии или вычислений):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Там, где `requires` перечисляет возможности, разрешённые для тела `cog`,
поле `consumes` отслеживает явные записи расхода ресурсов. Чтобы
предотвратить инъекцию произвольных строк в нижестоящий учёт (замыкание
`AT-5` `kernel_arch_consumes_format_check`), каждая запись ДОЛЖНА
соответствовать канонической грамматике:

```text
<resource_kind>/<positive_int> <unit>
```

где `<unit>` — одна из единиц `{bytes, ops, ms, ns}`. Некорректно
сформированные записи вызывают
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025) с
уровнем серьёзности `Error`.

| Пример записи | Значение |
|---------------|----------|
| `"randomness/16384 bytes"` | 16 384 байта криптографической случайности |
| `"compute/1000000 ops"` | 1 000 000 ограниченных вычислительных операций |
| `"deadline/50 ms"` | 50 миллисекунд бюджета крайнего срока |
| `"timer/500 ns"` | 500 наносекунд бюджета таймера |

## 7. Capability — Property — Context: ортогональность {#7-capability-property-context-the-orthogonality}

Распространённое неверное прочтение: «возможность — это то же самое, что
побочный эффект, только записанный архитектурно». Это не так. Эти три
понятия *ортогональны* и играют разные роли.

| Ось | Где располагается | Когда проверяется | Стоимость |
|-----|-------------------|-------------------|-----------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | архитектурная проверка времени компиляции | 0 нс |
| **Property** | `fn f(...) -> T {...}` несёт `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | проверка типов функций времени компиляции | 0 нс |
| **Context** | Предложение `using [Database, Logger]` у `fn` | сигнатура DI времени компиляции, поиск во время выполнения | ~5–30 нс на поиск |

Функция может одновременно:

- Принадлежать `cog`, чей `requires` разрешает
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Нести вычислительные свойства `{Async, Fallible, IO}` (её тело на
  самом деле выполняет асинхронный ввод-вывод, который может завершиться
  ошибкой).
- Требовать контекст `using [Logger, MetricsSink]` (среда выполнения
  должна предоставить этих провайдеров).

Каждая из трёх осей охватывает свой аспект:

- Функция, тело которой выполняет сетевой ввод-вывод за пределами
  заданной фиксации `requires` её `cog`, является
  `ATS-V-AP-001 CapabilityEscalation`.
- `pure fn`, тело которой выполняет ввод-вывод, является ошибкой
  вычислительных свойств (`E503`, ловится проверкой типов, а не ATS-V).
- Функция с `using [Logger]`, в точке вызова которой не задан `provide`
  для `Logger`, является ошибкой разрешения контекста (`E600`, ловится
  системой контекстов, а не ATS-V).

Подробное обсуждение см. в разделе
[Три ортогональные оси](../orthogonality.md).

## 8. Субструктурное количество (quantity) {#8-substructural-quantity}

Кратность возможности — стирается ли связывание, используется ровно один
раз или используется свободно — *не* выражается внутри варианта
`Capability`. Verum поддерживает дисциплину количественной теории типов
(QTT) для связываний через `@quantity(0 | 1 | omega)`:

| Количество | Значение |
|------------|----------|
| `0` | стёртое — связывание только времени компиляции / доказательства, нуль использований во время выполнения |
| `1` | линейное — связывание должно использоваться ровно один раз |
| `omega` | неограниченное — связывание может использоваться свободно (по умолчанию) |

*Связывание* возможности наследует дисциплину количества места своего
связывания. Линейная возможность — такая, которую можно применить ровно
один раз — связывается под `@quantity(1)` (нарушения соответствуют
`AP-002 CapabilityLeak` и `AP-016 CapabilityDuplication` в
`verum_kernel::arch_anti_pattern`, которые проверяются через тесты/зонды
ядра и ещё не подключены к `PhaseInputs` или `verum audit --arch-corpus`).
Сам *тип* `Capability` остаётся компактным (девять вариантов) и
делегирует кратность существующей субструктурной поверхности.

## 9. Возможности и система контекстов — мост между ними {#9-capability-and-the-context-system-bridging-the-two}

Система контекстов (`using [Database, Logger]`) — это механизм DI
времени выполнения в Verum; примитив возможностей — это архитектурный
механизм времени компиляции в Verum. Они взаимодействуют асимметрично:

```text
context    →  capability  : using [Database, Logger] мотивирует фиксацию этих ресурсов в requires
capability ↛  context     : объявление возможности НЕ устанавливает и НЕ подразумевает провайдер времени выполнения
```

`cog`, функции которого опираются на `Database` и `Logger`, фиксирует
соответствующие архитектурные ограничения в `@arch_module(requires: [...])` —
например `Capability.Read(ResourceTag.Database("main"))` и
`Capability.Read(ResourceTag.Logger)`, — тогда как точки вызова
предоставляют реализации времени выполнения через `provide`. Объявления
возможностей никогда не синтезируют провайдеров времени выполнения, а
блоки `provide` времени выполнения никогда не расширяют заданную
фиксацию `@arch_module(requires: [...])` для `cog`.

## 10. Пользовательские возможности {#10-custom-capabilities}

Кодовые базы, которым требуются теги возможностей за пределами восьми
встроенных вариантов, используют `Capability.CustomCapability(Text)` на
стороне Verum (и `Capability.Custom("tag")` внутри `@arch_module(...)`).

Чтобы закрыть вектор атаки `AT-1` (`kernel_arch_capability_ontology_check`
в `core.architecture.anti_patterns`), пользовательские теги возможностей
**не являются** произвольными непроверяемыми строками: каждый
пользовательский тег, используемый в объявлении `@arch_module(...)`,
должен быть зарегистрирован в канонической онтологии возможностей
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
или в расширенном реестре корпуса. Семь базовых зарегистрированных
пользовательских тегов:

- `"logger"`, `"metrics"`, `"tracing"` (наблюдаемость)
- `"config_read"`, `"config_admin"` (конфигурация; `config_admin`
  устанавливает `transfers_privilege: true`)
- `"supervisor_spawn"` (супервизия структурированной конкурентности)
- `"kernel_intrinsic"` (вызов разрядки в ядре; устанавливает
  `transfers_privilege: true`)

Незарегистрированные пользовательские теги отклоняются на фазе ATS-V, а
не пропускаются молча как непроверенные привилегии.

## 11. Разобранный пример — поток возможностей {#11-worked-example-capability-flow}

Рассмотрим стек из трёх `cog`:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP-граница)          (логика Avatar)           (сетевые вызовы S3)
```

Архитектурные формы (`Shape`):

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
    // ПРИМЕЧАНИЕ: НЕ экспонирует Network — инкапсулирует s3_client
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

Что подтверждают архитектурные проверки:

1. `storage.s3_client` фиксирует исходящий TCP в `requires` и предлагает
   его в `exposes`.
2. `app.avatar_store` компонуется с `storage.s3_client` (чей `exposes`
   удовлетворяет требованию исходящего TCP) и экспонирует вышестоящим
   вызывающим сторонам только чтение/запись базы данных, не реэкспонируя
   `Network`.
3. `app.web_handler` компонуется с `app.avatar_store` (чей `exposes`
   удовлетворяет требованиям `web_handler` к базе данных) и экспонирует
   входящий HTTP.

Аудитор читает три `Shape` и видит задуманную инкапсуляцию возможностей
по всему стеку; `verum arch query` проверяет тело каждого `cog`
относительно его заданной фиксации `requires`.

## 12. Возможности и границы безопасности {#12-capability-and-security-boundaries}

Возможности ATS-V — это *архитектурная* дисциплина, а не песочница. Они
сообщают аудиторам, *что программа может делать*; сами по себе они не
мешают вредоносному `cog` добраться до слоя системных вызовов. О
песочнице времени выполнения см. разделы
[security/regions](../../stdlib/security/regions.md) и
[security/labels](../../stdlib/security/labels.md), которые реализуют
контроль потоков меток времени выполнения в том же словаре возможностей.

Архитектурные возможности и регионы времени выполнения взаимодействуют:
`cog`, объявляющий
`Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` и
запускаемый внутри региона, который во время выполнения убирает доступ к
сети, корректно типизирован архитектурно, но *сработает* на проверке
времени выполнения. Эти два слоя являются независимыми шлюзами качества.

## 13. Перекрёстные ссылки {#13-cross-references}

- [Три ортогональные оси](../orthogonality.md) — Capability / Property /
  Context.
- [Boundary](./boundary.md) — что пересекает границу `cog`.
- [Shape](./shape.md) — агрегатный носитель.
- [Инференс-ориентированная архитектура ATS-V-2](../ats-v2-direction.md) —
  строчный вывод возможностей и `verum arch query`.
- [Антипаттерн AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Антипаттерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Система контекстов](../../language/context-system.md) — механизм DI
  времени выполнения, предоставляющий зависимости в виде провайдеров.
- [Функции — чистота и вычислительные свойства](../../language/functions.md#purity-and-computational-properties) —
  система вычислительных свойств уровня функции.
- [Возможности безопасности](../../stdlib/security/capabilities.md) —
  контроль потоков меток во время выполнения.
