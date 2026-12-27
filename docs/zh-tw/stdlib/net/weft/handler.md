---
sidebar_position: 3
title: "Handler 與 FromRequest 提取器"
description: "WeftRequest、Handler、Middleware、Next、catch_panic、FromRequest，以及包含 PathParam<T>、QueryParam<T>、BodyBytes、BodyText 與 Json<T> 在內的內建提取器。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/zh-tw/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest、Handler、Middleware、仿射 Next、catch_panic、FromRequest 與 Json<T> 擷取器已於 core.net.weft.{handler, json_extractor} 實作；INVENTORY.md 中尚無各子模組的專屬一致性測試列。"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

處理器層定義了伺服器端請求記錄型別、`Handler` 與 `Middleware` 協定，以及具型別的請求提取器（extractor）。

原始碼：`core/net/weft/handler.vr`、`core/net/weft/json_extractor.vr`。

## 快速入門 {#quick-start}

在記憶體中建構一個 `WeftRequest`，並檢視其經百分比解碼的查詢參數與 UTF-8 主體輔助函式：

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

## `WeftRequest` — 伺服器端擴充請求 {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // 匹配成功時由路由器填入
    public peer_addr: Maybe<SocketAddr>,
};
```

這七個欄位皆為供配接器與中介軟體使用的公開應用程式資料。呼叫端可以建構請求並更新其欄位。請求的建構過程（包含傳入的 `peer_addr`）並不代表任何身分驗證保證。路由器會在匹配成功後填入 `path_params`；監聽器則會在呼叫處理器之前填入 `peer_addr`。

### 便利存取器 {#convenience-accessors}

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
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // 經百分比解碼
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 寬容解碼
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // 用於代理轉發
}
```

請依據處理器所需的輸入選擇對應的存取器：

- `header` 回傳第一個不分大小寫的匹配項。當驗證需要檢查標頭的所有出現項目時，請使用 `headers.get_all`。
- `query_param` 回傳第一個匹配的值，已進行百分比解碼（percent-decoded）並將 `+` 轉為空白。`raw_query` 則保留編碼後的查詢字串，以及「缺少查詢」與「空查詢」之間的區別。
- `body_text` 會替換無效的 UTF-8 序列。`body` 欄位與 `body_bytes` 則保留原始位元組，包含二進位資料。

`to_http_request(url)` 使用指定的目標 URL，並依插入順序複製方法、所有標頭，以及任何非空的二進位主體。空的 Weft 主體會產生不帶主體的 HTTP 請求。

## `Handler` 與中介軟體 {#handler-and-middleware}

處理器以傳值方式接收請求。其關聯錯誤型別必須實作 `IntoResponse`，且預設為 `WeftError`。

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

請從 `core.net.weft.handler` 掛載 `Next`、`Middleware` 與 `catch_panic`。`Next` 宣告為 `public type affine Next`，因此中介軟體可以立即回傳回應，或將請求傳遞給 `next.call(req).await`。呼叫 `next.call(req).await` 會消耗該接續（continuation）；對同一個值進行第二次呼叫將導致型別錯誤。

- `Next.new` 接收一個從 `WeftRequest` 到 `Response` 的非同步函式。捕獲的值會隨接續一同傳遞。
- `Next.from_handler(handler)` 會保留成功的回應，並透過 `into_response()` 轉換處理器錯誤。
- `catch_panic` 會等待一個回傳 `Response` 的零引數非同步函式。其結果型別為 `Result<Response, Text>`。捕獲到的 panic 會攜帶 panic 訊息。由呼叫端決定 HTTP 狀態碼與回應主體。

## `FromRequest` — 具型別的提取器協定 {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

主體提取器（`BodyBytes`、`BodyText`、`Json<T>`）實作了 `FromRequest`。此協定為非同步設計，以便提取器能等待非同步的主體處理或服務查詢。

內建的拒斥型別可直接轉譯為 HTTP 回應：`ExtractRejection` 實作了 `IntoResponse`，而 `JsonExtractError` 提供了 `into_response(self) -> Response`。處理器在請求上呼叫 `from_request`（或具名輔助函式），並以 `rej.into_response()` 轉換 `Result.Err(rej)`。

## 內建提取器 {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

使用具型別的輔助函式 `path_text` 與 `path_int` 提取具名路徑捕獲值。如需帶有述詞檢查的路徑捕獲，請參閱[精化型別路由](./refined_routes)。

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

