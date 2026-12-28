---
sidebar_position: 10
title: Каталог тактик
description: Каждая встроенная тактика — сигнатуры, семантика и когда какую применять.
locale: "ru"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/ru/docs/reference/tactics"
---

# Каталог тактик {#tactic-catalogue}

Тактики — это «глаголы» DSL доказательств Verum. Тактика преобразует состояние
доказательства — ноль или более открытых целей, каждая со своим контекстом гипотез —
в новое состояние доказательства. Конструкция `proof by T` завершается успешно, когда `T` сводит
состояние доказательства к нулю целей.

Эта страница представляет собой справочник по каждой **встроенной** тактике. Синтаксис
DSL описан в [DSL доказательств](/ru/docs/language/proof-dsl).

Грамматика:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Быстрый старт {#quick-start}

Доказывайте арифметические тождества автоматически с помощью `proof by auto`
внутри объявлений `theorem` наряду с исполняемой функцией `fn main()`:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Тривиальные тактики {#trivial-tactics}

### `trivial` {#trivial}

Решает цели, истинные по определению: `true`, `0 <= 0`,
`forall x: Unit. x == ()` и простые рефлексивные равенства.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Закрывает цель, если она **в точности** совпадает с одной из текущих гипотез.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Закрывает любую цель, если среди гипотез присутствует логическое противоречие
(например, `h: False`, или `a > b` одновременно с `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Тактики введения {#introduction-tactics}

### `intro` {#intro}

Вводит одну переменную или гипотезу из цели:

- `forall x: T. P(x)` → `P(x)` с `x: T` в контексте.
- `P -> Q` → цель становится `Q` с `h: P` в контексте.

```text
// Цель: forall n: Int. n == n
proof {
    intro n;
    // Теперь: n: Int, цель: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Повторяет `intro`, пока цель не перестанет быть `forall` или
импликацией. Типичный начальный шаг.

### `exact(term)` {#exact-term}

Предоставляет точный терм доказательства — используется, когда у вызывающего есть свидетель.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Применяет лемму или гипотезу. Сопоставляет цель с заключением
леммы; оставшиеся посылки становятся новыми подцелями. Бэкенд тактик
подставляет одни и те же выведенные аргументы в заключение и в каждую посылку.
Выведены могут быть только объявленные параметры леммы; имена функций и предикатов
остаются фиксированными. Явные аргументы сохраняют структуру своего выражения и должны
соответствовать объявленной арности. Их нельзя заменить другими выведенными значениями,
чтобы подогнать под цель. Экзистенциальные связыватели не являются универсально инстанцируемыми
параметрами леммы.

```text
// Цель: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Тактики упрощения {#simplification-tactics}

### `simp` {#simp}

Упроститель на основе переписывания. Применяет встроенный набор лемм упрощения
и равенства из области видимости до достижения неподвижной точки.

```text
proof by simp
```

`simp` — первое средство, которое стоит попробовать для алгебраических тождеств, тривиальных
контейнеров и лемм стандартной библиотеки.

В Verum нет синтаксиса вызова с именованными аргументами; чтобы передать в
упрощение дополнительные леммы, используйте `simp_with([lemma1, lemma2])`.
Бэкенд тактик отклоняет `simp at hypothesis` до тех пор, пока не сможет проверить
преобразование именно этой гипотезы; он не подменяет запрошенную операцию
развёртыванием или упрощением цели.

### `unfold(name)` {#unfold-name}

Раскрывает определение на один шаг. Полезно, когда `simp` отказывает из-за
непрозрачности:

```text
proof {
    unfold is_sorted;          // раскрыть предикат
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Переписывает цель слева направо по заданному равенству (`rewrite` или его
короткий псевдоним `rw`). Для переписывания справа налево (в обратную сторону)
поставьте `<` перед термом равенства (`rewrite < eq`). Необязательная оговорка
`at hyp` нацеливает переписывание на гипотезу там, где это поддерживается бэкендом доказательств:

```text
proof {
    rewrite add_comm(a, b);    // заменяет `a + b` на `b + a`
    rewrite < add_zero(a);     // обратное направление
    simp
}
```

## Арифметические тактики {#arithmetic-tactics}

### `omega` {#omega}

Разрешающая процедура для **арифметики Пресбургера** — линейной целочисленной
арифметики с +, −, умножением на константу, <, ≤, =, ≠ и кванторами.

Решает:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Не** решает нелинейные цели (`a * b == b * a` может завершиться неудачей,
`a * a >= 0` не решается). Для них используйте `ring`.

### `ring` {#ring}

Решает равенства в коммутативных кольцах — полиномиальные тождества в
`Int`, `Float`, `Rational` и пользовательских кольцах.

```verum
proof by ring          // для (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Аналогично `ring`, но над полями — допускает деление на ненулевое значение. Требует
гипотез о том, что знаменатели отличны от нуля.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Структурные тактики {#structural-tactics}

### `induction(target)` {#induction-target}

Устаревший бэкенд тактик поддерживает индукцию по знаковым целым числам. Он создаёт
обязательства в нуле, в `k + 1` для неотрицательных `k` и в `k - 1` для
неположительных `k`. Предусловия теоремы подставляются в каждую цель;
они не предоставляются на несвязанном предшественнике.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Каждому сгенерированному обязательству нужна ветвь. Записанные доказательства ветвей проверяются
независимо от того, является ли исходная цель автоматически разрешимой. `have` должно
быть доказано из фактически сгенерированного контекста; оно не может выдумать гипотезу
индукции. Именованные шаблоны конструкторов, общая структурная индукция, сильная
индукция и фундированная индукция требуют проверенных типизированных элиминаторов, которых
этот бэкенд пока не предоставляет, и потому явно отклоняются.

### `cases(target)` {#cases-target}

Именованная тактика может разбивать булев параметр или дизъюнктивную гипотезу.
Структурированные случаи используют литеральные шаблоны без связывателей или явные предикаты.
Они должны доказать покрытие охранных условий и установить исходное заключение в
каждой ветви. Шаблоны со связывателями и конструкторами требуют отдельного типизированного
свидетельства соответствия.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Тяжёлый структурный поиск — пробует `intro`, `cases`, `simp`,
`assumption` и ограниченный набор применений лемм. Лучше всего подходит, когда
`auto` недостаточно сильна, но цель всё ещё пропозициональна или
имеет простые кванторы.

## Автоматизация {#automation}

### `auto` {#auto}

Основная рабочая лошадка. Комбинирует `intros`, `simp`, `assumption`, `omega` и
ограниченный поиск по леммам в области видимости. Используется по умолчанию, когда для функции
с `@verify(formal)` не указана тактика.

`auto` не принимает **параметров** — `tactic auto() { auto }`. Не существует
настроек `depth`, `lemmas` или `timeout`, которые можно передать, и в языке вообще нет
формы вызова с именованными аргументами: `arg_list` в `grammar/verum.ebnf` — это
список выражений, поэтому `auto(depth = 8)` разбирается как присваивание `depth = 8`
и падает с ошибкой `unbound variable: depth`.

Принятый в библиотеке способ варьировать тактику — это **отдельная тактика**, а не
набор опций: `simp()` рядом с `simp_with(lemmas)`, `intro()` рядом с
`intro_as(name)`, `destruct(var)` рядом с `destruct_as(...)`. Чтобы включить
в поиск дополнительные леммы, перечислите их явно:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Передаёт цель слою SMT — одиночному адаптеру или портфелю решателей,
выбираемому маршрутизатором. См.
[verification/smt-routing](/ru/docs/verification/smt-routing).

```text
proof by smt
```

`smt` также не принимает параметров — `tactic smt() { smt }`. Бэкенд,
логика и таймаут — решение маршрутизатора, а не аргумент вызова; см.
[verification/smt-routing](/ru/docs/verification/smt-routing), чтобы узнать, что
ими управляет.

## Кубическая теория типов {#cubical-type-theory}

### `cubical` {#cubical}

Решает равенства средствами кубического рассуждения: `transport`, `hcomp` и
законы когерентности в кубической теории типов. Требуется для доказательств, использующих
пути `HottPath<T>(a, b)`.

См. [verification/cubical-hott](/ru/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Теория категорий {#category-theory}

### `category_simp` {#categorysimp}

Упрощает коммутативные диаграммы и категориальные тождества. Знает
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, законы функторов, законы монад,
законы сопряжений.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Объявлена в `core.math.tactics` как `tactic category_law<C: Category>()`
(без параметра-значения). Диспетчеризуется автоматически по категориальной цели —
применяя законы тождества, ассоциативности и функтора/монады без аргумента
с именем закона.

### `descent_check` {#descentcheck}

Проверяет, что конструкция над категорией покрытий когерентна — используется
в контекстах верификации теории пучков и теории схем.

## Комбинаторы {#combinators}

### `;` (последовательное выполнение) {#sequencing}

Выполняет тактики по порядку. Типичный приём:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Если `t` завершается неудачей (оставляет цели без изменений или выдаёт ошибку), вместо неё запускает `t2`.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Сокращение для `try { t } else { trivial }` — никогда не завершается неудачей, даже если `t`
ничего не сделала.

### `repeat { t }` и `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` применяет `t`, пока она не перестанет давать прогресс
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Ограниченная форма `repeat(n) { t }`
зарезервирована в `grammar/verum.ebnf` и пока не принимается ни
`verum_fast_parser`, ни вычислителем тактик.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Пробует каждую `t_i` по порядку; побеждает первая успешная. Если все
завершились неудачей, `first` завершается неудачей.

```text
proof by first {
    omega ;         // дёшево, часто срабатывает
    ring ;
    smt             // тяжёлое последнее средство
}
```

### `all_goals { t }` {#allgoals-t}

Применяет `t` к каждой подцели, порождённой предыдущей тактикой:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Реализованная неиндексированная форма применяет `t` к активной цели. Индексированный
выбор по явному стеку целей не поддерживается этим интерфейсом
тактик; не полагайтесь на `focus(i)` для выбора ветви. Используйте явные проверяемые
тела ветвей, когда разным ветвям требуются разные свидетельства.

## Пользовательские тактики {#user-defined-tactics}

:::caution{title="Тело tactic разбирается парсером, но не проверяется"}

Разрешение имён и проверка типов не заходят внутрь тела
`tactic`. Одни и те же две строки отклоняются внутри `fn` и принимаются
внутри `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // принято, rc=0
    let best: Int = "not an int";                 // принято, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Ловятся только синтаксические ошибки — парсер действительно заходит в тело. Так что
чистый прогон `verum check` по файлу, содержащему тактику, ничего не говорит о том,
на что ссылается тело тактики и сходятся ли в нём типы. Воспринимайте
тела тактик на этой странице как иллюстрации формы и не рассчитывайте на
помощь компилятора при написании собственных.

:::

`tactic name<generics>(params) { body }` объявляет тактику, которая
комбинирует встроенные и пользовательские тактики. Тактики полиморфны,
типизированы и структурированы — они могут принимать типизированные параметры со значениями по умолчанию,
открытые переменные типов и строить поиск доказательства с помощью `let`, `match`,
`if` и `fail` в дополнение к обычным комбинаторам.

### Минимальная форма {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Обобщённые тактики {#generic-tactics}

Тактики могут быть параметризованы по типам — это необходимо, чтобы написать тактику один раз
и применять её ко всем моделям теории:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Аргументы типов передаются в угловых скобках в точках вызова:
`category_law<C>()`, `functor_law<F.Source>()`.

### Типизированные параметры {#typed-parameters}

Параметры принимают как классические формы *родов* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`), так и любой конкретный тип.
Необязательное значение по умолчанию задаётся через `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle не является зарегистрированной метафункцией"}

`@llm_oracle` не зарегистрирована в `verum_ast::meta_fn::REGISTRY`. В обычной
позиции выражения вызов неизвестной функции `@name(...)` отклоняется с ошибкой
`error<E0410>: unknown meta-function`. Внутри тела `tactic` (например, в
`core/math/tactics.vr`, где используется `TacticProp`) тело разбирается без
проверки типов. Воспринимайте блок выше как предполагаемую форму тактики-оракула;
таблица родов параметров ниже остаётся в силе.
:::

| Род параметра  | Значение                                                    |
|----------------|-------------------------------------------------------------|
| `Expr`         | Любое выражение — связывается как есть, подставляется в тело|
| `Type`         | Выражение типа                                              |
| `Tactic`       | Тактика высшего порядка (тактика, принимающая тактики)      |
| `Hypothesis`   | Простой идентификатор, ссылающийся на гипотезу в области видимости |
| `Int`          | Целочисленный литерал                                       |
| `Prop`         | Высказывание первого класса                                 |
| *любой тип*    | Произвольный типизированный параметр — `Float`, `List<T>`, `Maybe<U>`, … |

### Структурированные тела тактик {#structured-tactic-bodies}

Тела тактик — это не только последовательности комбинаторов: они могут пробрасывать
локальное состояние и ветвиться по значениям:

- `let name: T = expr;` — локальное связывание, аналогичное монадическому
  `let x ← …` в Lean. Связанное значение доступно остальной части последовательности
  тактик.
- `match scrutinee { P => tactic, … }` — ветвление по сопоставлению с образцом;
  каждая ветвь представляет собой полноценное выражение тактики.
- `if cond { t1 } else { t2 }` — условное выполнение тактики.
- `fail("reason")` — прерывает эту ветвь доказательства с диагностикой; передаёт
  управление охватывающим комбинаторам `try`/`first` для восстановления.

### Грамматика {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Шпаргалка: какую тактику выбрать {#cheat-sheet-when-to-reach-for-which}

| Тип цели                                    | Пробовать первой | Запасной вариант   |
|---------------------------------------------|------------------|--------------------|
| Тривиальное равенство                       | `trivial`        | —                  |
| `H ⊢ H`                                     | `assumption`     | —                  |
| Линейная целочисленная арифметика           | `omega`          | `smt`              |
| Полиномиальное тождество                    | `ring`           | `field`, `smt`     |
| Индукция по знаковым целым                  | `induction`      | `auto` на каждом порождённом обязательстве |
| Однократный разбор случаев                  | `cases`          | `blast`            |
| Переписывание по известной лемме            | `rewrite`        | `simp_with([...])` |
| Раскрытие именованного определения          | `unfold`         | `simp`             |
| Неизвестно — общая теория SMT               | `smt`            | `auto`             |
| Кубический путь / HoTT                      | `cubical`        | —                  |
| Закон категории / функтора / монады         | `category_simp`  | `category_law`     |
| «У меня есть свидетель»                     | `exact`          | `apply`            |
| «Устранить кванторы всеобщности и импликации» | `intros`       | `auto`             |
| Не знаю — пусть движок сам попробует        | `auto`           | `smt`, `blast`     |

## См. также {#see-also}

- **[DSL доказательств](/ru/docs/language/proof-dsl)** — объявления theorem/lemma/axiom,
  `calc`, структурированные доказательства.
- **[verification/smt-routing](/ru/docs/verification/smt-routing)** — как
  `smt` выбирает между одиночным адаптером и портфелем решателей.
- **[verification/cubical-hott](/ru/docs/verification/cubical-hott)** —
  подробнее о тактике `cubical`.
- **[cookbook/calc-proofs](/ru/docs/cookbook/calc-proofs)** — примеры
  цепочек `calc`.
