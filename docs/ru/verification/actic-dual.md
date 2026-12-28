---
sidebar_position: 19
title: "Двойственная стандартная библиотека OC / DC (Actic)"
description: "Документация Verum: двойственная стандартная библиотека OC / DC (Actic)."
locale: "ru"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/ru/docs/verification/actic-dual"
---

# Объектно-ориентированный и зависимостно-ориентированный подходы — двойственная стандартная библиотека {#object-centric-vs-dependency-centric-the-dual-stdlib}

> По теореме Diakrisis 108.T (двойственность Мориты AC/OC) каждая артикуляция
> α имеет каноническое осуществление (enactment) ε(α). Verum поставляет эту
> двойственность как первоклассный слой стандартной библиотеки: `core.math.*`
> (OC, артикуляции) и `core.action.*` (DC, осуществления). Сопряжение
> α ⊣ ε реализуется парой `epsilon` / `alpha_of`, причём тождество единицы
> обеспечивается ядром, а тождество коединицы засвидетельствовано с точностью
> до калибровочной канонизации (gauge canonicalisation).

---

## 1. Кратко о двойственности {#1-the-duality-briefly}

**Математическая теория** может быть представлена двумя взаимодополняющими
способами:

- **Объектно-ориентированный (OC, Object-centric)** — что *существует*: объекты,
  морфизмы, аксиомы, универсум рассуждения.
- **Зависимостно-ориентированный (DC, Dependency-centric)** — что *делается*:
  практики, шаги агента, операциональная запись вывода.

Классические ассистенты доказательств (Coq, Lean, Agda, F\*, …) поставляют
только сторону OC: теоремы, типы, тактики. Сторона DC — след того, какой
ε-примитив (`math`, `compute`, `observe`, `prove`, `decide`, `translate`,
`construct`) был активирован для какой артикуляции — остаётся на откуп
пользователю / IDE / инструментарию. Diakrisis 108.T (теорема о двойственности
Мориты AC/OC) показывает, что обе стороны категориально эквивалентны: каждая
артикуляция автоматически индуцирует каноническое осуществление, и каждое
осуществление несёт единственную артикуляцию.

Verum — первый ассистент доказательств, поставляющий **обе** половины этой
двойственности в стандартной библиотеке. Сторона DC обеспечивает:

- Пофункциональный аудит ε-координат (`verum audit --epsilon`).
- Проекцию MSFS-координат `(Framework, ν, τ)` для каждой теоремы.
- Композициональное рассуждение о том, *какой* ε-примитив был активирован
  на каком шаге цепочки — гранулярность, недоступная в чисто OC-системах.

---

## 2. Восемь ε-примитивов {#2-the-eight-ε-primitives}

`core.action.primitives` поставляет семь канонических примитивных актов
Diakrisis плюс расширение каталога `ε_classify` для онтологической
классификации и проверок включения (subsumption). Все восемь являются
листьями двойственности Actic:

| Примитив | Поверхностное имя | Назначение в Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Чистое математическое рассуждение (интуиционистское, суждения-как-типы). |
| `EpsilonCompute` | `ε_compute` | Вычисление тотальной вычислимой функции. |
| `EpsilonObserve` | `ε_observe` | Наблюдение внешнего состояния только для чтения. |
| `EpsilonProve` | `ε_prove` | Построение свидетельства доказательства через тактику / повторную проверку ядром. |
| `EpsilonDecide` | `ε_decide` | Ветвление по разрешимому предикату. |
| `EpsilonTranslate` | `ε_translate` | Межфреймворковый перевод артикуляций (расширение Кана). |
| `EpsilonConstruct` | `ε_construct` | Конструктивное доказательство существования, порождающее свидетеля. |
| `EpsilonClassify` | `ε_classify` | Онтологическая классификация / проверка включения (subsumption) / проверка экземпляра (расширение поверхности верификации). |

