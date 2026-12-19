---
sidebar_position: 2
title: "Capability — возможность первого класса"
description: "Примитив Capability: каждое архитектурное разрешение является значением, сохраняется при композиции и ортогонально системе контекстов."
slug: "/ru/docs/architecture-types/primitives/capability"
locale: "ru"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability — возможность первого класса {#capability-first-class-possibility}

**Возможность (capability)** — это архитектурное разрешение первого класса: значение
типа `Capability`, объявляемое явно, сохраняемое при композиции
`cog` и проверяемое во время компиляции. Возможности отвечают на
вопрос *«что этому `cog` разрешено делать?»* — а не *«что этому `cog`
позволено делать во время выполнения»* (за это отвечает [система
контекстов](../../language/context-system.md)) и не *«какие побочные
эффекты на самом деле несёт тело функции»* (за это отвечает [система
свойств](../../language/type-properties.md)).

Ортогональность этих трёх осей документирована в разделе
[Три ортогональные оси](../orthogonality.md). На этой странице рассматривается
непосредственно примитив `Capability`.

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
Каждый вариант несёт достаточно данных, чтобы аудиторы могли различать две
возможности одного и того же вида — `Read(File("./config"))`
отличается от `Read(File("./users"))`.

Вспомогательные типы вариантов описывают *цели* каждой
возможности:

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
    | Deadlined(Int);          // крайний срок в unix-времени

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // секунды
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

12 вариантов `NetProtocol` покрывают канонический набор сетевых протоколов,
который ATS-V отслеживает на архитектурном уровне. Семейство HTTP
различает `Http` (HTTP/1.1), `Http2` и `Http3`, поскольку
проверки протокола аудита относительно развёрнутой конфигурации различаются —
`Http2` несёт поверхность уязвимости Rapid-Reset CVE-2023-44487, `Http3`
вводит особенности транспорта QUIC, а `Http` (1.1) имеет
собственный исторический диапазон CVE. Варианты `WebSocket` / `Mqtt` /
`Amqp` покрывают двунаправленные протоколы в стиле очередей сообщений,
где семантика направления — `Bidirectional`.

## 2. Два слота — `exposes` против `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` для `cog` несёт два независимо задаваемых ограничения:

- **`requires`** ограничивает возможности, необходимые компоненту. Компилятор
  сравнивает выведенное использование в теле функции с этим ограничением. Распознанное использование за пределами
  явного требования является `AP-001 CapabilityEscalation`.
- **`exposes`** описывает возможности, предлагаемые другим компонентам для
  композиции. Оно не наделяет тело дополнительными разрешениями, а один только вывод
  использования в теле не верифицирует эту предлагаемую поверхность.

Пропущенное поле не накладывает ограничений на соответствующую поверхность. Явный пустой список
ограничивает её пустым множеством. Метаданные вроде `foundation` или `lifecycle` не
подразумевают `requires: []`. Объявления возможностей не устанавливают провайдеров контекста времени выполнения;
это роль `provide` и `using` в
[системе контекстов](../../language/context-system.md).

## 3. Сохранение возможностей при композиции {#3-capability-conservation-across-composition}

Структурная проверка композиции сравнивает требования потребителя с
экспонируемыми возможностями поставщика. При этом проверяются переданные архитектурные значения;
сама по себе она не доказывает, что реализация действительно предоставляет эти возможности,
что установлен провайдер времени выполнения или что замена компонента сохраняет
поведение и владение ресурсами.

Вывод возможностей компилятора отдельно распространяет факты через разрешённые вызовы.
Превращение вспомогательной функции в приватную не удаляет её требуемые возможности. Неразрешённые
вызовы и открытые строки (open rows) остаются видимыми в запросе, и их отсутствие нельзя
вывести из неполного графа. Обоснованное утверждение о соответствии реализации
также требует свидетельств для выбранного кода, конфигурации и граничного контракта.

## 4. Эргономичные конструкторы {#4-ergonomic-constructors}

Большинство промышленных `cog` собирают свои списки `exposes` / `requires`
вручную, и многократная запись `Capability.Network(NetProtocol.Http2,
NetDirection.Inbound)` достаточно многословна, чтобы заслонять
намерение. Стандартная библиотека поставляет набор **эргономичных
функций-конструкторов** в
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
которые напрямую порождают канонические значения `Capability`. Это
синтаксический сахар — канонические конструкторы вариантов выше остаются
доступными для программного построения и сопоставления с образцом.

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

### 4.5 Сравнение идиоматичной и канонической форм {#4-5-idiomatic-vs-canonical-comparison}

Объявление обработчика реестра с использованием **канонических**
конструкторов вариантов:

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

То же объявление с использованием **эргономичных конструкторов** (идиоматично):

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

Две эквивалентные поверхности, один и тот же скомпилированный `Shape`. Ворота
аудита, парсер ядра и тесты фиксации не различают
эти две формы — обе опускаются к одним и тем же значениям вариантов
`Capability`. Авторам `cog` рекомендуется использовать эргономичные
конструкторы для частых случаев (HTTP, база данных, порождение задач,
ограничение по времени) и оставлять канонические конструкторы вариантов для
нестандартных сочетаний протоколов и направлений или программной
генерации.

### 4.6 Когда использовать канонические варианты напрямую {#4-6-when-to-use-canonical-variants-directly}

Эргономичные конструкторы покрывают частые случаи. Три
ситуации требуют канонической формы:

1. **Сопоставление с образцом:** потребитель пакета аудита, обходящий
   ветви `exposes`, должен выполнять `match` по `Capability.Read(...)` /
   `Capability.Network(...)` и т. д. — без использования конструкторов.
2. **Программное конструирование:** код, синтезирующий
   возможности во время выполнения (тестовые фикстуры, воспроизведение пакета аудита),
   может предпочесть явный конструктор для ясности.
3. **Редкие формы:** `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` не имеет конструктора — протоколы
   очередей сообщений встречаются достаточно редко, поэтому каноническая форма
   является единственным путём.

Дисциплина фиксации ([cross-side-pin](../cross-side-pin.md))
проверяет, что каждый конструктор существует со стабильной сигнатурой и
возвращает документированную каноническую форму. Добавление нового конструктора
требует синхронного обновления фиксатора.

## 5. Вывод возможностей из `mount` {#5-capability-inference-from-mounts}

Компилятор Verum может *выводить* требуемые возможности из графа
импортов. `cog`, монтирующий `core.io.fs`, автоматически получает
`Capability.Read(ResourceTag.File("**"))` в качестве требования, поскольку
экспонируемые возможности `core.io.fs` перетекают в любой модуль, который его
импортирует.

Вывод консервативен — выведенные возможности
добавляются к эффективному списку `requires` для `cog`, но *объявленные*
`requires` и `exposes` для `cog` остаются авторитетными. Если
выведенные требования выходят за пределы объявленных в `cog`,
движок вывода выдаёт подсказку:

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

Подсказка носит информационный характер; её можно подавить, либо (а) явно перечислив
возможность, либо (б) изолировав `mount` внутри приватного
подмодуля `cog`, чей `Shape` инкапсулирует эту возможность.

## 6. Поле `consumes` {#6-the-consumes-field}

Рядом с `exposes` и `requires` находится поле `Shape.consumes`:

```verum
public consumes: List<Text>,    // теги ресурсов, которые ПОТРЕБЛЯЮТСЯ
```

Там, где `requires` перечисляет возможности, которые должна предоставлять среда выполнения —
обычно *возобновляемые* (`Logger` сохраняется между вызовами), — `consumes`
перечисляет *расходуемые* возможности. `cog`, потребляющий
`"randomness/4 bytes"`, совершает однократное изъятие из пула
энтропии среды выполнения; архитектурная система типов отслеживает это
изъятие, чтобы аудитор мог вычислить суммарный бюджет
случайности программы путём обхода графа импортов.

Строки `consumes` имеют свободную форму для будущей расширяемости.
Канонический словарь:

| Тег | Значение |
|-----|----------|
| `"randomness/N"` | N байт криптографической случайности |
| `"clock/monotonic"` | одно чтение монотонных часов |
| `"deadline/N seconds"` | N секунд бюджета крайнего срока родительской задачи |
| `"file_descriptor/N"` | N выделений файловых дескрипторов |
| `"network_socket/N"` | N сетевых сокетов |

## 7. Capability — Property — Context: ортогональность {#7-capability-property-context-the-orthogonality}

Распространённое неверное прочтение: «возможность — это то же самое, что побочный эффект, только
записанный архитектурно». Это не так. Эти три понятия
*ортогональны* и играют разные роли.

| Ось | Где располагается | Когда проверяется | Стоимость |
|-----|-------------------|-------------------|-----------|
| **Capability** | `@arch_module(exposes: [...])` | архитектурная проверка времени компиляции | 0 нс |
| **Property** | `fn f(...) -> T {...}` несёт `PropertySet` (Pure / IO / Async / Fallible / Mutates) | проверка типов функций времени компиляции | 0 нс |
| **Context** | Предложение `using [Database, Logger]` у `fn` | сигнатура DI времени компиляции, поиск во время выполнения | ~5–30 нс на поиск |

Функция может одновременно:

- Архитектурно *экспонировать* `Capability.Network(Grpc, Outbound)`
  (`cog` имеет право выполнять исходящие вызовы gRPC).
- Нести свойство `{Async, Fallible, IO}` (её тело на самом деле
  выполняет асинхронный ввод-вывод, который может завершиться ошибкой).
- Требовать контекст `using [Logger, MetricsSink]` (среда выполнения
  должна предоставить этих провайдеров).

Каждая из трёх осей охватывает свой аспект:

- Функция, тело которой *выполняет* сетевой ввод-вывод, но чей `cog` НЕ
  экспонирует `Network`, является `AP-001 CapabilityEscalation`.
- Функция со свойством `{Pure}`, тело которой фактически выполняет ввод-вывод, является
  ошибкой типов свойств (ловится проверкой типов значений, а не
  ATS-V).
- Функция с `using [Logger]`, в точке вызова которой не задан `provide`
  для `Logger`, является ошибкой разрешения контекста (ловится системой
  контекстов, а не ATS-V).

Подробное обсуждение см. в разделе [Три ортогональные оси](../orthogonality.md).

## 8. Субструктурное количество (quantity) {#8-substructural-quantity}

«Линейность» возможности — может ли она использоваться один раз, многократно
или никогда не дублироваться? — *не* выражается внутри варианта
`Capability`. Verum уже поддерживает дисциплину субструктурной логики
для связываний через `@quantity(0|1|omega)`:

| Количество | Значение |
|------------|----------|
| `0` | связывание может не использоваться (релевантная логика) |
| `1` | связывание должно использоваться ровно один раз (линейное) |
| `omega` | связывание может использоваться свободно (неограниченное) |

*Связывание* возможности (значение, удерживающее возможность во время
выполнения) наследует дисциплину количества окружающей формы
связывания. Линейная возможность — такая, которую можно применить
ровно один раз — связывается под `@quantity(1)`. Сам *тип*
возможности остаётся неизменным.

Такая декомпозиция сохраняет `Capability` компактным (девять вариантов) и
делегирует линейность существующему субструктурному интерфейсу. ATS-V
не вводит никакого нового механизма количеств.

## 9. Возможности и система контекстов — мост между ними {#9-capability-and-the-context-system-bridging-the-two}

Система контекстов (`using [Database, Logger]`) — это механизм DI
времени выполнения в Verum; примитив возможностей — это механизм
архитектуры времени компиляции в Verum. Они взаимодействуют через одностороннее правило
трансляции:

```text
context    →  capability  : каждый элемент контекста подразумевает возможность Read(<ресурс>)
capability ↛  context     : возможность НЕ подразумевает контекст (избыточное объявление допустимо)
```

Функция, объявленная с `using [Database, Logger]`, должна в своём
охватывающем `cog` перечислять как минимум:

- `Capability.Read(ResourceTag.Database(name))` для базы данных `Database`
- `Capability.Read(ResourceTag.Logger)` для `Logger`

Если в списке `exposes` для `cog` отсутствует хотя бы одна из них, система проверки
типов выдаёт диагностику `CapabilityEscalation` *в точке вызова,
использующей контекст*, а не только при объявлении `cog`. Это
гарантирует, что диагностика указывает на проблемный код.

## 10. Пользовательские возможности {#10-custom-capabilities}

Кодовые базы, которым требуются теги возможностей за пределами канонического набора, используют
`Capability.CustomCapability(Text)`. Текст имеет свободную форму и
участвует в сохранении возможностей точно так же, как канонические
варианты. Соглашение: добавляйте префикс с пространством имён `cog` к пользовательским тегам,
например `"my_app/admin_console"`.

Пользовательские возможности второклассны в том смысле, что ворота
аудита не знают, как их интерпретировать. Пользовательская возможность
появляется дословно в отчётах `verum audit --arch-discharges`;
за понимание её смысла отвечают аудиторы.

## 11. Разобранный пример — поток возможностей {#11-worked-example-capability-flow}

Рассмотрим стек из трёх `cog`:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP-граница)          (логика Avatar)           (сетевые вызовы S3)
```

Архитектурные формы (`Shape`):

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // ПРИМЕЧАНИЕ: НЕ экспонирует Network — инкапсулирует s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Что подтверждает система проверки типов:

1. `storage.s3_client` экспонирует исходящий TCP. ✓
2. `app.avatar_store` импортирует `s3_client`, который транзитивно
   вносит исходящий TCP, — но `avatar_store` *не*
   экспонирует исходящий `Network`. Поэтому тело должно *инкапсулировать*
   сетевые вызовы за функциями, чья поверхность оперирует только
   значениями `Avatar`. Компилятор обходит тело `cog`; если какая-либо публичная
   функция возвращает или принимает сетевой тип (`TcpStream`,
   `GrpcChannel` и т. д.), срабатывает `AP-001 CapabilityEscalation`.
3. `app.web_handler` экспонирует входящий HTTP и компонуется с
   `avatar_store`. Публичная поверхность `web_handler` — HTTP; она
   *не* видит нижележащих вызовов S3. ✓

Композиция корректно типизирована на архитектурном уровне.
Аудитор читает три `Shape` и видит архитектурный замысел,
не читая ни одного тела функции.

## 12. Возможности и границы безопасности {#12-capability-and-security-boundaries}

Возможности ATS-V — это *архитектурная* дисциплина, а не
песочница. Они сообщают аудиторам, *что программа может делать*; сами
по себе они не мешают вредоносному `cog` добраться до
слоя системных вызовов. О песочнице времени выполнения см. разделы
[security/regions](../../stdlib/security/regions.md) и
[security/labels](../../stdlib/security/labels.md), которые
реализуют контроль потоков меток времени выполнения в том же словаре
возможностей.

Архитектурные возможности и регионы времени выполнения взаимодействуют: `cog`,
объявляющий `Capability.Network(Tcp, Outbound)` и запускаемый внутри
региона, который во время выполнения убирает доступ к сети, корректно типизирован
архитектурно, но *сработает* на проверке времени выполнения. Эти два слоя
являются независимыми воротами качества.

## 13. Перекрёстные ссылки {#13-cross-references}

- [Три ортогональные оси](../orthogonality.md) — Capability /
  Property / Context.
- [Boundary](./boundary.md) — что пересекает границу `cog`.
- [Shape](./shape.md) — агрегатный носитель.
- [Антипаттерн AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Антипаттерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Система контекстов](../../language/context-system.md) — механизм DI
  времени выполнения, предоставляющий возможности в виде провайдеров.
- [Свойства типов](../../language/type-properties.md) — система
  вычислительных свойств уровня функции.
- [Возможности безопасности](../../stdlib/security/capabilities.md) —
  контроль потоков меток во время выполнения.
