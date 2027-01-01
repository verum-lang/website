---
sidebar_position: 24
title: "search"
description: "バックエンド非依存の全文検索およびファセット検索プロトコル（SearchIndex）、型付きクエリ／フィルタ代数、スレッドセーフなインメモリ MemorySearchIndex アダプタ、および Meilisearch v1 REST アダプタ。"
status: partial
status_detail: "SearchIndex プロトコル、型付きクエリ／フィルタ代数、スレッドセーフな MemorySearchIndex、および Meilisearch v1 REST アダプタのオフラインラウンドトリップ（モック HttpClient、wait_for_task、エラーマッピング）は、core-tests/search/{types, memory, meilisearch/client} にわたり部分的なインタプリタカバレッジを備えています。実稼働 Meilisearch サーバーとの統合およびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/ja/docs/stdlib/search"
---

# `core.search` — 全文検索およびファセット検索 {#core-search-full-text-and-faceted-search}

`core.search` は **Ring 5（domain）** においてバックエンド非依存の検索抽象化を定義します。アプリケーションコードは型付きの `SearchQuery`、`SearchFilter`、および `SearchResults` 値を用いて `SearchIndex` プロトコルに対してプログラミングを行い、構築時に具体的なバックエンドアダプタを選択します — ネットワーク不要でスレッドセーフな `MemorySearchIndex`（`core.search.memory`、ルートでも再エクスポート）または呼び出し側が提供する任意の `core.net.http.HttpClient` 上で動作する `core.search.meilisearch` の `MeiliClient<C>` のいずれかです。

プロトコル型、コンストラクタ、および `MemorySearchIndex` はルートから（`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`）、Meilisearch アダプタは `core.search.meilisearch` からマウントしてください。

## 検索 API の選択 {#choosing-a-search-api}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| バックエンド非依存のクエリ、ドキュメントのアップサート、およびインデックス設定 | `SearchIndex` プロトコル、`SearchQuery`、`Document`、`IndexConfig` | `core.search.types`（`core.search` で再エクスポート） |
| ユニットテストや組み込みワークロード向けのネットワーク不要・スレッドセーフなインプロセス全文検索およびファセット検索 | `MemorySearchIndex` | `core.search.memory`（`core.search` で再エクスポート） |
| 任意の `core.net.http.HttpClient` 上で動作する本番 Meilisearch v1 サーバー | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| バックエンド固有のエスケープハッチを備えた合成可能なブール述語および比較述語 | `SearchFilter`（`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`） | `core.search.types` |
| 単一ファイル内でリレーショナルテーブルと共存する組み込み SQLite FTS5 全文インデックス | [`core.database`](/ja/docs/stdlib/database)（`core.database.sqlite.native.fts5`） | `core.database.sqlite.native` |

## クイックスタート {#quick-start}

### 純粋なクエリおよびインデックス設定ビルダー（サーバーなしで実行可能） {#pure-query-builder}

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

### `HttpClient` 上での `MeiliClient` の接続 {#connecting-meiliclient}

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

    // クエリを実行する前にフィルタ可能およびソート可能な属性を設定します。
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // ドキュメントをアップサートします（Meilisearch では fields が JSON オブジェクトである必要があります）。
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // フィルタ、ソート、ファセット付きのクエリを実行します。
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

## モジュール構成 {#module-layout}

| モジュール | エクスポート |
| --- | --- |
| `core.search` | `core.search.types` のすべての型およびヘルパー関数に加え、`MemorySearchIndex` のルート再エクスポート。 |
| `core.search.types` | `SearchIndex` プロトコル、`Document`、`SearchFilter`、`SortDirection`、`SortSpec`、`SearchQuery`、`SearchHit`、`FacetDistribution`、`SearchResults`、`IndexConfig`、`SearchError`、`search_query_match_all`、`index_config_default`。 |
| `core.search.memory` | `MemorySearchIndex` — スレッドセーフ（`Mutex`、`Send`、`Sync`）なインプロセス全文検索およびファセット検索 `SearchIndex` アダプタ。 |
| `core.search.meilisearch` | `MeiliConfig`、`MeiliClient`、`meili_config`、`meili_client`、`wait_for_task` の再エクスポート。 |
| `core.search.meilisearch.client` | `SearchIndex` の Meilisearch v1 HTTP 実装。 |

## ドキュメントおよびクエリモデル {#document-and-query-model}

