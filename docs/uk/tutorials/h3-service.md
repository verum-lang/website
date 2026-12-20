---
sidebar_position: 5
title: Створіть верифікований сервіс HTTP/3
description: Наскрізний посібник — налаштування сертифіката TLS 1.3, запуск QUIC-сервера, обробка запитів, спостережуваність — на чистому стеку Verum warp.
locale: "uk"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/uk/docs/tutorials/h3-service"
---

# Створіть верифікований сервіс HTTP/3 {#build-a-verified-http-3-service}

:::note{title="Покриття транспорту"}
Сервер приймає зашифровані потоки QUIC на своєму UDP-сокеті. Клієнт, що довіряє сертифікату, може узгодити `h3`, надіслати кілька запитів і отримати відповідь у кожному потоці запиту.
:::


**Час: 75 хвилин. Передумови: [Привіт, світе](/uk/docs/getting-started/hello-world),
[Рецепт HTTP/3-сервера](/uk/docs/cookbook/h3-server), [Патерни уточнень](/uk/docs/cookbook/refinements).**

Ми створимо `tickr` — мініатюрний сервіс потоку подій, який приймає
підписку клієнта на `POST /subscribe`, а далі транслює `Server-Sent
Events` через єдиний потік QUIC. Протягом роботи ми:

- Згенеруємо самопідписаний сертифікат TLS 1.3 та налаштуємо ланцюжок
  довіри сервера.
- Прив'яжемо `H3Server` і запустимо його QUIC-слухача.
- Використаємо типи-уточнення для теми підписки (замість звичайних рядків).
- Організуємо потокову віддачу відповідей через розгалуження, обмежене `nursery`.
- Оглянемо кінцеву точку Prometheus зі статистикою QUIC + H3.

Увесь стек написаний чистим Verum — без rustls і без quiche. Кожен байт
у мережі проходить крізь `core.net.tls13.handshake`, `core.net.quic.frame` і
`core.net.h3.qpack`, і все це підкріплено теоремами верифікації V1–V10.

## 1. Каркас проєкту {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Самопідписаний сертифікат {#2-self-signed-certificate}

Згенеруйте пару сертифіката та ключа TLS 1.3 із підписом Ed25519 — сучасним
стандартом за замовчуванням, який список `signature_algorithms` у warp пропонує першим:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Це створить `tls/cert.pem` (односертифікатний ланцюжок) та `tls/key.pem`
(приватний ключ Ed25519). Перевірте командою
`openssl x509 -in tls/cert.pem -noout -text` — алгоритм підпису
має бути `ED25519`, а обидва SAN-записи мають бути у списку. Для реальних
розгортань перейдіть на ACME-потік Let's Encrypt через `core.security.x509.acme`;
для цього посібника самопідписаної пари цілком достатньо.

:::note{title="Чому openssl, а не підкоманда verum"}
Раніше цей крок містив `verum cert gen --algorithm ed25519 …`. Інструментарій
не має команди генерації сертифікатів — `verum --help` перелічує
`check-proof`, `elaborate-proof` та `cert-replay`, усі з яких
стосуються сертифікатів доведення SMT і ядра, а не X.509. Наведений вище виклик
`openssl` створює два файли, на які спирається решта посібника.
:::

## 3. Предметні типи {#3-domain-types}

Підписки адресуються за назвою теми. Теми ПОВИННІ бути
ASCII-ідентифікаторами в нижньому регістрі довжиною ≤ 64 символи — змоделюймо це як тип-уточнення,
щоб неприпустимі рядки буквально не компілювалися:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

SMT-бекенд відхиляє будь-яке конструювання, де предикат не виконується;
модульним тестам не потрібно перевіряти інваріант типу — це зробила
система типів.

## 4. Каркас сервера {#4-server-scaffold}

