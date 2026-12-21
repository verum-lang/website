---
sidebar_position: 2
title: "Рукопожатие TLS 1.3 (RFC 8446 §4)"
description: "Конечные автоматы рукопожатия клиента и сервера с типизированными состояниями, форматы сообщений и свёртывание транскрипта."
locale: "ru"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/ru/docs/stdlib/net/tls/handshake"
---

# Рукопожатие TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

Модуль `core.net.tls13.handshake` определяет сообщения и состояния рукопожатия
TLS 1.3. Клиент потребляет каждое декодированное сообщение рукопожатия через
`ClientSm.on_handshake` и возвращает следующее состояние либо ошибку TLS.

## Типизированный конечный автомат {#typed-state-machine}

Состояние клиента несёт данные, необходимые для следующего сообщения.

```verum
// Каждый вариант имеет суффикс `Sm` — голые имена принадлежат
// типам записей состояний, и варианты суммы не должны с ними конфликтовать.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

`ClientSm.start()` получает эфемерные ключевые пары из `LocalDhePool`.
Приложение с собственным источником эфемерных ключей может передать `DhePool`
в `start_with_key_pool`. `DheKeyPair.from_x25519_secret` вычисляет
открытую половину из свежего закрытого ключа, предоставленного вызывающей стороной. Клиент отправляет
каждую открытую долю и сохраняет соответствующую закрытую половину для ServerHello.
При выборе X25519 клиент QUIC может отправить пакет Initial, содержащий
TLS ClientHello, его 32-байтовое случайное число и 32-байтовую открытую долю X25519.
Этот путь выполняется в интерпретаторе из исходного кода и сериализованного байткода.

`ServerConfig.new` принимает цепочку DER-сертификатов (начиная с листового), `Heap<dyn CertSigner>`,
`Heap<dyn DhePool>`, принимаемые группы, предпочтения ALPN и наборы шифров.
Каждое серверное рукопожатие генерирует свежее значение `ServerHello.random`. Соединения, использующие общую
политику, разделяют один и тот же подписант и запрашивают у настроенного пула собственные
эфемерные ключевые пары. Блокировка пула охватывает только этот запрос.

`ServerSm` ожидает ClientHello, формирует свой ответный пакет сообщений и проверяет
клиентский Finished перед тем, как сообщить об установленной сессии.

## Таблица сообщений рукопожатия {#handshake-message-table}

| Код типа | Сообщение | Модуль | KAT |
|:--------:|-----------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | там же | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | там же | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | там же | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | там же | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | там же | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | там же | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | там же | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | там же | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | там же | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (синтетическое, §4.4.1) | там же | [`derive_secret_label_bytes`](#references) |

Каждое сообщение кодируется с общей 4-байтовой обёрткой:

```
[msg_type u8] [length u24] [body ...]
```

Цикл туда и обратно encode → decode проверяется в
[`handshake_roundtrip`](#references) для всех 10 излучаемых вариантов.

Кодировщик резервирует место под длину в выводе и заполняет его после успешной записи тела.
При сбое записи уже добавленные байты сохраняются. Тело, слишком большое для
своего префикса длины, возвращает `CodecError.Overflow`. Публичные функции `vec_u8`, `vec_u16` и
`vec_u24` требуют синхронного модуля записи.

Для предложения PSK создайте каждый идентификатор с помощью `PskIdentity.new(identity, age)`,
затем передайте идентификаторы и соответствующие им связыватели в `OfferedPsks.new`.
Оба конструктора возвращают `Result<..., CodecError>`. Идентификатор содержит от 1 до 65 535 байт.
`encode_binders` записывает один байт длины для каждого связывателя длиной 32–255 байт.
Пустое предложение, связыватель короче 32 байт или несовпадение числа идентификаторов и
связывателей отклоняется с `CodecError.InvalidValue`.

Настройте `ExactMatchResolver` из `core.net.tls13.handshake.sni_resolver` с помощью
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` и
`with_default(identity)`. Каждый метод возвращает настроенный распознаватель; подстановочный
шаблон должен начинаться с `*.`, иначе `with_wildcard` оставляет распознаватель без изменений.
`ServerIdentity.new(chain, signer)` хранит вместе цепочку сертификатов (листовой первым)
и бэкенд подписи. Точное совпадение имени узла имеет приоритет над подстановочным шаблоном,
который сопоставляет одну непустую метку. Значение по умолчанию покрывает несовпавшие или отсутствующие
имена. Распознаватель без подходящей записи и без значения по умолчанию возвращает
`SniResolveError.NoMatch` или `SniResolveError.NoSniProvided`.

