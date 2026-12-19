---
sidebar_position: 24
title: search
description: 型付き検索クエリの構築、結果の消費、および Meilisearch HTTP アダプタへのインデックス接続を行います。
status: unverified
locale: "ja"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/ja/docs/stdlib/search"
---

# `core.search` {#core-search}

`SearchIndex` は 1 つのインデックスを表します。アプリケーションコードは `SearchQuery` を渡し、`SearchResults` を受け取ります。アダプタは検索サービス上で同じプロトコルを実装します。標準ライブラリは、呼び出し元が提供する `HttpClient` に支えられた Meilisearch アダプタを提供します。

## ドキュメントモデル {#document-model}

`Document` には 2 つの公開フィールドがあります。`id: Text` はアップサートおよび削除時にドキュメントを識別します。`fields: JsonValue` はペイロードを保持します。Meilisearch のドキュメントには JSON オブジェクトを使用してください。

## クエリモデル {#query-model}

次の関数はクエリを構築し、最初の結果を読み取ります。アプリケーションとアダプタはモジュール境界を越えてクエリを構築し、フィルタペイロードを照合し、結果を読み取ることができます。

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

空のクエリ文字列はすべてのドキュメントに一致します。`search_query_match_all(limit, offset)` は、空のフィルタ、ソート、およびプロジェクション設定でそのクエリを構築します。ページサイズは 1 以上 1000 以下です。オフセットは非負整数です。アダプタは両方を JSON 整数としてエンコードします。

| クエリフィールド | 用途 |
| --- | --- |
| `filter` | `Eq`、`Gt`、`Gte`、`Lt`、または `Lte` でフィールドを比較します。所属判定には `In`、グループ化には `And` と `Or`、否定には `Not(Heap.new(filter))` を使用します。`RawFilter` はバックエンド式をそのまま渡します。 |
| `sort` | フィールド名とソート方向の順序付きリスト。先頭のエントリが主ソートになります。 |
| `facets` | 一致する値の件数を取得する属性。 |
| `fields` | 取得する属性。Meilisearch から識別子付きのヒットを消費する場合、明示的なプロジェクションに `id` を含めてください。 |
| `highlight` | ハイライトする属性。バックエンドが対応している場合、フォーマット済み結果が各ヒットに付与されます。 |

## ヒットと結果 {#hit-results}

`SearchHit.id` はドキュメントを識別します。`document` は返却された JSON を保持し、`score` は省略可能な浮動小数点ランキングスコア、`formatted` は省略可能な JSON です。Meilisearch はテキスト識別子だけでなく整数ドキュメント識別子も受け付けます。そのアダプタは両方を型付きヒットのテキストとして公開し、元の JSON を `document` に保持します。[Meilisearch search API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` はヒット一覧、推定総件数、ページオフセット、ミリ秒単位の処理時間、およびファセット分布を保持します。各 `FacetDistribution` は属性名と値/件数ペアのリストを持ちます。不正なレスポンス件数や使用可能な識別子のないヒットは `SearchError.Backend` を生成します。

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` はデフォルトのランキングルールを持つインデックス設定を作成します。その公開フィールドは、主キー、検索可能・フィルタ可能・ソート可能な属性、ストップワード、シノニム、省略可能な distinct 属性、およびランキングルールを指定します。シノニムは語句と代替語リストのペアです。

## SearchIndex プロトコル {#searchindex-protocol}

| 操作 | 成功時の結果 |
| --- | --- |
| `search` | 型付き検索結果ページ。 |
| `upsert_documents` | ドキュメントバッチの送信。 |
| `delete_document` | ドキュメント ID による削除の送信。 |
| `delete_by_filter` | 整数値。Meilisearch アダプタは現在タスク送信時に 0 を返します。削除件数はタスク詳細で別途確認できます。 |
| `configure` | インデックス設定の送信。 |
| `health` | バックエンドのヘルスチェックリクエストの完了。 |

Meilisearch はインデックスの変更を非同期に処理します。送信が成功しても、検索結果に反映されるまでにタイムラグがある場合があります。タスク UID を持っている場合、`wait_for_task` は完了、失敗、キャンセル、またはタイムアウトまでポーリングします。

## エラーサーフェス {#error-surface}

プロトコルのすべての操作は `SearchError` を伴う `Result` を返します。バリアントはネットワーク障害やバックエンド障害、無効なクエリ、存在しないインデックスやドキュメント、スキーマ競合、および上限超過バッチを区別します。`TooManyDocuments` は送信された件数と上限値を公開します。

## 新規バックエンド向けアダプタ契約 {#adapter-contract-for-new-backends}

インデックスにバインドされた型に対して `SearchIndex` を実装してください。クエリフィルタ、順序、プロジェクション、およびページネーションをバックエンドリクエストに変換します。サポートされていないフィルタは `SearchError.InvalidQuery` として報告し、バックエンドのエラーは保持してください。有効な応答と不正なデータの双方を用いて結果のデコードを検証してください。
