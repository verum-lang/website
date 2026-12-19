---
sidebar_position: 6
title: DSL тактик
description: "Документація Verum: DSL тактик."
locale: "uk"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/uk/docs/verification/tactic-dsl"
---

# DSL тактик {#tactic-dsl}

> Тактика — це невелика програма, яка приймає ціль доведення та
> виробляє терм ядра — або нуль чи більше менших цілей. DSL тактик у
> Verum є першокласним і рефлексивним: тактики пишуться безпосередньо
> мовою Verum (як `@tactic meta fn`), бачать цілі як дані, доступні
> для інтроспекції, і видають значення `CoreTerm`, які валідує ядро.

Вбудовані тактики, описані на сторінці [Доведення](./proofs.md), є лише
ядром DSL; усе, що може написати користувач, може написати й
стандартна бібліотека. Ця сторінка призначена для авторів власних
тактик — розробників бібліотек, інтеграторів фреймворків та всіх, кому
потрібен шаблон доведення, відсутній у стандартному наборі.

:::note
DSL тактик є композиційним на кількох рівнях деталізації: поверхневі
вирази тактик (`auto; simp`), оголошення `@tactic` для багаторазових
іменованих тактик і `@tactic meta fn` для метапрограмованих тактик, які
інспектують та змінюють форму цілі. Зворотна еквівалентність цитування/розцитування
(`quote`/`unquote`) структурно забезпечується для пропозиційних термів і
термів першого порядку; багатше цитування для залежних термів (Π/Σ/Path)
є природним розширенням.
:::

---

## 1. Модель виконання {#1-the-execution-model}

Тактика виконується на **етапі 1** — етапі метапрограмування. Вона
запускається під час фази пошуку доведення команди `verum verify`, після
того як перевірник типів опрацював формулювання теореми і перед тим, як
ядро валідує терм доведення.

```mermaid
flowchart LR
    A["Формулювання теореми<br/>розроблене AST"] --> B["Оркестратор пошуку доведень"]
    B --> C["Середовище виконання DSL тактик"]
    C --> D{"Вихід тактики"}
    D -->|"одна підціль"| B
    D -->|"кілька підцілей"| B
    D -->|"закрито"| E["Значення CoreTerm"]
    E --> F["Валідація ядром"]
    F --> G["Теорему прийнято"]
```

Середовище виконання тактик надає кожній тактиці:

- **Ціль (Goal).** Поточне зобов'язання доведення: `Proposition` плюс
  список припущень `Hypothesis`.
- **Контекст (Context).** Інформація про область видимості — параметри
  типів в області видимості, наявні рефлектовані предикати, перелічувані
  аксіоми фреймворку.
- **Кеш (Cache).** Таблиця мемоізації для раніше доведених підцілей
  (обмежена цим пошуком доведення).

Тактика повертає один із чотирьох результатів:

| Результат     | Семантика                                                       |
|---------------|-----------------------------------------------------------------|
| `Closed(ct)`  | Тактика знайшла доведення. `ct` — це `CoreTerm`, який валідує ядро. |
| `Subgoals(g)` | Тактика розклала ціль на нуль або більше підцілей.              |
| `Unknown`     | Тактика не застосовується до цієї цілі. Спробувати наступну.    |
| `Failed(r)`   | Тактика застосовується, але не може просунутися. `r` — діагностика. |

---

