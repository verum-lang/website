---
sidebar_position: 24
title: search
description: "Protocolo de búsqueda de texto completo y por facetas agnóstico del backend (SearchIndex), álgebra tipada de consultas/filtros, adaptador en memoria seguro para hilos MemorySearchIndex y adaptador REST de Meilisearch v1."
status: partial
status_detail: "El protocolo SearchIndex, el álgebra tipada de consultas/filtros, el adaptador seguro para hilos MemorySearchIndex y los viajes de ida y vuelta sin conexión del adaptador REST de Meilisearch v1 (HttpClient simulado, wait_for_task, mapeo de errores) cuentan con cobertura parcial bajo el intérprete en core-tests/search/{types, memory, meilisearch/client}; la integración con un servidor Meilisearch activo y la paridad AOT nativa se siguen por separado."
locale: "es"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/es/docs/stdlib/search"
---

# `core.search` — Búsqueda de texto completo y por facetas {#core-search-full-text-and-faceted-search}

`core.search` define una abstracción de búsqueda agnóstica del backend en **Ring 5 (domain)**. El código de aplicación programa contra el protocolo `SearchIndex` usando valores tipados `SearchQuery`, `SearchFilter` y `SearchResults`, y selecciona un adaptador de backend concreto en tiempo de construcción — ya sea el adaptador `MemorySearchIndex` seguro para hilos y sin red (`core.search.memory`, reexportado en la raíz) o `MeiliClient<C>` en `core.search.meilisearch` sobre cualquier `core.net.http.HttpClient` suministrado por quien llama.

Importa tipos de protocolo, constructores y `MemorySearchIndex` desde la raíz (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) y el adaptador de Meilisearch desde `core.search.meilisearch`.

## Cómo elegir una API de búsqueda {#choosing-a-search-api}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Consultas agnósticas del backend, operaciones *upsert* de documentos y configuración de índices | Protocolo `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (reexportado en `core.search`) |
| Búsqueda de texto completo y por facetas en proceso, sin red y segura para hilos para pruebas unitarias o cargas embebidas | `MemorySearchIndex` | `core.search.memory` (reexportado en `core.search`) |
| Servidor Meilisearch v1 en producción sobre cualquier `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Predicados booleanos y de comparación componibles con válvula de escape nativa del backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Índices embebidos de texto completo SQLite FTS5 junto a tablas relacionales en un solo archivo | [`core.database`](/es/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Inicio rápido {#quick-start}

### Constructor puro de consultas y configuración de índice (ejecutable sin servidor) {#pure-query-builder}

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

### Conectar `MeiliClient` sobre un `HttpClient` {#connecting-meiliclient}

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

    // Configurar atributos filtrables y ordenables antes de consultar.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Insertar o actualizar un documento (fields debe ser un objeto JSON para Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Ejecutar una consulta filtrada, ordenada y con facetas.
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

## Estructura de módulos {#module-layout}

| Módulo | Exportaciones |
| --- | --- |
| `core.search` | Reexportaciones raíz de todos los tipos y funciones auxiliares de `core.search.types` más `MemorySearchIndex`. |
| `core.search.types` | Protocolo `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — adaptador `SearchIndex` en proceso seguro para hilos (`Mutex`, `Send`, `Sync`) de texto completo y por facetas. |
| `core.search.meilisearch` | Reexporta `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implementación HTTP de Meilisearch v1 de `SearchIndex`. |

## Modelo de documento y consulta {#document-and-query-model}

### `Document` {#document}

`Document` deriva `PartialEq`, `Clone` y `Debug`, y expone dos campos públicos:

| Campo | Tipo | Rol |
| --- | --- | --- |
| `id` | `Text` | Identificador estable de documento usado para inserción/actualización (*upsert*) y eliminación. |
| `fields` | `JsonValue` | Carga útil indexada del documento (atributos de texto completo, facetas y ordenación). Proporciona un `JsonValue.JsonObject` al apuntar a Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` deriva `Clone` y `Debug` y modela un álgebra de filtros tipada con una vía de escape explícita hacia el backend:

| Variante | Carga útil | Semántica |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Conjunción de todos los predicados hijos |
| `Or` | `(List<SearchFilter>)` | Disyunción de todos los predicados hijos |
| `Not` | `(Heap<SearchFilter>)` | Negación del predicado envuelto |
| `RawFilter` | `(Text)` | Expresión de filtro nativa del backend pasada literalmente (por ejemplo, filtros geográficos o vectoriales) |

### `SortDirection` y `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` o `Desc`) deriva `Eq`, `Clone` y `Debug`, y proporciona `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implementa `PartialEq`, `Eq`, `Clone` y `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` deriva `Clone` y `Debug`. Los tipos de refinamiento aplican límites de paginación de forma estática y en las fronteras de tiempo de ejecución:

