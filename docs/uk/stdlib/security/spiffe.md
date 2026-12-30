---
sidebar_position: 10
title: "spiffe — ідентичність робочих навантажень (SPIFFE / SPIRE)"
description: "Ідентичність робочих навантажень SPIFFE — X.509-SVID, JWT-SVID, пакети довіри та клієнт SPIRE Workload API."
status: partial
status_detail: "spiffe.id та spiffe.svid розташовані в Кільці 5 (domain) і проходять під інтерпретатором (core-tests/security/spiffe/{id, svid}); spiffe.workload_api — у Кільці 5.5 (integration-client) із покриттям констант сокета та WorkloadApiError у core-tests/security/spiffe/workload_api, тоді як живі UDS RPC-виклики агента SPIRE вимагають запущеного сокета агента."
locale: "uk"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/uk/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — ідентичність робочих навантажень {#core-security-spiffe-workload-identity}

**Кільце 5 (`id`, `svid`) / Кільце 5.5 (`workload_api`) — SPIFFE URI, X.509/JWT SVID та клієнт SPIRE Workload API на чистому Verum**

:::note{title="Реалізація транспорту та тестове покриття"}

`core.security.spiffe.workload_api` реалізує SPIFFE Workload API
безпосередньо чистим кодом Verum як gRPC поверх HTTP/2 через сокет
домену Unix (`core.net.unix`, `core.net.http2`, `core.protobuf.wire` та
`core.security.x509`).

Розбір і валідація SPIFFE ID, типи SVID і пакетів довіри, а також константи
сокета й таксономія помилок Workload API перевіряються у
`core-tests/security/spiffe/{id, svid, workload_api}` (проходять під
інтерпретатором). Наскрізні виклики Workload API вимагають запущеного сокета
агента SPIRE та асинхронного виконання в середовищі виконання й потребують
окремої інтеграційної валідації.

:::


## Швидкий старт {#quick-start}

Виконайте розбір і валідацію SPIFFE URI робочого навантаження без потреби в запущеному агенті SPIRE:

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

## Що таке SPIFFE і чому це важливо? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE) — це
галузевий стандарт, який відповідає на оманливо просте запитання:
«яку ідентичність має це робоче навантаження?»

У хмарно-орієнтованих розгортаннях стара модель — брандмауери за
IP-адресами, довготривалі облікові записи служб, взаємний TLS із
сертифікатами — ламається при масштабуванні:

- Поди ефемерні; їхні IP-адреси постійно змінюються.
- Обліковим записам служб Kubernetes можна надати область дії лише в
  межах одного кластера.
- Ручна ротація сертифікатів схильна до помилок; збої через прострочені
  сертифікати сумнозвісні (Microsoft Azure, Slack, GitHub, …).
- Багатокластерним і багатохмарним паркам потрібен єдиний простір імен
  ідентичностей.

SPIFFE розв'язує це за допомогою таких елементів:

1. **SPIFFE ID** — URI, що однаково називає робоче навантаження в усій
   інфраструктурі: `spiffe://<trust-domain>/<path>`.
2. **SVID** — криптографічний обліковий документ, що засвідчує ID. Два
   варіанти: X.509-SVID (сертифікати) і JWT-SVID (bearer-токени).
3. **Workload API** — локальний агент на сокеті домену Unix
   (зазвичай [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   який видає короткоживучі SVID і автоматично їх ротує.
4. **Пакети довіри (trust bundles)** — відкриті ключі, які
   використовуються для верифікації SVID від сусідніх робочих навантажень.

### Обіцянка з трьох частин {#the-three-part-promise}

1. **Короткоживучі облікові дані** — SVID зазвичай дійсні 1 годину та
   ротуються на 30-й хвилині. Втрачені ключі швидко стають марними.
2. **Нуль фонових повноважень** — процес, що хоче отримати ідентичність,
   має під'єднатися до локального сокета Workload API, довівши свою
   засвідчену ядром ідентичність (UID, шлях виконуваного файлу, метадані
   пода K8s). Лише після цього агент видає SVID.
3. **Кросплатформність** — ідентичності об'єднуються у федерації між
   кластерами K8s, віртуальними машинами, фізичними серверами та
   serverless-середовищами. Один протокол; `spiffe://prod/service` має
   стабільне значення незалежно від того, чи працює робоче навантаження в
   AWS EKS, GKE, на віртуальній машині чи на фізичній стійці.

## Інтеграція у Verum {#verum-s-integration}

Три файли у `core/security/spiffe/`:

| Файл | Роль |
|---|---|
| `id.vr` | Тип `SpiffeId` — розбір, валідація, формування URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, пакети довіри — типізовані облікові дані + стан верифікатора |
| `workload_api.vr` | Клієнт SPIRE Workload API — отримує SVID, транслює оновлення ротації |

Додатково є високорівневе проміжне ПЗ Weft
([`core.net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe) — не в цьому
піддереві), яке загортає ці типи у `SpiffeAuthLayer<P>` та надає
криптографічні валідатори Кільця 5 на чистому Verum як для JWT-SVID
(`validate_jwt_svid` / `validate_jwt_svid_at`), так і для X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — ідентичність {#spiffeid-the-identity}

### Форма {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-подібне ім'я, напр. "prod.example.com"
    path: Text,                // компонент шляху, напр. "/ns/team/sa/billing"
};
```

URI SPIFFE ID виглядає так:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
           домен довіри             шлях
```

### API {#api}

```verum
implement SpiffeId {
    // Побудова
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Методи доступу
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true тоді й лише тоді, коли немає компонента шляху

    // Формування рядка
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Запити
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Правила валідації (зі специфікації SPIFFE) {#validation-rules-from-the-spiffe-spec}

Домен довіри:

- 1–255 байтів.
- Лише малі `a-z`, `0-9`, `-`, `.`, `_` (великі літери відхиляються з `InvalidCharacters`; без урахування регістру зіставляється лише префікс схеми `spiffe://`).

Шлях:

- Починається з `/` (або порожній для ID лише з доменом довіри).
- Символи, дозволені у `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (sub-delims із RFC 3986 не приймаються).
- Загальна довжина URI ≤ 2048 байтів.

Некоректне введення повертає типізовану помилку (`SpiffeId.parse` повідомляє про неправильну схему як `MissingScheme`; `InvalidScheme` зарезервовано в enum):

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

### Швидкий приклад {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — облікові дані {#svids-credentials}

Два варіанти, кожен із відповідним типом *пакета довіри* (trust bundle).

### `X509Svid` — на основі сертифікатів {#x509svid-certificate-based}

```verum
// svid.vr повторно використовує типи сертифікатів і ключів зі стека X.509
// замість визначення власних варіантів DER-блобів — один парсер, один аудит.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID, прив'язаний у URI SAN листкового сертифіката.
    id: SpiffeId,
    /// Листковий сертифікат першим, далі проміжний ланцюжок.
    cert_chain: List<Certificate>,
    /// Закритий ключ листкового сертифіката (зазвичай ECDSA-P256 або Ed25519).
    /// ЧУТЛИВІ ДАНІ — зітріть перед вивільненням.
    private_key: PrivateKey,
    /// NotAfter листкового сертифіката.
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
    /// Сертифікати ЦС, уповноважені підписувати SVID вузлів для цього домену довіри.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Один запис на домен довіри — федеративні розгортання містять багато записів;
    /// розгортання з одним доменом містять рівно один.
    bundles: List<X509Bundle>,
};
```

Сценарій використання — **взаємний TLS із SPIFFE-ідентичністю в SAN сертифіката**.
Клієнтський сертифікат TLS-рукостискання — це `X509Svid`; сервер перевіряє
його за своїм `X509BundleSet`. Ідентичність вузла = SPIFFE URI SAN у
верифікованому сертифікаті.

#### Допоміжні методи сертифіката X.509 для верифікації SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` у `core.security.x509.certificate` (повторно експортований із
`core.security.x509`) надає два високорівневі методи доступу, що використовуються
під час валідації SPIFFE X.509-SVID поряд з `is_ca()` та перевіркою шляху
RFC 5280 §6.1:

| Метод | Сигнатура | Семантика |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Повертає `true`, якщо розширення `extendedKeyUsage` відсутнє (дозвільне) або містить `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Повертає всі `uniformResourceIdentifier` (`GeneralName.Uri`) із Subject Alternative Names (RFC 5280 §4.2.1.6). Листкові сертифікати SPIFFE X.509-SVID повинні містити рівно один URI SAN із дійсним `SpiffeId`. |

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

Щодо повної верифікації пакета довіри — поєднання `allows_client_auth()`,
`uri_sans()`, прив'язки домену довіри та `build_paths` / `validate_path` за
RFC 5280 §6.1 — дивіться [`core.net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — на основі токенів {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Суб'єктний SPIFFE ID (копія твердження JWT "sub").
    id: SpiffeId,
    /// Список аудиторій — твердження JWT "aud".
    audiences: List<Text>,
    /// Компактно серіалізований JWT ("header.payload.signature").
    token: Text,
    /// Розібране твердження "exp".
    expires_at: Instant,
    /// Розібране твердження "iat", якщо присутнє.
    issued_at: Maybe<Instant>,
    /// Решта тверджень як непрозорий прохідний JSON.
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
    /// JSON у форматі JWKS з довіреними ключами підпису (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Сценарій використання — **HTTP `Authorization: Bearer ...` для міжсервісної
автентифікації**, де mTLS незручний (проксі знімає клієнтські сертифікати,
браузерний клієнт тощо). JWT переносить SPIFFE ID у своєму твердженні `sub`.

### Набори пакетів довіри та відповіді {#bundle-sets}

`X509BundleSet` і `JwtBundleSet` зберігають по одному пакету довіри на
домен довіри (`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) —
робочим навантаженням зазвичай потрібно верифікувати вузли зі свого власного
домену довіри ТА з будь-яких федеративних доменів, із якими вони
взаємодіють. Workload API загортає пакети в `X509SvidResponse`
(`public svids`, `public bundles`, `new(...)`), `JwtSvidResponse`
(`public svids`, `new(...)`) та `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---


## Клієнт Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API працює як локальний агент, що слухає на сокеті
домену Unix (типово `unix:///tmp/spire-agent/public/api.sock` або
`unix:///run/spire/sockets/agent.sock`). Процеси підключаються й отримують
SVID + пакети довіри, які автоматично ротуються.

### Виявлення сокета {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Визначає шлях до сокета:

1. Змінна середовища `SPIFFE_ENDPOINT_SOCKET` (відкидає початковий префікс `"unix://"`; повертає `NoEndpointConfigured`, якщо встановлено `""` або `"unix://"`).
2. Інакше відступає до `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Клієнт {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // плюс непрозорий внутрішній стан сесії HTTP/2-over-UDS
};

implement WorkloadApiClient {
    /// Підключитися за допомогою змінної середовища або типового шляху сокета.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Підключитися до явного шляху UDS (тести / нестандартні розгортання).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Одноразове отримання X.509-SVID. Для застосунків, що враховують ротацію,
    /// використовуйте `x509_svid_stream`, який видає оновлення під час кожної ротації.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Потокове отримання оновлень X.509-SVID. Видає значення при кожній
    /// ротації та зміні пакета довіри. Враховує `token` для скасування.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Отримати підписаний JWT-SVID для заданих аудиторій. `subject`
    /// необов'язковий — якщо опущено, агент вибирає типову ідентичність
    /// для цього робочого навантаження.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Потокове отримання оновлень пакетів довіри JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Перевірити JWT-SVID для заданої аудиторії за допомогою власного пакета
    /// агента — зручно, коли ви не хочете керувати пакетами самостійно.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

І `X509SvidStream`, і `JwtBundlesStream` реалізують
[`Stream`](/uk/docs/stdlib/async#stream) та
[`AsyncIterator`](/uk/docs/stdlib/async#stream) — використовуйте або
`.poll_next(cx)`, або `for await item in stream { ... }`.

### Помилки {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET задано як "" / "unix://" або connect_to("")
    | ConnectFailed(UnixError)          // не вдалося підключитися до сокета
    | HandshakeFailed(Text)             // помилка рукостискання gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // некоректний SPIFFE ID у поверненому SVID
    | NoIdentityAvailable               // агент не має SVID для цього робочого навантаження
    | Cancelled                          // спрацював токен скасування
    | Closed;                            // клієнт уже закрито
```

### Швидкий приклад — одноразове отримання SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() автоматично визначає змінну середовища SPIFFE_ENDPOINT_SOCKET
    // або відступає до типового шляху.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Швидкий приклад — автоматична ротація {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Потік видає свіжі SVID щоразу, коли SPIRE виконує їхню ротацію.
    let mut stream = client.x509_svid_stream(&token);

    // Фонове завдання, яке перезавантажує конфігурацію TLS щоразу, коли
    // надходить новий SVID. Скасуйте `token`, щоб коректно завершити потік.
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

Поєднуйте цей потік ротації з реалізацією `TrustBundleProvider` для
`SpiffeAuthLayer` із [`core.net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe),
щоб вхідні запити перевірялися за постійно оновлюваними пакетами довіри JWT
та X.509.

---

## Патерни розгортання {#deployment-patterns}

### mTLS зі SPIFFE (міжсервісна взаємодія) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (ротація             X509Svid
       (bundle)         кожні 30 хв)        (bundle)
                                          
       A взаємодіє з B через TLS:
         рукостискання: A пред'являє свій X509Svid (клієнтський сертифікат)
                        B перевіряє за своїм пакетом довіри
                        A перевіряє сертифікат B за своїм пакетом довіри
         авторизація:   A звіряє SPIFFE ID у SAN сертифіката B
                        зі своїм списком дозволу; B робить те саме
```

### Bearer-токен JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE    │    │  API GW  │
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
           │                                     │ перевірка підпису за пакетом довіри
           │                                     │ перевірка відповідності sub у ACL
           │                                     │ перевірка наявності "gw" в aud
           │                                     │ продовження
```

---

## Міркування щодо безпеки {#security-considerations}

### Дисципліна доменів довіри {#trust-domain-discipline}

Робочі навантаження в межах одного домену довіри неявно довіряють виданим
SPIRE SVID одне одного. Федерація між доменами довіри вимагає обміну
*пакетами довіри* (bundles) — адміністратор домену довіри публікує свій
пакет; суміжні домени імпортують його, щоб довіряти його SVID.

Не змішуйте домени довіри необачно. Створення `spiffe://staging/` і
`spiffe://prod/` зі спільним пакетом довіри рівнозначне наданню
тестовим (staging) робочим навантаженням виробничої ідентичності.

### Ротація SVID {#svid-rotation}

Робоче навантаження, яке не підхоплює ротацію пакетів довіри, зазнає збою,
щойно термін дії його SVID спливе. Завжди підписуйтеся на потік — не
викликайте `fetch_*` один раз із вічним кешуванням.

### Захист закритого ключа {#private-key-protection}

`X509Svid.private_key` є чутливим. Ніколи:

- Не записуйте його до журналу.
- Не передавайте його за межі робочого навантаження.
- Не записуйте на диск без шифрування.

Доставлення SPIRE через локальний сокет домену Unix спроєктовано так, щоб
тримати ключ у пам'яті процесу; він ніколи не потрапляє на диск.

Стирайте байти секретного ключа перед їх вивільненням за допомогою
[`core.subtle.zeroize.secure_zero`](/uk/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Розсинхронізація годинників {#clock-skew}

Термін дії SVID задається в абсолютному часі. Робоче навантаження зі
значно зсунутим годинником або використовуватиме прострочений сертифікат
довше дозволеного (перемагає нападник), або відхилятиме дійсні SVID
(відмова в обслуговуванні самому собі). Запускайте NTP. Відмовляйтеся від
запуску при розбіжності годинника > 5 хв.

### Чого цей модуль не робить {#what-this-module-doesn-t-do}

- Він не запускає SPIRE. Вам потрібне розгортання SPIRE — сервер
  (що видає SVID), агент (локальний сокет, з яким спілкується цей модуль)
  і атестатори (механізм, яким агент перевіряє, який саме процес
  підключається).
- Він не керує розповсюдженням пакетів довіри. Пакети надходять від агента
  SPIRE (той самий Workload API), а федерацією пакетів керує серверний
  рівень.
- `core.security.spiffe` надає типи ідентичності, SVID, пакетів довіри та
  клієнта Workload API; криптографічна верифікація SVID для робочих навантажень
  HTTP та mTLS міститься у
  [`core.net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` і `validate_x509_svid` / `validate_x509_svid_at`)
  поверх `core.security.jwt` та `core.security.x509`.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/spiffe/id.vr` | Тип `SpiffeId` — розбір + валідація |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, пакети довіри, відповіді |
| `core/security/spiffe/workload_api.vr` | Клієнт SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Публічні повторні експорти |

## Пов'язані модулі {#related-modules}

- [`core.net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe) — проміжне ПЗ
  HTTP Weft (`SpiffeAuthLayer`) і криптографічні валідатори Кільця 5 на
  чистому Verum для JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) та
  X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — використовує `X509Svid` як
  сертифікат ідентичності + `X509BundleSet` як корені довіри.
- [`core.security.secrets`](/uk/docs/stdlib/security/secrets) — якщо вам
  крім ідентичності потрібен секрет (напр. пароль до БД), отримайте його
  зі сховища секретів.

## Посилання {#references}

- [Специфікація SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Специфікація SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Специфікація X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Специфікація JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Проєкт SPIRE](https://spiffe.io/docs/latest/spire-about/)
