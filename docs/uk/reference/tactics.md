---
sidebar_position: 10
title: Каталог тактик
description: Усі вбудовані тактики — сигнатури, семантика та коли яку застосовувати.
locale: "uk"
canonicalId: "reference/tactics"
canonicalSha256: "b5b69a0a81abae35"
slug: "/uk/docs/reference/tactics"
---

# Каталог тактик {#tactic-catalogue}

Тактики — це дієслова мови доведень (DSL) Verum. Тактика перетворює стан
доведення — нуль або більше відкритих цілей, кожна з яких має контекст гіпотез —
на новий стан доведення. `proof by T` завершується успішно, коли `T` зводить
стан доведення до нуля цілей.

Ця сторінка є довідником з усіх **вбудованих** тактик. Про синтаксис DSL
див. [DSL доведень](/uk/docs/language/proof-dsl).

Граматика:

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

## Тривіальні тактики {#trivial-tactics}

### `trivial` {#trivial}

Розв'язує цілі, які є істинними за визначенням: `true`, `0 <= 0`,
`forall x: Unit. x == ()`, а також прості рефлексивні рівності.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Закриває ціль, якщо вона **точно** збігається з однією з поточних гіпотез.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Закриває будь-яку ціль, якщо гіпотези містять логічну суперечність
(наприклад, `h: False`, або `a > b` разом з `a <= b`).

```verum
theorem ex_falso(p: Bool)
    given h: p
    given nh: !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Тактики введення {#introduction-tactics}

### `intro` {#intro}

Вводить одну змінну або гіпотезу з цілі:

- `forall x: T. P(x)` → `P(x)` із `x: T` у контексті.
- `P -> Q` → ціль стає `Q` із `h: P` у контексті.

```text
// Ціль: forall n: Int. n == n
proof {
    intro n;
    // Тепер: n: Int, ціль: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Повторює `intro`, доки ціль не перестане бути `forall` або
імплікацією. Поширений початковий крок.

### `exact(term)` {#exact-term}

Надає точний терм доведення — використовується, коли сторона виклику має свідка.

```verum
theorem refl<T>(x: T): Path<T>(x, x)
{
    proof by exact(path_refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Застосовує лему або гіпотезу. Зіставляє ціль із висновком
леми; решта засновків стають новими підцілями. Бекенд тактик
підставляє ті самі виведені аргументи у висновок і в кожен засновок.
Вивести можна лише оголошені параметри леми; імена функцій і предикатів
залишаються фіксованими. Явні аргументи зберігають свою структуру виразу та повинні
відповідати оголошеній арності. Їх не можна замінити іншими виведеними значеннями,
щоб підігнати під ціль. Зв'язувачі існування не є універсально інстанційованими
параметрами леми.

```text
// Ціль: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Тактики спрощення {#simplification-tactics}

### `simp` {#simp}

Спрощувач на основі переписування. Застосовує курований набір лем — *simp-леми*
— а також позначені користувачем переписування (`@simp`), доки не буде досягнуто нерухомої точки.

```text
proof by simp
```

`simp` — перше, що варто спробувати для алгебраїчних тотожностей, тривіальних
контейнерів і лем стандартної бібліотеки.

Параметризована форма: `simp(on = [lemma1, lemma2])` обмежує набір
лем; `simp(off = [lemma3])` виключає певні леми з набору за
замовчуванням. Бекенд тактик відхиляє `simp at hypothesis`, доки не зможе перевірити
перетворення саме цієї гіпотези; він не підмінює запитану операцію
розгортанням або спрощенням цілі.

### `unfold(name)` {#unfold-name}

Розгортає визначення на один крок. Корисно, коли `simp` відмовляє через
непрозорість:

```text
proof {
    unfold is_sorted;          // розгорнути предикат
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Переписує ціль зліва направо за вказаною рівністю. Справа наліво —
`rewrite(eq, ltr = false)`.

```text
proof {
    rewrite add_comm(a, b);    // замінює `a + b` на `b + a`
    simp
}
```

## Арифметичні тактики {#arithmetic-tactics}

### `omega` {#omega}

Процедура розв'язання для **арифметики Пресбургера** — лінійної цілочисельної
арифметики з +, −, множенням на константу, <, ≤, =, ≠ і кванторами.

Розв'язує:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i < n
```

**Не** розв'язує нелінійні цілі (`a * b == b * a` може завершитися невдачею,
`a * a >= 0` завершується невдачею). Для таких випадків використовуйте `ring`.

