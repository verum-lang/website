---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Реалізація RFC 8446, RFC 8449 і RFC 8879 на чистому Verum із типізованими фазами рукостискання, лінійним розкладом ключів HKDF та примітивами X25519/Ed25519 на чистому Verum."
status: partial
status_detail: "Підмодулі кодових точок (alert, cipher_suite, named_group, sig_scheme, version) стабільні під інтерпретатором; парасольковий набір tls13, а також набори cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} і session.state мають часткове покриття в інтерпретаторі; паритет нативного AOT потребує окремої перевірки."
locale: "uk"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/uk/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` — це рушій протоколу TLS 1.3 мовою Verum на чистому Verum (**Рівень 5 — domain** у `core/rings.toml`). Він забезпечує роботу високорівневого потокового фасаду [`core.net.tls`](/uk/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` і `SystemCerts` із завантаженням `SSL_CERT_FILE` та платформних пакетів CA) без зовнішніх бібліотек TLS мовою C.

## Вибір рівня TLS 1.3 {#choosing-a-tls13-layer}

| Потреба | Модулі | Основні типи та точки входу |
| --- | --- | --- |
| Високорівневі клієнтські й серверні TLS-сокети із системними кореневими CA | [`core.net.tls`](/uk/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Типізовані sans-I/O клієнтські й серверні сесії (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Прямі скінченні автомати рукостискання RFC 8446, розширення та маршрутизація SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Лінійний розклад ключів HKDF і гешування транскрипту | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Захист записів, фреймінг та узгодження шифру, групи й підпису | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Ранні дані 0-RTT, квитки сесій і захист від повтору | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Швидкий старт {#quick-start}

Узгодьте шифронабір TLS 1.3 та перевірте можливість підпису Ed25519 без відкриття мережевого сокета:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Відповідність специфікаціям {#specification-alignment}

| Специфікація | Назва | Охоплення |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Рівень записів, скінченні автомати рукостискання, розклад ключів HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Відповідність мережевих трас |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Розширення `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Помічники для перевірки розширюваності GREASE |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Розширення `compress_certificate` і стиснуті повідомлення сертифікатів |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Примітив виведення розкладу ключів |

TLS 1.3 у Verum підкреслює дві структурні властивості:

1. **Типізовані фази сесії та рукостискання** — `TlsClient<Phase>` і `TlsServer<Phase>` несуть свою фазу життєвого циклу (`Handshaking`, `Established`, `Closed`) на рівні типів, а `ClientSm` / `ServerSm` кодують кожен крок рукостискання RFC 8446 як явний варіант стану.
2. **Етапний розклад ключів і монотонний транскрипт** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` і `TrafficSecret` є окремими типами, що споживають знімки `Transcript`, запобігаючи неправильному використанню секретів між етапами.

## Мапа модулів {#module-map}

| Напрям | Модуль | Ключові типи та функції |
| --- | --- | --- |
| Рівень записів | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Розклад ключів | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Автомати рукостискання | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (псевдонім для `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Типізовані сесії | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Шифронабори | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Іменовані групи | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Схеми підписів | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Розширення | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Сповіщення й помилки | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT та відновлення | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Захист від повтору | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Маршрутизація SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Стиснення сертифікатів | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` і помічники кодових точок RFC 8701 |

## Потік типізованої сесії {#typed-session-flow}

Побудуйте клієнтську конфігурацію з `TrustStore` застосунку, свіжим 32-байтним значенням CSPRNG для `ClientHello.random` і запропонованими іменованими групами, шифронаборами, схемами підпису та протоколами ALPN:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` розпочинає рукостискання й повертає `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>`, що містить вихідні байти рукостискання `ClientHello`. Передавайте кожне декодоване повідомлення рукостискання віддаленої сторони до `progress(self, &inbound) -> Result<Progress, TlsError>` (споживаючи поточний дескриптор). Викликайте `take_pending()` на сесії, поверненій усередині `Progress.Continue` або `Progress.Done`, щоб одноразово вичерпати вихідні байти рукостискання в черзі; фінальний пакет клієнта містить `Finished`, який рівень записів захищає ключем трафіку рукостискання клієнта перед надсиланням даних застосунку ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Встановлений `TlsClient<Established>` або `TlsServer<Established>` відкриває `write(&mut self, data: &[Byte])` і `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` позичає підсумок узгодження на час життя закритого сервера. І обмін ключами X25519, і підписання/перевірка Ed25519 (`core.security.ecc.ed25519`) виконуються на чистому Verum без зовнішніх криптографічних бібліотек C.

## Розклад ключів (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Розклад ключів — це лінійний ланцюжок HKDF з окремими типами для кожного етапу, щоб сплутування секретів між етапами відхилялося на етапі компіляції:

```text
zero_salt                        PSK (або нуль)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` і `TrafficSecret` містяться в `core.net.tls13.keyschedule.schedule` і підтримують як `HashKind.Sha256`, так і `HashKind.Sha384`.

## Інваріанти протоколу {#protocol-invariants}

Архітектура модуля забезпечує дотримання таких базових інваріантів RFC 8446 у своїх типах і кодеках:

| Інваріант | Де забезпечується |
| --- | --- |
| Лічильник послідовності AEAD для кожного напрямку зростає монотонно та відмовляє безпечно (fail-closed) при переповненні `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Nonce AEAD для кожного запису дорівнює статичному 12-байтному IV XOR big-endian 64-бітний лічильник послідовності (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` складається з унікальних елементів і не порожній; SHA-1 та RSA PKCS#1 v1.5 відхиляються для `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Кожен `CipherSuite` однозначно відображається на свою пару `(AeadKind, HashKind)` із RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` розширюється монотонно й пересівається через синтетичний `message_hash` на HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Сторожові значення зниження версії (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) переривають знижені рукостискання (§4.1.3) | `core.net.tls13.version` і `client_sm` |
| Обертовий двокошиковий фільтр Блума `ReplayCache` покриває повне вікно свіжості з перекриттям пільгового періоду (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Перевірка MAC за сталий час для `Finished` і зв’язувачів PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Робота із секретними буферами"}
`SecretBytes` обгортає `List<Byte>` як типізований носій секретів; автоматичне занулення при знищенні (drop) компілятор іще не генерує, тож викликачі зі суворими вимогами щодо очищення пам’яті повинні явно перезаписувати чутливі буфери перед їх знищенням.
:::

## 0-RTT та відновлення сесії {#0-rtt-and-session-resumption}

Після отримання клієнтського `Finished` сервер може випустити одне або кілька повідомлень `NewSessionTicket` через `core.net.tls13.handshake.ticket_issuer`. На встановленому клієнті `recv` відкриває останню подію після рукостискання через `last_post_handshake()`. Коли вона повертає `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, заберіть володіння квитком до обробки наступного повідомлення після рукостискання або виклику `close()` (який здійснює перехід до `TlsClient<Closed>`, де `last_post_handshake()` більше не доступний).

`TlsClient.new(config)` завжди починає нове рукостискання 1-RTT; публічний конструктор відновленого клієнта, який подає збережений квиток і надсилає ранні дані застосунку, ще не відкритий на `TlsClient`. Серверна перевірка PSK (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) і захист від повтору 0-RTT (`ReplayCache` з обертовими фільтрами Блума та відстеженням одноразових квитків) доступні як sans-I/O компоненти.

## Автентифікація після рукостискання та розвантаження kTLS {#post-handshake-authentication-ktls-offload}

- **Автентифікація після рукостискання (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` моделює мережеве розширення `Extension.PostHandshakeAuthExt` (ID 49), а `core.net.tls13.handshake.messages` кодує/декодує `CertificateRequest` (тип 13). Автоматична повторна автентифікація клієнта після рукостискання не підключена до `TlsClient`/`TlsServer`.
- **Розвантаження Kernel TLS (kTLS):** kTLS відкрито на потоковій обгортці [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/uk/docs/stdlib/net#tls-transport), а не всередині `core.net.tls13.record`. Після завершення рукостискання TLS 1.3 на сокеті Linux `enable_ktls` встановлює узгоджені ключі трафіку в сокет ядра, тож подальші читання та записи розвантажують AEAD у ядро, залишаючи логіку рукостискання, оновлення ключів і сповіщень у Verum.

## Поглиблені сторінки {#deep-dive-pages}

- [Скінченний автомат рукостискання (RFC 8446 §4)](/uk/docs/stdlib/net/tls/handshake) — просування `ClientSm` / `ServerSm`, повідомлення рукостискання, згортання транскрипту, повторний посів HRR, MAC `Finished`, `CertificateVerify` і перевірка квитків відновлення.
- [Розширення (RFC 8446 §4.2)](/uk/docs/stdlib/net/tls/extensions) — каталог розширень із мережевим форматом, контекстами носіїв, GREASE, PSK, ранніми даними та параметрами транспорту QUIC.
- [Розклад ключів (RFC 8446 §7)](/uk/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, виведення ранніх/рукостискання/майстер-секретів, ключі трафіку та ротація `KeyUpdate`.
- [Рівень записів (RFC 8446 §5)](/uk/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, внутрішнє доповнення відкритого тексту, запечатування/відкриття `AeadState`, побудова nonce і `HandshakeReassembler`.

## Статус {#status}

| Підмодуль | Статус | Набір відповідності |
| --- | --- | --- |
| `core.net.tls13` (парасолька) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` і `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Див. також {#see-also}

- [`core.net.tls`](/uk/docs/stdlib/net#tls-transport) — високорівневі `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` і `enable_ktls`.
- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — QUIC переносить `core.net.tls13.handshake` усередині кадрів `CRYPTO`.
- [`core.net.h3`](/uk/docs/stdlib/net/http3/) — HTTP/3 з узгодженням ALPN поверх QUIC.
- [`core.security`](/uk/docs/stdlib/security/overview) — `TrustStore.verify` для X.509, AEAD, криві та примітиви HKDF.
