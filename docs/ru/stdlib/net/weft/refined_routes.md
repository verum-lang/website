---
sidebar_position: 7
title: "Валидация параметров пути"
description: "Извлечение целочисленных и текстовых параметров пути с проверкой предикатов через PathRefinement<T>, встроенные фабрики правил и автоматический отказ с HTTP 400."
status: partial
status_detail: "core-tests/net/weft/refined_routes проходит в интерпретаторе, покрывая извлечение и отклонения для int_between, text_one_of, slug, refined_path_int и refined_path_text; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "1a20a3e7319b7d6a"
slug: "/ru/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes`

`core.net.weft.refined_routes` проверяет захваченные сегменты URL-пути из
`WeftRequest` по типизированным предикатам до выполнения доменного кода. Все
публичные элементы реэкспортируются из зонтичного модуля `core.net.weft`.

## Быстрый старт {#quick-start}

Создавайте переиспользуемые правила пути для целых чисел, списков допустимых значений, slug-идентификаторов и пользовательских предикатов с помощью `PathRefinement<T>`:

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## Встроенные фабрики правил {#built-in-rule-factories}

| Фабрика | Сигнатура | Допустимые значения |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Знаковые десятичные целые `min <= n <= max` (включительно) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Точное совпадение с элементом `allowed` (включая текст Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | От 1 до 64 ASCII-букв, цифр или дефисов (`[0-9a-zA-Z-]`) |

## Функции извлечения {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    refinement: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    refinement: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Оба экстрактора заимствуют `&WeftRequest` и `&PathRefinement<T>`:

- Для целочисленного захвата, например `02`, `refined_path_int` разбирает десятичный текст и проверяет предикат, возвращая `Result.Ok(2)`.
- Отсутствующий параметр возвращает `ExtractRejection.MissingParam(name)`.
- Нецелочисленный синтаксис или непрошедший предикат возвращают `ExtractRejection.InvalidParam { .. }`, сохраняя исходное написание сегмента URL (например, `0005`) в `public_message()` (именованные поля полезной нагрузки `InvalidParam` приватны за пределами `core.net.weft`).
- `ExtractRejection` реализует `IntoResponse` и преобразует оба варианта отказа в HTTP `400 Bad Request`.

## Пользовательские предикаты {#custom-predicates}

Определяйте доменные правила пути с помощью `PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

Экстрактор передаёт владеемое значение `T` в `check: fn(T) -> Bool` и
возвращает исходное написание для принятых текстовых захватов. Формулируйте
`expected` лаконично и безопасно для клиента, поскольку это поле попадает в
`ExtractRejection.public_message()`.

## Полный пример обработчика {#worked-server-example}

Этот законченный пример регистрирует параметризованный маршрут в `Router`,
валидирует все три параметра пути (`:version`, `:org_id` и `:slug`) внутри
`Handler` и преобразует любой `ExtractRejection` в ответ HTTP 400:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

fn build_article_router() -> Router {
    Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler)
}
```

## См. также {#see-also}

- [Маршрутизатор (Router)](./router) — синтаксис шаблонов пути (`:param`, `*wildcard`) и приоритет сопоставления.
- [Обработчики и экстракторы FromRequest](./handler) — `path_text`, `path_int`, `query_*` и `Json<T>`.
- [Модель ошибок](./error) — `ExtractRejection` и `IntoResponse`.
