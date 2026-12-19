---
sidebar_position: 25
title: "core.action — акты исполнения стороны DC в Diakrisis"
description: "Зависимостно-центричная (DC) половина дуальности AC/OC. Артикуляции, акты исполнения, ε-примитивы, монады, людика и калибровочная канонизация."
status: regression-only
slug: "/ru/docs/stdlib/action"
locale: "ru"
canonicalId: "stdlib/action"
canonicalSha256: "373cfe1cb9ba41ed"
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

## 1. Семь ε-примитивов {#1-the-seven-ε-primitives}

Сторона DC выделяет семь канонических ε-примитивов — операционных глаголов,
через которые может быть активирована артикуляция:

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

Каждый вариант имеет префикс `Epsilon`, и всего их ВОСЕМЬ —
`EpsilonClassify` легко упустить при написании исчерпывающего `match`.

Каждое действие в системе поднимается *ровно к одному* примитиву. Вентиль
аудита `verum audit --epsilon` перечисляет все маркеры `@enact(epsilon = ...)`,
сгруппированные по примитивам — это DC-аналог флага `--framework-axioms`.

## 2. Четыре базовых типа {#2-the-four-core-types}

```verum
// Акт исполнения (Enactment) — это ИМЕНОВАННАЯ ПОСЛЕДОВАТЕЛЬНОСТЬ примитивов
// с рангом активации и разряжаемой ею артикуляцией, а не одиночный примитив
// с сертификатом.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

// Третье поле называется `lineage`, а не `payload`.
public type Articulation is {
    framework: Text,                // напр., "lurie_htt"
    citation:  Text,                // напр., "HTT 6.2.2.7"
    lineage:   Text,
};

// Восемь эффектов, названных по МОНАДЕ, которую каждый из них обозначает.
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

`Enactment` связывает `Articulation` (что утверждается) с `Primitive` (как
оно активируется), а также с необязательным сертификатом верификации и
свидетелем класса эквивалентности калибровочной канонизации для тождества
коединицы.

## 3. Протоколы монад — категориальная инфраструктура {#3-monad-protocols-the-categorical-infrastructure}

`core.action` предоставляет небольшой набор протоколов монад, используемых
ε-примитивами для композиции:

```verum
public type Monad is protocol {
    type T<A>;
    fn pure<A>(x: A) -> Self.T<A>;
    fn bind<A, B>(m: Self.T<A>, f: fn(A) -> Self.T<B>) -> Self.T<B>;
};

public type StrongMonad is protocol extends Monad {
    fn strength<A, B>(a: A, m: Self.T<B>) -> Self.T<(A, B)>;
};

public type Commutative is protocol {};
```

А также по одной монаде на примитив в `core/action/monads/`:

| Файл | Монада | Назначение |
|------|--------|------------|
| `monads/state.vr` | `State<S, A>` | передаёт состояние типа `S` от одного вычисления к следующему и возвращает значение типа `A` |
| `monads/writer.vr` | `WriterM<W>` | накапливает журнал по цепочкам актов исполнения |
| `monads/reader.vr` | `ReaderM<R>` | пробрасывает окружение через акты исполнения |
| `monads/nondeterm.vr` | `Nondeterm<A>` | перечисляет конечные альтернативы по порядку |
| `monads/io.vr` | `IoM` | эффект ввода-вывода времени выполнения |
| `monads/either.vr` | `EitherM<E>` | монада обработки ошибок |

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
public type Locus is protocol { ... };
public type Design is protocol { ... };
public type Dessein is protocol {};

// Два локуса и точки корекурсии, которые обходит проверка продуктивности.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Три сопутствующих вердикта:

| Вердикт | Значение |
|---------|----------|
| `CutElimVerdict` | завершается ли устранение сечений на этом дизайне? |
| `OrthogonalityVerdict` | ортогонален ли дизайн своему двойственному? |
| `AuditVerdict` | соблюдает ли дизайн инвариант аудита? |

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

## 6. ConsistencyReport и CoherenceMonitor {#6-consistencyreport-coherencemonitor}

Ещё два типа данных предоставляют поверхность *аудита* стороны DC:

```verum
// Оба ограничены ОДНИМ эпсилоном и оба подсчитывают, а не собирают.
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

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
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