Предикаты-классификаторы (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) поднимают каждый примитив к `Bool`, чтобы пользовательский
код мог сопоставлять *вид* ε с помощью сопоставления с образцом без
перечисления всех восьми случаев.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Тип Articulation {#3-the-articulation-type}

`core.action.articulation` поставляет синтаксическую проекцию понятия
Articulation — плоскую запись (record), содержащую имя фреймворка, ссылку
на источник и происхождение (lineage):

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Нейтральный элемент `raw_actic_articulation()` используется осуществлениями,
поднятыми напрямую из голого ε-примитива — он фиксирует: «это Diakrisis
Actic §1 (канонический примитив), конкретное основание пока не выбрано».
`primitive_articulation(p)` порождает артикуляцию Actic для конкретного
примитива; `articulation_eq(a, b)` — структурное равенство.

Это *синтаксическая* проекция 2-категорного понятия Diakrisis: истинная
артикуляция — это объект `⟨⟨·⟩⟩` (классифицирующий 2-стек `𝔐` богатых
оснований, MSFS). Плоской записи достаточно для арифметики уровня стандартной
библиотеки; полная 2-категорная структура живёт в
[`core.theory_interop`](msfs-coord.md).

---

## 4. Осуществления (Enactments) {#4-enactments}

`core.action.enactments` поставляет тип `Enactment` — последовательность
ε-примитивов плюс ранг активации A-модальности, прикреплённую к артикуляции,
которую она осуществляет:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Конструкторы и элементарные операции {#4-1-constructors-and-elementary-operations}

| Операция | Канонический псевдоним Diakrisis | Семантика |
|---|---|---|
| `primitive_enact(p)` | — | Поднять один ε-примитив в `Enactment` с `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Пустое осуществление; ранг активации 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Последовательная композиция `a then b`. Списки шагов конкатенируются; ранг активации = максимум; артикуляция поглощает (сырая поглощается несырой; несовпадение несырых откатывается к сырой, чтобы сигнализировать о калибровочном конфликте). |
| `enact_par(a, b)` | — | Параллельная композиция `a ‖ b`. На уровне стандартной библиотеки наблюдательно тождественна `compose`; сохранена как отдельная публичная поверхность, чтобы будущий параллелизм в стиле CCS мог специализироваться без поломки мест вызова. |
| `activation(e)` | `activate(e)` | Однократное применение A-модальности; увеличивает `activation_rank` на 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Ограниченная итерация A-модальности на конечное `n`. |
| `is_autopoietic(e)` | — | Предикат: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Операция замыкания: `canonicalise(e)`, если автопоэтично, иначе `e` без изменений. |

И канонические имена Diakrisis (`enact_then`, `enact_par`, `activate`,
`activate_n`, `autopoiesis`), и исторические имена Verum (`compose`,
`activation`, `activation_iterate`, `is_autopoietic`) являются публичными и
стабильными; пользовательский код может выбирать любые из них.

### 4.2 Сопряжение α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Сопряжение `α ⊣ ε` реализовано на уровне *базовых данных*:

- **Тождество единицы** `η_α : α ≡ alpha_of(epsilon(α))` является
  **дефинициональным** — ядро выдаёт равенство после канонизации. Этот статус
  задаёт правило типизации `K-Adj-Unit`:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Тождество коединицы** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  для общего `e` является **собственной слабой (lax) 2-клеткой** —
  `epsilon(alpha_of(e))` представляет собой синтаксическое самоосуществление
  артикуляции `e`, не имеющее шагов; у произвольного `e` есть собственные шаги.
  Эти два объекта *калибровочно эквивалентны* тогда и только тогда, когда `e`
  калибровочно эквивалентно своему синтаксическому подобию (решается функцией
  `gauge_equivalent`). Когда они согласуются:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T формулирует двойственность как строгую
(∞, ∞)-категорную эквивалентность; реализация в стандартной библиотеке Verum
точна в направлении единицы (строгое равенство) и слаба (lax) в направлении
коединицы (калибровочная эквивалентность). Слабая коединица — это ровно то,
что слой данных стандартной библиотеки способен засвидетельствовать, не выходя
за пределы типов первого порядка; усиление до строгой формы потребовало бы
механизма 2-функторов на уровне ядра, которого этот слой намеренно избегает.

### 4.3 Калибровочная канонизация {#4-3-gauge-canonicalisation}

`core.action.gauge` поставляет канонизацию, определяющую, какие осуществления
считаются «одинаковыми с точностью до калибровки»:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` схлопывает соседние серии наблюдений (идемпотентность
`ε_observe ∘ ε_observe = ε_observe`), сохраняет `activation_rank`, когда `steps`
непуст (сбрасывая `activation_rank = 0`, когда `steps` пуст), и сохраняет
артикуляцию. `gauge_equivalent` определяет эквивалентность, приводя обе
стороны к канонической форме.

### 4.4 ε-аудит {#4-4-ε-audit}

`core.action.verify` поставляет операциональный ε-аудит:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` проверяет, согласуется ли *объявленная* ε-координата (то,
что пользователь пометил через `@enact(epsilon = "ε_prove")`) с
*наблюдаемым* осуществлением (фактической цепочкой выполненных примитивов).
Например, объявление `ε_prove` без порождения свидетельства доказательства
даёт `TooStrong`; объявление `ε_observe` при выполнении конструктивного
примитива даёт `TooWeak`. Аудит подключён к CLI через `verum audit --epsilon`.

---

## 5. Аннотация `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Три эквивалентные поверхностные формы:

| Форма | Понижение (Lowering) |
|---|---|
| `@enact(epsilon: "...")` | именованный аргумент с двоеточием ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | именованный аргумент со знаком равенства ⇒ та же форма `Binary Assign` |
| `@enact("...")` | позиционный аргумент ⇒ голый строковый литерал |

Парсер `EnactAttr::from_attribute` принимает все три формы. Канонизация
принимает как восемь имён примитивов (отображая ASCII-варианты вроде
`epsilon_prove` и `epsilon_decide` в `ε_prove`, `ε_decide`, …), так и
ординальные координаты в нормальной форме Кантора (`"0"`, `"ω"`, `"ω+k"`,
`"ω·n+k"`, `"ω²"`, `"Ω"`, а также ASCII-записи вроде `"omega"` и `"omega^2"`).

`verum audit --epsilon` (опционально с `--format json`) обходит проект с
корнем в `verum.toml` и выводит распределение ε: сколько объявлений попадает
в каждый ε-класс. Некорректные маркеры (неизвестный примитив или ординал,
отсутствующий аргумент) отмечаются вместе со списком канонических примитивов
для подсказки исправления.

---

## 6. Сверка со спецификацией Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

Спецификация Diakrisis для слоя DC состоит из шести глав: базовый
двойственный примитив (гл. 02), семь канонических операций (гл. 03–05),
теоремы стороны Actic (гл. 06), аргумент корректности (гл. 07–08) и
отображение в стандартную библиотеку Verum (гл. 09). Реализация Verum
дословно совпадает с отображением гл. 09 для семи примитивов и канонических
имён операций; она расходится в трёх моментах:

| Аспект | Эскиз Diakrisis | Реализация Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | `n` — трансфинитный ординал | `n` — конечный `Int` |
| Семантика `enact_par` | «истинная параллельная композиция» (в стиле CCS) | наблюдательно тождественна `compose` (последовательной) — тот же наблюдаемый след, без слоя планирования CCS |
| Тождество коединицы α ⊣ ε | строгая (∞, ∞)-категорная эквивалентность по 108.T | слабая (lax) 2-клетка с точностью до калибровочной канонизации |

Эти расхождения представляют собой намеренную стратификацию: слой стандартной
библиотеки предоставляет столько двойственности, сколько можно
засвидетельствовать в типах первого порядка и конечной арифметике, а слой
ядра несёт аппарат для строгих / трансфинитных форм.

---

## 7. Разобранный пример — осуществление `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Построить порождающее доказательство осуществление над артикуляцией Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // наблюдение диаграммы
        compose(
            primitive_enact(EpsilonMath),   // шаг математического рассуждения
            primitive_enact(EpsilonProve),  // порождение свидетельства
        ),
    );

    // alpha_of возвращает "actic.raw", так как цепочка построена из сырых
    // примитивов — чтобы прикрепить артикуляцию Lurie HTT, выполните композицию
    // с epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Единица сопряжения: alpha_of сохраняет артикуляцию при обходе туда-обратно.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-аудит: объявленный ε_prove должен соответствовать наблюдаемой цепочке.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Пример иллюстрирует три операциональных слоя:

1. **Композиция примитивов** — последовательное связывание `then`
   ε-примитивов.
2. **Прикрепление артикуляции** — `compose(epsilon(α), e)` поднимает сырую
   цепочку в цепочку, привязанную к конкретному богатому основанию.
3. **Аудит** — `verify_epsilon` определяет, согласуется ли объявленное
   намерение (`ε_prove`) с наблюдаемой цепочкой.

---

## 8. Где искать в стандартной библиотеке {#8-where-to-look-in-the-standard-library}

| Поверхность | Исходный код |
|---|---|
| Каркас `core.action.*` — типы, конструкторы, обход | `core/action/` |
| `Articulation` + пара α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Атрибут `@enact` и `verum audit --epsilon` | модуль `audit` |
| `core.theory_interop` Йонеда / Кан / спуск — см. также [координата MSFS](msfs-coord.md) | `core/theory_interop/` |
| Канонические псевдонимы Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Дополнительная литература {#9-further-reading}

- [Операциональная когерентность](coherence.md) — `core/verify/coherence.vr`:
  протокол носителя `CoherenceCert`, операционализирующий двойственность AC/OC
  на уровне стратегии `@verify(coherent)`. Предоставляет двунаправленное
  свидетельство α-сертификат ⟺ ε-сертификат, потребляемое командой
  `verum audit --coherent`.
- [Аудиты согласованности координат и корректности фреймворков](coord-consistency-audit.md)
  — обходчики аудита, выполняющие перекрёстную проверку ссылок `Articulation`
  во время аудита корпуса.
- [Координата MSFS](msfs-coord.md) — `core.theory_interop` и решёточная
  проекция `(Framework, ν, τ)`, потребляющая `Articulation`.
- [Гигиена артикуляции](articulation-hygiene.md) — проверка поверхностной
  гигиены, работающая в паре со стандартной библиотекой OC/DC на уровне типов.
- [Аксиомы фреймворков](framework-axioms.md) — как аксиомы
  `@framework(name, citation)` устанавливают артикуляции в ядро.

## Поверхность реализации — модули ядра {#implementation-surface-kernel-modules}

Двунаправленная система α/ε расположена в трёх модулях ядра (полную схему
доверия см. в [карте модулей ядра](./kernel-module-map.md)):

| Модуль | Роль |
|---|---|
| `verum_kernel::eps_mu` | Механизм когерентности в стиле ε-μ; поставляет предикаты `check_eps_mu_coherence` (строго отказоустойчивый — fail-closed), `check_eps_mu_coherence_with_witness` и `check_eps_mu_coherence_v3_final` (с записью в аудит), вызываемые стратегиями `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Доверенная граница для универсальной канонизации `K-Round-Trip`. Каждое допущение `BridgeId` указывает на конкретный результат препринта Diakrisis (параграф + номер теоремы) — например, `BridgeId::ConfluenceOfModalRewrite` ссылается на теорему Diakrisis 16.10. Когда препринт разрешается и результат оформляется как структурный алгоритм, соответствующее допущение удаляется, а места вызова повторно проверяются по ставшей выводимой лемме. |
| `verum_kernel::adjoint_functor` | Сопряжённые пары L ⊣ R — категориальная инфраструктура, которую инстанцирует пара α ⊣ ε. |

Шлюз `verum audit --bridge-admits` перечисляет каждое активное допущение
`BridgeId` (`verum_kernel::round_trip::enumerate_bridge_admits`), выводя
манифест IOU для каждого релиза, чтобы пользователи могли отслеживать, какие
результаты препринта Diakrisis всё ещё приняты как допущения, а какие уже
закрыты (discharged). Отдельно, `verum audit --bridge-discharge` обходит места
вызова `apply kernel_*_strict(args)` и воспроизводит вызовы с литеральными
аргументами через `verum_kernel::dispatch_intrinsic`. См.
[Протокол аудита](../architecture-types/audit-protocol.md).

- Diakrisis Ch 12-actic — вышестоящая спецификация, которую реализует этот
  слой. Ключевые главы: Ch 02 (примитив AC и список ε-примитивов), Ch 04
  (теорема двойственности 108.T), Ch 09 (предписание по отображению в
  стандартную библиотеку Verum, которому этот модуль следует дословно).
