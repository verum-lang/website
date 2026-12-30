---
sidebar_position: 6
title: logic
description: "Модальная логика (Крипке), линейная логика и логика разделения — метатеория сессионных типов, возможностей (capabilities), аффинных модификаторов и рассуждений о форме кучи."
status: partial
status_detail: "Набор core-tests/logic/linear стабилен в интерпретаторе; наборы core-tests/logic/kripke и core-tests/logic/separation имеют частичное покрытие в интерпретаторе; нативный паритет AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/ru/docs/stdlib/logic"
---

# `core.logic` — модальная, линейная и логика разделения {#core-logic-modal-and-linear-logic}

Алгебры термов для трёх логических систем, используемых в качестве метатеории Verum:

- **Модальная логика Крипке** (`kripke.vr`) — миры, достижимость,
  модальности `□ / ◇`. Применяется для рассуждений о свойствах, зависящих от
  состояния, а также верификатором безопасности и возможностей (capabilities).
- **Линейная логика** (`linear.vr`) — мультипликативные / аддитивные /
  экспоненциальные связки. Применяется в анализе линейности, сессионных
  типах и аффинных / линейных модификаторах.
- **Логика разделения** (`separation.vr`) — высказывания о форме кучи,
  разделяющая конъюнкция, тройки Хоара и уровни возможностей кучи для
  верификации с состоянием.

Большинству прикладного кода никогда не требуется импортировать этот модуль напрямую.
Модули существуют для того, чтобы *спецификации*, на которые опирается компилятор Verum,
сами были выражены на Verum, могли доказываться компилятором и были доступны для
пользовательского кода с интенсивным использованием доказательств, которому нужно рассуждать об этих системах.

| Файл            | Содержимое                                                                                                                     |
|-----------------|--------------------------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, предикаты фреймов, утилиты графового представления |
| `linear.vr`     | `LinForm`, умные конструкторы, структурные предикаты, нормализатор NNF, структурные утилиты                                    |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, умные конструкторы, предикаты классификации                                      |

### Выбор подмодуля логики {#choosing-a-logic}

| Подмодуль | Связки / Основные объекты | Основное применение в Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Свойства, зависящие от состояния, достижимость полномочий, аксиомы модальных фреймов |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, линейное отрицание) | Потребление ресурсов, рассуждения для `affine`/`linear`, сессионные типы |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Непересекающиеся фрагменты кучи, владение указателями, верификация с состоянием |

## Быстрый старт {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Семантика Крипке — `kripke.vr` {#kripke-semantics-kripke-vr}

### Фреймы {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Умные конструкторы
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Фрейм Крипке** — это множество миров плюс бинарное отношение достижимости.
`World`, `KripkeEdge` и `KripkeFrame` реализуют `Clone`.
Модальные формулы вычисляются **в конкретном мире**. Модуль также предоставляет
вспомогательные функции преобразования в графовое представление
(`kripke_edge_to_graph`, `kripke_edges_as_graph` и `kripke_out_edges`), которые
проецируют рёбра Крипке в `core.collections.graph.Edge<World, ()>`.

### Оценки {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Используйте `world_fact`, чтобы назначить истинностное значение атому в конкретном мире.
Отсутствующий факт вычисляется как `false`.

### Формулы {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // пропозициональный атом p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — необходимо
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — возможно

// Умные конструкторы — оборачивают дочерние элементы в Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Вычисление {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` истинно в мире `w` тогда и только тогда, когда φ истинно в **каждом** мире, достижимом из `w`.
- `◇φ` истинно в мире `w` тогда и только тогда, когда φ истинно **хотя бы в одном** мире, достижимом из `w`.

### Классы фреймов {#frame-classes}

| Класс | Аксиома        | Ограничение на достижимость                           |
|-------|----------------|-------------------------------------------------------|
| K     | (нет)          | Без ограничений — базовая модальная логика.           |
| D     | □p → ◇p        | Сериальность — каждый мир видит хотя бы один мир.     |
| T     | □p → p         | Рефлексивность — каждый мир видит сам себя.           |
| B     | p → □◇p        | Симметричность.                                       |
| 4     | □p → □□p       | Транзитивность. S4 = T + 4.                           |
| 5     | ◇p → □◇p       | Евклидовость.                                         |
| S5    | (T + B + 4)    | Отношение эквивалентности — универсальное.            |

Верификатор возможностей (capabilities) Verum использует **S4** для рассуждений о
монотонно растущем свидетельстве.

### Пример {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Линейная логика — `linear.vr` {#linear-logic-linear-vr}

