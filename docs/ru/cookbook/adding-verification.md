---
title: Добавление `@verify(formal)` к существующей функции
description: Пошаговое повышение уровня верификации обычной функции.
locale: "ru"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/ru/docs/cookbook/adding-verification"
---

# Добавление `@verify(formal)` {#adding-verify-formal}

Существующий код уже получает `@verify(static)` — анализ потока данных, CBGR (ссылки с поколениями и возможностями) и
базовые типы-уточнения. Ниже показано, как перевести одну функцию на уровень SMT.

### Исходная точка {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Шаг 1 — задайте инвариант между параметрами {#step-1-state-the-cross-parameter-invariant}

Чтобы `clamp` имел смысл, требуется `hi >= lo`. Зафиксируем это в типе-уточнении:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Вызывающий код, который не может доказать `hi >= lo`, теперь получит ошибку компиляции.

### Шаг 2 — добавьте постусловие {#step-2-add-postcondition}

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

### Шаг 3 — включите SMT {#step-3-turn-on-smt}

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

Сборка:

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
```

Готово — маршрутизатор возможностей передал задачу в слой SMT, и постусловие
доказано для каждой ветви.

### Верификация цикла — добавьте инварианты {#graduating-a-loop-add-invariants}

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

Три составляющие:

- **`invariant`** выполняется при входе в цикл и после каждой итерации.
- **`decreases`** строго убывает на каждой итерации — доказывает завершение.
- Инвариант + условие выхода из цикла `!(i < n)` влечёт постусловие.

### Повышение до портфельного режима {#graduating-to-portfolio}

Для критически важного 1% вашего кода:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Запускает несколько адаптеров решателей параллельно и проверяет, что они согласны. Около 2× стоимости
компиляции для этой одной функции. Расхождение → ошибка CI с подробной
диагностикой.

### Когда SMT не справляется {#when-smt-fails}

Типичные режимы отказа и способы исправления:

**"Timed out after 5000 ms"**: неограниченный квантор, тяжёлая
нелинейность или предикат, который решатель не может разложить.

- Добавьте промежуточное утверждение: `assert(helper_lemma());` — разбивает
  доказательство на части.
- Вынесите сложный предикат в именованную отражённую функцию, которую решатель
  сможет переиспользовать.
- Повысьте уровень до `@verify(thorough)` — запускает наперегонки доступные адаптеры решателей
  и поиск доказательств на основе тактик параллельно; разные адаптеры обладают разной силой
  в нелинейной арифметике и строках, поэтому гонка часто разблокирует сложные цели.
- Ограничьте кванторы: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: решатель нашёл входные данные, нарушающие
контракт.

- Внимательно изучите контрпример — иногда ошибочен контракт,
  а не код.
- Либо код неверен для случая, который вы не учли.

**"Cannot prove termination"**: отсутствует или неверно указано `decreases`.

- Подойдёт любая вполне обоснованная мера: `n - i`, `xs.len()`,
  лексикографический порядок пар `(xs.len(), ys.len())`.
- Для нестандартной рекурсии задайте `decreases measure_fn(&inputs)`.

### Совет по рабочему процессу {#workflow-tip}

Начинайте со строгого режима и при необходимости ослабляйте его:

```
@verify(runtime)      →   прототип; только проверки assert
@verify(static)       →   по умолчанию; бесплатно
@verify(formal)       →   аннотируйте инварианты; доказывает слой SMT
@verify(thorough)     →   критично для безопасности; несколько адаптеров
@verify(certified)    →   уровень ядра доказательств; требуется терм доказательства
```

И постепенно продвигайте функции вниз по этому списку по мере созревания кода.

### См. также {#see-also}

- **[Постепенная верификация](/ru/docs/verification/gradual-verification)**
- **[Маршрутизация SMT](/ru/docs/verification/smt-routing)** — как выбираются адаптеры решателей.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)**
  — полный разбор с инвариантами циклов.
