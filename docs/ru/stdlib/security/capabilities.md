---
sidebar_position: 14
title: "capabilities — контроль разрешений и границы классификации"
description: "Контроль разрешений во время выполнения через core.security.permission, ограничения возможностей на уровне значений, границы статических аннотаций классификации компилятора и разделение с метками времени выполнения."
status: partial
status_detail: "Кольцо 5 (domain). Набор core-tests/security/permission проходит в интерпретаторе; ограничения возможностей на уровне значений и аннотации классификации компилятора работают как отдельные механизмы, а паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/ru/docs/stdlib/security/capabilities"
---

# Полномочия, контроль разрешений и границы классификации {#capabilities-permission-gating-and-classification-boundaries}

**Кольцо 5 (`domain`) — контроль разрешений во время выполнения `core.security.permission` и языковые границы полномочий**

Verum разделяет четыре механизма, которые нередко смешивают при аудите
безопасности. Понимание того, что именно обеспечивает каждый из них,
предотвращает ложную уверенность в неподдерживаемых аннотациях:

| Механизм | Модуль / Синтаксис | Что он делает на самом деле |
|---|---|---|
| **Маршрутизатор разрешений времени выполнения** | `core.security.permission` | Направляет явные проверки разрешений во время выполнения `(PermissionScope, target_id)` через `PermissionRouter` хоста/интерпретатора с кешированием решений и счётчиками телеметрии |
| **Ограничения возможностей на уровне значений** | `T with [Read, Write]` | Сужает операции, допустимые над значением на уровне типов (никогда не выдаёт новых полномочий) |
| **Метки классификации времени выполнения** | `core.security.labels` | Переносит значения `Label` времени выполнения и выполняет явные сравнения `flows_to` / `join` |
| **Аннотации классификации компилятора** | `@classification`, `@declassify` | Статические проверки объявлений и границ контекстов при повышенном `mls_level`; не связаны с метками времени выполнения |

:::warning{title="Модуль core.security.capabilities и контракт @cap(...) отсутствуют"}
`core.security.capabilities` **не** является модулем стандартной библиотеки,
а `@cap(...)` **не** является встроенным атрибутом авторизации.
Нераспознанный атрибут может скомпилироваться с предупреждением, не обеспечивая
никакой политики безопасности. Сверьтесь с
[реестром атрибутов](/ru/docs/reference/attribute-registry) для списка
поддерживаемых атрибутов и используйте `core.security.permission` для проверок
разрешений во время выполнения.
:::

---

## `core.security.permission` — маршрутизатор разрешений времени выполнения {#core-security-permission-runtime-permission-router}

`core.security.permission` предоставляет мост стандартной библиотеки к
`PermissionRouter` среды выполнения. Контролируемые системные операции —
сырые системные вызовы, обращения к файловой системе, сетевые привязки и
подключения, управление процессами, сырые операции с памятью, вызовы
криптографического хостового ГСЧ/HSM и привилегированные часы — направляют
пары `(scope, target_id)` через этот маршрутизатор перед выполнением. Решение
`Deny` немедленно прерывает операцию со структурированной ошибкой
`PermissionDenied`.

### Быстрый старт — контроль операций с файловой системой и сетью {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Обёртка конкретной операции во вспомогательную функцию, возвращающую `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Области действия (scopes) разделяют пространства имён целевых
идентификаторов, чтобы решение в одном пространстве не могло пересечься или
повлиять на другое (например, `(PermissionScope.Syscall, 99)` и
`(PermissionScope.FileSystem, 99)` занимают разные ключи кеша).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Вариант | Сетевой тег | Типичное соглашение для `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Платформенный номер системного вызова |
| `PermissionScope.FileSystem` | `1_u32` | Стабильный хеш разрешённого пути (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Стабильный хеш `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Вид операции над процессом или сигналом |
| `PermissionScope.Memory` | `4_u32` | Вид области сырой памяти или класс размера |
| `PermissionScope.Cryptography` | `5_u32` | Криптографический алгоритм или тег хостового ГСЧ / HSM |
| `PermissionScope.Time` | `6_u32` | Идентификатор привилегированных часов (например, `clock_settime`) |

Методы `PermissionScope`:

