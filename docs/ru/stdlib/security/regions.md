---
sidebar_position: 13
title: "regions — исчисление регионов Тофте–Талпина"
description: "Алгебраические типы данных и функции проверки ускользания для моделирования регионов Тофте–Талпина, окружений времён жизни и множеств регионов."
status: partial
status_detail: "Кольцо 5 (domain). Набор core-tests/security/regions проходит в интерпретаторе; арены с поколениями времени выполнения находятся в core.mem.arena, а паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/ru/docs/stdlib/security/regions"
---

# `core.security.regions` — исчисление регионов {#core-security-regions-region-calculus}

**Кольцо 5 (`domain`) — алгебраическая модель исчисления регионов Тофте–Талпина**

## Что представляет собой этот модуль на самом деле? {#what-is-this-module-really}

Этот модуль **не** является аллокатором регионов времени выполнения и **не**
является автоматическим проходом компилятора. Это самостоятельный
**алгебраический инструментарий** из обычных типов данных Verum и чистых
функций, позволяющий программно *моделировать* времена жизни Тофте–Талпина,
множества регионов, окружения времён жизни и проверку корректности против
ускользания.

Настоящий аллокатор времени выполнения со сдвигом указателя находится в
**[`core.mem.arena`](/ru/docs/stdlib/mem)** (`GenerationalArena`), а пул арен
на запрос в Weft — в
[`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview) (`ArenaPool`).
`core.security.regions` — это сопутствующая алгебраическая модель, полезная для
анализов, тестов, DSL и пользовательских инструментов верификации, которые
рассуждают о множествах регионов как о явных значениях.

### Две разные вещи, которые называют «регионами» {#two-things-that-both-get-called-regions}

| Понятие | Где находится | Что это такое |
|---|---|---|
| **Арена с поколениями времени выполнения** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Живой аллокатор со сдвигом указателя и массовой инвалидацией за O(1) за счёт увеличения поколения. Используется во время выполнения. |
| **Модель исчисления регионов** | `core.security.regions` (этот модуль) | Алгебра Тофте–Талпина как обычные типы данных времени выполнения: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` и `check_no_escape`. |

Если вы пишете обычный прикладной код и вам нужна область видимости с
аллокацией на арене, используйте аллокаторы времени выполнения из
[`core.mem.arena`](/ru/docs/stdlib/mem) или
[`arena_pool` в Weft](/ru/docs/stdlib/net/weft/overview).

Если вы создаёте статический анализатор, DSL или тестовый стенд, который
моделирует значения с типизацией по регионам и явно проверяет условия
ускользания, этот модуль предоставляет нужные структуры данных.

## Быстрый старт {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Окружение вызывающего начинается с регионов ρ и σ, затем входит во внутренний регион τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Составное значение зависит от обоих регионов — ρ и τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Безопасно внутри inner_env (τ ещё жив), но отклоняется при возврате в outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Исчисление Тофте–Талпина — краткое введение за 30 секунд {#tofte-talpin-calculus-30-second-refresher}

В исчислении регионов каждая аллокация помечается именем *региона*, а ссылки
никогда не могут переживать регион, которому принадлежит их цель. Первоначально
предложенное Тофте и Талпином (1997) для ML, классическое исчисление строится
вокруг трёх понятий:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ is deallocated here
```

1. **Времена жизни (lifetimes)** — символические имена регионов (`ρ`, `σ`, …).
2. **Множества регионов** — регионы, от которых зависит тип.
3. **Проверка ускользания** — возвращаемое значение, чей тип зависит от региона
   `ρ`, корректно только тогда, когда окружение вызывающего включает `ρ`.

`core.security.regions` представляет каждое из этих понятий в виде обычных
типов Verum. Сам Verum **не** предоставляет синтаксис `letregion` или
принудительный компиляторный проход регионов `@lifetime`; вызовы
`check_no_escape` — это явные библиотечные вызовы, выполняемые вашим кодом
анализа.

---

## API {#api}

Все четыре типа записей (`Lifetime`, `LifetimeSet`, `LifetimeEnv` и
`LifetimeType`), а также `EscapeVerdict.Escape` открывают свои поля с модификатором `public`
наряду с приведёнными ниже конструкторами и вспомогательными операциями над множествами.

### Времена жизни и множества регионов {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Абстрактный регион — именованное время жизни.
public type Lifetime is { public name: Text };

/// Создать время жизни по его имени.
public fn region(name: Text) -> Lifetime;

/// Множество регионов на базе List<Lifetime>.
/// `region_set_union` и `region_env_push` сохраняют порядок вставки и удаляют дубликаты по имени.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Окружения времён жизни — «какие регионы сейчас в области видимости» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Добавить новый регион в область видимости — моделирует вход в область видимости региона.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Значения с типизацией по временам жизни {#lifetime-typed-values}

```verum
/// Тип в паре с множеством регионов, от которых он зависит.
/// `payload` — печатаемое представление ("List<Int>", "Tree"),
/// хранится как Text, чтобы модель не зависела от анализируемой системы типов.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Проверка ускользания — шлюз корректности {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Возвращает Ok тогда и только тогда, когда каждый регион, от которого зависит тип,
/// присутствует в окружении вызывающего. Escape сообщает нарушающий регион и
/// тип, который вынес бы его за пределы области видимости.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Комбинируйте `region_env_push` с `region_set_union` (как показано в разделе [Быстрый старт](#quick-start)), чтобы моделировать вход во вложенные области видимости и выход из них, либо вычислять множество регионов произведения типов как объединение множеств регионов его компонентов.

---

## Когда использовать этот модуль напрямую? {#when-do-i-use-this-directly}

Прикладной код редко вызывает `core.security.regions` напрямую. Обоснованные
случаи прямого использования:

- **Написание инструмента анализа или верификации**, моделирующего ускользание
  регионов — вы вычисляете значения `LifetimeType` и вызываете `check_no_escape`.
- **Реализация DSL**, отслеживающего абстрактные области видимости регионов в
  пользовательском пространстве.
- **Учебная работа или формальные методы** — эксперименты с предикатами
  ускользания Тофте–Талпина на Verum.

Для повседневных скоупированных аллокаций на арене используйте
[`core.mem.arena`](/ru/docs/stdlib/mem) (`GenerationalArena`) или
[`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview) (`ArenaPool`).

---

## Связь с CBGR и аренами памяти {#relationship-to-cbgr-and-memory-arenas}

Действующие дисциплины безопасности памяти в Verum — это три уровня ссылок CBGR
плюс арены с поколениями времени выполнения, отдельно от данного алгебраического
модуля:

| Механизм | Стоимость разыменования | Гарантия |
|---|---|---|
| По умолчанию [CBGR](/ru/docs/language/cbgr) (`&T`) | проектный бюджет < 15 нс (обычно 1–2 нс) | Безопасность поколений и эпох во время выполнения для произвольных времён жизни |
| Повышенные `&checked T` | 0 нс | Отсутствие ускользания, доказанное на этапе компиляции анализом ускользания |
| Сырые `&unsafe T` | 0 нс | Безопасность под ответственность вызывающего; явный аварийный люк |
| `core.mem.arena.GenerationalArena` | Массовый сброс за O(1) | Арена со сдвигом указателя и проверкой поколений во время выполнения |
| `core.security.regions` (этот модуль) | Явный вызов | Библиотечная модель данных Тофте–Талпина; не применяется компилятором неявно |

Токены времён жизни вроде `'a` разбираются в сигнатурах функций для читаемости
или миграции, но отбрасываются компилятором и не запускают проверку регионов.
Не полагайтесь на синтаксис времён жизни или типы `core.security.regions` сами
по себе для предотвращения висячих ссылок — полагайтесь на `&T`, `&checked T` и
арены с поколениями.

---

## Аспект безопасности — почему регионы находятся в `core.security` {#security-angle-why-regions-live-in-core-security}

Скоупированные арены и анализ ускользания решают повторяющийся класс утечек
при повторном использовании памяти:

1. **Очистка в пределах области видимости.** Сброс `GenerationalArena` на запрос
   увеличивает её поколение, благодаря чему устаревшие дескрипторы не проходят
   проверку поколений вместо чтения памяти другого запроса.
2. **Явное моделирование ускользания.** Инструменты, построенные на
   `core.security.regions`, могут проверять, не перейдёт ли значение, помеченное
   регионами области видимости запроса, в более долгоживущее окружение, прежде
   чем допустить такой поток.
3. **Чёткое разделение ответственности.** Арены времени выполнения выполняют
   выделение памяти и инвалидацию; `core.security.regions` предоставляет
   абстрактный предикат ускользания наряду с
   [`core.security.labels`](/ru/docs/stdlib/security/labels).

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/regions.vr` | Алгебраическая модель Тофте–Талпина (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Связанные модули {#related-modules}

- [`core.mem.arena`](/ru/docs/stdlib/mem) — аллокатор времени выполнения
  со сдвигом указателя (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview) — пул арен
  на запрос поверх `GenerationalArena`.
- [`labels`](/ru/docs/stdlib/security/labels) — теги классификации времени
  выполнения и явные сравнения потоков, отдельный от регионов памяти механизм.
- [`language/cbgr`](/ru/docs/language/cbgr) — трёхуровневая модель безопасности
  ссылок.

## Литература {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — оригинальная статья.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — система регионов Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004).
