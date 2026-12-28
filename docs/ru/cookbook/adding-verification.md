---
title: "Добавление @verify(formal) к существующей функции"
description: Пошаговое повышение уровня верификации обычной функции.
locale: "ru"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/ru/docs/cookbook/adding-verification"
---

# Добавление `@verify(formal)` {#adding-verify-formal}

Существующий код уже получает `@verify(static)` — анализ потока данных, CBGR (ссылки с поколениями и возможностями) и
базовые типы-уточнения. Ниже показано, как перевести одну функцию на уровень SMT.

## Быстрый старт {#quick-start}

Переведите вспомогательную функцию `clamp` на уровень `@verify(formal)` с
уточнением параметра (`hi: Int { self >= lo }`) и постусловиями (`where ensures ...`):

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

## Уровни верификации и конструкции циклов {#verification-levels-summary}

| Аннотация / конструкция | Что проверяет | Типичная стоимость | Когда использовать |
|---|---|---|---|
| `@verify(runtime)` | Генерирует только проверки во время выполнения (без вызова SMT) | 0 мс компиляции | Раннее прототипирование и динамические границы |
| `@verify(static)` | Поток данных, CBGR и структурные проверки типов | &lt; 1 мс | Повседневные функции (быстрый путь по умолчанию) |
| `@verify(fast)` | Маршрутизируемый по возможностям SMT с коротким таймаутом (неизвестные не блокируют) | ~1–10 мс | Быстрое итеративное редактирование с обратной связью |
| `@verify(formal)` | Полное SMT-доказательство `requires`, `ensures` и уточнений | ~5–100 мс | Продакшен-инварианты и бизнес-логика |
| `@verify(thorough)` / `reliable` / `certified` | Портфельная гонка, перекрёстное согласие решателей и проверяемые ядром сертификаты | 50 мс – секунды | Критичные к безопасности парсеры, криптография и аллокаторы |
| `invariant <pred>` / `decreases <expr>` | Индуктивный инвариант цикла + строгая мера завершения | Доказывается вместе с `@verify(formal)`+ | Каждый цикл внутри формально верифицируемой функции |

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

Сборка и верификация:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### Повышение до глубокой и перекрёстной верификации {#graduating-to-thorough-and-cross-solver-verification}

Для критически важного 1% вашего кода поднимитесь выше `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** сочетает полную SMT-верификацию с более глубокой
  проверкой инвариантов циклов и типов.
- **`@verify(reliable)`** проверяет обязательство на нескольких адаптерах
  решателей и требует их согласия; расхождение завершает верификацию ошибкой
  с диагностикой.

### Когда SMT не справляется {#when-smt-fails}

Типичные режимы отказа и способы исправления:

**"Timeout after 10000ms (limit 10000ms)"** (таймаут по умолчанию — `10_000` мс): неограниченный квантор, тяжёлая
нелинейность или предикат, который решатель не может разложить.

- Добавьте промежуточное утверждение: `assert(helper_lemma());` — разбивает
  доказательство на части.
- Вынесите сложный предикат в именованную отражённую функцию, которую решатель
  сможет переиспользовать.
- Повысьте уровень до `@verify(thorough)` (формальная верификация + полная
  проверка инвариантов) или `@verify(reliable)` (перекрёстное согласие
  решателей), либо задайте явные подсказки `lemma` и доказательства тактиками
  через `@verify(proof)`.
- Ограничьте кванторы: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: решатель нашёл входные данные, нарушающие
контракт.

- Внимательно изучите контрпример — иногда ошибочен контракт,
  а не код.
- Либо код неверен для случая, который вы не учли.

**"Cannot prove termination"**: отсутствует или неверно указано `decreases`.

- Подойдёт любая вполне обоснованная мера: `n - i`, `xs.len()` или лексикографические
  меры через запятую (`decreases xs.len(), ys.len()`).
- Для нестандартной рекурсии задайте `decreases measure_fn(&inputs)`.

### Совет по рабочему процессу {#workflow-tip}

Начинайте со строгого режима и при необходимости ослабляйте его:

```
@verify(runtime)      →   прототип; только проверки во время выполнения
@verify(static)       →   по умолчанию; консервативный анализ потока данных
@verify(fast)         →   ограниченный SMT
@verify(formal)       →   полный портфель SMT
@verify(proof)        →   пользовательское доказательство тактиками
@verify(thorough)     →   formal + полные инварианты
@verify(reliable)     →   перекрёстное согласие решателей
@verify(certified)    →   сертификат доказательства, перепроверяемый ядром
```

И постепенно продвигайте функции вниз по этому списку по мере созревания кода.

### См. также {#see-also}

- **[Постепенная верификация](/ru/docs/verification/gradual-verification)**
- **[Маршрутизация SMT](/ru/docs/verification/smt-routing)** — как выбираются адаптеры решателей.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)**
  — полный разбор с инвариантами циклов.
