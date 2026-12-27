---
sidebar_position: 7
title: "Walidacja parametrów ścieżki"
description: "Ekstrakcja całkowitoliczbowych i tekstowych parametrów ścieżki sprawdzana predykatami za pomocą PathRefinement<T>, wbudowanych fabryk reguł oraz automatycznego odrzucania kodem HTTP 400."
status: unverified
status_detail: "PathRefinement<T>, fabryki reguł oraz refined_path_int/refined_path_text są zaimplementowane w core.net.weft.refined_routes; w INVENTORY.md nie istnieje osobny wiersz zgodności dla tego podmodułu."
locale: "pl"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/pl/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` waliduje przechwycone segmenty ścieżki URL
z `WeftRequest` względem typowanych predykatów jeszcze przed uruchomieniem
kodu domenowego. Wszystkie publiczne elementy są reeksportowane przez moduł
parasolowy `core.net.weft`.

## Szybki start {#quick-start}

Zbuduj wielokrotnego użytku reguły ścieżek dla liczb całkowitych, list dozwolonych wartości, slugów oraz własnych predykatów za pomocą `PathRefinement<T>`:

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

## Wbudowane fabryki reguł {#built-in-rule-factories}

| Fabryka | Sygnatura | Akceptowane wartości |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Liczby całkowite dziesiętne ze znakiem `min <= n <= max` (włącznie) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Dokładny element z `allowed` (włącznie z tekstem Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Od 1 do 64 liter ASCII, cyfr lub dywizów (`[0-9a-zA-Z-]`) |

## Funkcje ekstrakcji {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Oba ekstraktory pożyczają `&WeftRequest` i `&PathRefinement<T>`:

- Dla przechwyconej liczby całkowitej, takiej jak `02`, `refined_path_int` parsuje tekst dziesiętny i sprawdza predykat, zwracając `Result.Ok(2)`.
- Brakujące przechwycenie zwraca `ExtractRejection.MissingParam(name)`.
- Składnia niebędąca liczbą całkowitą lub niespełniony predykat zwraca `ExtractRejection.InvalidParam { name, value, expected }`, zachowując oryginalną pisownię segmentu URL (na przykład `0005` w `public_message()`).
- `ExtractRejection` implementuje `IntoResponse` i renderuje oba warianty błędów jako HTTP `400 Bad Request`.

## Własne predykaty {#custom-predicates}

Definiuj reguły ścieżek specyficzne dla domeny za pomocą
`PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

Ekstraktor przekazuje własnościowe `T` do `check: fn(T) -> Bool` i zwraca
oryginalną pisownię dla zaakceptowanych przechwyceń tekstowych. Utrzymuj
`expected` zwięzłym i bezpiecznym dla klienta, ponieważ pojawia się ono w
`ExtractRejection.public_message()`.

## Kompletny przykład serwera {#worked-server-example}

Ten kompletny przykład rejestruje sparametryzowaną trasę w `Router`, waliduje
zarówno `:version`, jak i `:slug` wewnątrz `Handler`, konwertuje każde
`ExtractRejection` na odpowiedź HTTP 400 i uruchamia serwer za pomocą `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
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

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Zobacz także {#see-also}

- [Router](/pl/docs/stdlib/net/weft/router) — składnia wzorców ścieżek (`:param`, `*wildcard`) i pierwszeństwo dopasowania.
- [Ekstraktory Handler i FromRequest](/pl/docs/stdlib/net/weft/handler) — `path_text`, `path_int`, `query_*` oraz `Json<T>`.
- [Model błędów](/pl/docs/stdlib/net/weft/error) — `ExtractRejection` oraz `IntoResponse`.
