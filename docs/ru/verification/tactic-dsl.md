---
sidebar_position: 6
title: DSL тактик
description: "Документация Verum: DSL тактик."
locale: "ru"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/ru/docs/verification/tactic-dsl"
---

# DSL тактик {#tactic-dsl}

> Тактика — это структурированная стратегия доказательства, которая
> преобразует или закрывает цель доказательства. DSL тактик Verum
> встроен непосредственно в грамматику через ключевое слово `tactic`,
> компонуется с помощью алгебраического слоя комбинаторов и поставляется со
> стандартной библиотекой из 56 тактик в восьми тематических модулях
> пространства имён `core.proof.tactics`.

Встроенные тактики, описанные в разделе [Доказательства](./proofs.md),
образуют примитивы DSL; пользовательские библиотеки и стандартная
библиотека строят стратегии более высокого уровня поверх ровно той же
поверхности языка. Эта страница охватывает объявления пользовательских
`tactic`, типы состояния доказательства, алгебру комбинаторов, примитивы
метапрограммирования и структуру стандартной библиотеки.

:::note{title="Поверхностные формы и граница доверия"}
Пользовательские тактики объявляются с помощью ключевого слова `tactic`
(`tactic name(...) { ... }`), а не атрибутами. Все тактики — встроенные,
из стандартной библиотеки и написанные пользователем — находятся вне
доверенной вычислительной базы Verum: любой построенный тактикой терм
доказательства повторно проверяется в `verum_kernel`, а тактики с опорой
на SMT остаются в рамках границы доверия решателя (`replay_smt_cert`
возвращает `Err(KernelError.UnsupportedSmtCertificate)` вместо того, чтобы
принимать непрозрачные трассы решателя как выводы ядра).
:::

---

## Быстрый старт — пользовательские тактики и верифицированные теоремы {#quick-start}

Объявляйте переиспользуемые комбинаторы тактик с помощью ключевого слова `tactic`
наряду с теоремами `@verify(formal)`, доказываемыми встроенными тактиками (`auto`,
`omega`, `cases`, `refl`, `apply`):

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

Запустите `verum verify`, чтобы выполнить проверку типов объявления тактики и
доказать теорему через решатель и ядро доказательств:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Текущая граница раскрытия тактик"}
Пользовательские объявления `tactic` разбираются, проходят проверку типов и
компилируются через `compile_tactic` / `tactic_laws::normalize()`. Прямая
диспетчеризация пользовательских именованных тактик на этапе поиска
доказательства из `proof by custom_tactic()` ещё подключается в `verum verify`;
на сегодняшний день для сквозного закрытия обязательств используйте встроенные
тактики (`auto`, `omega`, `cases`, `refl`, `apply`).
:::

---

### Исполняемый пример с тактикой {#runnable-tactic-example}

Запустите самодостаточный файл, теорема в котором закрывается встроенной тактикой `auto` наряду с исполняемой функцией `main`:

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

## 1. Модель выполнения {#1-the-execution-model}

Тактика выполняется на этапе поиска доказательства команды `verum verify`
после того, как система проверки типов разработала утверждение теоремы,
и до валидации терма доказательства.

```mermaid
flowchart LR
    A["Утверждение теоремы<br/>разработанный AST"] --> B["Парсер тактик<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["Исполнитель<br/>TacticCombinator"]
    D -->|подцели| D
    D -->|терм доказательства| E["Валидация ядром"]
    E --> F["Теорема проверена"]
```

Поверхностные выражения тактик (`tactic_expr` в `grammar/verum.ebnf`)
разбираются в `verum_ast::decl::TacticExpr` (отличное от внутреннего
представления `verum_smt::user_tactic::TacticExpr`), компилируются в
деревья `TacticCombinator` через `compile_tactic` и перед
выполнением нормализуются с помощью `verum_smt::tactic_laws::normalize()`.

На уровне стандартной библиотеки Verum (`core.math.tactics`) выполнение
тактик моделируется через `ProofState` и `TacticResult`:

| Вариант | Семантика |
|---|---|
| `TacticResult.Success { remaining_goals }` | Тактика завершилась успешно; пустой список `remaining_goals` закрывает доказательство, а непустые элементы представляют открытые подцели. |
| `TacticResult.Failure { reason }` | Тактика не смогла закрыть или продвинуть цель; `reason` содержит диагностический текст. |

---

## 2. Написание тактики {#2-writing-a-tactic}

### 2.1 Грамматика объявлений {#2-1-declaration-grammar}

