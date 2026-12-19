---
sidebar_position: 3
title: Огляд мови
description: "Документація Verum: огляд мови."
locale: "uk"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/uk/docs/getting-started/tour"
---

# Огляд мови {#language-tour}

Дванадцять хвилин. Дванадцять можливостей. Без зайвої води. Швидкий огляд синтаксису —
кожен фрагмент є справжнім кодом Verum, а не псевдокодом, проте деякі з них
навмисно скорочені, щоб утримати фокус на конкретній можливості (наприклад,
асинхронний приклад опускає власні допоміжні типи). Сприймайте цю сторінку
як мапу, а не як джерело для копіювання; переходьте до пов'язаного розділу
за посиланням нижче, щоб ознайомитися з повною, опрацьованою версією.

## 1. Типи та функції {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` оголошує тип-запис.
- Тіла функцій є виразами; повертається останній вираз.
- Без крапки з комою в кінці виразу повернення.

## 2. Сумарні типи {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` оголошує сумарний тип.
- `Heap<T>` — це власна алокація в купі. `Tree<T>` є самореферентним
  і тому опосередкованим.
- `match` за сумарним типом із прив'язкою решти полів через `..`.

## 3. Узагальнення та протоколи {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` — це інтерфейс.
- `implement<T: Bound> P for X { ... }` надає реалізацію.
- `&Self` — це тип отримувача; без зайвого `self:`.

## 4. Типи-уточнення {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT доводить уточнення для результату
}
```

Предикати уточнення є частиною типу. Вони перевіряються на межах,
де значення переходять із необмежених в уточнені, і стираються
під час виконання, якщо доведення успішне. Маршрутизатор можливостей SMT
(`verum_smt.BackendSwitcher`) обирає бекенд — окремий адаптер або
портфоліо — на основі суміші теорій предиката.

## 5. Трирівневі посилання {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* перевірка CBGR 1.2–1.7 нс (виміряно) */ }
fn proven (x: &checked T) { /* 0 нс — перевірено компілятором */ }
fn escape (x: &unsafe T)  { /* 0 нс — під вашу відповідальність */ }
```

Почніть із `&T`. Профілюйте. Коли аналіз втечі (escape analysis) доводить,
що посилання не може стати висячим, підвищте його до `&checked T`.
Використовуйте `&unsafe T` лише тоді, коли маєте зобов'язання, яке компілятор
не може перевірити, і ви готові підтвердити його інспекцією коду.
Перевірка CBGR (посилання з поколіннями та повноваженнями) міститься у `verum_cbgr`
і сьогодні займає 1,2–1,7 нс за цільового показника проєктування 15 нс.

## 6. Явні контексти {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Жодних глобальних змінних. Жодних `@Autowired`. Контексти оголошуються в сигнатурі,
поширюються графом викликів і стираються за статичного розв'язання.

## 7. Асинхронність + структурована конкурентність {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` та `.await`.
- `nursery { ... }` — це область видимості структурованої конкурентності: усі породжені
  задачі завершуються або скасовуються перед виходом із `nursery`.
- Контексти автоматично передаються крізь `spawn`.

## 8. Верифікація {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` — це постумова.
- `invariant` і `decreases` дають змогу довести цикл автоматично.
- `@verify(formal)` запитує верифікацію на рівні SMT.

## 9. Залежні типи та кубічна HoTT {#9-dependent-types-and-cubical-hott}

