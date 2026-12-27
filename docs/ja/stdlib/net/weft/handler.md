---
sidebar_position: 3
title: "ハンドラと FromRequest エクストラクタ"
description: "WeftRequest、Handler、Middleware、Next、catch_panic、FromRequest、および PathParam<T>、QueryParam<T>、BodyBytes、BodyText、Json<T> などの組み込みエクストラクタ。"
locale: "ja"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/ja/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest、Handler、Middleware、アフィン型 Next、catch_panic、FromRequest、および Json<T> エクストラクタは core.net.weft.{handler, json_extractor} に実装されており、INVENTORY.md にはサブモジュールごとの個別の適合性行はありません。"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

ハンドラレイヤーは、サーバ側のリクエストレコード、`Handler` および `Middleware` プロトコル、ならびに型付きリクエストエクストラクタを定義します。

ソース: `core/net/weft/handler.vr`、`core/net/weft/json_extractor.vr`。

## クイックスタート {#quick-start}

メモリ上で `WeftRequest` を構築し、パーセントデコードされたクエリパラメータと UTF-8 ボディヘルパを検査します：

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — サーバ側の拡張リクエスト {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // マッチ時にルータが設定
    public peer_addr: Maybe<SocketAddr>,
};
```

7 つのフィールドはすべて、アダプタおよびミドルウェア向けの公開アプリケーションデータです。呼び出し側はリクエストを構築してそのフィールドを更新できます。指定された `peer_addr` を含め、リクエストの構築自体が認証保証を確立するわけではありません。ルータはマッチング成功後に `path_params` を設定し、リスナーはハンドラを呼び出す前に `peer_addr` を設定します。

### 便利なアクセサ {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // パーセントデコード済み
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // プロキシ用
}
```

ハンドラが必要とする入力に応じてアクセサを選択してください。

- `header` は大文字・小文字を区別しない最初の一致を返します。検証のためにヘッダのすべての出現が必要な場合は `headers.get_all` を使用してください。
- `query_param` は最初に一致した値を返し、`+` をスペースに変換した上でパーセントデコードします。`raw_query` はエンコードされたクエリと、クエリの欠如と空クエリの区別を保持します。
- `body_text` は不正な UTF-8 を置換します。`body` フィールドと `body_bytes` はバイナリデータを含む元のバイト列を保持します。

`to_http_request(url)` は指定された宛先 URL を使用し、メソッド、挿入順のすべてのヘッダ、および空でないバイナリボディをコピーします。Weft ボディが空の場合、ボディが欠落した HTTP リクエストを生成します。

## `Handler` とミドルウェア {#handler-and-middleware}

ハンドラは値によってリクエストを受け取ります。その関連エラー型は `IntoResponse` を実装する必要があり、デフォルトは `WeftError` です。

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

`core.net.weft.handler` から `Next`、`Middleware`、および `catch_panic` をマウントします。`Next` は `public type affine Next` として宣言されているため、ミドルウェアは即座にレスポンスを返すことも、`next.call(req).await` にリクエストを渡すこともできます。`next.call(req).await` を呼び出すと継続（continuation）が消費されるため、同じ値に対する 2 回目の呼び出しは型エラーになります。

- `Next.new` は `WeftRequest` から `Response` への非同期関数を受け取ります。キャプチャされた値は継続とともに移動します。
- `Next.from_handler(handler)` は成功レスポンスを保持し、ハンドラのエラーを `into_response()` で変換します。
- `catch_panic` は `Response` を返す 0 引数の非同期関数を await します。その結果は `Result<Response, Text>` です。捕捉されたパニックはパニックメッセージを保持します。呼び出し側は HTTP ステータスとレスポンスボディを選択できます。

## `FromRequest` — 型付きエクストラクタプロトコル {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

ボディエクストラクタ（`BodyBytes`、`BodyText`、`Json<T>`）は `FromRequest` を実装します。エクストラクタが非同期のボディ処理やサービス参照を await できるよう、このプロトコルは非同期です。

組み込みの拒否型（rejection type）は HTTP レスポンスへ直接レンダリングされます。`ExtractRejection` は `IntoResponse` を実装しており、`JsonExtractError` は `into_response(self) -> Response` を提供します。ハンドラはリクエストに対して `from_request`（または名前付きヘルパ関数）を呼び出し、`Result.Err(rej)` を `rej.into_response()` で変換します。

## 組み込みエクストラクタ {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

型付きヘルパ関数 `path_text` および `path_int` を使用して名前付きパスキャプチャを抽出します。述語検査付きのパスキャプチャについては、[篩型ルート](./refined_routes)を参照してください。

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

