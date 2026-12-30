---
sidebar_position: 2
title: "Рукостискання TLS 1.3 (RFC 8446 §4)"
description: "Типізовані автомати станів рукостискання клієнта та сервера, формати повідомлень, згортання транскрипту та верифікація сесійних квитків."
status: partial
status_detail: "Набори core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} і парасольковий набір tls13 проходять під інтерпретатором; core-tests/net/tls13/handshake/client_sm залишається неперевіреним, а паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/uk/docs/stdlib/net/tls/handshake"
---

# Рукостискання TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` визначає повідомлення, кодеки, хеш транскрипту та автомати станів рукостискання клієнта і сервера TLS 1.3. Клієнт споживає кожне декодоване повідомлення рукостискання через `ClientSm.on_handshake` і повертає наступний стан разом зі значенням `StepOutput` (або `TlsError`).

## Швидкий старт {#quick-start}

Створіть і перевірте запис ідентифікатора попередньо спільного ключа (PSK) TLS 1.3 для відновлення сесії:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Типізований автомат станів {#typed-state-machine}

Кожен варіант `ClientSm` зберігає точний стан, необхідний для наступного допустимого повідомлення рукостискання:

```verum
// Кожен варіант має суфікс `Sm`, щоб варіанти суми не конфліктували
// з базовими типами записів станів.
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

- `ClientSm.start()` отримує ефемерні пари ключів із `LocalDhePool`. Застосунки, що надають власну генерацію ключів, передають `&mut dyn DhePool` до `start_with_key_pool`. `DheKeyPair.from_x25519_secret` виводить відкриту половину зі свіжого приватного ключа, наданого викликачем.
- `ServerConfig.new` приймає ланцюжок сертифікатів DER у порядку від листка до кореня, `Heap<dyn CertSigner>`, `Heap<dyn DhePool>`, прийнятні значення `NamedGroup`, пріоритети ALPN та значення `CipherSuite`. Кожне рукостискання бере свіжий `ServerHello.random` і запитує власну ефемерну пару ключів із налаштованого пулу.
- `ServerSm` споживає `ClientHello`, видає серверну послідовність (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) та перевіряє `Finished` клієнта перед переходом до підключеної сесії.

:::note{title="Примітка інтерпретатора щодо динамічних дескрипторів CertSigner"}
Інтерпретатор наразі повідомляє про помилку при звільненні останнього власницького дескриптора динамічно реалізованого `CertSigner`.
:::

## Таблиця повідомлень рукостискання {#handshake-message-table}

| Код типу | Повідомлення | Модуль | Розділ RFC 8446 |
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
| `254` | `message_hash` (синтетичний дайджест HRR) | `handshake.transcript` | §4.4.1 |

Кожне повідомлення рукостискання використовує спільну 4-байтову обгортку:

```text
[msg_type u8] [length u24] [body ...]
```

Допоміжні функції з префіксом довжини (`vec_u8`, `vec_u16`, `vec_u24` у `handshake.codec`) резервують місце під префікс у вихідному буфері та заповнюють довжину після повернення синхронного замикання записувача; тіло, що перевищує ширину префікса, повертає `CodecError.Overflow`, а записувач із помилкою залишає вже записані байти в буфері.

### Пропозиції PSK та розв’язання SNI {#psk-offers-and-sni-resolution}

- **Пропозиції PSK (`handshake.psk`)**: конструюйте кожну ідентичність через `PskIdentity.new(identity, age)` (1–65 535 байтів) і збирайте пропозиції через `OfferedPsks.new(identities, binders)`. `encode_binders` записує 1-байтову довжину для кожного 32–255-байтового зв’язувача (binder). Порожні пропозиції, зв’язувачі коротші за 32 байти або невідповідність кількості завершуються з `CodecError.InvalidValue`.
- **Розв’язання SNI (`handshake.sni_resolver`)**: налаштуйте `ExactMatchResolver` через `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (шаблон повинен починатися з `*.`) та `with_default(identity)`, поєднуючи ланцюжки від листка до кореня з підписувачем через `ServerIdentity.new(chain, signer)`. Точні імена хостів мають пріоритет над однорівневими масками, які мають пріоритет над типовим значенням; незіставлені або відсутні імена дають `SniResolveError.NoMatch` чи `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // сумісність із проміжними вузлами (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Вимоги сумісності з проміжними вузлами, які заповнює `ClientSm` і перевіряє на `ServerHello` (`encode_client_hello` записує поля так, як їх передано):

- `legacy_version` завжди дорівнює `0x0303`; TLS 1.3 (`0x0304`) узгоджується в розширенні `supported_versions`.
- `legacy_compression_methods` завжди дорівнює `[0x00]`.
- `legacy_session_id` віддзеркалюється сервером у `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` та сигнальні значення пониження {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` і `HelloRetryRequest` поділяють той самий дротовий формат. Сервер сигналізує про повторну спробу, встановлюючи `ServerHello.random` у фіксований 32-байтовий дайджест SHA-256 від `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Використовуйте `is_hello_retry_request(&server_hello)`, щоб відрізнити HRR від звичайного `ServerHello`.

Згідно з RFC 8446 §4.1.3, сервер із підтримкою TLS 1.3, що узгоджує TLS 1.2 або 1.1, розміщує 8-байтове сигнальне значення наприкінці `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` виявляє будь-яке з цих значень і перериває рукостискання з `TlsError.ProtocolVersion`.

## Хеш транскрипту (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` накопичує кожен байт повідомлень рукостискання починаючи з `ClientHello1`. `Transcript.snapshot()` повертає власний `List<Byte>` на 32 байти для `HashKind.Sha256` або 48 байтів для `HashKind.Sha384` без мутування активного хешера. При `HelloRetryRequest` виклик `Transcript.reseed_for_hrr()` замінює поточний хешер новим екземпляром, ініціалізованим синтетичним фреймом `message_hash`:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` — це секрет трафіку рукостискання сторони, що записує (`client_handshake_traffic_secret` або `server_handshake_traffic_secret`). Обидва автомати станів перевіряють точну довжину дайджесту та порівнюють `verify_data` за сталий час. Після перевірки `Finished` клієнта `ServerSm` поділяє узгоджену сесію зі своїм результатом завершення, тож секрети прикладного трафіку залишаються доступними після звільнення автомата станів.

## `Certificate` та `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Після обробки серверного повідомлення `Certificate` метод `WaitCertVerify.received_certificate()` запозичує розібраний листковий сертифікат, а `received_chain_der()` запозичує сирі записи DER у дротовому порядку. Автентифікація співрозмовника не завершена, доки не пройдуть `CertificateVerify`, валідація ланцюга довіри/імені хоста та `Finished`; `StepOutput.is_connected()` повідомляє, коли рукостискання завершилося.

Щоб закодувати серверний ланцюжок, передайте записи DER у порядку від листка до кореня в `CertificateMessage.server_chain`, яка формує порожній контекст запиту та порожні розширення для кожного запису.

`CertificateVerify` підписує:

```text
64 * 0x20 (ASCII space)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

Рядки контексту — `"TLS 1.3, server CertificateVerify"` (від сервера до клієнта) та `"TLS 1.3, client CertificateVerify"` (від клієнта до сервера). Згідно з RFC 8446 §4.4.3, SHA-1 і RSA PKCS#1 v1.5 заборонені в `CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` забезпечує дотримання цього правила.

## Повний цикл обміну 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [опційний ChangeCipherSpec для сумісності з проміжними вузлами]
-> Finished
-> (дані застосунку)

<- NewSessionTicket * N
```

## Повідомлення після рукостискання та відновлення за квитками {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: оновлює ключі прикладного трафіку через `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` приймають беззнакову позначку часу Unix (у секундах) як останній аргумент, автентифікують час життя, маску віку, час видачі та ліміт ранніх даних усередині зашифрованого квитка з використанням свіжої ентропії ОС (завершуючись безпечною відмовою при збої ентропії) та відхиляють `lifetime_seconds > 604_800` (7 днів) із помилкою `IssueError.Ticket(TicketError.MalformedTicket)` (час життя `0` вимикає відновлення).
- **Стан відновлення клієнта (`handshake.resumption`)**: `client_session_from_nst` будує `ClientSession`, записуючи локальний монотонний час отримання; `offer_identity(now)` обчислює непрозору ідентичність та обфускований вік квитка.
- **Серверна верифікація PSK (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` повертає `Result<ResumedSession, ResumeVerifyError>`, надаючи `selected_identity()` (0-базований індекс) і `early_data_limit()`. Розбіжність віку понад 10 секунд допускає 1-RTT відновлення з нульовим лімітом ранніх даних; ранні дані може отримувати лише ідентичність з індексом `0`, а сервери однаково мають забезпечувати захист від повторів (`core.net.tls13.handshake.zero_rtt_antireplay`). Невідповідність зв’язувача завершується з `ResumeVerifyError.BinderMismatch`, а прострочені, датовані майбутнім або застарілі неавтентифіковані квитки пропускаються.

## Див. також {#see-also}

- [Огляд `core.net.tls13`](/uk/docs/stdlib/net/tls/) — карта модулів і таблиця відповідності.
- [Розширення (RFC 8446 §4.2)](/uk/docs/stdlib/net/tls/extensions) — контексти носіїв і дротові формати.
- [Розклад ключів (RFC 8446 §7)](/uk/docs/stdlib/net/tls/keyschedule) — ланцюжок виведення секретів.
- [Рівень записів (RFC 8446 §5)](/uk/docs/stdlib/net/tls/record-layer) — фреймування AEAD і `HandshakeReassembler`.
