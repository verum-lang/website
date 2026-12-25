---
sidebar_position: 24
title: search
description: "Construa consultas de busca tipadas, consuma resultados e conecte um índice ao adaptador HTTP do Meilisearch."
status: unverified
locale: "pt-br"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/pt-br/docs/stdlib/search"
---

# `core.search` {#core-search}

Um `SearchIndex` representa um índice. O código da aplicação fornece uma `SearchQuery` e recebe `SearchResults`. Um adaptador implementa o mesmo protocolo sobre um serviço de busca. A biblioteca padrão fornece um adaptador Meilisearch respaldado por um `HttpClient` fornecido pelo chamador.

## Modelo de documento {#document-model}

Um `Document` possui dois campos públicos. Seu `id: Text` identifica o documento durante inserção/atualização e exclusão. Seu `fields: JsonValue` contém a carga útil. Use um objeto JSON para um documento do Meilisearch.

## Modelo de consulta {#query-model}

As funções a seguir constroem uma consulta e leem o primeiro resultado. Aplicações e adaptadores podem construir a consulta, corresponder cargas de filtro e ler resultados entre fronteiras de módulos.

```verum
mount core.encoding.json.JsonValue;
mount core.search.types.{SearchFilter, SearchQuery, SearchResults, SortDirection, SortSpec};

fn release_query() -> SearchQuery {
    SearchQuery {
        q: "compiler",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    }
}

fn first_hit_id(results: &SearchResults) -> Maybe<Text> {
    if results.hits.is_empty() { return Maybe.None; }
    Maybe.Some(results.hits[0].id.clone())
}
```

Uma string de consulta vazia corresponde a todos os documentos. `search_query_match_all(limit, offset)` constrói essa consulta com configurações vazias de filtro, ordenação e projeção. O tamanho da página varia de 1 a 1000 inclusive. O deslocamento é um inteiro não negativo. O adaptador codifica ambos como inteiros JSON.

| Campo de consulta | Uso |
| --- | --- |
| `filter` | Compare campos com `Eq`, `Gt`, `Gte`, `Lt` ou `Lte`. Use `In` para pertinência, `And` e `Or` para grupos, e `Not(Heap.new(filter))` para negação. `RawFilter` repassa literalmente uma expressão de backend. |
| `sort` | Lista ordenada de nomes de campos e direções. A primeira entrada é a ordenação primária. |
| `facets` | Atributos para os quais solicitar contagens de valores correspondentes. |
| `fields` | Atributos a recuperar. Inclua `id` em uma projeção explícita ao consumir acertos identificados do Meilisearch. |
| `highlight` | Atributos a destacar. O resultado formatado acompanha cada acerto quando o backend o fornece. |

## Acerto + Resultados {#hit-results}

`SearchHit.id` identifica o documento. `document` retém o JSON retornado, `score` é uma pontuação de classificação em ponto flutuante opcional e `formatted` é JSON opcional. O Meilisearch aceita identificadores de documento inteiros bem como identificadores de texto. Seu adaptador expõe ambos como texto no acerto tipado e preserva o JSON original em `document`. [API de busca do Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` carrega os acertos, o total estimado, o deslocamento da página, o tempo de processamento em milissegundos e as distribuições de facetas. Cada `FacetDistribution` nomeia um atributo e armazena uma lista de pares valor/contagem. Contagens de resposta inválidas e acertos sem um identificador utilizável produzem `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` cria uma configuração de índice com as regras de classificação padrão. Seus campos públicos especificam a chave primária, os atributos pesquisáveis, filtráveis e ordenáveis, palavras de parada, sinônimos, o atributo distinto opcional e as regras de classificação. Sinônimos são pares de um termo e uma lista de alternativas.

## Protocolo SearchIndex {#searchindex-protocol}

| Operação | Resultado em caso de sucesso |
| --- | --- |
| `search` | A página de busca tipada. |
| `upsert_documents` | Submissão de um lote de documentos. |
| `delete_document` | Submissão de uma exclusão por ID do documento. |
| `delete_by_filter` | Um inteiro. O adaptador do Meilisearch atualmente retorna zero na submissão da tarefa. A contagem de exclusões fica disponível separadamente nos detalhes da tarefa. |
| `configure` | Submissão de configurações para o índice. |
| `health` | Conclusão da requisição de saúde do backend. |

O Meilisearch processa alterações de índice de forma assíncrona. Uma submissão bem-sucedida pode preceder a visibilidade na busca. Quando você tem um UID de tarefa, `wait_for_task` consulta até conclusão, falha, cancelamento ou tempo limite.

## Superfície de erros {#error-surface}

Toda operação do protocolo retorna um `Result` com `SearchError`. As variantes distinguem falhas de rede e de backend, consultas inválidas, índices ou documentos ausentes, conflitos de esquema e lotes acima do tamanho. `TooManyDocuments` expõe a contagem submetida e o limite.

## Contrato de adaptador para novos backends {#adapter-contract-for-new-backends}

Implemente `SearchIndex` para um tipo vinculado a um índice. Traduza filtros de consulta, ordenação, projeção e paginação para a requisição do backend. Relate filtros não suportados como `SearchError.InvalidQuery` e preserve erros do backend. Exercite a decodificação de resultados tanto com respostas válidas quanto com dados malformados.
