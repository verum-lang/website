---
sidebar_position: 7
title: "Validação de parâmetros de rota"
description: "Extração de parâmetros de caminho inteiros e textuais verificados por predicados com PathRefinement<T>, fábricas de regras integradas e rejeições automáticas HTTP 400."
status: unverified
status_detail: "PathRefinement<T>, fábricas de regras e refined_path_int/refined_path_text estão implementados em core.net.weft.refined_routes; não existe linha de conformidade dedicada por submódulo em INVENTORY.md."
locale: "pt-br"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/pt-br/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` valida segmentos de caminho de URL capturados de
`WeftRequest` em relação a predicados tipados antes que o código de domínio seja
executado. Todos os itens públicos são reexportados a partir do módulo agregador
`core.net.weft`.

## Início rápido {#quick-start}

Construa regras de caminho reutilizáveis para inteiros, listas de permissão, slugs e predicados personalizados com `PathRefinement<T>`:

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

## Fábricas de regras integradas {#built-in-rule-factories}

| Fábrica | Assinatura | Valores aceitos |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Inteiros decimais com sinal `min <= n <= max` (inclusivo) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Membro exato de `allowed` (incluindo texto Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 a 64 letras ASCII, dígitos ou hifens (`[0-9a-zA-Z-]`) |

## Funções de extração {#extraction-functions}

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

Ambos os extratores tomam emprestados `&WeftRequest` e `&PathRefinement<T>`:

- Para uma captura inteira como `02`, `refined_path_int` analisa o texto decimal
  e verifica o predicado, retornando `Result.Ok(2)`.
- Uma captura ausente retorna `ExtractRejection.MissingParam(name)`.
- Sintaxe não inteira ou falha no predicado retorna
  `ExtractRejection.InvalidParam { name, value, expected }`, preservando a
  grafia original do segmento da URL (por exemplo, `0005` em `public_message()`).
- `ExtractRejection` implementa `IntoResponse` e renderiza ambas as variantes
  de falha como HTTP `400 Bad Request`.

## Predicados personalizados {#custom-predicates}

Defina regras de caminho específicas do domínio com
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

O extrator passa um `T` com posse para `check: fn(T) -> Bool` e retorna a
grafia original para capturas de texto aceitas. Mantenha `expected` conciso e
seguro para o cliente, pois ele aparece em `ExtractRejection.public_message()`.

## Exemplo completo de servidor {#worked-server-example}

Este exemplo completo registra uma rota parametrizada em `Router`, valida
`:version` e `:slug` dentro de um `Handler`, converte qualquer
`ExtractRejection` em uma resposta HTTP 400 e vincula o servidor com `WeftApp`:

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

## Veja também {#see-also}

- [Router](/pt-br/docs/stdlib/net/weft/router) — sintaxe de padrões de caminho (`:param`, `*wildcard`) e precedência de correspondência.
- [Handler e extratores FromRequest](/pt-br/docs/stdlib/net/weft/handler) — `path_text`, `path_int`, `query_*` e `Json<T>`.
- [Modelo de erro](/pt-br/docs/stdlib/net/weft/error) — `ExtractRejection` e `IntoResponse`.