### `ring` {#ring}

Розв'язує рівності в комутативних кільцях — поліноміальні тотожності в
`Int`, `Float`, `Rational` та визначених користувачем кільцях.

```verum
proof by ring          // для (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Подібна до `ring`, але над полями — допускає ділення на ненульове значення. Вимагає
гіпотез про те, що знаменники не дорівнюють нулю.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    given h: c != 0.0
    ensures (a + b) / c == a/c + b/c
{
    proof by field
}
```

## Структурні тактики {#structural-tactics}

### `induction(target)` {#induction-target}

Успадкований бекенд тактик підтримує індукцію за цілими зі знаком. Він створює
зобов'язання в нулі, у `k + 1` для невід'ємних `k` та у `k - 1` для
недодатних `k`. Передумови теореми підставляються для кожної цілі;
вони не надаються на довільному попереднику.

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

Кожне породжене зобов'язання потребує гілки. Написані доведення гілок перевіряються
незалежно від того, чи є початкова ціль автоматично розв'язною. `have` має
бути доведене з фактичного породженого контексту; воно не може вигадати припущення
індукції. Іменовані шаблони конструкторів, загальна структурна індукція, сильна
індукція та фундована індукція потребують перевірених типізованих елімінаторів, яких
цей бекенд ще не надає, тому вони явно відхиляються.

### `cases(target)` {#cases-target}

Іменована тактика може розщепити булевий параметр або диз'юнктивну гіпотезу.
Структуровані випадки використовують літеральні шаблони без прив'язок або явні предикати.
Вони повинні доводити покриття варт і встановлювати початковий висновок у
кожній гілці. Шаблони зі зв'язувачами та конструкторами потребують окремого типізованого
свідчення відповідності.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Важкий структурний пошук — пробує `intro`, `cases`, `simp`,
`assumption` та обмежений набір застосувань лем. Найкраще підходить, коли
`auto` недостатньо сильна, але ціль все ще пропозиційна або має
прості квантори.

## Автоматизація {#automation}

### `auto` {#auto}

Робоча конячка. Компонує `intros`, `simp`, `assumption`, `omega` та
обмежений пошук серед лем у поточній області видимості. Використовується за замовчуванням,
коли функція з `@verify(formal)` не вказує тактику.

`auto` не приймає **жодних параметрів** — `tactic auto() { auto }`. Немає
налаштувань `depth`, `lemmas` або `timeout`, які можна було б передати, і в мові
взагалі немає форми виклику з іменованими аргументами: `arg_list` у `grammar/verum.ebnf` — це
список виразів, тому `auto(depth = 8)` розбирає `depth = 8` як
присвоєння й завершується помилкою `unbound variable: depth`.

У бібліотеці спосіб варіювати тактику — це **окрема тактика**, а не
набір опцій: `simp()` поруч із `simp_with(lemmas)`, `intro()` поруч з
`intro_as(name)`, `destruct(var)` поруч із `destruct_as(...)`. Щоб додати
додаткові леми до пошуку, назвіть їх явно:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Передає ціль на рівень SMT — до одного адаптера або до портфоліо,
обраного маршрутизатором. Див.
[verification/smt-routing](/uk/docs/verification/smt-routing).

```text
proof by smt
```

`smt` також не приймає параметрів — `tactic smt() { smt }`. Бекенд,
логіка та таймаут — це рішення маршрутизатора, а не аргумент виклику; див.
[verification/smt-routing](/uk/docs/verification/smt-routing), щоб дізнатися, що
ними керує.

## Кубічна теорія типів {#cubical-type-theory}