| Campo | Tipo | Significado |
| --- | --- | --- |
| `q` | `Text` | Cadena de búsqueda en texto libre; la cadena vacía coincide con todos los documentos. |
| `filter` | `Maybe<SearchFilter>` | Predicado de filtro opcional que restringe los documentos coincidentes. |
| `sort` | `List<SortSpec>` | Claves de ordenación ordenadas; la primera entrada es la ordenación primaria. |
| `facets` | `List<Text>` | Atributos para los cuales calcular conteos de valores de facetas. |
| `limit` | `Int { >= 1, <= 1000 }` | Máximo de coincidencias devueltas en esta página (`1..=1000` inclusivo). |
| `offset` | `Int { >= 0 }` | Desplazamiento de paginación no negativo. |
| `fields` | `List<Text>` | Proyección de atributos a devolver (vacío = todos los campos). Incluye `"id"` al usar proyecciones explícitas con Meilisearch para que la decodificación de coincidencias pueda leer el identificador. |
| `highlight` | `List<Text>` | Atributos a resaltar; devueltos por cada coincidencia dentro de `SearchHit.formatted`. |

Usa `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` para construir una página que coincida con todo, con `q` vacío, `filter: Maybe.None` y listas vacías de `sort`, `facets`, `fields` y `highlight`.

## Resultados y configuración del índice {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` y `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Los tres tipos de resultado derivan `Clone` y `Debug` con campos públicos:

| Tipo | Campos |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` deriva `Clone` y `Debug` con ocho campos públicos: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` y `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` inicializa listas vacías de atributos/palabras vacías/sinónimos, `distinct_attribute: Maybe.None` y las reglas de ordenación predeterminadas `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protocolo `SearchIndex` {#searchindex-protocol}

Todo adaptador de búsqueda concreto implementa estos seis métodos `async`:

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

| Método | Contrato de éxito |
| --- | --- |
| `search` | Ejecuta la consulta tipada y devuelve una página `SearchResults` validada. |
| `upsert_documents` | Envía un lote de documentos; los documentos que coinciden con una clave primaria existente se reemplazan. |
| `delete_document` | Envía la eliminación de un único documento por clave primaria `id`. |
| `delete_by_filter` | Elimina documentos que coinciden con `filter` y devuelve un conteo (véase la nota asíncrona de Meilisearch más abajo). |
| `configure` | Aplica ajustes de índice; los ajustes no soportados se ignoran según las reglas del adaptador. |
| `health` | Sondea la disponibilidad del backend con un viaje de ida y vuelta ligero. |

## Taxonomía de errores {#error-taxonomy}

`SearchError` implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq`:

| Variante | Carga útil | Significado |
| --- | --- | --- |
| `Network` | `(Text)` | Fallo de transporte o cliente HTTP al alcanzar el servicio de búsqueda. |
| `InvalidQuery` | `(Text)` | Consulta o filtro mal formado o no soportado por el backend. |
| `IndexNotFound` | `(Text)` | El índice destino no existe (mapeado desde HTTP 404 por Meilisearch). |
| `DocumentNotFound` | `(Text)` | El identificador de documento solicitado no existe. |
| `SchemaConflict` | `(Text)` | Conflicto de esquema de índice o clave primaria. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | La inserción/actualización por lotes superó el límite de conteo de documentos del backend. |
| `Backend` | `(Text)` | Respuesta de backend distinta de 2xx, JSON mal formado, conteos de respuesta negativos, ID de coincidencia faltante o fallo/tiempo agotado de tarea. |

## Adaptador en memoria (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` proporciona un adaptador `SearchIndex` seguro para hilos (`Mutex`, `Send`, `Sync`) y sin red para búsqueda local de texto completo, desarrollo y pruebas deterministas sin conexión de código genérico sobre `S: SearchIndex`.

- **Motor de consultas:** coincidencia conjuntiva de texto completo insensible a mayúsculas/minúsculas sobre `searchable_attributes` (o todos los campos de cadena cuando está vacío), respetando `stop_words` y `synonyms` bidireccionales.
- **Filtros tipados:** evalúa `Eq` (incluida la pertenencia a arreglos), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` y `Not`; rechaza `RawFilter` específico de backend con `SearchError.InvalidQuery`.
- **Ordenación, unicidad, facetas y proyección:** ordenación estable multiclave con `SortSpec` (los valores ausentes se ordenan al final; los empates se resuelven por puntuación de relevancia e `id` del documento), deduplicación por `distinct_attribute`, agregación completa de `FacetDistribution` calculada antes de la paginación, recorte por `offset`/`limit` con `estimated_total_hits` preciso, proyección de campos (`query.fields`) y resaltado de términos con `<em>...</em>` en `SearchHit.formatted`.
- **Auxiliares de ciclo de vida:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` y `Debug`. `delete_by_filter` devuelve el número exacto de documentos eliminados.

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

