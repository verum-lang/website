---
sidebar_position: 11
title: SPIFFE iş yükü kimliği
description: Weft'in paylaşılan güven paketi kaynağını yapılandırın ve HTTP kimlik bilgisi retlerini yorumlayın.
locale: "tr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/tr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` ve `SpiffeAuthLayer.mtls(provider)` bir Weft işleyicisini sarmalar. Her iki oluşturucu da bir `Shared<P>` içinde tek bir `TrustBundleProvider` sahipliğini alır. `Layer.wrap` aracılığıyla aynı katmandan oluşturulan işleyiciler bu sağlayıcıyı paylaşır; böylece güven paketi önbelleği yerinde yenilenebilir. Sağlayıcı `TrustBundleProvider + Send + Sync + 'static` uygulamalıdır.

`core.net.weft.spiffe` içindeki tüm genel öğeler aynı zamanda `core.net.weft` şemsiye modülünden de yeniden dışa aktarılır.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## İstek işleme {#request-handling}

JWT katmanı `authorization` başlığını okur ve `Bearer ` ön ekini gerektirir. mTLS katmanı `x-weft-client-cert` içinde sağlanan sertifika metnini okur; bu metni doğrulanmamış girdi olarak değerlendirin.

Her iki kipte de geçerli Weft doğrulama fonksiyonları (`core/net/weft/spiffe.vr` içindeki `runtime_validate_jwt_svid` ve `runtime_validate_x509_svid`) bir paket bulunduğunda kapalı başarısız olur (fail closed) ve `AuthRejection.InvalidCredential` döndürür. Bu nedenle her istek bir ret alır ve iç uygulama kimliği doğrulanmış hiçbir sorumlu (principal) almaz. Doğrulama başarılı olduğunda `SpiffeAuthHandler`, iç işleyiciyi çağırmadan önce `x-weft-spiffe-id` başlığını `principal.spiffe_id().to_uri()` ile damgalar.

| Girdi | Ret varyantı | HTTP durumu | Yanıt gövdesi |
|---|---|---|---|
| Gerekli kimlik bilgisi yok | `MissingCredential` | 401 | `missing credential` |
| JWT başlığında `Bearer ` ön eki eksik | `InvalidCredential` | 401 | `invalid credential` |
| Kimlik bilgisi mevcut, karşılık gelen güven paketi yok | `UntrustedSource` | 403 | `untrusted issuer` |
| Kimlik bilgisi ve eşleşen türde paket mevcut | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired`, `credential expired` gövdesiyle HTTP 401 durumuna eşlenir. `AuthRejection`, `http_status(&self) -> Int` ve `public_message(&self) -> Text` yöntemlerini sunar ve `IntoResponse` uygular.

Bir ret tamamlanmış bir HTTP yanıtıdır. `SpiffeAuthHandler<P, H>`, `Handler` protokolünü uygular ve `Error` ilişkili türü iç işleyicinin `H.Error` türü olarak kalır.

## Güven paketleri {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Katman, beklenen biçimde bir kimlik bilgisi sağlayan her istekte sağlayıcıdan karşılık gelen paketi ister. Sağlayıcı kendi önbelleğine, yenileme ilkesine ve tüm arka plan yenileme işlerine sahiptir. `JwtBundle` ve `X509Bundle`, `core.security.spiffe.svid` içinde bildirilmiştir.

## Sorumlu verileri {#principal-data}

`Principal`, aşağıdaki erişimcilere sahip doğrulanmış bir SPIFFE kimliğini temsil eden bir kayıt türüdür:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)`, `spiffe_id.to_uri()` üzerindeki URI'yi her seferinde `/` ile ayrılmış bir kesim olarak karşılaştırır. Bir `*` tek bir tam kesimle eşleşir ve `/` sınırını aşmaz. İstek kapısı, kimlik bilgisi doğrulaması başarılı olana kadar bir `Principal` üretemez.

[Weft işleyici sözleşmesine](./handler) ve [katman bileşimine](./service) bakın.
