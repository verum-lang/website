---
sidebar_position: 24
title: search
description: Construir consultas de búsqueda tipadas, consumir resultados y conectar un índice al adaptador HTTP de Meilisearch.
status: regression-only
locale: "es"
canonicalId: "stdlib/search"
canonicalSha256: "d2ba94d9f2ca569e"
slug: "/es/docs/stdlib/search"
---

# `core.search` {#core-search}

Un `SearchIndex` representa un índice. El código de aplicación proporciona un `SearchQuery` y recibe `SearchResults`. Un adaptador implementa el mismo protocolo sobre un servicio de búsqueda. La biblioteca estándar proporciona un adaptador de Meilisearch respaldado por un `HttpClient` suministrado por el llamador.

## Modelo de documentos {#document-model}

Un `Document` tiene dos campos públicos. Su `id: Text` identifica el documento durante la inserción o actualización y la eliminación. Su `fields: JsonValue` contiene la carga útil. Utilice un objeto JSON para un documento de Meilisearch.

## Modelo de consultas {#query-model}

Las siguientes funciones construyen una consulta y leen el primer resultado. Las aplicaciones y los adaptadores pueden construir la consulta, hacer coincidir cargas útiles de filtros y leer resultados entre límites de módulos.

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

Una cadena de consulta vacía coincide con todos los documentos. `search_query_match_all(limit, offset)` construye esa consulta con ajustes vacíos de filtro, ordenación y proyección. El tamaño de página oscila entre 1 y 1000 inclusive. El desplazamiento es un entero no negativo. El adaptador codifica ambos como enteros JSON.

| Campo de consulta | Uso |
| --- | --- |
| `filter` | Compare campos con `Eq`, `Gt`, `Gte`, `Lt` o `Lte`. Use `In` para pertenencia, `And` y `Or` para grupos, y `Not(Heap.new(filter))` para negación. `RawFilter` pasa una expresión del backend literalmente. |
| `sort` | Lista ordenada de nombres de campo y direcciones. La primera entrada es la ordenación principal. |
| `facets` | Atributos para los que se solicitan recuentos de valores coincidentes. |
| `fields` | Atributos a recuperar. Incluya `id` en una proyección explícita al consumir resultados identificados de Meilisearch. |
| `highlight` | Atributos a resaltar. El resultado formateado acompaña a cada coincidencia cuando el backend lo proporciona. |

## Coincidencias y resultados {#hit-results}

`SearchHit.id` identifica el documento. `document` conserva el JSON devuelto, `score` es una puntuación de clasificación en coma flotante opcional y `formatted` es un JSON opcional. Meilisearch acepta identificadores de documento enteros además de identificadores de texto. Su adaptador expone ambos como texto en la coincidencia tipada y conserva el JSON original en `document`. [API de búsqueda de Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` transporta las coincidencias, el total estimado, el desplazamiento de página, el tiempo de procesamiento en milisegundos y las distribuciones de facetas. Cada `FacetDistribution` nombra un atributo y contiene una lista de pares valor/recuento. Los recuentos de respuesta inválidos y las coincidencias sin un identificador utilizable producen `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` crea una configuración de índice con las reglas de clasificación predeterminadas. Sus campos públicos especifican la clave primaria, los atributos buscables, filtrables y ordenables, las palabras vacías, los sinónimos, el atributo distinto opcional y las reglas de clasificación. Los sinónimos son pares de un término y una lista de alternativas.

## Protocolo SearchIndex {#searchindex-protocol}

| Operación | Resultado en caso de éxito |
| --- | --- |
| `search` | La página de búsqueda tipada. |
| `upsert_documents` | Envío de un lote de documentos. |
| `delete_document` | Envío de una eliminación por ID de documento. |
| `delete_by_filter` | Un entero. El adaptador de Meilisearch devuelve actualmente cero al enviar la tarea. El recuento de eliminaciones pasa a estar disponible por separado en los detalles de la tarea. |
| `configure` | Envío de la configuración del índice. |
| `health` | Finalización de la solicitud de estado del backend. |

Meilisearch procesa los cambios de índice de forma asíncrona. Un envío exitoso puede preceder a la visibilidad en la búsqueda. Cuando disponga de un UID de tarea, `wait_for_task` sondea hasta su finalización, fallo, cancelación o tiempo de espera agotado.

## Superficie de errores {#error-surface}

Cada operación del protocolo devuelve un `Result` con `SearchError`. Las variantes distinguen fallos de red y de backend, consultas inválidas, índices o documentos ausentes, conflictos de esquema y lotes demasiado grandes. `TooManyDocuments` expone el recuento enviado y el límite.

## Contrato de adaptador para nuevos backends {#adapter-contract-for-new-backends}

Implemente `SearchIndex` para un tipo vinculado a un índice. Traduzca los filtros, el orden, la proyección y la paginación de la consulta a la solicitud del backend. Informe los filtros no soportados como `SearchError.InvalidQuery` y preserve los errores del backend. Ejercite la decodificación de resultados tanto con respuestas válidas como con datos malformados.
