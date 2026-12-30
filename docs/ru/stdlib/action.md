---
sidebar_position: 25
title: "core.action — акты исполнения стороны DC в Diakrisis"
description: "Зависимостно-центричная (DC) половина дуальности AC/OC: ε-примитивы, артикуляции, акты исполнения, калибровочная канонизация, монады Клейсли, ограниченная людика и мониторинг когерентности."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем 9 подмодулям core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy и семь наборов монад: candidates, exception, nondeterm, probability, pure, quantum, writer); gauge и verify также имеют подтверждение на нативном LLVM. monads/io и monads/reader_state остаются заблокированными из-за ограничений эффектов для указателей на функции."
slug: "/ru/docs/stdlib/action"
locale: "ru"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — акты исполнения стороны DC в Diakrisis {#core-action-the-dc-side-diakrisis-enactments}

`core.action` — это **зависимостно-центричная (Dependency-Centric, DC)**
половина дуальности AC/OC в Verum. Там, где [`core.math`](./math.md)
определяет *объекты* — артикуляции, теоремы и математические структуры, —
`core.action` определяет *действия*: операционную запись о том, какие
ε-примитивы были активированы, как акты исполнения компонуются и
канонизируются с точностью до калибровки, как семейства монад Клейсли
классифицируют конкурентную когерентность и как ограниченные взаимодействия
людики разрешают ортогональность.

- **Уровень Ring:** Ring 3 (`runtime`) в `core/rings.toml`.
- **Путь монтирования:** `core.action` (подмодули `primitives`,
  `articulation`, `enactments`, `gauge`, `verify`, `effects`, `ludics`,
  `ludics_lazy` и `monads`).
- **Когда выбирать `core.action`, а когда альтернативы:** используйте
  `core.action` для операционных записей актов исполнения, калибровочной
  эквивалентности, аудита ε-примитивов, моделей законов монад Клейсли и
  элиминации сечений в людике. Для внедрения зависимостей приложения
  используйте [`core.context`](./context.md); для повседневных контейнеров и
  обработки ошибок используйте `List`, `Maybe` и `Result` в
  [`core.base`](./base.md).

Обе половины дуальности AC/OC связаны теоремой 108.T Diakrisis (дуальностью
Мориты AC/OC): каждая `Articulation` α имеет канонический синтаксический
акт самоисполнения `epsilon(α)`, и каждый `Enactment` несёт единственную
`Articulation`, извлекаемую функцией `alpha_of(e)`. Тождество единицы
`α ⊣ ε` выполняется напрямую, а тождество коединицы свидетельствуется с
точностью до калибровочной канонизации через `core.action.gauge`.

Концептуальную основу см. в разделе
[Верификация → actic-dual](../verification/actic-dual.md).

## Выбор подмодуля `core.action` {#choosing-an-action-submodule}

| Задача | С чего начать | Ключевые типы и точки входа |
|---|---|---|
| Записывать ε-примитивы, компоновать акты исполнения и проверять калибровочную когерентность | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Классифицировать коммутативность эффектов и законы монад Клейсли | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, конкретные модели `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Проверять ограниченную ортогональность и элиминацию сечений людики в стиле Жирара | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Повседневное внедрение зависимостей или обработка ошибок в приложении (не записи Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Обзор модулей {#module-overview}

| Подмодуль | Роль |
| --- | --- |
| `core.action.primitives` | Восемь ε-примитивов (`Primitive`), канонические текстовые теги и шесть классификационных предикатов |
| `core.action.articulation` | Записи `Articulation`, сырые конструкторы Actic, структурное равенство и форматирование |
| `core.action.enactments` | Композиция `Enactment` (`compose`, `enact_then`, `enact_par`), модальность активации, автопоэзис и операторы сопряжения `α ⊣ ε` |
| `core.action.gauge` | Калибровочная канонизация (`canonicalise`), проверка эквивалентности (`gauge_equivalent`) и предикаты идемпотентности |
| `core.action.verify` | Вердикты аудита (`AuditVerdict`), пакетная проверка `gauge_consistency` и потоковый `CoherenceMonitor` |
| `core.action.effects` | Протоколы монад Клейсли (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` и теоремы коммутативности |
| `core.action.ludics` | Протоколы людики в стиле Жирара (`Locus`, `Design`, `Dessein`), ограниченные проверки элиминации сечений и теоремы ортогональности |
| `core.action.ludics_lazy` | Коиндуктивный `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` и трёхзначный `OrthogonalityVerdict` |
| `core.action.monads` | Конкретные сильные монады (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) с моделями законов первого порядка |

## Быстрый старт {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Засвидетельствовать круговой переход сопряжения α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Скомпоновать примитивные акты исполнения и канонизировать подряд идущие наблюдения
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Отслеживать калибровочную когерентность по потоку актов исполнения
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Примитивы и артикуляции {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Сторона DC различает восемь ε-примитивов — семь канонических актических
примитивов Diakrisis плюс `EpsilonClassify` для задач классификации
онтологий (проверка поглощения, проверка принадлежности экземпляра и обход
таксономии). Каждый вариант имеет префикс `Epsilon` и должен
обрабатываться в исчерпывающем `match`:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` реализует `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(выводит канонический ε-тег из `primitive_as_text`) и `Debug` (выводит имя
варианта).

| Вариант | `primitive_as_text` | Предикат(ы) классификации, возвращающие `true` | Роль |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Сформулировать математическое утверждение |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Выполнить вычисление |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Зафиксировать наблюдение |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Построить доказательство |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Принять алгоритмическое решение |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Отобразить между представлениями |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Построить явное свидетельство |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Классифицировать в онтологии или таксономии |

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Канонический Юникод-тег ε (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` только для `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` для `EpsilonConstruct`, `EpsilonMath` и `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` только для `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` только для `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` только для `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` только для `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Равенство через сравнение канонических ε-тегов |

Аудит CLI `verum audit --epsilon` перечисляет все маркеры
`@enact(epsilon = ...)` с группировкой по примитиву — это аналог
`--framework-axioms` на стороне DC.

### `core.action.articulation` {#core-action-articulation}

`Articulation` — это синтаксическая проекция аксиомы фреймворка или
актического примитива во время выполнения, связывающая имя фреймворка,
ссылку (citation) и происхождение (lineage). Она реализует `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` (выводит `"<framework>:<lineage>"`) и
`Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Прямое конструирование артикуляции |
| `raw_actic_articulation` | `fn() -> Articulation` | Нейтральная актическая артикуляция (`framework: "actic.raw"`, `lineage: "actic.raw"`) для голых актов исполнения |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Сырая актическая артикуляция, чьё поле `lineage` равно `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Пополевое структурное равенство по `framework`, `citation` и `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Выводит `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` тогда и только тогда, когда `a.framework == "actic.raw"` |

## 2. Акты исполнения и сопряжение α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` определяет `Enactment`, операторы его композиции и
активации, автопоэтическое замыкание и свидетельства сопряжения `α ⊣ ε`.
`Enactment` реализует `Clone`, `PartialEq`, `Eq`, `Display` и `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Методы `Enactment` {#methods-on-enactment}

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Число записанных примитивов в `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Доступ к примитиву по нулевому индексу; при выходе за границы возвращает `Maybe.None` |
| `activation_rank` | `fn(&self) -> Int` | Текущий ранг активации |

### Конструкторы, композиция, активация и сопряжение {#constructors-composition-activation-and-adjunction}

| Элемент | Сигнатура | Семантика |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Одношаговый акт исполнения ранга `0`, несущий `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Пустой акт исполнения (`name: "id_ε"`, ранг `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Последовательная композиция (`"a ∘ b"`): конкатенирует `steps`, берёт `max` от `activation_rank` и разрешает `articulation` по правилу поглощения ниже |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Псевдоним `compose` в нотации Diakrisis |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Параллельная композиция (`"a ∥ b"`): в настоящее время делегирует шаги, ранг и артикуляцию в `compose`, сохраняя семантическое намерение параллельности в `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Увеличивает `activation_rank` на `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Псевдоним для `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Прибавляет `k` к `activation_rank`; при `k <= 0` возвращает `e.clone()` без изменений |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Псевдоним для `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Минимальный `activation_rank`, требуемый для автопоэтического замыкания |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` тогда и только тогда, когда `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Возвращает калибровочную нормальную форму `e`, если выполняется `is_autopoietic(e)`; иначе возвращает `e` без изменений |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Синтаксический акт самоисполнения `ε(α)` с пустыми `steps`, рангом `0` и `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Левый сопряжённый оператор, возвращающий `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Свидетельство единицы/коединицы: `true` тогда и только тогда, когда `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Проверяет `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Проверяет, что `e` совпадает с `epsilon(alpha_of(e))` по `activation_rank` и `articulation` |

**Поглощение артикуляций в `compose` и `enact_par`:** если любой из
операндов несёт сырую актическую артикуляцию (`is_raw_actic`), побеждает
артикулированный операнд. Если оба операнда несут равные не-сырые
артикуляции, эта артикуляция сохраняется. Если оба несут различные
не-сырые артикуляции, скомпонованный акт сбрасывается к
`raw_actic_articulation()`, чтобы обозначить несоответствие между
артикуляциями.

## 3. Каталог монад Клейсли (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Монады Клейсли и вычислительные свойства"}
В Verum **нет** алгебраических эффектов; компилятор отслеживает побочные
эффекты времени компиляции через **вычислительные свойства** (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`). `core.action.effects` — это категориальный
каталог монад Клейсли из теоремы 17.T1 и следствия 17.C2 Diakrisis,
классифицирующий семейства монад по тензорной коммутативности и
ε-координате для рассуждений `@verify(coherent)`.
:::

### Протоколы монад {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Типы и функции классификатора времени выполнения {#runtime-classifier-types-and-functions}

`EffectKind` перечисляет восемь стандартных семейств монад и реализует
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` и `Debug`. `EffectEpsilon`
классифицирует их структурный разряд ε-координаты Diakrisis (`EpsZero`,
`EpsOmega` или `EpsOmegaPlusOne`).

| Вариант `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` для пяти коммутативных семейств; `false` для `StateEffect`, `ExceptionEffect` и `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Структурный разряд ε-координаты |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Юникод-строка (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Каноническое имя с заглавной буквы для аудита и вывода JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` тогда и только тогда, когда оба `k1` и `k2` коммутативны |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` тогда и только тогда, когда каждый элемент удовлетворяет `is_commutative_effect` (пустой список возвращает `true`) |

### Доказанные теоремы классификации {#proved-classification-theorems}

Все утверждения о классификации отдельных семейств и следствие о попарной
конкурентной когерентности доказаны структурно (`proof by auto`)
относительно `is_commutative_effect` и `effect_epsilon` и помечены
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: коммутативна, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: коммутативна, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: коммутативна, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: коммутативна, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: коммутативна, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: некоммутативна, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: некоммутативна, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: некоммутативна, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (симметричный `parallel_pair_coherent` для любой коммутативной пары)

## 4. Конкретные сильные монады (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` поставляет конкретные типы данных, автономные
комбинаторы Клейсли и разрешимые модели законов первого порядка с
доказанными теоремами законов монад (`proof by auto`) для каждого
семейства из каталога, а также `Quantum<A>`.

### Справочник конкретных монад {#concrete-monad-reference}

| Подмодуль | Тип и представление | Коммутативность / ν | Автономные комбинаторы | Модель законов первого порядка и доказанные теоремы |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Да / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Да / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Когда `W` коммутативен / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Нет / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Да / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Целочисленная алгебра базисных пунктов (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Только до измерения / `ω` или `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Нет / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Да (мультимножество) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Модель кардинальности (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Нет / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Пример: протягивание состояния через `State<S, A>` {#example-threading-state-with-state}

`state_run` возвращает вычисленное значение, за которым следует итоговое
состояние. В этом примере `state_modify` увеличивает вход, а `state_bind`
передаёт обновлённое состояние в `state_get`. Вызов `value_and_state(18)`
возвращает `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Семантика заимствования, клонирования и порядка {#borrowing-cloning-and-ordering-semantics}

- `state_get` дублирует входящее значение через его реализацию `Clone`.
  Клон может нести разделяемую ссылку, уже хранящуюся в этом значении.
  Возврат ссылки на встроенное поле состояния пережил бы вызов и поэтому
  отклоняется. Если одно и то же локальное вычисление передаётся в
  `state_run` дважды, второй вызов может сообщить о возможной записи; для
  копируемого вычисления привяжите его вторую копию до первого вызова.
- `nondeterm_map(m, f)` вызывает `f` один раз на каждого кандидата и
  сохраняет их порядок. `nondeterm_bind(m, f)` конкатенирует альтернативы,
  возвращённые каждым вызовом, в том же порядке, а пустые альтернативы не
  вносят значений. Обе функции выводят тип вызываемого объекта из
  именованной функции или замыкания. Ссылка, возвращённая из входа или
  захвата, должна пережить результат, который её хранит.
- `nondeterm_strength` и `prob_strength` заимствуют свой общий вход (`&A`) и
  вызывают его реализацию `Clone` для каждой альтернативы, сохраняя порядок
  кандидатов и вероятностные веса. Если клон заимствует из источника,
  удерживайте источник живым, пока используете результат.
- `prob_bind` перемножает каждый внешний вес на вес соответствующего
  внутреннего исхода без слияния дублирующихся значений.
  `prob_bernoulli(p)` ограничивает `p` отрезком `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` передаёт более ранний вывод первым
  аргументом в `combine`, а вывод обратного вызова — вторым.

## 5. Люди́ка и ограниченная ленивая элиминация сечений {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` предоставляет двухчастный слой **людики** (семантика
доказательств Жирара на основе взаимодействия), используемый стратегией
верификации `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Поверхность протоколов (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Элемент | Сигнатура / Вид | Семантика |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Проверяет положительный бюджет и полярность локуса на дизайне |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Конъюнкция допусков элиминации сечений обоих дизайнов |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Применяет `cut_elim_admits_normal_form_at` к обоим дизайнам |
| `cut_elim_normal_form_exists` | Доказанная `theorem` | Положительный бюджет с `steps_used <= depth_budget` допускает редукцию |
| `cut_elim_commutes_with_composition` | Доказанная `theorem` | Положительные бюджеты складываются аддитивно, оставаясь допустимыми |
| `orthogonal_iff_cut_succeeds` | Доказанная `theorem` | Положительные левый и правый бюджеты влекут `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | Доказанная `theorem` | Двойственность полярности инволютивна |
| `ludics_lazy_evaluation_required` | Доказанная `theorem` | Ленивый режим cofix исключает энергичное вычисление |

### Ограниченная ленивая элиминация сечений (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Поскольку дизайны людики могут ветвиться бесконечно, `core.action.ludics_lazy`
представляет стратегии лениво через трассы наблюдений и свидетельства
продуктивности из `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` реализует `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) и
`Debug`. `OrthogonalityVerdict` реализует `Clone`, `Copy`, `PartialEq`,
`Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) и `Debug`.

| Элемент | Сигнатура | Семантика |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Сконструировать ленивый дизайн людики |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Проверяет защищённость `corec_calls` через `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Ограниченная глубина редукции по умолчанию |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Элиминация сечений с фильтром продуктивности: немедленно возвращает `DepthExceeded`, если любой дизайн непродуктивен; иначе запускает `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Отображает `Normalised` в `Orthogonal`, `NotBisimilar` в `NonOrthogonal`, а `DepthExceeded` в `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` для `Orthogonal` и `NonOrthogonal`; `false` для `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` только для `DepthBoundReached` |

Доказанные теоремы (`proof by auto`) в `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
и `productivity_gate_necessary`.

## 6. Калибровочная канонизация (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Канонизация заменяет каждую серию последовательных шагов `EpsilonObserve`
одним наблюдением и сохраняет порядок всех остальных примитивов. Пустой акт
исполнения становится единицей нулевого ранга (`name: "id_ε"`) для своей
исходной артикуляции; непустой акт сохраняет свой ранг активации и
артикуляцию с именем `name: "ε_canonical"`.

`gauge_equivalent` сравнивает ранги активации и упорядоченные
последовательности примитивов двух канонических форм. Ранг считывается
методом `activation_rank()`, длина — методом `step_count()`, а отдельный
примитив — методом `step(index)` (нумерация с нуля; выход за границы
возвращает `Maybe.None`).

| Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Привести `e` к его калибровочной нормальной форме |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` тогда и только тогда, когда у `canonicalise(a)` и `canonicalise(b)` совпадают ранг и последовательность примитивов |
| `canonical_size` | `fn(e: Enactment) -> Int` | Число шагов в `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` тогда и только тогда, когда `e` уже совпадает со своей канонической формой по рангу и последовательности шагов |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Проверка времени выполнения, что `canonicalise(canonicalise(e))` совпадает с `canonicalise(e)` |

Аудит `verum audit --round-trip` обходит круговой переход `α ⊣ ε` каждой
теоремы и сообщает о принадлежности к калибровочно-каноническим классам
эквивалентности.

## 7. Вердикты аудита и мониторинг когерентности (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` предоставляет проверку ε для одиночного акта
исполнения, пакетные отчёты о калибровочной согласованности и потоковый
`CoherenceMonitor`.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Функция | Сигнатура | Семантика |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Выводит `"consistent"`, `"too-weak"`, `"too-strong"` или `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Канонизирует `observed` и проверяет относительно `declared` (см. правила ниже) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Сравнивает каждую запись в `observed` с канонизированной первой записью через `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Делегирует в `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Создаёт пустой монитор с `representative: Maybe.None` и нулевыми счётчиками |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Первое наблюдение задаёт `representative` и возвращает `true`; последующие увеличивают `consistent` (`true`) или `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Делает снимок монитора в `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` тогда и только тогда, когда `m.divergent == 0` (тривиально `true`, когда пуст) |

**Правила, проверяемые `verify_epsilon`:**

- `Primitive.EpsilonObserve`: возвращает `AuditVerdict.TooWeak`, если хотя
  бы один шаг в канонизированном акте не является наблюдательным; иначе
  `Consistent`.
- `Primitive.EpsilonProve`: возвращает `AuditVerdict.TooStrong`, если ни
  один шаг не удовлетворяет `is_proof_producing`; иначе `Consistent`.
- `Primitive.EpsilonConstruct`: возвращает `AuditVerdict.TooStrong`, если
  канонизированный акт непуст и не содержит ни одного шага,
  удовлетворяющего `is_constructive`; иначе `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` и
  `EpsilonClassify`: возвращают `AuditVerdict.Consistent`.

Ни `ConsistencyReport`, ни `CoherenceMonitor` не агрегируют данные по
нескольким примитивам: каждый привязан к одному `epsilon`, подсчитывает
согласованные и расходящиеся акты исполнения как поля `Int` и хранит в
качестве `representative` только первый канонизированный акт.

:::tip{title="Как избежать конфликта имён с verdict_as_text"}
`core.theory_interop.coord` также определяет публичную функцию с именем
`verdict_as_text` для `TranslationVerdict`. При импорте обоих модулей в
одном файле квалифицируйте вызов (`core.action.verify.verdict_as_text`) или
импортируйте только нужный вариант.
:::

## Текущие ограничения {#current-limitations}

- **Структурная параллельная композиция:** `enact_par` сейчас объединяет
  шаги и ранг активации так же, как `compose`; отдельная калибровочная
  канонизация для перемежения или процесс-исчисления пока не реализована.
- **Конкретные носители монад:** `Quantum<A>` сейчас оборачивает
  непрозрачный `state_tag: Text` и носитель значения `A`, а не комплексные
  векторы амплитуд гильбертова пространства, вентили или примитивы
  физического измерения. `Probability<A>` моделирует только конечный
  дискретный носитель (без непрерывных распределений; для плотностей по
  опорной мере см. `core.math.giry`).
- **Модели законов монад первого порядка:** доказанные теоремы законов
  монад в `core.action.monads.*` разгружаются над разрешимыми моделями
  носителей первого порядка (`PureInt`, `ReaderAffine`, `WriterInt`,
  `StateRes`, массы в базисных пунктах, `QuantumState`, `ExcModel`,
  количества кандидатов, `IoTraceModel`), а не над экстенсиональным
  равенством функций высших порядков.
- **Ограниченная людика:** элиминация сечений и ортогональность в
  `core.action.ludics_lazy` работают над трассами наблюдений конечной
  глубины, ограниченной `depth_bound`. `DepthExceeded` / `DepthBoundReached`
  возвращается, когда хотя бы один дизайн не проходит фильтр продуктивности
  (`!lazy_design_is_productive(...)`); продуктивные трассы, согласующиеся в
  пределах `depth_bound`, возвращают `Normalised { steps_taken: depth_bound }`
  (`Orthogonal`).

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` и `writer` проходят в интерпретаторе; `io` и `reader_state` остаются непроверенными) |

## См. также {#see-also}

- [Верификация → actic-dual](../verification/actic-dual.md) — теорема дуальности AC/OC.
- [Верификация → gradual-verification](../verification/gradual-verification.md) — стратегии верификации `coherent_static`, `coherent_runtime` и `coherent`.
- [Верификация → coherence](../verification/coherence.md) — операционные гарантии когерентности.
- [Инструменты → CLI](../tooling/cli.md#audit-subcommands) — аудиторские проверки `--epsilon`, `--round-trip` и `--coherent`.
- [Stdlib → math](./math.md) — парный модуль стороны OC, к объектам которого относятся акты исполнения.
- [Stdlib → theory interop](./theory-interop.md) — мост кругового перехода `oc_dc_bridge` и координаты MSFS.