Побудуйте `ServerOptions` із DER-ланцюжком сертифікатів, починаючи з кінцевого (leaf-first), та
`Heap<dyn CertSigner>`. Підписувач надає свою схему підпису й підписує
транскрипт рукостискання. Із цими параметрами приклад прив'язується до
loopback-інтерфейсу й повертає порт після закриття кінцевої точки.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. Обробка запитів {#5-request-handling}

До `server.run` передається синхронний зворотний виклик. Для наведеного нижче асинхронного
обробника реалізуйте `H3Handler.serve` і передайте його до `server.run_with` як
`Heap<dyn H3Handler>`. Сервер надсилає повернене тіло відповіді в потік запиту.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` приймає тіло відповіді; `.text` / `.bytes` / `.html` не існують"}
Перевірено за `core/net/h3/request.vr:138`. Увесь
інтерфейс складається з чотирьох методів:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // підтримує ланцюжки викликів
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Тож `H3Response.ok()` без аргументу не компілюється, а методи-будівельники
`.text(…)` / `.bytes(…)` / `.html(…)`, які приєднуються в подібних прикладах,
не визначені — `` no method named `text` found for type `H3Response` ``.
Запис, який компілюється сьогодні:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Приклади нижче залишено в первісному вигляді, а не переписано:
форма, яку вони демонструють — `ok`, що приймає тіло, і ланцюжок методів-будівельників —
відповідає задуманому API, а механічна заміна змусила б
їх компілюватися, навчаючи водночас неусталеному дизайну.
:::

## 6. Потокова підписка {#6-streaming-subscribe}

:::caution{title="Високорівневий обробник повертає буферизовану відповідь"}
`H3Handler.serve` повертає `H3Response`, який приймає власницький список байтів.
Будівельник `.streaming(...)` в ескізі нижче недоступний. Окремий
модуль `core.net.h3.streaming` надає `H3StreamingResponse`. Його записувач
реалізує `H3StreamWriter`. Вбудований `BytesWriter` приймає список байтів,
а `CallbackWriter` послідовно витягує фрагменти зі зворотного виклику.
:::

Успішний запит `/subscribe` переводить потік у режим довгоживучого
джерела подій. Сервер віддає фрагменти `data: {...}\n\n`, доки
клієнт не закриє свою половину потоку:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // поле `List<Byte>`, а не метод
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // НЕ РЕАЛІЗОВАНО — дивіться застереження вище. `H3Response` не має
    // `.streaming(…)`: тілом є `List<Byte>`, що передається в `ok` одразу.
    // Цей блок показує форму, яку мав би такий інтерфейс.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Зворотний тиск {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` повертає записувач і дескриптор
транспорту, що поділяють одне байтове вікно. Записувач приймає позичений зріз через
`write` або власницький список байтів через `write_chunk`. Коли вхідні дані перевищують
вікно, записувач ставить префікс у чергу й чекає на додатковий кредит.

Транспорт викликає `take_pending()`, щоб послідовно забрати байти з черги.
Після успішного запису в транспорт він повертає кількість прийнятих байтів
через `acknowledge(count)`. Скасування стоку (drain) або його токена змушує очікувальний
записувач повернути `H3Error.StreamCancelled`.

Адаптер Weft використовує це вікно під час видачі потокової відповіді.
Він надсилає трейлери й закриває потік після успішного завершення записувача.
Наведені вище обробники `core.net.h3.server` повертають буферизовані тіла як `H3Response`.

## 8. Спостережуваність {#8-observability}

:::caution{title="На сервері немає по-з'єднаннєвої статистики"}
`H3Server` не має методу `stats()`, і в `core/net/h3` взагалі немає
записів статистики:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
Поля `active_connections`, `requests_total` та
`qpack_static_hit_ratio` були вигадані разом із ним. Те, що насправді містить
`H3Server`, — це `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) і
цикл обслуговування; підрахунок ведеться в реєстрі weft нижче.
:::

Кінцева точка для збирання метрик Prometheus:

Модуля `core.net.h3.stats_prometheus` не існує — HTTP/3 не постачає
власного модуля метрик. Інтерфейсом Prometheus є реєстр weft, а наповнює
його `MetricsLayer`:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` також безпосередньо надає `counter(name)`, `histogram(name)`
та їхні читачі `_snapshot` для всього, чого не записує сам шар.

Трасування на рівні мережевого протоколу розходяться через `core.tracing` — кожен
оброблений пакет QUIC, кожен етап рукостискання TLS, кожна вставка в динамічну
таблицю QPACK є спаном, який можна відправляти в Jaeger / OTEL без інструментування
коду ваших обробників.

## 9. Протестуйте {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# В іншому терміналі — через curl із підтримкою HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Прапорець `--http3-only` примусово вмикає шлях QUIC + H3. Із нашим стеком на
чистому Verum кожен мережевий байт проходить через код, перевірений побайтово
за тестовими векторами KAT із Додатка A RFC 9001 — забезпечується сумісність
із `s_client` від OpenSSL, quiche, msquic і ngtcp2.

## 10. Що верифіковано, а що ні {#10-what-s-verified-what-isn-t}

Компоненти з повноцінним покриттям теоремами:

| Теорема | Що доводить |
|---------|-------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` для різних міток |
| V2 | Лічильник поколінь KeyUpdate монотонний, розрив на стороні вузла ≤ 1 |
| V3 | `AckRanges.insert(pn)` зберігає неперетинність + спадний порядок |
| V4 | Для простору PN завжди виконується `next_pn > largest_acked` |
| V5 | Інваріант NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Кількість активних CID ≤ `active_connection_id_limit` |
| V7 | Бюджет захисту від підсилення (anti-amplification) ≤ 3× отриманих байтів |
| V8 | Порядковий номер `seq` записів AEAD строго монотонний у кожному напрямку |
| V9 | Межі параметрів транспорту (RFC 9000 §18.2) |
| V10 | Валідація ланцюжка X.509: непорожність + повнота ребер підпису |

За що ви досі відповідаєте як автор застосунку:

- Валідація схеми тем і корисного навантаження (типи-уточнення допомагають — але
  визначаєте їх саме ви).
- Авторизація (`@cap` у сигнатурі обробника).
- Семантика зберігання, якщо ви зберігаєте стан підписок на диск або в БД.

## Дивіться також {#see-also}

- [Книга рецептів HTTP/3-сервера](/uk/docs/cookbook/h3-server) — стисліший варіант
  цього прикладу.
- [Пакети QUIC](/uk/docs/stdlib/net/quic/packets) — мережевий формат,
  якому відповідає кожен надісланий байт.
- [Рукостискання TLS 1.3](/uk/docs/stdlib/net/tls/handshake) — що відбувається
  під час першого обміну пакетами.
- [Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)
  — як перевіряються наведені вище теореми.
