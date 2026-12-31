---
sidebar_position: 2
title: proof
description: "Пакети proof-carrying code, рефлексія уточнень, знімки передстану контрактів, стандартна бібліотека тактик та оголошення моста до ядра."
status: partial
status_detail: "core.proof.pcc стабільний, а core.proof.{reflection, contracts_old, kernel_bridge} мають часткове покриття в інтерпретаторі (рефлектованість уточнень, знімки передстану ContractsSnapshot та аналіз зобов’язань фрейму, а також псевдоніми носіїв K-Refine); core.proof.tactics залишається без аудиту. Контейнери доведень часу виконання зберігають артефакти й самі по собі не встановлюють логічного прийняття."
locale: "uk"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/uk/docs/stdlib/proof"
---

# `core.proof` — Інфраструктура доведень {#core-proof-proof-infrastructure}

`core.proof` належить до **Кільця 4 (`language-services` у `core/rings.toml`)** і
надає інфраструктуру доведень стандартної бібліотеки Verum: пакети Proof-Carrying
Code, рефлексію уточнень, аналіз фреймів контрактів передстану, стандартну
бібліотеку тактик та оголошення моста до ядра.

`core.proof` оголошує п’ять своїх підмодулів без повторного експорту в корені,
тож споживачі підключають лише потрібну підповерхню (наприклад,
`mount core.proof.pcc.*;` або `mount core.proof.tactics.*;`).

:::warning{title="Контейнери та мости не встановлюють логічного прийняття"}
Контейнери часу виконання в `core.proof` зберігають артефакти та метадані
доведень; конструювання `ProofBundle`, додавання `@verify(certified)` або
посилання на оголошення `kernel_bridge` **не** є логічним прийняттям. Переносимий
перевіряльник доведень та елаборатор обмеженого вихідного коду відокремлені від
цих носіїв часу виконання; див. [профіль верифікації](/uk/docs/verification/knowledge-systems).

Модель `core.verify.kernel_v0` у бібліотеці так само відрізняється від нативного
перевіряльника і не повинна тлумачитися як верифікована реалізація чи доведення
коректності виробничого ядра.
:::

## Вибір підмодуля доведень {#choosing-a-proof-submodule}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Пакувати й шукати адресовані за вмістом сертифікати SMT-доведень у модулях VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Відображати чисті функції Verum в оголошення SMT-LIB та визначальні аксіоми | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Відстежувати знімки передстану контрактів `old(...)` й обчислювати зобов’язання фрейму | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Компонувати стандартні тактики доведень (арифметичні, логічні, структурні, переписування, мета) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Посилатися на псевдоніми передумов K-Refine та типи моста до ядра `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, оголошення моста | `core.proof.kernel_bridge` |
| Налаштовувати рівні/сертифікати поступової верифікації або модальні/лінійні логіки й логіку розділення | [`core.verify`](./verify) або [`core.logic`](./logic) | Суміжні модулі верифікації та логіки |

## Швидкий старт {#quick-start}

Зберіть адресований за вмістом `ProofBundle` за допомогою `core.proof.pcc` (перевірено як **stable** в інтерпретаторі):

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

## Карта модулів {#module-map}

