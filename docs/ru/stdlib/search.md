---
sidebar_position: 24
title: search
description: "Протокол полнотекстового и фасетного поиска, независимый от бэкенда (SearchIndex), типизированная алгебра запросов/фильтров, потокобезопасный адаптер в памяти MemorySearchIndex и REST-адаптер Meilisearch v1."
status: partial
status_detail: "Протокол SearchIndex, типизированная алгебра запросов и фильтров, потокобезопасный MemorySearchIndex и автономные циклы обмена REST-адаптера Meilisearch v1 (мок HttpClient, wait_for_task, отображение ошибок) имеют частичное покрытие под интерпретатором в core-tests/search/{types, memory, meilisearch/client}; интеграция с работающим сервером Meilisearch и паритет с нативным AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/ru/docs/stdlib/search"
---

# `core.search` — полнотекстовый и фасетный поиск {#core-search-full-text-and-faceted-search}

`core.search` определяет абстракцию поиска, независимую от бэкенда, в **Кольце 5 (`domain`)**. Код приложения программируется под протокол `SearchIndex`, используя типизированные значения `SearchQuery`, `SearchFilter` и `SearchResults`, и выбирает конкретный адаптер бэкенда при конструировании — либо потокобезопасный адаптер в памяти без сети `MemorySearchIndex` (`core.search.memory`, реэкспортированный в корне), либо `MeiliClient<C>` в `core.search.meilisearch` поверх любого переданного вызывающей стороной `core.net.http.HttpClient`.

