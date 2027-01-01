---
sidebar_position: 24
title: search
description: "Незалежний від бекенда протокол повнотекстового й фасетного пошуку (SearchIndex), типізована алгебра запитів/фільтрів, потокобезпечний адаптер у пам'яті MemorySearchIndex та REST-адаптер Meilisearch v1."
status: partial
status_detail: "Протокол SearchIndex, типізована алгебра запитів/фільтрів, потокобезпечний MemorySearchIndex та офлайн-обміни REST-адаптера Meilisearch v1 (мок HttpClient, wait_for_task, відображення помилок) мають часткове покриття в інтерпретаторі в наборах core-tests/search/{types, memory, meilisearch/client}; інтеграція з живим сервером Meilisearch і паритет із нативним AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/uk/docs/stdlib/search"
---

# `core.search` — Повнотекстовий та фасетний пошук {#core-search-full-text-and-faceted-search}

`core.search` визначає незалежну від бекенда абстракцію пошуку на **Кільці 5 (domain)**. Код застосунку програмується проти протоколу `SearchIndex` із використанням типізованих значень `SearchQuery`, `SearchFilter` і `SearchResults`, а конкретний адаптер бекенда обирається під час конструювання — або потокобезпечний безмережевий `MemorySearchIndex` (`core.search.memory`, реекспортований із кореня), або `MeiliClient<C>` у `core.search.meilisearch` поверх будь-якого наданого викликачем `core.net.http.HttpClient`.

Підключайте типи протоколу, конструктори та `MemorySearchIndex` із кореня (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`), а адаптер Meilisearch — із `core.search.meilisearch`.

## Вибір пошукового API {#choosing-a-search-api}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Незалежні від бекенда запити, upsert документів та налаштування індексу | Протокол `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (реекспортовано в `core.search`) |
| Безмережевий потокобезпечний внутрішньопроцесний повнотекстовий і фасетний пошук для модульних тестів або вбудованих навантажень | `MemorySearchIndex` | `core.search.memory` (реекспортовано в `core.search`) |
| Промисловий сервер Meilisearch v1 поверх будь-якого `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Компоновані булеві предикати й предикати порівняння з бекенд-нативним обхідним шляхом | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Вбудовані повнотекстові індекси SQLite FTS5 поруч із реляційними таблицями в одному файлі | [`core.database`](/uk/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Швидкий старт {#quick-start}

### Чистий конструктор запиту та налаштувань індексу (запускається без сервера) {#pure-query-builder}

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

### Підключення `MeiliClient` поверх `HttpClient` {#connecting-meiliclient}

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

    // Налаштування фільтрованих і сортованих атрибутів перед запитом.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Додавання або оновлення документа (для Meilisearch fields має бути JSON-об'єктом).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Виконання фільтрованого, сортованого, фасетного запиту.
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

## Структура модулів {#module-layout}

| Модуль | Експорти |
| --- | --- |
| `core.search` | Кореневі реекспорти всіх типів і допоміжних функцій із `core.search.types`, а також `MemorySearchIndex`. |
| `core.search.types` | Протокол `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — потокобезпечний (`Mutex`, `Send`, `Sync`) внутрішньопроцесний адаптер `SearchIndex` для повнотекстового та фасетного пошуку. |
| `core.search.meilisearch` | Реекспортує `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | HTTP-реалізація `SearchIndex` для Meilisearch v1. |

## Модель документа та запиту {#document-and-query-model}

### `Document` {#document}

`Document` виводить `PartialEq`, `Clone` і `Debug` та відкриває два публічні поля:

| Поле | Тип | Роль |
| --- | --- | --- |
| `id` | `Text` | Стабільний ідентифікатор документа для додавання/оновлення (upsert) і видалення. |
| `fields` | `JsonValue` | Індексоване корисне навантаження документа (повнотекстові, фасетні та сортовані атрибути). Для Meilisearch передавайте `JsonValue.JsonObject`. |

### `SearchFilter` {#searchfilter}

`SearchFilter` виводить `Clone` і `Debug` та моделює типізовану алгебру фільтрів із явним виходом на нативний синтаксис бекенда:

| Варіант | Корисне навантаження | Семантика |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Кон'юнкція всіх дочірніх предикатів |
| `Or` | `(List<SearchFilter>)` | Диз'юнкція всіх дочірніх предикатів |
| `Not` | `(Heap<SearchFilter>)` | Заперечення обгорнутого предиката |
| `RawFilter` | `(Text)` | Вираз фільтра нативною мовою бекенда, переданий без змін (наприклад, гео- або векторні фільтри) |

### `SortDirection` і `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` або `Desc`) виводить `Eq`, `Clone` і `Debug` та надає `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) реалізує `PartialEq`, `Eq`, `Clone` і `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` виводить `Clone` і `Debug`. Типи уточнень забезпечують межі пагінації статично та на межах часу виконання:

