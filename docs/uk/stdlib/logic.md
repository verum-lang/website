---
sidebar_position: 6
title: logic
description: "Модальна логіка (Кріпке), лінійна логіка та логіка розділення — метатеорія, що стоїть за сесійними типами, повноваженнями, афінними модифікаторами та міркуваннями про форму купи."
status: partial
status_detail: "core-tests/logic/linear є стабільним в інтерпретаторі; core-tests/logic/kripke і core-tests/logic/separation мають часткове покриття в інтерпретаторі; нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/uk/docs/stdlib/logic"
---

# `core.logic` — Модальна, лінійна та логіка розділення {#core-logic-modal-and-linear-logic}

Алгебри термів для трьох логічних систем, що використовуються як метатеорія Verum:

- **Модальна логіка Кріпке** (`kripke.vr`) — світи, досяжність,
  модальності `□ / ◇`. Використовується для міркувань про властивості,
  що залежать від стану, а також верифікатором безпеки та повноважень.
- **Лінійна логіка** (`linear.vr`) — мультиплікативні / адитивні /
  експоненційні зв'язки. Використовується для аналізів лінійності, сесійних
  типів та афінних / лінійних модифікаторів.
- **Логіка розділення** (`separation.vr`) — висловлювання про форму купи,
  роздільна кон'юнкція, трійки Гоара та рівні повноважень купи для
  верифікації зі станом.

Більшість користувацького коду ніколи не імпортує цей модуль напряму. Модулі існують
для того, щоб *специфікації*, на які спирається компілятор Verum, самі були
виражені на Verum, доводилися компілятором і були доступні для
користувацького коду з інтенсивним використанням доведень, який потребує міркувань про ці системи.

| Файл            | Вміст                                                                                                                         |
|-----------------|-------------------------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, предикати фреймів, помічники графового вигляду |
| `linear.vr`     | `LinForm`, розумні конструктори, структурні предикати, нормалізатор до NNF, структурні утиліти                                |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, розумні конструктори, предикати класифікації                                    |

### Вибір підмодуля логіки {#choosing-a-logic}

| Підмодуль | Зв'язки / Основні об'єкти | Основне застосування у Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Властивості, що залежать від стану, досяжність повноважень, аксіоми модальних фреймів |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, лінійне заперечення) | Споживання ресурсів, міркування про `affine`/`linear`, сесійні типи |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Неперетинні області купи, володіння вказівниками, верифікація зі станом |

## Швидкий старт {#quick-start}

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

## Семантика Кріпке — `kripke.vr` {#kripke-semantics-kripke-vr}

### Фрейми {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Розумні конструктори
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Фрейм Кріпке** — це множина світів разом із бінарним відношенням
досяжності. `World`, `KripkeEdge` і `KripkeFrame` усі реалізують
`Clone`. Модальні формули обчислюються **у конкретному світі**. Модуль
також надає допоміжні функції перетворення у графовий вигляд
(`kripke_edge_to_graph`, `kripke_edges_as_graph` і `kripke_out_edges`), які
проєктують ребра Кріпке в `core.collections.graph.Edge<World, ()>`.

### Оцінки {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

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
    | Atom    { public name: Text }                               // пропозиційний атом p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — необхідно
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — можливо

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

| Клас  | Аксіома        | Обмеження досяжності                            |
|-------|----------------|-------------------------------------------------|
| K     | (немає)        | Без обмежень — базова модальна логіка.          |
| D     | □p → ◇p        | Серійний — кожен світ бачить щонайменше один світ. |
| T     | □p → p         | Рефлексивний — кожен світ бачить сам себе.      |
| B     | p → □◇p        | Симетричний.                                    |
| 4     | □p → □□p       | Транзитивний. S4 = T + 4.                       |
| 5     | ◇p → □◇p       | Евклідовий.                                     |
| S5    | (T + B + 4)    | Відношення еквівалентності — універсальний.     |