Подключайте типы протокола, конструкторы и `MemorySearchIndex` из корня (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`), а адаптер Meilisearch — из `core.search.meilisearch`.

## Выбор поискового API {#choosing-a-search-api}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Независимые от бэкенда запросы, upsert документов и настройки индекса | Протокол `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (реэкспортируется в `core.search`) |
| Потокобезопасный внутрипроцессный полнотекстовый и фасетный поиск без сети для модульных тестов или встроенных нагрузок | `MemorySearchIndex` | `core.search.memory` (реэкспортируется в `core.search`) |
| Промышленный сервер Meilisearch v1 поверх любого `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Компонуемые булевы предикаты и предикаты сравнения с нативным аварийным выходом бэкенда | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Встроенные полнотекстовые индексы SQLite FTS5 рядом с реляционными таблицами в одном файле | [`core.database`](/ru/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Быстрый старт {#quick-start}

### Чистый конструктор запросов и настроек индекса (запускается без сервера) {#pure-query-builder}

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

### Подключение `MeiliClient` поверх `HttpClient` {#connecting-meiliclient}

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

    // Настроить фильтруемые и сортируемые атрибуты перед выполнением запросов.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Добавить/обновить документ (для Meilisearch fields должен быть JSON-объектом).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Выполнить фильтруемый, сортируемый, фасетный запрос.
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

## Структура модулей {#module-layout}

| Модуль | Экспорты |
| --- | --- |
| `core.search` | Корневые реэкспорты всех типов и вспомогательных функций из `core.search.types`, а также `MemorySearchIndex`. |
| `core.search.types` | Протокол `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — потокобезопасный (`Mutex`, `Send`, `Sync`) внутрипроцессный адаптер `SearchIndex` для полнотекстового и фасетного поиска. |
| `core.search.meilisearch` | Реэкспортирует `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | HTTP-реализация `SearchIndex` для Meilisearch v1. |

## Модель документа и запроса {#document-and-query-model}

### `Document` {#document}

`Document` выводит `PartialEq`, `Clone` и `Debug` и предоставляет два публичных поля:

| Поле | Тип | Назначение |
| --- | --- | --- |
| `id` | `Text` | Стабильный идентификатор документа, используемый при добавлении/обновлении (upsert) и удалении. |
| `fields` | `JsonValue` | Индексируемая полезная нагрузка документа (полнотекстовые, фасетные и сортируемые атрибуты). Передавайте `JsonValue.JsonObject` при работе с Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` выводит `Clone` и `Debug` и моделирует типизированную алгебру фильтров с явным механизмом обхода для специфических выражений бэкенда:

| Вариант | Полезная нагрузка | Семантика |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Конъюнкция всех дочерних предикатов |
| `Or` | `(List<SearchFilter>)` | Дизъюнкция всех дочерних предикатов |
| `Not` | `(Heap<SearchFilter>)` | Отрицание обёрнутого предиката |
| `RawFilter` | `(Text)` | Нативное выражение фильтра бэкенда, передаваемое дословно (например, гео- или векторные фильтры) |

### `SortDirection` и `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` или `Desc`) выводит `Eq`, `Clone` и `Debug` и предоставляет `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) реализует `PartialEq`, `Eq`, `Clone` и `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` выводит `Clone` и `Debug`. Типы-уточнения (refinement types) гарантируют границы пагинации статически и на границах времени выполнения:

| Поле | Тип | Значение |
| --- | --- | --- |
| `q` | `Text` | Строка полнотекстового поиска; пустая строка сопоставляется со всеми документами. |
| `filter` | `Maybe<SearchFilter>` | Опциональный предикат фильтрации, ограничивающий найденные документы. |
| `sort` | `List<SortSpec>` | Упорядоченные ключи сортировки; первый элемент является основной сортировкой. |
| `facets` | `List<Text>` | Атрибуты, для которых вычисляются счётчики значений фасетов. |
| `limit` | `Int { >= 1, <= 1000 }` | Максимум совпадений на этой странице (`1..=1000` включительно). |
| `offset` | `Int { >= 0 }` | Неотрицательное смещение пагинации. |
| `fields` | `List<Text>` | Проекция возвращаемых атрибутов (пустой список = все поля). При явной проекции с Meilisearch включайте `"id"`, чтобы декодирование совпадения могло прочитать идентификатор. |
| `highlight` | `List<Text>` | Атрибуты для подсветки; возвращаются для каждого совпадения в `SearchHit.formatted`. |

Используйте `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` для построения запроса «выбрать всё» с пустым `q`, `filter: Maybe.None` и пустыми списками `sort`, `facets`, `fields` и `highlight`.

## Результаты и конфигурация индекса {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` и `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Все три типа результатов выводят `Clone` и `Debug` с публичными полями:

| Тип | Поля |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` выводит `Clone` и `Debug` с восемью публичными полями: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` и `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` инициализирует пустые списки атрибутов/стоп-слов/синонимов, `distinct_attribute: Maybe.None` и стандартные правила ранжирования `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Протокол `SearchIndex` {#searchindex-protocol}

Каждый конкретный поисковый адаптер реализует следующие шесть `async`-методов:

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

| Метод | Контракт успеха |
| --- | --- |
| `search` | Выполняет типизированный запрос и возвращает провалидированную страницу `SearchResults`. |
| `upsert_documents` | Отправляет пакет документов; документы, совпадающие с существующим первичным ключом, заменяются. |
| `delete_document` | Отправляет удаление одного документа по первичному ключу `id`. |
| `delete_by_filter` | Удаляет документы, соответствующие `filter`, и возвращает количество (см. примечание об асинхронности Meilisearch ниже). |
| `configure` | Применяет настройки индекса; неподдерживаемые настройки игнорируются согласно правилам адаптера. |
| `health` | Проверяет доступность бэкенда лёгким сетевым запросом. |

## Таксономия ошибок {#error-taxonomy}

`SearchError` реализует `Display`, `Debug`, `Clone`, `PartialEq` и `Eq`:

| Вариант | Полезная нагрузка | Значение |
| --- | --- | --- |
| `Network` | `(Text)` | Сбой транспорта или HTTP-клиента при обращении к поисковому сервису. |
| `InvalidQuery` | `(Text)` | Некорректный или неподдерживаемый бэкендом запрос или фильтр. |
| `IndexNotFound` | `(Text)` | Целевой индекс не существует (сопоставляется с HTTP 404 в Meilisearch). |
| `DocumentNotFound` | `(Text)` | Запрошенный идентификатор документа не существует. |
| `SchemaConflict` | `(Text)` | Конфликт схемы индекса или первичного ключа. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Пакетная операция upsert превысила ограничение бэкенда на число документов. |
| `Backend` | `(Text)` | Ответ бэкенда не-2xx, некорректный JSON, отрицательные счётчики в ответе, отсутствующий ID совпадения либо сбой/таймаут задачи. |

## Адаптер в памяти (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` предоставляет потокобезопасный (`Mutex`, `Send`, `Sync`) адаптер `SearchIndex` без сетевых обращений для локального полнотекстового поиска, разработки и детерминированного автономного тестирования кода, обобщённого по `S: SearchIndex`.

- **Движок запросов:** регистронезависимый конъюнктивный полнотекстовый поиск по `searchable_attributes` (или по всем строковым полям, если список пуст) с учётом `stop_words` и двунаправленных синонимов `synonyms`.
- **Типизированные фильтры:** вычисляет `Eq` (включая принадлежность массиву), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` и `Not`; отклоняет специфичный для бэкенда `RawFilter` с ошибкой `SearchError.InvalidQuery`.
- **Сортировка, уникальность, фасеты и проекция:** устойчивая многоключевая сортировка `SortSpec` (отсутствующие значения помещаются в конец, равенство разрешается по оценке релевантности и `id` документа), дедупликация по `distinct_attribute`, полная агрегация `FacetDistribution` до пагинации, срез по `offset`/`limit` с точным `estimated_total_hits`, проекция полей (`query.fields`) и подсветка терминов тегами `<em>...</em>` в `SearchHit.formatted`.
- **Вспомогательные методы жизненного цикла:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` и `Debug`. `delete_by_filter` возвращает точное количество удалённых документов.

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

## Адаптер Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` реализует `SearchIndex` поверх [REST API Meilisearch v1](https://www.meilisearch.com/docs/reference/api/search/search-with-post), используя любой `C: HttpClient`. Запросы аутентифицируются с заголовком `Authorization: Bearer <api_key>`, задают `Accept: application/json` и передают `User-Agent: verum-meilisearch/0.1`.

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `MeiliConfig` | *(приватные поля; `@derive(Clone, Debug)`)* | Конечная точка `base_url`, `api_key`, `index_uid` и `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Сконструировать конфигурацию с `timeout_ms = 10_000` по умолчанию. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Конкретный адаптер `SearchIndex`, оборачивающий `MeiliConfig` и `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Сконструировать `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Опрашивать `GET /tasks/{task_uid}` каждую секунду до статуса `"succeeded"`, возвращая `SearchError.Backend` при `"failed"`, `"canceled"`, неизвестном статусе или таймауте. |

### Сетевое поведение и валидация ответов {#wire-behavior-and-response-validation}

- `search` отправляет `POST /indexes/{uid}/search`, кодируя `limit` и `offset` как целые числа JSON, элементы `sort` как `"field:asc"` / `"field:desc"`, `fields` как `attributesToRetrieve` и `highlight` как `attributesToHighlight`. Принимаются как строковые, так и целочисленные поля `id` совпадений, предоставляемые как `Text` с сохранением сырого JSON совпадения в `SearchHit.document`. `_rankingScore` отображается на `score`, а `_formatted` — на `formatted`. Отрицательные счётчики (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` или счётчики фасетов) и совпадения без строкового или целочисленного `id` возвращают `SearchError.Backend`.
- `upsert_documents` отправляет `POST /indexes/{uid}/documents` (пустой список `docs` завершается успешно локально без HTTP-вызова). Когда `Document.fields` является `JsonValue.JsonObject`, адаптер вставляет `"id"` из `Document.id`.
- `delete_document` отправляет `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` отправляет `POST /indexes/{uid}/documents/delete`; `configure` отправляет `PATCH /indexes/{uid}/settings` для непустых полей настроек; `health` отправляет `GET /health`.

