---
sidebar_position: 13
title: "regions — числення регіонів Тофте–Талпіна"
description: "Алгебраїчні типи даних і функції перевірки втечі для моделювання регіонів Тофте–Талпіна, середовищ часів життя та множин регіонів."
status: partial
status_detail: "Кільце 5 (domain). Набір core-tests/security/regions проходить під інтерпретатором; арени з поколіннями часу виконання містяться в core.mem.arena, а паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/uk/docs/stdlib/security/regions"
---

# `core.security.regions` — числення регіонів {#core-security-regions-region-calculus}

**Кільце 5 (`domain`) — алгебраїчна модель числення регіонів Тофте–Талпіна**

## Що таке цей модуль насправді? {#what-is-this-module-really}

Цей модуль **не** є алокатором регіонів часу виконання і **не** є автоматичним
проходом компілятора. Це самостійний **алгебраїчний інструментарій** зі звичайних
типів даних Verum і чистих функцій, які дають змогу програмно *моделювати* часи
життя Тофте–Талпіна, множини регіонів, середовища часів життя та перевірку
коректності щодо втечі.

Справжній алокатор часу виконання зі зсувом вказівника живе в
**[`core.mem.arena`](/uk/docs/stdlib/mem)** (`GenerationalArena`), а пул арен
на запит у Weft — у [`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` — це супровідна алгебраїчна модель,
корисна для аналізів, тестів, DSL та власних інструментів верифікації, які
міркують про множини регіонів як про явні значення.

### Дві речі, які обидві називають «регіонами» {#two-things-that-both-get-called-regions}

| Поняття | Де | Що це |
|---|---|---|
| **Арена з поколіннями часу виконання** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Живий алокатор зі зсувом вказівника та масовою інвалідацією за O(1) через інкремент покоління. Використовується під час виконання. |
| **Модель числення регіонів** | `core.security.regions` (цей модуль) | Алгебра Тофте–Талпіна у вигляді звичайних типів даних часу виконання: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` і `check_no_escape`. |

Якщо ви пишете звичайний прикладний код і вам потрібна область видимості з
алокацією на арені, використовуйте алокатори часу виконання з
[`core.mem.arena`](/uk/docs/stdlib/mem) або
[`arena_pool` у Weft](/uk/docs/stdlib/net/weft/overview).

Якщо ви створюєте статичний аналізатор, DSL або тестовий стенд, який моделює
значення з регіонними типами та явно перевіряє умови втечі, цей модуль надає
відповідні структури даних.

## Швидкий старт {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Середовище викликача починається з регіонів ρ і σ, а потім входить у внутрішній регіон τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Складене значення залежить від обох регіонів — ρ і τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Безпечно всередині inner_env (τ ще живий), але відхиляється при поверненні до outer_env.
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

## Числення Тофте–Талпіна — огляд за 30 секунд {#tofte-talpin-calculus-30-second-refresher}

У численні регіонів кожна алокація позначається іменем *регіону*, а посилання
ніколи не можуть пережити регіон, якому належить їхня ціль. Уперше запропоноване
Тофте й Талпіном (1997) для ML, класичне числення зосереджується на трьох поняттях:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // регіон ρ звільняється тут
```

1. **Часи життя** — символічні імена для регіонів (`ρ`, `σ`, …).
2. **Множини регіонів** — регіони, від яких залежить тип.
3. **Перевірка втечі** — повернене значення, тип якого залежить від регіону `ρ`,
   є коректним лише тоді, коли середовище викликача містить `ρ`.

`core.security.regions` представляє кожне з цих понять як звичайні типи Verum.
Сама мова Verum **не** надає синтаксису `letregion` або проходу регіонів
`@lifetime`, який забезпечує компілятор; виклики `check_no_escape` — це явні
бібліотечні виклики, що їх виконує ваш код аналізу.

---

## API {#api}

Усі чотири типи записів (`Lifetime`, `LifetimeSet`, `LifetimeEnv` та
`LifetimeType`) і `EscapeVerdict.Escape` відкривають свої поля як `public`,
поряд із допоміжними функціями-конструкторами та операціями над множинами нижче.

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
public type Lifetime is { public name: Text };

/// Створити час життя за його іменем.
public fn region(name: Text) -> Lifetime;

/// Множина регіонів на основі List<Lifetime>.
/// `region_set_union` та `region_env_push` зберігають порядок вставки й прибирають дублікати за іменем.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Середовища часів життя — «які регіони зараз в області видимості» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Додати новий регіон до області видимості — моделює вхід в область видимості регіону.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Значення з типами часів життя {#lifetime-typed-values}

```verum
/// Тип, поєднаний із множиною регіонів, від яких він залежить.
/// `payload` — придатне для друку представлення ("List<Int>", "Tree"),
/// збережене як Text, щоб модель лишалася незалежною від аналізованої системи типів.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Перевірка втечі — запобіжник коректності {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Повертає Ok тоді й лише тоді, коли кожен регіон, від якого залежить тип,
/// належить середовищу викликача. Escape повідомляє проблемний регіон і
/// тип, який виніс би його за межі області видимості.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Поєднуйте `region_env_push` із `region_set_union` (як показано в розділі [Швидкий старт](#quick-start)), щоб моделювати вхід і вихід із вкладених областей видимості або обчислювати множину регіонів типу-добутку як об’єднання множин регіонів його компонентів.

---

## Коли використовувати це напряму? {#when-do-i-use-this-directly}

Прикладний код рідко викликає `core.security.regions` напряму.
Виправдані випадки прямого використання:

- **Написання інструмента аналізу або верифікації**, який моделює втечі
  регіонів — обчислюйте значення `LifetimeType` та звертайтеся до `check_no_escape`.
- **Реалізація DSL**, що відстежує абстрактні області видимості регіонів у
  користувацькому просторі.
- **Навчальна робота або робота з формальними методами** — експерименти з
  предикатами втечі Тофте–Талпіна у Verum.

Для повсякденної алокації в межах області видимості на базі арени використовуйте
[`core.mem.arena`](/uk/docs/stdlib/mem) (`GenerationalArena`) або
[`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview) (`ArenaPool`).

