---
sidebar_position: 22
title: Каталог кубической теории типов и HoTT
description: "Документация Verum: каталог кубической теории типов и HoTT."
locale: "ru"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/ru/docs/tooling/cubical"
---

# `verum cubical` — Каталог примитивов кубической теории типов + HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum нейтрален к основаниям: классическая логика, кубическая теория типов и гомотопическая теория типов (HoTT) сосуществуют при помощи переключателей на уровне корпуса. На этой странице описан **типизированный перечень примитивов** для слоя кубической теории типов / HoTT — строительных блоков, которые проверяет ядро и на которые ссылаются доказательства, когда им нужны индукция по путям, транспорт, склейка (`Glue`) или унивалентность.

## Быстрый старт {#quick-start}

Постройте свидетельство рефлексивности `refl(x)` типа `HottPath<T>(x, x)` из
`core.math.hott` в исполняемом модуле:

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

## Ментальная модель {#mental-model}

Кубическая теория типов заменяет пропозициональное равенство **типизированными путями**. Путь между `x` и `y` в типе `A` — это типизированный объект типа `Path A x y`. Функции действуют на пути функториально (`ap`), пути можно обращать (`sym`) и склеивать (`trans`), а универсальный элиминатор (`J` / индукция по путям) позволяет свести произвольные мотивы над путями к рефлексивному случаю.

Поверх путей кубический слой добавляет:

- **Транспорт** (`transp` / `coe` / `subst`) — перенос термов вдоль линии типов. Фундаментальный вычислительный примитив.
- **Композиция** (`hcomp` / `comp`) — заполнение куба; структура фибрантности Кана, делающая пути вычислительно корректными.
- **Склейка** (`Glue` / `unglue`) — склеивание частичных типов вдоль грани. Это примитив, который делает **унивалентность конструктивной**.
- **Унивалентность** (`ua : Equiv A B → Path U A B`) — эквивалентные типы равны (в `U`). Конструктивно выводима из `Glue`.

Verum поставляет их в виде единого типизированного каталога; IDE, документация и CI потребляют одни и те же данные.

## Справочник подкоманд {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Выводит каждый элемент каталога с однострочной сводкой его семантики. `--category` фильтрует по концептуальной группе; допустимые значения: `identity`, `path_ops`, `induction`, `transport`, `composition`, `glue`, `universe`.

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

Полная структурированная документация по одному примитиву: сигнатура, семантика, канонический пример, правила вычисления, в которых он участвует, и стабильный якорь документации.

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

Псевдонимы: `transport` → `transp`, `ua` → `univalence`, `J` / `path_induction` → `j_rule`, `coercion` → `coe` и др. Неизвестные имена приводят к ненулевому коду возврата.

### `rules` {#rules}