### `Document` {#document}

`Document` は `PartialEq`、`Clone`、および `Debug` を導出し、2 つの公開フィールドを公開します。

| フィールド | 型 | 役割 |
| --- | --- | --- |
| `id` | `Text` | アップサートおよび削除に使用される安定したドキュメント識別子。 |
| `fields` | `JsonValue` | インデックス化されたドキュメントペイロード（全文、ファセット、およびソート属性）。Meilisearch を対象とする場合は `JsonValue.JsonObject` を渡してください。 |

### `SearchFilter` {#searchfilter}

`SearchFilter` は `Clone` と `Debug` を導出し、明示的なバックエンドエスケープハッチを備えた型付きフィルタ代数をモデル化します。

| バリアント | ペイロード | セマンティクス |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | すべての子述語の論理積 |
| `Or` | `(List<SearchFilter>)` | すべての子述語の論理和 |
| `Not` | `(Heap<SearchFilter>)` | ラップされた述語の否定 |
| `RawFilter` | `(Text)` | そのまま渡されるバックエンドネイティブのフィルタ式（例: 位置情報フィルタやベクトルフィルタ） |

### `SortDirection` と `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection`（`Asc` または `Desc`）は `Eq`、`Clone`、および `Debug` を導出し、`reverse(&self) -> SortDirection`（`Asc.reverse() == Desc`、`Desc.reverse() == Asc`）を提供します。
- `SortSpec`（`{ public field: Text, public direction: SortDirection }`）は `PartialEq`、`Eq`、`Clone`、および `Debug` を実装します。

### `SearchQuery` {#searchquery}

`SearchQuery` は `Clone` と `Debug` を導出します。篩型（refinement types）が静的および実行時境界の両方でページネーション上限を強制します。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `q` | `Text` | フリーテキスト検索文字列。空文字列はすべてのドキュメントに一致します。 |
| `filter` | `Maybe<SearchFilter>` | 一致するドキュメントを制約する任意のフィルタ述語。 |
| `sort` | `List<SortSpec>` | 順序付きソートキー。最初のエントリが第 1 ソートになります。 |
| `facets` | `List<Text>` | ファセット値の件数を計算する属性群。 |
| `limit` | `Int { >= 1, <= 1000 }` | このページで返される最大ヒット件数（`1..=1000` 両端包含）。 |
| `offset` | `Int { >= 0 }` | 非負のページネーションオフセット。 |
| `fields` | `List<Text>` | 返す属性の射影（空＝全フィールド）。ヒットのデコードが識別子を読み取れるよう、Meilisearch で明示的射影を使用する場合は `"id"` を含めてください。 |
| `highlight` | `List<Text>` | ハイライト対象の属性。各ヒット内の `SearchHit.formatted` に返されます。 |

空の `q`、`filter: Maybe.None`、および空の `sort`、`facets`、`fields`、`highlight` リストを持つ全件一致ページを構築するには、`search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` を使用してください。

## 結果とインデックス設定 {#results-and-index-configuration}

### `SearchHit`、`FacetDistribution`、および `SearchResults` {#searchhit-facetdistribution-and-searchresults}

これら 3 つの結果型はいずれも公開フィールドを持ち、`Clone` と `Debug` を導出します。

