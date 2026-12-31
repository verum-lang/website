---
sidebar_position: 2
title: proof
description: "Пакеты proof-carrying code, отражение уточнений, предсостояния контрактов, стандартная библиотека тактик и объявления моста с ядром."
status: partial
status_detail: "Модуль core.proof.pcc стабилен, а core.proof.{reflection, contracts_old, kernel_bridge} имеют частичное покрытие в интерпретаторе (отражаемость уточнений, предсостояния ContractsSnapshot и анализ обязательств фрейма, а также псевдонимы носителей K-Refine); core.proof.tactics остаётся без аудита. Контейнеры доказательств времени выполнения хранят артефакты и сами по себе не устанавливают логического принятия."
locale: "ru"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/ru/docs/stdlib/proof"
---

# `core.proof` — Инфраструктура доказательств {#core-proof-proof-infrastructure}

Модуль `core.proof` располагается в **Ring 4 (`language-services` в `core/rings.toml`)**
и предоставляет инфраструктуру доказательств стандартной библиотеки Verum:
пакеты Proof-Carrying Code, отражение уточнений, анализ фреймов предсостояния
контрактов, стандартную библиотеку тактик и объявления моста с ядром.

`core.proof` объявляет свои пять подмодулей без их реэкспорта в корне, поэтому
потребители монтируют только нужную им поверхность (например,
`mount core.proof.pcc.*;` или `mount core.proof.tactics.*;`).

:::warning{title="Контейнеры и мосты не устанавливают логического принятия"}
Контейнеры времени выполнения в `core.proof` хранят артефакты и метаданные
доказательств; создание `ProofBundle`, добавление `@verify(certified)` или
ссылка на объявление из `kernel_bridge` **не** является логическим принятием.
Портативный проверяющий доказательств и элаборатор с областями видимости
отделены от этих носителей времени выполнения; см.
[профиль верификации](../verification/knowledge-systems.md).

Модель `core.verify.kernel_v0` в библиотеке также отличается от нативного
проверяющего и не должна трактоваться как верифицированная реализация или
доказательство корректности промышленного ядра.
:::

## Выбор подмодуля доказательств {#choosing-a-proof-submodule}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Упаковывать и искать контентно-адресуемые сертификаты SMT-доказательств в модулях VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Отражать чистые функции Verum в объявления SMT-LIB и определяющие аксиомы | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Отслеживать снимки предсостояния контрактов `old(...)` и вычислять обязательства фрейма | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Компоновать стандартные тактики доказательств (арифметические, логические, структурные, переписывания, мета) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Ссылаться на псевдонимы предусловий K-Refine и типы моста с ядром `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, объявления моста | `core.proof.kernel_bridge` |
| Настраивать уровни и сертификаты постепенной верификации либо модальные/линейные логики и логику разделения | [`core.verify`](./verify) или [`core.logic`](./logic) | Смежные модули верификации и логики |

## Быстрый старт {#quick-start}

