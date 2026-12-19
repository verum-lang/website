---
sidebar_position: 6
title: "エラーモデル — IntoResponse、WeftError、ExtractRejection"
description: "常にレスポンスへレンダリングされる型付きエラー。5軸分類（Transient / Permanent / Security / Client / Upstream）がリトライ、サーキットブレーカ、負荷制限ポリシーを自動的に駆動します。"
locale: "ja"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c4fa57b2eb21f0b6"
slug: "/ja/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verum のエラーモデルは、「すべてのエラーはレスポンスへレンダリングされなければならない」という要件を実行時の期待ではなく、型付き契約として保証します。

ソース: `core/net/weft/error.vr`。

## `IntoResponse` — すべてのエラーはレンダリングされる {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

各ハンドラの関連エラー型は `IntoResponse` を実装します。ルート境界では、デフォルトの `into_route_result` がレンダリングされたレスポンスを返します。`WeftError` はそのメソッドをオーバーライドして、元の分類済みエラーを返します。そのため、呼び出し側はハンドラのタイムアウトと、ステータス 409 または 422 を返すアプリケーションレスポンスとを区別できます。

組み込み実装は一般的なケースをカバーしています。

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

したがって、ハンドラから `Ok("hello")` を返すだけで十分です（`Text` は `IntoResponse` を実装しています）。`Ok(())` を返すと空ボディの 200 が返り、`Err(StatusCode.new(404))` を返すと空ボディの 404 が返ります。

## `WeftErrorCategory` — ポリシーを駆動する分類体系 {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

5つの分類軸があり、それぞれデフォルトの HTTP ステータスとリトライ可能性ビットを持ちます。

| バリアント | デフォルトステータス | リトライ可能 | 発生状況 |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | はい | キャパシティ枯渇、ペーシング、一時的なネットワーク瞬断。 |
| `ErrPermanent` | 500 Internal Server Error | いいえ | 内部不変条件の違反、未処理の状態。 |
| `ErrSecurity` | 403 Forbidden | いいえ | 認証失敗、ケイパビリティ不一致 — クライアントへは決して返却しません。 |
| `ErrClient` | 400 Bad Request | いいえ | 不正な入力形式、バリデーション失敗。 |
| `ErrUpstream` | 502 Bad Gateway | はい | 下流サービスのエラー、アップストリームのタイムアウト。 |

アクセサ:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

この分類体系はミドルウェアの振る舞いを直接駆動します。

- `RetryLayer` は内部サービスのエラーに対して `category()` を読み取ります。リトライされるのは `Transient` と `Upstream` のみです。`Client` エラー（400）をリトライするのはキャパシティの無意味な浪費です。
- `CircuitBreakerLayer` はブレーカの失敗率に対して `Transient` と `Upstream` のみをカウントします。`Client` エラーを1000回連続で発生させるハンドラがあっても、ブレーカはトリップしません。
- `TracingLayer` と `MetricsLayer` は、`Client` エラー（想定内）の詳細度を落とし、`Permanent` エラー（常に関心対象）を強調することができます。

## `WeftError` — フレームワーク内部失敗の基本エラー {#wefterror-base-error-for-framework-internal-failures}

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
```

各バリアントは以下の要素を持ちます。

- 5つの `WeftErrorCategory` 値のいずれかにマッピングされる `category()`（例: `Timeout` は `ErrTransient`、`Internal` は `ErrPermanent`）。
- 特定の `StatusCode` を返す `status()`（例: `Timeout` は 504、`Overloaded` は 503）。
- レスポンスボディに出力しても安全なメッセージである `public_message()`。内部エラーは意図的に開発者側の理由を公開メッセージに**含めません**。
- `status()` と `public_message()` をクライアントへ送出する `IntoResponse` 実装。

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — 型付きエクストラクタエラー {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

すべてのエクストラクタの `Rejection` は、`ExtractRejection` 直接、または `IntoResponse` を実装する別の型になります。デフォルトのマッピングは以下のとおりです。

- `PayloadTooLarge` -> 413
- それ以外すべて -> 400

`public_message()` は構造化された詳細情報を人間が読めるメッセージに整形します（例: ``parameter `id` = `abc` is not a valid integer``）。

## アプリケーションエラーのパターン {#application-error-pattern}

典型的なアプリケーションは、フレームワークのエラーの上に独自の分類体系を定義します。

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // ログへ: 完全な詳細情報。
                Logger.error(f"internal: {msg}");
                // クライアントへ: 最小限の情報。
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

ハンドラは `Result<T, ApiError>` を返します。コンパイラはすべてのパスが `Ok(T)`（`T` を介して `IntoResponse` を実装）または `Err(ApiError)`（上記の実装を介して `IntoResponse` を実装）のいずれかを返すことを検査します。レンダリングされないパスは存在しません。

## エラーチェーンと発生源 {#error-chains-and-source}

今後の拡張で、`Error` が第一級のプロトコルとして追加される予定です。

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` は `HandlerError -> RepositoryError -> DbError -> IoError` といったチェーンを提供します。ロギングミドルウェアはチェーン全体を展開して構造化 JSON レコードに出力し、クライアントには最上位の `public_message()` のみが見えます。

リクエストデッドラインレイヤーはハンドラの `WeftError` バリアントとペイロードを保持します。カスタムエラーに対しては `IntoResponse.into_route_result` を呼び出します。デフォルト実装は、HTTP ステータスを含め `into_response` が生成したレスポンスを返します。期限切れのリクエストは `WeftError.Timeout` を生成します。[リクエストデッドライン](./service#set-a-request-deadline)

## `errdefer` — エラーパスのクリーンアップ {#errdefer-error-path-cleanup}

Verum の `errdefer` は、関数が `Err` を返したときにのみ実行されるブロックを登録します。

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // エラー時のみのクリーンアップ
    let data = conn.query().await?;
    pool.release(conn);                   // 正常パス
    Ok(data)
}
```

Weft はこれをホットパス（バッファ取得 -> errdefer 解放 -> 使用 -> 成功時に解放）で使用しています。`try-finally` のような定型コードは不要です。

## ステータス {#status}

- **実装**: 完了。
- **適合性**: `error_shape` テストが合格。
- **フェーズ**: フェーズ 1 完了済み。`source()` / `backtrace()` を備えた第一級 `Error` プロトコルはフェーズ 6 のフォローアップです。

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — レイヤー合成を通じたエラーの伝播。
- [ハンドラとエクストラクタ](./handler) — `ExtractRejection` は型付きのエクストラクタエラーです。
- [バックプレッシャ](./backpressure) — `category().is_retryable()` を使用します。