查詢字串參數使用 `QueryParam<T>`（具備 `new` 與 `into_inner`）及對應的輔助函式：

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — 原始請求主體 {#bodybytes-raw-body}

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

直接複製原始請求主體，不進行 UTF-8 驗證。可使用 `into_inner`、`as_slice` 或 `len` 檢視提取出的位元組。

### `BodyText` — UTF-8 請求主體 {#bodytext-utf-8-body}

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

在提取邊界驗證 UTF-8。處理器會收到有效的 `Text`，並可透過 `into_inner()` 或 `as_str()` 存取。

### `Json<T>` — 具型別 JSON 請求主體 {#json-typed-json-body}

Weft 會依下列順序檢查每個請求。

1. **Content-Type 檢查** — 預設接受 `application/json` 與 `application/*+json`，包含帶有 `charset` 參數的媒體型別。缺少標頭會產生 `MissingContentType`；其他媒體型別則產生 `WrongContentType`。
2. **主體大小上限** — 由呼叫端設定（預設 1 MiB）。超過上限會回傳 `Result.Err(PayloadTooLarge { len, cap })`。
3. **UTF-8 驗證** — 無效的位元組序列會回傳 `Result.Err(InvalidUtf8 { offset })`。
4. **語法剖析** — `core.encoding.json.parse`。錯誤會產生 `Result.Err(ParseError { json_err })`。
5. **型別導向具體化** — 透過 `JsonDeserialize<T>` 協定呼叫 `T.from_json(value, path)`。精化型別違規會往上冒泡為 `Result.Err(RefinementViolation { reason, path })`。

對於帶有 `application/json` 標頭且主體為 `73` 的請求，等待 `Json<Int>.from_request` 會產生一個其 `into_inner()` 回傳 `73` 的值。若標頭改為 `text/plain`，相同的主體則會產生 `WrongContentType`。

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

預設接受 `application/json` 與 `application/*+json`、要求必須有 content-type 標頭，且將主體限制在 1 MiB。使用 `with_max_body_bytes` 可設定不同的上限；當需要允許缺少標頭時，請使用 `relaxed_content_type()`。將設定以傳值方式傳入 `extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`。由於 `JsonExtractorConfig` 衍生實作了 `Clone` 與 `Copy`，其設定可跨請求重複使用。

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### 實作 `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft 為 `Int`、`Float`、`Bool`、`Text`、`List<T>` 與 `Maybe<T>` 提供了實作。為應用程式型別實作該協定以描述其 JSON 表示法。該實作擁有輸入樹以及用於回報錯誤的路徑。陣列元素會收到諸如 `$[2]` 的路徑。

此型別使用內建的文字解碼器。JSON 字串會將其文字轉入標籤中；其他 JSON 結構則會在呼叫端的路徑上回傳錯誤。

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

#### `JsonExtractError` — 具型別的拒斥回應 {#jsonextracterror-typed-rejection}

`JsonExtractError` 變體上的所有酬載欄位皆為 `public`，因此外部呼叫端可以直接進行模式比對並檢視診斷資訊。`JsonExtractError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`：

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

`JsonExtractError.into_response(self) -> Response` 會將每個變體轉譯為 `text/plain; charset=utf-8` 回應並附上其預設 HTTP 狀態碼：

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity**（請求在結構上可被剖析，但未滿足精化述詞）

400 與 422 的區別非常重要：用戶端可以在修正結構後重試 400，但**不應該**以相同的資料重試 422。

## Handler 撰寫 — 典型結構 {#handler-authoring-typical-shape}

在處理器型別上實作 `Handler`，於 `handle` 內部執行提取器，並將任何拒斥轉換為 HTTP `Response`：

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

由於 `Handler.Error` 具有 `IntoResponse` 約束，處理器可以選擇使用預設的 `WeftError`，或是定義一個實作了 `IntoResponse` 的領域錯誤型別。路由器與 `Next.from_handler` 會在 HTTP 邊界透過 `into_response()` 轉換回傳的錯誤。

## `ClosureHandler<F>` — 將即席閉包作為 Handler {#closurehandler-ad-hoc-closures-as-handlers}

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

當處理器主體為同步程式碼時，非常適合用於測試與快速原型開發。正式環境的處理器應直接在具名型別上實作 `Handler`，以支援非同步主體、自訂錯誤型別與可追蹤性。

## 與主流框架的比較 {#comparison-with-mainstream-frameworks}

| 面向 | 主流 axum 風格 | Weft |
|---|---|---|
| 提取器機制 | 搭配元組處理器實作的 `FromRequest` trait | `FromRequest` 協定（`BodyBytes`、`BodyText`、`Json<T>`）加上具名輔助函式（`path_text`、`path_int`、`query_*`、`extract_json`） |
| 精化型別參數 | 自訂 newtype 包覆器 | `PathRefinement<T>`（`refined_path_int`、`refined_path_text`）與 `JsonExtractError.RefinementViolation` |
| `Json<T>` 具型別錯誤 | 單一拒斥列舉 | 七個變體，具備明確的 400 / 413 / 415 / 422 狀態碼對應 |
| 精化違規回傳 422 | 手動對應狀態碼 | 內建於 `JsonExtractError.into_response()` |
| 中介軟體接續 | 函式包覆器／`Next` 結構體 | 強制單次消耗的仿射（affine）`Next` 型別 |
| 相依性注入 | 提取器包覆器（`State<T>`、`Extension<T>`） | Verum 函式上明確的 `using [...]` 上下文子句 |

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [路由器](./router)
- [精化型別路由](./refined_routes)
- [錯誤模型](./error)
