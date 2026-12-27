---
sidebar_position: 11
title: SPIFFE iş yükü kimliği
description: "Weft'in TrustBundleProvider, SpiffeAuthLayer, saf Verum JWT-SVID ve X.509-SVID doğrulayıcılarını yapılandırın, HTTP kimlik bilgisi retlerini yorumlayın ve Principal eşleme semantiğini inceleyin."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection ve saf Verum JWT-SVID ile X.509-SVID kriptografik doğrulayıcıları (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) core.net.weft.spiffe içinde uygulanmıştır; INVENTORY.md üzerinde ayrı bir uyumluluk satırı bulunmamaktadır."
locale: "tr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/tr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe`, hem JWT-SVID (`validate_jwt_svid` /
`validate_jwt_svid_at`) hem de X.509-SVID (`validate_x509_svid` /
`validate_x509_svid_at`) kimlik bilgileri için Halka 5 saf Verum
kriptografik doğrulayıcılarıyla desteklenen `SpiffeAuthLayer<P>` ve
`TrustBundleProvider` aracılığıyla SPIFFE iş yükü kimliğini bir Weft ara
katman hattına tümleştirir. Tüm genel öğeler `core.net.weft` şemsiyesinden
yeniden dışa aktarılır.

## Hızlı başlangıç {#quick-start}

