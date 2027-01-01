---
sidebar_position: 24
title: search
description: Protocolo de busca textual completa e facetada agnóstico de backend (SearchIndex), álgebra tipada de consulta/filtro, adaptador em memória thread-safe MemorySearchIndex e adaptador REST Meilisearch v1.
status: partial
status_detail: "O protocolo SearchIndex, a álgebra tipada de consulta/filtro, o MemorySearchIndex thread-safe e viagens de ida e volta offline do adaptador REST Meilisearch v1 (HttpClient simulado, wait_for_task, mapeamento de erros) possuem cobertura parcial sob o interpretador em core-tests/search/{types, memory, meilisearch/client}; a integração com servidor Meilisearch ao vivo e a paridade nativa AOT são rastreadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/pt-br/docs/stdlib/search"
---

# `core.search` — Busca textual completa e facetada {#core-search-full-text-and-faceted-search}

`core.search` define uma abstração de busca agnóstica de backend no **Anel 5 (`domain`)**. O código da aplicação programa contra o protocolo `SearchIndex` usando valores tipados `SearchQuery`, `SearchFilter` e `SearchResults`, e seleciona um adaptador de backend concreto no momento da construção — seja o `MemorySearchIndex` thread-safe sem rede (`core.search.memory`, reexportado na raiz) ou `MeiliClient<C>` em `core.search.meilisearch` sobre qualquer `core.net.http.HttpClient` fornecido pelo chamador.

Monte tipos de protocolo, construtores e `MemorySearchIndex` a partir da raiz (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) e o adaptador Meilisearch a partir de `core.search.meilisearch`.

## Escolhendo uma API de busca {#choosing-a-search-api}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Consultas agnósticas de backend, inserções/atualizações de documentos e configurações de índice | Protocolo `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (reexportado em `core.search`) |
| Busca textual completa e facetada em processo, thread-safe e sem rede para testes unitários ou cargas embarcadas | `MemorySearchIndex` | `core.search.memory` (reexportado em `core.search`) |
| Servidor Meilisearch v1 em produção sobre qualquer `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Predicados booleanos e de comparação combináveis com válvula de escape nativa do backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Índices de texto completo SQLite FTS5 embarcados junto a tabelas relacionais em um único arquivo | [`core.database`](/pt-br/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Início rápido {#quick-start}

### Construtor puro de consulta e configurações de índice (executável sem servidor) {#pure-query-builder}

```verum
mount core.encoding.json.{JsonValue};
mount core.search.{
    SearchFilter, SearchQuery, SortDirection, SortSpec, index_config_default,
};

fn main() {
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];

    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    assert_eq(query.limit, 25);
    assert_eq(settings.filterable_attributes.len(), 2);
    print(f"search query ok: q={query.q}, limit={query.limit}\n");
}
```

### Conectando `MeiliClient` sobre um `HttpClient` {#connecting-meiliclient}

```verum
mount core.encoding.json.{JsonMap, JsonValue, json_object, json_string, json_bool};
mount core.search.{
    Document, SearchError, SearchFilter, SearchIndex, SearchQuery,
    SearchResults, SortDirection, SortSpec, index_config_default,
};
mount core.search.meilisearch.{MeiliClient, meili_client, meili_config};
mount core.net.http.HttpClient;

async fn setup_and_query<C: HttpClient>(http: C) -> Result<SearchResults, SearchError> {
    let cfg = meili_config("http://127.0.0.1:7700", "master-key", "packages");
    let index: MeiliClient<C> = meili_client(cfg, http);

    // Configure atributos filtráveis e ordenáveis antes de consultar.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Insere ou atualiza um documento (os campos devem ser um objeto JSON para o Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Executa uma consulta filtrada, ordenada e facetada.
    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    index.search(&query).await
}
```

## Organização dos módulos {#module-layout}

| Módulo | Exportações |
| --- | --- |
| `core.search` | Reexportações na raiz de todos os tipos e funções auxiliares de `core.search.types`, além de `MemorySearchIndex`. |
| `core.search.types` | Protocolo `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — adaptador `SearchIndex` em processo, thread-safe (`Mutex`, `Send`, `Sync`), para busca textual completa e facetada. |
| `core.search.meilisearch` | Reexporta `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implementação HTTP do Meilisearch v1 de `SearchIndex`. |

## Modelo de documento e consulta {#document-and-query-model}

### `Document` {#document}

`Document` deriva `PartialEq`, `Clone` e `Debug` e expõe dois campos públicos:

| Campo | Tipo | Papel |
| --- | --- | --- |
| `id` | `Text` | Identificador estável do documento usado para inserção/atualização e exclusão. |
| `fields` | `JsonValue` | Carga útil indexada do documento (atributos de texto completo, facetas e ordenação). Forneça um `JsonValue.JsonObject` ao direcionar para o Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` deriva `Clone` e `Debug` e modela uma álgebra tipada de filtros com uma válvula de escape explícita de backend:

