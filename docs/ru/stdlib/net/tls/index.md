---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "Реализация RFC 8446 + RFC 8449 + RFC 8879 на чистом Verum с типизированными фазами рукопожатия, транскриптами, доказанными через типы-уточнения, и инвариантами сессий, проверяемыми SMT."
locale: "ru"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/ru/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Реализация TLS 1.3 на чистом Verum, лежащая в основе высокоуровневого
потокового фасада [`core.net.tls`](/ru/docs/stdlib/net#tls-transport)
(`TlsStream`, `TlsConfig` и `SystemCerts` с загрузкой `SSL_CERT_FILE` и
системных CA-хранилищ) с полностью типизированным конвейером,
верифицированным через типы-уточнения. Модуль отслеживает следующие
спецификации:

| Спецификация | Название | Область охвата |
|--------------|----------|----------------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Уровень записей, рукопожатие, расписание ключей, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Покрытие KAT на уровне байтов |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Расширение `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Взаимодействие со сжатием brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Примитив расписания ключей |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Перекрёстная ссылка для QUIC 0-RTT |

Архитектура TLS 1.3 в Verum имеет два сознательных отхода от
реализаций, напрямую зеркалирующих проводной формат:

1. **Типизированные фазы рукопожатия** — значение сессии несёт своё
   состояние рукопожатия как параметр типа. Переход от `Handshaking` к
   `Established` является переходом типов, а не проверкой времени выполнения.
2. **Хеш транскрипта как зависимый параметр** — каждое сообщение рукопожатия
   индексируется префиксным хешем, к которому оно должно быть добавлено, поэтому
   ошибки несоответствия транскрипта (например, в стиле Lucky-13) становятся
   ошибками времени компиляции, а не аварийным прерыванием протокола во время выполнения.

## Карта модулей {#module-map}

| Назначение | Модуль | Ключевые типы |
|------------|--------|---------------|
| Уровень записей | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Расписание ключей | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Драйвер рукопожатия | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Типизированная сессия | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Наборы шифров | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Именованные группы | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Схемы подписи | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Расширения | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Предупреждения (Alerts) | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / возобновление | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Аутентификация после рукопожатия | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, триггер CertificateRequest |
| Защита от повтора | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, фильтр Блума + strike-register |
| Перенос в kTLS | `core.net.tls13.record.ktls` | Уровень записей с разгрузкой в ядро Linux 5.x |

## Поток типизированной сессии {#typed-session-flow}

Создайте конфигурацию клиента с хранилищем доверенных сертификатов приложения, свежим
32-байтовым значением CSPRNG для ClientHello.random, а также группами, наборами шифров,
схемами подписи и протоколами ALPN для предложения.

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

`TlsClient.new(config)` начинает рукопожатие и возвращает сессию в состоянии рукопожатия
вместе с исходящими байтами ClientHello. Передавайте по одному декодированному сообщению
рукопожатия в `progress`. Вызовите `take_pending()` на сессии, возвращённой из
`Progress.Continue` или `Progress.Done`. Метод передаёт накопленные в очереди
сообщения рукопожатия ровно один раз. Завершающий пакет сообщений клиента включает Finished. Уровень
записей обязан защитить это сообщение клиентским ключом трафика рукопожатия
перед отправкой данных приложения. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Установленный клиент или сервер предоставляет `write` и `recv`.
`TlsServer<Closed>.connected_summary()` выдаёт заимствованную сводку
согласования на время жизни закрытого сервера. Как вычисление ключевой доли
X25519 (`verum.x25519.scalar_mult`), так и подпись и проверка Ed25519
(`core.security.ecc.ed25519`) выполняются без внешних криптографических
C-библиотек.

## Расписание ключей (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Расписание ключей представляет собой линейную цепочку HKDF. Каждое выведение — это
отдельная функция, благодаря чему ошибочная маркировка секрета (например, выведение
секрета `c hs traffic` из `server_handshake_secret`) перехватывается
системой типов:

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

Три входные точки (`early_secret`, `handshake_secret`,
`master_secret`) являются различными типами; `derive_secret`
параметризован модулем по хешу (`Sha256`, `Sha384`).

## Контракты уточнений (V1–V9) {#refinement-contracts-v1-v9}

Инварианты, закодированные на уровне типов и доказываемые с помощью `verum verify`:

| # | Инвариант | Модуль |
|---|-----------|--------|
| V1 | Порядковый номер записи монотонен (для каждого направления) | `record` |
| V2 | AEAD nonce = статический IV xor счётчик последовательности (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` уникальны + непустой список | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` соответствует виду хеша (инвариант кортежа TLS 1.3) | `cipher_suite` |
| V5 | Хеш транскрипта расширяется монотонно | `handshake.transcript` |
| V6 | CertificateRequest аутентификации после рукопожатия допускается в 0 или более позициях | `handshake.post_handshake_auth` |
| V7 | Окно защиты от повтора `(psk_id, хеш ClientHello)` никогда не сужается | `handshake.zero_rtt_antireplay` |
| V8 | Уровни предупреждений (`Warning`/`Fatal`) исчерпывают перечисление описаний | `alert` |
| V9 | Границы обновления ключей ≥ предела конфиденциальности | общий с QUIC `key_update` |

Каждый инвариант имеет файл теоремы в каталоге
`vcs/specs/L2-standard/net/tls13/`. Доказательства опираются на то, что HKDF
аксиоматизирован относительно спецификации RFC 5869 (проверяется через
`verum audit --framework-axioms`).

## 0-RTT / возобновление {#0-rtt-resumption}

Сервер может отправить NewSessionTicket после получения клиентского
Finished. На установленном клиенте `recv` делает доступным последнее
событие после рукопожатия через `last_post_handshake()`. Когда этим
событием является `NewSession(ticket)`, вызывающая сторона владеет билетом. Заберите его до
обработки следующего сообщения после рукопожатия или до закрытия сессии.
`close` очищает это событие. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` начинает новое рукопожатие. Предъявление сохранённого
билета и отправка ранних данных приложения требуют конструктора возобновлённого клиента,
который публичный API не предоставляет.

Сервер обязан обеспечивать защиту от повтора. `zero_rtt_antireplay` предлагает две
стратегии — одноразовые билеты (сжигаются при первом использовании) и дедупликацию фильтром Блума
по `(psk_id, ClientHello-hash)` — согласно RFC 8446 §8.

## Аутентификация после рукопожатия (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` позволяет серверу выпустить
`CertificateRequest` в любой момент после завершения рукопожатия.
Типизированная сессия несёт фантомный параметр `HasClientAuth`, который переключается,
как только клиент отправляет своё сообщение `Certificate` после рукопожатия, поэтому
прикладной уровень может утверждать `client.is_authenticated()` в
контексте с типами-уточнениями.

## Разгрузка в kTLS {#ktls-offload}

`core.net.tls13.record.ktls` предоставляет уровень записей с разгрузкой в ядро Linux 5.x:
как только рукопожатие завершено, `TlsClient<Established>`
может передать свои ключи трафика ядру через `setsockopt(TLS_TX)` /
`setsockopt(TLS_RX)`. Последующие `write`/`read` идут через обычный
ввод-вывод `TcpStream` — ядро само применяет AEAD. Это экономит копирование на
плоскости данных, не ослабляя гарантий конечного автомата TLS 1.3
(рукопожатие, обновление ключей, предупреждения и аутентификация после рукопожатия остаются
в Verum).

## Тестирование {#testing}

- Побайтовые трассы RFC 8448:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Тесты предупреждений проверяют каждое описание предупреждения на обоих уровнях.
- Модульные тесты кэша защиты от повтора симулируют фильтры Блума на 10⁶ записей и
  проверяют частоту ложноположительных срабатываний.

## Подробные разделы {#deep-dive-pages}

- [Конечный автомат рукопожатия (RFC 8446 §4)](/ru/docs/stdlib/net/tls/handshake) — продвижение
  клиента / сервера с типизированными состояниями, все 10 сообщений рукопожатия, свёртывание
  хеша транскрипта + переинициализация при HRR, Finished MAC, контекст CertificateVerify.
- [Расширения (RFC 8446 §4.2)](/ru/docs/stdlib/net/tls/extensions) — полный каталог с
  проводным форматом: SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Расписание ключей (RFC 8446 §7)](/ru/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, цепочка early → handshake → master, теоремы V1/V2.
- [Уровень записей (RFC 8446 §5)](/ru/docs/stdlib/net/tls/record-layer) — внешний заголовок
  TLSPlaintext, TLSInnerPlaintext, AEAD seal/open, построение nonce,
  монотонность V8.

## См. также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — QUIC использует `tls13.handshake` через
  фреймы CRYPTO; интерфейс `session` переиспользуется.
- [`core.net.h3`](/ru/docs/stdlib/net/http3/) — поверх него работает HTTP/3, согласованный через ALPN.
- [`core.security`](/ru/docs/stdlib/security/overview) — проверка цепочки
  сертификатов (`TrustStore.verify(...)`) и примитивы шифров /
  AEAD / KDF, потребляемые расписанием ключей.

## Статус {#status}

Поставляется полный путь рукопожатия (1-RTT + 0-RTT) + возобновление + HRR.
Серверная аутентификация после рукопожатия подключена; защита от повтора поставляется в виде двух
независимых стратегий (фильтр Блума + монотонные часы).

Соответствие L2 не проходит по всему модулю целиком. Сверяйтесь с
помодульными аудитами и реестром соответствия для уточнения проверенной поверхности; здесь не
утверждается единая доля прохождения для всего модуля.

Проблема **не** в коде протокола TLS: все модули реализации
проходят проверку типов по отдельности, теоремы V1 / V2 / V8 по-прежнему доказываются
через слой SMT, а эталонные векторы RFC 8448 (`rfc8448_simple_1rtt`,
`rfc8448_hrr_appendix_c`, `rfc8448_resumed_appendix_b`) вычисляют
верные промежуточные секреты при запуске как самостоятельных сценариев.

33 сбоя группируются вокруг тех же четырёх проблем межмодульного (cross-cog) разрешения символов,
что описаны в разделе статуса QUIC:

1. `mount X.{TEXT_CONST}` из подмодуля в стиле `mod.vr` не
   связывает константу — это затрагивает константы меток для стадий рукопожатия
   (`LABEL_CLIENT_IN`, `LABEL_QUIC_KEY`, `LABEL_FINISHED` и т. д.).
2. Индексирование по простому имени варианта — затрагивает конструкторы тегов
   расширений, разделяющие имена между `tls13.extension` и
   `tls13.handshake.messages`.
3. Устаревшие имена типов — несколько файлов KAT ссылаются на типы до переименования.
4. Явные аргументы типов в месте вызова — затрагивает обобщённые вспомогательные функции,
   принимающие `T` и требующие вызова `T.from_bytes(...)`.

Когда эти проблемы компилятора будут закрыты, набор тестов TLS вернётся в
диапазон 100 % на том же тестовом корпусе.

Аудит (дисциплина постоянного времени при сравнении секретов,
зануление байтов секрета при удалении, предотвращение понижения версии, безопасный ГСЧ,
защита от повтора 0-RTT, устойчивость к некорректному вводу, поверхность DoS)
задокументирован отдельно, и все шесть отслеживаемых пунктов в нём закрыты.
