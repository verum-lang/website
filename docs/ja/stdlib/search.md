---
sidebar_position: 24
title: "search（検索）"
description: "型付き検索クエリの構築、結果の消費、およびインデックスの Meilisearch HTTP アダプタへの接続を行います。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/search"
canonicalSha256: "d2ba94d9f2ca569e"
slug: "/ja/docs/stdlib/search"
---

# `core.search` {#core-search}

`SearchIndex` は 1 つのインデックスを表します。アプリケーションコードは `SearchQuery` を渡し、`SearchResults` を受け取ります。アダプタは検索サービス上で同じプロトコルを実装します。標準ライブラリは、呼び出し元が提供する `HttpClient` を基盤とする Meilisearch アダプタを提供します。

## ドキュメントモデル {#document-model}

`Document` には 2 つの公開フィールドがあります。`id: Text` は更新挿入（upsert）および削除時にドキュメントを識別します。`fields: JsonValue` はペイロードを保持します。Meilisearch ドキュメントには JSON オブジェクトを使用してください。

## クエリモデル {#query-model}

次の関数はクエリを構築し、最初の結果を読み取ります。アプリケーションとアダプタは、モジュール境界を越えてクエリの構築、フィルタペイロードの照合、および結果の読み取りを行えます。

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

空のクエリ文字列はすべてのドキュメントに一致します。`search_query_match_all(limit, offset)` は、フィルタ、ソート、および射影（projection）の設定が空の状態でそのクエリを構築します。ページサイズは 1 以上 1000 以下の範囲です。オフセットは非負整数です。アダプタは両方を JSON 整数としてエンコードします。

| クエリフィールド | 用途 |
| --- | --- |
| `filter` | `Eq`、`Gt`、`Gte`、`Lt`、または `Lte` でフィールドを比較します。メンバーシップ判定には `In`、グループ化には `And` と `Or`、否定には `Not(Heap.new(filter))` を使用します。`RawFilter` はバックエンド式をそのまま渡します。 |
| `sort` | フィールド名とソート方向の順序付きリストです。先頭のエントリが第 1 ソートキーになります。 |
| `facets` | 一致する値のカウントを要求する属性です。 |
| `fields` | 取得する属性です。Meilisearch から識別済みヒットを消費する場合は、明示的な射影に `id` を含めてください。 |
| `highlight` | ハイライトする属性です。バックエンドがサポートしている場合、フォーマット済みの結果が各ヒットに付随します。 |

## ヒットと結果 {#hit-results}

`SearchHit.id` はドキュメントを識別します。`document` は返却された JSON を保持し、`score` は省略可能な浮動小数点のランキングスコア、`formatted` は省略可能な JSON です。Meilisearch はテキスト識別子に加えて整数のドキュメント識別子も受け付けます。アダプタは型付きヒットにおいて両方をテキストとして公開し、元の JSON を `document` 内に保持します。[Meilisearch search API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` はヒット、推定総数、ページオフセット、ミリ秒単位の処理時間、およびファセット分布を保持します。各 `FacetDistribution` は属性名と値/カウントのペアのリストを保持します。不正なレスポンスカウントや利用可能な識別子を持たないヒットは `SearchError.Backend` を生成します。

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` は、デフォルトのランキングルールを備えたインデックス設定を作成します。その公開フィールドでは、主キー、検索可能・フィルタ可能・ソート可能な属性、ストップワード、シノニム、省略可能な distinct 属性、およびランキングルールを指定します。シノニムは語句と代替候補リストのペアです。

## SearchIndex プロトコル {#searchindex-protocol}

| 操作 | 成功時の結果 |
| --- | --- |
| `search` | 型付き検索ページ。 |
| `upsert_documents` | ドキュメントバッチの送信。 |
| `delete_document` | ドキュメント ID による削除の送信。 |
| `delete_by_filter` | 整数値。Meilisearch アダプタは現在、タスク送信時に 0 を返します。削除件数はタスク詳細から別途取得できます。 |
| `configure` | インデックス設定の送信。 |
| `health` | バックエンドのヘルスチェックリクエストの完了。 |

Meilisearch はインデックスの変更を非同期に処理します。送信が成功しても、検索結果に可視化されるまで時間差が生じる場合があります。タスク UID を持っている場合は、`wait_for_task` で完了、失敗、キャンセル、またはタイムアウトまでポーリングできます。

## エラーサーフェス {#error-surface}

すべてのプロトコル操作は `SearchError` を伴う `Result` を返します。各バリアントは、ネットワークおよびバックエンドの失敗、不正なクエリ、インデックスまたはドキュメントの欠如、スキーマの競合、およびサイズ超過のバッチを区別します。`TooManyDocuments` は送信された件数と上限を公開します。

## 新しいバックエンド向けのアダプタ規約 {#adapter-contract-for-new-backends}

インデックスに紐付いた型に対して `SearchIndex` を実装します。クエリフィルタ、順序、射影、およびページネーションをバックエンドリクエストへ変換します。サポートされていないフィルタは `SearchError.InvalidQuery` として報告し、バックエンドエラーを保持してください。結果のデコードは、正当な応答と不正形式データの双方で検証してください。