| Variante | Carga útil | Semântica |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Conjunção de todos os predicados filhos |
| `Or` | `(List<SearchFilter>)` | Disjunção de todos os predicados filhos |
| `Not` | `(Heap<SearchFilter>)` | Negação do predicado encapsulado |
| `RawFilter` | `(Text)` | Expressão de filtro nativa do backend repassada literalmente (por exemplo, filtros geográficos ou vetoriais) |

### `SortDirection` e `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` ou `Desc`) deriva `Eq`, `Clone` e `Debug`, e fornece `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implementa `PartialEq`, `Eq`, `Clone` e `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` deriva `Clone` e `Debug`. Tipos de refinamento impõem limites de paginação estaticamente e nas fronteiras de tempo de execução:

| Campo | Tipo | Significado |
| --- | --- | --- |
| `q` | `Text` | String de busca em texto livre; string vazia corresponde a todos os documentos. |
| `filter` | `Maybe<SearchFilter>` | Predicado de filtro opcional que restringe os documentos correspondentes. |
| `sort` | `List<SortSpec>` | Chaves de ordenação ordenadas; a primeira entrada é a ordenação primária. |
| `facets` | `List<Text>` | Atributos para os quais calcular contagens de valores de facetas. |
| `limit` | `Int { >= 1, <= 1000 }` | Máximo de acertos retornados nesta página (`1..=1000` inclusivo). |
| `offset` | `Int { >= 0 }` | Deslocamento de paginação não negativo. |
| `fields` | `List<Text>` | Projeção de atributos a retornar (vazio = todos os campos). Inclua `"id"` ao usar projeções explícitas com o Meilisearch para que a decodificação de acertos possa ler o identificador. |
| `highlight` | `List<Text>` | Atributos a destacar; retornados por acerto dentro de `SearchHit.formatted`. |

Use `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` para construir uma página que corresponde a todos com `q` vazio, `filter: Maybe.None` e listas `sort`, `facets`, `fields` e `highlight` vazias.

## Resultados e configuração de índice {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` e `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Todos os três tipos de resultado derivam `Clone` e `Debug` com campos públicos:

| Tipo | Campos |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` deriva `Clone` e `Debug` com oito campos públicos: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` e `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` inicializa listas vazias de atributos/stop-words/sinônimos, `distinct_attribute: Maybe.None` e as regras de classificação padrão `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protocolo `SearchIndex` {#searchindex-protocol}

Todo adaptador de busca concreto implementa estes seis métodos `async`:

```verum
public type SearchIndex is protocol {
    async fn search(&self, query: &SearchQuery) -> Result<SearchResults, SearchError>;
    async fn upsert_documents(&self, docs: &List<Document>) -> Result<(), SearchError>;
    async fn delete_document(&self, id: &Text) -> Result<(), SearchError>;
    async fn delete_by_filter(&self, filter: &SearchFilter) -> Result<Int, SearchError>;
    async fn configure(&self, config: &IndexConfig) -> Result<(), SearchError>;
    async fn health(&self) -> Result<(), SearchError>;
};
```

| Método | Contrato de sucesso |
| --- | --- |
| `search` | Executa a consulta tipada e retorna uma página `SearchResults` validada. |
| `upsert_documents` | Envia um lote de documentos; documentos que correspondam a uma chave primária existente são substituídos. |
| `delete_document` | Envia a exclusão de um único documento pela chave primária `id`. |
| `delete_by_filter` | Exclui documentos que correspondam a `filter` e retorna uma contagem (veja a nota assíncrona do Meilisearch abaixo). |
| `configure` | Aplica configurações do índice; configurações não suportadas são ignoradas conforme as regras do adaptador. |
| `health` | Sonda a disponibilidade do backend com uma viagem de ida e volta leve. |

## Taxonomia de erros {#error-taxonomy}

`SearchError` implementa `Display`, `Debug`, `Clone`, `PartialEq` e `Eq`:

| Variante | Carga útil | Significado |
| --- | --- | --- |
| `Network` | `(Text)` | Falha de transporte ou do cliente HTTP ao alcançar o serviço de busca. |
| `InvalidQuery` | `(Text)` | Consulta ou filtro malformado ou não suportado pelo backend. |
| `IndexNotFound` | `(Text)` | O índice de destino não existe (mapeado a partir de HTTP 404 pelo Meilisearch). |
| `DocumentNotFound` | `(Text)` | O identificador de documento solicitado não existe. |
| `SchemaConflict` | `(Text)` | Conflito de esquema de índice ou chave primária. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | A inserção/atualização em lote excedeu o limite de documentos do backend. |
| `Backend` | `(Text)` | Resposta do backend diferente de 2xx, JSON malformado, contagens negativas na resposta, ID de acerto ausente ou falha/timeout de tarefa. |

## Adaptador em memória (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` fornece um adaptador `SearchIndex` thread-safe (`Mutex`, `Send`, `Sync`) e sem rede para busca textual completa local, desenvolvimento e testes offline determinísticos de código genérico sobre `S: SearchIndex`.

- **Motor de consultas:** correspondência textual completa conjuntiva sem distinção de maiúsculas/minúsculas em `searchable_attributes` (ou em todos os campos de string quando vazio), respeitando `stop_words` e `synonyms` bidirecionais.
- **Filtros tipados:** avalia `Eq` (incluindo pertinência em arrays), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` e `Not`; rejeita `RawFilter` específico de backend com `SearchError.InvalidQuery`.
- **Ordenação, deduplicação, facetas e projeção:** ordenação estável com múltiplas chaves via `SortSpec` (valores ausentes ordenados por último, empates resolvidos por pontuação de relevância e `id` do documento), deduplicação por `distinct_attribute`, agregação completa de `FacetDistribution` calculada antes da paginação, fatiamento por `offset`/`limit` com `estimated_total_hits` preciso, projeção de campos (`query.fields`) e destaque de termos `<em>...</em>` em `SearchHit.formatted`.
- **Auxiliares de ciclo de vida:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` e `Debug`. `delete_by_filter` retorna o número exato de documentos removidos.

```verum
mount core.encoding.json.{JsonMap, json_bool, json_int, json_object, json_string};
mount core.search.{
    Document, MemorySearchIndex, SearchFilter, SearchIndex,
    SearchQuery, SortDirection, SortSpec,
};

async fn local_search_example() {
    let idx = MemorySearchIndex.new();
    let mut fields = JsonMap.new();
    fields.insert("name".to_text(), json_string("verum-http".to_text()));
    fields.insert("stable".to_text(), json_bool(true));
    fields.insert("downloads".to_text(), json_int(1200));

    let docs: List<Document> = [Document { id: "pkg-1".to_text(), fields: json_object(fields) }];
    idx.upsert_documents(&docs).await.unwrap();

    let query = SearchQuery {
        q: "http".to_text(),
        filter: Maybe.Some(SearchFilter.Eq { field: "stable".to_text(), value: json_bool(true) }),
        sort: [SortSpec { field: "downloads".to_text(), direction: SortDirection.Desc }],
        facets: List.new(),
        limit: 10,
        offset: 0,
        fields: List.new(),
        highlight: ["name".to_text()],
    };
    let res = idx.search(&query).await.unwrap();
    assert_eq(res.estimated_total_hits, 1);
}
```

## Adaptador Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` implementa `SearchIndex` sobre a [API REST v1 do Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post) usando qualquer `C: HttpClient`. As requisições autenticam com `Authorization: Bearer <api_key>`, definem `Accept: application/json` e carregam `User-Agent: verum-meilisearch/0.1`.

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `MeiliConfig` | *(campos privados; `@derive(Clone, Debug)`)* | Endpoint `base_url`, `api_key`, `index_uid` e `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Constrói uma configuração com padrão `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Adaptador concreto de `SearchIndex` envolvendo `MeiliConfig` e um `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Constrói um `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Consulta `GET /tasks/{task_uid}` a cada segundo até o status ser `"succeeded"`, retornando `SearchError.Backend` em `"failed"`, `"canceled"`, status desconhecido ou timeout. |