## 2. Написання тактики {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // інтроспекція; повернення Subgoals або Closed
}
```

`meta fn` позначає функцію як метапрограму етапу 1. `@tactic` реєструє
її в оркестраторі пошуку доведень, щоб до неї можна було звертатися за
іменем у `proof by my_tactic`.

### 2.1 Інтроспекція цілі {#2-1-goal-introspection}

`Goal` має три аксесори:

```verum
// Джерело: `core/math/tactics.vr`.
public type Goal is {
    /// Твердження, яке потрібно довести.
    proposition: TacticProp,
    /// Локальні гіпотези в області видимості, згруповані за іменем.
    hypotheses:  List<Hypothesis>,
    /// Необов'язкова підказка відображення для інтерактивного режиму.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Цей блок не відповідав бібліотеці в кожному полі"}
Раніше тут було написано `prop: Proposition`, `hyps: List<Hypothesis>` і
`scope: ScopeInfo`. Оголошеними іменами є `proposition`, `hypotheses` та
`label`; оголошеним типом є `TacticProp` (newtype над `Int`, а не
багата сума типів `Proposition`, описана нижче); і **`ScopeInfo` не
оголошено ніде** — ані в `core/`, ані на цій сторінці — тож читач, який
копіював блок, отримував поле, що посилається на неіснуючий тип.
`Hypothesis` так само має два поля (`name`, `hyp`), а не три, і типу
`HypSource` не існує.

Сума типів `Proposition`, показана в наступному блоці, є ЕСКІЗОМ
ДИЗАЙНУ багатшого представлення тверджень, а не типом, який `Goal` несе
сьогодні. Сприймайте його як форму, до якої рухається DSL; `TacticProp` —
це те, що тактика отримує зараз.
:::

`Proposition` — це дискриміноване представлення над `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // пропозиційна рівність
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // аварійний вихід
```

`@quote` піднімає вираз Verum до `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` будує `CoreTerm`, що позначає `expr` із підставленими
інтерполяціями `?{…}`. `prop_eq` — допоміжна функція стандартної
бібліотеки для структурної рівності на `Proposition`.

### 2.2 Породження підцілей {#2-2-subgoal-emission}

Структурні тактики розкладають ціль:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Список підцілей споживається оркестратором; кожна підціль потім
доводиться рештою сценарію тактик.

### 2.3 Композиція {#2-3-composition}

Тактики комбінуються за допомогою комбінаторів:

```verum
// Пробувати кожну тактику по черзі; перемагає перший успіх.
proof by first(refl_if_identical, split_conjunction, smt)

// Застосувати першу, потім застосувати другу до кожної утвореної підцілі.
proof by split_conjunction; auto

// Застосовувати, доки є поступ.
proof by repeat(split_conjunction)

// Застосовувати щонайбільше N разів.
proof by repeat(n: 5, simp)
```

Комбінатори самі є тактиками. Вбудований набір
(див. [Доведення](./proofs.md) §"Combinators") можна розширювати.

### 2.4 Переписування {#2-4-rewriting}

Тактика переписування застосовує лему як переписування зліва направо:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Знайти формулювання леми.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Очікуємо, що це рівність l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Знайти входження lhs у цілі; замінити на rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // немає чого переписувати
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Вбудована тактика `rewrite` у Verum є спеціалізацією цього шаблону;
визначені користувачем варіанти (односпрямоване, з обмеженою глибиною,
умовне) дотримуються того самого рецепта.

---

## 3. Комбінатори тактик: алгебра {#3-tactic-combinators-the-algebra}

Оркестратор трактує тактики як значення типу `Tactic` із невеликою
алгеброю:

```text
Tactic ::= atomic        -- будь-яка @tactic meta fn
        |  Tactic ; Tactic     -- послідовність
        |  Tactic | Tactic     -- вибір (перемагає перший успіх)
        |  repeat(Tactic)
        |  try(Tactic)         -- ніколи не зазнає невдачі; Unknown замість Failed
        |  all(Tactic)         -- застосувати до кожної підцілі
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → спробувати другу
        |  fail(msg: Text)     -- ніколи не досягає успіху
```

Виконуються дванадцять семантичних законів. Вони перелічені в одному місці —
у [каталозі тактик](/uk/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
який генерується з `crates/verum_smt/src/tactic_laws.rs` — єдиного джерела
істини, з якого читають спрощувач, CLI `verum tactic laws` та
`verum_verification::tactic_combinator`.

Два моменти, що важливі під час читання тактики тут:

- Одиничним елементом є **`skip`**, а не `ok`. `skip` — це 0-ітераційне
  повторення тотожного спрощення.
- Послідовна композиція та `orelse` утворюють по моноїду: `;` з одиницею
  `skip`, `||` з одиницею `fail`. Саме це дозволяє оркестратору виносити
  спільні префікси та вирівнювати ланцюжки альтернатив.

`tactic_laws::normalize()` — це переписування до нерухомої точки, яке
застосовує кожен закон із `SIMPLIFIER_APPLIES`, і кожна тактика
користувача нормалізується через нього під час компіляції — тож
виконується канонічна форма, а не те, що ви написали.

---

## 4. Тактики стандартної бібліотеки {#4-stdlib-tactics}

Стандартна бібліотека постачає кілька сімейств тактик. Усі вони
розташовані в `core.proof.tactics`:

| Сімейство     | Файл             | Призначення                                  |
|---------------|------------------|----------------------------------------------|
| `basic`       | `basic.vr`       | refl, assumption, intro, split, left, right. |
| `decision`    | `decision.vr`    | auto, smt, omega, ring, field, simp, blast.  |
| `structural`  | `structural.vr`  | exists, witness, case, induction.            |
| `cubical`     | `cubical.vr`     | transport, path, glue, hcomp.                |
| `combinators` | `combinators.vr` | first, repeat, try, all, fail, orelse.       |
| `scaffolding` | `scaffolding.vr` | have, show, suffices, let, obtain, calc.     |
| `unfolding`   | `unfolding.vr`   | rewrite, unfold, reduce.                     |

Кожен файл можна перевіряти незалежно. Написані користувачем тактики
розміщуються в користувацьких пакетах (`cog`); тактики, що заслуговують
стати «стандартом», проходять через процес RFC стандартної бібліотеки.

---

## 5. Тактики, обізнані з аксіомами фреймворку {#5-framework-axiom-aware-tactics}

Тактика може посилатися на аксіому `@framework` як на свій крок закриття:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Видає теорему Баеза–Долана як стверджувану аксіому.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Атрибут `@framework` на тактиці **успадковується** кожною теоремою,
яку ця тактика закриває — тобто будь-яка теорема, що завершується
`proof by g2_symmetry`, несе залежність від фреймворку `baez_dolan` у
своєму сертифікаті. `verum audit --framework-axioms --cone <mod>`
підхоплює це автоматично.

Модель довіри див. на сторінці [Аксіоми фреймворку](./framework-axioms.md).

---

## 6. Діагностика {#6-diagnostics}

### 6.1 Діагностика збою тактики {#6-1-tactic-failure-diagnostic}

Коли `Failed(reason)` підіймається нагору, помилка збірки містить
тактику, яка зазнала невдачі, та її залишкову ціль:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

«Suggested next tactics» («Запропоновані наступні тактики») — це евристики
з `tactic_heuristics.rs`; вони не гарантують закриття цілі — це відправні
точки для людини.

### 6.2 Телеметрія {#6-2-telemetry}

`verum smt-stats --tactics` розбиває статистику використання за тактиками:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Корисно для ухвалення рішень, які тактики заслуговують зусиль із
оптимізації, або для виявлення моменту, коли використання нової тактики
свідчить про її широке впровадження.

---

## 7. Розширення оркестратора {#7-extending-the-orchestrator}

Для рідкісних випадків, коли однієї `@tactic meta fn` недостатньо
(наприклад, скоординований багатокроковий пошук із поверненнями), ви
можете зареєструвати **постачальника тактик** — метафункцію етапу 1,
що реєструє кілька тактик під час компіляції:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Постачальник виконується під час фази ініціалізації пошуку доведень,
і його реєстрації стають видимими для подальших сценаріїв тактик.
Семантику етапів див. у розділі
[Метапрограмування → етапування](../language/meta/staging.md).

---

## 8. Тестування тактик {#8-testing-tactics}

Тактики можна тестувати так само, як і будь-який інший код на Verum:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Тести тактик запускаються на етапі 1 (метавиконання) через `verum test --meta`;
вони не породжують бінарних файлів часу виконання.

---

## 9. Антипатерни {#9-anti-patterns}

П'ять шаблонів, яких варто уникати під час створення тактик.

:::caution{title="Сьогодні жоден лінтер не позначає ці шаблони"}
Ніщо у `verum_smt` або `verum_verification` не перевіряє дерево тактики
на наявність цих форм, і `W501` немає в жодному реєстрі кодів помилок.
Кожне входження цього рядка в компіляторі — це коментар документації в
одному файлі, і він позначає попередження про м'який відкат при збої
(soft-fail-fallback) — зовсім іншу діагностику:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Сприймайте цей список як рекомендації для автора, а не як те, що
компілятор перехопить за вас.
:::

1. **Необмежений `repeat` без перевірки поступу** — `repeat(smt)` може
   зациклитися навічно на невідомих цілях. Завжди обмежуйте через
   `repeat(n: 10, smt)` або використовуйте `try(repeat(smt))`.
2. **Тактика, що покладається на абсолютні імена гіпотез** — користувачі
   перейменовують гіпотези; тактика мовчазно ламається. Натомість
   використовуйте `hyps.find(|h| h.ty == expected_ty)`.
3. **Побічні ефекти з `@tactic meta fn`** — метафункції за означенням
   мають бути чистими; будь-який ввід/вивід або мутація є порушенням
   етапування. Перевірник етапів відхиляє нечисті тіла тактик.
4. **Тактика без діагностики у `Failed`** — завжди додавайте рядок
   причини; самого лише «failed» недостатньо.
5. **Атрибут `@framework` без посилання на джерело** — порожнє
   посилання означає, що межу довіри неможливо перелічити; `verum audit`
   позначає це як регресію.

---

## 10. Примітиви метапрограмування {#10-meta-programming-primitives}

Три варіанти виразів тактик для метапрограмування утворюють основу
часу компіляції для генерації сценаріїв доведення у стилі Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Скороченого запису зі зворотним апострофом не існує: `` `(auto; simp) `` —
це токен, якого лексер не знає, а `quote { … }` є формою, яку визначає
граматика та використовує `core/` у 105 файлах.

`Quote(t)` повертає першокласне значення, що представляє `t`, *без*
його виконання. Цей дескриптор можна передавати як аргумент до
визначеної користувачем тактики, комбінувати з іншими дескрипторами або
пізніше викликати через `Unquote`. Під час компіляції вузол `Quote`
компілюється в комбінатор `skip_strategy()` — побічні ефекти
внутрішньої тактики не спрацьовують, доки не виконається відповідний
`Unquote`.

Семантичний контракт: `Quote(t)` є `t`-інертним. Розв'язувач не
спостерігає ефектів `t` до моменту `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` вставляє внутрішню тактику в поточний контекст
доведення та виконує її. Інваріант зворотного перетворення
`Unquote(Quote(t)) ≡ t` забезпечується структурно — `compile_tactic`
зіставляє за зразком `Unquote(Quote(_))` і знімає проміжну обгортку,
виробляючи результат шару комбінаторів, ідентичний прямій компіляції `t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` фіксує знімок виразу поточної цілі та повертає
дескриптор, який метатактики можуть деструктурувати, інспектувати або
передавати іншій метатактиці. Наступні тактики, що змінюють ціль, не
оновлюють знімок заднім числом — це значення, а не представлення (view).

---

## 11. Алгебраїчні закони та нормалізація {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` надає алгебраїчні закони, яким підпорядковується
кожен комбінатор, а також спрощувач до нерухомої точки `normalize()`, що
проводиться через `compile_tactic` на гарячому шляху. Кожна скомпільована
тактика перебуває в канонічній формі вже на момент досягнення виконавця.

### 11.1 Закони {#11-1-the-laws}

| Закон | Твердження |
|-------|------------|
| L1 Ліва одиниця AndThen       | `skip ; t ≡ t` |
| L2 Права одиниця AndThen      | `t ; skip ≡ t` |
| L3 Асоціативність AndThen     | `(a;b);c ≡ a;(b;c)` (канонічна форма: правоасоціативна) |
| L4 Ліва одиниця OrElse        | `fail \| t ≡ t` |
| L5 Права одиниця OrElse       | `t \| fail ≡ t` |
| L7 Нульове розгортання Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Одиничне розгортання Repeat| `Repeat(t, 1) ≡ t` |
| L9 Ідемпотентність OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Не** застосовується: `t ; t ≡ t`. Побічні ефекти трасування
розв'язувача можуть відрізнятися між викликами, тож ідемпотентність
`AndThen` небезпечна. L9 застосовується лише до листових `Single`, де
другий виклик на практиці ніколи не може виконатися (`OrElse` замикається
накоротко при успіху).

### 11.2 Чому нормалізація важлива {#11-2-why-normalization-matters}

Написана користувачем тактика `Seq(GoalIntro, body)` до виправлення
компілювалася в `AndThen(skip, body)`, і виконавець диспетчеризував
порожній крок `skip` перед `body`. Із підключеною `normalize` кожен
вивід компіляції стає правоасоціативним із усуненими одиницями `skip`/`fail` —
форма, яку бачить виконавець, збігається з формою, яку написав користувач.

### 11.3 Одиничні елементи {#11-3-identity-elements}

  * `skip()` — нуль-ітераційний `Repeat` від `Simplify` (досягає успіху, без ефекту)
  * `fail()` — `Single(Custom("fail"))` (завжди зазнає невдачі)

`skip` та `fail` навмисно мають різні форми, оскільки є поглинаючими
(одиничними) елементами для *різних* моноїдів (`AndThen` та `OrElse`
відповідно).

---

## 12. Структура бібліотеки тактик у stdlib {#12-stdlib-tactic-library-layout}

Стандартна бібліотека тактик організована в семи тематичних файлах у
`core.proof.tactics`:

| Файл | Тактики | Кількість |
|------|---------|-----------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Разом: 51 оголошена тактика. `mount core.proof.tactics.*` підтягує всю
бібліотеку; тематичне `mount core.proof.tactics.arithmetic.*` є
ідіоматичним, коли потрібна лише підмножина.

---

## 13. Реєстр пакетів тактик {#13-tactic-package-registry}

Реєстр пакетів тактик рівня `cog` зв'язує імена тактик на рівні
залежностей, а не на рівні інтринсиків. Чотири класи споживачів:

  1. **stdlib** (область `Stdlib`) — `core.proof.tactics.*`
  2. **користувацький проєкт** (область `Project`) — локальні оголошення `@tactic`
  3. **імпортовані пакети (`cog`)** (область `ImportedCog`) — сторонні
     пакети тактик
  4. **verify CLI** — пошук за іменем для кожного посилання DSL

### 13.1 Затінення {#13-1-shadowing}

Порядок пошуку:

```
Project > ImportedCog (registration order) > Stdlib
```

Перемагає перший збіг. Локальна тактика проєкту завжди затінює `stdlib`
або імпортований `cog` із таким самим іменем. Затінення є явним, а не
випадковим — два імпортовані пакети `cog`, які обидва визначають `auto`,
не конфліктують; детерміновано перемагає той `cog`, що був зареєстрований
раніше.

### 13.2 Повторна реєстрація {#13-2-duplicate-registration}

Повторна реєстрація тієї самої пари `(package, name)` завершується
помилкою `E701 duplicate_tactic_registration`. Реєстрація пакета під
двома різними областями дії (наприклад, один раз як `Project`, один раз
як `Stdlib`) завершується помилкою `E702 package_scope_conflict` —
зазвичай це баг злиття маніфестів.

---

## 14. Точки розширення {#14-extension-points}

- **Пакети тактик через маніфести `cog`**: `cog add @math/ring-proofs`
  автоматично підключає імпортований пакет тактик в область `ImportedCog`.
- **Синтез тактик на основі SyGuS**: стратегія `synthesize` розширюється
  від синтезу тіл функцій до пропонування цілих композицій тактик.
- **Quote/unquote для залежних типів**: поточне цитування підтримує
  твердження та терми першого порядку; багатше цитування для термів
  Π / Σ / Path є природним розширенням.
- **Профілювання тактик**: полум'яна діаграма (flamegraph) за тактиками
  з прогону доведення, що визначає, які тактики домінують у часі пошуку
  доведення.

---

## 11. Дивіться також {#11-see-also}

- [Доведення](./proofs.md) — довідник із вбудованих тактик.
- [Довірене ядро](./trusted-kernel.md) — що зрештою виробляє кожна тактика.
- [Аксіоми фреймворку](./framework-axioms.md) — система міток довіри, яку
  успадковують тактики.
- [Метапрограмування](../language/meta/overview.md) — модель виконання
  етапу 1, у якій запускаються тактики.
- [Довідник → тактики](../reference/tactics.md) — синтаксичний довідник
  для блоків `proof by …`.
