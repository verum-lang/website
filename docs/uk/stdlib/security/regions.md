---
sidebar_position: 13
title: "regions — числення регіонів Тофте–Талпіна"
description: "Користувацький інтерфейс для аналізу числення регіонів у Verum — моделювання та міркування про значення з регіонними типами, середовища часів життя й перевірки втечі."
locale: "uk"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/uk/docs/stdlib/security/regions"
---

# `core.security.regions` — числення регіонів {#core-security-regions-region-calculus}

## Що таке цей модуль насправді? {#what-is-this-module-really}

Цей модуль НЕ є алокатором регіонів часу виконання. Це **користувацький
інтерфейс для аналізу числення регіонів у Verum** — невеликий набір типів і
функцій, які дають змогу *моделювати* часи життя, множини регіонів та
запобіжник коректності щодо втечі, що його компілятор використовує під капотом.

Справжній алокатор часу виконання (вказівник зі зсувом, арена з поколіннями)
живе у **[`core.mem.arena`](/uk/docs/stdlib/mem)**, а пул арен на запит
Weft — у [`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview). Цей
файл є формалізацією теорії регіонів, що розташована поруч із ними — щоб
аналізи, тести та користувацькі проходи верифікації могли програмно оперувати
регіонами.

### Дві речі, які обидві називають «регіонами» {#two-things-that-both-get-called-regions}

| Поняття | Де | Що це |
|---|---|---|
| **Арена з регіонним типом** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | Живий алокатор зі зсувом вказівника й масовою інвалідацією за O(1). Використовується під час виконання. |
| **Числення регіонів** | `core.security.regions` (цей файл) | Алгебра Тофте–Талпіна: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, перевірка втечі. Використовується системою типів, проходами верифікації та метапрограмуванням. |

Якщо ви пишете звичайний прикладний код і вам потрібна область видимості з
алокацією на арені, вам потрібне перше — читайте документацію
[`mem`](/uk/docs/stdlib/mem) і [Weft arena_pool](/uk/docs/stdlib/net/weft/overview).

Якщо ви створюєте розширення компілятора, статичний аналізатор або прохід
верифікації, якому потрібно міркувати про значення з регіонними типами, цей
модуль — ваш інструментарій.

## Числення Тофте–Талпіна — огляд за 30 секунд {#tofte-talpin-calculus-30-second-refresher}

Числення регіонів надає кожній алокації *ім’я* — регіон — і гарантує, що
посилання ніколи не переживуть свій регіон. Уперше запропоноване Тофте й
Талпіном (1997) для ML, воно є теоретичним підґрунтям відстеження часів життя
у Verum.

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // регіон ρ звільняється тут
```

Системі типів потрібні три поняття:

1. **Часи життя** — символічні імена для регіонів (`ρ`, `σ`, …).
2. **Множини регіонів** — регіони, від яких залежить тип.
3. **Перевірка втечі** — функція, що повертає значення з регіоном `ρ`, має
   викликатися з боку викликача, чия область видимості містить `ρ`.

Цей модуль надає вам кожне з цих понять у вигляді типів даних Verum.

---

## API {#api}

### Часи життя та множини регіонів {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Абстрактний регіон — іменований час життя.
public type Lifetime is { name: Text };

/// Створити час життя за його іменем.
public fn region(name: Text) -> Lifetime;

/// Множина регіонів — детермінований порядок робить гешування
/// та порівняння передбачуваними.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Середовища часів життя — «які регіони зараз в області видимості» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Додати новий регіон до області видимості — моделює вхід у `letregion`.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Значення з типами часів життя {#lifetime-typed-values}

```verum
/// Тип, поєднаний із множиною регіонів, від яких він залежить.
/// `payload` — придатне для друку представлення ("List<Int>", "Tree"),
/// збережене як Text, оскільки цей модуль не залежить від конкретної
/// аналізованої системи типів.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Перевірка втечі — запобіжник коректності {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Повертає Ok тоді й лише тоді, коли кожен регіон, від якого залежить тип,
/// належить середовищу викликача. Escape повідомляє проблемний регіон і
/// тип, який виніс би його за межі області видимості.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Швидкий приклад — моделювання перевірки втечі `letregion` {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// Середовище викликача містить регіони ρ і σ.
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// Значення, що повертається, залежить від регіону τ — якого НЕМАЄ
// у середовищі викликача.
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

Поєднуйте `region_env_push` із `region_set_union`, щоб моделювати вхід і вихід
з областей видимості `letregion`, множину регіонів добутку типів (об’єднання
регіонів кожного компонента) тощо.

---

## Коли використовувати це напряму? {#when-do-i-use-this-directly}

**Рідко.** Прикладний код не торкається цього модуля — ви використовуєте
регіони через мовні конструкції `letregion` / `@lifetime`, а компілятор
викликає `check_no_escape` під капотом.

Виправдані випадки прямого використання:

- **Написання проходу верифікації**, який міркує про втечу регіонів — ваш
  прохід обчислює `LifetimeType` і звертається до `check_no_escape`.
- **Реалізація DSL**, що вбудовує відстеження регіонів у користувацькі
  конструктори типів.
- **Академічна робота** — відтворення доведень коректності Тофте–Талпіна у Verum.

Для повсякденної алокації в межах області видимості на базі арени використовуйте
[`core.mem.arena`](/uk/docs/stdlib/mem) (власне алокатор зі зсувом вказівника) або
[`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview) (пул арен на запит).