### `cubical` {#cubical}

Розв'язує рівності шляхом кубічного міркування: `transport`, `hcomp` і
закони когерентності в кубічній теорії типів. Потрібна для доведень за участю
шляхів `Path<T>(a, b)`.

Див. [verification/cubical-hott](/uk/docs/verification/cubical-hott).

```verum
theorem loop_equiv<T>(p: Path<T>(a, b))
    ensures transport(p, transport(p.inv(), x)) == x
{
    proof by cubical
}
```

## Теорія категорій {#category-theory}

### `category_simp` {#categorysimp}

Спрощує комутативні діаграми та категорні тотожності. Знає
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, закони функторів, закони монад,
закони спряжень.

```verum
theorem unit_law<F: Monad>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law(name)` {#categorylaw-name}

Застосовує конкретний категорний закон за іменем (наприклад,
`associativity`, `yoneda`, `kan_extension`).

### `descent_check` {#descentcheck}

Перевіряє когерентність побудови над категорією покриттів — використовується
в контекстах верифікації теорії пучків і теорії схем.

## Комбінатори {#combinators}

### `;`  (послідовне виконання) {#sequencing}

Виконує тактики по черзі. Поширена ідіома:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Якщо `t` завершується невдачею (залишає цілі без змін або повертає помилку), виконує `t2`.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Скорочення для `try { t } else { trivial }` — ніколи не зазнає невдачі, навіть якщо `t`
нічого не зробила.

### `repeat { t }` та `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

Застосовує `t`, доки вона не припинить давати прогрес. З обмеженням `n` — щонайбільше
`n` разів.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Пробує кожну `t_i` по черзі; перемагає перша успішна. Якщо всі
зазнають невдачі, `first` зазнає невдачі.

```text
proof by first {
    omega ;         // дешева, часто спрацьовує
    ring ;
    smt             // важкий останній засіб
}
```

### `all_goals { t }` {#allgoals-t}

Застосовує `t` до кожної підцілі, породженої попередньою тактикою:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Реалізована неіндексована форма застосовує `t` до активної цілі. Індексований
вибір у явному стеку цілей цією поверхнею тактик не підтримується;
не покладайтеся на `focus(i)` для вибору гілки. Використовуйте явні перевірені
тіла `case`, коли гілки потребують різних свідчень.

## Тактики, визначені користувачем {#user-defined-tactics}

:::caution{title="Тіло `tactic` розбирається, але не перевіряється"}

Розв'язання імен і перевірка типів не входять у тіло
`tactic`. Ті самі два рядки відхиляються всередині `fn` і приймаються
всередині `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // прийнято, rc=0
    let best: Int = "not an int";                 // прийнято, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Виловлюються лише синтаксичні пошкодження — парсер усе ж заходить у тіло. Тож
чистий прохід `verum check` над файлом, що містить тактику, нічого не говорить про
те, на що посилається тіло тактики або чи узгоджуються його типи. Сприймайте
тіла на цій сторінці як ілюстрації форми та не очікуйте допомоги компілятора
під час написання власних тактик.

:::

`tactic name<generics>(params) { body }` оголошує тактику, що
компонує вбудовані та визначені користувачем тактики. Тактики є поліморфними,
типізованими та структурованими — вони можуть приймати типізовані параметри зі
значеннями за замовчуванням, відкриті змінні типів і будувати пошук доведення через
`let`, `match`, `if` та `fail` на додачу до звичайних комбінаторів.

### Мінімальна форма {#minimal-form}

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

### Узагальнені тактики {#generic-tactics}

Тактики можна параметризувати типами — це незамінно, щоб написати один раз і
застосовувати до кожної моделі теорії:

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

Аргументи типів передаються в кутових дужках у точках виклику:
`category_law<C>()`, `functor_law<F.Source>()`.

### Типізовані параметри {#typed-parameters}

Параметри приймають як класичні *різновиди (kind)* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`), так і будь-який конкретний тип. Необов'язкове
значення за замовчуванням задається через `= expr`:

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

