---
sidebar_position: 7
title: "경로 매개변수 검증"
description: "Weft 요청의 정수 및 텍스트 경로 매개변수를 검사하고 검증에 실패한 경우 HTTP 400 응답을 반환합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/ko/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

핸들러는 `refined_path_int` 또는 `refined_path_text`를 사용하여 캡처된 URL 세그먼트를 검증할 수 있습니다. 두 함수 모두 `WeftRequest`에서 이름이 지정된 매개변수를 읽고 `Result<T, ExtractRejection>`을 반환합니다. 라우터는 요청 경로와 매칭할 때 이러한 매개변수를 채웁니다.

`core.net.weft.refined_routes`의 모든 공개 항목은 `core.net.weft` 통합 모듈에서도 다시 내보냅니다.

## 정수 및 텍스트 규칙 {#integer-and-text-rules}

| 팩토리 | 시그니처 | 허용하는 값 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 양 끝값을 포함하여 `min`과 `max` 사이의 부호 있는 십진 정수. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | 유니코드 텍스트를 포함하여 제공된 `List<Text>`와 정확히 일치하는 값. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1~64자의 ASCII 영문자, 숫자 또는 하이픈(`[0-9a-zA-Z-]`). |

`Int`를 얻으려면 `refined_path_int(&req, &rule)`을 사용하십시오. 소유권이 있는 `Text`를 얻으려면 `refined_path_text(&req, &rule)`을 사용하십시오. 각 추출기는 공유 참조를 통해 요청을 읽습니다.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

이름이 `id`인 캡처에 대해 `02`는 `Result.Ok(2)`를 반환합니다. 누락된 캡처는 `ExtractRejection.MissingParam(name)`을 반환합니다. 잘못된 정수 구문과 술어(predicate)를 통과하지 못한 값은 `ExtractRejection.InvalidParam { name, value, expected }`를 반환합니다. 두 거부(rejection) 모두 `IntoResponse`를 구현하며 HTTP 상태 코드 400을 생성합니다. 오류는 원래 세그먼트 표기를 보존하므로 `public_message()`가 반환하는 메시지에 `0005`가 그대로 `0005`로 표시됩니다.

## 사용자 정의 술어 {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)`은 `fn(T) -> Bool` 타입의 술어를 저장합니다. 추출기는 술어에 소유권이 있는 값을 전달합니다. 텍스트 술어는 해당 텍스트를 유지할 수 있으며, 추출이 성공하면 원래 표기를 반환합니다. 공개 오류 메시지를 위해 짧은 `expected` 설명을 제공하십시오.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

경로 매칭은 [라우터](./router)를, 일반적인 경로 및 쿼리 추출기는 [핸들러 레퍼런스](./handler)를 참고하십시오.