Интерпретатор в настоящее время сообщает об ошибке при освобождении последнего
владеемого дескриптора динамически реализованного `CertSigner`.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← совместимость с промежуточными узлами (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Особенности обхода промежуточных узлов (middlebox), встроенные в кодировщик:

- `legacy_version` всегда равно `0x0303`; настоящая версия помещается в
  расширение `supported_versions`.
- `legacy_compression_methods` всегда равно `[0x00]`.
- `legacy_session_id` возвращается сервером эхом в поле
  `legacy_session_id_echo`; типичной является длина 32 байта.

## ServerHello и HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello и HRR имеют одинаковую проводную структуру. Сервер сигнализирует
«запрошена повторная попытка», устанавливая поле `random` в фиксированный 32-байтовый
хеш SHA-256 от строки `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Обнаружение клиентом: побайтово точное сравнение полученного поля random с
`HRR_RANDOM`. Серверы ОБЯЗАНЫ излучать именно это значение; см.
[`hrr_random_sentinel`](#references).

## Маркер понижения версии (§4.1.3) {#downgrade-sentinel-4-1-3}

Сервер с поддержкой TLS 1.3, вынужденный согласовывать 1.2, обязан установить последние
8 байт `ServerHello.random` в маркер:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Клиент с поддержкой 1.3 обнаруживает любой из этих маркеров в ServerHello 1.2 и
прерывает соединение с ошибкой `TlsError.ProtocolVersion`. См.
[`version_codepoints`](#references).

## Хеш транскрипта (§4.4.1) {#transcript-hash-4-4-1}

Единый накапливающий хеш суммирует каждый байт сообщений рукопожатия от
`ClientHello1` до текущей точки. `Transcript.snapshot()` возвращает
владеемый `List<Byte>` длиной 32 байта для SHA-256 или 48 байт для SHA-384.
Тип `HashKind` набора шифров реализует `Clone`. Клонирование селектора
сохраняет алгоритм для использования в транскрипте и расписании ключей.
Вызывающий код может сохранять или изменять снимок, пока транскрипт принимает
новые сообщения. HelloRetryRequest переинициализирует транскрипт синтетической
записью `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` заменяет действующий хешер свежим
и подаёт в него 4-байтовый префикс + `Hash(CH1)`. См.
[`transcript_surface`](#references).

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` — это секрет трафика *отправителя* на текущей стадии
(`client_handshake_traffic_secret` для клиентского Finished,
`server_handshake_traffic_secret` для серверного). Тело сообщения рукопожатия
Finished в точности равно `verify_data` без какого-либо дополнительного кадрирования
сверх стандартной 4-байтовой обёртки рукопожатия.

Оба конечных автомата рукопожатия проверяют, что MAC имеет длину согласованного хеша,
и сравнивают его байты за постоянное время. После корректного клиентского Finished
серверный конечный автомат и его результат завершения разделяют согласованную
сессию. Результат сохраняет секреты трафика приложения клиента и сервера
после освобождения конечного автомата.

См. [`finished_mac`](#references) и [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

После получения серверного сообщения Certificate метод `WaitCertVerify.received_certificate()`
заимствует разобранный листовой сертификат, а `received_chain_der()` заимствует исходные
записи DER в порядке передачи по сети. На этом этапе узел лишь предъявил эти байты.
Аутентификация узла по-прежнему требует проверки CertificateVerify, цепочки доверия,
имени узла и Finished. `StepOutput.is_connected()`
сообщает, породил ли шаг установленное соединение.

Чтобы закодировать серверное сообщение Certificate, передайте записи DER в нужном
порядке в `CertificateMessage.server_chain`. Кодировщик формирует пустой
контекст запроса и пустые списки расширений для каждой записи.

Подпись вычисляется над данными:

```
64 × 0x20 (заполнение пробелами)
|| context_string
|| 0x00
|| Transcript-Hash(вплоть до Certificate включительно)
```

Контекстные строки:

- `"TLS 1.3, server CertificateVerify"` (сервер → клиент)
- `"TLS 1.3, client CertificateVerify"` (клиент → сервер, mTLS)

Сообщение `CertificateVerify` содержит:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 запрещает SHA-1 и PKCS#1 v1.5 для CertificateVerify;
допустимы только схемы RSA-PSS, ECDSA-SHA2 и Ed25519/Ed448.
Это контролирует метод `SignatureScheme.is_valid_for_certificate_verify()`.

## Полный цикл ClientHello → Finished {#clienthello-finished-round-trip}

Полный цикл 1-RTT (без HRR, без возобновления):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [расширения grease]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [прочие]
← Certificate
← CertificateVerify
← Finished

→ [необязательная фиктивная запись ChangeCipherSpec для middlebox]
→ Finished
→ (данные приложения)

← NewSessionTicket × N   (сервер может отложить их отправку)
```

Приложение A RFC 8448 фиксирует побайтово точный транскрипт для этого потока —
см. [`rfc8448_simple_1rtt`](#references). Приложение B охватывает вариант
с возобновлением / 0-RTT; Приложение C — вариант с HRR.

## После рукопожатия {#post-handshake}

- **KeyUpdate (§4.6.3):** запрос ротации ключей; узел ДОЛЖЕН ответить
  собственным сообщением KeyUpdate. Обе стороны выводят секреты трафика следующего поколения
  через `HKDF-Expand-Label(current, "traffic upd", "", len)`.
  Теорема V2 закрывает обязательство монотонности (см.
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** сервер выпускает материал для возобновления,
  привязанный к мастер-секрету; может содержать расширение `early_data`,
  объявляющее `max_early_data_size` для 0-RTT.
- **CertificateRequest (§4.6.2):** взаимная аутентификация после рукопожатия —
  расширение `post_handshake_auth` клиента включает поддержку во время ClientHello.

Функции `issue_post_handshake_ticket` и `issue_post_handshake_tickets` из `core.net.tls13.handshake.ticket_issuer`
принимают беззнаковую метку времени Unix в секундах в качестве последнего аргумента. Сервер
сохраняет эту метку времени внутри зашифрованного билета. Каждый билет использует свежую
энтропию ОС для обфускатора возраста и одноразового номера (nonce). При сбое энтропии ОС
выпуск прекращается до возврата какого-либо билета. Клиент фиксирует своё
локальное время получения с помощью монотонного `Instant` при создании сессии.

`client_session_from_nst` создаёт клиентскую сессию из полученного
`NewSessionTicket`. Вызовите `offer_identity(now)` на этой сессии, чтобы получить её
непрозрачный идентификатор и текущий замаскированный возраст. Эмитент аутентифицирует срок жизни,
маску возраста, время выпуска и лимит ранних данных в зашифрованном билете.
Максимальный срок жизни составляет семь дней. Нулевой срок жизни отключает возобновление.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` возвращает
`Result<ResumedSession, ResumeVerifyError>`, где `selected_identity()` даёт
индекс выбранного идентификатора (с нуля), а `early_data_limit()` — лимит байт
для ранних данных. Разница в возрасте более десяти секунд допускает возобновление
за 1-RTT с нулевым лимитом ранних данных. Получить ранние данные может только
первый предложенный идентификатор. Серверу по-прежнему нужна защита от повторного
воспроизведения на уровне развёртывания, прежде чем принимать 0-RTT. Несовпадающий
связыватель у выбранного билета приводит к провалу рукопожатия с ошибкой
`ResumeVerifyError.BinderMismatch`. Верификатор пропускает просроченные билеты,
время выпуска из будущего и устаревшие форматы билетов, не содержащие
аутентифицированного срока жизни.

## Ссылки {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