### Comportamento de rede e validação de resposta {#wire-behavior-and-response-validation}

- `search` envia `POST /indexes/{uid}/search`, codificando `limit` e `offset` como inteiros JSON, entradas de `sort` como `"field:asc"` / `"field:desc"`, `fields` como `attributesToRetrieve` e `highlight` como `attributesToHighlight`. Tanto campos `id` de acerto em string quanto inteiros são aceitos e expostos como `Text`, preservando o JSON bruto do acerto em `SearchHit.document`. `_rankingScore` mapeia para `score` e `_formatted` mapeia para `formatted`. Contagens negativas (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` ou contagens de facetas) e acertos sem um `id` string ou inteiro retornam `SearchError.Backend`.
- `upsert_documents` envia `POST /indexes/{uid}/documents` (uma lista `docs` vazia tem sucesso localmente sem chamada HTTP). Quando `Document.fields` é um `JsonValue.JsonObject`, o adaptador insere `"id"` a partir de `Document.id`.
- `delete_document` envia `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` envia `POST /indexes/{uid}/documents/delete`; `configure` envia `PATCH /indexes/{uid}/settings` para campos de configuração não vazios; `health` envia `GET /health`.

:::warning{title="Limitações atuais do adaptador Meilisearch"}
- **UIDs de tarefas assíncronas não são expostos pelos métodos de `SearchIndex`:** O Meilisearch executa mutações de indexação assincronamente e retorna `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` e `configure` atualmente descartam esse corpo de resposta (`delete_by_filter` sempre retorna `Result.Ok(0)`). Para aguardar a visibilidade da indexação com `wait_for_task`, obtenha o `task_uid` separadamente por meio do endpoint `/tasks` do Meilisearch.
- **`MeiliConfig.timeout_ms` não está conectado ao transporte HTTP:** `MeiliClient` delega requisições ao `HttpClient` do chamador sem anexar um timeout por requisição a partir de `MeiliConfig.timeout_ms`. Configure timeouts de requisição na instância `HttpClient` passada para `meili_client`.
- **Apenas documentos objeto:** `upsert_documents` injeta `Document.id` apenas quando `Document.fields` é um `JsonValue.JsonObject`; valores que não sejam objetos são repassados sem modificação e serão rejeitados pelo Meilisearch.
:::

## Implementando um novo adaptador de backend {#implementing-a-new-backend-adapter}

Para adicionar outro adaptador de motor de busca, implemente `SearchIndex` para um tipo vinculado a um índice: traduza `SearchFilter`, `SortSpec`, projeção de campos e paginação para requisições do backend; relate filtros não suportados por meio de `SearchError.InvalidQuery`; preserve status e corpos de erro do backend em `SearchError.Backend`; e valide tanto cargas úteis de resposta válidas quanto malformadas.

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Reexportações na raiz de `types` e `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — definições tipadas de consulta, filtro, resultado, configuração e erro cobertas sob o interpretador. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — adaptador `SearchIndex` em memória thread-safe coberto em busca textual completa, filtros, ordenação, facetas, deduplicação, paginação, projeção, destaque e exclusão sob o interpretador. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adaptador REST v1 do Meilisearch coberto sob o interpretador sobre um `HttpClient` simulado offline (padrões de configuração, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` e mapeamento de erros 404/500); a integração com servidor ao vivo e a paridade nativa AOT são rastreadas separadamente. |

## Veja também {#see-also}

- [`core.encoding`](/pt-br/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` e `decode`.
- [`core.net`](/pt-br/docs/stdlib/net) — `HttpClient`, `Request`, `Response` e `Method`.
- [`core.storage`](/pt-br/docs/stdlib/storage) — protocolo de armazenamento de objetos seguindo o mesmo padrão de adaptador.
- [`core.cache`](/pt-br/docs/stdlib/cache) — protocolo de cache seguindo o mesmo padrão de adaptador.
