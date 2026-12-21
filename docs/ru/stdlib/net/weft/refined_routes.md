---
sidebar_position: 7
title: "Валидация параметров пути"
description: "Проверка целочисленных и текстовых параметров пути в запросах Weft и возврат ответа HTTP 400 при ошибке валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/ru/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Обработчик может проверить захваченный сегмент URL с помощью `refined_path_int` или `refined_path_text`. Обе функции читают именованный параметр из `WeftRequest` и возвращают `Result<T, ExtractRejection>`. Маршрутизатор заполняет эти параметры при сопоставлении пути запроса.

Все публичные элементы `core.net.weft.refined_routes` также реэкспортируются из зонтичного модуля `core.net.weft`.

## Правила для целых чисел и текста {#integer-and-text-rules}

| Фабрика | Сигнатура | Допустимые значения |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Десятичные целые числа со знаком между `min` и `max`, включая обе границы. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Точные совпадения из переданного списка `List<Text>`, включая текст Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | От 1 до 64 ASCII-букв, цифр или дефисов (`[0-9a-zA-Z-]`). |

Используйте `refined_path_int(&req, &rule)` для получения `Int`. Используйте `refined_path_text(&req, &rule)` для получения владеемого `Text`. Каждый экстрактор читает запрос через разделяемую ссылку.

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

Для захвата с именем `id` значение `02` возвращает `Result.Ok(2)`. Отсутствующий захват возвращает `ExtractRejection.MissingParam(name)`. Некорректный синтаксис целого числа и значения, не удовлетворяющие предикату, возвращают `ExtractRejection.InvalidParam { name, value, expected }`. Оба отказа реализуют `IntoResponse` и формируют HTTP-статус 400. Ошибка сохраняет исходное написание сегмента, поэтому `0005` отображается как `0005` в сообщении, возвращаемом `public_message()`.

## Пользовательские предикаты {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` хранит предикат типа `fn(T) -> Bool`. Экстрактор передаёт предикату владеемое значение. Текстовый предикат может сохранить этот текст, а успешное извлечение возвращает исходное написание. Передайте краткое описание `expected` для публичного сообщения об ошибке.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

См. [маршрутизатор](./router) для сопоставления путей и [справочник обработчиков](./handler) для обычных экстракторов пути и параметров запроса.