| 型 | フィールド |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` は 8 つの公開フィールドを持ち、`Clone` と `Debug` を導出します：`primary_key: Text`、`searchable_attributes: List<Text>`、`filterable_attributes: List<Text>`、`sortable_attributes: List<Text>`、`stop_words: List<Text>`、`synonyms: List<(Text, List<Text>)>`、`distinct_attribute: Maybe<Text>`、および `ranking_rules: List<Text>`。

`index_config_default(primary_key: Text) -> IndexConfig` は空の属性／ストップワード／同義語リスト、`distinct_attribute: Maybe.None`、および既定のランキングルール `["words", "typo", "proximity", "attribute", "sort", "exactness"]` で初期化します。

## `SearchIndex` プロトコル {#searchindex-protocol}

すべての具象検索アダプタは、次の 6 つの `async` メソッドを実装します。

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

| メソッド | 成功時の契約 |
| --- | --- |
| `search` | 型付きクエリを実行し、検証済みの `SearchResults` ページを返します。 |
| `upsert_documents` | ドキュメントバッチを送信します。既存の主キーに一致するドキュメントは置換されます。 |
| `delete_document` | 主キー `id` による単一ドキュメントの削除を送信します。 |
| `delete_by_filter` | `filter` に一致するドキュメントを削除し、件数を返します（下記の Meilisearch 非同期に関する注記を参照）。 |
| `configure` | インデックス設定を適用します。未対応の設定はアダプタ規則に従って無視されます。 |
| `health` | 軽量なラウンドトリップでバックエンドの可用性をプローブします。 |

## エラー分類体系 {#error-taxonomy}

`SearchError` は `Display`、`Debug`、`Clone`、`PartialEq`、および `Eq` を実装します。

| バリアント | ペイロード | 意味 |
| --- | --- | --- |
| `Network` | `(Text)` | 検索サービスへの到達時におけるトランスポートまたは HTTP クライアントの失敗。 |
| `InvalidQuery` | `(Text)` | 不正な形式、またはバックエンド非対応のクエリやフィルタ。 |
| `IndexNotFound` | `(Text)` | 対象インデックスが存在しない（Meilisearch では HTTP 404 からマッピング）。 |
| `DocumentNotFound` | `(Text)` | 要求されたドキュメント識別子が存在しない。 |
| `SchemaConflict` | `(Text)` | インデックススキーマまたは主キーの競合。 |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | バッチアップサートがバックエンドのドキュメント件数上限を超過した。 |
| `Backend` | `(Text)` | 2xx 以外のバックエンド応答、不正な JSON、負の応答カウント、ヒット ID の欠落、またはタスクの失敗／タイムアウト。 |

## インメモリアダプタ（`core.search.memory`） {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` は、ローカルでの全文検索、開発用途、および `S: SearchIndex` に対してジェネリックなコードの決定論的なオフラインテスト向けに、ネットワーク不要でスレッドセーフ（`Mutex`、`Send`、`Sync`）な `SearchIndex` アダプタを提供します。

- **クエリエンジン:** `searchable_attributes`（空の場合はすべての文字列フィールド）にわたる大文字・小文字を区別しない論理積全文マッチングを行い、`stop_words` および双方向 `synonyms` を適用します。
- **型付きフィルタ:** `Eq`（配列メンバーシップを含む）、`Gt`、`Gte`、`Lt`、`Lte`、`In`、`And`、`Or`、および `Not` を評価します。バックエンド固有の `RawFilter` は `SearchError.InvalidQuery` で拒否します。
- **ソート、重複除去、ファセットおよび射影:** 安定したマルチキー `SortSpec` ソート（欠損値は末尾に配置し、同値は関連度スコアとドキュメント `id` でタイブレーク）、`distinct_attribute` による重複除去、ページネーション前に計算される完全な `FacetDistribution` 集計、正確な `estimated_total_hits` を伴う `offset`/`limit` スライス、フィールド射影（`query.fields`）、および `SearchHit.formatted` での `<em>...</em>` 語句ハイライトを提供します。
- **ライフサイクルヘルパー:** `MemorySearchIndex.new()`（`Default`）、`MemorySearchIndex.with_config(config)`、`len(&self)`、`is_empty(&self)`、`clear(&self)`、`config(&self)`、および `Debug`。`delete_by_filter` は削除されたドキュメントの正確な件数を返します。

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

## Meilisearch v1 アダプタ（`core.search.meilisearch`） {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` は、任意の `C: HttpClient` を用いて [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) 上で `SearchIndex` を実装します。リクエストは `Authorization: Bearer <api_key>` で認証し、`Accept: application/json` を設定して、`User-Agent: verum-meilisearch/0.1` を付与します。

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `MeiliConfig` | *(非公開フィールド；`@derive(Clone, Debug)`)* | エンドポイント `base_url`、`api_key`、`index_uid`、および `timeout_ms: Int { >= 1 }`。 |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | 既定の `timeout_ms = 10_000` で設定を構築します。 |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | `MeiliConfig` と `HttpClient` をラップする具象 `SearchIndex` アダプタ。 |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | `MeiliClient` を構築します。 |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | ステータスが `"succeeded"` になるまで毎秒 `GET /tasks/{task_uid}` をポーリングし、`"failed"`、`"canceled"`、未知のステータス、またはタイムアウト時に `SearchError.Backend` を返します。 |

### ワイヤ挙動と応答検証 {#wire-behavior-and-response-validation}

