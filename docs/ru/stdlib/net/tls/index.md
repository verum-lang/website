---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Реализация RFC 8446, RFC 8449 и RFC 8879 на чистом Verum с типизированными фазами рукопожатия, линейным расписанием ключей HKDF и примитивами X25519/Ed25519 на чистом Verum."
status: partial
status_detail: "Подмодули кодовых точек (alert, cipher_suite, named_group, sig_scheme, version) имеют статус stable в интерпретаторе; зонтичный набор tls13, а также наборы cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} и session.state имеют частичное покрытие в интерпретаторе; паритет нативного AOT требует отдельной проверки."
locale: "ru"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/ru/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` — это движок протокола TLS 1.3 на чистом Verum (**Ring 5 — domain** в `core/rings.toml`). Он лежит в основе высокоуровневого потокового фасада [`core.net.tls`](/ru/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` и `SystemCerts` с загрузкой `SSL_CERT_FILE` и системных хранилищ CA) без необходимости во внешних библиотеках TLS на C.

## Выбор уровня TLS 1.3 {#choosing-a-tls13-layer}

| Задача | Модули | Основные типы и точки входа |
| --- | --- | --- |
| Высокоуровневые клиентские и серверные TLS-сокеты с системными корневыми CA | [`core.net.tls`](/ru/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Типизированные sans-I/O клиентские и серверные сессии (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Прямые конечные автоматы рукопожатия RFC 8446, расширения и маршрутизация SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Линейное расписание ключей HKDF и хеширование транскрипта | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Защита записей, фрейминг и согласование шифра, группы и подписи | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Ранние данные 0-RTT, билеты сессий и защита от повтора | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Быстрый старт {#quick-start}

Согласуйте набор шифров TLS 1.3 и проверьте поддержку подписи Ed25519 без открытия сетевого сокета:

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

## Соответствие спецификациям {#specification-alignment}

| Спецификация | Название | Область охвата |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Уровень записей, конечные автоматы рукопожатия, расписание ключей HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Выравнивание по трассам сетевого уровня |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Расширение `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Вспомогательные средства «смазывания» (greasing) расширяемости |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Расширение `compress_certificate` и сжатые сообщения сертификатов |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Примитив выведения в расписании ключей |

Реализация TLS 1.3 в Verum делает упор на два структурных свойства:

1. **Типизированные фазы сессии и рукопожатия** — `TlsClient<Phase>` и `TlsServer<Phase>` несут свою фазу жизненного цикла (`Handshaking`, `Established`, `Closed`) на уровне типов, а `ClientSm` / `ServerSm` кодируют каждый шаг рукопожатия RFC 8446 в виде явного варианта состояния.
2. **Поэтапное расписание ключей и монотонный транскрипт** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` и `TrafficSecret` представляют собой отдельные типы, потребляющие снимки `Transcript`, что предотвращает нецелевое использование секретов между этапами.

## Карта модулей {#module-map}

| Задача | Модуль | Ключевые типы и функции |
| --- | --- | --- |
| Уровень записей | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Расписание ключей | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Конечные автоматы рукопожатия | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (псевдоним `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Типизированные сессии | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Наборы шифров | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Именованные группы | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Схемы подписи | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Расширения | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Предупреждения и ошибки | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT и возобновление | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Защита от повтора | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Маршрутизация SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Сжатие сертификатов | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` и помощники кодовых точек RFC 8701 |

## Поток типизированной сессии {#typed-session-flow}

Сконструируйте конфигурацию клиента с прикладным `TrustStore`, свежим 32-байтным значением из CSPRNG для `ClientHello.random`, а также предлагаемыми именованными группами, наборами шифров, схемами подписи и протоколами ALPN:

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

`TlsClient.new(config)` начинает рукопожатие и возвращает `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>`, несущий исходящие байты `ClientHello`. Передавайте каждое декодированное входящее сообщение рукопожатия от пира в `progress(self, &inbound) -> Result<Progress, TlsError>` (потребляя текущий дескриптор). Вызовите `take_pending()` на сессии, возвращённой внутри `Progress.Continue` или `Progress.Done`, чтобы один раз извлечь накопленные исходящие байты рукопожатия; финальный пакет клиента несёт `Finished`, который уровень записей защищает клиентским ключом трафика рукопожатия до отправки прикладных данных ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Установленная сессия `TlsClient<Established>` или `TlsServer<Established>` предоставляет `write(&mut self, data: &[Byte])` и `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` заимствует сводку согласования на время жизни закрытого сервера. Как обмен ключами X25519, так и подпись/проверка Ed25519 (`core.security.ecc.ed25519`) работают на чистом Verum без внешних криптографических библиотек C.

## Расписание ключей (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Расписание ключей представляет собой линейную цепочку HKDF с отдельными типами для каждого этапа, чтобы путаница секретов разных этапов отклонялась на этапе компиляции:

```text
zero_salt                        PSK (or zero)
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

`EarlySecret`, `HandshakeSecret`, `MasterSecret` и `TrafficSecret` находятся в `core.net.tls13.keyschedule.schedule` и поддерживают как `HashKind.Sha256`, так и `HashKind.Sha384`.

## Инварианты протокола {#protocol-invariants}

Архитектура модуля обеспечивает выполнение следующих ключевых инвариантов RFC 8446 во всех его типах и кодеках:

| Инвариант | Обеспечивается в |
| --- | --- |
| Счётчик последовательности AEAD для каждого направления растёт монотонно и завершается с отказом (fail-closed) при переполнении `UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Позаписный nonce AEAD равен статическому 12-байтному IV XOR 64-битный счётчик последовательности в big-endian (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` уникален и непуст; SHA-1 и RSA PKCS#1 v1.5 отклоняются для `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Каждый `CipherSuite` однозначно отображается в свою пару `(AeadKind, HashKind)` по RFC 8446 | `core.net.tls13.cipher_suite` |
| `Transcript` расширяется монотонно и переинициализируется через синтетический `message_hash` при HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Сторожевые маркеры понижения версии (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) прерывают рукопожатия с понижением версии (§4.1.3) | `core.net.tls13.version` и `client_sm` |
| Ротирующийся двухкорзинный фильтр Блума `ReplayCache` покрывает всё окно свежести с переходным перекрытием (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Проверка MAC за постоянное время для `Finished` и связок (binders) PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Обращение с буферами секретов"}
`SecretBytes` оборачивает `List<Byte>` как типизированный носитель секрета; автоматическое затирание при удалении (drop) компилятором пока не генерируется, поэтому вызывающий код со строгими требованиями к очистке памяти должен явно перезаписывать чувствительные буферы перед их удалением.
:::

## 0-RTT и возобновление сессий {#0-rtt-and-session-resumption}

После получения клиентского `Finished` сервер может выпустить одно или несколько сообщений `NewSessionTicket` через `core.net.tls13.handshake.ticket_issuer`. На установленном клиенте `recv` выставляет последнее событие после рукопожатия через `last_post_handshake()`. Когда этот метод возвращает `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, заберите владение билетом до обработки следующего пост-рукопожатного сообщения или вызова `close()` (который переводит в `TlsClient<Closed>`, где `last_post_handshake()` больше не предоставляется).

`TlsClient.new(config)` всегда начинает свежее 1-RTT рукопожатие; публичный конструктор возобновляемого клиента, предъявляющий сохранённый билет и отправляющий ранние прикладные данные, на `TlsClient` пока не экспортирован. Серверная проверка PSK (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) и защита от повтора 0-RTT (ротирующиеся фильтры Блума `ReplayCache` и учёт одноразовых билетов) доступны как sans-I/O компоненты.

## Аутентификация после рукопожатия и разгрузка в kTLS {#post-handshake-authentication-ktls-offload}

- **Аутентификация после рукопожатия (RFC 8446 §4.6.2):** `core.net.tls13.handshake.extension` моделирует сетевое расширение `Extension.PostHandshakeAuthExt` (ID 49), а `core.net.tls13.handshake.messages` кодирует и декодирует `CertificateRequest` (тип 13). Автоматическая повторная аутентификация клиента после рукопожатия не подключена в `TlsClient`/`TlsServer`.
- **Разгрузка в Kernel TLS (kTLS):** kTLS доступен на потоковой обёртке [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/ru/docs/stdlib/net#tls-transport), а не внутри `core.net.tls13.record`. После завершения рукопожатия TLS 1.3 на сокете Linux вызов `enable_ktls` устанавливает согласованные ключи трафика на сокет ядра, чтобы последующие чтения и записи переносили AEAD в ядро, сохраняя логику рукопожатия, `KeyUpdate` и предупреждений на Verum.

## Углублённые разделы {#deep-dive-pages}

- [Конечный автомат рукопожатия (RFC 8446 §4)](/ru/docs/stdlib/net/tls/handshake) — развитие `ClientSm` / `ServerSm`, сообщения рукопожатия, сворачивание транскрипта, переинициализация при HRR, MAC `Finished`, `CertificateVerify` и проверка билетов возобновления.
- [Расширения (RFC 8446 §4.2)](/ru/docs/stdlib/net/tls/extensions) — каталог расширений со схемой проводного формата, контекстами носителей, GREASE, PSK, ранними данными и параметрами транспорта QUIC.
- [Расписание ключей (RFC 8446 §7)](/ru/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, выведение секретов ранних данных / рукопожатия / мастер-секрета, ключи трафика и ротация `KeyUpdate`.
- [Уровень записей (RFC 8446 §5)](/ru/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, выравнивание внутреннего открытого текста, `AeadState` seal/open, конструирование nonce и `HandshakeReassembler`.

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.net.tls13` (зонтичный) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` и `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## См. также {#see-also}

- [`core.net.tls`](/ru/docs/stdlib/net#tls-transport) — высокоуровневые `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` и `enable_ktls`.
- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — QUIC переносит `core.net.tls13.handshake` внутри фреймов `CRYPTO`.
- [`core.net.h3`](/ru/docs/stdlib/net/http3/) — HTTP/3 поверх QUIC с согласованием через ALPN.
- [`core.security`](/ru/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEAD, эллиптические кривые и примитивы HKDF.