Верифікатор повноважень Verum використовує **S4** для міркувань про
монотонно зростальні свідчення.

### Приклад {#example}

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

## Лінійна логіка — `linear.vr` {#linear-logic-linear-vr}

### Зв'язки {#connectives}

```verum
public type LinForm is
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
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Похідна зв'язка: A ⊸ B := A^⊥ ⅋ B (лінійна імплікація)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Предикати {#predicates}

```verum
// Істинно тоді й лише тоді, коли f є OfCourse (!A), WhyNot (?A) або Top (⊤) —
// допускає як послаблення, так і скорочення в класичній лінійній логіці.
public fn is_unrestricted(f: LinForm) -> Bool;

// Делегує до is_unrestricted(f); класифікує ті самі три форми.
public fn is_weakenable(f: LinForm) -> Bool;
```

Пропозиція є **лінійною** за замовчуванням (має використовуватися рівно один раз).
У `core.logic.linear` і `is_unrestricted`, і `is_weakenable` повертають `true`
для одних і тих самих трьох форм:
- `!A` (`OfCourse`) — експоненційна модальність, що допускає послаблення і скорочення.
- `?A` (`WhyNot`) — двоїста експоненційна модальність, що допускає послаблення і скорочення.
- `⊤` (`Top`) — адитивна істина, яка поглинає будь-який навколишній контекст.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), голі атоми та всі інші зв'язки
повертають `false`.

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
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g дорівнює lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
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

`evaluate`, `valid_in_frame` та `semantically_equivalent` позичають формулу й
модель (`&KripkeFrame`, `&Valuation`, `&ModalForm`), тож ту саму формулу можна
перевіряти в різних світах і порівнювати з іншими формулами. Структурна рівність
(`PartialEq` / `Eq` на `ModalForm`) порівнює оператори, атоми та впорядкованих
нащадків. Семантична еквівалентність перевіряє істиннісні значення в кожному
світі наданої моделі.

`valid_in_frame` підносить по-світову функцію `evaluate` до судження рівня фрейму
«виконується в кожному світі». Предикати властивостей фрейму (`is_serial`,
`is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean` та `is_s5`)
приймають `KripkeFrame` за значенням і відповідають модальним аксіомам у таблиці
вище — перевірка `is_s5(f)` (рефлексивний, транзитивний і симетричний) визначає
модель S5.

---

## Логіка розділення — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` надає пропозиційну поверхню для міркувань про форму
купи: порожня купа (`emp`), одиничне вказування (`addr ↦ value`), роздільна
кон'юнкція (`P ∗ Q`), стабільна на купі кон'юнкція (`P ∧ Q`), чисті
висловлювання, іменовані предикати, трійки Гоара та рівні повноважень купи.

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

- `can_read` повертає `true` для `Read`, `Write` та `Own` і `false` для
  `NoCap`. `can_write` повертає `true` лише для `Write` та `Own`.
- `is_pure` повертає `true` для `HeapPredicate.Pure` та рекурсивно для
  `HeapPredicate.And`, коли обидва кон'юнкти чисті.
- `linear_to_separation` наразі є заглушкою, яка завжди повертає `Maybe.None`.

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
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Ресурс, який можна або прочитати, або записати, але лише один раз.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Еквівалентно у Verum до:
    //   Database with [Read] & Database with [Write]

    // Його двоїстий: ReadDB^⊥ ⊕ WriteDB^⊥
    // («обіцянка виконати або запит на читання, або запит на запис»)
    let _req = lin_dual(read_or_write);
}
```

---

## Див. також {#see-also}

- **[concurrency → сесійні типи](/uk/docs/stdlib/concurrency#session-types-session-vr)** — лінійно-логічна інтерпретація канальних протоколів.
- **[Мова → типи → афінні](/uk/docs/language/types#affine-types)** — модифікатори `affine` / `linear` на рівні користувача.
