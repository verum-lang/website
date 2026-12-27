---
sidebar_position: 22
title: Каталог кубічної теорії типів / HoTT
description: "Документація Verum: Каталог кубічної теорії типів / HoTT."
locale: "uk"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/uk/docs/tooling/cubical"
---

# `verum cubical` — Каталог примітивів кубічної теорії типів + HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum нейтральний до основ математики: класична логіка, кубічна теорія типів і HoTT співіснують під перемикачами на рівні корпусу. Ця сторінка охоплює **типізований реєстр примітивів** для шару кубічної теорії типів / HoTT — будівельні блоки, які перевіряє ядро та на які посилаються доведення, коли їм потрібні індукція за шляхом, транспорт, склеювання чи унівалентність.

## Швидкий старт {#quick-start}

Побудуйте свідчення рефлексивності `refl(x)` типу `HottPath<T>(x, x)` із
`core.math.hott` у виконуваному модулі:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Ментальна модель {#mental-model}

Кубічна теорія типів замінює пропозиційну рівність **типізованими шляхами**. Шлях між `x` та `y` у типі `A` — це типізований об’єкт типу `Path A x y`. Функції діють на шляхи функторіально (`ap`), шляхи можна інвертувати (`sym`) і компонувати (`trans`), а універсальний елімінатор (`J` / індукція за шляхом) дає змогу зводити довільні мотиви над шляхами до рефлексивного випадку.

Поверх шляхів кубічний шар додає:

- **Транспорт** (`transp` / `coe` / `subst`) — перенесення термів уздовж лінії типів. Базовий обчислювальний примітив.
- **Композиція** (`hcomp` / `comp`) — заповнення куба; структура фібрантності Кана, яка робить шляхи обчислювально коректними.
- **Склеювання** (`Glue` / `unglue`) — склеювання часткових типів уздовж грані. Це примітив, який робить **унівалентність конструктивною**.
- **Унівалентність** (`ua : Equiv A B → Path U A B`) — еквівалентні типи рівні (в `U`). Конструктивно виводиться з `Glue`.

Verum постачає їх як єдиний типізований каталог; IDE, документація та CI споживають одні й ті самі дані.

## Довідник підкоманд {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Виводить усі записи каталогу з однорядковим описом семантики. `--category` фільтрує за концептуальною групою; допустимі значення: `identity`, `path_ops`, `induction`, `transport`, `composition`, `glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Повна структурована документація для одного примітива: сигнатура, семантика, канонічний приклад, правила обчислення, у яких він бере участь, та стабільний якір документації.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Псевдоніми: `transport` → `transp`, `ua` → `univalence`, `J` / `path_induction` → `j_rule`, `coercion` → `coe` тощо. Невідомі імена призводять до ненульового коду виходу.

### `rules` {#rules}

Повний перелік правил обчислення — кожне правило редукції, задокументоване в каталозі. Каталог документує **32 канонічні правила**, що охоплюють тотожність (`path-refl`, `path-J`, `path-J-refl-elim`), операції над шляхами (`sym-sym-id`, `sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), транспорт (`transp-const`, `transp-fill`, `coe-uncurry`, `subst-refl`), композицію (`hcomp-id-when-empty-system`, `comp-collapses-to-hcomp`), склеювання (`glue-on-true-face`, `glue-on-false-face`, `glue-equiv`, `unglue-glue`), еквівалентність (`equiv-id`, `equiv-trans`, `equiv-sym`) та унівалентність (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Розбирає й валідує формулу грані CCHM — граничні умови, які керують `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Парсер приймає канонічну граматику Unicode (`∧` / `∨` / `⊤` / `⊥`) та альтернативи ASCII (`/\` / `\/` / `top` / `bot` / `and` / `or`). Пріоритет: `∧` зв’язує тісніше, ніж `∨`; дужки змінюють порядок. Константи: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

Виведення в JSON містить розібране AST, канонічне подання та вільні змінні — зручно для інтеграцій з IDE, яким потрібно програмно інспектувати граничну структуру куба.

## 17 канонічних примітивів {#the-17-canonical-primitives}

### Тотожність (3) {#identity-3}

- **`path`** — типізована рівність. `Path A x y` — це тип шляхів від `x` до `y` у `A`.
- **`path_over`** — гетерогенний шлях над базовим шляхом. Використовується в залежній функторіальності.
- **`refl`** — рефлексивність. `refl A x : Path A x x`.

### Операції над шляхами (4) {#path-operations-4}

- **`sym`** — симетрія шляхів. Інволютивна: `sym (sym p) ≡ p`.
- **`trans`** — конкатенація шляхів. Асоціативна; ліва й права одиниця — `refl`.
- **`ap`** — функторіальна дія на шляхах.
- **`apd`** — залежна функторіальна дія.

### Індукція (1) {#induction-1}

- **`j_rule`** (псевдоніми: `j`, `path_induction`) — правило J. Індукція за шляхом; зводить елімінатор на `refl` до базового випадку.

### Транспорт (3) {#transport-3}

- **`transp`** (псевдонім: `transport`) — транспорт уздовж лінії типів. Примітив HoTT.
- **`coe`** (псевдонім: `coercion`) — зведення через шлях. Визначуване через `transp`.
- **`subst`** — підстановка вздовж шляху.

### Композиція (2) {#composition-2}

- **`hcomp`** — однорідна композиція. Примітив CCHM, що забезпечує фібрантність Кана.
- **`comp`** — гетерогенна композиція. Узагальнення `hcomp` над змінною лінією типів.

### Склеювання (2) {#glue-2}

- **`glue`** — склеювання часткових типів уздовж грані. Примітив, що забезпечує унівалентність.
- **`unglue`** — деструктор для термів склеювання.

### Універсум (2) {#universe-2}

- **`equiv`** — тип типізованих еквівалентностей.
- **`univalence`** (псевдонім: `ua`) — `Equiv A B → Path U A B`. Конструктивно виводиться з `Glue`. `ua-unique` забезпечує єдиність із точністю до канонічного шляху.

## Межі реалізації {#implementation-boundaries}

CLI надає каталог примітивів, іменовані правила обчислення та парсер формул граней із синтаксисом Unicode та ASCII, пріоритетом операцій, дужками та відстеженням вільних змінних. Розбір і рендеринг грані не сертифікують кубічне доведення.

Користувачі бібліотеки можуть застосовувати `FaceFormula::lower_scoped` із `verum_verification::cubical` для перевірки явної області вимірів і пониження в канонічну алгебру граней ядра. Невідомі виміри відхиляються до спрощення. Нормалізація зберігає відмінність між двома кінцевими гранями та всім інтервалом.

Назване ядро підтримує звичайний транспорт шляхів і формування залежних шляхів. Загальний `CoreTerm::HComp`, довільний `CoreTerm::Glue` та елімінація вищих індуктивних типів відхиляються в `verum_kernel::infer`, доки не буде реалізовано повні судження про межі та когерентність, тоді як `verum_kernel::total_glue` надає похідні правила склеювання зі строгим ізоморфізмом (`TotalGlue`, `PartialGlue`, `GlueCover`) над тотальними гранями та скінченними частковими покриттями. Математичні правила каталогу описують повний набір кубічних операцій; вони не є доведенням того, що кожна операція реалізована в загальному випадку. Див. [межі кубічних доведень](/uk/docs/verification/cubical-hott#computational-univalence).

## Використання в CI {#ci-usage}

Зафіксуйте форму каталогу, щоб будь-який майбутній коміт, який додає або видаляє примітив без оновлення залежних споживачів, завершувався невдачею:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Перехресні посилання {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — поверхня комбінаторів, що керує тілами доведень; кубічні примітиви є операціями рівня ядра, якими оперують тактики.
- **[Верифікація → cubical-hott](/uk/docs/verification/cubical-hott)** — інтеграція з боку верифікації: як кубічні примітиви беруть участь у `@verify(formal)`.
- **[Автоматичний генератор публікацій](/uk/docs/tooling/auto-paper)** — `doc_anchor` кожного примітива використовується для стабільних міжформатних гіперпосилань у згенерованих статтях.
