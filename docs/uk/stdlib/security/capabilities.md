---
sidebar_position: 14
title: "capabilities — контроль дозволів і межі"
description: "Контроль дозволів часу виконання через core.security.permission, обмеження повноважень на рівні значень, межі анотацій класифікації компілятора та розмежування з мітками часу виконання."
status: partial
status_detail: "Кільце 5 (domain). Набір core-tests/security/permission проходить під інтерпретатором; обмеження повноважень на рівні значень і анотації класифікації компілятора працюють як окремі механізми, а паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/uk/docs/stdlib/security/capabilities"
---

# Повноваження, контроль дозволів і межі класифікації {#capabilities-permission-gating-and-classification-boundaries}

**Кільце 5 (`domain`) — контроль дозволів часу виконання `core.security.permission` і межі повноважень на рівні мови**

Verum розмежовує чотири механізми, які часто змішують під час аудитів безпеки.
Розуміння того, який саме механізм що забезпечує, запобігає хибній довірі до
непідтримуваних анотацій:

| Механізм | Модуль / Синтаксис | Що він робить насправді |
|---|---|---|
| **Маршрутизатор дозволів часу виконання** | `core.security.permission` | Спрямовує явні перевірки дозволів часу виконання `(PermissionScope, target_id)` крізь `PermissionRouter` хоста/інтерпретатора з кешуванням рішень і лічильниками телеметрії |
| **Обмеження повноважень на рівні значень** | `T with [Read, Write]` | Звужує операції, дозволені над значенням на рівні типів (ніколи не надає нових повноважень) |
| **Мітки класифікації часу виконання** | `core.security.labels` | Несе значення `Label` часу виконання та явні порівняння `flows_to` / `join` |
| **Анотації класифікації компілятора** | `@classification`, `@declassify` | Статичні перевірки оголошень і меж контекстів за підвищеного `mls_level`; окремо від міток часу виконання |

:::warning{title="Модуля core.security.capabilities або контракту @cap(...) не існує"}
`core.security.capabilities` **не** є модулем стандартної бібліотеки, а
`@cap(...)` **не** є вбудованим атрибутом авторизації. Нерозпізнаний атрибут
може скомпілюватися з попередженням, не забезпечуючи жодної політики. Перевірте
визнані атрибути в [реєстрі атрибутів](/uk/docs/reference/attribute-registry)
та використовуйте `core.security.permission` для перевірок дозволів часу
виконання.
:::

---

## `core.security.permission` — маршрутизатор дозволів часу виконання {#core-security-permission-runtime-permission-router}

`core.security.permission` надає міст стандартної бібліотеки до
`PermissionRouter` часу виконання. Контрольовані системні операції — сирі
системні виклики, доступи до файлової системи, мережеві прив’язки/з’єднання,
керування процесами, сирі операції з пам’яттю, криптографічні виклики
хостового RNG/HSM і привілейовані годинники — пропускають пари
`(scope, target_id)` крізь цей маршрутизатор перед виконанням. Рішення
`Deny` перериває операцію структурованою помилкою `PermissionDenied`.

### Швидкий старт — контроль операцій із файловою системою та мережею {#quick-start-gating-filesystem-and-network-operations}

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

Обгортання конкретної операції в допоміжну функцію, що повертає `Result`:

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

Області (`PermissionScope`) розділяють простори імен ідентифікаторів цілей,
тому рішення в одному просторі імен не може накластися чи отруїти інший
(наприклад, `(PermissionScope.Syscall, 99)` і
`(PermissionScope.FileSystem, 99)` займають різні ключі кешу).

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

| Варіант | Дротовий тег | Типова угода для `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Номер системного виклику платформи |
| `PermissionScope.FileSystem` | `1_u32` | Стабільний геш розв’язаного шляху (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Стабільний геш рядка `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Вид операції над процесом або сигналом |
| `PermissionScope.Memory` | `4_u32` | Вид сирої області пам’яті або клас розміру |
| `PermissionScope.Cryptography` | `5_u32` | Криптографічний алгоритм або тег хостового RNG / HSM |
| `PermissionScope.Time` | `6_u32` | Ідентифікатор привілейованого годинника (напр. `clock_settime`) |

Методи `PermissionScope`:

