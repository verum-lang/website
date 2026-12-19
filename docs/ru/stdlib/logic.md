---
sidebar_position: 6
title: logic
description: "Модальная логика (Крипке) и линейная логика — метатеория сессионных типов, возможностей (capabilities) и аффинных модификаторов."
status: regression-only
locale: "ru"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/ru/docs/stdlib/logic"
---

# `core.logic` — модальная и линейная логика {#core-logic-modal-and-linear-logic}

Алгебры термов для двух логических систем, используемых в качестве метатеории Verum:

- **Модальная логика Крипке** (`kripke.vr`) — миры, достижимость,
  модальности `□ / ◇`. Применяется для рассуждений о свойствах, зависящих от
  состояния, а также верификатором безопасности и возможностей (capabilities).
- **Линейная логика** (`linear.vr`) — мультипликативные / аддитивные /
  экспоненциальные связки. Применяется в анализе линейности, сессионных
  типах и аффинных / линейных модификаторах.

Большинству прикладного кода никогда не требуется импортировать этот модуль напрямую.
Модули существуют для того, чтобы *спецификации*, на которые опирается компилятор Verum,
сами были выражены на Verum, могли доказываться компилятором и были доступны для
пользовательского кода с интенсивным использованием доказательств, которому нужно рассуждать об этих системах.

| Файл        | Содержимое                                                          |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate` |
| `linear.vr` | `LinForm` + умные конструкторы + двойственности + предикаты         |

---

## Семантика Крипке — `kripke.vr` {#kripke-semantics-kripke-vr}

### Фреймы {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// Умные конструкторы
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Фрейм Крипке** — это множество миров плюс бинарное отношение достижимости.
Модальные формулы вычисляются **в конкретном мире**.

### Оценки {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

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
    | Atom    { name: Text }                               // пропозициональный атом p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — необходимо
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — возможно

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

| Класс | Аксиома        | Ограничение на достижимость              |
|-------|----------------|------------------------------------------|
| K     | (нет)          | Без ограничений — базовая модальная логика. |
| T     | □p → p         | Рефлексивность — каждый мир видит сам себя. |
| B     | p → □◇p        | Симметричность.                          |
| 4     | □p → □□p       | Транзитивность. S4 = T + 4.              |
| 5     | ◇p → □◇p       | Евклидовость.                            |
| S5    | (T + B + 4)    | Отношение эквивалентности — универсальное. |

Верификатор возможностей (capabilities) Verum использует **S4** для рассуждений о
монотонно растущем свидетельстве.

### Пример {#example}

```verum
mount core.logic.kripke.{world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate};

let source = world("w0");
let target = world("w1");
let model = frame([source.clone(), target.clone()], [edge(source.clone(), target.clone())]);
let v = valuation([world_fact(&target, "p", true)]);
let atom = modal_atom("p");
let necessary = modal_box(modal_atom("p"));

assert(evaluate(&necessary, &model, &v, &source));
assert(!evaluate(&atom, &model, &v, &source));
assert(evaluate(&atom, &model, &v, &target));
```

---

## Линейная логика — `linear.vr` {#linear-logic-linear-vr}

### Связки {#connectives}

```verum
type LinForm is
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
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// Производная связка
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  (линейная импликация)
```

---

## Предикаты {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // истинно т. и т. к., когда f имеет вид !A — можно свободно дублировать

public fn is_weakenable(f: LinForm) -> Bool;
    // истинно т. и т. к., когда f имеет вид !A — можно свободно отбрасывать
```

По умолчанию высказывание **линейно** (должно быть использовано ровно один раз).
Модальности `!` / `?` ослабляют это требование:
- `!A` всегда допускает повторное использование и отбрасывание.
- `?A` — двойственная модальность, сторона «обещания».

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
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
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

Каждый вызов заимствует формулу и модель, поэтому одну и ту же формулу можно проверять
в разных мирах и сравнивать с другими формулами. Структурное равенство сравнивает
операторы, атомы и упорядоченных потомков. Семантическая эквивалентность проверяет
истинностные значения в каждом мире переданной модели.

`valid_in_frame` поднимает по-мировое `evaluate` до суждения уровня фрейма
«выполняется в каждом мире». Пять предикатов свойств фрейма соответствуют
модальным аксиомам из таблицы выше — проверка `is_reflexive(f) && is_transitive(f) && is_symmetric(f)`
служит мостом от `evaluate` к утверждению «этот фрейм является моделью S5».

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
// Ресурс, который можно либо прочитать, либо записать, но только один раз.
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Эквивалентно записи на Verum:
//   Database with [Read] & Database with [Write]

// Двойственный тип:
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — «обещание обслужить либо запрос на чтение, либо на запись»
```

---

## См. также {#see-also}

- **[concurrency → сессионные типы](/ru/docs/stdlib/concurrency#session-types-session-vr)** — интерпретация канальных протоколов в терминах линейной логики.
- **[Язык → типы → аффинные](/ru/docs/language/types#affine-types)** — пользовательские модификаторы `affine` / `linear`.