| Поле | Тип | Значення |
| --- | --- | --- |
| `q` | `Text` | Рядок повнотекстового пошуку; порожній рядок зіставляється з усіма документами. |
| `filter` | `Maybe<SearchFilter>` | Необов'язковий предикат фільтрації, що обмежує знайдені документи. |
| `sort` | `List<SortSpec>` | Упорядковані ключі сортування; перший запис є основним сортуванням. |
| `facets` | `List<Text>` | Атрибути, для яких обчислюється кількість значень фасетів. |
| `limit` | `Int { >= 1, <= 1000 }` | Максимальна кількість збігів на цій сторінці (`1..=1000` включно). |
| `offset` | `Int { >= 0 }` | Невід'ємний зсув пагінації. |
| `fields` | `List<Text>` | Проєкція атрибутів для повернення (порожній список = усі поля). Включайте `"id"` при явних проєкціях для Meilisearch, щоб декодер збігів міг прочитати ідентифікатор. |
| `highlight` | `List<Text>` | Атрибути для підсвічування; повертаються для кожного збігу в `SearchHit.formatted`. |

Використовуйте `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`, щоб сконструювати сторінку зіставлення всіх документів із порожнім `q`, `filter: Maybe.None` та порожніми списками `sort`, `facets`, `fields` і `highlight`.

## Результати та конфігурація індексу {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` і `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Усі три типи результатів виводять `Clone` і `Debug` із публічними полями:

| Тип | Поля |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` виводить `Clone` і `Debug` із вісьмома публічними полями: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` і `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` ініціалізує порожні списки атрибутів/стоп-слів/синонімів, `distinct_attribute: Maybe.None` та типові правила ранжування `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Протокол `SearchIndex` {#searchindex-protocol}

Кожен конкретний пошуковий адаптер реалізує ці шість `async`-методів:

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

| Метод | Контракт успіху |
| --- | --- |
| `search` | Виконує типізований запит і повертає провалідовану сторінку `SearchResults`. |
| `upsert_documents` | Надсилає пакет документів; документи, що збігаються за первинним ключем, замінюються. |
| `delete_document` | Надсилає видалення одного документа за первинним ключем `id`. |
| `delete_by_filter` | Видаляє документи, що відповідають `filter`, і повертає кількість (див. асинхронну примітку Meilisearch нижче). |
| `configure` | Застосовує налаштування індексу; непідтримувані налаштування ігноруються за правилами адаптера. |
| `health` | Перевіряє доступність бекенда легким круговим запитом. |

## Таксономія помилок {#error-taxonomy}

`SearchError` реалізує `Display`, `Debug`, `Clone`, `PartialEq` та `Eq`:

| Варіант | Корисне навантаження | Значення |
| --- | --- | --- |
| `Network` | `(Text)` | Збій транспорту або HTTP-клієнта при зверненні до пошукового сервісу. |
| `InvalidQuery` | `(Text)` | Некоректний або непідтримуваний бекендом запит чи фільтр. |
| `IndexNotFound` | `(Text)` | Цільовий індекс не існує (відображається з HTTP 404 у Meilisearch). |
| `DocumentNotFound` | `(Text)` | Запитаний ідентифікатор документа не існує. |
| `SchemaConflict` | `(Text)` | Конфлікт схеми індексу або первинного ключа. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Пакетне оновлення перевищило ліміт кількості документів бекенда. |
| `Backend` | `(Text)` | Відповідь бекенда не-2xx, некоректний JSON, від'ємні лічильники у відповіді, відсутній ID збігу або збій/таймаут задачі. |

## Адаптер у пам'яті (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` надає потокобезпечний (`Mutex`, `Send`, `Sync`), безмережевий адаптер `SearchIndex` для локального повнотекстового пошуку, розробки та детермінованого офлайн-тестування коду, узагальненого за `S: SearchIndex`.

- **Рушій запитів:** нечутливий до регістру кон'юнктивний повнотекстовий пошук за `searchable_attributes` (або за всіма рядковими полями, коли список порожній) з урахуванням `stop_words` та двонаправлених синонімів `synonyms`.
- **Типізовані фільтри:** обчислює `Eq` (включно з належністю до масиву), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` і `Not`; відхиляє специфічний для бекенда `RawFilter` із помилкою `SearchError.InvalidQuery`.
- **Сортування, унікальність, фасети та проєкція:** стабільне багатоключове сортування `SortSpec` (відсутні значення розташовуються останніми, нічиї розв'язуються за оцінкою релевантності та `id` документа), дедуплікація за `distinct_attribute`, повна агрегація `FacetDistribution` до пагінації, зріз за `offset`/`limit` із точним `estimated_total_hits`, проєкція полів (`query.fields`) і підсвічування термінів тегами `<em>...</em>` у `SearchHit.formatted`.
- **Допоміжні методи життєвого циклу:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` і `Debug`. `delete_by_filter` повертає точну кількість видалених документів.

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

