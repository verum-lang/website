---
sidebar_position: 10
title: "spiffe — iş yükü kimliği (SPIFFE / SPIRE)"
description: "SPIFFE iş yükü kimliği — X.509-SVID, JWT-SVID, güven demetleri ve SPIRE iş yükü API istemcisi."
status: partial
status_detail: "spiffe.id ve spiffe.svid Halka 5 (domain) içinde yer alır ve yorumlayıcı altında geçer (core-tests/security/spiffe/{id, svid}); spiffe.workload_api Halka 5.5 (integration-client) içinde yer alır ve core-tests/security/spiffe/workload_api altında soket sabiti ile WorkloadApiError kapsamına sahiptir; canlı SPIRE aracı UDS RPC çağrıları ise çalışan bir aracı soketi gerektirir."
locale: "tr"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/tr/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — iş yükü kimliği {#core-security-spiffe-workload-identity}

**Halka 5 (`id`, `svid`) / Halka 5.5 (`workload_api`) — SPIFFE URI'leri, X.509/JWT SVID'leri ve saf Verum SPIRE Workload API istemcisi**

:::note{title="Aktarım gerçeklemesi ve test kapsamı"}

`core.security.spiffe.workload_api`, SPIFFE Workload API'sini doğrudan saf
Verum içinde bir Unix etki alanı soketi (`core.net.unix`, `core.net.http2`,
`core.protobuf.wire` ve `core.security.x509`) üzerinde HTTP/2 aracılığıyla
gRPC olarak gerçekler.

SPIFFE ID ayrıştırma, doğrulama, SVID/demet türleri ile Workload API soket
sabitleri ve hata taksonomisi
`core-tests/security/spiffe/{id, svid, workload_api}` içinde test edilir
(yorumlayıcı altında geçer). Uçtan uca Workload API çağrıları, çalışan bir
SPIRE aracı soketi ile eşzamansız çalışma zamanı yürütümüne ihtiyaç duyar ve
ayrı entegrasyon doğrulaması gerektirir.

:::


## Hızlı başlangıç {#quick-start}

Çalışan bir SPIRE aracısına gereksinim duymadan bir SPIFFE iş yükü URI'sini ayrıştırın ve doğrulayın:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## SPIFFE nedir ve neden önemlidir? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE), yanıltıcı
derecede basit görünen şu soruya endüstri standardı yanıttır:
"Bu iş yükünün kimliği nedir?"

Bulut yerel dağıtımlarda eski model — IP adresi güvenlik duvarları, uzun
ömürlü hizmet hesapları, elle yönetilen sertifikalı karşılıklı TLS — ölçek
büyüdükçe çöker:

- Pod'lar geçicidir; IP adresleri sürekli değişir.
- Kubernetes hizmet hesaplarına yalnızca küme içi kapsam verilebilir.
- Elle yönetilen sertifika döndürme hataya açıktır; sertifika süresi
  dolmasına bağlı kesintiler meşhurdur (Microsoft Azure, Slack, GitHub, …).
- Çoklu küme, çoklu bulut filoları birleşik bir kimlik ad alanına
  gereksinim duyar.

SPIFFE bunu şunlarla çözer:

1. **SPIFFE ID** — altyapı genelinde bir iş yükünü tekdüze biçimde
   adlandıran URI: `spiffe://<trust-domain>/<path>`.
2. **SVID** — kimliği doğrulayan kriptografik kimlik bilgisi. İki çeşidi
   vardır: X.509-SVID (sertifikalar) ve JWT-SVID (taşıyıcı belirteçler).
3. **Workload API** — kısa ömürlü SVID'ler dağıtan ve bunları otomatik
   olarak döndüren yerel bir Unix etki alanı soketi aracısı (genellikle
   [SPIRE](https://spiffe.io/docs/latest/spire-about/)).
4. **Güven demetleri (trust bundles)** — eş iş yüklerinden gelen SVID'leri
   doğrulamak için kullanılan açık anahtarlar.

### Üç ayaklı vaat {#the-three-part-promise}

1. **Kısa ömürlü kimlik bilgileri** — SVID'ler genellikle 1 saat geçerlidir
   ve 30. dakikada döndürülür. Ele geçirilen anahtarlar hızla değersizleşir.
2. **Sıfır örtük yetki** — kimlik edinmek isteyen bir süreç yerel
   iş yükü API soketine bağlanarak çekirdek tarafından doğrulanmış
   kimliğini (UID, çalıştırılabilir dosya yolu, K8s pod meta verileri)
   kanıtlamak zorundadır. Aracı bunun ardından bir SVID düzenler.
3. **Platformlar arası** — kimlikler K8s kümeleri, sanal makineler,
   çıplak donanım ve sunucusuz ortamlar arasında federe edilir. Tek bir
   protokol kullanılır; `spiffe://prod/service`, iş yükünün AWS EKS, GKE,
   bir sanal makine ya da çıplak donanım rafında çalışmasından bağımsız
   olarak kararlı bir anlama sahiptir.

## Verum entegrasyonu {#verum-s-integration}

`core/security/spiffe/` içinde üç dosya bulunur:

| Dosya | Rol |
|---|---|
| `id.vr` | `SpiffeId` türü — `spiffe://...` URI'lerini ayrıştırma, doğrulama, işleme |
| `svid.vr` | `X509Svid`, `JwtSvid`, güven demetleri — türlendirilmiş kimlik bilgileri + doğrulayıcı durumu |
| `workload_api.vr` | SPIRE Workload API istemcisi — SVID'leri getirir, döndürme güncellemelerini akış olarak alır |

Ayrıca bu türleri `SpiffeAuthLayer<P>` içinde sarmalayan ve hem
JWT-SVID'ler (`validate_jwt_svid` / `validate_jwt_svid_at`) hem de
X.509-SVID'ler (`validate_x509_svid` / `validate_x509_svid_at`) için
Halka-5 saf Verum kriptografik doğrulayıcıları sağlayan daha üst düzey
bir Weft ara katmanı ([`core.net.weft.spiffe`](/tr/docs/stdlib/net/weft/spiffe)
— bu alt ağaçta değildir) bulunur.

---

## `SpiffeId` — kimlik {#spiffeid-the-identity}

### Yapı {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS benzeri, örn. "prod.example.com"
    path: Text,                 // yol bileşeni, örn. "/ns/team/sa/billing"
};
```

Bir SPIFFE ID URI'si şuna benzer:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
            güven alanı               yol
```

### API {#api}

```verum
implement SpiffeId {
    // Oluşturma
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Erişimciler
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // yalnızca yol bileşeni yoksa true

    // İşleme
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Sorgular
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Doğrulama kuralları (SPIFFE belirtiminden) {#validation-rules-from-the-spiffe-spec}

Güven alanı:

- 1–255 bayt.
- Yalnızca küçük harf `a-z`, `0-9`, `-`, `.`, `_` (büyük harfler `InvalidCharacters` ile reddedilir; yalnızca `spiffe://` şema ön eki büyük/küçük harfe duyarsız olarak eşleştirilir).

Yol:

- `/` ile başlar (veya yalnızca güven alanı içeren ID'ler için boştur).
- `validate_path` tarafından izin verilen karakterler: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (RFC 3986 `sub-delims` karakterleri kabul edilmez).
- Toplam URI uzunluğu ≤ 2048 bayt.

Geçersiz girdi türlendirilmiş bir hata döndürür (`SpiffeId.parse` yanlış şemayı `MissingScheme` olarak bildirir; `InvalidScheme` enum içinde ayrılmıştır):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Hızlı örnek {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID'ler — kimlik bilgileri {#svids-credentials}

Her biri eşleşen bir *güven demeti* (trust bundle) türüne sahip iki çeşit.

### `X509Svid` — sertifika tabanlı {#x509svid-certificate-based}

```verum
// svid.vr, kendi DER-blob varyantlarını tanımlamak yerine X.509 yığınının
// sertifika ve anahtar türlerini yeniden kullanır — tek ayrıştırıcı, tek denetim.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// Yaprak sertifikanın URI SAN alanına bağlı SPIFFE ID.
    id: SpiffeId,
    /// İlk sırada yaprak sertifika, ardından ara sertifika zinciri.
    cert_chain: List<Certificate>,
    /// Yaprak sertifika için özel anahtar (genellikle ECDSA-P256 veya Ed25519).
    /// HASSAS — serbest bırakmadan önce silin.
    private_key: PrivateKey,
    /// Yaprak sertifikanın NotAfter değeri.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Bu güven alanı için eş SVID'lerini imzalamaya yetkili CA sertifikaları.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Güven alanı başına bir girdi — federe dağıtımlarda çok sayıda,
    /// tek alanlı dağıtımlarda tam olarak bir tane bulunur.
    bundles: List<X509Bundle>,
};
```

Kullanım senaryosu — **sertifika SAN alanında SPIFFE kimliğiyle karşılıklı TLS**.
TLS el sıkışmasının istemci sertifikası bir `X509Svid` değeridir; sunucu
bunu kendi `X509BundleSet` kümesine karşı doğrular. Eş kimliği = doğrulanan
sertifikadaki SPIFFE URI SAN alanıdır.

#### SPIFFE doğrulaması için X.509 sertifika yardımcıları (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`core.security.x509.certificate` içindeki (`core.security.x509` üzerinden yeniden dışa aktarılan) `X509Certificate`, SPIFFE X.509-SVID doğrulaması sırasında `is_ca()` ve RFC 5280 §6.1 yol doğrulamasının yanında kullanılan iki üst düzey erişimci sunar:

| Yöntem | İmza | Anlambilim |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | `extendedKeyUsage` uzantısı yoksa (izin verici) veya `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose` içeriyorsa `true` döndürür. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Tüm `uniformResourceIdentifier` (`GeneralName.Uri`) Özne Alternatif Adlarını (RFC 5280 §4.2.1.6) döndürür. SPIFFE X.509-SVID yaprak sertifikaları, geçerli bir `SpiffeId` kodlayan tam olarak bir URI SAN taşımalıdır. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

`allows_client_auth()`, `uri_sans()`, güven alanı bağlaması ve RFC 5280 §6.1 `build_paths` / `validate_path` adımlarını birleştiren tam güven demeti doğrulaması için [`core.net.weft.spiffe`](/tr/docs/stdlib/net/weft/spiffe) sayfasına bakın.

### `JwtSvid` — belirteç tabanlı {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Özne SPIFFE ID (JWT "sub" talebinin kopyası).
    id: SpiffeId,
    /// Hedef kitle listesi — JWT "aud" talebi.
    audiences: List<Text>,
    /// Sıkı serileştirilmiş JWT ("header.payload.signature").
    token: Text,
    /// Ayrıştırılmış "exp" talebi.
    expires_at: Instant,
    /// Varsa ayrıştırılmış "iat" talebi.
    issued_at: Maybe<Instant>,
    /// Opak JSON geçişi olarak kalan talepler.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// Güvenilen imzalama anahtarlarının JWKS biçimindeki JSON temsili (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Kullanım senaryosu — mTLS'nin elverişsiz olduğu (bir vekil sunucunun
istemci sertifikalarını sıyırdığı, tarayıcı istemcisinin kullanıldığı vb.)
durumlarda **hizmetten hizmete kimlik doğrulama için HTTP `Authorization: Bearer ...`**.
JWT, `sub` talebinde SPIFFE ID'sini taşır.

### Demet kümeleri ve yanıtlar {#bundle-sets}

`X509BundleSet` ve `JwtBundleSet` her güven alanı için bir demet tutar
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — iş yüklerinin
genellikle hem kendi güven alanlarından hem de birlikte çalıştıkları federe
alanlardan gelen eşleri doğrulaması gerekir. İş Yükü API'si yığınları
`X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`) ve `JwtBundlesResponse`
(`public bundles`, `new(...)`) içinde sarmalar.

---

## İş Yükü API istemcisi — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE iş yükü API'si yerel bir aracı olarak çalışır ve bir Unix etki alanı
soketini dinler (varsayılan `unix:///tmp/spire-agent/public/api.sock` veya
`unix:///run/spire/sockets/agent.sock`). Süreçler bağlanır ve otomatik olarak
döndürülen SVID'leri ve demetleri alır.

### Soket keşfi {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Soket yolunu çözümler:

1. `SPIFFE_ENDPOINT_SOCKET` ortam değişkeni (baştaki `"unix://"` ön ekini kaldırır; `""` veya `"unix://"` olarak ayarlanmışsa `NoEndpointConfigured` döndürür).
2. Aksi halde `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`) yoluna geri döner.

### İstemci {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // ayrıca UDS üzerinden opak dahili HTTP/2 oturum durumu
};

