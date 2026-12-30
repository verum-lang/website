---
sidebar_position: 2
title: "Рукопожатие TLS 1.3 (RFC 8446 §4)"
description: "Конечные автоматы рукопожатия клиента и сервера с типизированными состояниями, форматы сообщений, свёртывание транскрипта и проверка сеансовых билетов."
status: partial
status_detail: "Наборы core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} и зонтичный набор tls13 проходят в интерпретаторе; core-tests/net/tls13/handshake/client_sm остаётся непроверенным, а паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/ru/docs/stdlib/net/tls/handshake"
---

# Рукопожатие TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

Модуль `core.net.tls13.handshake` определяет сообщения, кодеки, хеш транскрипта
и конечные автоматы рукопожатия клиента и сервера TLS 1.3. Клиент потребляет
каждое декодированное сообщение рукопожатия через `ClientSm.on_handshake` и
возвращает следующее состояние вместе со значением `StepOutput` (либо ошибку
`TlsError`).

## Быстрый старт {#quick-start}

Создайте и провалидируйте запись идентификатора pre-shared key (PSK) TLS 1.3 для возобновления сеанса:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Типизированный конечный автомат {#typed-state-machine}

Каждый вариант `ClientSm` хранит точное состояние, необходимое для следующего
допустимого сообщения рукопожатия:

```verum
// Каждый вариант имеет суффикс `Sm`, чтобы варианты суммы не конфликтовали
// с базовыми типами записей состояний.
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

- `ClientSm.start()` получает эфемерные ключевые пары из `LocalDhePool`.
  Приложения, предоставляющие собственную генерацию ключей, передают
  `&mut dyn DhePool` в `start_with_key_pool`. `DheKeyPair.from_x25519_secret`
  вычисляет открытую половину из свежего секретного ключа, переданного вызывающей
  стороной.
- `ServerConfig.new` принимает цепочку сертификатов DER (от листового к
  корневому), `Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, допустимые значения
  `NamedGroup`, предпочтения ALPN и значения `CipherSuite`. Каждое рукопожатие
  формирует свежее `ServerHello.random` и запрашивает собственную эфемерную
  ключевую пару из настроенного пула.
- `ServerSm` принимает `ClientHello`, отправляет серию серверных сообщений
  (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`,
  `Finished`) и проверяет клиентское `Finished` перед переходом к
  установленному сеансу.

:::note{title="Примечание по интерпретатору для динамических дескрипторов CertSigner"}
Интерпретатор в настоящее время сообщает об ошибке при освобождении последнего
владеемого дескриптора динамически реализованного `CertSigner`.
:::

## Таблица сообщений рукопожатия {#handshake-message-table}

| Код типа | Сообщение | Модуль | Раздел RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (синтетический дайджест HRR) | `handshake.transcript` | §4.4.1 |

Каждое сообщение рукопожатия использует общую 4-байтовую обёртку:

```text
[msg_type u8] [length u24] [body ...]
```

Вспомогательные функции с префиксом длины (`vec_u8`, `vec_u16`, `vec_u24` в
`handshake.codec`) резервируют место под префикс в выходном буфере и
записывают длину после возврата из синхронного замыкания-писателя; тело,
превышающее разрядность префикса, возвращает `CodecError.Overflow`, а сбой
писателя оставляет уже записанные байты в буфере.

### Предложения PSK и разрешение SNI {#psk-offers-and-sni-resolution}

- **Предложения PSK (`handshake.psk`)**: создайте каждую идентичность через
  `PskIdentity.new(identity, age)` (1–65 535 байт) и соберите предложение с
  помощью `OfferedPsks.new(identities, binders)`. `encode_binders` записывает
  1-байтовые длины для каждого 32–255-байтового связующего (binder). Пустые
  предложения, связующие короче 32 байт или несовпадение их количества
  возвращают `CodecError.InvalidValue`.
- **Разрешение SNI (`handshake.sni_resolver`)**: настройте `ExactMatchResolver`
  через `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (шаблон
  должен начинаться с `*.`) и `with_default(identity)`, объединив цепочки от
  листового сертификата с подписантом через `ServerIdentity.new(chain, signer)`.
  Точные имена хостов имеют приоритет над одноуровневыми масками, а те — над
  идентичностью по умолчанию; несовпавшие или отсутствующие имена возвращают
  `SniResolveError.NoMatch` или `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // совместимость с промежуточными узлами (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Требования совместимости с промежуточными узлами (middlebox), заполняемые `ClientSm` и проверяемые при получении `ServerHello` (`encode_client_hello` записывает поля в том виде, в каком они переданы):

- `legacy_version` всегда равно `0x0303`; TLS 1.3 (`0x0304`) согласуется в
  расширении `supported_versions`.
- `legacy_compression_methods` всегда равно `[0x00]`.
- `legacy_session_id` возвращается сервером эхом в поле `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` и сигнальные маркеры понижения версии {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` и `HelloRetryRequest` имеют одинаковый сетевой формат. Сервер
сигнализирует о повторной попытке, устанавливая `ServerHello.random` в
фиксированный 32-байтовый дайджест SHA-256 строки `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Используйте `is_hello_retry_request(&server_hello)`, чтобы отличить HRR от
обычного `ServerHello`.

Согласно RFC 8446 §4.1.3, сервер с поддержкой TLS 1.3, согласующий TLS 1.2
или 1.1, помещает 8-байтовый маркер в конец `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` обнаруживает оба маркера и прерывает соединение с `TlsError.ProtocolVersion`.

## Хеш транскрипта (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` накапливает каждый байт сообщений рукопожатия начиная с
`ClientHello1`. `Transcript.snapshot()` возвращает владеемый `List<Byte>` длиной
32 байта для `HashKind.Sha256` или 48 байт для `HashKind.Sha384` без изменения
состояния работающего хешера. При получении `HelloRetryRequest` метод
`Transcript.reseed_for_hrr()` заменяет работающий хешер новым экземпляром,
инициализированным синтетическим фреймом `message_hash`:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC сообщения `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` — это секрет трафика рукопожатия отправителя
(`client_handshake_traffic_secret` или `server_handshake_traffic_secret`). Оба
конечных автомата проверяют точную длину дайджеста и сравнивают `verify_data`
за постоянное время. После проверки клиентского `Finished` серверный автомат
`ServerSm` разделяет согласованный сеанс со своим выходным значением завершения,
чтобы прикладные секреты трафика оставались доступны после освобождения
конечного автомата.

## `Certificate` и `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

После обработки серверного сообщения `Certificate` метод
`WaitCertVerify.received_certificate()` заимствует разобранный листовой
сертификат, а `received_chain_der()` заимствует сырые записи DER в порядке
следования по сети. Аутентификация партнёра не завершена до успешного
выполнения `CertificateVerify`, проверки цепочки доверия и имени хоста, а также
`Finished`; завершение рукопожатия сообщает `StepOutput.is_connected()`.

Для кодирования серверной цепочки передайте записи DER (начиная с листового)
в `CertificateMessage.server_chain`, который формирует пустой контекст запроса и
пустые расширения для каждой записи.

`CertificateVerify` подписывает:

```text
64 * 0x20 (пробел ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(вплоть до Certificate включительно)
```

Контекстные строки: `"TLS 1.3, server CertificateVerify"` (от сервера к клиенту)
и `"TLS 1.3, client CertificateVerify"` (от клиента к серверу). Согласно RFC 8446
§4.4.3, SHA-1 и RSA PKCS#1 v1.5 запрещены в `CertificateVerify`; это правило
проверяется методом `SignatureScheme.is_valid_for_certificate_verify()`.

## Полный обмен за 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [расширения GREASE]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [необязательный ChangeCipherSpec для совместимости с middlebox]
-> Finished
-> (прикладные данные)

<- NewSessionTicket * N
```

## Сообщения после рукопожатия и возобновление по билетам {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: обновляет прикладные ключи трафика через
  `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: функции
  `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}`
  принимают беззнаковую метку времени Unix (в секундах) последним аргументом,
  аутентифицируют время жизни, маску возраста, время выпуска и лимит ранних
  данных внутри зашифрованного билета с использованием свежей энтропии ОС
  (отказывая безопасно при сбое энтропии) и отклоняют `lifetime_seconds > 604_800`
  (7 дней) с ошибкой `IssueError.Ticket(TicketError.MalformedTicket)` (время
  жизни `0` отключает возобновление).
- **Клиентское состояние возобновления (`handshake.resumption`)**:
  `client_session_from_nst` создаёт `ClientSession`, записывающий локальное
  монотонное время получения; `offer_identity(now)` вычисляет непрозрачную
  идентичность и обфусцированный возраст билета.
- **Серверная проверка PSK (`handshake.resume_verify`)**:
  `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` возвращает
  `Result<ResumedSession, ResumeVerifyError>`, предоставляя `selected_identity()`
  (индекс с 0) и `early_data_limit()`. Расхождение возраста свыше 10 секунд
  допускает возобновление за 1-RTT с нулевым лимитом ранних данных; ранние
  данные может получать только идентичность с индексом `0`, причём сервер
  по-прежнему обязан обеспечивать защиту от повторов
  (`core.net.tls13.handshake.zero_rtt_antireplay`). Несовпадение связующего
  приводит к ошибке `ResumeVerifyError.BinderMismatch`, а просроченные,
  выписанные будущим числом или устаревшие неаутентифицированные билеты
  пропускаются.

## См. также {#see-also}

- [Обзор `core.net.tls13`](/ru/docs/stdlib/net/tls/) — карта модулей и таблица соответствия.
- [Расширения (RFC 8446 §4.2)](/ru/docs/stdlib/net/tls/extensions) — контексты носителей и сетевые форматы.
- [Схема выработки ключей (RFC 8446 §7)](/ru/docs/stdlib/net/tls/keyschedule) — цепочка вывода секретов.
- [Уровень записей (RFC 8446 §5)](/ru/docs/stdlib/net/tls/record-layer) — AEAD-фрейминг и `HandshakeReassembler`.