---

## Зв’язок із CBGR та аренами пам’яті {#relationship-to-cbgr-and-memory-arenas}

Живі дисципліни безпеки пам’яті Verum — це три рівні посилань CBGR плюс
арени з поколіннями часу виконання — окремо від цього алгебраїчного модуля:

| Механізм | Вартість на розіменування | Гарантія |
|---|---|---|
| Типовий [CBGR](/uk/docs/language/cbgr) (`&T`) | проєктний бюджет < 15 нс (зазвичай 1–2 нс) | Безпека покоління+епохи під час виконання для довільних часів життя |
| Підвищений `&checked T` | 0 нс | Відсутність втечі на етапі компіляції, доведена аналізом втечі |
| Сирий `&unsafe T` | 0 нс | Безпека під відповідальність викликача; явний аварійний вихід |
| `core.mem.arena.GenerationalArena` | O(1) масове скидання | Арена зі зсувом вказівника та перевіркою поколінь під час виконання |
| `core.security.regions` (цей модуль) | Явний виклик | Бібліотечна модель даних Тофте–Талпіна; не застосовується неявно компілятором |

Токени часу життя на кшталт `'a` розбираються парсером у сигнатурах функцій для
читабельності або міграції, але відкидаються компілятором і не запускають
перевірку регіонів. Не покладайтеся на синтаксис часів життя чи типи
`core.security.regions` для самостійного запобігання висячим посиланням —
покладайтеся на `&T`, `&checked T` та арени з поколіннями.

---

## Аспект безпеки — чому регіони живуть у `core.security` {#security-angle-why-regions-live-in-core-security}

Арени з обмеженою областю видимості та міркування про втечу вирішують повторюваний
клас витоків через повторне використання пам’яті:

1. **Очищення в межах області видимості.** Скидання `GenerationalArena` на запит
   збільшує її покоління, тож застарілі дескриптори не проходять перевірку
   поколінь замість того, щоб читати пам’ять іншого запиту.
2. **Явне моделювання втечі.** Інструменти на основі `core.security.regions`
   можуть перевірити, чи не вийде значення, позначене регіонами області запиту,
   в довгоживуче середовище, перш ніж допустити такий потік.
3. **Чітке розділення відповідальності.** Арени часу виконання здійснюють
   алокацію та інвалідацію; `core.security.regions` надає абстрактний предикат
   втечі поруч із [`core.security.labels`](/uk/docs/stdlib/security/labels).

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/regions.vr` | Алгебраїчна модель Тофте–Талпіна (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Пов’язані модулі {#related-modules}

- [`core.mem.arena`](/uk/docs/stdlib/mem) — алокатор часу виконання зі зсувом
  вказівника (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/uk/docs/stdlib/net/weft/overview) — пул арен
  на запит поверх `GenerationalArena`.
- [`labels`](/uk/docs/stdlib/security/labels) — мітки класифікації часу
  виконання та явні порівняння потоків, окремі від регіонів пам’яті.
- [`language/cbgr`](/uk/docs/language/cbgr) — трирівнева модель безпеки посилань.

## Джерела {#references}

- Tofte & Talpin, «Region-based memory management» (1997) — оригінальна стаття.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, «Region-based memory management
  in Cyclone» (2002) — система регіонів Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, «A retrospective on region-based memory
  management» (2004).