| Підмодуль | Роль | Ключові сутності |
|---|---|---|
| `core.proof.pcc` | Адресовані за вмістом пакети доведень у стилі Некули | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Рефлексія чистих функцій в оголошення та аксіоми SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Знімки контрактів передстану `old(...)` та аналіз фреймів | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Стандартна бібліотека тактик (8 підмодулів реекспортуються через `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Псевдоніми передумов K-Refine і мости `@framework` до інтринсиків ядра | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 строгих параметризованих мостів, 20 безаргументних мостів |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` представляє пакети доведень у стилі Некули: модуль VBC може
переносити сертифікати для SMT-цілей, закритих під час компіляції, щоб
наступні споживачі могли повторно перевіряти доведення автономно без виклику
повного компілятора.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // детермінований хеш цілі SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // відрендерена ціль SMT-LIB
    public solver: Text,                 // напр. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // нативний терм доведення розв’язувача (base64)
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

### `BundleMetadata` і `ProofBundle` {#bundlemetadata-and-proofbundle}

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

Сертифікати зберігаються в `Map<Text, ProofCertificate>` із ключем за дайджестом
хешу цілі, що забезпечує пошук (`bundle_lookup`) за амортизований час **O(1)** і
запити розміру (`bundle_size`) за **O(1)**. Поточна статистика зберігається в
`b.metadata`:

- `empty_bundle` ініціалізує `certificate_count` і `total_duration_ms` значенням `0`.
- `bundle_add` ідемпотентна при колізіях хешу цілі: заміна наявного дайджесту
  оновлює `total_duration_ms` на різницю тривалостей без подвійного підрахунку
  `certificate_count`.
- `bundle_remove` видаляє застарілий запис і зменшує обидва лічильники, коли
  дайджест присутній (інакше повертає пакет без змін).
- `bundle_clear` видаляє всі сертифікати й скидає обидва лічильники, зберігаючи
  `compiler_version` та `source_path`.

`GoalHash` і `ProofCertificate` реалізують `PartialEq`, `Eq`, `Display` та
`Debug`; `GoalHash` також реалізує `Hash` і `Clone`. Щоб об’єднати два пакети,
виконайте згортку `bundle_add` по записах карти `certificates` другого пакета.

### Приклад {#example}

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

### Вбудовування у VBC {#embedding-into-vbc}

`verum_vbc` серіалізує `ProofBundle` до секції `proof_certificates` архіву VBC,
коли діє `@verify(certified)`. Споживач може довіряти сертифікату згідно зі своєю
політикою розгортання, повторно перевірити його автономно, передавши
`cert.goal_text` і `cert.proof_object` до перевіряльника, або відхилити архіви
з відсутніми чи невалідними пакетами.

---

## Рефлексія уточнень — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` відкриває модель даних і рендерер SMT-LIB, що дає
змогу чистим, тотальним, замкнутим користувацьким предикатам виступати
визначальними аксіомами в SMT-розв’язувачі замість того, щоб залишатися
неінтерпретованими символами.

### `ReflectedFunction` та захист від ін’єкцій SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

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

Оскільки рефлексовані аксіоми потрапляють до кожного подальшого запиту
розв’язувача, конструювання застосовує строгу валідацію SMT-LIB v2.6 для
запобігання ін’єкції клауз:

- `parameters.len()` повинно дорівнювати `parameter_sorts.len()`.
- `name` та кожне ім’я параметра повинні задовольняти `is_smtlib_simple_symbol`
  (непорожня літера ASCII або пунктуація простого символу SMT-LIB v2.6, за якою
  йдуть ті самі символи плюс цифри; символи в лапках `|...|` навмисно відхиляються).
- `return_sort` і кожен сорт параметра повинні задовольняти `is_smtlib_sort_safe`
  (непорожній, щонайбільше 256 байтів, збалансовані дужки та без `;`, `|`, `"`,
  `\`, DEL або керуючих байтів C0, крім пробілу й табуляції).
- `reflected_fn` панікує в разі порушення; `try_reflected_fn` повертає `Maybe.None`
  для недовірених або десеріалізованих вхідних даних.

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

Функція проходить перевірку коректності тоді й лише тоді, коли виконуються всі
три умови: чиста (без обчислювальних властивостей `Mutates` / `IO` / `Async` /
`Fallible`), довідно тотальна та замкнута (посилається лише на власні параметри
й уже рефлексовані символи). `ReflectabilityVerdict` реалізує `PartialEq`, `Eq`,
`Display` та `Debug`.

### Рендеринг SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` формує `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` формує
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, або
  `(assert (= (NAME) BODY))` для нульарних функцій — залишаючись у межах
  фрагментів першого порядку без потреби в `define-fun-rec`.

### Приклад {#example-1}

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

## Знімки контрактів передстану — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` надає структури даних стандартної бібліотеки та
перевіряльник аналізу фреймів для післяумов, які порівнюють стан після виконання
зі станом до виконання через `old(expr)` (як в Eiffel, JML, Dafny та SPARK).

:::note{title="Чому модуль має назву contracts_old"}
Суфікс `_old` вказує на **оператор знімка передстану `old(expr)`** у
післяумовах функцій — це **не** позначка застарілості. Модуль є актуальним та
опорним для змінюваних функцій, чиї умови `ensures` посилаються на значення до
виклику.
:::

### Типи та операції {#types-and-operations}

Знімки спираються на `Map<Text, Text>`, а післяумови й фрейми — на `Set<Text>`,
тож пошук і перевірка належності виконуються за амортизований час **O(1)**, а
аналіз фреймів — за **O(|old_refs| + |modifies|)**.

| Тип | Конструктори та функції | Семантика |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Карта передстану за назвою комірки; перемагає останній запис; `Maybe.None` (невідстежувана) відрізняється від `Maybe.Some("")` (відстежуваний порожній рядок) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Абстрактне посилання на комірку, захоплену через `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Відстежує комірки, прочитані через `old(...)`, і комірки, обмежені в постстані |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Оголошує множину комірок, які функція має право змінювати |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Повідомляє `locations_to_snapshot`, `unconstrained_modifications` (змінені у фреймі, але не згадані через `old(...)`) та `redundant_old_refs` (згадані через `old(...)` поза фреймом, а отже тавтологічно рівні постстану) |

### Приклад: перевірка зобов’язань фрейму для змінюваного контракту {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Моделює: fn increment(&mut self) ensures self.count == old(self.count) + 1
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

    // Додавання необмеженої змінюваної комірки викликає попередження
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Стандартна бібліотека тактик — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` організує вбудовані тактики доведень Verum у вісім
тематичних підмодулів і публічно реекспортує всі з них, тож єдиний
`mount core.proof.tactics.*;` вводить у область видимості всю бібліотеку.
Локальні визначення тактик у проєкті перекривають підключені коги, які своєю
чергою перекривають стандартну бібліотеку.

### 1. Базові (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Структурні закривачі без SMT, що пробуються першими в сходах доведення:

| Тактика | Поведінка |
|---|---|
| `refl()` | Закриває синтаксичну рефлексивність (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); не спрощує |
| `assumption()` | Закриває ціль за допомогою останньої оголошеної відповідної локальної гіпотези |
| `trivial()` | Виконує `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Закриває ціль явно переданим термом доведення, структурно перевіреним ядром |
| `by_axiom(name: Text)` | Знаходить і застосовує зареєстровану аксіому за назвою, зберігаючи її фреймворкову атрибуцію для аудитів |

### 2. Арифметичні (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Упорядковуйте спроби арифметики в блоках `first { ... }` від найдешевших
(`norm_num` / `omega`) до найдорожчих (`nlinarith`):

| Тактика | Фрагмент |
|---|---|
| `norm_num()` | Нормалізація константних літералів (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Безкванторна лінійна цілочисельна арифметика (LIA) над `Int` із константним масштабуванням |
| `linarith()` | Лінійна дійсна/раціональна арифметика (LRA) над `Float` / `Real` |
| `nlinarith()` | Нелінійна поліноміальна арифметика над цілими та дійсними числами |
| `ring()` | Нормалізація поліномів комутативного кільця (швидша за нелінійний SMT для чистих кільцевих тотожностей) |
| `field()` | Польова нормалізація з допущенням ділення; генерує побічні умови `denominator != 0` |

### 3. Логічні (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Тактика | Поведінка |
|---|---|
| `intro()` / `intro_as(name: Text)` | Вводить антецедент імплікації (`P -> Q`) або універсальний зв’язувач (`forall x: T. P(x)`) |
| `split()` | Розбиває кон’юнктивну ціль `P && Q` на підцілі `P` і `Q` |
| `left()` / `right()` | Обирає ліву або праву гілку диз’юнктивної цілі `P \|\| Q` |
| `witness(term: Expr)` | Надає свідка `t` для екзистенційної цілі `exists x: T. P(x)` |
| `auto()` | Типова робоча конячка: `trivial` → `simp` → `intro` → структурні зв’язки → резервний `smt` |
| `smt()` | Маршрутизація до SMT-розв’язувача за можливостями |
| `blast()` | Паралельний портфельний пошук кількома тактиками (перемагає перший успіх) |
| `by_contradiction()` | Класичне доведення від супротивного (заперечує ціль і виводить `False`) |

### 4. Структурні (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Використовує принципи індукції та розбору випадків, виведені для індуктивних
сум типів Verum (`type T is A | B(...)`):

| Тактика | Поведінка |
|---|---|
| `induction(var: Hypothesis)` | Структурна індукція за `var`, що відкриває по одній підцілі на конструктор з індукційними гіпотезами для рекурсивних позицій |
| `induction_on(measure: Expr)` | Добре обґрунтована індукція за спадною мірою `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Неіндуктивний розбір випадків за варіантами `var` зі свіжими іменами корисних навантажень |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Розбір випадків із явним іменуванням кожного корисного навантаження конструктора |
| `case(prop: Expr)` | Класичний розбір випадків за висловленням (`P` і `¬P`) |
| `cases(var: Hypothesis)` | Скорочення для `destruct` із подальшим закриттям кожної гілки через `trivial` / `auto` |

### 5. Переписування (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Тактика | Поведінка |
|---|---|
| `simp()` | Нормалізує активним набором спрощень до нерухомої точки |
| `simp_with(lemmas: List<Expr>)` | Запускає спрощувач, обмежений явним списком лем |
| `rewrite(eq: Expr)` | Переписує входження `a` на `b` за `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Переписує входження `b` на `a` за `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Розгортає або згортає визначення з анотацією `@logic` |
| `change(new_goal: Expr)` | Замінює ціль означеннєво рівним виразом |
| `symm()` | Перевертає `a == b` у `b == a` |
| `trans(mid: Expr)` | Розбиває `a == c` на `a == mid` та `mid == c` |
| `congr()` | Конгруенція на збіжних головних символах (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Комбінатори (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Тактика | Поверхнева / програмна семантика |
|---|---|
| `skip()` / `fail()` | Одиниці моноїда: `skip` завершується успіхом без зміни стану; `fail` завжди зазнає невдачі |
| `seq(first: Tactic, then: Tactic)` | Послідовна композиція (`first; then`), що запускає `then` на кожній підцілі, породженій `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Пробує `primary`; у разі невдачі запускає `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Найкраща спроба `try { body }` (еквівалентно `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Обмежене повторення до `count` кроків (зупиняється при невдачі або незмінній цілі) |
| `repeat_until_done(body: Tactic)` | Необмежене повторення, що автоматично зупиняється, коли ціль перестає змінюватися |
| `first_of(alternatives: List<Tactic>)` | Послідовно пробує альтернативи й залишає перший успіх |
| `all_goals(body: Tactic)` | Застосовує `body` незалежно до кожної відкритої підцілі; зазнає невдачі, якщо будь-яка підціль не закрилася |
| `focus(index: Int, body: Tactic)` | Обмежує виконання підціллю з індексом `index` |
| `case_focus(label: Text, body: Tactic)` | Фокусується на іменованій підцілі, введеній через `intro_as` або `case` |
| `per_goal_split(branches: List<Tactic>)` | Розподіляє `branches` один-до-одного по відкритих підцілях (помилка в разі невідповідності кількості) |
| `solve(body: Tactic)` | Охоронець повного закриття: запускає `body` і зазнає невдачі, якщо бодай одна ціль залишилася відкритою |

Алгебраїчні закони комбінаторів, які забезпечує спрощувач тактик:

- `skip ; t ≡ t` і `t ; skip ≡ t` (ліва/права одиниця послідовності)
- `(t ; u) ; v ≡ t ; (u ; v)` (асоціативність)
- `fail | t ≡ t` і `t | fail ≡ t` (ліва/права одиниця чергування)
- `repeat_n(0, t) ≡ skip` і `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail`, коли залишаються відкриті цілі

### 7. Пряме міркування (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Тактика | Поведінка |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Доводить проміжний факт `ty` через `proof` і прив’язує його як `name` у локальному контексті гіпотез |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Застосовує лему з явними аргументами інстанціації типів/термів у порядку оголошення |

### 8. Метапримітиви тактик (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Тактика | Поведінка |
|---|---|
| `quote(body: Tactic)` | Відкладає вираз тактики як маніпульований дескриптор |
| `unquote(handle: Tactic)` | Виконує цитований дескриптор тактики (задовольняє закон структурного зворотного перетворення `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Зберігає незмінний знімок поточного виразу цілі для диспетчеризації за формою |
| `hypotheses_intro()` | Зберігає знімок поточного списку локальних гіпотез |

### Приклад: поєднання прямого виведення та охоронців закриття {#example-combining-forward-chaining-and-discharge-guards}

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

## Міст до ядра — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` відкриває оголошення аксіом `@framework`, поєднані
з алгоритмічними диспетчерами ядра в `crates/verum_kernel/` (інспектується через
`verum audit --kernel-intrinsics` і `verum audit --kernel-discharged-axioms`).

:::warning{title="Межа довіри"}
Кожне оголошення в `core.proof.kernel_bridge` є аксіомою `@framework`, а не
самостійним тілом доведення Verum. Посилання на аксіому моста фіксує залежність
від відповідного Rust-модуля ядра в графі аудиту; воно не будує конкретної
семантичної моделі та не закриває незалежних передумов теореми.
:::

### Псевдоніми передумов K-Refine {#k-refine-precondition-aliases}

Чотири псевдоніми типів-уточнень підіймають передумови диспетчера ядра
безпосередньо в типи аргументів, тож невалідні виклики відхиляються на етапі
конструювання типів за правилом ядра `K-Refine` ще до досягнення диспетчера:

| Псевдонім | Визначення | Роль |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Непорожні розміри діаграм, кількості шарів і рівнів свідків |
| `NonNegInt` | `Int{>= 0}` | Невід’ємні ординальні рівні, індекси зрізання та індекси універсумів |
| `CatLevelGte1` | `Int{>= 1}` | Рівні $(\infty, 1)$-категорій або вище (напр., випрямлення, епі-моно факторизація) |
| `True` | `Bool{== true}` | Обов’язкові булеві свідки передумов (аксіоми Жиро, Pronk BF1–BF5, умови SAFT) |

### Строгі параметризовані мости {#strict-parameterised-bridges}

| Аксіома | Параметри | Базова процедура ядра |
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

### Безаргументні мости до ядра {#zero-argument-kernel-bridges}

| Сімейство | Аксіоми |
|---|---|
| Йонеда та розширення Кана | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Розшарування та випрямлення | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Спряження та рефлективні підкатегорії | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Еквівалентності, границі та зрізання | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Факторизація, дроби та топоси | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Основи, тактики й аудиторські ворота | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Статус відповідності {#conformance-status}

| Підмодуль | Статус | Набір тестів відповідності та примітки |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, додавання/пошук/видалення/очищення/ідемпотентність `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` та `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — знімки передстану `ContractsSnapshot` (`None` проти `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` і `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Вісім стандартних підмодулів тактик |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — псевдоніми носіїв K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); аксіоми моста до ядра `@framework` розглядаються окремо |

## Див. також {#see-also}

- **[Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)** — посібник користувача з рефлексії `@logic`.
- **[Верифікація → доведення](/uk/docs/verification/proofs)** — синтаксис теорем і лем, що породжують сертифікати доведень.
- **[Верифікація → DSL тактик](/uk/docs/verification/tactic-dsl)** — написання власних тактик і комбінаторів.
- **[Верифікація → контракти](/uk/docs/verification/contracts)** — `requires`, `ensures` та післяумови `old(...)`.
- **[Верифікація → довірене ядро](/uk/docs/verification/trusted-kernel)** — архітектура нативного перевіряльника доведень.
- **[Архітектура → інтеграція з SMT](/uk/docs/architecture/smt-integration)** — як розв’язувач споживає рефлексовані аксіоми та сертифікати.
- **[Архітектура → байткод VBC](/uk/docs/architecture/vbc-bytecode)** — секція `proof_certificates` архіву VBC.
- **[Стандартна бібліотека → verify](/uk/docs/stdlib/verify)** — рівні верифікації, політика спроб, сертифікати та інвентарі коректності.
- **[Стандартна бібліотека → meta](/uk/docs/stdlib/meta)** — `core.meta.tactic` та метапрограмування часу компіляції.
