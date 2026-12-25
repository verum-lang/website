---
sidebar_position: 24
title: search
description: "Xây dựng các truy vấn tìm kiếm có kiểu, xử lý kết quả và kết nối một chỉ mục với bộ điều hợp HTTP Meilisearch."
status: unverified
locale: "vi"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/vi/docs/stdlib/search"
---

# `core.search` {#core-search}

Một `SearchIndex` đại diện cho một chỉ mục. Mã ứng dụng cung cấp một `SearchQuery` và nhận về `SearchResults`. Một bộ điều hợp triển khai cùng giao thức đó trên một dịch vụ tìm kiếm. Thư viện chuẩn cung cấp một bộ điều hợp Meilisearch được hỗ trợ bởi một `HttpClient` do bên gọi truyền vào.

## Mô hình tài liệu {#document-model}

Một `Document` có hai trường công khai. Trường `id: Text` định danh tài liệu trong quá trình cập nhật/chèn (upsert) và xóa. Trường `fields: JsonValue` lưu giữ payload. Hãy sử dụng một đối tượng JSON cho một tài liệu Meilisearch.

## Mô hình truy vấn {#query-model}

Các hàm sau đây xây dựng một truy vấn và đọc kết quả đầu tiên. Ứng dụng và bộ điều hợp có thể khởi tạo truy vấn, khớp các payload bộ lọc và đọc kết quả xuyên qua ranh giới mô-đun.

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

Một chuỗi truy vấn rỗng sẽ khớp tất cả các tài liệu. `search_query_match_all(limit, offset)` khởi tạo truy vấn đó với các thiết lập bộ lọc, sắp xếp và chiếu trường (projection) trống. Kích thước trang nằm trong khoảng từ 1 đến 1000 bao gồm cả hai đầu mút. Độ lệch (offset) là một số nguyên không âm. Bộ điều hợp mã hóa cả hai giá trị này thành số nguyên JSON.

| Trường truy vấn | Công dụng |
| --- | --- |
| `filter` | So sánh các trường bằng `Eq`, `Gt`, `Gte`, `Lt` hoặc `Lte`. Dùng `In` để kiểm tra tính thuộc tập hợp, `And` và `Or` để nhóm, và `Not(Heap.new(filter))` để phủ định. `RawFilter` truyền nguyên văn một biểu thức của backend đi qua. |
| `sort` | Danh sách có thứ tự các tên trường và chiều sắp xếp. Mục đầu tiên là tiêu chí sắp xếp chính. |
| `facets` | Các thuộc tính cần yêu cầu số đếm giá trị khớp. |
| `fields` | Các thuộc tính cần truy xuất. Hãy đưa `id` vào phép chiếu tường minh khi sử dụng các kết quả có định danh từ Meilisearch. |
| `highlight` | Các thuộc tính cần tô sáng (highlight). Kết quả đã định dạng sẽ đi kèm mỗi kết quả khớp khi backend cung cấp. |

## Kết quả khớp + Tập kết quả {#hit-results}

`SearchHit.id` định danh tài liệu. `document` giữ lại JSON trả về, `score` là điểm xếp hạng dấu phẩy động tùy chọn và `formatted` là JSON tùy chọn. Meilisearch chấp nhận các định danh tài liệu dạng số nguyên cũng như dạng văn bản. Bộ điều hợp của nó phơi bày cả hai dưới dạng văn bản trong kết quả khớp có kiểu và bảo toàn JSON gốc trong `document`. [API tìm kiếm Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` mang theo các kết quả khớp, tổng số ước tính, độ lệch trang, thời gian xử lý tính bằng mili-giây và các phân phối facet. Mỗi `FacetDistribution` đặt tên một thuộc tính và lưu giữ một danh sách các cặp giá trị/số đếm. Số đếm phản hồi không hợp lệ và các kết quả khớp không có định danh hợp lệ sẽ tạo ra `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` tạo một cấu hình chỉ mục với các quy tắc xếp hạng mặc định. Các trường công khai của nó chỉ định khóa chính, các thuộc tính có thể tìm kiếm, lọc và sắp xếp, các từ dừng (stop words), từ đồng nghĩa, thuộc tính phân biệt tùy chọn và các quy tắc xếp hạng. Từ đồng nghĩa là các cặp gồm một thuật ngữ và một danh sách các từ thay thế.

## Giao thức SearchIndex {#searchindex-protocol}

| Thao tác | Kết quả khi thành công |
| --- | --- |
| `search` | Trang kết quả tìm kiếm có kiểu. |
| `upsert_documents` | Gửi một lô tài liệu lên. |
| `delete_document` | Gửi yêu cầu xóa theo ID tài liệu. |
| `delete_by_filter` | Một số nguyên. Bộ điều hợp Meilisearch hiện trả về 0 khi gửi tác vụ. Số lượng bị xóa sẽ có riêng trong chi tiết tác vụ. |
| `configure` | Gửi các thiết lập cho chỉ mục. |
| `health` | Hoàn tất yêu cầu kiểm tra tình trạng backend. |

Meilisearch xử lý các thay đổi chỉ mục một cách bất đồng bộ. Một lần gửi thành công có thể xảy ra trước khi thay đổi hiển thị trong tìm kiếm. Khi bạn có UID tác vụ, `wait_for_task` sẽ thăm dò (poll) cho đến khi hoàn tất, thất bại, hủy bỏ hoặc hết thời gian chờ.

## Bề mặt lỗi {#error-surface}

Mọi thao tác của giao thức đều trả về một `Result` với `SearchError`. Các biến thể phân biệt rõ lỗi mạng và backend, truy vấn không hợp lệ, chỉ mục hoặc tài liệu bị thiếu, xung đột lược đồ và các lô quá kích thước. `TooManyDocuments` phơi bày số lượng đã gửi và giới hạn cho phép.

## Hợp đồng bộ điều hợp cho các backend mới {#adapter-contract-for-new-backends}

Triển khai `SearchIndex` cho một kiểu được gắn với một chỉ mục. Dịch các bộ lọc truy vấn, thứ tự, phép chiếu và phân trang sang yêu cầu của backend. Báo cáo các bộ lọc không được hỗ trợ là `SearchError.InvalidQuery` và bảo toàn các lỗi của backend. Kiểm thử việc giải mã kết quả với cả các phản hồi hợp lệ lẫn dữ liệu sai định dạng.
