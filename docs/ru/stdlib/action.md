---
sidebar_position: 25
title: "core.action — акты исполнения стороны DC в Diakrisis"
description: "Зависимостно-центричная (DC) половина дуальности AC/OC. Артикуляции, акты исполнения, ε-примитивы, монады, людика и калибровочная канонизация."
status: regression-only
slug: "/ru/docs/stdlib/action"
locale: "ru"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — акты исполнения стороны DC в Diakrisis {#core-action-the-dc-side-diakrisis-enactments}

Модуль `core.action` — это **зависимостно-центричная (Dependency-Centric, DC)**
половина дуальности AC/OC в Verum. Там, где `core.math` предоставляет *объекты* —
артикуляции, теоремы, математические структуры, — `core.action` предоставляет
*действия*: операционную запись о том, *какой ε-примитив был активирован* для
каждой артикуляции.

Обе половины связаны теоремой 108.T Diakrisis (дуальностью Мориты AC/OC):
каждая артикуляция `α` имеет канонический акт исполнения `ε(α)`, и каждый акт
исполнения несёт единственную артикуляцию. Сопряжение α ⊣ ε реализуется в
Verum через пару операторов `epsilon` / `alpha_of`: тождество единицы
обеспечивается ядром, а тождество коединицы свидетельствуется с точностью до
калибровочной канонизации.

Концептуальное изложение см. в разделе
[Верификация → actic-dual](../verification/actic-dual.md). На этой странице
документирована фактическая поверхность стандартной библиотеки.

## 1. Восемь ε-примитивов {#1-the-eight-ε-primitives}

Сторона DC выделяет восемь ε-примитивов — семь канонических актических
примитивов Diakrisis плюс `EpsilonClassify` для классификации онтологий:

```verum
public type Primitive is
    EpsilonMath        // сформулировать математическое утверждение
  | EpsilonCompute     // выполнить вычисление
  | EpsilonObserve     // зафиксировать наблюдение
  | EpsilonProve       // построить доказательство
  | EpsilonDecide      // принять решение (алгоритмически)
  | EpsilonTranslate   // отобразить между представлениями
  | EpsilonConstruct   // построить свидетель (witness)
  | EpsilonClassify;   // отнести сущность к таксономии
```

Каждый вариант имеет префикс `Epsilon`, и всего их восемь — `EpsilonClassify`
необходимо обрабатывать наряду с семью классическими примитивами в
исчерпывающем `match`.

Каждое действие в системе поднимается *ровно к одному* примитиву. Вентиль
аудита `verum audit --epsilon` перечисляет все маркеры `@enact(epsilon = ...)`,
сгруппированные по примитивам — это DC-аналог флага `--framework-axioms`.

## 2. Четыре базовых типа {#2-the-four-core-types}

Наряду с `Primitive` выше, `core.action` определяет три основных типа данных —
`Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) и `EffectKind` (`core.action.effects`):

```verum
// Акт исполнения (Enactment) — это именованная последовательность примитивов
// с рангом активации и артикуляцией, которую она исполняет.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // напр., "lurie_htt"
    citation:  Text,                // напр., "HTT 6.2.2.7"
    lineage:   Text,
};

// Восемь эффектов, названных по семейству монад, которое каждый обозначает.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` объединяет `Articulation` (что утверждается) с упорядоченным
списком `steps: List<Primitive>` (как оно исполняется) и
`activation_rank: Int`. Калибровочная канонизация для тождества коединицы
предоставляется отдельно функцией `core.action.gauge.canonicalise`.

## 3. Протоколы монад — категориальная инфраструктура {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` предоставляет три протокола монад для каталога эффектов
Клейсли:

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

Конкретные типы данных монад и отдельные операторы находятся в
`core/action/monads/`:

| Файл | Тип | Назначение |
|------|-----|------------|
| `monads/pure.vr` | `Pure<A>` | тождественная монада `Identity(A)` (коммутативная) |
| `monads/reader.vr` | `Reader<R, A>` | пробрасывает доступное только для чтения окружение `R` через акты исполнения (коммутативная) |
| `monads/writer.vr` | `Writer<W, A>` | накапливает моноидальный вывод `W` по цепочкам актов исполнения (коммутативна, когда коммутативен `W`) |
| `monads/state.vr` | `State<S, A>` | передаёт состояние типа `S` от одного вычисления к следующему и возвращает значение типа `A` (некоммутативная) |
| `monads/probability.vr` | `Probability<A>` | взвешенные конечные дискретные распределения (коммутативна при независимом тензоре) |
| `monads/quantum.vr` | `Quantum<A>` | взвешенная по амплитудам квантовая монада эффектов |
| `monads/nondeterm.vr` | `Nondeterm<A>` | перечисляет конечные альтернативы по порядку (коммутативная) |
| `monads/exception.vr` | `Exception<E, A>` | монада досрочного завершения при ошибке `Throw(E) \| Done(A)` (некоммутативная) |
| `monads/io.vr` | `Io<A>` | отложенный эффект ввода-вывода времени выполнения (некоммутативная) |