implement WorkloadApiClient {
    /// Ortam değişkeni / varsayılan soket yolunu kullanarak bağlan.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Açık bir UDS yoluna bağlan (testler / standart dışı dağıtımlar).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Tek seferlik X.509-SVID alma. Döndürmeye duyarlı uygulamalar için
    /// her döndürmede güncelleme üreten `x509_svid_stream` kullanın.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Akış halinde X.509-SVID güncellemeleri. Her döndürmede ve güven
    /// demeti değişikliğinde değer üretir. İptal için `token` parametresini izler.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Verilen hedef kitleler için imzalı bir JWT-SVID getir. `subject`
    /// isteğe bağlıdır — verilmediğinde aracı bu iş yükü için varsayılan
    /// kimliği seçer.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// JWT güven demeti güncellemelerini akış olarak al.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Aracının kendi demetini kullanarak bir JWT-SVID'i verilen hedef
    /// kitleye karşı doğrula — demetleri kendiniz yönetmek istemediğinizde
    /// kullanışlıdır.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` ve `JwtBundlesStream` türlerinin ikisi de
[`Stream`](/tr/docs/stdlib/async#stream) ve
[`AsyncIterator`](/tr/docs/stdlib/async#stream) protokollerini gerçekler —
ya `.poll_next(cx)` ya da `for await item in stream { ... }` kullanın.

### Hatalar {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET "" / "unix://" olarak ayarlı veya connect_to("")
    | ConnectFailed(UnixError)          // soket bağlantısı başarısız
    | HandshakeFailed(Text)             // gRPC el sıkışma / TLS hatası
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // döndürülen SVID içinde hatalı SPIFFE ID
    | NoIdentityAvailable               // aracının bu iş yükü için SVID'i yok
    | Cancelled                          // iptal belirteci tetiklendi
    | Closed;                            // istemci zaten kapalı
```

### Hızlı örnek — bir SVID'i tek seferde alma {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect(), SPIFFE_ENDPOINT_SOCKET ortam değişkenini otomatik olarak
    // çözümler veya varsayılan yola geri döner.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Hızlı örnek — otomatik olarak döndürme {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Akış, SPIRE her döndürdüğünde taze SVID'ler üretir.
    let mut stream = client.x509_svid_stream(&token);

    // Yeni bir SVID her geldiğinde TLS yapılandırmasını yeniden yükleyen
    // arka plan görevi. Akışı temiz biçimde kapatmak için `token`ı iptal edin.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Gelen isteklerin sürekli olarak yenilenen JWT ve X.509 güven demetlerine
karşı doğrulanması için bu döndürme akışını
[`core.net.weft.spiffe`](/tr/docs/stdlib/net/weft/spiffe) modülündeki
`SpiffeAuthLayer` için bir `TrustBundleProvider` uygulamasıyla eşleştirin.

---

## Dağıtım örüntüleri {#deployment-patterns}

### SPIFFE ile mTLS (hizmetten hizmete) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Hizmet A  │   │   SPIRE    │   │ Hizmet B  │
     │           │   │   aracısı  │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (her 30 dk            X509Svid
       (demet)          döndürür)            (demet)
                                          
       A, B ile TLS konuşur:
         el sıkışma:  A kendi X509Svid'ini sunar (istemci sertifikası)
                      B kendi demetiyle doğrular
                      A, B'nin sertifikasını kendi demetiyle doğrular
         yetkilendir: A, B'nin sertifika SAN alanındaki SPIFFE ID'yi
                      izin listesine karşı denetler; B de karşılığını yapar
```

### JWT-SVID taşıyıcı belirteci {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Hizmet A  │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ imzayı demetle doğrula
           │                                     │ sub eşleşmesini ACL ile denetle
           │                                     │ aud'nin "gw" içerdiğini denetle
           │                                     │ devam et
```

---

## Güvenlik hususları {#security-considerations}

### Güven alanı disiplini {#trust-domain-discipline}

Tek bir güven alanı içindeki iş yükleri birbirinin SPIRE tarafından
verilmiş SVID'lerine örtük olarak güvenir. Güven alanları arasında
federasyon kurmak *demetlerin* değiş tokuş edilmesini gerektirir — bir
güven alanı yöneticisi kendi demetini yayımlar; eşler, o alanın
SVID'lerine güvenmek için bunu içe aktarır.

Güven alanlarını gelişigüzel karıştırmayın. `spiffe://staging/` ve
`spiffe://prod/` alanlarını paylaşılan bir demetle oluşturmak, hazırlık
(staging) iş yüklerine üretim kimliği vermekle eşdeğerdir.

### SVID döndürme {#svid-rotation}

Demet döndürmelerini almayan bir iş yükü, SVID süresi dolduğunda kesinti
yaşar. Her zaman akışa abone olun — yalnızca bir kez `fetch_*` çağırıp
sonsuza kadar önbelleğe almayın.

### Özel anahtar koruması {#private-key-protection}

`X509Svid.private_key` hassastır. Asla:

- Günlüğe (log) yazmayın.
- İş yükü dışına iletmeyin.
- Şifrelemeden diske yazmayın.

SPIRE'ın yerel Unix etki alanı soketi üzerinden yaptığı teslimat, anahtarı
süreç belleğinde tutacak biçimde tasarlanmıştır; anahtar asla diske değmez.

Gizli anahtar baytlarını serbest bırakmadan önce
[`core.subtle.zeroize.secure_zero`](/tr/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory)
kullanarak silin.

### Saat sapması {#clock-skew}

SVID son kullanma tarihi mutlak zamandır. Saati ciddi biçimde kaymış bir
iş yükü ya süresi dolmuş bir sertifikayı gereğinden fazla kullanır
(saldırgan kazanır) ya da geçerli SVID'leri reddeder (kendi kendine hizmet
reddi). NTP çalıştırın. Saati 5 dakikadan fazla sapmış sistemlerin
başlatılmasını reddedin.

### Bu modülün yapmadıkları {#what-this-module-doesn-t-do}

- SPIRE'ı çalıştırmaz. Bir SPIRE dağıtımına — sunucu (SVID'leri
  düzenleyen), aracı (bu modülün konuştuğu yerel soket) ve doğrulayıcılara
  (aracının hangi sürecin bağlandığını doğruladığı mekanizma) —
  ihtiyacınız vardır.
- Güven demeti dağıtımını yönetmez. Demetler SPIRE aracısından (aynı
  iş yükü API'si) gelir ve demet federasyonu sunucu düzeyinde ele alınır.
- `core.security.spiffe` kimlik, SVID, güven demeti ve Workload API istemci
  türlerini sağlar; HTTP ve mTLS iş yükleri için kriptografik SVID doğrulaması
  `core.security.jwt` ve `core.security.x509` üzerine inşa edilen
  [`core.net.weft.spiffe`](/tr/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` ve `validate_x509_svid` / `validate_x509_svid_at`)
  içinde yer alır.

---

## Dosya düzeni {#file-layout}

| Dosya | Rol |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` türü — ayrıştırma + doğrulama |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, demetler, yanıtlar |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API istemcisi |
| `core/security/spiffe/mod.vr` | Herkese açık yeniden dışa aktarımlar |

## İlgili modüller {#related-modules}

- [`core.net.weft.spiffe`](/tr/docs/stdlib/net/weft/spiffe) — Weft HTTP
  ara katmanı (`SpiffeAuthLayer`) ve Halka-5 saf Verum JWT-SVID
  (`validate_jwt_svid` / `validate_jwt_svid_at`) ile X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`) kriptografik doğrulayıcıları.
- [`core.net.tls`](/tr/docs/stdlib/net/tls/) — `X509Svid` türünü kimlik
  sertifikası, `X509BundleSet` türünü ise güven kökü olarak tüketir.
- [`core.security.secrets`](/tr/docs/stdlib/security/secrets) — bir
  kimliğe ek olarak bir gizli bilgiye (örn. bir veritabanı parolası)
  gereksinim duyarsanız bunu bir gizli bilgi deposundan alın.

## Kaynaklar {#references}

- [SPIFFE belirtimi](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID belirtimi](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID belirtimi](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID belirtimi](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE projesi](https://spiffe.io/docs/latest/spire-about/)