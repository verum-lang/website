---
sidebar_position: 13
title: "regions — исчисление регионов Тофте–Талпина"
description: "Пользовательский интерфейс анализа исчисления регионов в Verum — моделирование и рассуждение о значениях с типизацией по регионам, окружениях времён жизни и проверках ускользания."
locale: "ru"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/ru/docs/stdlib/security/regions"
---

# `core.security.regions` — исчисление регионов {#core-security-regions-region-calculus}

## Что представляет собой этот модуль на самом деле? {#what-is-this-module-really}

Этот модуль НЕ является аллокатором регионов времени выполнения. Это
**пользовательский интерфейс анализа исчисления регионов в Verum** — небольшой
набор типов и функций, позволяющий *моделировать* времена жизни, множества
регионов и проверку корректности против ускользания, которую компилятор
использует «под капотом».

Настоящий аллокатор времени выполнения (указатель со сдвигом, арена с
поколениями) находится в **[`core.mem.arena`](/ru/docs/stdlib/mem)**, а пул
арен на запрос в Weft — в
[`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview). Данный файл
представляет собой формализацию теории регионов рядом с ними — чтобы анализы,
тесты и пользовательские проходы верификации могли программно оперировать
регионами.

### Две разные вещи, которые называют «регионами» {#two-things-that-both-get-called-regions}

| Понятие | Где находится | Что это такое |
|---|---|---|
| **Арена с типизацией по регионам** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | Живой аллокатор со сдвигом указателя и массовой инвалидацией за $O(1)$. Используется во время выполнения. |
| **Исчисление регионов** | `core.security.regions` (этот файл) | Алгебра Тофте–Талпина: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, проверка ускользания. Используется системой типов, проходами верификации и метапрограммированием. |

Если вы пишете обычный прикладной код и вам нужна область видимости с
аллокацией на арене, вам нужен первый вариант — обратитесь к документации
[`mem`](/ru/docs/stdlib/mem) и [arena_pool в Weft](/ru/docs/stdlib/net/weft/overview).

Если вы создаёте расширение компилятора, статический анализатор или проход
верификации, которому нужно рассуждать о значениях с типизацией по регионам,
этот модуль — ваш инструмент.

## Исчисление Тофте–Талпина — краткое введение за 30 секунд {#tofte-talpin-calculus-30-second-refresher}

Исчисление регионов присваивает каждой аллокации *имя* — регион — и
гарантирует, что ссылки никогда не переживают свой регион. Первоначально
предложенное Тофте и Талпином (1997) для ML, оно служит теоретической основой
отслеживания времён жизни в Verum.

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // здесь регион ρ освобождается
```

Системе типов нужны три понятия:

1. **Времена жизни (lifetimes)** — символические имена регионов (`ρ`, `σ`, …).
2. **Множества регионов** — регионы, от которых зависит тип.
3. **Проверка ускользания** — функция, возвращающая значение с регионом
   `ρ`, должна вызываться из контекста, область видимости которого включает `ρ`.

Этот модуль предоставляет каждое из них в виде типов данных Verum.

---

## API {#api}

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
public type Lifetime is { name: Text };

/// Создать время жизни по его имени.
public fn region(name: Text) -> Lifetime;

/// Множество регионов — детерминированный порядок делает хеширование
/// и сравнение предсказуемыми.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Окружения времён жизни — «какие регионы сейчас в области видимости» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Добавить новый регион в область видимости — моделирует вход в `letregion`.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Значения с типизацией по временам жизни {#lifetime-typed-values}

```verum
/// Тип в паре с множеством регионов, от которых он зависит.
/// `payload` — печатаемое представление ("List<Int>", "Tree"),
/// хранится как Text, так как модуль не привязан к конкретной
/// анализируемой системе типов.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Проверка ускользания — шлюз корректности {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Возвращает Ok тогда и только тогда, когда каждый регион, от которого зависит тип,
/// присутствует в окружении вызывающего. Escape сообщает нарушающий регион и
/// тип, который вынес бы его за пределы области видимости.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Быстрый пример — моделирование проверки ускользания для `letregion` {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// Окружение вызывающего содержит регионы ρ и σ.
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// Возвращаемое значение зависит от региона τ, которого НЕТ
// в окружении вызывающего.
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

Комбинируйте `region_env_push` и `region_set_union`, чтобы моделировать вход
и выход из областей видимости `letregion`, множество регионов произведения
типов (объединение регионов каждого компонента) и т. д.

---

## Когда использовать этот модуль напрямую? {#when-do-i-use-this-directly}

**Редко.** Прикладной код не обращается к этому модулю — вы используете
регионы через языковые конструкции `letregion` / `@lifetime`, а компилятор
вызывает `check_no_escape` «под капотом».

Обоснованные случаи прямого использования:

- **Написание прохода верификации**, анализирующего ускользание регионов —
  ваш проход вычисляет значения `LifetimeType` и опрашивает `check_no_escape`.
- **Реализация DSL**, встраивающего отслеживание регионов в пользовательские
  конструкторы типов.
- **Академическая работа** — воспроизведение доказательств корректности
  Тофте–Талпина на Verum.

Для повседневных скоупированных аллокаций на арене используйте
[`core.mem.arena`](/ru/docs/stdlib/mem) (настоящий аллокатор со сдвигом
указателя) или [`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview)
(пул арен на запрос).