`core.search.meilisearch` implementa `SearchIndex` sobre la [API REST de Meilisearch v1](https://www.meilisearch.com/docs/reference/api/search/search-with-post) usando cualquier `C: HttpClient`. Las solicitudes se autentican con `Authorization: Bearer <api_key>`, establecen `Accept: application/json` y envían `User-Agent: verum-meilisearch/0.1`.

| Elemento | Signatura | Descripción |
| --- | --- | --- |
| `MeiliConfig` | *(campos privados; `@derive(Clone, Debug)`)* | Punto final `base_url`, `api_key`, `index_uid` y `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Construye una configuración con `timeout_ms = 10_000` por defecto. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Adaptador concreto `SearchIndex` que envuelve `MeiliConfig` y un `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Construye un `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Sondea `GET /tasks/{task_uid}` cada segundo hasta que el estado es `"succeeded"`, devolviendo `SearchError.Backend` ante `"failed"`, `"canceled"`, estado desconocido o tiempo agotado. |

### Comportamiento en el cable y validación de respuestas {#wire-behavior-and-response-validation}

- `search` envía `POST /indexes/{uid}/search`, codificando `limit` y `offset` como enteros JSON, las entradas de `sort` como `"field:asc"` / `"field:desc"`, `fields` como `attributesToRetrieve` y `highlight` como `attributesToHighlight`. Se aceptan campos `id` de coincidencia tanto de tipo cadena como entero y se exponen como `Text`, preservando el JSON crudo de la coincidencia en `SearchHit.document`. `_rankingScore` se mapea a `score` y `_formatted` se mapea a `formatted`. Los conteos negativos (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` o conteos de facetas) y las coincidencias que carecen de un `id` de cadena o entero devuelven `SearchError.Backend`.
- `upsert_documents` envía `POST /indexes/{uid}/documents` (una lista vacía de `docs` tiene éxito localmente sin llamada HTTP). Cuando `Document.fields` es un `JsonValue.JsonObject`, el adaptador inserta `"id"` desde `Document.id`.
- `delete_document` envía `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` envía `POST /indexes/{uid}/documents/delete`; `configure` envía `PATCH /indexes/{uid}/settings` para los campos de configuración no vacíos; `health` envía `GET /health`.

:::warning{title="Limitaciones actuales del adaptador Meilisearch"}
- **Los UID de tareas asíncronas no se exponen mediante los métodos de `SearchIndex`:** Meilisearch ejecuta las mutaciones de indexación de forma asíncrona y devuelve `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` y `configure` actualmente descartan ese cuerpo de respuesta (`delete_by_filter` siempre devuelve `Result.Ok(0)`). Para bloquear hasta la visibilidad de la indexación con `wait_for_task`, obtén el `task_uid` por separado mediante el punto final `/tasks` de Meilisearch.
- **`MeiliConfig.timeout_ms` no está conectado al transporte HTTP:** `MeiliClient` delega las solicitudes en el `HttpClient` del invocador sin adjuntar un tiempo de espera por solicitud desde `MeiliConfig.timeout_ms`. Configura los tiempos de espera de solicitud en la instancia `HttpClient` que pasas a `meili_client`.
- **Solo documentos objeto:** `upsert_documents` inyecta `Document.id` únicamente cuando `Document.fields` es un `JsonValue.JsonObject`; los valores que no son objetos pasan sin modificaciones y serán rechazados por Meilisearch.
:::

## Implementación de un nuevo adaptador de backend {#implementing-a-new-backend-adapter}

Para añadir otro adaptador de motor de búsqueda, implementa `SearchIndex` para un tipo vinculado a un índice: traduce `SearchFilter`, `SortSpec`, la proyección de campos y la paginación a solicitudes del backend; informa los filtros no soportados mediante `SearchError.InvalidQuery`; preserva el estado del backend y los cuerpos de error en `SearchError.Backend`; y valida tanto las cargas útiles de respuesta válidas como las mal formadas.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Reexportaciones raíz de `types` y `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — definiciones tipadas de consulta, filtro, resultado, configuración y error cubiertas bajo el intérprete. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — adaptador `SearchIndex` en memoria seguro para hilos cubierto en texto completo, filtros, ordenación, facetas, unicidad, paginación, proyección, resaltado y eliminación bajo el intérprete. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adaptador REST de Meilisearch v1 cubierto bajo el intérprete sobre un `HttpClient` simulado sin conexión (valores predeterminados de configuración, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` y mapeo de errores 404/500); la integración con un servidor activo y la paridad AOT nativa se siguen por separado. |

## Véase también {#see-also}

- [`core.encoding`](/es/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` y `decode`.
- [`core.net`](/es/docs/stdlib/net) — `HttpClient`, `Request`, `Response` y `Method`.
- [`core.storage`](/es/docs/stdlib/storage) — protocolo de almacenamiento de objetos siguiendo el mismo patrón de adaptador.
- [`core.cache`](/es/docs/stdlib/cache) — protocolo de caché siguiendo el mismo patrón de adaptador.
