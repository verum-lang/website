---
sidebar_position: 7
title: Yol parametrelerini doğrulama
description: "PathRefinement<T>, yerleşik kural fabrikaları ve otomatik HTTP 400 retleri ile yüklem denetimli tamsayı ve metin yol parametresi çıkarımı."
status: unverified
status_detail: "PathRefinement<T>, kural fabrikaları ve refined_path_int/refined_path_text core.net.weft.refined_routes içinde uygulanmıştır; INVENTORY.md içinde alt modüle özel ayrı bir uyumluluk satırı bulunmamaktadır."
locale: "tr"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/tr/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes`, alan kodu çalışmadan önce `WeftRequest`
içinden yakalanan URL yol kesimlerini türlendirilmiş yüklemlere karşı
doğrular. Tüm genel öğeler `core.net.weft` şemsiyesinden yeniden dışa
aktarılır.

## Hızlı başlangıç {#quick-start}

`PathRefinement<T>` ile yeniden kullanılabilir tamsayı, izin listesi, slug ve özel yüklem yol kuralları oluşturun:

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

## Yerleşik kural fabrikaları {#built-in-rule-factories}

| Fabrika | İmza | Kabul edilen değerler |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | İşaretli ondalık tamsayılar `min <= n <= max` (dahil) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | `allowed` listesinin tam üyesi (Unicode metin dahil) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 ila 64 ASCII harf, rakam veya tire (`[0-9a-zA-Z-]`) |

## Çıkarma işlevleri {#extraction-functions}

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

Her iki çıkarıcı da `&WeftRequest` ve `&PathRefinement<T>` ödünç alır:

- `02` gibi bir tamsayı yakalama için `refined_path_int` ondalık metni ayrıştırır ve yüklemi denetleyerek `Result.Ok(2)` döndürür.
- Eksik bir yakalama `ExtractRejection.MissingParam(name)` döndürür.
- Tamsayı olmayan sözdizimi veya başarısız bir yüklem, özgün URL kesim yazımını koruyarak (örneğin `public_message()` içinde `0005`) `ExtractRejection.InvalidParam { name, value, expected }` döndürür.
- `ExtractRejection`, `IntoResponse` uygular ve her iki hata varyantını da HTTP `400 Bad Request` olarak işler.

## Özel yüklemler {#custom-predicates}

`PathRefinement.new(name, expected, check)` ile alana özgü yol kuralları
tanımlayın:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

Çıkarıcı, `check: fn(T) -> Bool` işlevine sahiplenilmiş bir `T` geçirir ve
kabul edilen metin yakalamaları için özgün yazımı döndürür.
`ExtractRejection.public_message()` içinde göründüğü için `expected` metnini
özlü ve istemci açısından güvenli tutun.

## Çalışan sunucu örneği {#worked-server-example}

Bu tam örnek, `Router` üzerinde parametreli bir yol kaydeder, bir `Handler`
içinde hem `:version` hem `:slug` parametrelerini doğrular, herhangi bir
`ExtractRejection` hatasını HTTP 400 yanıtına dönüştürür ve sunucuyu
`WeftApp` ile bağlar:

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

## Ayrıca bkz. {#see-also}

- [Yönlendirici](./router) — yol örüntüsü sözdizimi (`:param`, `*wildcard`) ve eşleşme önceliği.
- [Handler ve FromRequest çıkarıcıları](./handler) — `path_text`, `path_int`, `query_*` ve `Json<T>`.
- [Hata modeli](./error) — `ExtractRejection` ve `IntoResponse`.
