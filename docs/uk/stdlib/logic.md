---
sidebar_position: 6
title: logic
description: "Модальна логіка (Кріпке) та лінійна логіка — метатеорія, що стоїть за сесійними типами, повноваженнями й афінними модифікаторами."
status: regression-only
locale: "uk"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/uk/docs/stdlib/logic"
---

# `core.logic` — Модальна та лінійна логіка {#core-logic-modal-and-linear-logic}

Алгебри термів для двох логічних систем, що використовуються як метатеорія Verum:

- **Модальна логіка Кріпке** (`kripke.vr`) — світи, досяжність,
  модальності `□ / ◇`. Використовується для міркувань про властивості,
  що залежать від стану, а також верифікатором безпеки та повноважень.
- **Лінійна логіка** (`linear.vr`) — мультиплікативні / адитивні /
  експоненційні зв'язки. Використовується для аналізів лінійності, сесійних
  типів та афінних / лінійних модифікаторів.

Більшість користувацького коду ніколи не імпортує цей модуль напряму. Модулі існують
для того, щоб *специфікації*, на які спирається компілятор Verum, самі були
виражені на Verum, доводилися компілятором і були доступні для
користувацького коду з інтенсивним використанням доведень, який потребує міркувань про ці системи.

| Файл        | Вміст                                                               |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate` |
| `linear.vr` | `LinForm` + розумні конструктори + двоїстості + предикати           |

---

## Семантика Кріпке — `kripke.vr` {#kripke-semantics-kripke-vr}

### Фрейми {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// Розумні конструктори
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Фрейм Кріпке** — це множина світів разом із бінарним відношенням
досяжності. Модальні формули обчислюються **у конкретному світі**.

### Оцінки {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Використовуйте `world_fact`, щоб призначити істиннісне значення атому в конкретному світі.
Відсутній факт обчислюється як `false`.

### Формули {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { name: Text }                               // пропозиційний атом p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — необхідно
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — можливо

// Розумні конструктори — обгортають дочірні вузли в Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Обчислення {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` істинна в `w` тоді й лише тоді, коли φ істинна в **кожному** світі, досяжному з
  `w`.
- `◇φ` істинна в `w` тоді й лише тоді, коли φ істинна в **деякому** світі, досяжному з
  `w`.

### Класи фреймів {#frame-classes}

| Клас  | Аксіома        | Обмеження досяжності                     |
|-------|----------------|------------------------------------------|
| K     | (немає)        | Без обмежень — базова модальна логіка.   |
| T     | □p → p         | Рефлексивний — кожен світ бачить сам себе. |
| B     | p → □◇p        | Симетричний.                             |
| 4     | □p → □□p       | Транзитивний. S4 = T + 4.                |
| 5     | ◇p → □◇p       | Евклідовий.                              |
| S5    | (T + B + 4)    | Відношення еквівалентності — універсальний. |

Верифікатор повноважень Verum використовує **S4** для міркувань про
монотонно зростальні свідчення.

### Приклад {#example}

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

## Лінійна логіка — `linear.vr` {#linear-logic-linear-vr}

### Зв'язки {#connectives}

```verum
type LinForm is
    | Atom     { name: Text }                                          // пропозиційний атом
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — мультиплікативна кон'юнкція («MTensor», щоб уникнути колізії з `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — мультиплікативна диз'юнкція
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — адитивна кон'юнкція («вибрати одне»)
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — адитивна диз'юнкція («одне з»)
    | OfCourse { inner: Heap<LinForm> }                                // !A      — експоненціал (багаторазове використання)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — двоїстий експоненціал
    | One                                                               // 1       — мультиплікативна одиниця
    | Bottom                                                            // ⊥       — одиниця для ⅋
    | Top                                                               // ⊤       — одиниця для &
    | Zero                                                              // 0       — одиниця для ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — інволютивне заперечення
