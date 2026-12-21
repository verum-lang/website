---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Чиста Verum-реалізація RFC 8446 + RFC 8449 + RFC 8879 із типізованими фазами рукостискання, верифікованими уточненням транскриптами та перевіреними через SMT інваріантами сесії."
locale: "uk"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/uk/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Реалізація TLS 1.3 на чистому Verum, яка забезпечує роботу високорівневого
потокового фасаду [`core.net.tls`](/uk/docs/stdlib/net#tls-transport)
(`TlsStream`, `TlsConfig` та `SystemCerts` із завантаженням `SSL_CERT_FILE` і
платформних CA-наборів) за допомогою повністю типізованого конвеєра з
верифікацією через типи-уточнення. Модуль відстежує такі специфікації:

| Специфікація | Назва | Охоплення |
|--------------|-------|-----------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Рівень записів, рукостискання, розклад ключів, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Побайтове покриття KAT |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Розширення `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Сумісність зі стисненням brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Примітив розкладу ключів |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Перехресне посилання з QUIC 0-RTT |

Дизайн TLS 1.3 у Verum має два свідомі відступи від реалізацій,
які дзеркально відтворюють дротовий формат:

1. **Типізовані фази рукостискання** — значення сесії несе свій
   стан рукостискання як параметр типу. Перехід із `Handshaking` до
   `Established` є переходом типу, а не перевіркою під час виконання.
2. **Геш транскрипту як залежний параметр** — кожне повідомлення
   рукостискання індексується гешем префікса, до якого його має бути додано,
   тож помилки невідповідності транскрипту (наприклад, класу Lucky-13) є помилками
   часу компіляції, а не перериваннями протоколу під час виконання.

## Карта модулів {#module-map}

| Призначення | Модуль | Ключові типи |
|-------------|--------|--------------|
| Рівень записів | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Розклад ключів | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Драйвер рукостискання | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Типізована сесія | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Набори шифрів | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Іменовані групи | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Схеми підпису | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Розширення | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Попередження (Alerts) | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / відновлення | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Автентифікація після рукостискання | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, тригер CertificateRequest |
| Захист від повторного відтворення | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, фільтр Блума + strike-register |
| Розвантаження в kTLS | `core.net.tls13.record.ktls` | Рівень записів із вивантаженням у ядро Linux 5.x |

## Типізований потік сесії {#typed-session-flow}

Побудуйте конфігурацію клієнта зі сховищем довіри застосунку, свіжим
32-байтовим значенням CSPRNG для ClientHello.random, а також групами, наборами шифрів,
схемами підпису та протоколами ALPN для пропозиції.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` запускає рукостискання й повертає сесію у фазі
рукостискання та її вихідні байти ClientHello. Передайте одне декодоване повідомлення
рукостискання до `progress`. Викличте `take_pending()` на сесії, поверненій через
`Progress.Continue` або `Progress.Done`. Це одноразово передає поставлені в чергу
повідомлення рукостискання. Фінальний політ клієнта містить Finished.
Рівень записів має захистити це повідомлення клієнтським ключем трафіку рукостискання
перед надсиланням прикладних даних. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Встановлений клієнт або сервер надає `write` і `recv`.
`TlsServer<Closed>.connected_summary()` позичає підсумок узгодження на час
життя закритого сервера. І виведення ключової частки X25519
(`verum.x25519.scalar_mult`), і підписування та перевірка Ed25519
(`core.security.ecc.ed25519`) виконуються без зовнішніх криптографічних
C-бібліотек.

## Розклад ключів (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Розклад ключів — це лінійний ланцюг HKDF. Кожне виведення є окремою
функцією, тому помилкове маркування секрету (наприклад, виведення секрету
`c hs traffic` із `server_handshake_secret`) перехоплюється
системою типів:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Три точки входу (`early_secret`, `handshake_secret`,
`master_secret`) — це різні типи; `derive_secret` є
параметризованою за модулем над гешем (`Sha256`, `Sha384`).

## Контракти уточнень (V1–V9) {#refinement-contracts-v1-v9}

Інваріанти, закодовані на рівні типів і доведені через `verum verify`:

| # | Інваріант | Модуль |
|---|-----------|--------|
| V1 | Послідовність записів монотонна (для кожного напрямку) | `record` |
| V2 | Nonce AEAD = статичний IV xor лічильник послідовності (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` унікальний + непорожній | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` відповідає типу гешу (інваріант кортежу TLS 1.3) | `cipher_suite` |
| V5 | Геш транскрипту розширюється монотонно | `handshake.transcript` |
| V6 | Запит CertificateRequest після рукостискання дозволений у 0 або більше позиціях | `handshake.post_handshake_auth` |
| V7 | Вікно захисту від повторного відтворення `(psk_id, ClientHello hash)` ніколи не звужується | `handshake.zero_rtt_antireplay` |
| V8 | Рівні попереджень (`Warning`/`Fatal`) вичерпують перелік описів | `alert` |
| V9 | Межі оновлення ключів ≥ ліміту конфіденційності | спільний із `key_update` у QUIC |

Кожен інваріант має файл теореми в каталозі
`vcs/specs/L2-standard/net/tls13/`. Доведення спираються на аксіоматизацію HKDF
відповідно до його специфікації RFC 5869 (її можна переглянути через
`verum audit --framework-axioms`).

## 0-RTT / відновлення сесії {#0-rtt-resumption}

Сервер може надіслати NewSessionTicket після отримання клієнтського
Finished. На встановленому клієнті `recv` робить останню подію
після рукостискання доступною через `last_post_handshake()`. Коли цією
подією є `NewSession(ticket)`, викликач володіє квитком. Заберіть його до
обробки наступного повідомлення після рукостискання або закриття сесії.
`close` очищає цю подію. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` починає нове рукостискання. Подання збереженого
квитка та надсилання ранніх прикладних даних потребують конструктора відновленого клієнта,
якого публічний API не надає.

Сервер має забезпечувати захист від повторного відтворення. `zero_rtt_antireplay` пропонує
дві стратегії — одноразові квитки (спалювання після першого використання) та дедуплікацію фільтром Блума
за `(psk_id, ClientHello-hash)` — згідно з RFC 8446 §8.

## Автентифікація після рукостискання (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` дозволяє серверу випустити
`CertificateRequest` у будь-який момент після завершення рукостискання. Типізована
сесія несе фантомний параметр `HasClientAuth`, який перемикається,
щойно клієнт надсилає своє повідомлення `Certificate` після рукостискання, тож
прикладний рівень може стверджувати `client.is_authenticated()` у
контексті з типами-уточненнями.

## Розвантаження в kTLS {#ktls-offload}

`core.net.tls13.record.ktls` надає рівень записів із вивантаженням у ядро Linux 5.x:
щойно рукостискання завершується, `TlsClient<Established>`
може передати свої ключі трафіку до ядра через `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Подальші `write`/`read` відбуваються через звичайний
ввід-вивід `TcpStream` — AEAD виконує ядро. Це усуває одне копіювання на
площині даних без послаблення гарантій автомата станів TLS 1.3
(рукостискання, оновлення ключів, попередження та автентифікація після рукостискання залишаються
у Verum).

## Тестування {#testing}

- Побайтові траси RFC 8448:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Тести попереджень перевіряють кожен опис попередження на обох рівнях.
- Модульні тести кешу захисту від повторного відтворення моделюють фільтри Блума на 10⁶ записів і
  перевіряють частоту хибнопозитивних спрацьовувань.

## Докладні сторінки {#deep-dive-pages}

- [Автомат станів рукостискання (RFC 8446 §4)](/uk/docs/stdlib/net/tls/handshake) — типізований
  поступ клієнта / сервера, усі 10 повідомлень рукостискання, згортання гешу транскрипту +
  повторна ініціалізація при HRR, Finished MAC, контекст CertificateVerify.
- [Розширення (RFC 8446 §4.2)](/uk/docs/stdlib/net/tls/extensions) — повний каталог із
  дротовим форматом: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Розклад ключів (RFC 8446 §7)](/uk/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, ланцюг early → handshake → master, теореми V1/V2.
- [Рівень записів (RFC 8446 §5)](/uk/docs/stdlib/net/tls/record-layer) — зовнішній заголовок
  TLSPlaintext, TLSInnerPlaintext, AEAD seal/open, побудова nonce, монотонність V8.

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — QUIC споживає `tls13.handshake` через
  кадри CRYPTO; інтерфейс `session` використовується повторно.
- [`core.net.h3`](/uk/docs/stdlib/net/http3/) — узгоджений через ALPN HTTP/3 працює поверх нього.
- [`core.security`](/uk/docs/stdlib/security/overview) — перевірка ланцюжка
  сертифікатів (`TrustStore.verify(...)`) та примітиви шифрів /
  AEAD / KDF, які використовує розклад ключів.

## Статус {#status}

`core.net.tls13` реалізує автомат станів рукостискання 1-RTT і 0-RTT за
RFC 8446, розклад ключів HKDF, HelloRetryRequest, серверну автентифікацію
після рукостискання, кеші захисту від повторного відтворення (стратегії на
основі фільтра Блума та strike-register), захист записів і розвантаження в
Linux kTLS на базі примітивів X25519 та Ed25519 на чистому Verum.

Покриття відповідності для підмодулів `core.net.tls13` в інтерпретаторі є
частковим, а конструктор відновленого клієнта для подання збереженого
квитка з ранніми прикладними даними не надається публічним API `TlsClient`.
Статус відповідності за підмодулями переглядайте в
`core-tests/INVENTORY.md`, а еталонні траси з відомими відповідями RFC 8448
та доведені через SMT теореми уточнень (`V1`, `V2`, `V8`) — у
`vcs/specs/L2-standard/net/tls13/`.

Гігієна безпеки в модулі забезпечує порівняння секретів за сталий час,
занулення буферів секретних байтів під час звільнення, запобігання зниженню
версії протоколу, ентропію платформного CSPRNG, захист від повторного
відтворення 0-RTT та відхилення некоректного вводу.
