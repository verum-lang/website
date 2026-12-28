---
sidebar_position: 6
title: DSL тактик
description: "Документація Verum: DSL тактик."
locale: "uk"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/uk/docs/verification/tactic-dsl"
---

# DSL тактик {#tactic-dsl}

> Тактика — це структурована стратегія доведення, яка перетворює або
> закриває ціль доведення. DSL тактик у Verum вбудовано безпосередньо
> в граматику через ключове слово `tactic`, вона компонується через шар
> алгебраїчних комбінаторів і постачається зі стандартною бібліотекою з
> 56 тактик у восьми тематичних модулях під `core.proof.tactics`.

Вбудовані тактики, описані на сторінці [Доведення](./proofs.md), утворюють
примітиви цієї DSL; користувацькі бібліотеки та стандартна бібліотека
будують стратегії вищого рівня на тій самій поверхні. Ця сторінка охоплює
власні оголошення `tactic`, типи стану доведення, алгебру комбінаторів,
примітиви метапрограмування та структуру стандартної бібліотеки.

:::note{title="Поверхневі форми та межа довіри"}
Користувацькі тактики оголошуються за допомогою ключового слова `tactic`
(`tactic name(...) { ... }`), а не через атрибути. Усі тактики —
вбудовані, стандартної бібліотеки та авторські — перебувають поза
довіреною обчислювальною базою Verum: будь-який терм доведення, який
побудує тактика, повторно перевіряє `verum_kernel`, а тактики на базі
SMT залишаються підпорядкованими межі довіри розв'язувача
(`replay_smt_cert` повертає `Err(KernelError.UnsupportedSmtCertificate)`,
замість того щоб допускати непрозорі траси розв'язувача як виведення ядра).
:::

---

## Швидкий старт — власні тактики та верифіковані теореми {#quick-start}

Оголошуйте багаторазові комбінатори тактик за допомогою ключового слова
`tactic` поряд із теоремами `@verify(formal)`, які закриваються вбудованими
тактиками (`auto`, `omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Запустіть `verum verify`, щоб перевірити типи в оголошенні тактики та
довести теорему через розв'язувач і ядро доведення:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Поточна межа розгортання тактик"}
Користувацькі оголошення `tactic` розбираються, проходять перевірку типів і
компілюються через `compile_tactic` / `tactic_laws::normalize()`. Пряме
диспетчерування пошуку доведення для власних іменованих тактик із
`proof by custom_tactic()` усе ще підключається до `verum verify`; наразі
використовуйте вбудовані тактики (`auto`, `omega`, `cases`, `refl`, `apply`),
щоб закривати зобов'язання наскрізно.
:::

---

### Запусканий приклад тактики {#runnable-tactic-example}

Запустіть самодостатній файл, теорему в якому закриває вбудована тактика `auto` поряд із виконуваною функцією `main`:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Модель виконання {#1-the-execution-model}

Тактика виконується на фазі пошуку доведення команди `verum verify`, після
того як перевірник типів опрацював твердження теореми і перед тим, як
відбудеться валідація терма доведення.

```mermaid
flowchart LR
    A["Твердження теореми<br/>елаборований AST"] --> B["Парсер тактик<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["Виконавець<br/>TacticCombinator"]
    D -->|підцілі| D
    D -->|терм доведення| E["Валідація ядром"]
    E --> F["Теорему перевірено"]
```

Поверхневі вирази тактик (`tactic_expr` у `grammar/verum.ebnf`) розбираються
в `verum_ast::decl::TacticExpr` (що відрізняється від внутрішнього представлення
`verum_smt::user_tactic::TacticExpr`), компілюються в дерева
`TacticCombinator` через `compile_tactic` і нормалізуються функцією
`verum_smt::tactic_laws::normalize()` перед виконанням.

На рівні стандартної бібліотеки Verum (`core.math.tactics`) виконання
тактики моделюється через `ProofState` і `TacticResult`:

| Варіант | Семантика |
|---|---|
| `TacticResult.Success { remaining_goals }` | Тактика спрацювала успішно; порожній список `remaining_goals` закриває доведення, тоді як непорожні елементи представляють відкриті підцілі. |
| `TacticResult.Failure { reason }` | Тактика не змогла закрити або просунути ціль; `reason` містить текст діагностики. |

---

## 2. Написання тактики {#2-writing-a-tactic}

### 2.1 Граматика оголошення {#2-1-declaration-grammar}

Користувацькі тактики оголошуються ключовим словом `tactic` (`tactic_decl` у
`grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // зв'язування let, if/else, match, fail(...) і вирази тактик
}
```

Параметри приймають як роди DSL тактик (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`), так і довільні конкретні типи Verum (як-от
`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), із необов'язковими
значеннями за замовчуванням.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Параметризовані поліморфні тактики можуть обмежувати параметри типів і
компонувати інші іменовані тактики:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Усередині блоку доведення теореми викликайте власні тактики за іменем (із
необов'язковими аргументами типів та дужками):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Стан доведення та типи цілей (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Стандартна бібліотека відкриває модель даних стану доведення у
`core/math/tactics.vr`:

```verum
// Джерело: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Допоміжні функції в `core.math.tactics` безпосередньо маніпулюють `ProofState`:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — побудувати
  початковий стан доведення з тверджень верхнього рівня.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — застосувати функцію тактики, що перетворює стан.
- `all_solved(state: ProofState) -> Bool` — повернути `true`, коли
  `state.goals` порожній.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — додати локальну гіпотезу на початок сфокусованої цілі.
- `close_goal(state: ProofState) -> ProofState` — відкинути сфокусовану ціль
  після закриття.

### 2.3 Потік керування всередині блоків тактик {#2-3-control-flow-inside-tactic-blocks}

Тіла блоків тактик (`tactic_stmt` у `grammar/verum.ebnf`) підтримують
локальні зв'язування `let`, ланцюжки `if`/`else`, диспетчеризацію `match`
та явні виходи `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle не є зареєстрованою мета-функцією"}
`@llm_oracle` не зареєстровано у `verum_ast::meta_fn::REGISTRY`. У звичайній
позиції виразу виклик невідомого `@name(...)` відхиляється з помилкою
`error<E0410>: unknown meta-function`. Усередині тіла `tactic` тіло розбирається
без перевірки мета-функцій у позиції виразу; сприймайте наведений вище блок як
очікувану форму тактики-оракула, а не як виконуваний оракул часу виконання.
:::

### 2.4 Композиція та комбінатори {#2-4-composition-and-combinators}

Тактики компонуються за допомогою блокових і спискових комбінаторів,
визначених у `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Пробувати альтернативи по черзі; перемагає перший успіх (блокова форма використовує `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Спискова форма використовує `,` усередині квадратних дужок.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Послідовна композиція: спершу застосувати першу, потім другу до підцілей.
tactic split_and_close() {
    split; auto
}

// Спробувати з явним резервом.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Повторювати до нерухомої точки (`repeat(n)` зарезервовано в grammar/verum.ebnf
// і поки що не приймається парсером verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Застосувати до кожної залишкової відкритої цілі або сфокусуватися на активній цілі (`focus(n)`
// зарезервовано в grammar/verum.ebnf і поки що не приймається парсером verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Комбінатори тактик: алгебра {#3-tactic-combinators-the-algebra}

Усередині `compile_tactic` знижує поверхневі вирази тактик у дерева
`TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Дванадцять семантичних законів керують цими комбінаторами. Повний список
міститься в [каталозі тактик](/uk/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
який спирається на `crates/verum_smt/src/tactic_laws.rs` — єдине джерело
істини, що його зчитують спрощувач, CLI `verum tactic laws` і
`verum_verification::tactic_combinator`.

Особливо важливі дві алгебраїчні тотожності:

- Нейтральним елементом для послідовної композиції (`;`) є **`skip`**
  (нуль-ітераційне повторення `Simplify`: завершується успіхом без ефекту).
- Нейтральним елементом для альтернативи (`|`) є **`fail`**
  (`Single(Custom("fail"))`: завжди зазнає невдачі).

Послідовна композиція `(; , skip)` та альтернатива `(| , fail)` утворюють
моноїди, що дає змогу виконувати канонічну нормалізацію без зміни
семантики доведення.

---

## 4. Алгебраїчні закони та нормалізація {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` — це спрощувач нерухомої точки,
який викликається для кожного результату `Ok` функції `compile_tactic`.
На момент потрапляння скомпільованої тактики до виконавця праве асоціювання
та усунення нейтральних елементів уже виконано.

### 4.1 Основні закони переписування {#4-1-core-rewrite-laws}

| Закон | Твердження |
|---|---|
| L1 Ліва тотожність AndThen | `skip ; t ≡ t` |
| L2 Права тотожність AndThen | `t ; skip ≡ t` |
| L3 Асоціативність AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (правоасоційована канонічна форма) |
| L4 Ліва тотожність OrElse | `fail \| t ≡ t` |
| L5 Права тотожність OrElse | `t \| fail ≡ t` |
| L6 Асоціативність OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (правоасоційована канонічна форма) |
| L7 Нульове розгортання Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Одиничне розгортання Repeat | `Repeat(t, 1) ≡ t` |
| L9 Ідемпотентність OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Не** спрощується: `t ; t ≡ t`. Побічні ефекти трасування розв'язувача та
лічильники статистики можуть відрізнятися між повторними викликами, тому
ідемпотентність AndThen навмисно опущено. L9 застосовується лише до
листових тактик `Single`, де коротке замикання гарантує, що друга гілка
ніколи не виконається, якщо перша спрацює.

### 4.2 Чому нормалізація важлива {#4-2-why-normalization-matters}

Вузли метапрограмування, такі як `Quote` і `GoalIntro`, компілюються у
кроки `skip` на рівні комбінаторів. Запуск `normalize()` усередині
`compile_tactic` усуває зайві обгортки `AndThen(skip, body)` і дає
детерміновані канонічні дерева комбінаторів, тож структурно еквівалентні
тактики порівнюються як рівні між пакетами.

---

## 5. Примітиви метапрограмування {#5-meta-programming-primitives}

Чотири метатактики стандартної бібліотеки містяться в
`core/proof/tactics/meta.vr` і відображаються на варіанти `Quote`,
`Unquote` і `GoalIntro` типу `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` захоплює вираз тактики як значення першого класу без його
виконання. (У лексері немає скороченого запису через зворотні лапки;
граматичною формою є саме `quote { ... }`.) Під час компіляції `Quote(t)`
знижується до `skip()` — дії внутрішньої тактики не спрацьовують, доки
відповідний `unquote` не виконає її.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` вставляє зацитовану тактику в поточний контекст
доведення та виконує її. Інваріант зворотного перетворення
`Unquote(Quote(t)) ≡ t` забезпечується структурно функцією
`compile_tactic`, яка напряму знімає зайві обгортки quote/unquote.

### 5.3 `goal_intro` і `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` робить знімок поточної цілі доведення в локальний
дескриптор, який можна інспектувати або передавати допоміжним тактикам;
`hypotheses_intro` робить знімок локального списку гіпотез. Подальші
тактики, що змінюють стан доведення, не мутують раніше зробленого знімка
заднім числом.

---

## 6. Доведення й тактики, обізнані з аксіомами фреймворків {#6-framework-axiom-aware-tactics}

Розміщуйте атрибути `@framework(id, "citation")` на оголошеннях `axiom`,
`theorem`, `lemma` або `corollary` (`verum_fast_parser` наразі відкидає
зовнішні атрибути на елементах `tactic`, а `verum audit --framework-axioms`
інспектує оголошення `Theorem`, `Lemma`, `Corollary` та `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Ідентифікатор фреймворку в `@framework(id, "citation")` є нецитованим
ідентифікатором (не рядковим літералом). Щоб інспектувати кожне цитування
фреймворку в проєкті та відстежити, які теореми залежать від певної
аксіоми, виконайте:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Див. [Аксіоми фреймворків](./framework-axioms.md) щодо моделі довіри та
правил цитування.

---

## 7. Діагностика та профілювання {#7-diagnostics-and-profiling}

### 7.1 Діагностика збою тактики {#7-1-tactic-failure-diagnostics}

Коли тактика не може закрити ціль, верифікатор повідомляє про крок
тактики, що зазнав невдачі, разом із залишковою ціллю та гіпотезами в
області видимості:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Профілювання часу верифікації {#7-2-profiling-verification-time}

Використовуйте `--profile-obligation`, щоб інспектувати час верифікації
окремих зобов'язань (включно з доведеннями теорем і перевірками
контрактів), і `verum smt-stats` для агрегованої статистики за
розв'язувачами та теоріями:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Модульне пакування тактик {#8-modular-tactic-packaging}

Щоб ділитися родиною предметно-орієнтованих тактик між модулями або когами,
оголосіть параметризовані елементи `tactic` в окремому модулі та
реекспортуйте їх через `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Нижчі модулі монтують усе сімейство через `mount my_cog.ring_tactics.*;`,
так само як `core.proof.tactics` реекспортує свої вісім підмодулів.

---

## 9. Тестування тактик {#9-testing-tactics}

Тестуйте допоміжні функції стану доведення за допомогою стандартних
функцій `@test` та перевіряйте власні оголошення `tactic` на показових
оголошеннях `theorem`:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Запускайте модульні тести за допомогою `verum test` (фільтруючи через
`--filter`) і верифікуйте теореми, закриті тактиками, за допомогою
`verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Настанови з авторства {#10-authoring-guidelines}

Зберігайте власні тактики передбачуваними та супроводжуваними,
дотримуючись п'яти практичних правил:

1. **Захищайте цикли `repeat`.** Необмежений `repeat { smt }` може
   зациклитися на нерозв'язних цілях; віддавайте перевагу
   крокам спрощення, що завершуються, або загортайте схильні до збою
   кроки в `try { ... } else { ... }` (зауважте, що обмежений
   `repeat(n)` зарезервовано в EBNF і він поки що не розбирається).
2. **Уникайте крихких імен гіпотез.** Користувачі перейменовують
   локальні зв'язування; віддавайте перевагу тактикам, що шукають за
   формою твердження (`assumption`, `contradiction`, `rewrite`), а не
   жорстко зашивають імена локальних змінних.
3. **Зберігайте тактики чистими.** Тактики виконуються під час елаборації
   та пошуку доведення; не покладайтеся на зовнішній ввід-вивід або
   прихований змінюваний стан.
4. **Надавайте зрозумілі причини відмови.** Викликаючи `fail(...)`,
   вказуйте відсутню передумову або непідтримувану форму цілі, щоб
   викликачі могли діяти за діагностикою.
5. **Завжди цитуйте аксіоми фреймворків.** Кожен маркер
   `@framework(id, "citation")` повинен містити непорожній рядок цитування;
   некоректно оформлені маркери провалюють `verum audit --framework-axioms`.

---

## 11. Структура бібліотеки тактик stdlib {#11-stdlib-tactic-library-layout}

Стандартна бібліотека тактик (`core/proof/tactics/`) організована у
**вісім** тематичних файлів, що оголошують **56** тактик (усі публічно
реекспортуються модулем `core/proof/tactics/mod.vr`):

| Файл | Тактики | Кількість |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Разом: **56 оголошених тактик** у **8 файлах**.
`mount core.proof.tactics.*;` вводить усю бібліотеку в область видимості;
тематичні імпорти, як-от `mount core.proof.tactics.arithmetic.*;`,
ідіоматичні, коли потрібне лише одне сімейство.

Додатково предметно-орієнтовані алгебраїчні, категорійні та HoTT-тактики
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`,
`homotopy`, `oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)
розташовані в `core.math.tactics`.

---

## 12. Реєстр пакетів тактик {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` прив'язує імена
тактик на рівні залежностей кога, а не як жорстко зашиті інтринсики
компілятора. Він обслуговує чотири області споживачів:

1. **Stdlib (область `Stdlib`)** — `core.proof.tactics.*`.
2. **Користувацький проєкт (область `Project`)** — локальні оголошення
   `tactic` у `.vr`-файлах поточного проєкту.
3. **Імпортовані коги (область `ImportedCog`)** — сторонні пакети тактик,
   додані до маніфесту проєкту (наприклад, через
   `verum deps add <package>`).
4. **CLI верифікатора** — розв'язання імен для посилань на тактики у
   сценаріях доведень.

### 12.1 Затінення {#12-1-shadowing}

Пошук переглядає області в детермінованому порядку пріоритету:

```text
Project > ImportedCog (порядок реєстрації) > Stdlib
```

Перемагає перший збіг. Локальна тактика проєкту затінює тактику з
імпортованого кога або стандартної бібліотеки з тим самим іменем, а серед
імпортованих когів детерміновано перемагає раніше зареєстрований пакет.

### 12.2 Дубльована реєстрація та конфлікти областей {#12-2-duplicate-registration-and-scope-conflicts}

Повторна реєстрація тієї самої пари `(package, name)` повертає
`E701 duplicate_tactic_registration`. Реєстрація пакета у двох різних
областях (наприклад, один раз як `Project` і ще раз як `Stdlib`) повертає
`E702 package_scope_conflict`.

---

## 13. Див. також {#13-see-also}

- [Доведення](./proofs.md) — вбудовані тактики та синтаксис
  структурованих доведень.
- [Інструментарій → Каталог тактик](../tooling/tactic-catalogue.md) — 12
  алгебраїчних законів комбінаторів і підкоманди CLI `verum tactic`.
- [Довірене ядро](./trusted-kernel.md) — правила ядра, що перевіряють
  нативні терми доведення.
- [Аксіоми фреймворків](./framework-axioms.md) — явні цитування довіри,
  що аудитуються по всьому корпусу.
- [Довідник → тактики](../reference/tactics.md) — синтаксичний довідник
  для блоків `proof by …`.