```

---

## Розумні конструктори {#smart-constructors}

```verum
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// Похідна зв'язка
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  (лінійна імплікація)
```

---

## Предикати {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // true тоді й лише тоді, коли f має форму !A — може вільно дублюватися

public fn is_weakenable(f: LinForm) -> Bool;
    // true тоді й лише тоді, коли f має форму !A — може вільно відкидатися
```

Пропозиція є **лінійною** за замовчуванням (має використовуватися рівно один раз).
Модальності `!` / `?` послаблюють цю вимогу:
- `!A` завжди можна повторно використовувати та відкидати.
- `?A` є двоїстою — стороною «обіцянки».

---

## Двоїстості де Моргана {#de-morgan-dualities}

Лінійна логіка має досконалу двоїстість через `(·)^⊥`:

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

## Нормалізатор до NNF + структурні утиліти {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` переписує кожну формулу в **негаційну нормальну форму** —
  кожен конструктор `Dual` обгортає лише `Atom`; кожна інша
  зв'язка з'являється з позитивними (недуалізованими) аргументами.
  Функція застосовує наведені вище переписування де Моргана / інволютивності.
  Ідемпотентна: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` — предикат постумови.
- `lin_eq` — **структурна** рівність на дереві конструкторів
  (`LinForm` не має зв'язувачів). Для семантичної еквівалентності спершу
  нормалізуйте обидві сторони за допомогою `lin_to_nnf`.
- `lin_size` підраховує нелистові зв'язки (кожна бінарна зв'язка
  дає 1; кожна унарна модальність дає 1; атоми /
  одиниці дають 0). Використовуйте як метрику завершення для пошуку
  доведень.
- `lin_atom_count` — кількість листків `Atom`.

```verum
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
```

## Істинність у фреймі + предикати відповідності аксіомам (Кріпке) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // аксіома D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // аксіома T
public fn is_transitive(f: KripkeFrame) -> Bool;   // аксіома 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // аксіома B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // аксіома 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

Кожен виклик позичає формулу та модель, тож ту саму формулу можна перевіряти
в різних світах і порівнювати з іншими формулами. Структурна рівність порівнює
оператори, атоми та впорядкованих нащадків. Семантична еквівалентність перевіряє істиннісні
значення в кожному світі наданої моделі.

`valid_in_frame` підносить по-світову функцію `evaluate` до судження рівня фрейму
«виконується в кожному світі». П'ять предикатів властивостей фрейму
відповідають модальним аксіомам у таблиці вище —
перевірка `is_reflexive(f) && is_transitive(f) && is_symmetric(f)`
є містком від `evaluate` до «цей фрейм є моделлю S5».

---

## Зв'язок із системою типів Verum {#connection-to-verum-s-type-system}

- **Афінні типи** (`type affine T is …`) відповідають пропозиціям
  без модальностей `!`/`?`, але з послабленням (можуть бути відкинуті).
- **Лінійні типи** (`type linear T is …`) відповідають строгим лінійним
  пропозиціям (рівно один раз).
- **Сесійні типи** кодуються як пропозиції лінійної логіки — `Send`
  стає `!`, `Recv` стає `?`, `Offer` стає `&`, `Select`
  стає `⊕`.
- **Повноваження контекстів** (`Database with [Read]`) використовують підмножинне
  впорядкування, яке індукує `&` лінійної логіки.

---

## Приклад {#example-1}

```verum
// Ресурс, який можна або прочитати, або записати, але лише один раз.
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Еквівалентно у Verum до:
//   Database with [Read] & Database with [Write]

// Його двоїстий:
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — «обіцянка виконати або запит на читання, або запит на запис»
```

---

## Див. також {#see-also}

- **[concurrency → сесійні типи](/uk/docs/stdlib/concurrency#session-types-session-vr)** — лінійно-логічна інтерпретація канальних протоколів.
- **[Мова → типи → афінні](/uk/docs/language/types#affine-types)** — модифікатори `affine` / `linear` на рівні користувача.
