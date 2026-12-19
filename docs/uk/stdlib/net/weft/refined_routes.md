---
sidebar_position: 7
title: "Валідація параметрів шляху"
description: "Перевіряйте цілочисельні та текстові параметри шляху у запитах Weft і повертайте відповідь HTTP 400, якщо значення не проходить валідацію."
locale: "uk"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/uk/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Обробник може валідувати захоплений сегмент URL за допомогою `refined_path_int` або `refined_path_text`. Обидві функції зчитують іменований параметр із `WeftRequest` і повертають `Result`. Маршрутизатор заповнює ці параметри під час зіставлення шляху запиту.

## Правила для цілих чисел і тексту {#integer-and-text-rules}

| Фабрика | Значення, які вона приймає |
| --- | --- |
| `int_between(name, min, max)` | Знакові десяткові цілі числа між `min` та `max`, включно з обома межами. |
| `text_one_of(name, allowed)` | Точні збіги у переданому `List<Text>`, включно з текстом Unicode. |
| `slug(name)` | Від 1 до 64 ASCII-літер, цифр або дефісів. |

Використовуйте `refined_path_int(&req, &rule)`, щоб отримати `Int`. Використовуйте `refined_path_text(&req, &rule)`, щоб отримати власний (owned) `Text`. Кожен екстрактор читає запит через спільне посилання.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

Для захоплення з іменем `id` значення `02` повертає `Result.Ok(2)`. Відсутнє захоплення повертає `ExtractRejection.MissingParam`. Некоректний синтаксис і значення поза діапазоном повертають `ExtractRejection.InvalidParam`. Обидві відмови породжують статус HTTP 400. Помилка зберігає початковий сегмент, тож `0005` відображається як `0005` у повідомленні, яке повертає `public_message()`.

## Користувацькі предикати {#custom-predicates}

`PathRefinement.new(name, expected, check)` зберігає предикат типу `fn(T) -> Bool`. Екстрактор передає предикату власне значення. Текстовий предикат може зберігати цей текст, а успішне видобування повертає початковий запис. Передайте стислий опис `expected` для публічного повідомлення про помилку.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Дивіться [маршрутизатор](./router) щодо зіставлення шляхів і [довідник обробника](./handler) щодо звичайних екстракторів шляху та рядка запиту.