Полный перечень правил вычисления — каждое правило редукции, документированное каталогом. Каталог документирует **32 канонических правила**, охватывающих тождество (`path-refl`, `path-J`, `path-J-refl-elim`), операции над путями (`sym-sym-id`, `sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), транспорт (`transp-const`, `transp-fill`, `coe-uncurry`, `subst-refl`), композицию (`hcomp-id-when-empty-system`, `comp-collapses-to-hcomp`), склейку (`glue-on-true-face`, `glue-on-false-face`, `glue-equiv`, `unglue-glue`), эквивалентность (`equiv-id`, `equiv-trans`, `equiv-sym`) и унивалентность (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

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

Разбирает и валидирует формулу грани CCHM — граничные условия, управляющие `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Парсер принимает каноническую грамматику Unicode (`∧` / `∨` / `⊤` / `⊥`) и ASCII-альтернативы (`/\` / `\/` / `top` / `bot` / `and` / `or`). Приоритет: `∧` связывает теснее, чем `∨`; скобки переопределяют приоритет. Константы: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

Вывод JSON содержит разобранное AST, каноническое представление и свободные переменные — удобно для интеграций с IDE, которым нужно программно инспектировать граничную структуру куба.

## 17 канонических примитивов {#the-17-canonical-primitives}

### Тождество (3) {#identity-3}

- **`path`** — типизированное равенство. `Path A x y` — тип путей из `x` в `y` в типе `A`.
- **`path_over`** — гетерогенный путь над базовым путём. Используется в зависимой функториальности.
- **`refl`** — рефлексивность. `refl A x : Path A x x`.

### Операции над путями (4) {#path-operations-4}

- **`sym`** — симметрия пути. Инволютивна: `sym (sym p) ≡ p`.
- **`trans`** — конкатенация путей. Ассоциативна; левой и правой единицей служит `refl`.
- **`ap`** — функториальное действие на путях.
- **`apd`** — зависимое функториальное действие.

### Индукция (1) {#induction-1}

- **`j_rule`** (псевдонимы: `j`, `path_induction`) — правило J. Индукция по путям; редуцирует элиминатор на `refl` к базовому случаю.

### Транспорт (3) {#transport-3}

- **`transp`** (псевдоним: `transport`) — транспорт вдоль линии типов. Примитив HoTT.
- **`coe`** (псевдоним: `coercion`) — приведение (coercion) вдоль пути. Определимо через `transp`.
- **`subst`** — подстановка вдоль пути.

### Композиция (2) {#composition-2}

- **`hcomp`** — однородная композиция. Примитив CCHM, обеспечивающий фибрантность Кана.
- **`comp`** — гетерогенная композиция. Обобщение `hcomp` над изменяющейся линией типов.

### Склейка (2) {#glue-2}

- **`glue`** — склеивание частичных типов вдоль грани. Примитив, обеспечивающий унивалентность.
- **`unglue`** — деструктор для термов склейки.

### Универсум (2) {#universe-2}

- **`equiv`** — тип типизированных эквивалентностей.
- **`univalence`** (псевдоним: `ua`) — `Equiv A B → Path U A B`. Конструктивно выводится из `Glue`. `ua-unique` обеспечивает единственность с точностью до канонического пути.

## Границы реализации {#implementation-boundaries}

CLI предоставляет каталог примитивов, именованные правила вычисления и парсер формул граней с синтаксисом Unicode и ASCII, приоритетами, скобками и отслеживанием свободных переменных. Разбор и рендеринг грани не сертифицируют кубическое доказательство.

Потребители библиотеки могут использовать `FaceFormula::lower_scoped` из `verum_verification::cubical` для проверки явной области видимости размерностей и понижения в каноническую алгебру граней ядра. Неизвестные размерности отклоняются до упрощения. Нормализация сохраняет различие между двумя конечными гранями и всем интервалом.

Указанное ядро поддерживает обычный транспорт по путям и формирование зависимых путей. Общие `CoreTerm::HComp`, произвольные `CoreTerm::Glue` и элиминация высших индуктивных типов отклоняются `verum_kernel::infer` до тех пор, пока не будут реализованы полные суждения о границах и когерентности, тогда как `verum_kernel::total_glue` предоставляет производные правила склейки для строгих изоморфизмов (`TotalGlue`, `PartialGlue`, `GlueCover`) над тотальными гранями и конечными частичными покрытиями. Математические правила каталога описывают полные кубические операции; они не являются доказательством того, что каждая операция реализована в общем виде. См. [границы кубических доказательств](/ru/docs/verification/cubical-hott#computational-univalence).

## Использование в CI {#ci-usage}

Зафиксируйте форму каталога, чтобы любой будущий коммит, добавляющий или удаляющий примитив без обновления потребителей ниже по конвейеру, приводил к сбою:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — поверхность комбинаторов, управляющая телами доказательств; кубические примитивы представляют собой операции уровня ядра, которыми манипулируют тактики.
- **[Верификация → cubical-hott](/ru/docs/verification/cubical-hott)** — интеграция со стороны верификации: как кубические примитивы участвуют в `@verify(formal)`.
- **[Автогенератор статей](/ru/docs/tooling/auto-paper)** — `doc_anchor` каждого примитива используется для стабильных межформатных гиперссылок в отрендеренных статьях.