`state_run` возвращает вычисленное значение, за которым следует итоговое состояние. В этом примере `state_modify` увеличивает входное значение, а `state_bind` передаёт обновлённое состояние в `state_get`. Вызов `value_and_state(18)` возвращает `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` дублирует входное значение через его реализацию `Clone`. Клон может нести разделяемую ссылку, уже сохранённую в этом значении. Возврат ссылки на встроенное (inline) поле состояния пережил бы вызов и поэтому отклоняется. Если одно и то же локальное вычисление передать в `state_run` дважды, второй вызов может сообщить о возможной записи. Для копируемого вычисления свяжите его вторую копию до первого вызова.

`nondeterm_map(m, f)` вызывает `f` по одному разу для каждого кандидата и
сохраняет их порядок. `nondeterm_bind(m, f)` конкатенирует альтернативы,
возвращённые каждым вызовом, в том же порядке. Пустые альтернативы не добавляют
значений. Обе функции выводят тип вызываемого объекта из именованной функции или
замыкания. Ссылка, возвращённая из входного значения или захвата, должна жить
дольше результата, который её хранит.

`nondeterm_strength` и `prob_strength` заимствуют свой общий входной аргумент и
вызывают его реализацию `Clone` для каждой альтернативы. Альтернативы сохраняют
порядок, а каждая вероятность сохраняет свой вес. Если клон содержит ссылку на
свой источник, сохраняйте источник живым на время использования результата.
`prob_bind` умножает каждый внешний вес на вес соответствующего внутреннего
исхода. `writer_bind` объединяет более ранний вывод с выводом обратного вызова
в том же порядке.

## 4. Людика — интерактивная структура доказательств {#4-ludics-interactive-proof-structure}

`core.action` предоставляет слой **людики** (интерактивной теории доказательств
Жирара), который выводит *игры* как объекты первого класса:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Два локуса и точки корекурсии, которые обходит проверка продуктивности.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Два вердикта ограниченной глубины в `core.action.ludics_lazy`:

| Вердикт | Варианты и значение |
|---------|---------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — результат `bounded_cut_elim` (глубина по умолчанию `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — результат `orthogonal`. |

Слой людики используется стратегией верификации `coherent`
([постепенная верификация](../verification/gradual-verification.md))
для распознавания двунаправленных игр α/ε.

## 5. Калибровочная канонизация — свидетель коединицы {#5-gauge-canonicalisation-the-counit-witness}

Канонизация заменяет каждую серию последовательных шагов `EpsilonObserve`
одним наблюдением и сохраняет порядок остальных примитивов. Пустой акт
исполнения становится тождеством нулевого ранга для своей исходной артикуляции.
Непустой акт исполнения сохраняет свой ранг и артикуляцию.

`gauge_equivalent` сравнивает ранги активации и упорядоченные последовательности
примитивов двух канонических форм. Ранг читается с помощью `activation_rank()`,
длина — с помощью `step_count()`, а отдельный примитив — с помощью `step(index)`.
Индексы начинаются с нуля. Индекс за пределами последовательности возвращает
`Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Вентиль аудита `verum audit --round-trip` проходит по круговому обходу α ⊣ ε
каждой теоремы и сообщает принадлежность к классу эквивалентности
калибровочной канонизации.

## 6. AuditVerdict, ConsistencyReport и CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` предоставляет слой *аудита* стороны DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Оба ограничены одним эпсилоном и оба подсчитывают, а не собирают.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // первый согласованный акт исполнения
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Ни один из этих типов не агрегирует данные по нескольким примитивам: отчёт
относится к единственному ε, указанному в собственном поле `epsilon`, а
счётчики имеют тип `Int`, а не списки подсчётов по примитивам или фреймворкам.
Списка `gauge_violations` нет — расхождение увеличивает `divergent_count`, а
сохраняемым актом исполнения является `representative` — первый согласованный
акт, с которым сравнивались все остальные.

## 7. Перекрёстные ссылки {#7-cross-references}

- [Верификация → actic-dual](../verification/actic-dual.md) —
  теорема о дуальности.
- [Верификация → gradual-verification](../verification/gradual-verification.md)
  — стратегии `coherent_static` / `coherent_runtime` / `coherent`,
  потребляющие `core.action`.
- [Инструментарий → CLI](../tooling/cli.md#audit-subcommands) — вентили
  аудита `--epsilon` и `--coherent`.
- [Верификация → coherence](../verification/coherence.md) —
  операционный слой когерентности.
- [Стандартная библиотека → math](./math.md) — парный модуль стороны AC
  (*объекты*, на которые направлены акты исполнения).
