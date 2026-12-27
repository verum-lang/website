---
sidebar_position: 7
title: Convalida dei parametri di percorso
description: Estrazione di parametri di percorso interi e testuali con controllo tramite predicati mediante PathRefinement<T>, factory di regole integrate e rifiuti automatici HTTP 400.
status: unverified
status_detail: "PathRefinement<T>, le factory delle regole e refined_path_int/refined_path_text sono implementati in core.net.weft.refined_routes; in INVENTORY.md non esiste una riga di conformità dedicata per sottomodulo."
locale: "it"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/it/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` convalida i segmenti catturati del percorso URL
da `WeftRequest` rispetto a predicati tipizzati prima che il codice di dominio
venga eseguito. Tutti gli elementi pubblici sono riesportati dall'ombrello
`core.net.weft`.

## Avvio rapido {#quick-start}

Costruisci regole di percorso riutilizzabili per interi, liste consentite, slug e predicati personalizzati con `PathRefinement<T>`:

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

## Factory di regole integrate {#built-in-rule-factories}

| Factory | Firma | Valori accettati |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Interi decimali con segno `min <= n <= max` (estremi inclusi) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Membro esatto di `allowed` (incluso testo Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Da 1 a 64 lettere ASCII, cifre o trattini (`[0-9a-zA-Z-]`) |

## Funzioni di estrazione {#extraction-functions}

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

Entrambi gli estrattori prendono in prestito `&WeftRequest` e `&PathRefinement<T>`:

- Per una cattura intera come `02`, `refined_path_int` esegue il parsing del
  testo decimale e verifica il predicato, restituendo `Result.Ok(2)`.
- Una cattura mancante restituisce `ExtractRejection.MissingParam(name)`.
- Sintassi non intera o un predicato fallito restituisce
  `ExtractRejection.InvalidParam { name, value, expected }`, preservando la
  grafia originale del segmento URL (ad esempio, `0005` in `public_message()`).
- `ExtractRejection` implementa `IntoResponse` e rende entrambe le varianti di
  fallimento come HTTP `400 Bad Request`.

## Predicati personalizzati {#custom-predicates}

Definisci regole di percorso specifiche del dominio con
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

L'estrattore passa un `T` di proprietà a `check: fn(T) -> Bool` e restituisce la
grafia originale per le catture testuali accettate. Mantieni `expected` conciso
e sicuro per il client perché appare in `ExtractRejection.public_message()`.

## Esempio completo di server {#worked-server-example}

Questo esempio completo registra una route parametrizzata su `Router`, convalida
sia `:version` sia `:slug` all'interno di un `Handler`, converte qualsiasi
`ExtractRejection` in una risposta HTTP 400 e avvia il server con `WeftApp`:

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

## Vedi anche {#see-also}

- [Router](./router) — sintassi dei pattern di percorso (`:param`, `*wildcard`) e precedenza di corrispondenza.
- [Handler ed estrattori FromRequest](./handler) — `path_text`, `path_int`, `query_*` e `Json<T>`.
- [Modello degli errori](./error) — `ExtractRejection` e `IntoResponse`.
