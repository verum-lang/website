---
sidebar_position: 2
title: "Рукостискання TLS 1.3 (RFC 8446 §4)"
description: "Типізовані автомати станів рукостискання клієнта та сервера, формати повідомлень і згортання транскрипту."
locale: "uk"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/uk/docs/stdlib/net/tls/handshake"
---

# Рукостискання TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` визначає повідомлення та стани рукостискання TLS 1.3.
Клієнт обробляє кожне декодоване повідомлення рукостискання через
`ClientSm.on_handshake` і повертає наступний стан або помилку TLS.

## Типізований автомат станів {#typed-state-machine}

Стан клієнта містить дані, необхідні для наступного повідомлення.

```verum
// Кожен варіант має суфікс `Sm` — голі імена позначають типи записів
// станів, і варіанти суми типів не повинні з ними конфліктувати.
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

`ClientSm.start()` отримує ефемерні пари ключів із `LocalDhePool`.
Застосунок із власним джерелом ефемерних ключів може передати `DhePool`
до `start_with_key_pool`. `DheKeyPair.from_x25519_secret` виводить
відкриту половину зі свіжого закритого ключа, наданого викликачем. Клієнт надсилає
кожну відкриту частку й зберігає відповідну закриту половину для ServerHello.
Коли вибрано X25519, клієнт QUIC може сформувати початковий політ (Initial flight), що містить
TLS ClientHello, його 32-байтове випадкове значення та 32-байтову відкриту частку X25519.
Цей шлях виконується в інтерпретаторі з вихідного коду та серіалізованого байткоду.

`ServerConfig.new` приймає ланцюжок сертифікатів у DER-форматі (починаючи з кінцевого), `Heap<dyn CertSigner>`,
`Heap<dyn DhePool>`, допустимі групи, пріоритети ALPN та набори шифрів.
Кожне серверне рукостискання генерує свіже значення `ServerHello.random`. З'єднання, що використовують
спільну політику, використовують той самий підписувач і запитують у налаштованого пулу власну
ефемерну пару ключів. Блокування пулу охоплює лише цей запит.

`ServerSm` очікує на ClientHello, формує свій політ повідомлень і перевіряє
клієнтський Finished перед тим, як повідомити про встановлену сесію.

## Таблиця повідомлень рукостискання {#handshake-message-table}

| Код типу | Повідомлення | Модуль | KAT |
|:--------:|--------------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | той самий | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | той самий | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | той самий | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | той самий | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | той самий | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | той самий | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | той самий | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | той самий | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | той самий | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (синтетичне, §4.4.1) | той самий | [`derive_secret_label_bytes`](#references) |

Кожне повідомлення кодується зі спільною 4-байтовою обгорткою:

```
[msg_type u8] [length u24] [body ...]
```

Цикл кодування → декодування перевіряється у
[`handshake_roundtrip`](#references) для всіх 10 варіантів, що генеруються.

Кодер резервує місце під довжину у вихідному буфері та заповнює його після успішного запису тіла.
У разі збою записувач зберігає вже додані байти. Занадто велике для свого префікса тіло
повертає `CodecError.Overflow`. Публічні функції `vec_u8`, `vec_u16` та
`vec_u24` потребують синхронного записувача.

Для пропозиції PSK створіть кожен ідентифікатор через `PskIdentity.new(identity, age)`,
а потім передайте ідентифікатори та відповідні зв'язувачі до `OfferedPsks.new`.
Обидва конструктори повертають `Result<..., CodecError>`. Ідентифікатор містить 1–65 535 байтів.
`encode_binders` записує один байт довжини для кожного зв'язувача розміром 32–255 байтів.
Порожня пропозиція, зв'язувач коротший за 32 байти або різна кількість ідентифікаторів і
зв'язувачів відхиляються з `CodecError.InvalidValue`.

Налаштуйте `ExactMatchResolver` із `core.net.tls13.handshake.sni_resolver` за допомогою
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` та
`with_default(identity)`. Кожен метод повертає налаштований розпізнавач; шаблон із
символом підстановки має починатися з `*.`, інакше `with_wildcard` залишає розпізнавач без змін.
`ServerIdentity.new(chain, signer)` зберігає разом ланцюжок сертифікатів (від кінцевого)
та бекенд підпису. Точний збіг хоста має пріоритет над шаблоном із символом підстановки,
який відповідає одній непорожній мітці. Значення за замовчуванням покриває невідповідні або відсутні
імена. Розпізнавач без відповідного запису чи значення за замовчуванням повертає
`SniResolveError.NoMatch` або `SniResolveError.NoSniProvided`.

