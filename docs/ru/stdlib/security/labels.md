---
sidebar_position: 12
title: "labels — теги классификации времени выполнения"
description: "Значения меток, явные сравнения потоков и API обёртки Labeled."
status: partial
status_detail: "Ring 5 (domain). Набор core-tests/security/labels проходит в интерпретаторе, охватывая варианты Label, конструирование Labeled, упорядочение flows_to и операцию join; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/ru/docs/stdlib/security/labels"
---

# `core.security.labels` — теги классификации времени выполнения {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — теги классификации информационных потоков времени выполнения**

`core.security.labels` связывает значения с тегами классификации и предоставляет
функции для сравнения и объединения этих тегов. Метка — это значение времени
выполнения: `Labeled<Text>` с меткой `Secret` и `Labeled<Text>` с меткой
`Public` имеют один и тот же тип. Обёртка не предотвращает автоматически
попадание информации в журнал, ответ или другой вывод.

## Быстрый старт {#quick-start}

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

### Сводка API {#api-summary}

| Символ | Сигнатура | Роль |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Прикрепить тег классификации времени выполнения (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Проверить канонический порядок (`Public <= Internal <= Secret <= TopSecret`) или одинаковые `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | Точная верхняя грань для канонических меток (несравнимые пользовательские метки дают `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Применить `op` к значениям и пометить результат меткой `join(a.label, b.label)` |

## Метки и упорядочение {#labels-and-ordering}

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

`Label` реализует `PartialEq`, `Eq`, `Clone`, `Display` и `Debug`.
`flows_to(lo, hi)` возвращает `Bool` в соответствии со следующим каноническим упорядочением:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Функция сравнивает теги; вызывающий код сам решает, как использовать её результат.
Например, сравнение от `Secret` к `Public` возвращает `false`, тогда как обратное
сравнение возвращает `true`.

Пользовательская метка `Custom` допускает поток только к пользовательской метке
с тем же именем. Она не перетекает ни к какой канонической метке и ни от какой
канонической метки, включая `Public` и `TopSecret`. У модуля нет API для
объявления дополнительных отношений порядка. Если приложению требуется иной
порядок, оно должно реализовать и применять такую политику отдельно.

## Обёртка `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` открывает два публичных поля: `public label: Label` и
`public value: T` (а `Label.Custom` открывает `public name: Text`).
Используйте фабрику `labeled` для создания помеченных значений и `combine`
для распространения меток через бинарные операции; внешний код при
необходимости может напрямую обращаться к `x.label` и `x.value`:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` прикрепляет переданный тег без проверки того, как было получено
значение. `combine` вызывает `op` с двумя сырыми значениями, а затем возвращает
результат с тегами, объединёнными через `join`. Обратный вызов возвращает `T`,
поэтому `combine` не является общим преобразованием из `Labeled<T>` в
`Labeled<U>`.

Обратный вызов — это обычная функция. Распространение меток не ограничивает
его побочные эффекты и не мешает ему раскрывать свои аргументы. Проверяйте
поведение обратных вызовов и операций вывода везде, где важна
конфиденциальность; метки времени выполнения несут явные метаданные
классификации, а не обеспечивают ограничение информационных потоков на
этапе компиляции.

## Сравнение и объединение тегов {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Входы | Результат `join` |
|---|---|
| Две канонические метки | Более высокая метка в каноническом порядке |
| Пользовательские метки с одинаковым именем | Эта пользовательская метка |
| Различные пользовательские метки, либо пользовательская и каноническая | `TopSecret` |

Для канонических меток `join` вычисляет наименьшую верхнюю грань. Запасное
значение `TopSecret` для несравнимых пользовательских меток — это лишь
возвращаемое значение: `flows_to` по-прежнему отклоняет поток от
пользовательской метки к `TopSecret`. Не воспринимайте это запасное значение
как доказательство того, что оба входа могут течь к результату при
пользовательской политике.

## Использование меток в приложении {#using-labels-in-an-application}

Используйте `Label` и `flows_to` для явных решений по классификации там, где
у вашего приложения есть соответствующие теги. Проверяйте результат перед
операцией, политику которой вы хотите обеспечить; модуль не поставляет
встроенных проверяемых адаптеров журналирования или сериализации, поэтому
обеспечение политики остаётся явным в месте вызова.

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

Исключайте попадание секретов в журналы и публичные ответы с помощью самого
прикладного кода, формирующего эти выводы. Создание `Labeled<T>` не заставляет
логгер отслеживать его тег, а обычный `Text` не становится статически
ограниченным типом только от того, что прошёл через эту обёртку.

Модуль не предоставляет операции `declassify(Labeled<T>)`, автоматического
аудита понижения меток или команды `verum analyze --label-lattice`.
Аннотации классификации компилятора — это отдельный механизм; поле `Label`
времени выполнения их не настраивает. Ознакомьтесь с
[ограничениями возможностей](/ru/docs/stdlib/security/capabilities), прежде чем
полагаться на аннотации для авторизации операции.

## Исходный код и связанные руководства {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — объявления и реализации описанных выше функций.
- [Руководство по безопасности](/ru/docs/guides/security) — практические приёмы безопасности приложений.
- [Регионы](/ru/docs/stdlib/security/regions) — API регионов памяти и их ограничения.