---

## Зв’язок із CBGR і `@lifetime` {#relationship-to-cbgr-and-lifetime}

Verum має три взаємодоповнювальні дисципліни пам’яті:

| Дисципліна | Вартість на розіменування | Гарантія |
|---|---|---|
| Типовий [CBGR](/uk/docs/language/cbgr) (посилання з поколіннями та повноваженнями) | 1.2–1.7 нс (≤ 15 нс проєктна ціль) | Безпека посилань із поколіннями; підтримує різнорідні часи життя |
| `@lifetime('r)` + регіони (це числення) | 0 нс | Відсутність втечі на етапі компіляції; однорідні часи життя |
| Сире `&unsafe T` | 0 нс | Безпека під відповідальність викликача; аварійний люк |

Середовище виконання ніколи не бачить регіон — кодогенерація стирає числення
після виконання перевірки втечі. Регіони дають продуктивність сирих вказівників
**разом із** безпекою часу компіляції, за умови що час життя ваших даних
уміщується в одну область видимості.

На практиці шляхи обробки запитів Weft використовують регіони; довгоживучі
бізнес-об’єкти використовують CBGR. Обидва підходи взаємодіють між собою.

---

## Аспект безпеки — чому регіони живуть у `core.security` {#security-angle-why-regions-live-in-core-security}

Числення лежить в основі гарантії часу компіляції про те, що чутливі дані не
можуть витекти *через повторне використання пам’яті*:

1. **Очищення в межах області видимості.** Арена запиту Weft скидається після
   завершення запиту; числення регіонів доводить, що жодне посилання на цю арену
   не переживає запит.
2. **Ізоляція.** Посилання з регіонними типами є *непередаваними на рівні
   типів* — обробник не може передати `&'req Token` у фонове завдання.
3. **Аудит.** Кожен параметр із регіонним типом у сигнатурі функції — це
   контракт часу компіляції щодо того, якої межі пам’яті дотримується функція.

Уявляйте числення регіонів як «типізоване втілення області видимості запиту» —
арени часу виконання *реалізують* області видимості, а числення їх *описує*.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/regions.vr` | Інтерфейс числення Тофте–Талпіна |

## Пов’язані модулі {#related-modules}

- [`core.mem.arena`](/uk/docs/stdlib/mem) — алокатор часу виконання зі зсувом
  вказівника, що реалізує регіони в пам’яті.
- [`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview) — пул арен
  на запит поверх `GenerationalArena`.
- [`labels`](/uk/docs/stdlib/security/labels) — мітки класифікації часу
  виконання та явні порівняння потоків, окремі від регіонів пам’яті.
- [`language/cbgr`](/uk/docs/language/cbgr) — типова модель пам’яті, яку
  доповнюють регіони.

## Джерела {#references}

- Tofte & Talpin, «Region-based memory management» (1997) — оригінальна стаття.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, «Region-based memory management
  in Cyclone» (2002) — система регіонів Cyclone, що суттєво вплинула на дизайн Verum.
- Tofte, Birkedal, Elsman, Hallenberg, «A retrospective on region-based memory
  management» (2004) — уроки за 30 років.