Bir SPIFFE iş yükü tanımlayıcısını ayrıştırın ve `AuthMode` ile `AuthRejection` varyantlarını inceleyin:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Temel türler {#core-types}

```verum
// `Copy` ve `Clone` uygular.
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` ve `SpiffeAuthLayer.mtls(provider)`, `P: TrustBundleProvider + Send + Sync + 'static` gerektirir; `Shared<P>` içinde bir sağlayıcının sahipliğini alır ve işleyicileri `SpiffeAuthHandler<P, H>` içine sarar. İşleyicileri `ServiceBuilder.layer(&auth)` aracılığıyla sarmalamak aynı sağlayıcı tutamacını paylaşır; böylece güven paketleri yerinde yenilenebilir.
- `JwtBundle` ve `X509Bundle`, `core.security.spiffe.svid` içinden gelir.

## Kriptografik SVID doğrulayıcıları {#cryptographic-svid-validators}

Her iki ara katman kipi de uygulama kodunda veya belirlenimci birim
testlerinde doğrudan çağrılabilen saf Verum Halka 5 doğrulayıcılarına
devreder:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` ve `validate_x509_svid`, son kullanma süresini geçerli
duvar saati epoch zamanına (`core.time.system_time.epoch_seconds()`) göre
değerlendirir. Bunların `*_at` karşılıkları, saate bağımlı olmadan
belirlenimci doğrulama için açık bir Unix zaman damgası (`now_unix: Int`)
kabul eder.

### JWT-SVID doğrulaması (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Başlık ve algoritma zorunluluğu**: JWS korumalı başlığını
   `core.security.jwt.decode_header_only` ile çözer, `alg=none`
   (`JwtError.AlgNone`), simetrik HMAC ve EdDSA dışındaki tüm algoritmaları
   reddederek yalnızca `JwtAlgorithm.EdDSA` kabul eder.
2. **RFC 7517 Ed25519 JWKS ayrıştırma**: `bundle.jwks()` içeriğini katı JSON
   kod çözme (`core.encoding.json.decode_bytes_strict`, 1 MiB ile sınırlı)
   ile ayrıştırır ve genel `"kty": "OKP"` / `"crv": "Ed25519"` anahtarlarını
   çıkarır (isteğe bağlı `"alg": "EdDSA"` ve `"use": "sig"` alanlarına uyar,
   kurallı 43 karakterlik dolgusuz base64url 32 baytlık `"x"` genel anahtar
   malzemesini doğrular ve yinelenen `"kid"` girdilerini veya özel anahtar
   alanı `"d"` içeren herhangi bir JWK'yi reddeder). Anahtar seçimi başlığın
   `kid` değerini eşleştirir veya tek anahtarlı bir pakette tek anahtara geri
   döner; bozuk paketler, bilinmeyen `kid` veya belirsiz çok anahtarlı
   aramalar `AuthRejection.UntrustedSource` döndürür.
3. **EdDSA imzası ve zaman doğrulaması**: kompakt JWS'yi
   `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (`exp` ve `nbf`
   üzerinde 60 saniyelik saat kayması payı) ile `core.security.jwt.verify_compact`
   üzerinden kriptografik olarak doğrular.
4. **Zorunlu SPIFFE hak talepleri ve güven alanı bağlaması**: sayısal bir
   `exp` hak talebi (süresi dolmuş belirteçleri `AuthRejection.Expired` ile
   reddeder) ve `SpiffeId.parse` ile ayrıştırılabilir bir dizge `sub` hak
   talebi gerektirir. `spiffe_id.is_member_of(bundle.trust_domain())`
   koşulunu doğrular; güven alanı uyuşmazlığında `AuthRejection.UntrustedSource`
   döndürür.
5. **Principal oluşturma**: dizge, tamsayı ve Boole üst düzey JWT hak
   taleplerini `Principal.claims` (`Map<Text, Text>`, ilk görülen anahtar
   kazanır) içine kopyalar ve `exp` süresine kalan ömürden `Principal.expires_at`
   alanını ayarlar.

### X.509-SVID doğrulaması (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM zinciri ve DER kod çözme**: yaprak ve isteğe bağlı ara sertifikaları
   `Certificate.from_pem_chain(cert_pem)` ile PEM'den çözer ve her sertifikayı
   `core.security.x509.certificate.parse_certificate` ile ayrıştırır.
2. **SPIFFE yaprak denetimleri**: `BasicConstraints cA=TRUE` (`leaf.is_ca()`)
   taşıyan herhangi bir yaprak sertifikasını reddeder, `leaf.allows_client_auth()`
   gerektirir (EKU yok veya `clientAuth` / `anyExtendedKeyUsage` izin veriyor)
   ve `leaf.uri_sans()` içinde `bundle.trust_domain()` alanına ait bir `SpiffeId`
   olarak ayrıştırılabilir **tam olarak bir** URI SAN bulunmasını gerektirir
   (uyuşmayan bir güven alanı için `AuthRejection.UntrustedSource` döndürür).
3. **RFC 5280 §6.1 yol oluşturma ve doğrulama**: `bundle.cas()` öğelerini
   `core.security.x509.trust_store.TrustStore` içine yükler,
   `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)`
   ile aday zincirleri oluşturur ve imzaları, geçerlilik aralıklarını,
   veren/konu DN zincirlemesini, CA/keyCertSign/pathLen sınırlarını, ad
   kısıtlarını ve kritik uzantıları doğrulamak için
   `core.security.x509.path_validation.validate_path`
   (`input_default(chain, now_unix)`) çalıştırır. Hiçbir aday yol
   doğrulanmazsa, herhangi bir `PathError.Expired` hatası
   `AuthRejection.Expired` değerine ve diğer doğrulama hataları
   `AuthRejection.InvalidCredential` değerine eşlenir.
4. **Principal oluşturma**: `leaf.validity_unix_bounds()` (`notAfter`)
   üzerinden `expires_at` alanını türetir ve `Principal.claims` alanını
   `"spiffe.trust_domain"` ve `"spiffe.path"` ile doldurur.

## İstek işleme ve HTTP ret eşlemesi {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: `authorization` başlığını okur, `Bearer ` ön ekini
  gerektirir ve `provider.jwt_bundle()` karşısında `validate_jwt_svid` çağırır.
- **`AuthMode.Mtls`**: `x-weft-client-cert` içinden PEM sertifika zincirini
  okur ve `provider.x509_bundle()` karşısında `validate_x509_svid` çağırır
  (yalnızca güvenilen bir TLS sonlandırıcı tarafından temizlenip doldurulmadıkça
  bu başlığı doğrulanmamış girdi olarak ele alın).
- Başarılı doğrulamada `SpiffeAuthHandler`, iç işleyiciyi çağırmadan önce `x-weft-spiffe-id` başlığını `principal.spiffe_id().to_uri()` ile damgalar.
- Reddetmede `SpiffeAuthHandler<P, H>` tamamlanmış bir HTTP `Response` döndürür (`Handler.Error = H.Error` korunur):

| İstek koşulu | `AuthRejection` varyantı | HTTP durumu | Yanıt gövdesi |
| --- | --- | :---: | --- |
| Gerekli başlık eksik | `MissingCredential` | `401` | `missing credential` |
| JWT başlığında `Bearer ` ön eki eksik, `alg=none` veya desteklenmeyen algoritma kullanıyor, EdDSA doğrulamasından geçemiyor ya da `exp`/`sub` eksik/bozuk | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER bozuk, yaprak `cA=TRUE` içeriyor, EKU `clientAuth` izni vermiyor, URI SAN sayısı 1 değil veya geçersiz SPIFFE kimliği ya da RFC 5280 §6.1 yol doğrulaması başarısız | `InvalidCredential` | `401` | `invalid credential` |
| Süresi dolmuş JWT-SVID (`exp` 60 sn payını aşmış) veya süresi dolmuş X.509-SVID sertifika zinciri | `Expired` | `401` | `credential expired` |
| Güven paketi yok/bozuk, JWK `kid` bilinmiyor/belirsiz, paket CA'sına X.509 yolu yok veya SPIFFE kimliği `bundle.trust_domain()` dışında | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection`, `http_status(&self) -> Int`, `public_message(&self) -> Text`
yöntemlerini sunar ve `IntoResponse` uygular.

## `Principal` incelemesi {#principal-inspection}

`Principal` doğrulanmış bir SPIFFE kimliğini temsil eder ve şunları sunar:

| Yöntem | İmza | Semantik |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Ayrıştırılmış SPIFFE kimliğini ödünç alır |
| `expires_at` | `expires_at(&self) -> Instant` | Kimlik bilgisi son kullanma zaman damgasını döndürür |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Doğrulanmış JWT/SVID hak taleplerini ödünç alır |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()` değerini kesim kesim (`/` ayırmalı) karşılaştırır; `*`, `/` geçmeden tek bir tam kesimle eşleşir |

## Uygulamalı ara katman örneği {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Ayrıca bkz. {#see-also}

- [`core.security.spiffe`](/tr/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, güven paketleri ve `X509Certificate.{allows_client_auth, uri_sans}` yardımcıları.
- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Hata modeli](./error)