Соберите контентно-адресуемый `ProofBundle` с помощью `core.proof.pcc` (проверено со статусом **stable** в интерпретаторе):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Карта модулей {#module-map}

| Подмодуль | Роль | Ключевые элементы |
|---|---|---|
| `core.proof.pcc` | Контентно-адресуемые пакеты доказательств в стиле Некулы | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Отражение чистых функций в объявления и аксиомы SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Снимки предсостояния `old(...)` в контрактах и анализ фрейма | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Стандартная библиотека тактик (8 подмодулей, реэкспортируемых через `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Псевдонимы предусловий K-Refine и мосты `@framework` к интринсикам ядра | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 строгих параметризованных мостов, 20 безаргументных мостов |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Модуль `core.proof.pcc` представляет пакеты доказательств в стиле Некулы: модуль
VBC может нести сертификаты для целей SMT, закрытых при его компиляции, чтобы
потребители могли перепроверять доказательства офлайн без запуска полного
компилятора.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // детерминированный хеш цели SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // отрендеренная цель SMT-LIB
    public solver: Text,                 // напр. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // нативный терм доказательства решателя (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` и `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Сертификаты хранятся в `Map<Text, ProofCertificate>` с ключом-дайджестом
хеша цели, что обеспечивает поиск за **O(1) амортизированно** (`bundle_lookup`)
и запрос размера за **O(1)** (`bundle_size`). Текущая статистика хранится в
`b.metadata`:

- `empty_bundle` инициализирует `certificate_count` и `total_duration_ms` нулём.
- `bundle_add` идемпотентна при коллизиях хешей целей: замена существующего
  дайджеста обновляет `total_duration_ms` на разность длительности без
  двойного учёта `certificate_count`.
- `bundle_remove` удаляет устаревшую запись и уменьшает оба счётчика, если
  дайджест присутствует (в противном случае возвращает пакет без изменений).
- `bundle_clear` сбрасывает все сертификаты и обнуляет оба счётчика, сохраняя
  `compiler_version` и `source_path`.

`GoalHash` и `ProofCertificate` реализуют `PartialEq`, `Eq`, `Display` и
`Debug`; `GoalHash` также реализует `Hash` и `Clone`. Чтобы объединить два
пакета, выполните свёртку `bundle_add` по записям карты `certificates` второго
пакета.

### Пример {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Встраивание в VBC {#embedding-into-vbc}

`verum_vbc` сериализует `ProofBundle` в секцию `proof_certificates` архива VBC,
когда действует `@verify(certified)`. Потребитель может доверять сертификату
согласно политике развёртывания, перепроверить его офлайн, передав
`cert.goal_text` и `cert.proof_object` проверяющему, либо отклонять архивы с
отсутствующими или некорректными пакетами.

---

## Отражение уточнений — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` предоставляет модель данных и генератор SMT-LIB,
позволяющий чистым, тотальным, замкнутым пользовательским предикатам выступать
в качестве определяющих аксиом в SMT-решателе, а не оставаться
неинтерпретированными символами.

### `ReflectedFunction` и защита от инъекций в SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Поскольку отражённые аксиомы попадают в каждый последующий запрос решателя,
конструирование применяет строгую валидацию SMT-LIB v2.6 для предотвращения
инъекции выражений:

- `parameters.len()` должно равняться `parameter_sorts.len()`.
- `name` и каждое имя параметра должны удовлетворять `is_smtlib_simple_symbol`
  (непустой символ из ASCII-буквы или знака пунктуации простых символов SMT-LIB
  v2.6, за которым следуют те же символы и цифры; символы в кавычках `|...|`
  намеренно отклоняются).
- `return_sort` и каждый сорт параметра должны удовлетворять
  `is_smtlib_sort_safe` (непустая строка длиной не более 256 байт,
  сбалансированные скобки и отсутствие `;`, `|`, `"`, `\`, DEL или управляющих
  байтов C0, кроме пробела и табуляции).
- `reflected_fn` вызывает панику при нарушении; `try_reflected_fn` возвращает
  `Maybe.None` для недоверенных или десериализованных входов.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Функция проходит шлюз корректности тогда и только тогда, когда выполняются все
три условия: она чистая (без вычислительных свойств `Mutates` / `IO` / `Async` /
`Fallible`), доказуемо тотальная и замкнутая (ссылается только на свои
параметры и уже отражённые символы). `ReflectabilityVerdict` реализует
`PartialEq`, `Eq`, `Display` и `Debug`.

### Рендеринг в SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` генерирует `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` генерирует
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, или
  `(assert (= (NAME) BODY))` для нульарных функций — оставаясь внутри
  фрагментов первого порядка без необходимости в `define-fun-rec`.

### Пример {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Снимки предсостояния контрактов — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

Модуль `core.proof.contracts_old` предоставляет структуры данных стандартной
библиотеки и проверяющий анализа фрейма для постусловий, сравнивающих состояние
после выполнения с состоянием до вызова через `old(expr)` (как в Eiffel, JML,
Dafny и SPARK).

:::note{title="Почему модуль называется contracts_old"}
Суффикс `_old` относится к **оператору снимка предсостояния `old(expr)`** в
постусловиях функций — это **не** признак устаревания. Модуль является
актуальным и ключевым для изменяющих функций, чьи предложения `ensures`
ссылаются на значения до вызова.
:::

### Типы и операции {#types-and-operations}

Снимки опираются на `Map<Text, Text>`, а постусловия и фреймы — на `Set<Text>`,
поэтому поиск и проверка принадлежности работают за **O(1) амортизированно**,
а анализ фрейма — за время **O(|old_refs| + |modifies|)**.

| Тип | Конструкторы и функции | Семантика |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Карта предсостояния с ключом-именем места; побеждает последняя запись; `Maybe.None` (неотслеживаемое) отличается от `Maybe.Some("")` (отслеживаемая пустая строка) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Абстрактная ссылка на место, захваченное выражением `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Отслеживает места, прочитанные через `old(...)`, и места, ограниченные в постсостоянии |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Объявляeт множество мест, которые функции разрешено изменять |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Сообщает `locations_to_snapshot`, `unconstrained_modifications` (изменено во фрейме, но никогда не упоминалось через `old(...)`) и `redundant_old_refs` (упомянуто через `old(...)` вне фрейма, поэтому тавтологически равно постсостоянию) |

### Пример: проверка обязательств фрейма для изменяющего контракта {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Моделирует: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Добавление неограниченного изменяемого места вызывает предупреждение
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Стандартная библиотека тактик — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` организует встроенные тактики доказательства Verum в
восемь тематических подмодулей и публично реэкспортирует их все, так что
однократный `mount core.proof.tactics.*;` вносит в область видимости всю
библиотеку. Локальные для проекта определения тактик затеняют импортированные
пакеты, а те, в свою очередь, затеняют стандартную библиотеку.

### 1. Базовые (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Структурные закрывающие тактики без обращения к SMT, пробуемые первыми в
лестницах доказательства:

| Тактика | Поведение |
|---|---|
| `refl()` | Закрывает синтаксическую рефлексивность (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); упрощение не выполняется |
| `assumption()` | Закрывает цель с помощью самой последней объявленной подходящей локальной гипотезы |
| `trivial()` | Выполняет `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Закрывает цель явно переданным термом доказательства, структурно проверяемым ядром |
| `by_axiom(name: Text)` | Находит и применяет зарегистрированную аксиому по имени, сохраняя её атрибуцию фреймворку для аудита |

### 2. Арифметические (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Упорядочивайте попытки арифметики в блоках `first { ... }` от самых дешёвых
(`norm_num` / `omega`) к самым дорогим (`nlinarith`):

| Тактика | Фрагмент |
|---|---|
| `norm_num()` | Нормализация константных литералов (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Бескванторная линейная целочисленная арифметика (LIA) над `Int` с константным масштабированием |
| `linarith()` | Линейная вещественная/рациональная арифметика (LRA) над `Float` / `Real` |
| `nlinarith()` | Нелинейная полиномиальная арифметика над целыми и вещественными числами |
| `ring()` | Нормализация многочленов коммутативного кольца (быстрее нелинейного SMT для чистых кольцевых тождеств) |
| `field()` | Нормализация полей, допускающая деление; порождает побочные условия `denominator != 0` |

### 3. Логические (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Тактика | Поведение |
|---|---|
| `intro()` / `intro_as(name: Text)` | Вводит антецедент импликации (`P -> Q`) или квантор всеобщности (`forall x: T. P(x)`) |
| `split()` | Разделяет цель-конъюнкцию `P && Q` на подцели `P` и `Q` |
| `left()` / `right()` | Выбирает левую или правую ветвь цели-дизъюнкции `P \|\| Q` |
| `witness(term: Expr)` | Предоставляет свидетель `t` для экзистенциальной цели `exists x: T. P(x)` |
| `auto()` | Рабочая лошадка по умолчанию: `trivial` → `simp` → `intro` → структурные связки → запасной вызов `smt` |
| `smt()` | Диспетчеризация SMT-решателя с маршрутизацией по возможностям |
| `blast()` | Параллельный портфельный поиск по нескольким тактикам (побеждает первый успех) |
| `by_contradiction()` | Классическое доказательство от противного (отрицает цель и выводит `False`) |

### 4. Структурные (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Использует принципы индукции и разбора случаев, выведенные для индуктивных
типов-сумм Verum (`type T is A | B(...)`):

| Тактика | Поведение |
|---|---|
| `induction(var: Hypothesis)` | Структурная индукция по `var`, открывающая по одной подцели на каждый конструктор с гипотезами индукции для рекурсивных позиций |
| `induction_on(measure: Expr)` | Фундированная индукция по убывающей мере `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Неиндуктивное разбиение по вариантам `var` со свежими именами полезных нагрузок |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Разбиение по случаям с явным именованием каждой нагрузки конструктора |
| `case(prop: Expr)` | Классическое разбиение по высказыванию (`P` и `¬P`) |
| `cases(var: Hypothesis)` | Сокращение для `destruct` с последующим закрытием каждой ветви через `trivial` / `auto` |

### 5. Переписывание (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Тактика | Поведение |
|---|---|
| `simp()` | Нормализует активным набором упрощений до неподвижной точки |
| `simp_with(lemmas: List<Expr>)` | Запускает упроститель, ограниченный явным списком лемм |
| `rewrite(eq: Expr)` | Переписывает вхождения `a` в `b` при данном `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Переписывает вхождения `b` в `a` при данном `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Раскрывает или сворачивает обратно определение с аннотацией `@logic` |
| `change(new_goal: Expr)` | Заменяет цель на дефиниционально равное выражение |
| `symm()` | Меняет местами `a == b` на `b == a` |
| `trans(mid: Expr)` | Разбивает `a == c` на `a == mid` и `mid == c` |
| `congr()` | Конгруэнтность по совпадающим головным символам (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Комбинаторы (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Тактика | Поверхностная / программная семантика |
|---|---|
| `skip()` / `fail()` | Моноидные единицы: `skip` завершается успешно без изменения состояния; `fail` всегда терпит неудачу |
| `seq(first: Tactic, then: Tactic)` | Последовательная композиция (`first; then`), запускающая `then` на каждой подцели, порождённой `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Попробовать `primary`; при неудаче запустить `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Наилучшая попытка `try { body }` (эквивалентна `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Ограниченное повторение до `count` шагов (останавливается при неудаче или неизменной цели) |
| `repeat_until_done(body: Tactic)` | Неограниченное повторение, автоматически останавливающееся, когда цель перестаёт меняться |
| `first_of(alternatives: List<Tactic>)` | Перебирает альтернативы по порядку и сохраняет первый успех |
| `all_goals(body: Tactic)` | Независимо применяет `body` ко всем открытым подцелям; завершается неудачей, если хотя бы одна подцель не закрылась |
| `focus(index: Int, body: Tactic)` | Ограничивает выполнение `index`-й подцелью |
| `case_focus(label: Text, body: Tactic)` | Фокусируется на именованной подцели, введённой с помощью `intro_as` или `case` |
| `per_goal_split(branches: List<Tactic>)` | Распределяет `branches` один-к-одному по открытым подцелям (отказывает при несовпадении числа) |
| `solve(body: Tactic)` | Ограничитель полного закрытия: запускает `body` и завершается неудачей, если остаётся хотя бы одна открытая цель |

Алгебраические законы комбинаторов, обеспечиваемые упростителем тактик:

- `skip ; t ≡ t` и `t ; skip ≡ t` (левая/правая единица для последовательности)
- `(t ; u) ; v ≡ t ; (u ; v)` (ассоциативность)
- `fail | t ≡ t` и `t | fail ≡ t` (левая/правая единица для альтернативы)
- `repeat_n(0, t) ≡ skip` и `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail`, когда остаются открытые цели

### 7. Прямой вывод (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Тактика | Поведение |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Доказывает промежуточный факт `ty` с помощью `proof` и связывает его как `name` в локальном контексте гипотез |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Применяет лемму с явными аргументами инстанцирования типов/термов в порядке объявления |

### 8. Метапримитивы тактик (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Тактика | Поведение |
|---|---|
| `quote(body: Tactic)` | Откладывает выражение тактики в виде манипулируемого дескриптора |
| `unquote(handle: Tactic)` | Выполняет квотированный дескриптор тактики (удовлетворяет структурному закону обращения `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Захватывает неизменяемый снимок значения текущего выражения цели для диспетчеризации по форме |
| `hypotheses_intro()` | Захватывает снимок значения текущего списка локальных гипотез |

### Пример: сочетание прямой цепочки выводов и ограничителей закрытия {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Мост с ядром — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` предоставляет объявления аксиом `@framework`,
сопоставленные алгоритмическим диспетчерам ядра в `crates/verum_kernel/`
(инспектируется через `verum audit --kernel-intrinsics` и
`verum audit --kernel-discharged-axioms`).

:::warning{title="Граница доверия"}
Каждое объявление в `core.proof.kernel_bridge` — это аксиома `@framework`, а не
самостоятельное тело доказательства Verum. Ссылка на аксиому моста фиксирует
зависимость от соответствующего модуля ядра на Rust в графе аудита; она не
конструирует конкретную семантическую модель и не доказывает независимые
посылки теоремы.
:::

### Псевдонимы предусловий K-Refine {#k-refine-precondition-aliases}

Четыре псевдонима типов-уточнений поднимают предусловия диспетчеров ядра
непосредственно в типы аргументов, так что недопустимые вызовы отвергаются при
построении типа по правилу ядра `K-Refine` ещё до попадания в диспетчер:

| Псевдоним | Определение | Роль |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Непустые размеры диаграмм, число слоёв и уровней свидетелей |
| `NonNegInt` | `Int{>= 0}` | Неотрицательные порядковые уровни, индексы усечения и индексы универсумов |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-категории или высшие уровни (напр. выпрямление, эпи-моно факторизация) |
| `True` | `Bool{== true}` | Обязательные булевы свидетели предусловий (аксиомы Жиро, Пронк BF1–BF5, условия SAFT) |

### Строгие параметризованные мосты {#strict-parameterised-bridges}

| Аксиома | Параметры | Базовая процедура ядра |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | правило ядра `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Безаргументные мосты с ядром {#zero-argument-kernel-bridges}

| Семейство | Аксиомы |
|---|---|
| Йонеда и расширения Кана | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Расслоения и выпрямление | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Сопряжения и рефлективные подкатегории | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Эквивалентности, пределы и усечение | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Факторизация, дроби и топосы | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Основания, тактики и шлюзы аудита | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Статус соответствия {#conformance-status}

| Подмодуль | Статус | Набор тестов соответствия и примечания |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, добавление/поиск/удаление/очистка/идемпотентность `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` и `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — снимки предсостояния `ContractsSnapshot` (`None` и `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` и `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Восемь стандартных подмодулей тактик |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — псевдонимы носителей K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); аксиомы моста с ядром `@framework` рассматриваются отдельно |

## См. также {#see-also}

- **[Верификация → отражение уточнений](/ru/docs/verification/refinement-reflection)** — руководство пользователя по отражению `@logic`.
- **[Верификация → доказательства](/ru/docs/verification/proofs)** — синтаксис теорем и лемм, формирующих сертификаты доказательств.
- **[Верификация → DSL тактик](/ru/docs/verification/tactic-dsl)** — написание пользовательских тактик и комбинаторов.
- **[Верификация → контракты](/ru/docs/verification/contracts)** — `requires`, `ensures` и постусловия `old(...)`.
- **[Верификация → доверенное ядро](/ru/docs/verification/trusted-kernel)** — архитектура нативного проверяющего доказательств.
- **[Архитектура → интеграция SMT](/ru/docs/architecture/smt-integration)** — как решатель потребляет отражённые аксиомы и сертификаты.
- **[Архитектура → байткод VBC](/ru/docs/architecture/vbc-bytecode)** — секция `proof_certificates` архива VBC.
- **[Стандартная библиотека → verify](/ru/docs/stdlib/verify)** — уровни верификации, политика попыток, сертификаты и инвентари корректности.
- **[Стандартная библиотека → meta](/ru/docs/stdlib/meta)** — `core.meta.tactic` и метапрограммирование времени компиляции.
