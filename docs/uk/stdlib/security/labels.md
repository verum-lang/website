---
sidebar_position: 12
title: "labels — мітки класифікації часу виконання"
description: "Значення міток, явні порівняння потоків та API обгортки Labeled."
status: partial
status_detail: "Кільце 5 (domain). Набір core-tests/security/labels проходить під інтерпретатором, охоплюючи варіанти Label, конструювання Labeled, порядок flows_to та операцію join; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/uk/docs/stdlib/security/labels"
---

# `core.security.labels` — мітки класифікації часу виконання {#core-security-labels-runtime-classification-tags}

**Кільце 5 (`domain`) — Мітки класифікації потоків інформації часу виконання**

`core.security.labels` поєднує значення з мітками класифікації та надає
функції для порівняння й комбінування цих міток. Мітка — це значення часу
виконання: `Labeled<Text>` із `Secret` і `Labeled<Text>` із `Public` мають
однаковий тип. Обгортка не запобігає автоматично потраплянню інформації
в журнал, відповідь або інший вивід.

## Швидкий старт {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Огляд API {#api-summary}

| Символ | Сигнатура | Роль |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Прикріплює мітку класифікації часу виконання (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Перевіряє канонічне впорядкування (`Public <= Internal <= Secret <= TopSecret`) або ідентичні `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | Найменша верхня межа для канонічних міток (непорівнянні користувацькі мітки зводяться до `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Застосовує `op` до значень і позначає результат міткою `join(a.label, b.label)` |

## Мітки та порядок {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` реалізує `PartialEq`, `Eq`, `Clone`, `Display` та `Debug`.
`flows_to(lo, hi)` повертає `Bool` відповідно до такого канонічного впорядкування:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Функція порівнює мітки; викликач вирішує, як використати її відповідь.
Наприклад, порівняння від `Secret` до `Public` повертає `false`,
тоді як зворотне порівняння повертає `true`.

Користувацька мітка тече лише до користувацької мітки з таким самим іменем. Вона
не тече до жодної канонічної мітки й не отримує потоку з неї, включно з
`Public` та `TopSecret`. Модуль не має API для оголошення додаткових
відношень порядку. Якщо вашому застосунку потрібне інше впорядкування,
він має реалізувати й застосувати цю політику окремо.

## Обгортка `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` відкриває два публічних поля: `public label: Label` і
`public value: T` (а `Label.Custom` відкриває `public name: Text`).
Використовуйте фабрику `labeled` для конструювання маркованих значень і
`combine` для поширення міток крізь бінарні операції; зовнішній код
може безпосередньо перевіряти `x.label` і `x.value`, де це доречно:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` прикріплює передану мітку без перевірки того, як було отримано
значення. `combine` викликає `op` із двома сирими значеннями, а потім повертає
результат із мітками, об’єднаними через `join`. Зворотний виклик повертає `T`,
тож `combine` не є загальним перетворенням із `Labeled<T>` на `Labeled<U>`.

Зворотний виклик — це звичайна функція. Поширення міток не обмежує
його побічні ефекти й не заважає йому розкривати свої аргументи.
Перевіряйте поведінку зворотного виклику та операції виводу скрізь, де
важлива конфіденційність; мітки часу виконання несуть явні метадані
класифікації, а не забезпечення ізоляції потоків інформації під час
компіляції.

## Порівняння та комбінування міток {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Входи | Результат `join` |
|---|---|
| Дві канонічні мітки | Вища мітка в канонічному порядку |
| Користувацькі мітки з однаковим іменем | Ця користувацька мітка |
| Різні користувацькі мітки або користувацька та канонічна мітки | `TopSecret` |

Для канонічних міток `join` обчислює точну верхню межу. Запасний результат
`TopSecret` для непорівнянних користувацьких міток є лише поверненим значенням:
`flows_to` однаково відхиляє потік із користувацької мітки до `TopSecret`.
Не трактуйте цей запасний варіант як доведення того, що обидва входи можуть
текти до результату за користувацькою політикою.

## Використання міток у застосунку {#using-labels-in-an-application}

Використовуйте `Label` і `flows_to` для явних рішень щодо класифікації там,
де ваш застосунок має відповідні мітки. Перевіряйте результат перед
операцією, політику якої хочете забезпечити; модуль не постачає
вбудованих перевірених адаптерів журналювання чи серіалізації, тож забезпечення
політики залишається явним у місці виклику.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Тримайте секрети подалі від журналів і публічних відповідей засобами коду
застосунку, який формує ці виводи. Створення `Labeled<T>` не змушує
журналювальник відстежувати його мітку, а звичайний `Text` не стає статично
обмеженим типом через те, що пройшов крізь цю обгортку.

Модуль не надає операції `declassify(Labeled<T>)`, автоматичного аудиту
пониження міток чи команди `verum analyze --label-lattice`. Анотації
класифікації компілятора — це окремий механізм; поле `Label` часу
виконання їх не налаштовує. Ознайомтеся з
[обмеженнями можливостей](/uk/docs/stdlib/security/capabilities), перш ніж
покладатися на анотації для авторизації операції.

## Джерело та пов’язані настанови {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — оголошення та реалізації наведених вище функцій.
- [Посібник із безпеки](/uk/docs/guides/security) — практики безпеки застосунків.
- [Регіони](/uk/docs/stdlib/security/regions) — API областей пам’яті та обмеження.