:::warning{title="`@llm_oracle` не є метафункцією, яку знає компілятор"}

Це ім'я ніде не оголошене в компіляторі, тому виклик
у наведеному вище блоці спричиняє

    warning<E0410>: unknown meta-function `@llm_oracle`

і вираз отримує тип `Unit`, який не уніфікується з
`Giry<Prop>` — тож приклад зупиняється на перевірці типів. Стандартна бібліотека
також викликає його, у `core/math/tactics.vr`, за вартою `@cfg(feature =
"llm_oracle")`, що вимкнена за замовчуванням. Сприймайте блок як заплановану
форму тактики-оракула; таблиця різновидів параметрів нижче лишається чинною.
:::

| Різновид параметра | Значення                                                            |
|--------------------|---------------------------------------------------------------------|
| `Expr`             | Будь-який вираз — прив'язується як є, підставляється в тіло        |
| `Type`             | Вираз типу                                                          |
| `Tactic`           | Тактика вищого порядку (тактика, що приймає тактики)               |
| `Hypothesis`       | Простий ідентифікатор, що посилається на гіпотезу в області видимості |
| `Int`              | Цілочисельний літерал                                               |
| `Prop`             | Твердження першого класу                                            |
| *будь-який тип*    | Довільний типізований параметр — `Float`, `List<T>`, `Maybe<U>`, … |

### Структуровані тіла тактик {#structured-tactic-bodies}

Тіла тактик — це не лише послідовності комбінаторів; вони можуть протягувати
локальний стан і розгалужуватися за значеннями:

- `let name: T = expr;` — локальна прив'язка, аналогічна монадичному
  `let x ← …` у Lean. Прив'язане значення доступне для решти
  послідовності тактики.
- `match scrutinee { P => tactic, … }` — розгалуження за шаблоном;
  кожна гілка є повноцінним виразом тактики.
- `if cond { t1 } else { t2 }` — умовне виконання тактики.
- `fail("reason")` — перериває цю гілку доведення з діагностикою; передає
  керування навколишнім комбінаторам `try`/`first` для відновлення.

### Граматика {#grammar}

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

## Шпаргалка: коли до чого звертатися {#cheat-sheet-when-to-reach-for-which}

| Тип цілі                                    | Спершу спробувати | Запасний варіант   |
|---------------------------------------------|-------------------|--------------------|
| Тривіальна рівність                         | `trivial`         | —                  |
| `H ⊢ H`                                     | `assumption`      | —                  |
| Лінійна цілочисельна арифметика             | `omega`           | `smt`              |
| Поліноміальна тотожність                    | `ring`            | `field`, `smt`     |
| Індукція за цілими зі знаком                | `induction`       | `auto` на кожному породженому зобов'язанні |
| Одноразовий розбір випадків                 | `cases`           | `blast`            |
| Переписування за відомою лемою              | `rewrite`         | `simp(on = [...])` |
| Розгортання іменованого визначення          | `unfold`          | `simp`             |
| Невідоме — загальна теорія SMT              | `smt`             | `auto(depth = 12)` |
| Кубічний шлях / HoTT                        | `cubical`         | —                  |
| Закон категорії / функтора / монади         | `category_simp`   | `category_law`     |
| «Я маю свідка»                             | `exact`           | `apply`            |
| «Усунути квантори загальності та імплікації»| `intros`          | `auto`             |
| Невідомо — просто дати рушієві спробувати   | `auto`            | `smt`, `blast`     |

## Див. також {#see-also}

- **[DSL доведень](/uk/docs/language/proof-dsl)** — оголошення theorem/lemma/axiom,
  `calc`, структуровані доведення.
- **[verification/smt-routing](/uk/docs/verification/smt-routing)** — як
  `smt` обирає між одним адаптером і портфоліо.
- **[verification/cubical-hott](/uk/docs/verification/cubical-hott)** —
  детально про тактику `cubical`.
- **[cookbook/calc-proofs](/uk/docs/cookbook/calc-proofs)** — приклади
  ланцюжків `calc`.