---

## Связь с CBGR и `@lifetime` {#relationship-to-cbgr-and-lifetime}

В Verum есть три взаимодополняющие дисциплины работы с памятью:

| Дисциплина | Стоимость разыменования | Гарантия |
|---|---|---|
| По умолчанию [CBGR](/ru/docs/language/cbgr) (ссылки с поколениями и возможностями) | 1.2–1.7 ns (целевой порог ≤ 15 ns) | Безопасность ссылок с поколениями; поддерживает разнородные времена жизни |
| `@lifetime('r)` + регионы (это исчисление) | 0 ns | Статическое отсутствие ускользания во время компиляции; однородные времена жизни |
| Сырые `&unsafe T` | 0 ns | Безопасность под ответственность вызывающего; аварийный люк |

Среда выполнения никогда не видит регион — кодогенерация стирает исчисление
после выполнения проверки ускользания. Регионы дают производительность сырых
указателей **в сочетании** с безопасностью времени компиляции при условии,
что время жизни ваших данных укладывается в одну область видимости.

На практике обработчики запросов в Weft используют регионы; долгоживущие
бизнес-объекты используют CBGR. Оба механизма взаимодействуют друг с другом.

---

## Аспект безопасности — почему регионы находятся в `core.security` {#security-angle-why-regions-live-in-core-security}

Это исчисление лежит в основе гарантии времени компиляции о том, что
чувствительные данные не могут утечь *через повторное использование памяти*:

1. **Очистка в пределах области видимости.** Арена запроса в Weft сбрасывается
   при завершении запроса; исчисление регионов доказывает, что ни одна ссылка
   на эту арену не переживает сам запрос.
2. **Изоляция.** Ссылки с типизацией по регионам *непередаваемы на уровне
   типов* — обработчик не может передать `&'req Token` фоновой задаче.
3. **Аудит.** Каждый параметр с типизацией по региону в сигнатуре функции —
   это контракт времени компиляции относительно границы памяти, которую
   соблюдает функция.

Думайте об исчислении регионов как о «типизированном проявлении области
видимости запроса» — арены времени выполнения *реализуют* области видимости,
а исчисление *описывает* их.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/regions.vr` | Интерфейс исчисления Тофте–Талпина |

## Связанные модули {#related-modules}

- [`core.mem.arena`](/ru/docs/stdlib/mem) — аллокатор времени выполнения
  со сдвигом указателя, реализующий регионы в памяти.
- [`core.net.weft.arena_pool`](/ru/docs/stdlib/net/weft/overview) — пул арен
  на запрос поверх `GenerationalArena`.
- [`labels`](/ru/docs/stdlib/security/labels) — теги классификации времени
  выполнения и явные сравнения потоков, отдельный от регионов памяти механизм.
- [`language/cbgr`](/ru/docs/language/cbgr) — модель памяти по умолчанию,
  которую дополняют регионы.

## Литература {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — оригинальная статья.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — система регионов Cyclone, оказавшая сильное влияние на дизайн Verum.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004) — уроки 30 лет развития.
