---
sidebar_position: 7
title: "경로 매개변수 검증"
description: "PathRefinement<T>, 내장 규칙 팩토리 및 자동 HTTP 400 거부 응답을 사용한 술어 검사 기반 정수·텍스트 경로 매개변수 추출입니다."
status: unverified
status_detail: "PathRefinement<T>, 규칙 팩토리 및 refined_path_int/refined_path_text가 core.net.weft.refined_routes에 구현되어 있습니다. INVENTORY.md에 하위 모듈별 전용 적합성 행은 존재하지 않습니다."
locale: "ko"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/ko/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes`는 도메인 코드가 실행되기 전에 `WeftRequest`에서 캡처된 URL 경로 세그먼트를 타입이 지정된 술어에 대조하여 검증합니다. 모든 공개 항목은 `core.net.weft` 엄브렐러 모듈에서도 재내보내집니다.

## 빠른 시작 {#quick-start}

`PathRefinement<T>`를 사용하여 재사용 가능한 정수, 허용 목록(allow-list), 슬러그(slug) 및 사용자 정의 술어 경로 규칙을 구성합니다:

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## 내장 규칙 팩토리 {#built-in-rule-factories}

| 팩토리 | 시그니처 | 허용되는 값 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | `min <= n <= max` (양 끝 포함) 범위의 부호 있는 십진 정수 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | `allowed`의 정확한 원소 (유니코드 텍스트 포함) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1~64자의 ASCII 문자, 숫자 또는 하이픈 (`[0-9a-zA-Z-]`) |

## 추출 함수 {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

두 추출기 모두 `&WeftRequest`와 `&PathRefinement<T>`를 대여합니다:

- `02`와 같은 정수 캡처의 경우 `refined_path_int`는 십진 텍스트를 파싱하고 술어를 검사하여 `Result.Ok(2)`를 반환합니다.
- 캡처가 누락된 경우 `ExtractRejection.MissingParam(name)`을 반환합니다.
- 정수가 아닌 구문이거나 술어에 실패한 경우 원래 URL 세그먼트 표기(예: `public_message()`에서의 `0005`)를 보존하여 `ExtractRejection.InvalidParam { name, value, expected }`를 반환합니다.
- `ExtractRejection`은 `IntoResponse`를 구현하며 두 실패 배리언트를 모두 HTTP `400 Bad Request`로 렌더링합니다.

## 사용자 정의 술어 {#custom-predicates}

`PathRefinement.new(name, expected, check)`로 도메인별 경로 규칙을 정의하십시오:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

추출기는 소유된 `T`를 `check: fn(T) -> Bool`에 전달하며, 허용된 텍스트 캡처에 대해서는 원래 표기를 반환합니다. `expected`는 `ExtractRejection.public_message()`에 표시되므로 간결하고 클라이언트에 노출해도 안전하게 작성하십시오.

## 전체 서버 예제 {#worked-server-example}

이 완전한 예제는 `Router`에 매개변수화된 라우트를 등록하고, `Handler` 내부에서 `:version`과 `:slug`를 모두 검증하며, 모든 `ExtractRejection`을 HTTP 400 응답으로 변환하고, `WeftApp`으로 서버를 바인딩합니다:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## 함께 보기 {#see-also}

- [Router](./router) — 경로 패턴 구문(`:param`, `*wildcard`) 및 매칭 우선순위.
- [Handler 및 FromRequest 추출기](./handler) — `path_text`, `path_int`, `query_*` 및 `Json<T>`.
- [오류 모델](./error) — `ExtractRejection` 및 `IntoResponse`.