Наразі інтерпретатор повідомляє про помилку під час звільнення останнього
власницького дескриптора до динамічно реалізованого `CertSigner`.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← сумісність із проміжними пристроями (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Особливості проходження проміжних пристроїв (middlebox), закладені в кодері:

- `legacy_version` завжди дорівнює `0x0303`; справжня версія передається в
  розширенні `supported_versions`.
- `legacy_compression_methods` завжди дорівнює `[0x00]`.
- `legacy_session_id` віддзеркалюється сервером у полі
  `legacy_session_id_echo`; типовим є 32-байтове значення.

## ServerHello та HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello та HRR мають однаковий дротовий формат. Сервер сигналізує
«запитано повторну спробу», встановлюючи поле `random` у фіксований 32-байтовий
SHA-256 геш від `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Визначення на боці клієнта: побайтово точне порівняння отриманого `random` із
`HRR_RANDOM`. Сервери ПОВИННІ надсилати саме це значення; див.
[`hrr_random_sentinel`](#references).

## Сигнальне значення зниження версії (§4.1.3) {#downgrade-sentinel-4-1-3}

Сервер із підтримкою TLS 1.3, змушений узгодити 1.2, має встановити останні
8 байтів `ServerHello.random` у сигнальне значення:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Клієнт із підтримкою 1.3 виявляє будь-яке з цих сигнальних значень у ServerHello 1.2 та
перериває з'єднання з `TlsError.ProtocolVersion`. Див.
[`version_codepoints`](#references).

## Геш транскрипту (§4.4.1) {#transcript-hash-4-4-1}

Єдиний поточний геш накопичує кожен байт повідомлень рукостискання від
`ClientHello1` до поточного моменту. `Transcript.snapshot()` повертає
власницький `List<Byte>` завдовжки 32 байти для SHA-256 або 48 байтів для SHA-384.
`HashKind` набору шифрів реалізує `Clone`. Клонування селектора
зберігає алгоритм для використання в транскрипті та розкладі ключів.
Викликачі можуть зберігати або змінювати знімок, доки транскрипт приймає
нові повідомлення. HelloRetryRequest повторно ініціалізує транскрипт синтетичним
записом `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` замінює поточний гешер новим
і передає йому 4-байтовий префікс + `Hash(CH1)`. Див.
[`transcript_surface`](#references).

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` — це секрет трафіку *відправника* на поточному етапі
(`client_handshake_traffic_secret` для клієнтського Finished,
`server_handshake_traffic_secret` для серверного). Тіло повідомлення
рукостискання Finished складається рівно з `verify_data` без жодного обрамлення
понад стандартну 4-байтову обгортку рукостискання.

Обидва автомати станів рукостискання перевіряють, що MAC має узгоджену довжину
гешу, і порівнюють його байти за сталий час. Після валідного клієнтського Finished
серверний автомат станів і результат його завершення спільно використовують узгоджену
сесію. Результат зберігає клієнтський і серверний секрети трафіку застосунку
після звільнення автомата станів.

Див. [`finished_mac`](#references) та [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Після серверного повідомлення Certificate `WaitCertVerify.received_certificate()`
позичає розібраний кінцевий сертифікат, а `received_chain_der()` позичає вихідні DER-записи
у дротовому порядку. На цьому етапі вузол уже надав ці байти.
Автентифікація вузла все ще потребує CertificateVerify, перевірок ланцюжка довіри та
імені хоста, а також верифікації Finished. `StepOutput.is_connected()`
повідомляє, чи призвів крок до встановленого з'єднання.

Щоб закодувати серверне повідомлення Certificate, передайте DER-записи у потрібному
порядку до `CertificateMessage.server_chain`. Кодер формує порожній
контекст запиту та порожні списки розширень для кожного запису.

Підпис обчислюється над:

```
64 × 0x20 (заповнення пробілами)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

Контекстні рядки:

- `"TLS 1.3, server CertificateVerify"` (сервер → клієнт)
- `"TLS 1.3, client CertificateVerify"` (клієнт → сервер, mTLS)

Повідомлення `CertificateVerify` містить:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 забороняє SHA-1 та PKCS#1 v1.5 для CertificateVerify;
припустимими є лише схеми RSA-PSS, ECDSA-SHA2 та Ed25519/Ed448.
Це забезпечує `SignatureScheme.is_valid_for_certificate_verify()`.

## Повний цикл ClientHello → Finished {#clienthello-finished-round-trip}

Повний 1-RTT обмін (без HRR, без відновлення):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [необов'язковий фіктивний ChangeCipherSpec для проміжних пристроїв]
→ Finished
→ (прикладні дані)

← NewSessionTicket × N   (сервер може надіслати їх із затримкою)
```

Додаток A RFC 8448 фіксує побайтово точний транскрипт для цього потоку —
див. [`rfc8448_simple_1rtt`](#references). Додаток B описує
варіант із відновленням / 0-RTT; Додаток C — варіант із HRR.

## Після рукостискання {#post-handshake}

- **KeyUpdate (§4.6.3):** запит на ротацію ключів; вузол ПОВИНЕН відповісти
  власним KeyUpdate. Обидві сторони виводять секрети трафіку наступного покоління
  через `HKDF-Expand-Label(current, "traffic upd", "", len)`.
  Теорема V2 знімає зобов'язання щодо монотонності (див.
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1):** сервер видає матеріал для відновлення сесії,
  прив'язаний до майстер-секрету; може містити розширення `early_data`,
  що оголошує `max_early_data_size` для 0-RTT.
- **CertificateRequest (§4.6.2):** взаємна автентифікація після рукостискання —
  розширення `post_handshake_auth` клієнта вмикає її на етапі ClientHello.

Функції `core.net.tls13.handshake.ticket_issuer`
`issue_post_handshake_ticket` та `issue_post_handshake_tickets` приймають
беззнаковий Unix-час у секундах останнім аргументом. Сервер
зберігає цей часовий штамп усередині зашифрованого квитка. Кожен квиток використовує свіжу
випадковість ОС для маскувальника віку та nonce. У разі збою ентропії ОС
випуск припиняється до того, як квиток може бути повернений. Клієнт фіксує
локальний час отримання за монотонним `Instant` під час створення сесії.

`client_session_from_nst` створює клієнтську сесію з отриманого
`NewSessionTicket`. Викличте `offer_identity(now)` для цієї сесії, щоб отримати її
непрозорий ідентифікатор і поточний замаскований вік. Видавець автентифікує час життя,
маску віку, час випуску та ліміт ранніх даних у зашифрованому квитку.
Максимальний час життя становить сім днів. Нульовий час життя вимикає відновлення.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` повертає
`Result<ResumedSession, ResumeVerifyError>`, де `selected_identity()` дає
індекс вибраного ідентифікатора (від 0), а `early_data_limit()` — байтовий ліміт
ранніх даних. Різниця у віці понад десять секунд допускає 1-RTT відновлення з
нульовим лімітом ранніх даних. Лише перший запропонований ідентифікатор може
отримувати ранні дані. Сервер усе одно потребує захисту від повторного
відтворення на рівні розгортання перед прийняттям 0-RTT. Невідповідний зв'язувач
на вибраному квитку зриває рукостискання з помилкою
`ResumeVerifyError.BinderMismatch`. Верифікатор пропускає прострочені квитки,
часи випуску з майбутнього та старіші формати квитків, що не містять
автентифікованого часу життя.

## Посилання {#references}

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
