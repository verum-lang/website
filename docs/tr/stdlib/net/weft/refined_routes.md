---
sidebar_position: 7
title: Yol parametrelerini doğrulama
description: Weft isteklerindeki tamsayı ve metin yol parametrelerini denetleyin ve bir değer doğrulamadan geçemediğinde HTTP 400 yanıtı döndürün.
locale: "tr"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/tr/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Bir işleyici, yakalanan bir URL kesimini `refined_path_int` veya `refined_path_text` ile doğrulayabilir. Her iki fonksiyon da `WeftRequest` içinden adlandırılmış bir parametreyi okur ve `Result<T, ExtractRejection>` döndürür. Yönlendirici, istek yolunu eşleştirdiğinde bu parametreleri doldurur.

`core.net.weft.refined_routes` içindeki tüm genel öğeler aynı zamanda `core.net.weft` şemsiye modülünden de yeniden dışa aktarılır.

## Tamsayı ve metin kuralları {#integer-and-text-rules}

| Fabrika | İmza | Kabul ettiği değerler |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Her iki uç nokta dahil olmak üzere `min` ile `max` arasındaki işaretli onluk tamsayılar. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Unicode metin dahil olmak üzere sağlanan `List<Text>` içindeki tam eşleşmeler. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 ila 64 ASCII harf, rakam veya tire (`[0-9a-zA-Z-]`). |

Bir `Int` elde etmek için `refined_path_int(&req, &rule)` kullanın. Sahiplenilmiş bir `Text` elde etmek için `refined_path_text(&req, &rule)` kullanın. Her çıkarıcı isteği paylaşılan bir referans üzerinden okur.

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

`id` adlı bir yakalama için `02`, `Result.Ok(2)` döndürür. Eksik bir yakalama `ExtractRejection.MissingParam(name)` döndürür. Geçersiz tamsayı sözdizimi ve yüklemi (predicate) geçemeyen değerler `ExtractRejection.InvalidParam { name, value, expected }` döndürür. Her iki ret de `IntoResponse` protokolünü uygular ve HTTP 400 durum kodu üretir. Hata özgün kesim yazımını korur; böylece `0005`, `public_message()` tarafından döndürülen iletide `0005` olarak görünür.

## Özel yüklemler {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)`, `fn(T) -> Bool` türünde bir yüklem saklar. Çıkarıcı yükleme sahiplenilmiş bir değer verir. Bir metin yüklemi bu metni tutabilir ve başarılı bir çıkarma özgün yazımı döndürür. Genel hata iletisi için kısa bir `expected` açıklaması sağlayın.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Yol eşleme için [yönlendiriciye](./router), sıradan yol ve sorgu çıkarıcıları için [işleyici başvurusuna](./handler) bakın.
