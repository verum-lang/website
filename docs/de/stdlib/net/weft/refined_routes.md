---
sidebar_position: 7
title: "Pfadparameter validieren"
description: "Prädikatsgeprüfte Extraktion von Ganzzahl- und Text-Pfadparametern mit PathRefinement<T>, eingebauten Regel-Fabriken und automatischen HTTP-400-Ablehnungen."
status: unverified
status_detail: "PathRefinement<T>, Regel-Fabriken und refined_path_int/refined_path_text sind in core.net.weft.refined_routes implementiert; in INVENTORY.md existiert keine eigene Konformitätszeile pro Submodul."
locale: "de"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/de/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` validiert erfasste URL-Pfadsegmente aus
`WeftRequest` gegen typisierte Prädikate, bevor Domänencode ausgeführt wird.
Alle öffentlichen Elemente werden aus dem Dachmodul `core.net.weft`
re-exportiert.

## Schnellstart {#quick-start}

Erstellen Sie wiederverwendbare Pfadregeln für Ganzzahlen, Positivlisten, Slugs und benutzerdefinierte Prädikate mit `PathRefinement<T>`:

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

## Eingebaute Regel-Fabriken {#built-in-rule-factories}

| Fabrik | Signatur | Akzeptierte Werte |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Vorzeichenbehaftete Dezimalzahlen `min <= n <= max` (einschließlich) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Exaktes Mitglied von `allowed` (einschließlich Unicode-Text) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 bis 64 ASCII-Buchstaben, Ziffern oder Bindestriche (`[0-9a-zA-Z-]`) |

## Extraktionsfunktionen {#extraction-functions}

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

Beide Extraktoren entleihen `&WeftRequest` und `&PathRefinement<T>`:

- Bei einer Ganzzahlerfassung wie `02` parst `refined_path_int` den
  Dezimaltext, prüft das Prädikat und gibt `Result.Ok(2)` zurück.
- Eine fehlende Erfassung liefert `ExtractRejection.MissingParam(name)`.
- Nicht-ganzzahlige Syntax oder ein fehlgeschlagenes Prädikat liefert
  `ExtractRejection.InvalidParam { name, value, expected }` unter Beibehaltung
  der ursprünglichen Schreibweise des URL-Segments (beispielsweise `0005` in
  `public_message()`).
- `ExtractRejection` implementiert `IntoResponse` und rendert beide
  Fehlervarianten als HTTP `400 Bad Request`.

## Benutzerdefinierte Prädikate {#custom-predicates}

Definieren Sie domänenspezifische Pfadregeln mit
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

Der Extraktor übergibt ein eigenes `T` an `check: fn(T) -> Bool` und gibt bei
akzeptierten Texterfassungen die ursprüngliche Schreibweise zurück. Halten Sie
`expected` prägnant und client-sicher, da es in
`ExtractRejection.public_message()` erscheint.

## Ausgearbeitetes Server-Beispiel {#worked-server-example}

Dieses vollständige Beispiel registriert eine parametrisierte Route auf
`Router`, validiert sowohl `:version` als auch `:slug` innerhalb eines
`Handler`, wandelt jedes `ExtractRejection` in eine HTTP-400-Antwort um und
bindet den Server mit `WeftApp`:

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

## Siehe auch {#see-also}

- [Router](./router) — Pfadmusteryntax (`:param`, `*wildcard`) und Matching-Vorrang.
- [Handler & FromRequest-Extraktoren](./handler) — `path_text`, `path_int`, `query_*` und `Json<T>`.
- [Fehlermodell](./error) — `ExtractRejection` und `IntoResponse`.