クエリ文字列パラメータは `QueryParam<T>`（`new` および `into_inner` を備える）と、対応するヘルパ関数を使用します。

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — 生ボディ {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

UTF-8 検証を行わずに生のリクエストボディを複製します。抽出したバイト列を検査するには `into_inner`、`as_slice`、または `len` を使用します。

### `BodyText` — UTF-8 ボディ {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

抽出境界で UTF-8 を検証します。ハンドラは有効な `Text` を受け取り、`into_inner()` または `as_str()` を介してアクセスできます。

### `Json<T>` — 型付き JSON ボディ {#json-typed-json-body}

Weft は各リクエストを次の順序でチェックします。

1. **Content-Type チェック** — デフォルトでは `application/json` および `application/*+json`（`charset` パラメータ付きのメディアタイプを含む）を受け入れます。ヘッダが欠落している場合は `MissingContentType`、その他のメディアタイプの場合は `WrongContentType` を返します。
2. **ボディサイズ上限** — 呼び出し側で設定可能（デフォルト 1 MiB）。超過すると `Result.Err(PayloadTooLarge { len, cap })` を返します。
3. **UTF-8 検証** — 不正なシーケンスは `Result.Err(InvalidUtf8 { offset })` を返します。
4. **構文パース** — `core.encoding.json.parse` を使用します。エラーは `Result.Err(ParseError { json_err })` を返します。
5. **型指向マテリアライズ** — `JsonDeserialize<T>` プロトコルを介した `T.from_json(value, path)`。篩型違反は `Result.Err(RefinementViolation { reason, path })` として伝播します。

`application/json` ヘッダとボディ `73` を持つリクエストに対して `Json<Int>.from_request` を await すると、`into_inner()` が `73` を返す値が得られます。`text/plain` ヘッダの場合、同じボディでも `WrongContentType` になります。

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

デフォルトでは `application/json` と `application/*+json` を受け入れ、Content-Type ヘッダを必須とし、ボディを 1 MiB に制限します。別の制限を設定するには `with_max_body_bytes` を使用します。ヘッダの欠落を許容すべき場合は `relaxed_content_type()` を使用します。構成は値渡しで `extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)` に渡します。`JsonExtractorConfig` は `Clone` と `Copy` を導出しているため、その設定を複数のリクエスト間で再利用できます。

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### `JsonDeserialize<T>` の実装 {#implementing-jsondeserialize}

Weft は `Int`、`Float`、`Bool`、`Text`、`List<T>`、および `Maybe<T>` に対する実装を提供しています。アプリケーション型に対してこのプロトコルを実装すると、その JSON 表現を記述できます。実装は入力ツリーとエラー報告に使用するパスを所有します。配列要素には `$[2]` のようなパスが割り当てられます。

この型は組み込みのテキストデコーダを使用します。JSON 文字列はそのテキストをラベルに転送します。異なる JSON 構造の場合は、呼び出し側のパスでエラーを返します。

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — 型付き拒否エラー {#jsonextracterror-typed-rejection}

`JsonExtractError` バリアントのペイロードフィールドはすべて `public` であるため、外部の呼び出し元は直接パターンマッチして診断情報を検査できます。`JsonExtractError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています：

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` は各バリアントを、それぞれのデフォルト HTTP ステータスを持つ `text/plain; charset=utf-8` レスポンスとしてレンダリングします。

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity**（リクエストは構造的にパースできたが、篩述語を満たさなかった場合）

400 と 422 の区別は重要です。クライアントは構造を修正すれば 400 をリトライすべきですが、同じデータのまま 422 をリトライすべきでは**ありません**。

## ハンドラの記述 — 典型的な形式 {#handler-authoring-typical-shape}

ハンドラ型に `Handler` を実装し、`handle` 内でエクストラクタを実行して、拒否エラーを HTTP の `Response` に変換します。

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

`Handler.Error` には `IntoResponse` 境界があるため、ハンドラはデフォルトの `WeftError` をそのまま使うことも、`IntoResponse` を実装したドメイン固有のエラー型を定義することもできます。ルータおよび `Next.from_handler` は、返されたエラーを HTTP 境界で `into_response()` によって変換します。

## `ClosureHandler<F>` — ハンドラとしてのアドホッククロージャ {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

ハンドラ本体が同期処理である場合のテストや簡易プロトタイプに便利です。プロダクションのハンドラでは、非同期本体、カスタムエラー型、および追跡可能性のため、名前付き型に `Handler` を直接実装すべきです。

## 主流フレームワークとの比較 {#comparison-with-mainstream-frameworks}

| 観点 | 主流の axum スタイル | Weft |
|---|---|---|
| エクストラクタの仕組み | タプルハンドラ実装を伴う `FromRequest` トレイト | `FromRequest` プロトコル（`BodyBytes`、`BodyText`、`Json<T>`）および名前付きヘルパ（`path_text`、`path_int`、`query_*`、`extract_json`） |
| 篩型付きパラメータ | カスタムニュータイプラッパー | `PathRefinement<T>`（`refined_path_int`、`refined_path_text`）および `JsonExtractError.RefinementViolation` |
| `Json<T>` 型付きエラー | 単一の拒否列挙型 | 400 / 413 / 415 / 422 の異なるステータスマッピングを持つ 7 つのバリアント |
| 篩違反に対する 422 | 手動のステータスマッピング | `JsonExtractError.into_response()` に組み込み済み |
| ミドルウェア継続 | 関数ラッパー / `Next` 構造体 | 単一消費を強制するアフィン型 `Next` |
| 依存性注入 | エクストラクタラッパー（`State<T>`、`Extension<T>`） | Verum 関数上の明示的な `using [...]` コンテキスト句 |

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [ルータ](./router)
- [篩型ルート](./refined_routes)
- [エラーモデル](./error)