`core.search.meilisearch` реалізує `SearchIndex` поверх [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) за допомогою будь-якого `C: HttpClient`. Запити автентифікуються через `Authorization: Bearer <api_key>`, встановлюють `Accept: application/json` та передають `User-Agent: verum-meilisearch/0.1`.

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `MeiliConfig` | *(приватні поля; `@derive(Clone, Debug)`)* | Кінцева точка `base_url`, `api_key`, `index_uid` і `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Конструює конфігурацію з типовим `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Конкретний адаптер `SearchIndex`, що обгортає `MeiliConfig` та `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Конструює `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Опитує `GET /tasks/{task_uid}` щосекунди, доки статус не стане `"succeeded"`, повертаючи `SearchError.Backend` у разі `"failed"`, `"canceled"`, невідомого статусу чи таймауту. |

### Поведінка на дроті та валідація відповідей {#wire-behavior-and-response-validation}

- `search` надсилає `POST /indexes/{uid}/search`, кодуючи `limit` та `offset` як цілі JSON, елементи `sort` як `"field:asc"` / `"field:desc"`, `fields` як `attributesToRetrieve`, а `highlight` як `attributesToHighlight`. Приймаються як рядкові, так і цілочисельні поля `id` збігів, які надаються як `Text`, зі збереженням сирого JSON збігу в `SearchHit.document`. `_rankingScore` відображається на `score`, а `_formatted` — на `formatted`. Від'ємні лічильники (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` або кількості фасетів) та збіги без рядкового чи цілочисельного `id` повертають `SearchError.Backend`.
- `upsert_documents` надсилає `POST /indexes/{uid}/documents` (порожній список `docs` завершується успіхом локально без HTTP-виклику). Коли `Document.fields` є `JsonValue.JsonObject`, адаптер вставляє `"id"` із `Document.id`.
- `delete_document` надсилає `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` надсилає `POST /indexes/{uid}/documents/delete`; `configure` надсилає `PATCH /indexes/{uid}/settings` для непорожніх полів налаштувань; `health` надсилає `GET /health`.

:::warning{title="Поточні обмеження адаптера Meilisearch"}
- **Ідентифікатори асинхронних задач (UID) не повертаються методами `SearchIndex`:** Meilisearch виконує мутації індексування асинхронно та повертає `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` та `configure` наразі відкидають це тіло відповіді (`delete_by_filter` завжди повертає `Result.Ok(0)`). Щоб дочекатися видимості індексування через `wait_for_task`, отримуйте `task_uid` окремо через кінцеву точку `/tasks` Meilisearch.
- **`MeiliConfig.timeout_ms` не підключено до HTTP-транспорту:** `MeiliClient` делегує запити переданому викликачем `HttpClient`, не додаючи по-запитного таймауту з `MeiliConfig.timeout_ms`. Налаштовуйте таймаути запитів на екземплярі `HttpClient`, який ви передаєте до `meili_client`.
- **Лише об'єктні документи:** `upsert_documents` додає `Document.id` лише тоді, коли `Document.fields` є `JsonValue.JsonObject`; необ'єктні значення передаються без змін і будуть відхилені Meilisearch.
:::

## Реалізація нового адаптера бекенда {#implementing-a-new-backend-adapter}

Щоб додати адаптер іншого пошукового рушія, реалізуйте `SearchIndex` для типу, прив'язаного до одного індексу: перетворіть `SearchFilter`, `SortSpec`, проєкцію полів і пагінацію на запити бекенда; повідомляйте про непідтримувані фільтри через `SearchError.InvalidQuery`; зберігайте статус бекенда та тіла помилок у `SearchError.Backend`; і валідуйте як коректні, так і пошкоджені відповіді.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Кореневі реекспорти `types` і `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — визначення типізованих запитів, фільтрів, результатів, конфігурації та помилок, покриті під інтерпретатором. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — потокобезпечний адаптер `SearchIndex` у пам'яті, покритий в інтерпретаторі за повнотекстовим пошуком, фільтрами, сортуванням, фасетами, унікальністю, пагінацією, проєкцією, підсвічуванням і видаленням. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — REST-адаптер Meilisearch v1, покритий в інтерпретаторі поверх офлайн-мока `HttpClient` (типові налаштування конфігурації, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` та відображення помилок 404/500); інтеграція з живим сервером і паритет із нативним AOT відстежуються окремо. |

## Див. також {#see-also}

- [`core.encoding`](/uk/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` та `decode`.
- [`core.net`](/uk/docs/stdlib/net) — `HttpClient`, `Request`, `Response` та `Method`.
- [`core.storage`](/uk/docs/stdlib/storage) — протокол об'єктного сховища, що використовує той самий патерн адаптера.
- [`core.cache`](/uk/docs/stdlib/cache) — протокол кешу, що використовує той самий патерн адаптера.
