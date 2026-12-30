---
sidebar_position: 10
title: "spiffe — идентификация рабочих нагрузок (SPIFFE / SPIRE)"
description: "Идентификация рабочих нагрузок SPIFFE — X.509-SVID, JWT-SVID, наборы доверия и клиент SPIRE Workload API."
status: partial
status_detail: "spiffe.id и spiffe.svid находятся в Кольце 5 (domain) и проходят в интерпретаторе (core-tests/security/spiffe/{id, svid}); spiffe.workload_api находится в Кольце 5.5 (integration-client) с покрытием констант сокета и WorkloadApiError в core-tests/security/spiffe/workload_api, тогда как живые UDS RPC-вызовы агента SPIRE требуют работающего сокета агента."
locale: "ru"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/ru/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — идентификация рабочих нагрузок {#core-security-spiffe-workload-identity}

**Кольцо 5 (`id`, `svid`) / Кольцо 5.5 (`workload_api`) — URI SPIFFE, X.509/JWT SVID и клиент SPIRE Workload API на чистом Verum**

:::note{title="Реализация транспорта и тестовое покрытие"}

`core.security.spiffe.workload_api` реализует SPIFFE Workload API
непосредственно на чистом Verum в виде gRPC поверх HTTP/2 через сокет домена Unix
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` и
`core.security.x509`).

Разбор и валидация SPIFFE ID, типы SVID и пакетов доверия, а также константы
сокета и таксономия ошибок Workload API проверяются в
`core-tests/security/spiffe/{id, svid, workload_api}` (проходят в
интерпретаторе). Сквозные вызовы Workload API требуют работающего сокета
агента SPIRE и асинхронного выполнения в среде выполнения, а также отдельной
интеграционной валидации.

:::


## Быстрый старт {#quick-start}

Выполните разбор и валидацию URI рабочей нагрузки SPIFFE без запущенного агента SPIRE:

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

## Что такое SPIFFE и почему это важно? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE) — это отраслевой
стандарт ответа на обманчиво простой вопрос: «какова идентичность этой рабочей
нагрузки?»

В облачно-нативных развёртываниях старая модель — межсетевые экраны по IP-адресам,
долгоживущие сервисные учётные записи, mTLS с ручными сертификатами — рушится
при масштабировании:

- Поды эфемерны; их IP-адреса постоянно меняются.
- Сервисные учётные записи Kubernetes можно выдавать только в пределах одного
  кластера.
- Ручная ротация сертификатов чревата ошибками; сбои из-за истечения срока
  сертификатов широко известны (Microsoft Azure, Slack, GitHub, …).
- Мультикластерным и мультиоблачным паркам сервисов нужно единое пространство имён
  идентичностей.

SPIFFE решает эту задачу с помощью:

1. **SPIFFE ID** — URI, единообразно именующего рабочую нагрузку во всей
   инфраструктуре: `spiffe://<trust-domain>/<path>`.
2. **SVID** — криптографических учётных данных, удостоверяющих идентификатор. Два
   варианта: X.509-SVID (сертификаты) и JWT-SVID (токены-предъявители).
3. **Workload API** — локального агента на сокете домена Unix
   (обычно [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   который выдаёт короткоживущие SVID и автоматически выполняет их ротацию.
4. **Наборов доверия (Trust bundles)** — открытых ключей, используемых для проверки
   SVID от соседних рабочих нагрузок.

### Тройная гарантия {#the-three-part-promise}

1. **Короткоживущие учётные данные** — SVID обычно действительны 1 час и
   обновляются на 30-й минуте. Потерянные ключи быстро обесцениваются.
2. **Нулевые неявные полномочия (Zero ambient authority)** — процесс, которому нужна
   идентичность, должен подключиться к локальному сокету Workload API, подтвердив
   свою удостоверенную ядром идентичность (UID, путь к исполняемому файлу, метаданные
   пода K8s). После этого агент выдаёт SVID.
3. **Кроссплатформенность** — идентичности объединяются в федерации между кластерами
   K8s, виртуальными машинами, «голым железом» и serverless. Единый протокол;
   `spiffe://prod/service` имеет стабильный смысл независимо от того, работает ли
   рабочая нагрузка на AWS EKS, GKE, ВМ или стойке bare-metal.

## Интеграция в Verum {#verum-s-integration}

Три файла в `core/security/spiffe/`:

| Файл | Назначение |
|---|---|
| `id.vr` | тип `SpiffeId` — разбор, валидация, форматирование URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, наборы доверия — типизированные учётные данные + состояние верификатора |
| `workload_api.vr` | клиент SPIRE Workload API — запрашивает SVID, передаёт потоком обновления ротации |

Плюс высокоуровневое промежуточное ПО Weft
([`core.net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe) — не в этом
поддереве), которое оборачивает эти типы в `SpiffeAuthLayer<P>` и предоставляет
криптографические валидаторы на чистом Verum Кольца 5 как для JWT-SVID
(`validate_jwt_svid` / `validate_jwt_svid_at`), так и для X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — идентификатор {#spiffeid-the-identity}

### Структура {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // похож на DNS, например "prod.example.com"
    path: Text,                // компонент пути, например "/ns/team/sa/billing"
};
```

URI SPIFFE ID выглядит так:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
          домен доверия             путь
```

### API {#api}

```verum
implement SpiffeId {
    // Конструирование
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Методы доступа
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true т. и т. т., когда нет компонента пути

    // Преобразование в строку
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Запросы
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Правила валидации (по спецификации SPIFFE) {#validation-rules-from-the-spiffe-spec}

Домен доверия (trust domain):

- 1–255 байтов.
- Только строчные `a-z`, `0-9`, `-`, `.`, `_` (прописные буквы отклоняются с ошибкой `InvalidCharacters`; регистронезависимо сопоставляется только префикс схемы `spiffe://`).

Путь:

- Начинается с `/` (или пустой для идентификаторов только с доменом доверия).
- Символы, допускаемые `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (sub-delims из RFC 3986 не принимаются).
- Общая длина URI ≤ 2048 байтов.

Недопустимые входные данные возвращают типизированную ошибку (`SpiffeId.parse` сообщает о неверной схеме как `MissingScheme`; вариант `InvalidScheme` зарезервирован в перечислении):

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

### Быстрый пример {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — учётные данные {#svids-credentials}

Два варианта, каждый со своим типом *набора доверия* (trust bundle).

### `X509Svid` — на основе сертификатов {#x509svid-certificate-based}

```verum
// svid.vr переиспользует типы сертификатов и ключей стека X.509 вместо
// определения собственных DER-блоков — один парсер, один аудит.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID, привязанный в URI SAN листового сертификата.
    id: SpiffeId,
    /// Сначала листовой сертификат, затем промежуточная цепочка.
    cert_chain: List<Certificate>,
    /// Закрытый ключ для листового сертификата (обычно ECDSA-P256 или Ed25519).
    /// КОНФИДЕНЦИАЛЬНО — очищайте перед освобождением.
    private_key: PrivateKey,
    /// Поле NotAfter листового сертификата.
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
    /// Сертификаты УЦ (CA), уполномоченные подписывать SVID узлов для этого домена доверия.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// По одной записи на домен доверия — федеративные развёртывания хранят много;
    /// однодоменные развёртывания хранят ровно одну.
    bundles: List<X509Bundle>,
};
```

Сценарий использования — **взаимный TLS с идентичностью SPIFFE в SAN сертификата**.
Клиентский сертификат рукопожатия TLS — это `X509Svid`; сервер проверяет его по
своему `X509BundleSet`. Идентичность узла = URI SPIFFE в SAN проверенного сертификата.

#### Вспомогательные методы X.509-сертификатов для проверки SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` в `core.security.x509.certificate` (реэкспортируется из
`core.security.x509`) предоставляет два высокоуровневых метода доступа,
используемых при валидации SPIFFE X.509-SVID наряду с `is_ca()` и проверкой
пути по RFC 5280 §6.1:

| Метод | Сигнатура | Семантика |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Возвращает `true`, если расширение `extendedKeyUsage` отсутствует (разрешающий режим) либо включает `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Возвращает все альтернативные имена субъекта `uniformResourceIdentifier` (`GeneralName.Uri`) согласно RFC 5280 §4.2.1.6. Листовые сертификаты SPIFFE X.509-SVID обязаны нести ровно один URI SAN с корректным `SpiffeId`. |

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

Полную проверку по набору доверия — сочетающую `allows_client_auth()`,
`uri_sans()`, привязку к домену доверия и `build_paths` / `validate_path` по
RFC 5280 §6.1 — см. в [`core.net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — на основе токенов {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Субъект SPIFFE ID (копия утверждения JWT "sub").
    id: SpiffeId,
    /// Список аудиторий — утверждение JWT "aud".
    audiences: List<Text>,
    /// Компактно сериализованный JWT ("header.payload.signature").
    token: Text,
    /// Разобранное утверждение "exp".
    expires_at: Instant,
    /// Разобранное утверждение "iat", если присутствует.
    issued_at: Maybe<Instant>,
    /// Остальные утверждения как непрозрачный JSON без обработки.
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
    /// JSON в формате JWKS с доверенными ключами подписи (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Сценарий использования — **HTTP `Authorization: Bearer ...` для межсервисной
аутентификации**, когда mTLS неудобен (прокси удаляет клиентские сертификаты,
браузерный клиент и т. д.). JWT несёт SPIFFE ID в своём утверждении `sub`.

### Наборы доверия и ответы {#bundle-sets}

`X509BundleSet` и `JwtBundleSet` хранят по набору доверия на домен доверия
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — рабочим
нагрузкам обычно нужно проверять узлы как из своего собственного домена
доверия, ТАК И из любых федеративных доменов, с которыми они взаимодействуют.
Workload API оборачивает пакеты в `X509SvidResponse` (`public svids`,
`public bundles`, `new(...)`), `JwtSvidResponse` (`public svids`, `new(...)`)
и `JwtBundlesResponse` (`public bundles`, `new(...)`).

---

## Клиент Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API работает как локальный агент, слушающий сокет домена Unix
(по умолчанию `unix:///tmp/spire-agent/public/api.sock` или
`unix:///run/spire/sockets/agent.sock`). Процессы подключаются и получают
SVID + наборы доверия, которые автоматически обновляются.

### Обнаружение сокета {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Определяет путь к сокету:

1. Переменная окружения `SPIFFE_ENDPOINT_SOCKET` (удаляет ведущий префикс `"unix://"`; возвращает `NoEndpointConfigured`, если задано `""` или `"unix://"`).
2. Иначе откатывается к `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Клиент {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // плюс непрозрачное внутреннее состояние сессии HTTP/2 поверх UDS
};

implement WorkloadApiClient {
    /// Подключиться с помощью переменной окружения / пути к сокету по умолчанию.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Подключиться к явно указанному пути UDS (для тестов / нестандартных развёртываний).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Однократный запрос X.509-SVID. Для приложений с поддержкой ротации используйте
    /// `x509_svid_stream`, который выдаёт обновления при каждой ротации.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Потоковые обновления X.509-SVID. Выдаёт события при каждой ротации и
    /// изменении набора доверия. Учитывает `token` для отмены.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Запросить подписанный JWT-SVID для указанных аудиторий. `subject`
    /// необязателен — если он не задан, агент выбирает идентичность по умолчанию
    /// для этой рабочей нагрузки.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Поток обновлений наборов доверия JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Провалидировать JWT-SVID для указанной аудитории с помощью собственного
    /// набора агента — удобно, если не хотите управлять наборами самостоятельно.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

И `X509SvidStream`, и `JwtBundlesStream` реализуют
[`Stream`](/ru/docs/stdlib/async#stream) и
[`AsyncIterator`](/ru/docs/stdlib/async#stream) — используйте либо
`.poll_next(cx)`, либо `for await item in stream { ... }`.

### Ошибки {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET задана как "" / "unix://" или connect_to("")
    | ConnectFailed(UnixError)          // сбой подключения к сокету
    | HandshakeFailed(Text)             // ошибка рукопожатия gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // некорректный SPIFFE ID в возвращённом SVID
    | NoIdentityAvailable               // у агента нет SVID для этой рабочей нагрузки
    | Cancelled                          // сработал токен отмены
    | Closed;                            // клиент уже закрыт
```

### Быстрый пример — однократное получение SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() автоматически определяет переменную окружения SPIFFE_ENDPOINT_SOCKET
    // или откатывается к пути по умолчанию.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Быстрый пример — автоматическая ротация {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Поток выдаёт свежие SVID каждый раз, когда SPIRE выполняет их ротацию.
    let mut stream = client.x509_svid_stream(&token);

    // Фоновая задача, перезагружающая конфигурацию TLS при поступлении нового SVID.
    // Отмените `token`, чтобы корректно остановить поток.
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

Сочетайте этот поток ротации с реализацией `TrustBundleProvider` для
`SpiffeAuthLayer` из [`core.net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe),
чтобы входящие запросы проверялись по непрерывно обновляемым наборам доверия
JWT и X.509.

---

## Схемы развёртывания {#deployment-patterns}

### mTLS со SPIFFE (сервис-сервис) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Сервис A  │   │   Агент    │   │ Сервис B  │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (ротация             X509Svid
       (bundle)        каждые 30 мин)       (bundle)
                                          
       A общается с B по TLS:
         рукопожатие: A предъявляет свой X509Svid (клиентский сертификат)
                      B проверяет его по своему набору доверия
                      A проверяет сертификат B по своему набору доверия
         авторизация: A проверяет SPIFFE ID в SAN сертификата B
                      по списку разрешённых; B делает то же самое
```

### Токен-предъявитель JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Сервис A  │      │   Агент    │    │  API GW  │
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
           │                                     │ проверить подпись по набору доверия
           │                                     │ проверить соответствие sub ACL
           │                                     │ проверить наличие "gw" в aud
           │                                     │ продолжить
```

---

## Вопросы безопасности {#security-considerations}

### Дисциплина доменов доверия {#trust-domain-discipline}

Рабочие нагрузки внутри одного домена доверия неявно доверяют выданным SPIRE
SVID друг друга. Федерация между доменами доверия требует обмена *наборами
доверия* (bundles) — администратор домена доверия публикует свой набор; узлы
импортируют его, чтобы доверять его SVID.

Не смешивайте домены доверия небрежно. Создание `spiffe://staging/` и
`spiffe://prod/` с общим набором доверия эквивалентно выдаче тестовым рабочим
нагрузкам (staging) промышленной идентичности (production).

### Ротация SVID {#svid-rotation}

Рабочая нагрузка, которая не подхватывает ротацию наборов доверия, откажет в работе,
когда истечёт срок действия её SVID. Всегда подписывайтесь на поток — не ограничивайтесь
однократным вызовом `fetch_*` с вечным кэшированием.

### Защита закрытого ключа {#private-key-protection}

Поле `X509Svid.private_key` конфиденциально. Никогда:

- Не записывайте его в журнал.
- Не передавайте его за пределы рабочей нагрузки.
- Не сохраняйте на диск без шифрования.

Доставка через SPIRE по локальному сокету домена Unix спроектирована так, чтобы
ключ оставался в памяти процесса; он никогда не касается диска.

Очищайте байты секретного ключа перед освобождением с помощью
[`core.subtle.zeroize.secure_zero`](/ru/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Расхождение часов {#clock-skew}

Срок действия SVID — это абсолютное время. Рабочая нагрузка с сильно сдвинутыми
часами либо будет продолжать использовать просроченный сертификат (выигрывает
злоумышленник), либо отклонит действительные SVID (отказ в обслуживании самой
себе). Используйте NTP. Запрещайте запуск при расхождении часов > 5 мин.

### Чего этот модуль не делает {#what-this-module-doesn-t-do}

- Он не запускает SPIRE. Вам необходимо развёртывание SPIRE — сервер (выдающий SVID),
  агент (локальный сокет, с которым общается этот модуль) и аттестаторы (механизм,
  с помощью которого агент проверяет, какой процесс подключается).
- Он не управляет распространением наборов доверия. Наборы поступают от агента SPIRE
  (через тот же Workload API), а федерация наборов настраивается на уровне сервера.
- `core.security.spiffe` предоставляет типы идентификатора, SVID, набора
  доверия и клиента Workload API; криптографическая проверка SVID для нагрузок
  HTTP и mTLS реализована в
  [`core.net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` и `validate_x509_svid` / `validate_x509_svid_at`)
  поверх `core.security.jwt` и `core.security.x509`.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/spiffe/id.vr` | тип `SpiffeId` — разбор + валидация |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, наборы доверия, ответы |
| `core/security/spiffe/workload_api.vr` | клиент SPIRE Workload API |
| `core/security/spiffe/mod.vr` | публичные реэкспорты |

## Связанные модули {#related-modules}

- [`core.net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe) — промежуточное ПО
  HTTP для Weft (`SpiffeAuthLayer`) и криптографические валидаторы Кольца 5 на
  чистом Verum для JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) и
  X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — потребляет `X509Svid` как
  сертификат идентичности + `X509BundleSet` как корневые сертификаты доверия.
- [`core.security.secrets`](/ru/docs/stdlib/security/secrets) — если помимо
  идентичности вам нужен секрет (например, пароль БД), получите его из хранилища
  секретов.

## Ссылки {#references}

- [Спецификация SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Спецификация SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Спецификация X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Спецификация JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Проект SPIRE](https://spiffe.io/docs/latest/spire-about/)