- `name(self) -> Text` — возвращает стабильное имя варианта (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — отображает область в её сетевой тег `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — обратное отображение; возвращает `Maybe.None` для неизвестных тегов.

### `PermissionDecision` и `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` хранит свои поля `scope`, `target_id` и `policy` приватными; вызывающий код форматирует отказы через `.message(self) -> Text`.

| Тип | Метод | Сигнатура | Поведение |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` для `Allow`, `false` для `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` для `Deny`, `false` для `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Конструирует отказ с `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Конструирует отказ с указанием имени сработавшего правила политики |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Форматирует `"permission denied: <Scope>(<target_id>)"` с добавлением атрибуции правила, если оно задано |

### Маршрутизация проверок и вспомогательные функции для target-ID {#routing-checks-and-target-id-helpers}

| Функция | Сигнатура | Назначение |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Идиоматическая проверка разрешений, совместимая с `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Типизированный результат `Allow` / `Deny` без создания `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Быстрая булева проверка, когда контекст ошибки не нужен |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Низкоуровневый `@intrinsic("permission_check_wire")`, возвращающий `0_u32` (Allow) или `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Детерминированный некриптографический 64-битный хеш FNV-1a от строки пути |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | 64-битный хеш FNV-1a от `"host:port"` без аллокаций |

### Наблюдаемость маршрутизатора — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` считывает пять счётчиков времени выполнения из маршрутизатора
без аллокаций, позволяя тестам и аудитам в продакшене проверять поведение
кеша и убеждаться в том, что политика хоста действительно задействовалась.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 базисных пунктов
    stats.observed_active_policy()
}
```

`PermissionStats` хранит свои пять полей-счётчиков приватными; внешний код инспектирует их через `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` или низкоуровневую `permission_stats_read_wire(0..=4)`:

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Создаёт снимок пяти счётчиков маршрутизатора (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) в виде непрозрачного `PermissionStats` |
| `permission_clear_stats` | `fn()` | Сбрасывает все пять счётчиков в ноль, сохраняя кеш решений `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Возвращает `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Доля попаданий в кеш в базисных пунктах (`0..=10000`; возвращает `0` при `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true`, если `policy_invocations > 0` или `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Низкоуровневый `@intrinsic`-селектор счётчика (`0..=4`; вне диапазона возвращает `0`) и сброс |

### Семантика и подводные камни {#semantics-and-pitfalls}

- **Маршрутизатор по умолчанию разрешает всё.** Пока встраивающая среда или
  среда выполнения хоста не установит явную политику, `check_permission`
  возвращает `Result.Ok(())`. Не рассчитывайте, что `check_permission` будет
  отклонять операции без настроенной политики хоста.
- **Кеширование на горячем пути.** Повторные проверки для той же пары
  `(scope, target_id)` попадают в быстрый кеш из одной записи или в основную
  таблицу. Вызов `permission_clear_stats()` сбрасывает только счётчики;
  закешированные решения остаются активными.
- **Некриптографические хеши целей.** `stable_path_id` и `stable_address_id`
  используют 64-битный FNV-1a для быстрых детерминированных ключей кеша.
  Нормализуйте пути (разрешая `.`, `..` и символические ссылки) до
  хеширования, чтобы эквивалентные пути отображались в один и тот же `target_id`.

---

## Ограничения возможностей для значений {#capability-restrictions-on-values}

В языке существует отдельная форма типа с ограничением возможностей —
`T with [Read, Write]`, которая описывает ограничения на существующее значение,
а не выдаёт полномочия функции. См.
[ослабление возможностей](/ru/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
и [типы с ограничением возможностей](/ru/docs/language/types#capability-restricted-types).

Ограничения возможностей на уровне значений не аутентифицируют пользователей
и не выводят права из меток безопасности времени выполнения. Прикладной код
должен явно проверять учётные данные и применять политики авторизации до
выполнения привилегированных операций.

## Метки времени выполнения и снятие классификации {#runtime-labels-and-declassification}

[`core.security.labels`](/ru/docs/stdlib/security/labels) предоставляет теги
классификации времени выполнения. Значение `Labeled<T>` хранит поле `Label`
времени выполнения, а не параметр метки уровня типов, и не экспортирует
экстрактор `declassify` или автоматический хук аудита. Его обратный вызов
`combine` получает сырые значения и не ограничен от их логирования или
экспорта; проверяйте побочные эффекты обратных вызовов напрямую.

## Аннотации классификации компилятора {#compiler-classification-annotations}

Обработка компилятором `@classification` и `@declassify` отделена как от
`core.security.permission`, так и от тегов `Labeled<T>` времени выполнения. В
обходчике нисходящего потока классификации `@declassify` на функции заставляет
пропускать тело этой функции; он не разворачивает `Labeled<T>`, не требует
проверки разрешений во время выполнения и не доказывает безопасность раскрытия
данных.

Обычный конвейер компиляции принудительно выполняет проверки объявлений и
границ контекста при повышенном `mls_level`. Обходчик классификации вызовов не
интегрирован в этот конвейер, а его вспомогательная таблица классификации не
обеспечивает лексического отслеживания или отслеживания импортированных
сигнатур. Следовательно, прохождение проверок объявлений не устанавливает
невмешательства (noninterference) и не предотвращает всякого межпроцедурного
раскрытия.

Считыватель аннотаций и обходчик находятся в
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
и
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
При аудите безопасности рассматривайте маршрутизацию разрешений во время
выполнения (`core.security.permission`), типы возможностей на уровне значений,
сравнения `Label` времени выполнения и аннотации классификации компилятора как
разные механизмы.

## См. также {#see-also}

- [`core.security.labels`](/ru/docs/stdlib/security/labels) — теги классификации времени выполнения, `flows_to` и `join`
- [`core.security.regions`](/ru/docs/stdlib/security/regions) — модель исчисления регионов Тофте–Талпина
- [Руководство по безопасности](/ru/docs/guides/security) — практики безопасности приложений
- [Типы с ограничением возможностей](/ru/docs/language/types#capability-restricted-types) — синтаксис типов на уровне значений `T with [...]`
- [Реестр атрибутов](/ru/docs/reference/attribute-registry) — распознаваемые атрибуты компилятора