- `name(self) -> Text` — повертає стабільну назву варіанта (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — зіставляє область із її дротовим тегом `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — зворотне відображення; повертає `Maybe.None` для нерозпізнаних тегів.

### `PermissionDecision` і `PermissionDenied` {#permissiondecision-and-permissiondenied}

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

`PermissionDenied` зберігає свої поля `scope`, `target_id` та `policy` приватними; викликачі форматують відмови через `.message(self) -> Text`.

| Тип | Метод | Сигнатура | Поведінка |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` для `Allow`, `false` для `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` для `Deny`, `false` для `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Конструює відмову з `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Конструює відмову з посиланням на іменоване правило політики |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Форматує `"permission denied: <Scope>(<target_id>)"` і за наявності додає прив’язку до правила |

### Перевірки маршрутизації та допоміжні функції target-ID {#routing-checks-and-target-id-helpers}

| Функція | Сигнатура | Призначення |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Ідіоматичний запобіжник дозволів, сумісний із `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Типізований результат `Allow` / `Deny` без конструювання `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Швидка булева перевірка, коли контекст помилки не потрібен |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Низькорівневий `@intrinsic("permission_check_wire")`, що повертає `0_u32` (Allow) або `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Детермінований некриптографічний 64-бітний геш FNV-1a рядка шляху |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Безвиділювальний 64-бітний геш FNV-1a рядка `"host:port"` |

### Спостережуваність маршрутизатора — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` зчитує п’ять лічильників часу виконання з маршрутизатора без
виділень пам’яті, дозволяючи тестам і продакшн-аудитам перевіряти поведінку
кешу та підтверджувати, чи спрацювала політика хоста.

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
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 базисних пунктів
    stats.observed_active_policy()
}
```

`PermissionStats` зберігає свої п’ять полів-лічильників приватними; зовнішні викликачі перевіряють їх через `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` або сирий `permission_stats_read_wire(0..=4)`:

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Знімає зліпок п’яти лічильників маршрутизатора (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) у непрозорий `PermissionStats` |
| `permission_clear_stats` | `fn()` | Скидає всі п’ять лічильників до нуля, зберігаючи кеш рішень `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Повертає `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Частка влучень у кеш у базисних пунктах (`0..=10000`; повертає `0`, коли `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true`, коли `policy_invocations > 0` або `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Низькорівневий `@intrinsic` селектор лічильників (`0..=4`; поза межами повертає `0`) та скидання |

### Семантика та підводні камені {#semantics-and-pitfalls}

- **Маршрутизатор за замовчуванням усе дозволяє.** Якщо вбудовувач або середовище виконання хоста не встановили явну політику, `check_permission` повертає `Result.Ok(())`. Не вважайте, що `check_permission` відхиляє операції без налаштування політики хоста.
- **Кешування теплого шляху.** Повторні перевірки того самого `(scope, target_id)` влучають в одноелементний швидкий кеш або базову мапу. Виклик `permission_clear_stats()` скидає лише лічильники; закешовані рішення залишаються чинними.
- **Некриптографічні геші цілей.** `stable_path_id` і `stable_address_id` використовують 64-бітний FNV-1a для швидких детермінованих ключів кешу. Нормалізуйте шляхи (розв’язуючи `.`, `..` і символічні посилання) перед гешуванням, щоб еквівалентні шляхи давали однаковий `target_id`.

---

## Обмеження повноважень на значеннях {#capability-restrictions-on-values}

Мова надає окрему форму типу з обмеженням повноважень —
`T with [Read, Write]`, яка описує обмеження на наявне значення, а не
надає повноваження функції. Див.
[ослаблення повноважень](/uk/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
та [типи з обмеженням повноважень](/uk/docs/language/types#capability-restricted-types).

Обмеження повноважень на рівні значень не автентифікують користувачів і не
виводять дозволи з міток безпеки часу виконання. Прикладний код повинен явно
перевіряти облікові дані та застосовувати політики авторизації перед
виконанням привілейованих операцій.

## Мітки часу виконання та декласифікація {#runtime-labels-and-declassification}

[`core.security.labels`](/uk/docs/stdlib/security/labels) надає мітки
класифікації часу виконання. `Labeled<T>` зберігає поле `Label` часу
виконання замість параметра мітки на рівні типів і не експортує жодного
екстрактора `declassify` чи автоматичного хука аудиту. Його зворотний виклик
`combine` отримує сирі значення й не обмежений у їхньому журналюванні чи
експорті; перевіряйте побічні ефекти зворотних викликів безпосередньо.

## Анотації класифікації компілятора {#compiler-classification-annotations}

Обробка `@classification` і `@declassify` компілятором відокремлена як від
`core.security.permission`, так і від міток часу виконання `Labeled<T>`. У
проході перевірки низхідних потоків класифікації атрибут `@declassify` на
функції спричиняє пропуск тіла цієї функції; він не розпаковує `Labeled<T>`,
не вимагає перевірки дозволів часу виконання і не доводить безпечність
розкриття даних.

Звичайний конвеєр компіляції забезпечує перевірки оголошень і меж контекстів
за підвищеного `mls_level`. Прохід класифікації викликів не інтегрований у цей
конвеєр, а його допоміжна структура класифікації не забезпечує лексичного чи
міжмодульно імпортованого відстеження сигнатур. Отже, проходження перевірок
оголошень не встановлює неінтерферентності й не запобігає кожному
міжпроцедурному розкриттю.

Зчитувач анотацій і обхідник містяться у
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
та
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Під час аудиту безпеки трактуйте маршрутизацію дозволів часу виконання
(`core.security.permission`), типи повноважень на рівні значень, порівняння
`Label` часу виконання та анотації класифікації компілятора як окремі
механізми.

## Див. також {#see-also}

- [`core.security.labels`](/uk/docs/stdlib/security/labels) — мітки класифікації часу виконання, `flows_to` і `join`
- [`core.security.regions`](/uk/docs/stdlib/security/regions) — модель числення регіонів Тофте–Талпіна
- [Посібник із безпеки](/uk/docs/guides/security) — практики безпеки застосунків
- [Типи з обмеженням повноважень](/uk/docs/language/types#capability-restricted-types) — синтаксис типу рівня значень `T with [...]`
- [Реєстр атрибутів](/uk/docs/reference/attribute-registry) — розпізнавані атрибути компілятора
