---
sidebar_position: 7
title: "Валідація параметрів шляху"
description: "Перевіряйте цілочисельні й текстові параметри шляху в запитах Weft та повертайте відповідь HTTP 400 у разі помилки валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/uk/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Обробник може перевірити захоплений сегмент URL за допомогою `refined_path_int` або `refined_path_text`. Обидві функції зчитують іменований параметр із `WeftRequest` і повертають `Result<T, ExtractRejection>`. Маршрутизатор заповнює ці параметри під час зіставлення шляху запиту.

Усі публічні елементи `core.net.weft.refined_routes` також реекспортуються з парасолькового модуля `core.net.weft`.

## Правила для цілих чисел і тексту {#integer-and-text-rules}

| Фабрика | Сигнатура | Допустимі значення |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Десяткові цілі числа зі знаком між `min` і `max`, включно з обома межами. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Точні збіги в переданому `List<Text>`, включно з текстом Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Від 1 до 64 ASCII-літер, цифр або дефісів (`[0-9a-zA-Z-]`). |

Використовуйте `refined_path_int(&req, &rule)` для отримання `Int`. Використовуйте `refined_path_text(&req, &rule)` для отримання власного `Text`. Кожен екстрактор читає запит через спільне посилання.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

Для захоплення з назвою `id` значення `02` повертає `Result.Ok(2)`. Відсутнє захоплення повертає `ExtractRejection.MissingParam(name)`. Некоректний синтаксис цілого числа та значення, що не задовольняють предикат, повертають `ExtractRejection.InvalidParam { name, value, expected }`. Обидві відмови реалізують `IntoResponse` і формують статус HTTP 400. Помилка зберігає початкове написання сегмента, тому `0005` відображається як `0005` у повідомленні, яке повертає `public_message()`.

## Користувацькі предикати {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` зберігає предикат типу `fn(T) -> Bool`. Екстрактор передає предикату власне значення. Текстовий предикат може зберегти цей текст, а успішне видобування повертає початкове написання. Надайте короткий опис `expected` для публічного повідомлення про помилку.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Дивіться [маршрутизатор](./router) щодо зіставлення шляхів та [довідник обробників](./handler) щодо звичайних екстракторів шляху й параметрів запиту.