- `search` は `POST /indexes/{uid}/search` を送信し、`limit` と `offset` を JSON 整数として、`sort` エントリを `"field:asc"` / `"field:desc"` として、`fields` を `attributesToRetrieve` として、`highlight` を `attributesToHighlight` としてエンコードします。文字列と整数のどちらのヒット `id` フィールドも受理されて `Text` として公開され、生のヒット JSON は `SearchHit.document` に保持されます。`_rankingScore` は `score` に、`_formatted` は `formatted` にマッピングされます。負のカウント（`estimatedTotalHits`/`totalHits`、`offset`、`processingTimeMs`、またはファセットカウント）および文字列または整数の `id` を欠くヒットは `SearchError.Backend` を返します。
- `upsert_documents` は `POST /indexes/{uid}/documents` を送信します（空の `docs` リストは HTTP 呼び出しを行わずにローカルで成功します）。`Document.fields` が `JsonValue.JsonObject` の場合、アダプタは `Document.id` から `"id"` を挿入します。
- `delete_document` は `DELETE /indexes/{uid}/documents/{id}` を送信します。`delete_by_filter` は `POST /indexes/{uid}/documents/delete` を送信し、`configure` は空でない設定フィールドに対して `PATCH /indexes/{uid}/settings` を送信し、`health` は `GET /health` を送信します。

:::warning{title="現在の Meilisearch アダプタの制限事項"}
- **非同期タスク UID が `SearchIndex` メソッドから返されない:** Meilisearch はインデックス更新ミューテーションを非同期に実行し、`{ "taskUid": ... }` を返します。`upsert_documents`、`delete_document`、`delete_by_filter`、および `configure` は現在そのレスポンスボディを破棄します（`delete_by_filter` は常に `Result.Ok(0)` を返します）。`wait_for_task` でインデックス反映を待機するには、Meilisearch の `/tasks` エンドポイント経由で `task_uid` を別途取得してください。
- **`MeiliConfig.timeout_ms` が HTTP トランスポートに接続されていない:** `MeiliClient` は `MeiliConfig.timeout_ms` からリクエスト単位のタイムアウトを付与することなく、呼び出し側の `HttpClient` へリクエストを委譲します。リクエストタイムアウトは `meili_client` に渡す `HttpClient` インスタンス側で設定してください。
- **オブジェクトドキュメントのみ:** `upsert_documents` は `Document.fields` が `JsonValue.JsonObject` である場合にのみ `Document.id` を注入します。非オブジェクト値は変更されずにそのまま渡され、Meilisearch によって拒否されます。
:::

## 新しいバックエンドアダプタの実装 {#implementing-a-new-backend-adapter}

別の検索エンジンアダプタを追加するには、1 つのインデックスにバインドされた型に対して `SearchIndex` を実装します。`SearchFilter`、`SortSpec`、フィールド射影、およびページネーションをバックエンドリクエストに変換し、未対応のフィルタは `SearchError.InvalidQuery` で報告し、バックエンドのステータスとエラーボディを `SearchError.Backend` に保持して、正常な応答ペイロードと不正な応答ペイロードの双方を検証してください。

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | `types` および `MemorySearchIndex` のルート再エクスポート。 |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — 型付きクエリ、フィルタ、結果、設定、およびエラー定義がインタプリタ下でカバーされています。 |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — 全文検索、フィルタ、ソート、ファセット、重複除去、ページネーション、射影、ハイライト、および削除にわたりインタプリタ下でカバーされたスレッドセーフなインメモリ `SearchIndex` アダプタ。 |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — オフラインのモック `HttpClient` 上でインタプリタ下にてカバーされた Meilisearch v1 REST アダプタ（既定の設定、`search`、`upsert_documents`、`delete_document`、`delete_by_filter`、`configure`、`health`、`wait_for_task`、および 404/500 エラーマッピング）。実稼働サーバーとの統合およびネイティブ AOT パリティは別途追跡されています。 |

## 関連項目 {#see-also}

- [`core.encoding`](/ja/docs/stdlib/encoding) — `JsonValue`、`JsonMap`、`encode`、および `decode`。
- [`core.net`](/ja/docs/stdlib/net) — `HttpClient`、`Request`、`Response`、および `Method`。
- [`core.storage`](/ja/docs/stdlib/storage) — 同じアダプタパターンに従うオブジェクトストレージプロトコル。
- [`core.cache`](/ja/docs/stdlib/cache) — 同じアダプタパターンに従うキャッシュプロトコル。
