---
sidebar_position: 7
title: "Валидация параметров пути"
description: "Проверка целочисленных и текстовых параметров пути в запросах Weft и возврат ответа HTTP 400 при ошибке валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/ru/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Обработчик может проверить захваченный сегмент URL с помощью `refined_path_int` или `refined_path_text`. Обе функции читают именованный параметр из `WeftRequest` и возвращают `Result`. Маршрутизатор заполняет эти параметры при сопоставлении пути запроса.

## Целочисленные и текстовые правила {#integer-and-text-rules}

| Фабрика | Какие значения принимает |
| --- | --- |
| `int_between(name, min, max)` | Знаковые десятичные целые числа между `min` и `max`, включая обе границы. |
| `text_one_of(name, allowed)` | Точные совпадения из переданного `List<Text>`, включая текст Unicode. |
| `slug(name)` | От 1 до 64 ASCII-букв, цифр или дефисов. |

Используйте `refined_path_int(&req, &rule)` для получения `Int`. Используйте `refined_path_text(&req, &rule)` для получения владеемого `Text`. Каждый экстрактор читает запрос через разделяемую ссылку.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

Для захвата с именем `id` значение `02` возвращает `Result.Ok(2)`. Отсутствующий захват возвращает `ExtractRejection.MissingParam`. Некорректный синтаксис и значения вне диапазона возвращают `ExtractRejection.InvalidParam`. Оба отказа дают статус HTTP 400. Ошибка сохраняет исходный сегмент, поэтому `0005` отображается как `0005` в сообщении, возвращаемом `public_message()`.

## Пользовательские предикаты {#custom-predicates}

`PathRefinement.new(name, expected, check)` сохраняет предикат типа `fn(T) -> Bool`. Экстрактор передаёт предикату владеемое значение. Текстовый предикат может сохранить этот текст, а успешное извлечение возвращает исходное написание. Передайте краткое описание `expected` для публичного сообщения об ошибке.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

См. [маршрутизатор](./router) для сопоставления путей и [справочник обработчиков](./handler) для обычных экстракторов пути и строки запроса.
