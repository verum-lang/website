---
sidebar_position: 3
title: "ハンドラと FromRequest エクストラクタ"
description: "型付きエクストラクタを介して Verum の非同期関数を Service に変換します。PathParam<T>、QueryParam<T>、Json<T>、BodyText、BodyBytes — ハンドラシグネチャにおける篩型付きパース。"
locale: "ja"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/ja/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

ハンドラレイヤーは、型付きエクストラクタを通じて非同期関数をリクエスト処理に適応させます。

ソース: `core/net/weft/handler.vr`、`core/net/weft/json_extractor.vr`。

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

7つのフィールドはすべて、アダプタおよびミドルウェア向けの公開アプリケーションデータです。呼び出し側はリクエストを構築してそのフィールドを更新できます。指定された `peer_addr` を含め、リクエストの構築自体が認証保証を確立するわけではありません。ルータはマッチング成功後に `path_params` を設定し、リスナーはハンドラを呼び出す前に `peer_addr` を設定します。

### 便利なアクセサ {#convenience-accessors}

```verum
implement WeftRequest {
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // パーセントデコード済み
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // プロキシ用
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

`core.net.weft.handler` から `Next`、`Middleware`、および `catch_panic` をマウントします。ミドルウェアは即座にレスポンスを返すことも、`next.call(req).await` にリクエストを渡すこともできます。後者は継続（continuation）を消費するため、同じ値に対する2回目の呼び出しは型エラーになります。

- `Next.new` は `WeftRequest` から `Response` への非同期関数を受け取ります。キャプチャされた値は継続とともに移動します。
- `Next.from_handler(handler)` は成功レスポンスを保持し、ハンドラのエラーを `into_response()` で変換します。
- `catch_panic` は `Response` を返す0引数の非同期関数を await します。その結果は `Result<Response, Text>` です。捕捉されたパニックはパニックメッセージを保持します。呼び出し側は HTTP ステータスとレスポンスボディを選択できます。

## `FromRequest` — 型付きエクストラクタプロトコル {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

すべてのエクストラクタ型は `FromRequest` を実装します。このプロトコルは非同期です — ボディを読み取るエクストラクタはボディバッファが埋まるまで `await` でき、サービスからデータを取得するコンテキストエクストラクタは I/O 呼び出しを行えます。

`Rejection` 関連型は `IntoResponse` を実装する必要があります。これにより、ハンドラ作成者が定型コードを書くことなく不正な形式のリクエストが HTTP レスポンスへ変換されます — フレームワークが `Err(rejection)` 時に自動的にショートカットします。

## 組み込みエクストラクタ {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

ハンドラ引数の型として使用されます。現時点では T ごとの単相化（`path_text` / `path_int`）が正規形式です。呼び出し側での明示的な型引数指定（`PathParam.parse<T>(...)`）はコンパイラ拡張待ちです。

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

同じ形式のクエリ文字列版です。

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

`List<Byte>` の標準ライブラリエイリアスとの衝突を避けるため、過去の短い名前から改名されました。コード生成のバリアントテーブルは単純な型名をキーとしているため、同名の2つの標準ライブラリ型があると互いにシャドウイングしてしまいます。

### `BodyText` — UTF-8 ボディ {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

フレームワーク境界で UTF-8 を検証します。ハンドラはデコード保証済みの `Text` を受け取ります。

### `Json<T>` — 型付き JSON ボディ {#json-typed-json-body}

Weft は各リクエストを次の順序でチェックします。

1. **Content-Type チェック** — デフォルトでは `application/json` および `application/*+json`（`charset` パラメータ付きのメディアタイプを含む）を受け入れます。ヘッダが欠落している場合は `MissingContentType`、その他のメディアタイプの場合は `WrongContentType` を返します。
2. **ボディサイズ上限** — 呼び出し側で設定可能（デフォルト 1 MiB）。超過すると `Err(PayloadTooLarge { len, cap })` を返します。
3. **UTF-8 検証** — 不正なシーケンスは `Err(InvalidUtf8 { offset })` を返します。
4. **構文パース** — `core.encoding.json.parse` を使用します。エラーは `Err(ParseError { json_err })` を返します。
5. **型指向マテリアライズ** — `JsonDeserialize<T>` プロトコルを介した `T.from_json(value, path)`。篩型違反は `Err(RefinementViolation { reason, path })` として伝播します。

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

デフォルトでは `application/json` と `application/*+json` を受け入れ、Content-Type ヘッダを必須とし、ボディを 1 MiB に制限します。別の制限を設定するには `with_max_body_bytes` を使用します。ヘッダの欠落を許容すべき場合は `relaxed_content_type()` を使用します。構成は値渡しで `extract_json` に渡します。その3つの設定はコピーして複数のリクエスト間で再利用できます。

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

各バリアントにはデフォルトの HTTP ステータスがあります。

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity**（リクエストは構造的にパースできたが、篩述語を満たさなかった場合）

400 と 422 の区別は重要です。クライアントは構造を修正すれば 400 をリトライすべきですが、同じデータのまま 422 をリトライすべきでは**ありません**。

## ハンドラの記述 — 典型的な形式 {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // ボディエクストラクタ
    Ctx(db): Ctx<Database>,                // DI エクストラクタ（接続時）
) -> Result<Json<User>, ApiError>
    using [Database]                       // コンテキスト要件
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

コンパイラが面倒な処理を引き受けます。

- `Json<CreateUserInput>` — `from_request` が5つのゲートを実行します。
- `Ctx<Database>` — アクティブな `provide` チェーンに対してコンテキスト検索を行います。
- `using [Database]` — `Database` ケイパビリティが呼び出しを通じて流れます。
- `Result<Json<User>, ApiError>` — 成功時は JSON としてシリアライズされ、エラー時は `IntoResponse for ApiError` を経由します。

`using [Database]` を書き忘れて `db.save(...)` を呼び出そうとすると、コンパイラが拒否します。`ApiError` が `IntoResponse` を実装していない場合、フレームワークはレスポンスを構築できないため、これもコンパイルエラーになります。

## `ClosureHandler<F>` — ハンドラとしてのアドホッククロージャ {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

テストや簡易プロトタイプに便利です。プロダクションのハンドラは追跡可能性のため名前付き関数にすべきです。

## 主流フレームワークとの比較 {#comparison-with-mainstream-frameworks}

| 観点 | 主流の axum スタイル | Weft |
|---|---|---|
| エクストラクタの仕組み | マクロの魔法を用いた `FromRequest` トレイト | `FromRequest` プロトコル + `meta fn` |
| 篩型付きパラメータ | 実行時ニュータイプ | `where` 句の SMT 検証 |
| `Json<T>` 型付きエラー | 単一バリアント `JsonRejection` | 7つのバリアント、400 / 413 / 415 / 422 を分離 |
| 篩違反に対する 422 | 手動 | 自動 |
| ハンドラシグネチャからの Service 導出 | 手続き型マクロ | `meta fn Weft.handler(...)` |
| 計算特性型付きハンドラ | なし | `using [Database]` および計算特性 |

## 関連ドキュメント {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [ルータ](./router)
- [篩型ルート](./refined_routes)
- [エラーモデル](./error)
