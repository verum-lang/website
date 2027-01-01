---
sidebar_position: 24
title: search
description: "Giao thức tìm kiếm toàn văn và phân diện (faceted) không phụ thuộc backend (SearchIndex), đại số truy vấn/bộ lọc có định kiểu, bộ điều hợp trong bộ nhớ an toàn luồng MemorySearchIndex và bộ điều hợp REST Meilisearch v1."
status: partial
status_detail: "Giao thức SearchIndex, đại số truy vấn/bộ lọc có định kiểu, MemorySearchIndex an toàn luồng và các lượt khứ hồi ngoại tuyến của bộ điều hợp REST Meilisearch v1 (HttpClient giả lập, wait_for_task, ánh xạ lỗi) có độ bao phủ trình thông dịch ở mức partial trên core-tests/search/{types, memory, meilisearch/client}; việc tích hợp máy chủ Meilisearch trực tiếp và tính tương đương AOT native được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/vi/docs/stdlib/search"
---

# `core.search` — Tìm kiếm toàn văn và phân diện {#core-search-full-text-and-faceted-search}

`core.search` định nghĩa lớp trừu tượng tìm kiếm không phụ thuộc backend ở **Vành 5 (`domain`)**. Mã ứng dụng lập trình dựa trên giao thức `SearchIndex` bằng các giá trị có định kiểu `SearchQuery`, `SearchFilter` và `SearchResults`, và chọn một bộ điều hợp backend cụ thể tại thời điểm khởi tạo — hoặc `MemorySearchIndex` an toàn luồng không dùng mạng (`core.search.memory`, được tái xuất ở gốc) hoặc `MeiliClient<C>` trong `core.search.meilisearch` chạy trên bất kỳ `core.net.http.HttpClient` nào do bên gọi cung cấp.

Mount các kiểu giao thức, hàm tạo và `MemorySearchIndex` từ gốc (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) và bộ điều hợp Meilisearch từ `core.search.meilisearch`.

