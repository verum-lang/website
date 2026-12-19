---
sidebar_position: 10
title: "spiffe — ідентичність робочого навантаження (SPIFFE / SPIRE)"
description: "Ідентичність робочого навантаження SPIFFE — X.509-SVID, JWT-SVID, набори довіри та клієнт SPIRE Workload API."
locale: "uk"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/uk/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — ідентичність робочого навантаження {#core-security-spiffe-workload-identity}

:::caution{title="Клієнт Workload API не має бекенда в цій збірці"}

`core.security.spiffe.workload_api` звертається до SPIFFE Workload API
через інтринсики часу виконання, які ця збірка не реалізує —
`connect`, `fetch_jwt_svid`, `fetch_x509_svid` та їхні сусіди є
окремими викликами `@intrinsic("verum.spiffe.…")`, і ці ключі перебувають у
замороженому наборі нереалізованих. Виклик зупиняється там із панікою, що називає
ключ, ще до відкриття будь-якого сокета.

Швидше читайте, ніж запускайте: клієнт є асинхронним (`async`) і потребує середовища виконання,
тож тут зафіксовано форму тіла кожного методу, а не протокол виконання.
Форма паніки — та сама, що зафіксована на споріднених сімействах — див.
[`pq`](/uk/docs/stdlib/security/pq).

**Що працює вже сьогодні:** типи SPIFFE ID і домену довіри, їхні
правила розбору й валідації та структури SVID є звичайним кодом Verum і
поводяться так, як задокументовано.

Це застереження перестане бути чинним у ту мить, коли буде реалізовано інтринсик `verum.spiffe.*`.

:::


## Що таке SPIFFE і чому це важливо? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE) —
це галузевий стандарт відповіді на оманливо просте запитання:
«яку ідентичність має це робоче навантаження?»

У хмарно-нативних розгортаннях стара модель — брандмауери за IP-адресами,
довгоживучі сервісні облікові записи, взаємний TLS із сертифікатами —
ламається при масштабуванні:

- Поди ефемерні; їхні IP-адреси постійно змінюються.
- Сервісні облікові записи Kubernetes можуть отримувати область дії лише в межах кластера.
- Ручна ротація сертифікатів схильна до помилок; збої через прострочення сертифікатів
  добре відомі (Microsoft Azure, Slack, GitHub, …).
- Багатокластерні, багатохмарні флоти потребують єдиного простору імен ідентичностей.

SPIFFE вирішує це за допомогою:

1. **SPIFFE ID** — URI, що уніфіковано іменує робоче навантаження в усій
   інфраструктурі: `spiffe://<trust-domain>/<path>`.
2. **SVID** — криптографічних облікових даних, що засвідчують ID. Два
   різновиди: X.509-SVID (сертифікати) та JWT-SVID (токени пред'явника).
3. **Workload API** — локального агента на Unix-доменному сокеті
   (зазвичай [SPIRE](https://spiffe.io/docs/latest/spire-about/)),
   який видає короткоживучі SVID та автоматично виконує їх ротацію.
4. **Наборів довіри (Trust bundles)** — публічних ключів, що використовуються для перевірки SVID
   від суміжних робочих навантажень.

### Потрійна обіцянка {#the-three-part-promise}

1. **Короткоживучі облікові дані** — SVID зазвичай дійсні протягом 1 години,
   а їхня ротація відбувається на позначці 30 хвилин. Втрачені ключі швидко втрачають цінність.
2. **Нульові фонові повноваження (Zero ambient authority)** — процес, який хоче отримати ідентичність,
   має підключитися до локального сокета Workload API, довівши свою
   ідентичність, засвідчену ядром (UID, шлях до виконуваного файлу, метадані
   пода K8s). Після цього агент видає SVID.
3. **Кросплатформність** — ідентичності об'єднуються у федерації між кластерами K8s,
   віртуальними машинами, серверами bare-metal та serverless. Один протокол; `spiffe://prod/service`
   має стале значення незалежно від того, де працює навантаження — на
   AWS EKS, GKE, віртуальній машині чи у стійці bare-metal.

## Інтеграція у Verum {#verum-s-integration}

Три файли в `core/security/spiffe/`:

| Файл | Роль |
|---|---|
| `id.vr` | Тип `SpiffeId` — розбір, валідація, формування URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, набори довіри — типізовані облікові дані + стан верифікатора |
| `workload_api.vr` | Клієнт SPIRE Workload API — отримує SVID, транслює оновлення ротації |

Плюс високорівневе проміжне ПЗ Weft
([`net/weft/spiffe.vr`](/uk/docs/stdlib/net/weft/overview) — не входить до цього
піддерева), яке обгортає їх у шар HTTP-автентифікації.

---

## `SpiffeId` — ідентичність {#spiffeid-the-identity}

### Структура {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // подібний до DNS, напр. "prod.example.com"
    path: Text,                 // компонент шляху, напр. "/ns/team/sa/billing"
};
```

URI SPIFFE ID має вигляд:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
          домен довіри              шлях
```

### API {#api}

```verum
implement SpiffeId {
    // Конструювання
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Методи доступу
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // true тоді й лише тоді, коли немає компонента шляху

    // Формування тексту
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Запити
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Правила валідації (зі специфікації SPIFFE) {#validation-rules-from-the-spiffe-spec}

Домен довіри:

- 1–255 байтів.
- Лише `a-z`, `0-9`, `-`, `.`, `_`.
- Нечутливий до регістру, але канонічно в нижньому регістрі.
- Без початкових / кінцевих крапок; без двох крапок поспіль.

Шлях:

- Починається з `/` (або порожній для ID, що містять лише домен довіри).
- Кожен сегмент безпечний для URL: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`,
  sub-delims, `:`, `@`, `%`.
- Загальна довжина ≤ 2048 байтів.

Некоректні вхідні дані повертають типізовану помилку:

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

### Короткий приклад {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — облікові дані {#svids-credentials}

Два різновиди, кожен із відповідним типом *набору довіри* (*trust bundle*).

### `X509Svid` — на основі сертифікатів {#x509svid-certificate-based}

```verum
// svid.vr повторно використовує типи сертифікатів і ключів стека TLS,
// а не визначає власні варіанти DER-блоків — один парсер, один аудит.
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID, прив'язаний у URI SAN кінцевого сертифіката.
    id: SpiffeId,
    /// Кінцевий сертифікат першим, далі проміжний ланцюжок.
    cert_chain: List<Certificate>,
    /// Приватний ключ для кінцевого сертифіката (зазвичай ECDSA-P256 або Ed25519).
    /// ЧУТЛИВІ ДАНІ — очищувати при знищенні.
    private_key: PrivateKey,
    /// NotAfter кінцевого сертифіката.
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
    /// Сертифікати ЦСК (CA), уповноважені підписувати SVID суміжних вузлів для цього домену довіри.
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// По одному запису на домен довіри — федеративні розгортання зберігають багато;
    /// розгортання з одним доменом зберігають рівно один.
    bundles: List<X509Bundle>,
};
```

Сценарій використання — **взаємний TLS із SPIFFE-ідентичністю в SAN сертифіката**.
Клієнтським сертифікатом TLS-рукостискання виступає `X509Svid`; сервер
перевіряє його за своїм `X509BundleSet`. Ідентичність суміжного вузла = SPIFFE
URI SAN у перевіреному сертифікаті.

### `JwtSvid` — на основі токенів {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID суб'єкта (копія поля "sub" у JWT).
    id: SpiffeId,
    /// Список аудиторій — поле "aud" у JWT.
    audiences: List<Text>,
    /// Компактно серіалізований JWT ("header.payload.signature").
    token: Text,
    /// Розібране поле "exp".
    expires_at: Instant,
    /// Розібране поле "iat", якщо наявне.
    issued_at: Maybe<Instant>,
    /// Решта тверджень (claims) як непрозорий прохідний JSON.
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
    /// JSON у форматі JWKS із довіреними ключами підпису (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

Сценарій використання — **HTTP `Authorization: Bearer ...` для міжсервісної
автентифікації**, де mTLS незручний (проксі вирізає клієнтські сертифікати,
браузерний клієнт тощо). JWT містить SPIFFE ID у своєму полі
`sub`.

### Набори пакетів довіри {#bundle-sets}

`X509BundleSet` та `JwtBundleSet` зберігають по одному пакету довіри на кожен домен довіри
— робочим навантаженням зазвичай потрібно перевіряти вузли як із власного домену
довіри, ТАК І з будь-яких федеративних доменів, із якими вони взаємодіють.

---

## Клієнт Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API працює як локальний агент, що прослуховує Unix-доменний
сокет (за замовчуванням `unix:/tmp/spire-agent/public/api.sock` або
`unix:/run/spire/sockets/agent.sock`). Процеси підключаються й отримують
SVID + набори довіри, що автоматично оновлюються через ротацію.

### Виявлення сокета {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Визначає шлях до сокета згідно зі специфікацією SPIFFE:

1. Змінна середовища `SPIFFE_ENDPOINT_SOCKET` (найвищий пріоритет).
2. Типовий шлях ОС (`/tmp/spire-agent/public/api.sock`).
3. Помилка, якщо немає жодного.

### Клієнт {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// Підключитися за шляхом сокета зі змінної середовища / за замовчуванням.
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Підключитися до явного шляху UDS (тести / нестандартні розгортання).
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// Одноразове отримання X.509-SVID. Для застосунків із підтримкою ротації
    /// використовуйте `x509_svid_stream`, який видає оновлення при кожній ротації.
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Потокові оновлення X.509-SVID. Видає значення при кожній ротації та
    /// зміні набору довіри. Враховуйте `token` для скасування.
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Отримати підписаний JWT-SVID для заданих аудиторій. `subject`
    /// необов'язковий — якщо його не передано, агент обирає типову
    /// ідентичність для цього робочого навантаження.
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Потокові оновлення наборів довіри JWT.
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Перевірити JWT-SVID для заданої аудиторії за допомогою
    /// власного набору довіри агента — зручно, коли ви не хочете
    /// керувати наборами довіри самостійно.
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` та `JwtBundlesStream` обидва реалізують
[`Stream`](/uk/docs/stdlib/async#stream) та
[`AsyncIterator`](/uk/docs/stdlib/async#stream) — використовуйте або
`.poll_next(cx)`, або `for await item in stream { ... }`.

### Помилки {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET не задано/порожній + немає типового
    | ConnectFailed(UnixError)          // не вдалося підключитися до сокета
    | HandshakeFailed(Text)             // помилка рукостискання gRPC / TLS
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // некоректний SPIFFE ID у повернутому SVID
    | NoIdentityAvailable               // агент не має SVID для цього робочого навантаження
    | Cancelled                          // спрацював токен скасування
    | Closed;                            // клієнт уже закритий
```

### Короткий приклад — разове отримання SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() автоматично визначає змінну середовища SPIFFE_ENDPOINT_SOCKET
    // або відступає до типового шляху.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### Короткий приклад — автоматична ротація {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // Потік видає свіжі SVID щоразу, коли SPIRE виконує їх ротацію.
    let mut stream = client.x509_svid_stream(&token);

    // Фонова задача, що перезавантажує конфігурацію TLS щоразу, коли надходить новий SVID.
    // Скасуйте `token`, щоб коректно зупинити потік.
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // Ваш застосунок працює...
}
```

Саме цей шаблон лежить в основі `SpiffeAuthLayer` та `SpiffeClientTransport`
із [`net/weft/spiffe.vr`](/uk/docs/stdlib/net/weft/overview) — вони керують потоком SVID у
фоновому режимі та передають свіжі облікові дані стеку TLS.

---

## Шаблони розгортання {#deployment-patterns}

### mTLS із SPIFFE (міжсервісна взаємодія) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   агент    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (ротація             X509Svid
       (пакет)          кожні 30 хв)         (пакет)
                                          
       A взаємодіє з B через TLS:
         рукостискання: A пред'являє свій X509Svid (клієнтський сертифікат)
                        B перевіряє його за своїм пакетом довіри
                        A перевіряє сертифікат B за своїм пакетом довіри
         авторизація:   A звіряє SPIFFE ID у SAN сертифіката B
                        зі своїм списком дозволених; B робить те саме
```

### Токен пред'явника JWT-SVID {#jwt-svid-bearer-token}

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
           │                                     │ перевірити підпис пакетом довіри
           │                                     │ перевірити відповідність sub списку ACL
           │                                     │ перевірити, чи aud містить "gw"
           │                                     │ продовжити обробку
```

---

## Міркування безпеки {#security-considerations}

### Дисципліна доменів довіри {#trust-domain-discipline}

Робочі навантаження в межах одного домену довіри неявно довіряють одне одному
за SVID, виданими SPIRE. Федерація між доменами довіри вимагає
обміну *пакетами довіри* (*bundles*) — адміністратор домену довіри публікує свій
пакет; суміжні домени імпортують його, щоб довіряти його SVID.

Не змішуйте домени довіри легковажно. Створення `spiffe://staging/`
та `spiffe://prod/` зі спільним пакетом довіри рівнозначне наданню
робочим навантаженням staging-середовища виробничої ідентичності.

### Ротація SVID {#svid-rotation}

Робоче навантаження, яке не підхоплює ротацію пакетів довіри, вийде з ладу, коли
спливе термін дії його SVID. Завжди підписуйтеся на потік — не робіть просто
разовий `fetch_*` із нескінченним кешуванням.

### Захист приватного ключа {#private-key-protection}

`X509Svid.private_key` є чутливими даними. Ніколи не:

- Записуйте його в журнал.
- Передавайте його за межі робочого навантаження.
- Записуйте на диск без шифрування.

Доставка SPIRE через локальний Unix-доменний сокет спроєктована так, щоб
утримувати ключ у пам'яті процесу; він ніколи не торкається диска.

Очищуйте пам'ять при знищенні за допомогою [`zeroise`](/uk/docs/stdlib/subtle)
(заплановано в P1).

### Розходження годинників {#clock-skew}

Термін дії SVID задається абсолютним часом. Робоче навантаження зі значно зміщеним
годинником або занадто довго використовуватиме прострочений сертифікат (виграє зловмисник), або
відхилятиме дійсні SVID (відмова в обслуговуванні для самого себе). Запустіть NTP. Відмовляйте
у запуску при розходженні годинника > 5 хв.

### Чого цей модуль не робить {#what-this-module-doesn-t-do}

- Він не запускає SPIRE. Вам потрібне розгортання SPIRE — сервер
  (що видає SVID), агент (локальний сокет, до якого звертається цей модуль)
  та атестатори (механізм, за допомогою якого агент перевіряє, який саме
  процес підключається).
- Він не керує розповсюдженням пакетів довіри. Пакети надходять від
  агента SPIRE (той самий Workload API), а федерація пакетів
  обробляється на рівні сервера.
- Він не є заміною стандартної перевірки TLS-сертифікатів у
  коді вищих рівнів — використовуйте його як джерело матеріалу для
  `TlsConfig`, а не як окремий верифікатор.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/spiffe/id.vr` | Тип `SpiffeId` — розбір + валідація |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, пакети довіри, відповіді |
| `core/security/spiffe/workload_api.vr` | Клієнт SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Публічні повторні експорти |

## Пов'язані модулі {#related-modules}

- [`net.weft.spiffe`](/uk/docs/stdlib/net/weft/spiffe) — проміжне ПЗ HTTP,
  яке обгортає ці типи для по-запитної автентифікації SPIFFE.
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — споживає `X509Svid` як
  сертифікат ідентичності + `X509BundleSet` як корені довіри.
- [`core.security.secrets`](/uk/docs/stdlib/security/secrets) — якщо вам
  потрібен секрет на додачу до ідентичності (напр. пароль БД),
  отримайте його зі сховища секретів.

## Джерела {#references}

- [Специфікація SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Специфікація SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Специфікація X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Специфікація JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Проєкт SPIRE](https://spiffe.io/docs/latest/spire-about/)