:::warning{title="Текущие ограничения адаптера Meilisearch"}
- **Идентификаторы асинхронных задач (task UID) не возвращаются методами `SearchIndex`:** Meilisearch выполняет мутации индексации асинхронно и возвращает `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` и `configure` в настоящее время отбрасывают это тело ответа (`delete_by_filter` всегда возвращает `Result.Ok(0)`). Чтобы дождаться видимости индексации с помощью `wait_for_task`, получайте `task_uid` отдельно через конечную точку `/tasks` Meilisearch.
- **`MeiliConfig.timeout_ms` не подключён к HTTP-транспорту:** `MeiliClient` делегирует запросы экземпляру `HttpClient` вызывающей стороны без добавления по-запросного таймаута из `MeiliConfig.timeout_ms`. Настраивайте таймауты запросов непосредственно на экземпляре `HttpClient`, передаваемом в `meili_client`.
- **Только документы-объекты:** `upsert_documents` подставляет `Document.id` только тогда, когда `Document.fields` имеет тип `JsonValue.JsonObject`; необъектные значения передаются без изменений и будут отклонены Meilisearch.
:::

## Реализация нового адаптера бэкенда {#implementing-a-new-backend-adapter}

Чтобы добавить адаптер другого поискового движка, реализуйте `SearchIndex` для типа, привязанного к одному индексу: транслируйте `SearchFilter`, `SortSpec`, проекцию полей и пагинацию в запросы бэкенда; сообщайте о неподдерживаемых фильтрах через `SearchError.InvalidQuery`; сохраняйте статус и тела ошибок бэкенда в `SearchError.Backend`; валидируйте как корректные, так и повреждённые полезные нагрузки ответов.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Корневые реэкспорты `types` и `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — типизированные определения запросов, фильтров, результатов, конфигурации и ошибок, покрытые под интерпретатором. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — потокобезопасный адаптер `SearchIndex` в памяти, покрытый под интерпретатором по полнотекстовому поиску, фильтрам, сортировке, фасетам, дедупликации, пагинации, проекции, подсветке и удалению. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — REST-адаптер Meilisearch v1, покрытый под интерпретатором поверх автономного мока `HttpClient` (настройки по умолчанию, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` и отображение ошибок 404/500); интеграция с работающим сервером и паритет с нативным AOT отслеживаются отдельно. |

## См. также {#see-also}

- [`core.encoding`](/ru/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` и `decode`.
- [`core.net`](/ru/docs/stdlib/net) — `HttpClient`, `Request`, `Response` и `Method`.
- [`core.storage`](/ru/docs/stdlib/storage) — протокол объектного хранилища, следующий тому же паттерну адаптера.
- [`core.cache`](/ru/docs/stdlib/cache) — протокол кэша, следующий тому же паттерну адаптера.
