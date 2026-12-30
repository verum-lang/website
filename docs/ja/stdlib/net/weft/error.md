---
sidebar_position: 6
title: "エラーモデル — IntoResponse、WeftError、ExtractRejection"
description: "常に IntoResponse を通じてレンダリングされる型付きエラー。リトライ、サーキットブレーカ、およびロードシェディングミドルウェアを駆動する 5 軸の WeftErrorCategory 分類を備えます。"
status: partial
status_detail: "core-tests/net/weft/error およびアンブレラの core-tests/net/weft はインタプリタ下で通過し、WeftError、WeftErrorCategory、ExtractRejection、および IntoResponse をカバーしています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/ja/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Weft のエラーモデルは、`IntoResponse` を通じてコンパイル時に強制される型付き契約として「すべてのエラーが HTTP レスポンスへレンダリングされること」を保証し、耐障害性レイヤーが一貫して失敗を分類できるよう `WeftErrorCategory` と組み合わせます。

## クイックスタート {#quick-start}

ポリシーカテゴリ、HTTP ステータス、リトライ可否、および秘匿化された公開メッセージによって `WeftError` バリアントを分類します：

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — すべてのエラーはレンダリングされる {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

すべての `Handler.Error` 関連型は `IntoResponse` を実装しなければなりません。ルーター境界では、デフォルトの `into_route_result` がアプリケーションエラーを `Result.Ok(response)` へ変換します。`WeftError` は `into_route_result` をオーバーライドして自身を `Result.Err(self)` として保持するため、外側のミドルウェア（`TimeoutLayer`、`RetryLayer`、`CircuitBreakerLayer` など）はフレームワークのタイムアウトや過負荷をアプリケーションレベルの `409` や `422` レスポンスと区別できます。

組み込みの `IntoResponse` 実装は一般的な戻り値型をカバーしています：

| 型 | レンダリングされるレスポンス |
| --- | --- |
| `Response` | 変更なしでそのまま通過 |
| `StatusCode` | そのステータスを持つ空レスポンス（`resp_status(code)`） |
| `Text` | `200 OK` の UTF-8 テキストレスポンス（`resp_text(text)`） |
| `()` | `200 OK` の空レスポンス（`resp_ok()`） |
| `WeftError` | `self.status()` + `self.public_message()`（ルート境界をまたいで `Result.Err` として保持） |
| `ExtractRejection` | `PayloadTooLarge` は `413`、その他のバリアントは `400` + `self.public_message()` |

## `WeftErrorCategory` — 5 軸ポリシー分類体系 {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| バリアント | `Display` | `Debug` | デフォルトステータス | リトライ可能 | 発生状況 |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | はい | キャパシティ枯渇、タイムアウト、一時的なネットワーク瞬断 |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | いいえ | 内部不変条件の違反、未処理の状態 |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | いいえ | 認証または認可の失敗 — 内部詳細を決してエコーしない |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | いいえ | 不正なクライアント入力またはバリデーション失敗 |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | はい | 下流サービスのエラーまたはアップストリームのトランスポート失敗 |

`WeftErrorCategory` は `Display`、`Debug`、`PartialEq`、`Eq`、`Copy`、および `Clone` を実装しているため、カテゴリをログやメトリクスでフォーマットしたり、`==` / `!=` で直接比較したりできます。

`core.net.proxy.{retry, circuit_breaker}` のミドルウェアレイヤーは `category()` を直接検査します：

- `RetryLayer`（`core.net.proxy.retry`）は `category().is_retryable()` が `true` であるエラー（`ErrTransient`、`ErrUpstream`）、およびべき等またはべき等キー付きリクエストに対する HTTP `502`/`503`/`504` レスポンスをリトライし、`400` クライアントエラーでの無駄なリトライを回避します。
- `CircuitBreakerLayer`（`core.net.proxy.circuit_breaker`）はリトライ可能なエラー（`ErrTransient`、`ErrUpstream`）および HTTP `502`/`503`/`504` レスポンスのみをブレーカのトリップ条件にカウントします。

## `WeftError` — フレームワークエラー {#wefterror-framework-errors}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` は `ErrTransient` / HTTP `504` にマップされます。
- `Overloaded` は `ErrTransient` / HTTP `503` にマップされます。
- `Internal(detail)` は `ErrPermanent` / HTTP `500` にマップされ、内部診断情報がクライアントへ漏洩しないよう `public_message()` から意図的に `detail` を省略します。
- `WeftError` は `Display`、`Debug`、`PartialEq`、`Eq`、および `IntoResponse` を実装しています。

## `ExtractRejection` — 型付きエクストラクタの失敗 {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` は `IntoResponse` と `Debug` を実装しています。`status()` は `PayloadTooLarge` を HTTP `413` に、その他のすべてのバリアントを HTTP `400` にマップし、`public_message()` を通じて構造化された詳細を整形します。なお、`InvalidParam` の名前付きフィールド（`name`、`value`、`expected`）は `core.net.weft` の外部からは非公開であるため、外部の呼び出し側は `InvalidParam { .. }` でマッチし、`public_message()` 経由で診断情報を参照してください。

## アプリケーションエラーのパターン {#application-error-pattern}

`core.net.weft.response_ext` ビルダー（`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_status`、`resp_with_body_text`）を用いて `IntoResponse` を実装するドメインエラーを定義します：

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // `_detail` は内部でログ出力し、クライアントには汎用ボディを返す。
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

`TimeoutLayer` がカスタム `IntoResponse` エラーをレンダリングしつつ `WeftError` バリアントをどのように保持するかについては、[リクエストデッドライン](/ja/docs/stdlib/net/weft/service#set-a-request-deadline)を参照してください。

## エラー経路のクリーンアップ用 `errdefer` {#errdefer-for-error-path-cleanup}

関数が `Result.Err(...)` で終了したときにのみリソースのクリーンアップを実行するには、Verum の `errdefer` を使用します：

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## 関連項目 {#see-also}

- [Service / Layer / ServiceBuilder](/ja/docs/stdlib/net/weft/service) — レイヤーをまたぐエラー伝播および `TimeoutLayer`。
- [Handler と FromRequest エクストラクタ](/ja/docs/stdlib/net/weft/handler) — `ExtractRejection` および `JsonExtractError`。
- [バックプレッシャーとロードシェディング](/ja/docs/stdlib/net/weft/backpressure) — `WeftError.Overloaded` および `category().is_retryable()`。