### Связки {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // пропозициональный атом
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — мультипликативная конъюнкция («MTensor» во избежание конфликта с `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — мультипликативная дизъюнкция
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — аддитивная конъюнкция («выбрать одно»)
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — аддитивная дизъюнкция («одно из»)
    | OfCourse { inner: Heap<LinForm> }                                // !A      — экспоненциал (многократное использование)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — двойственный экспоненциал
    | One                                                               // 1       — мультипликативная единица
    | Bottom                                                            // ⊥       — единица для ⅋
    | Top                                                               // ⊤       — единица для &
    | Zero                                                              // 0       — единица для ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — инволютивное отрицание
```

---

## Умные конструкторы {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Производная связка: A ⊸ B := A^⊥ ⅋ B (линейная импликация)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Предикаты {#predicates}

```verum
// Истинно т. и т. к., когда f — это OfCourse (!A), WhyNot (?A) или Top (⊤) —
// допускает и ослабление, и сокращение в классической линейной логике.
public fn is_unrestricted(f: LinForm) -> Bool;

// Делегирует в is_unrestricted(f); классифицирует те же три формы.
public fn is_weakenable(f: LinForm) -> Bool;
```

По умолчанию высказывание **линейно** (должно быть использовано ровно один раз).
В `core.logic.linear` обе функции `is_unrestricted` и `is_weakenable` возвращают
`true` для одних и тех же трёх форм:
- `!A` (`OfCourse`) — экспоненциальная модальность, допускающая ослабление и сокращение.
- `?A` (`WhyNot`) — двойственная экспоненциальная модальность, допускающая ослабление и сокращение.
- `⊤` (`Top`) — аддитивная истина, поглощающая любой окружающий контекст.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), голые атомы и все остальные связки
возвращают `false`.

---

## Двойственности де Моргана {#de-morgan-dualities}

Линейная логика обладает совершенной двойственностью через `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Нормализатор КНФ-отрицания (NNF) + структурные утилиты {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` переписывает любую формулу в **нормальную форму отрицания (NNF)** —
  каждый конструктор `Dual` оборачивает только `Atom`, а любая другая
  связка встречается лишь с положительными (не двойственными) аргументами. Функция
  применяет приведённые выше переписывания де Моргана и инволютивности.
  Идемпотентна: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` — предикат постусловия.
- `lin_eq` — **структурное** равенство на дереве конструкторов
  (у `LinForm` нет связывателей). Для семантической эквивалентности сначала
  нормализуйте обе стороны с помощью `lin_to_nnf`.
- `lin_size` подсчитывает нелистовые связки (каждая бинарная связка
  даёт 1; каждая унарная модальность даёт 1; атомы / единицы дают 0).
  Используется как метрика завершения при поиске доказательства.
- `lin_atom_count` — количество листьев `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g равно lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Общезначимость во фрейме + предикаты соответствия аксиомам (Крипке) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // аксиома D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // аксиома T
public fn is_transitive(f: KripkeFrame) -> Bool;   // аксиома 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // аксиома B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // аксиома 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` и `semantically_equivalent` заимствуют формулу и
модель (`&KripkeFrame`, `&Valuation`, `&ModalForm`), поэтому одну и ту же
формулу можно проверять в разных мирах и сравнивать с другими формулами.
Структурное равенство (`PartialEq` / `Eq` для `ModalForm`) сравнивает операторы,
атомы и упорядоченных потомков. Семантическая эквивалентность проверяет
истинностные значения в каждом мире переданной модели.

`valid_in_frame` поднимает по-мировое `evaluate` до суждения уровня фрейма
«выполняется в каждом мире». Предикаты свойств фрейма (`is_serial`,
`is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean` и `is_s5`)
принимают `KripkeFrame` по значению и соответствуют модальным аксиомам из
таблицы выше — проверка `is_s5(f)` (рефлексивность, транзитивность и
симметричность) выделяет модель S5.

---

## Логика разделения — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` предоставляет пропозициональную поверхность для
рассуждений о форме кучи: пустая куча (`emp`), одиночная ячейка (`addr ↦ value`),
разделяющая конъюнкция (`P ∗ Q`), стабильная на куче конъюнкция (`P ∧ Q`),
чистые высказывания, именованные предикаты, тройки Хоара и уровни возможностей
кучи.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` возвращает `true` для `Read`, `Write` и `Own` и `false` для
  `NoCap`. `can_write` возвращает `true` только для `Write` и `Own`.
- `is_pure` возвращает `true` для `HeapPredicate.Pure` и рекурсивно для
  `HeapPredicate.And`, когда оба конъюнкта чистые.
- `linear_to_separation` в настоящее время является заглушкой, которая всегда
  возвращает `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Связь с системой типов Verum {#connection-to-verum-s-type-system}

- **Аффинные типы** (`type affine T is …`) соответствуют высказываниям
  без модальностей `!`/`?`, но с ослаблением (допускают отбрасывание).
- **Линейные типы** (`type linear T is …`) соответствуют строго линейным
  высказываниям (ровно один раз).
- **Сессионные типы** кодируются как высказывания линейной логики — `Send`
  становится `!`, `Recv` становится `?`, `Offer` становится `&`, `Select`
  становится `⊕`.
- **Возможности контекста** (`Database with [Read]`) используют порядок подмножеств,
  индуцируемый связкой `&` линейной логики.

---

## Пример {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Ресурс, который можно либо прочитать, либо записать, но только один раз.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Эквивалентно записи на Verum:
    //   Database with [Read] & Database with [Write]

    // Двойственный тип: ReadDB^⊥ ⊕ WriteDB^⊥
    // («обещание обслужить либо запрос на чтение, либо на запись»)
    let _req = lin_dual(read_or_write);
}
```

---

## См. также {#see-also}

- **[concurrency → сессионные типы](/ru/docs/stdlib/concurrency#session-types-session-vr)** — интерпретация канальных протоколов в терминах линейной логики.
- **[Язык → типы → аффинные](/ru/docs/language/types#affine-types)** — пользовательские модификаторы `affine` / `linear`.
