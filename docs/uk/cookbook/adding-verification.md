---
title: "Додавання `@verify(formal)` до наявної функції"
description: "Поступове підняття звичайної функції щаблями верифікації."
locale: "uk"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/uk/docs/cookbook/adding-verification"
---

# Додавання `@verify(formal)` {#adding-verify-formal}

Наявний код уже отримує `@verify(static)` — аналіз потоку даних + CBGR +
базові уточнення. Ось як підняти одну функцію до рівня SMT.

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

Збирання:

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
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

### Перехід до портфельного режиму {#graduating-to-portfolio}

Для критичного 1% вашого коду:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Запускає кілька адаптерів розв'язувачів паралельно та підтверджує, що вони
погоджуються. ~2× до вартості компіляції для цієї однієї функції. Розбіжність →
збій CI з докладною діагностикою.

### Коли SMT не справляється {#when-smt-fails}

Типові причини збоїв і способи виправлення:

**"Timed out after 5000 ms"**: необмежений квантор, складна нелінійність
або предикат, який розв'язувач не може декомпозувати.

- Додайте проміжне твердження: `assert(helper_lemma());` — це розбиває
  доведення на частини.
- Винесіть складний предикат в іменовану відображену (reflected) функцію,
  яку розв'язувач зможе використовувати повторно.
- Підвищте рівень до `@verify(thorough)` — запускає в перегонах доступні
  адаптери розв'язувачів і пошук доведення на основі тактик паралельно;
  різні адаптери мають різні сильні сторони для нелінійної арифметики та
  рядків, тож перегони часто розблоковують складні цілі.
- Обмежте квантори: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: розв'язувач знайшов вхідні дані, що порушують
контракт.

- Уважно прочитайте контрприклад — іноді хибний саме контракт,
  а не код.
- Або ж код містить помилку для випадку, який ви не врахували.

**"Cannot prove termination"**: відсутня або хибна клауза `decreases`.

- Підійде будь-яка фундована міра: `n - i`, `xs.len()`, лексикографічний
  порядок пар `(xs.len(), ys.len())`.
- Для нестандартної рекурсії вкажіть `decreases measure_fn(&inputs)`.

### Порада щодо робочого процесу {#workflow-tip}

Починайте зі суворого режиму і за потреби послаблюйте:

```
@verify(runtime)      →   прототип; лише assert-перевірки
@verify(static)       →   типово; безплатно
@verify(formal)       →   анотуйте інваріанти; доводить рівень SMT
@verify(thorough)     →   критичний до безпеки код; кілька адаптерів
@verify(certified)    →   рівень ядра; потрібен терм доведення
```

І поступово просувайте елементи вниз списком у міру дозрівання коду.

### Дивіться також {#see-also}

- **[Поступова верифікація](/uk/docs/verification/gradual-verification)**
- **[Маршрутизація SMT](/uk/docs/verification/smt-routing)** — як обираються адаптери розв'язувачів.
- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)**
  — повний розбір з інваріантами циклів.
