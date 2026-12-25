---
sidebar_position: 7
title: Validação de parâmetros de rota
description: Valide parâmetros de rota inteiros e textuais em requisições Weft e retorne uma resposta HTTP 400 quando um valor falhar na validação.
locale: "pt-br"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/pt-br/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Um handler pode validar um segmento de URL capturado com `refined_path_int` ou `refined_path_text`. Ambas as funções leem um parâmetro nomeado de `WeftRequest` e retornam um `Result<T, ExtractRejection>`. O roteador preenche esses parâmetros quando faz a correspondência do caminho da requisição.

Todos os itens públicos em `core.net.weft.refined_routes` também são reexportados pelo módulo agregador `core.net.weft`.

## Regras de inteiros e texto {#integer-and-text-rules}

| Fábrica | Assinatura | Valores aceitos |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Inteiros decimais com sinal entre `min` e `max`, incluindo ambos os extremos. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Correspondências exatas na `List<Text>` fornecida, incluindo texto Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | De uma a 64 letras ASCII, dígitos ou hifens (`[0-9a-zA-Z-]`). |

Use `refined_path_int(&req, &rule)` para obter um `Int`. Use `refined_path_text(&req, &rule)` para obter um `Text` com posse (*owned*). Cada extrator lê a requisição por meio de uma referência compartilhada.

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

Para uma captura chamada `id`, `02` retorna `Result.Ok(2)`. Uma captura ausente retorna `ExtractRejection.MissingParam(name)`. Sintaxe de inteiro inválida e valores que falham no predicado retornam `ExtractRejection.InvalidParam { name, value, expected }`. Ambas as rejeições implementam `IntoResponse` e produzem o status HTTP 400. O erro preserva a grafia original do segmento, de modo que `0005` aparece como `0005` na mensagem retornada por `public_message()`.

## Predicados personalizados {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` armazena um predicado do tipo `fn(T) -> Bool`. O extrator entrega ao predicado um valor com posse (*owned*). Um predicado textual pode reter esse texto, e uma extração bem-sucedida retorna a grafia original. Forneça uma descrição curta em `expected` para a mensagem pública de erro.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consulte o [roteador](./router) para correspondência de caminhos e a [referência de handlers](./handler) para extratores comuns de caminho e consulta (*query*).