```verum
/// Залежна пара: список, індексований довжиною.
type Vec is n: Int, data: [Int; n];

/// Залежна функція: тип повернення залежить від значення аргументу.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// Тип шляху з кубічної HoTT — пропозиційна рівність є типом.
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Σ-типи (`n: Int, data: [Int; n]`), Π-типи (`[Int; n]`, де `n` —
значення) та Path-типи (`HottPath<T>(x, y)` — тип шляхів від
`x` до `y`) співіснують із типами-уточненнями та рештою поверхневої
мови. Шар HoTT ядра (`Transport`, `HComp`, `Glue`) під'єднано
до відповідних правил редукції у `verum_smt.cubical_tactic`.

:::caution{title="Половина з Path-типами ще не компілюється"}

Наведений вище блок із `HottPath` / `refl` / `I` — це запланований поверхневий синтаксис, а не
робочий приклад. Якщо скопіювати його дослівно у файл і запустити, компіляція зупиниться на
перевірці типів:

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**Проблема в поставленій стандартній бібліотеці, а не в можливості мови.** Та сама конструкція,
записана безпосередньо у вашому файлі, компілюється і виконується:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

Сприймайте це як спосіб *побачити опкоди в роботі*, а не як повноцінний Path-тип:
`let x: Int = myrefl(7);` також приймається і виконується — виводячи
`nil`, а не `7`. (Звичайний тип відхиляє такий самий рядок: `let x: Int =
wrap(7);` над записом `Wrapped` видає `expected 'Int', found 'Wrapped'`.)
Механізм виведення типів
не має гілки для цих імен, тож оголошений тип повернення ніколи не
звіряється з тілом — це та сама відсутня частина, через яку падає імпортована
версія, просто тут помилка минає тихо замість явного збою.

(Це компілюється з `warning<E0410>: unknown meta-function` на кожному
`@builtin_*` — реєстру відомих метафункцій парсера про них ще не
повідомили — і все одно виконується.)

Проблема стосується архівованого `core.math.hott.refl`, чий збережений
тип повернення повертається як `Unit`: перевірте це безпосередньо через `let x: Int =
refl(7);`, і відповіддю буде `expected 'Int', found 'Unit'`. Решта
механізму вже на місці — кодогенерація зв'язує виклики `@builtin_*`
із підопераціями VBC `CubicalExtended`, інтерпретатор реалізує дванадцять
із них, а `verum_smt.cubical_tactic` оперує цими типами.

Σ-типи, Π-типи, `Vec` і `replicate` у тому самому блоці не зачеплені
й виконуються.

Це обмеження стосується архівованої сигнатури `core.math.hott.refl`;
саме оголошення в сирцевому коді не гарантує, що імпортований тип
повернення зберігається.

:::

## 10. Аксіоми фреймворків {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ НІДЕ НЕ ОГОЛОШЕНО в
//                                              core/. `Site` — реальний; назва
//                                              аксіоми — ні.

/// Теорема, що використовує Lurie HTT 6.2.2.7 як довірений постулат.
/// Залежність автоматично виявляється у `verum audit --framework-axioms`.
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` позначає аксіоми, обґрунтування яких
походить із зовнішньої математики (Lurie HTT, Schreiber DCCT, реконструкція
Конна, класифікація Петца, теорія катастроф Арнольда–Мазера,
когерентність Баеса–Долана). Шість пакетів стандартної бібліотеки постачають 36 аксіом
із посиланнями на джерела. Запустіть `verum audit --framework-axioms`, щоб перелічити
межу довіри будь-якого корпусу доведень — жодних прихованих постулатів.

## 11. Метапрограмування {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` генерує реалізації з прозорим, детермінованим
  розкриттям.
- `meta fn` виконується під час компіляції; `quote { ... }` гігієнічно
  будує AST.

## 12. Довірене ядро {#12-the-trusted-kernel}

Усе перелічене вище — тактики, доведення через SMT, кубічні редукції,
аксіоми фреймворків, код, згенерований `@derive`, — зрештою породжує
терм доведення. Цей терм доведення повторно перевіряє `verum_kernel` —
ядро в стилі LCF, яке є **єдиним** довіреним перевіряльником у стеку
Verum. Воно утримується в межах бюджету аудиту одним рецензентом за
одну сесію й постачається з розгалуженим набором модульних тестів, що фіксують кожне
правило типізації.

```bash
$ verum audit --framework-axioms    # перелічити межу довіри
$ cargo test -p verum_kernel        # повторно запустити набір тестів TCB
```

Помилка деінде поза межами ядра проявляється як «відхилено коректну
програму» або «не вдалося відтворити сертифікат», і ніколи як «прийнято
хибну теорему». Див. **[Архітектура → довірене ядро](/uk/docs/architecture/trusted-kernel)**.

## Куди далі {#where-to-next}

Кожна описана вище можливість має окремий розділ:

- **Типи**: [/docs/language/types](/uk/docs/language/types)
- **Типи-уточнення**: [/docs/language/refinement-types](/uk/docs/language/refinement-types)
- **Залежні типи**: [/docs/language/dependent-types](/uk/docs/language/dependent-types)
- **Посилання та пам'ять**: [/docs/language/memory-model](/uk/docs/language/memory-model)
- **Система контекстів**: [/docs/language/context-system](/uk/docs/language/context-system)
- **Асинхронність**: [/docs/language/async-concurrency](/uk/docs/language/async-concurrency)
- **Поступова верифікація** (9 стратегій, 2-рівнева диспетчеризація): [/docs/verification/gradual-verification](/uk/docs/verification/gradual-verification)
- **Кубічна теорія та HoTT**: [/docs/verification/cubical-hott](/uk/docs/verification/cubical-hott)
- **Аксіоми фреймворків** (межа довіри): [/docs/verification/framework-axioms](/uk/docs/verification/framework-axioms)
- **Довірене ядро** (TCB у стилі LCF): [/docs/architecture/trusted-kernel](/uk/docs/architecture/trusted-kernel)
- **Метапрограмування**: [/docs/language/meta/overview](/uk/docs/language/meta/overview)
