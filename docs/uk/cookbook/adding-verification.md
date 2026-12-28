---
title: "Додавання @verify(formal) до наявної функції"
description: "Поступове підняття звичайної функції щаблями верифікації."
locale: "uk"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/uk/docs/cookbook/adding-verification"
---

# Додавання `@verify(formal)` {#adding-verify-formal}

Наявний код уже отримує `@verify(static)` — аналіз потоку даних + CBGR +
базові уточнення. Ось як підняти одну функцію до рівня SMT.

## Швидкий старт {#quick-start}

Підніміть допоміжну функцію `clamp` до `@verify(formal)` за допомогою
уточнення параметра (`hi: Int { self >= lo }`) та клауз післяумов
(`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Рівні верифікації та клаузи циклів {#verification-levels-summary}

| Анотація / клауза | Що перевіряє | Типова вартість | Коли використовувати |
|---|---|---|---|
| `@verify(runtime)` | Генерує лише перевірки часу виконання (без виклику SMT) | 0 мс компіляції | Раннє прототипування та динамічні межі |
| `@verify(static)` | Аналіз потоку даних, CBGR і структурні перевірки типів | &lt; 1 мс | Повсякденні функції (швидкий шлях за замовчуванням) |
| `@verify(fast)` | Маршрутизований за можливостями SMT із коротким таймаутом (`unknown` не блокують) | ~1–10 мс | Швидке ітеративне редагування зі зворотним зв’язком |
| `@verify(formal)` | Повне SMT-доведення `requires`, `ensures` та уточнень | ~5–100 мс | Продакшн-інваріанти та бізнес-логіка |
| `@verify(thorough)` / `reliable` / `certified` | Портфоліо-перегони, перехресна згода розв’язувачів і сертифікати, перевірені ядром | 50 мс – секунди | Критичні до безпеки парсери, криптографія та алокатори |
| `invariant <pred>` / `decreases <expr>` | Індуктивний інваріант циклу + строга міра завершуваності | Доводиться разом із `@verify(formal)`+ | Кожен цикл усередині формально верифікованої функції |

### Початкова точка {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Крок 1 — задайте міжпараметричний інваріант {#step-1-state-the-cross-parameter-invariant}

Щоб `clamp` мав сенс, потрібна умова `hi >= lo`. Закодуйте її:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Сторона виклику, яка не може довести `hi >= lo`, тепер отримає помилку компіляції.

### Крок 2 — додайте післяумову {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Крок 3 — увімкніть SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Збирання та верифікація:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Готово — маршрутизатор можливостей передав задачу на рівень SMT, і післяумову
доведено для кожної гілки.

### Підвищення рівня для циклу — додайте інваріанти {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Три складники:

- **`invariant`** виконується на вході в цикл і після кожної ітерації.
- **`decreases`** строго зменшується на кожній ітерації — доводить завершуваність.
- Інваріант + умова виходу з циклу `!(i < n)` тягнуть за собою післяумову.

### Перехід до ретельної та перехресної верифікації {#graduating-to-thorough-and-cross-solver-verification}

Для критичного 1% вашого коду підніміться вище за `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** поєднує повну SMT-верифікацію з глибшою
  перевіркою інваріантів циклів і типів.
- **`@verify(reliable)`** перевіряє зобов’язання кількома адаптерами
  розв’язувачів і вимагає їхньої згоди; розбіжність призводить до провалу
  верифікації з діагностикою.

### Коли SMT не справляється {#when-smt-fails}

Типові причини збоїв і способи виправлення:

**"Timeout after 10000ms (limit 10000ms)"** (типовий тайм-аут — `10_000` мс): необмежений квантор, складна нелінійність
або предикат, який розв'язувач не може декомпозувати.

- Додайте проміжне твердження: `assert(helper_lemma());` — це розбиває
  доведення на частини.
- Винесіть складний предикат в іменовану відображену (reflected) функцію,
  яку розв'язувач зможе використовувати повторно.
- Підвищте рівень до `@verify(thorough)` (формальна верифікація + повна
  перевірка інваріантів) або `@verify(reliable)` (перехресна згода
  розв’язувачів), чи надайте явні підказки `lemma` та доведення на основі
  тактик через `@verify(proof)`.
- Обмежте квантори: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: розв'язувач знайшов вхідні дані, що порушують
контракт.

- Уважно прочитайте контрприклад — іноді хибний саме контракт,
  а не код.
- Або ж код містить помилку для випадку, який ви не врахували.

**"Cannot prove termination"**: відсутня або хибна клауза `decreases`.

- Підійде будь-яка фундована міра: `n - i`, `xs.len()`, або лексикографічні
  міри, розділені комою (`decreases xs.len(), ys.len()`).
- Для нестандартної рекурсії вкажіть `decreases measure_fn(&inputs)`.

### Порада щодо робочого процесу {#workflow-tip}

Починайте зі суворого режиму і за потреби послаблюйте:

```
@verify(runtime)      →   прототип; лише перевірки під час виконання
@verify(static)       →   типово; консервативний аналіз потоку даних
@verify(fast)         →   обмежений SMT
@verify(formal)       →   повне портфоліо SMT
@verify(proof)        →   користувацьке доведення тактиками
@verify(thorough)     →   formal + повні інваріанти
@verify(reliable)     →   перехресна згода розв’язувачів
@verify(certified)    →   сертифікат доведення, повторно перевірений ядром
```

І поступово просувайте елементи вниз списком у міру дозрівання коду.

### Дивіться також {#see-also}

- **[Поступова верифікація](/uk/docs/verification/gradual-verification)**
- **[Маршрутизація SMT](/uk/docs/verification/smt-routing)** — як обираються адаптери розв'язувачів.
- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)**
  — повний розбір з інваріантами циклів.
