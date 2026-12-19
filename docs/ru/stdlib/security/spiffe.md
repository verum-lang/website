---
sidebar_position: 10
title: "spiffe — идентификация рабочих нагрузок (SPIFFE / SPIRE)"
description: "Идентификация рабочих нагрузок SPIFFE — X.509-SVID, JWT-SVID, пакеты доверия и клиент Workload API SPIRE."
locale: "ru"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/ru/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — идентификация рабочих нагрузок {#core-security-spiffe-workload-identity}

:::caution{title="Клиент Workload API не имеет бэкенда в данной сборке"}

`core.security.spiffe.workload_api` обращается к SPIFFE Workload API через
интринсики среды выполнения, которые в этой сборке не реализованы —
`connect`, `fetch_jwt_svid`, `fetch_x509_svid` и родственные им функции
представляют собой по одному вызову `@intrinsic("verum.spiffe.…")`, а эти
ключи находятся в замороженном нереализованном наборе. Вызов останавливается
на этом месте с паникой, называющей ключ, ещё до открытия любого сокета.

Этот материал следует рассматривать как справочник, а не запускать: клиент
является асинхронным (`async`) и требует среды выполнения, поэтому здесь
оценивается форма тела каждого метода, а не протокол запуска. Форма паники
такая же, как измеренная на родственных семействах — см.
[`pq`](/ru/docs/stdlib/security/pq).

**Что работает сегодня:** типы SPIFFE ID и домена доверия, правила их
разбора и валидации, а также структуры SVID представляют собой обычный код
Verum и ведут себя так, как задокументировано.

Это примечание перестаёт быть актуальным в тот момент, когда будет
реализован какой-либо интринсик `verum.spiffe.*`.

:::


## Что такое SPIFFE и почему это важно? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE) — это
отраслевой стандартный ответ на обманчиво простой вопрос:
«какова идентичность этой рабочей нагрузки?»

В облачно-нативных развёртываниях старая модель — межсетевые экраны по
IP-адресам, долгоживущие сервисные учётные записи, взаимный TLS с ручными
сертификатами — ломается при масштабировании:

- Поды эфемерны; их IP-адреса постоянно меняются.
- Сервисные учётные записи Kubernetes могут выдаваться только в пределах одного кластера.
- Ручная ротация сертификатов подвержена ошибкам; сбои из-за истечения срока действия сертификатов широко известны (Microsoft Azure, Slack, GitHub, …).
- Мультикластерным и мультиоблачным паркам необходимо единое пространство имён идентичностей.

SPIFFE решает эту задачу с помощью четырёх компонентов:

1. **SPIFFE ID** — URI, единообразно именующий рабочую нагрузку во всей
   инфраструктуре: `spiffe://<trust-domain>/<path>`.
2. **SVID** — криптографические учётные данные, подтверждающие ID. Два
   варианта: X.509-SVID (сертификаты) и JWT-SVID (bearer-токены).
3. **Workload API** — локальный агент на сокете домена Unix
   (обычно [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   выдающий краткоживущие SVID и автоматически выполняющий их ротацию.
4. **Пакеты доверия (Trust bundles)** — открытые ключи, используемые для
   проверки SVID от удалённых рабочих нагрузок.

### Тройная гарантия {#the-three-part-promise}

1. **Краткоживущие учётные данные** — SVID обычно действительны 1 час и
   обновляются на отметке 30 минут. Потерянные ключи быстро обесцениваются.
2. **Отсутствие фоновых полномочий (zero ambient authority)** — процесс,
   которому нужна идентичность, должен подключиться к локальному сокету
   Workload API, доказав свою идентичность, подтверждённую ядром (UID,
   путь к исполняемому файлу, метаданные пода K8s). После этого агент
   выдаёт SVID.
3. **Кроссплатформенность** — идентичности объединяются в федерации между
   кластерами K8s, ВМ, bare-metal и serverless. Один протокол;
   `spiffe://prod/service` имеет устойчивый смысл независимо от того,
   работает ли рабочая нагрузка на AWS EKS, GKE, в ВМ или на стойке bare-metal.

## Интеграция в Verum {#verum-s-integration}

Три файла в `core/security/spiffe/`:

| Файл | Назначение |
|---|---|
| `id.vr` | Тип `SpiffeId` — разбор, валидация, форматирование URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, пакеты доверия — типизированные учётные данные + состояние верификатора |
| `workload_api.vr` | Клиент SPIRE Workload API — получает SVID и потоково принимает обновления ротации |

Плюс высокоуровневое промежуточное ПО Weft
([`net/weft/spiffe.vr`](/ru/docs/stdlib/net/weft/overview) — не в этом
поддереве), оборачивающее эти типы в слой HTTP-аутентификации.

---

## `SpiffeId` — идентификатор {#spiffeid-the-identity}

### Структура {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-подобное имя, например "prod.example.com"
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
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Методы доступа
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // true, если компонент пути пуст

    // Форматирование
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Запросы
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Правила валидации (по спецификации SPIFFE) {#validation-rules-from-the-spiffe-spec}

Домен доверия:

- 1–255 байт.
- Только `a-z`, `0-9`, `-`, `.`, `_`.
- Регистронезависим, но канонически приводится к нижнему регистру.
- Без начальных/конечных точек; без двух точек подряд.

Путь:

- Начинается с `/` (или пуст для идентификаторов только с доменом доверия).
- Каждый сегмент безопасен для URL: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`,
  sub-delims, `:`, `@`, `%`.
- Общая длина ≤ 2048 байт.

Некорректный ввод возвращает типизированную ошибку:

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

### Краткий пример {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — учётные данные {#svids-credentials}

Два варианта, каждый со своим типом *пакета доверия* (trust bundle).

### `X509Svid` — на основе сертификатов {#x509svid-certificate-based}

```verum
// svid.vr повторно использует типы сертификата и ключа из стека TLS,
// вместо того чтобы определять собственные варианты DER-блобов — один парсер, один аудит.
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID, привязанный в расширении URI SAN листового сертификата.
    id: SpiffeId,
    /// Сначала листовой сертификат, затем промежуточная цепочка.
    cert_chain: List<Certificate>,
    /// Закрытый ключ листового сертификата (обычно ECDSA-P256 или Ed25519).
    /// ЧУВСТВИТЕЛЬНЫЕ ДАННЫЕ — затирать при освобождении.
    private_key: PrivateKey,
    /// Поле NotAfter листового сертификата.
    expires_at: Instant,
};

implement X509Svid {
    pub fn new(id: SpiffeId, cert_chain: List<Certificate>,
               private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    pub fn id(&self) -> &SpiffeId;
    pub fn cert_chain(&self) -> &List<Certificate>;
    pub fn private_key(&self) -> &PrivateKey;
    pub fn expires_at(&self) -> Instant;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Сертификаты УЦ (CA), уполномоченные подписывать SVID узлов этого домена доверия.
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// По одной записи на домен доверия — федеративные развёртывания хранят много;
    /// развёртывания с одним доменом хранят ровно одну.
    bundles: List<X509Bundle>,
};
```

Сценарий использования — **взаимный TLS с идентичностью SPIFFE в SAN сертификата**.
Клиентский сертификат при рукопожатии TLS — это `X509Svid`; сервер проверяет
его по своему `X509BundleSet`. Идентичность узла = SPIFFE URI SAN в
проверенном сертификате.

### `JwtSvid` — на основе токенов {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Субъект SPIFFE ID (копия утверждения "sub" в JWT).
    id: SpiffeId,
    /// Список аудиторий — утверждение "aud" в JWT.
    audiences: List<Text>,
    /// Компактно сериализованный JWT ("header.payload.signature").
    token: Text,
    /// Разобранное утверждение "exp".
    expires_at: Instant,
    /// Разобранное утверждение "iat", если присутствует.
    issued_at: Maybe<Instant>,
    /// Остальные утверждения как непрозрачный JSON без разбора.
    extra_claims: Text,
};

implement JwtSvid {
    pub fn id(&self) -> &SpiffeId;
    pub fn token(&self) -> &Text;
    pub fn audiences(&self) -> &List<Text>;
    pub fn expires_at(&self) -> Instant;
    pub fn issued_at(&self) -> &Maybe<Instant>;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON в формате JWKS с доверенными ключами подписи (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

Сценарий использования — **HTTP `Authorization: Bearer ...` для аутентификации
между сервисами**, когда mTLS неудобен (прокси удаляет клиентские сертификаты,
браузерный клиент и т. д.). JWT несёт SPIFFE ID в утверждении `sub`.

### Наборы пакетов доверия {#bundle-sets}

`X509BundleSet` и `JwtBundleSet` хранят по одному пакету доверия на каждый
домен доверия — рабочим нагрузкам обычно нужно проверять узлы как из
собственного домена доверия, ТАК И из любых федеративных доменов, с которыми
они взаимодействуют.

---

## Клиент Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

Workload API SPIRE работает как локальный агент, слушающий сокет домена Unix
(по умолчанию `unix:/tmp/spire-agent/public/api.sock` или
`unix:/run/spire/sockets/agent.sock`). Процессы подключаются и получают
SVID + пакеты доверия с автоматической ротацией.

### Обнаружение сокета {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Определяет путь к сокету в соответствии со спецификацией SPIFFE:

1. Переменная окружения `SPIFFE_ENDPOINT_SOCKET` (наивысший приоритет).
2. Путь ОС по умолчанию (`/tmp/spire-agent/public/api.sock`).
3. Ошибка, если не задано ни то, ни другое.

### Клиент {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// Подключиться с использованием пути из переменной окружения или пути по умолчанию.
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Подключиться к явно указанному пути UDS (тесты / нестандартные развёртывания).
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// Однократное получение X.509-SVID. Для приложений с поддержкой ротации используйте
    /// `x509_svid_stream`, который выдаёт обновления при каждой ротации.
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Потоковые обновления X.509-SVID. Выдаёт элемент при каждой ротации и
    /// изменении пакета доверия. Учитывает `token` для отмены.
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Получить подписанный JWT-SVID для указанных аудиторий. Параметр `subject`
    /// необязателен — если опущен, агент выбирает идентичность по умолчанию
    /// для этой рабочей нагрузки.
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Потоково получать обновления пакетов доверия JWT.
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Проверить JWT-SVID для указанной аудитории с помощью собственного
    /// пакета агента — удобно, если вы не хотите управлять пакетами самостоятельно.
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` и `JwtBundlesStream` оба реализуют
[`Stream`](/ru/docs/stdlib/async#stream) и
[`AsyncIterator`](/ru/docs/stdlib/async#stream) — используйте либо
`.poll_next(cx)`, либо `for await item in stream { ... }`.

### Ошибки {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET не задана/пуста + нет пути по умолчанию
    | ConnectFailed(UnixError)          // не удалось подключиться к сокету
    | HandshakeFailed(Text)             // рукопожатие gRPC / ошибка TLS
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // некорректный SPIFFE ID в возвращённом SVID
    | NoIdentityAvailable               // у агента нет SVID для этой рабочей нагрузки
    | Cancelled                          // сработал токен отмены
    | Closed;                            // клиент уже закрыт
```

### Краткий пример — однократное получение SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() автоматически разрешает переменную окружения SPIFFE_ENDPOINT_SOCKET
    // или откатывается к пути по умолчанию.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### Краткий пример — автоматическая ротация {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // Поток выдаёт свежие SVID каждый раз, когда SPIRE выполняет их ротацию.
    let mut stream = client.x509_svid_stream(&token);

    // Фоновая задача, перезагружающая конфигурацию TLS при каждом новом SVID.
    // Отмените `token`, чтобы корректно завершить поток.
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // Ваше приложение продолжает работу...
}
```

Этот паттерн лежит в основе `SpiffeAuthLayer` и `SpiffeClientTransport` из
[`net/weft/spiffe.vr`](/ru/docs/stdlib/net/weft/overview) — они управляют
потоком SVID в фоне и передают свежие учётные данные стеку TLS.

---

## Паттерны развёртывания {#deployment-patterns}

### mTLS со SPIFFE (взаимодействие сервисов) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Сервис A  │   │ Агент      │   │ Сервис B  │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (ротация             X509Svid
       (пакет)         каждые 30 мин)       (пакет)
                                          
       A общается по TLS с B:
         рукопожатие:  A предъявляет свой X509Svid (клиентский серт.)
                       B проверяет его по своему пакету доверия
                       A проверяет серт. B по своему пакету доверия
         авторизация:  A сверяет SPIFFE ID в SAN серт. B
                       со своим списком разрешений; B делает то же самое
```

### Bearer-токен JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Сервис A  │      │   SPIRE    │    │  API GW  │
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
           │                                     │ проверить подпись по пакету
           │                                     │ проверить sub по ACL
           │                                     │ проверить, что aud содержит "gw"
           │                                     │ продолжить
```

---

## Вопросы безопасности {#security-considerations}

### Дисциплина доменов доверия {#trust-domain-discipline}

Рабочие нагрузки внутри одного домена доверия неявно доверяют выданным SPIRE
SVID друг друга. Федерация между доменами доверия требует обмена *пакетами
доверия* — администратор домена доверия публикует свой пакет, а участники
импортируют его, чтобы доверять чужим SVID.

Не смешивайте домены доверия небрежно. Создание `spiffe://staging/` и
`spiffe://prod/` с общим пакетом доверия эквивалентно выдаче рабочим
нагрузкам staging-среды производственной идентичности.

### Ротация SVID {#svid-rotation}

Рабочая нагрузка, которая не подхватывает ротацию пакета доверия, выйдет из
строя при истечении срока действия своего SVID. Всегда подписывайтесь на
поток — не ограничивайтесь однократным `fetch_*` с вечным кэшированием.

### Защита закрытого ключа {#private-key-protection}

`X509Svid.private_key` является чувствительным ресурсом. Никогда:

- Не записывайте его в журналы.
- Не передавайте его за пределы рабочей нагрузки.
- Не сохраняйте его на диск без шифрования.

Доставка SPIRE через локальный сокет домена Unix спроектирована так, чтобы
удерживать ключ в памяти процесса; он никогда не касается диска.

Затирайте память при освобождении с помощью [`zeroise`](/ru/docs/stdlib/subtle)
(запланировано на P1).

### Расхождение часов {#clock-skew}

Срок действия SVID задаётся по абсолютному времени. Рабочая нагрузка с
сильно сбитыми часами будет либо передерживать просроченный сертификат
(выигрывает злоумышленник), либо отклонять действительные SVID (отказ в
обслуживании самой себе). Запускайте NTP. Отказывайтесь запускаться при
расхождении часов более 5 минут.

### Чего этот модуль не делает {#what-this-module-doesn-t-do}

- Он не запускает SPIRE. Вам необходимо развёртывание SPIRE — сервер
  (выдающий SVID), агент (локальный сокет, с которым общается этот модуль)
  и аттестаторы (механизм, с помощью которого агент проверяет, какой именно
  процесс подключается).
- Он не управляет распространением пакетов доверия. Пакеты приходят от
  агента SPIRE (через тот же Workload API), а федерация пакетов обрабатывается
  на уровне сервера.
- Он не заменяет стандартную проверку TLS-сертификатов в вышестоящем коде —
  используйте его как источник материала для `TlsConfig`, а не как отдельный
  верификатор.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/spiffe/id.vr` | Тип `SpiffeId` — разбор + валидация |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, пакеты доверия, ответы |
| `core/security/spiffe/workload_api.vr` | Клиент SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Публичные реэкспорты |

## Связанные модули {#related-modules}

- [`net.weft.spiffe`](/ru/docs/stdlib/net/weft/spiffe) — промежуточное ПО HTTP,
  оборачивающее эти типы для по-запросной SPIFFE-аутентификации.
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — потребляет `X509Svid` как
  сертификат идентичности и `X509BundleSet` как корни доверия.
- [`core.security.secrets`](/ru/docs/stdlib/security/secrets) — если кроме
  идентичности вам нужен секрет (например, пароль БД), получайте его из
  хранилища секретов.

## Ссылки {#references}

- [Спецификация SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Спецификация SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Спецификация X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Спецификация JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Проект SPIRE](https://spiffe.io/docs/latest/spire-about/)