## Chọn API tìm kiếm {#choosing-a-search-api}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Truy vấn không phụ thuộc backend, thao tác chèn/cập nhật tài liệu (upsert) và cấu hình chỉ mục | Giao thức `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (tái xuất tại `core.search`) |
| Tìm kiếm toàn văn & phân diện trong tiến trình, không dùng mạng, an toàn luồng cho kiểm thử đơn vị hoặc tác vụ nhúng | `MemorySearchIndex` | `core.search.memory` (tái xuất tại `core.search`) |
| Máy chủ Meilisearch v1 thực tế qua bất kỳ `core.net.http.HttpClient` nào | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Vị từ logic & so sánh có thể tổ hợp cùng cửa thoát đặc thù cho backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Chỉ mục toàn văn SQLite FTS5 nhúng song song với các bảng quan hệ trong cùng một tệp | [`core.database`](/vi/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Khởi đầu nhanh {#quick-start}

### Trình tạo truy vấn và cấu hình chỉ mục thuần túy (chạy được không cần máy chủ) {#pure-query-builder}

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

### Kết nối `MeiliClient` qua `HttpClient` {#connecting-meiliclient}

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

    // Cấu hình các thuộc tính lọc được và sắp xếp được trước khi truy vấn.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Cập nhật/chèn một tài liệu (fields phải là đối tượng JSON cho Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Chạy truy vấn có lọc, sắp xếp và phân diện.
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

## Bố cục mô-đun {#module-layout}

| Mô-đun | Các mục xuất |
| --- | --- |
| `core.search` | Tái xuất gốc toàn bộ kiểu và hàm trợ giúp từ `core.search.types` cùng với `MemorySearchIndex`. |
| `core.search.types` | Giao thức `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — bộ điều hợp `SearchIndex` toàn văn và phân diện nội tiến trình an toàn luồng (`Mutex`, `Send`, `Sync`). |
| `core.search.meilisearch` | Tái xuất `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Bản triển khai HTTP Meilisearch v1 của `SearchIndex`. |

## Mô hình tài liệu và truy vấn {#document-and-query-model}

### `Document` {#document}

`Document` dẫn xuất `PartialEq`, `Clone` và `Debug`, và phơi bày hai trường công khai:

| Trường | Kiểu | Vai trò |
| --- | --- | --- |
| `id` | `Text` | Định danh tài liệu ổn định dùng để cập nhật/chèn và xóa. |
| `fields` | `JsonValue` | Phần tải tài liệu được lập chỉ mục (thuộc tính toàn văn, phân diện và sắp xếp). Cung cấp một `JsonValue.JsonObject` khi nhắm tới Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` dẫn xuất `Clone` và `Debug` và mô hình hóa một đại số bộ lọc có định kiểu kèm lối thoát tường minh cho backend:

| Biến thể | Phần tải | Ngữ nghĩa |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Phép hội của mọi vị từ con |
| `Or` | `(List<SearchFilter>)` | Phép tuyển của mọi vị từ con |
| `Not` | `(Heap<SearchFilter>)` | Phép phủ định vị từ được bọc |
| `RawFilter` | `(Text)` | Biểu thức lọc gốc của backend được truyền nguyên văn (ví dụ bộ lọc địa lý hoặc vectơ) |

### `SortDirection` và `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` hoặc `Desc`) dẫn xuất `Eq`, `Clone` và `Debug`, và cung cấp `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) triển khai `PartialEq`, `Eq`, `Clone` và `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` dẫn xuất `Clone` và `Debug`. Các kiểu tinh chỉnh cưỡng chế biên phân trang cả tĩnh lẫn tại ranh giới thời gian chạy:

| Trường | Kiểu | Ý nghĩa |
| --- | --- | --- |
| `q` | `Text` | Chuỗi tìm kiếm văn bản tự do; chuỗi rỗng khớp mọi tài liệu. |
| `filter` | `Maybe<SearchFilter>` | Vị từ lọc tùy chọn ràng buộc các tài liệu khớp. |
| `sort` | `List<SortSpec>` | Các khóa sắp xếp có thứ tự; mục đầu tiên là tiêu chí sắp xếp chính. |
| `facets` | `List<Text>` | Các thuộc tính cần tính số đếm giá trị phân diện. |
| `limit` | `Int { >= 1, <= 1000 }` | Số kết quả khớp tối đa trả về trên trang này (`1..=1000` bao gồm cả hai đầu mút). |
| `offset` | `Int { >= 0 }` | Độ lệch phân trang không âm. |
| `fields` | `List<Text>` | Phép chiếu các thuộc tính cần trả về (rỗng = mọi trường). Hãy đưa `"id"` vào khi dùng phép chiếu tường minh với Meilisearch để việc giải mã kết quả đọc được định danh. |
| `highlight` | `List<Text>` | Các thuộc tính cần tô sáng; được trả về theo từng kết quả khớp bên trong `SearchHit.formatted`. |

Dùng `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` để tạo một trang khớp toàn bộ với `q` rỗng, `filter: Maybe.None`, và các danh sách `sort`, `facets`, `fields`, `highlight` rỗng.

## Kết quả và cấu hình chỉ mục {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` và `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Cả ba kiểu kết quả đều dẫn xuất `Clone` và `Debug` với các trường công khai:

| Kiểu | Các trường |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` dẫn xuất `Clone` và `Debug` với tám trường công khai: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` và `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` khởi tạo các danh sách thuộc tính/từ dừng/từ đồng nghĩa rỗng, `distinct_attribute: Maybe.None` và các quy tắc xếp hạng mặc định `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Giao thức `SearchIndex` {#searchindex-protocol}

Mọi bộ điều hợp tìm kiếm cụ thể đều triển khai sáu phương thức `async` sau:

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

| Phương thức | Hợp đồng khi thành công |
| --- | --- |
| `search` | Thực thi truy vấn có định kiểu và trả về một trang `SearchResults` đã thẩm định. |
| `upsert_documents` | Gửi một lô tài liệu; các tài liệu khớp với khóa chính đã tồn tại sẽ bị thay thế. |
| `delete_document` | Gửi yêu cầu xóa một tài liệu đơn theo khóa chính `id`. |
| `delete_by_filter` | Xóa các tài liệu khớp `filter` và trả về số lượng (xem lưu ý bất đồng bộ của Meilisearch bên dưới). |
| `configure` | Áp dụng thiết lập chỉ mục; các thiết lập không được hỗ trợ bị bỏ qua theo quy tắc của bộ điều hợp. |
| `health` | Thăm dò tính sẵn sàng của backend bằng một lượt khứ hồi nhẹ. |

## Phân loại lỗi {#error-taxonomy}

`SearchError` triển khai `Display`, `Debug`, `Clone`, `PartialEq` và `Eq`:

| Biến thể | Phần tải | Ý nghĩa |
| --- | --- | --- |
| `Network` | `(Text)` | Lỗi tầng vận chuyển hoặc HTTP client khi kết nối tới dịch vụ tìm kiếm. |
| `InvalidQuery` | `(Text)` | Truy vấn hoặc bộ lọc sai định dạng hoặc không được backend hỗ trợ. |
| `IndexNotFound` | `(Text)` | Chỉ mục đích không tồn tại (được Meilisearch ánh xạ từ HTTP 404). |
| `DocumentNotFound` | `(Text)` | Định danh tài liệu được yêu cầu không tồn tại. |
| `SchemaConflict` | `(Text)` | Xung đột lược đồ chỉ mục hoặc khóa chính. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Lô cập nhật/chèn vượt quá giới hạn số tài liệu của backend. |
| `Backend` | `(Text)` | Phản hồi không phải 2xx từ backend, JSON sai định dạng, số đếm phản hồi âm, thiếu ID kết quả hoặc tác vụ thất bại/hết thời gian chờ. |

## Bộ điều hợp trong bộ nhớ (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` cung cấp một bộ điều hợp `SearchIndex` an toàn luồng (`Mutex`, `Send`, `Sync`), không dùng mạng cho tìm kiếm toàn văn cục bộ, phát triển và kiểm thử ngoại tuyến tất định đối với mã tổng quát trên `S: SearchIndex`.

- **Động cơ truy vấn:** khớp toàn văn hội (conjunctive) không phân biệt hoa thường trên `searchable_attributes` (hoặc tất cả các trường chuỗi khi rỗng), tuân thủ `stop_words` và từ đồng nghĩa hai chiều (`synonyms`).
- **Bộ lọc có định kiểu:** đánh giá `Eq` (bao gồm kiểm tra phần tử thuộc mảng), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` và `Not`; từ chối `RawFilter` đặc thù của backend bằng `SearchError.InvalidQuery`.
- **Sắp xếp, khử trùng lặp, phân diện và phép chiếu:** sắp xếp đa khóa ổn định `SortSpec` (các giá trị thiếu được xếp cuối, các trường hợp bằng nhau phân tách theo điểm liên quan và `id` tài liệu), khử trùng lặp theo `distinct_attribute`, tổng hợp `FacetDistribution` đầy đủ được tính trước khi phân trang, cắt lát `offset`/`limit` với `estimated_total_hits` chính xác, phép chiếu trường (`query.fields`) và tô sáng thuật ngữ `<em>...</em>` trong `SearchHit.formatted`.
- **Trợ giúp vòng đời:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` và `Debug`. `delete_by_filter` trả về số lượng chính xác các tài liệu đã bị xóa.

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

## Bộ điều hợp Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` triển khai `SearchIndex` trên [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) bằng bất kỳ `C: HttpClient` nào. Các yêu cầu xác thực bằng `Authorization: Bearer <api_key>`, đặt `Accept: application/json` và mang `User-Agent: verum-meilisearch/0.1`.

| Mục | Chữ ký | Mô tả |
| --- | --- | --- |
| `MeiliConfig` | *(trường riêng tư; `@derive(Clone, Debug)`)* | Điểm cuối `base_url`, `api_key`, `index_uid` và `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Tạo cấu hình với mặc định `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Bộ điều hợp `SearchIndex` cụ thể bọc `MeiliConfig` và một `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Tạo một `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Thăm dò `GET /tasks/{task_uid}` mỗi giây cho đến khi trạng thái là `"succeeded"`, trả về `SearchError.Backend` khi gặp `"failed"`, `"canceled"`, trạng thái không xác định hoặc hết thời gian chờ. |

### Hành vi đường truyền và thẩm định phản hồi {#wire-behavior-and-response-validation}

- `search` gửi `POST /indexes/{uid}/search`, mã hóa `limit` và `offset` thành số nguyên JSON, các mục `sort` thành `"field:asc"` / `"field:desc"`, `fields` thành `attributesToRetrieve` và `highlight` thành `attributesToHighlight`. Cả trường `id` kết quả dạng chuỗi lẫn số nguyên đều được chấp nhận và phơi bày dưới dạng `Text` trong khi bảo toàn JSON kết quả thô trong `SearchHit.document`. `_rankingScore` ánh xạ sang `score` và `_formatted` ánh xạ sang `formatted`. Các số đếm âm (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` hoặc số đếm phân diện) và các kết quả thiếu `id` dạng chuỗi hoặc số nguyên sẽ trả về `SearchError.Backend`.
- `upsert_documents` gửi `POST /indexes/{uid}/documents` (một danh sách `docs` rỗng thành công cục bộ mà không gọi HTTP). Khi `Document.fields` là `JsonValue.JsonObject`, bộ điều hợp chèn `"id"` từ `Document.id`.
- `delete_document` gửi `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` gửi `POST /indexes/{uid}/documents/delete`; `configure` gửi `PATCH /indexes/{uid}/settings` cho các trường thiết lập khác rỗng; `health` gửi `GET /health`.

:::warning{title="Các giới hạn hiện tại của bộ điều hợp Meilisearch"}
- **UID tác vụ bất đồng bộ không được các phương thức `SearchIndex` phơi bày:** Meilisearch thực thi các thao tác ghi chỉ mục một cách bất đồng bộ và trả về `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` và `configure` hiện bỏ qua phần thân phản hồi đó (`delete_by_filter` luôn trả về `Result.Ok(0)`). Để chặn chờ đến khi thay đổi chỉ mục hiển thị bằng `wait_for_task`, hãy lấy `task_uid` riêng qua điểm cuối `/tasks` của Meilisearch.
- **`MeiliConfig.timeout_ms` chưa được nối vào tầng vận chuyển HTTP:** `MeiliClient` ủy quyền yêu cầu cho `HttpClient` của bên gọi mà không gắn thời gian chờ theo từng yêu cầu từ `MeiliConfig.timeout_ms`. Hãy cấu hình thời gian chờ yêu cầu trên thực thể `HttpClient` bạn truyền vào `meili_client`.
- **Chỉ hỗ trợ tài liệu dạng đối tượng:** `upsert_documents` chỉ chèn `Document.id` khi `Document.fields` là `JsonValue.JsonObject`; các giá trị không phải đối tượng được truyền nguyên văn và sẽ bị Meilisearch từ chối.
:::

## Triển khai bộ điều hợp backend mới {#implementing-a-new-backend-adapter}

Để thêm một bộ điều hợp công cụ tìm kiếm khác, hãy triển khai `SearchIndex` cho một kiểu gắn với một chỉ mục: dịch `SearchFilter`, `SortSpec`, phép chiếu trường và phân trang sang yêu cầu của backend; báo cáo các bộ lọc không được hỗ trợ qua `SearchError.InvalidQuery`; bảo toàn trạng thái và thân lỗi của backend trong `SearchError.Backend`; và thẩm định cả phần tải phản hồi hợp lệ lẫn sai định dạng.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Tái xuất gốc của `types` và `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — định nghĩa truy vấn, bộ lọc, kết quả, cấu hình và lỗi có định kiểu được bao phủ dưới trình thông dịch. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — bộ điều hợp `SearchIndex` trong bộ nhớ an toàn luồng được bao phủ dưới trình thông dịch trên tìm kiếm toàn văn, bộ lọc, sắp xếp, phân diện, distinct, phân trang, phép chiếu, tô sáng và xóa. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — bộ điều hợp REST Meilisearch v1 được bao phủ dưới trình thông dịch thông qua một `HttpClient` giả lập ngoại tuyến (cấu hình mặc định, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` và ánh xạ lỗi 404/500); việc tích hợp máy chủ trực tiếp và tính tương đương AOT native được theo dõi riêng. |

## Xem thêm {#see-also}

- [`core.encoding`](/vi/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` và `decode`.
- [`core.net`](/vi/docs/stdlib/net) — `HttpClient`, `Request`, `Response` và `Method`.
- [`core.storage`](/vi/docs/stdlib/storage) — giao thức lưu trữ đối tượng tuân theo cùng mẫu bộ điều hợp.
- [`core.cache`](/vi/docs/stdlib/cache) — giao thức bộ nhớ đệm tuân theo cùng mẫu bộ điều hợp.