Пользовательские тактики объявляются с помощью ключевого слова `tactic`
(`tactic_decl` в `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // связывания let, if/else, match, fail(...) и выражения тактик
}
```

Параметры принимают как типы DSL тактик (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`), так и произвольные конкретные типы Verum
(например, `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`) с
необязательными значениями по умолчанию.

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

Параметризованные полиморфные тактики могут накладывать ограничения на
параметры типов и компоновать другие именованные тактики:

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

Внутри блока доказательства теоремы вызывайте пользовательскую тактику по
имени (с необязательными аргументами типа и круглыми скобками):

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

### 2.2 Состояние доказательства и типы целей (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Стандартная библиотека предоставляет модель данных состояния доказательства
в `core/math/tactics.vr`:

```verum
// Источник: `core/math/tactics.vr`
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

Вспомогательные функции в `core.math.tactics` работают с `ProofState`
напрямую:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — построить
  начальное состояние доказательства из утверждений верхнего уровня.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — применить функцию тактики, преобразующую состояние.
- `all_solved(state: ProofState) -> Bool` — вернуть `true`, если список
  `state.goals` пуст.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — добавить локальную гипотезу в начало списка текущей сфокусированной цели.
- `close_goal(state: ProofState) -> ProofState` — удалить сфокусированную
  цель после её закрытия.

### 2.3 Поток управления внутри блоков тактик {#2-3-control-flow-inside-tactic-blocks}

Тела блоков тактик (`tactic_stmt` в `grammar/verum.ebnf`) поддерживают
локальные связывания `let`, цепочки `if`/`else`, диспетчеризацию `match`
и явный выход через `fail(expr)`:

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

:::warning{title="@llm_oracle не является зарегистрированной мета-функцией"}
`@llm_oracle` не зарегистрирована в `verum_ast::meta_fn::REGISTRY`. В обычной
позиции выражения вызов неизвестной `@name(...)` отклоняется с ошибкой
`error<E0410>: unknown meta-function`. Внутри тела `tactic` разбор выполняется
без проверки мета-функций уровня выражений; рассматривайте приведённый выше
блок как предполагаемую форму тактики-оракула, а не как исполняемый оракул
времени выполнения.
:::

### 2.4 Композиция и комбинаторы {#2-4-composition-and-combinators}

Тактики компонуются с помощью блочных и списочных комбинаторов,
определённых в `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Пробовать альтернативы по порядку; побеждает первый успех (блочная форма использует `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Списочная форма использует `,` внутри квадратных скобок.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Последовательная композиция: применить первую тактику, затем вторую к подцелям.
tactic split_and_close() {
    split; auto
}

// Попытка с явным запасным вариантом.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Повторять до неподвижной точки (`repeat(n)` зарезервировано в grammar/verum.ebnf
// и пока не принимается парсером verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Применить ко всем оставшимся открытым целям или сфокусироваться на активной цели (`focus(n)`
// зарезервировано в grammar/verum.ebnf и пока не принимается парсером verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Комбинаторы тактик: алгебра {#3-tactic-combinators-the-algebra}

Внутри компилятора `compile_tactic` понижает поверхностные выражения
тактик в деревья `TacticCombinator` (`Single`, `AndThen`, `OrElse`,
`Repeat`, `TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Этими комбинаторами управляют двенадцать семантических законов. Полный
список приведён в [каталоге тактик](/ru/docs/tooling/tactic-catalogue#the-12-algebraic-laws)
и опирается на `crates/verum_smt/src/tactic_laws.rs` — единый источник
истины, который используют упроститель, команда CLI `verum tactic laws` и
модуль `verum_verification::tactic_combinator`.

Особенно важны два алгебраических нейтральных элемента:

- Нейтральный элемент для последовательной композиции (`;`) — **`skip`**
  (повтор `Simplify` с нулём итераций: завершается успешно без эффекта).
- Нейтральный элемент для альтернативы (`|`) — **`fail`**
  (`Single(Custom("fail"))`: всегда завершается неудачей).

Последовательная композиция `(; , skip)` и альтернатива `(| , fail)`
образуют моноиды, что позволяет выполнять каноническую нормализацию без
изменения семантики доказательства.

---

## 4. Алгебраические законы и нормализация {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` — это упроститель до неподвижной
точки, вызываемый для каждого результата `Ok` функции `compile_tactic`.
К моменту, когда скомпилированная тактика доходит до исполнителя,
правоассоциативное приведение и устранение нейтральных элементов уже
выполнены.

### 4.1 Базовые законы переписывания {#4-1-core-rewrite-laws}

| Закон | Утверждение |
|---|---|
| L1 Левая единица AndThen | `skip ; t ≡ t` |
| L2 Правая единица AndThen | `t ; skip ≡ t` |
| L3 Ассоциативность AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (правоассоциативная каноническая форма) |
| L4 Левая единица OrElse | `fail \| t ≡ t` |
| L5 Правая единица OrElse | `t \| fail ≡ t` |
| L6 Ассоциативность OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (правоассоциативная каноническая форма) |
| L7 Развёртывание Repeat в нуле | `Repeat(t, 0) ≡ skip` |
| L8 Развёртывание Repeat в единице | `Repeat(t, 1) ≡ t` |
| L9 Идемпотентность OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Не** упрощается: `t ; t ≡ t`. Побочные эффекты трассы решателя и
счётчики статистики могут различаться при повторных вызовах, поэтому
идемпотентность `AndThen` намеренно опущена. Закон L9 применяется только к
листовым тактикам `Single`, где вычисление по короткой схеме гарантирует,
что вторая ветвь никогда не выполнится, если первая завершилась успешно.

### 4.2 Зачем нужна нормализация {#4-2-why-normalization-matters}

Узлы метапрограммирования, такие как `Quote` и `GoalIntro`, на уровне
комбинаторов компилируются в шаги `skip`. Вызов `normalize()` внутри
`compile_tactic` устраняет избыточные обёртки `AndThen(skip, body)` и
порождает детерминированные канонические деревья комбинаторов, благодаря
чему структурно эквивалентные тактики сравниваются как равные между
разными пакетами.

---

## 5. Примитивы метапрограммирования {#5-meta-programming-primitives}

Четыре метатактики стандартной библиотеки находятся в
`core/proof/tactics/meta.vr` и отображаются на варианты `Quote`, `Unquote`
и `GoalIntro` типа `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` захватывает выражение тактики как первоклассное значение,
не выполняя его. (Сокращённой записи с обратными кавычками в лексере нет;
единственная грамматическая форма — `quote { ... }`.) При компиляции
`Quote(t)` понижается в `skip()` — эффекты внутренней тактики не
срабатывают до тех пор, пока её не выполнит соответствующий `unquote`.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` подставляет цитированную тактику в текущий контекст
доказательства и выполняет её. Инвариант прямого-обратного преобразования
`Unquote(Quote(t)) ≡ t` обеспечивается структурно функцией
`compile_tactic`, которая напрямую снимает избыточные обёртки
quote/unquote.

### 5.3 `goal_intro` и `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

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

`goal_intro` снимает снимок текущей цели доказательства в локальный
дескриптор, который можно инспектировать или передавать вспомогательным
тактикам; `hypotheses_intro` снимает снимок локального списка гипотез.
Последующие тактики, преобразующие состояние доказательства, не изменяют
задним числом уже снятый снимок.

---

## 6. Доказательства и тактики с учётом аксиом фреймворков {#6-framework-axiom-aware-tactics}

Размещайте атрибуты `@framework(id, "citation")` у объявлений `axiom`,
`theorem`, `lemma` или `corollary` (`verum_fast_parser` в настоящее время
отбрасывает внешние атрибуты у элементов `tactic`, а команда
`verum audit --framework-axioms` проверяет объявления `Theorem`, `Lemma`,
`Corollary` и `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Идентификатор фреймворка в `@framework(id, "citation")` является
незакавыченным идентификатором (а не строковым литералом). Чтобы
проинспектировать все цитирования фреймворков в проекте и отследить,
какие теоремы зависят от заданной аксиомы, выполните:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Модель доверия и правила цитирования описаны в разделе
[Аксиомы фреймворков](./framework-axioms.md).

---

## 7. Диагностика и профилирование {#7-diagnostics-and-profiling}

### 7.1 Диагностика сбоя тактики {#7-1-tactic-failure-diagnostics}

Когда тактика не может закрыть цель, верификатор сообщает о сбившемся
шаге тактики вместе с остаточной целью и гипотезами в области видимости:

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

### 7.2 Профилирование времени верификации {#7-2-profiling-verification-time}

Используйте `--profile-obligation` для инспекции времени верификации
каждого обязательства (включая доказательства теорем и проверки
контрактов), а также `verum smt-stats` для получения агрегированной
статистики решателей и теорий:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Модульная упаковка тактик {#8-modular-tactic-packaging}

Чтобы разделять семейство предметно-ориентированных тактик между
модулями или когами, объявите параметризованные элементы `tactic` в
выделенном модуле и реэкспортируйте их через `public mount`:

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

Нижестоящие модули подключают всё семейство с помощью
`mount my_cog.ring_tactics.*;`, точно так же, как `core.proof.tactics`
реэкспортирует восемь своих подмодулей.

---

## 9. Тестирование тактик {#9-testing-tactics}

Проверяйте вспомогательные функции состояния доказательства обычными
функциями `@test`, а пользовательские объявления `tactic` — на
репрезентативных объявлениях `theorem`:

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

Запускайте модульные тесты через `verum test` (с фильтрацией по `--filter`)
и верифицируйте теоремы, закрываемые тактиками, через `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Рекомендации по написанию {#10-authoring-guidelines}

Делайте пользовательские тактики предсказуемыми и удобными в поддержке,
следуя пяти практическим правилам:

1. **Защищайте циклы `repeat`.** Неограниченный `repeat { smt }`
   может зациклиться на неразрешимых целях; предпочитайте завершающиеся
   шаги упрощения или оборачивайте шаги, которые могут завершиться
   неудачей, в `try { ... } else { ... }` (учтите, что ограниченный
   `repeat(n)` зарезервирован в EBNF и пока не разбирается парсером).
2. **Избегайте хрупкой привязки к именам гипотез.** Пользователи
   переименовывают локальные связывания; предпочитайте тактики, ищущие
   по форме утверждения (`assumption`, `contradiction`, `rewrite`), а не
   жёстко заданным именам локальных переменных.
3. **Сохраняйте тактики чистыми.** Тактики выполняются во время
   элаборации и поиска доказательств; не полагайтесь на внешний ввод-вывод
   или скрытое изменяемое состояние.
4. **Возвращайте понятные причины сбоя.** Вызывая `fail(...)`,
   указывайте отсутствующую предпосылку или неподдерживаемую форму цели,
   чтобы вызывающая сторона могла отреагировать на диагностику.
5. **Всегда цитируйте аксиомы фреймворков.** Каждый маркер
   `@framework(id, "citation")` обязан содержать непустую строку ссылки;
   некорректно оформленные маркеры не проходят `verum audit --framework-axioms`.

---

## 11. Структура библиотеки тактик стандартной библиотеки {#11-stdlib-tactic-library-layout}

Стандартная библиотека тактик (`core/proof/tactics/`) организована в
**восьми** тематических файлах, объявляющих **56** тактик (все публично
реэкспортируются через `core/proof/tactics/mod.vr`):

| Файл | Тактики | Количество |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Итого: **56 объявленных тактик** в **8 файлах**.
Директива `mount core.proof.tactics.*;` вводит в область видимости всю
библиотеку целиком; когда нужно только одно семейство, идиоматично
использовать тематический импорт, например
`mount core.proof.tactics.arithmetic.*;`.

Предметные алгебраические, категорные и HoTT-тактики (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`, `category_simp`,
`functor_law`, `cubical`, `descent_check`, `topos_simp`, `homotopy`,
`oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)
дополнительно находятся в `core.math.tactics`.

---

## 12. Реестр пакетов тактик {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` связывает имена тактик
на уровне зависимостей когов, а не в виде жёстко зашитых интринсиков
компилятора. Он обслуживает четыре области видимости потребителей:

1. **Стандартная библиотека (область `Stdlib`)** — `core.proof.tactics.*`.
2. **Пользовательский проект (область `Project`)** — локальные объявления
   `tactic` в `.vr`-файлах текущего проекта.
3. **Импортированные коги (область `ImportedCog`)** — сторонние пакеты
   тактик, добавленные в манифест проекта (например, через
   `verum deps add <package>`).
4. **CLI верификатора** — разрешение имён для ссылок на тактики в
   сценариях доказательств.

### 12.1 Затенение {#12-1-shadowing}

Поиск просматривает области видимости в детерминированном порядке
приоритета:

```text
Project > ImportedCog (порядок регистрации) > Stdlib
```

Побеждает первое совпадение. Локальная тактика проекта затеняет
одноимённую тактику из импортированного кога или стандартной библиотеки,
а среди импортированных когов детерминированно побеждает пакет,
зарегистрированный раньше.

### 12.2 Повторная регистрация и конфликты областей {#12-2-duplicate-registration-and-scope-conflicts}

Повторная регистрация одной и той же пары `(package, name)` возвращает
ошибку `E701 duplicate_tactic_registration`. Регистрация пакета в двух
разных областях (например, один раз как `Project` и один раз как
`Stdlib`) возвращает ошибку `E702 package_scope_conflict`.

---

## 13. См. также {#13-see-also}

- [Доказательства](./proofs.md) — встроенные тактики и синтаксис
  структурированных доказательств.
- [Инструментарий → Каталог тактик](../tooling/tactic-catalogue.md) — 12
  алгебраических законов комбинаторов и подкоманды CLI `verum tactic`.
- [Доверенное ядро](./trusted-kernel.md) — правила ядра, проверяющие
  нативные термы доказательств.
- [Аксиомы фреймворков](./framework-axioms.md) — явные ссылки доверия,
  проверяемые по корпусу при аудите.
- [Справочник → тактики](../reference/tactics.md) — синтаксический
  справочник по блокам `proof by …`.
