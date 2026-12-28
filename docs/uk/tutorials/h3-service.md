---
sidebar_position: 5
title: Створіть верифікований сервіс HTTP/3
description: Наскрізний посібник — налаштування сертифіката TLS 1.3, прив'язка QUIC-сервера, обробка запитів, потокова передача та спостережуваність — на чистому стеку Verum Weft і HTTP/3.
locale: "uk"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/uk/docs/tutorials/h3-service"
---

# Створіть верифікований сервіс HTTP/3 {#build-a-verified-http-3-service}

:::note{title="Покриття транспорту"}
Сервер приймає зашифровані потоки QUIC на своєму UDP-сокеті. Клієнт, що довіряє сертифікату, може узгодити `h3`, надіслати кілька запитів і отримати відповідь у кожному потоці запиту.
:::

**Час: 75 хвилин. Передумови: [Привіт, світе](/uk/docs/getting-started/hello-world),
[Рецепт HTTP/3-сервера](/uk/docs/cookbook/h3-server), [Патерни уточнень](/uk/docs/cookbook/refinements).**

Ми створимо `tickr` — компактний сервіс HTTP/3 із кінцевими точками
перевірки працездатності та метрик Prometheus, а також валідованою
кінцевою точкою підписки. У процесі ми:

- Згенеруємо самопідписаний сертифікат TLS 1.3 Ed25519 і налаштуємо
  `ServerOptions`.
- Прив'яжемо `H3Server` і реалізуємо `H3Handler` над `H3Request` та
  `H3Response`.
- Змоделюємо теми підписок як типи-уточнення (не звичайні рядки).
- Реалізуємо потокові тіла відповідей за допомогою `H3StreamingResponse`,
  `H3StreamWriter` і `H3DataSink`.
- Відкриємо метрики Prometheus через `WeftMetricsRegistry` і `MetricsLayer`
  та з'єднаємо застосунки Weft з HTTP/3 через `WeftH3Server`.

Увесь стек написаний чистим Verum — без жодної зовнішньої бібліотеки TLS чи QUIC.
Кожен мережевий байт проходить через `core.net.tls13.handshake`,
`core.net.quic.frame` та `core.net.h3.qpack`, що спираються на теореми
верифікації V1–V10.

## Швидкий старт {#quick-start}

Перевірте чистий обробник маршрутів HTTP/3 сервісу `tickr` і тип-уточнення
предметної області `TopicName` автономно, перш ніж підключати TLS та UDP-сокети:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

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

[language]
profile = "application"
```

Стандартна бібліотека `core` вбудована в інструментарій (`verum new` також за
замовчуванням додає `stdlib = "0.1"` до `[dependencies]` для фіксації версії
в маніфесті, але модулі `core.*` розв’язуються автоматично без додавання
зайвих залежностей).

## 2. Самопідписаний сертифікат {#2-self-signed-certificate}

Згенеруйте сертифікат TLS 1.3 і приватний ключ із підписом Ed25519 —
типовим алгоритмом підпису, якому надає перевагу рукостискання TLS 1.3
у Verum (`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Це створить `tls/cert.pem` (односертифікатний ланцюжок) і `tls/key.pem`
(приватний ключ Ed25519). Перевірте командою
`openssl x509 -in tls/cert.pem -noout -text` — алгоритм підпису читається як
`ED25519`, а обидва SAN-записи вказані в переліку. Для промислових розгортань
отримуйте сертифікати, підписані центром сертифікації (наприклад, через
зовнішній клієнт ACME), і завантажуйте ланцюжок PEM за допомогою
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Предметні типи {#3-domain-types}

Підписки адресуються за назвою теми. Теми мають бути ASCII-ідентифікаторами
в нижньому регістрі довжиною від 1 до 64 байтів — змоделюйте це як
тип-уточнення, щоб неприпустимі рядки відхилялися на межі системи:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Щойно `TopicName` сконструйовано, нижчим обробникам не потрібно повторно
його валідувати — уточнення подорожує разом із типом.

## 4. Каркас сервера {#4-server-scaffold}

Побудуйте `ServerOptions` із DER-ланцюжком сертифікатів, починаючи з кінцевого
(leaf-first) (завантаженим через `Certificate.from_pem_chain` і перетвореним
за допомогою `.der_bytes()`), та `Heap<dyn CertSigner>`, який підписує
транскрипт рукостискання TLS 1.3. Із цими параметрами `H3Server.bind`
відкриває UDP-сокет:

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

Синхронний зворотний виклик `fn(H3Request) -> H3Response` можна передати до
`server.run`. Для асинхронних обробників реалізуйте `H3Handler.serve` і
передайте `Heap<dyn H3Handler>` до `server.run_with`.

`H3Request` зберігає свої поля приватними та передає володіння через
`req.into_parts()` (або позичає корисне навантаження через `req.body_bytes()`).
`H3Response` надає `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` та ланцюжковий метод
`.with_header(name: Text, value: Text)`:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Потокові відповіді {#6-streaming-responses}

:::caution{title="Буферизований H3Handler.serve проти потокового H3StreamingResponse"}
`H3Handler.serve` повертає буферизовану `H3Response`, яка володіє повним
тілом відповіді у вигляді `List<Byte>`. Довгоживучі або фрагментовані тіла —
наприклад Server-Sent Events або великі завантаження — використовують
`H3StreamingResponse`, `H3StreamWriter` та `H3DataSink` із `core.net.h3.streaming`.
Модуль також постачає `BytesWriter` (обгортає `List<Byte>` у власності) і
`CallbackWriter` (витягує фрагменти зі зворотного виклику `fn() -> Maybe<List<Byte>> + Send`).
:::

Реалізуйте `H3StreamWriter`, щоб віддавати події SSE до `H3DataSink` зі
зворотним тиском керування потоком:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Зворотний тиск {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` повертає записувач
(`H3DataSink`) і дескриптор транспорту (`H3DataDrain`), що поділяють одне
байтове вікно. Записувач приймає позичений зріз через `write`, текст UTF-8
через `write_text` або список байтів у власності через `write_chunk`. Коли
вхідні дані перевищують доступний кредит, записувач ставить префікс у чергу
та очікує на додатковий кредит.

Транспорт викликає `take_pending()`, щоб послідовно вибрати байти з черги.
Після запису їх у потік QUIC він повертає кредит через `acknowledge(count)`.
Скасування стоку (`drain`) або його `CancellationToken` змушує очікувальний
записувач повернути `Result.Err(H3Error.StreamCancelled)`.

Адаптер HTTP/3 у Weft використовує це вікно під час видачі потокових
відповідей, а потім надсилає трейлери й закриває потік, щойно записувач
поверне `Result.Ok(())`.

## 8. Спостережуваність та інтеграція з Weft {#8-observability-and-weft-integration}

Метрики збираються через `core.net.weft.metrics`:
`WeftMetricsRegistry` відстежує іменовані лічильники (`counter`) та
мілісекундні гістограми затримок (`histogram`), рендерить текстовий формат
Prometheus через `render_prometheus()` і надає детерміновані знімки через
`counter_snapshot()` і `histogram_snapshot()`.

Коли обслуговуєте `Handler` або `Router` Weft поверх HTTP/3, обгорніть його
в `MetricsLayer` і змонтуйте на `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Трасування на рівні мережевого протоколу розходяться через `core.tracing` —
обробка пакетів QUIC, етапи рукостискання TLS та оновлення таблиці QPACK
генерують спани без додаткового інструментування всередині коду обробників.

## 9. Протестуйте {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# В іншому терміналі — через curl із підтримкою HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Прапорець `--http3-only` примусово вмикає шлях QUIC + HTTP/3. Кожен
мережевий байт проходить через модулі TLS 1.3, QUIC і QPACK на чистому
Verum, які відповідають тестовим векторам Додатка A RFC 9001 для сумісності
зі стандартними клієнтами HTTP/3.

## 10. Що верифіковано, а що ні {#10-what-s-verified-what-isn-t}

Інваріанти протоколу, підкріплені покриттям теоремами:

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

- Валідація схеми тем і корисного навантаження (типи-уточнення допомагають, і
  предикати визначаєте саме ви).
- Авторизація (впровадьте `using [Auth]` із `core.context.standard` або
  забезпечуйте перевірки доступу у своєму обробнику чи проміжному шарі).
- Семантика зберігання, якщо ви зберігаєте стан підписок.

## Дивіться також {#see-also}

- [Книга рецептів HTTP/3-сервера](/uk/docs/cookbook/h3-server) — стисліший
  варіант цього прикладу.
- [Пакети QUIC](/uk/docs/stdlib/net/quic/packets) — мережевий формат,
  якому відповідає кожен надісланий байт.
- [Рукостискання TLS 1.3](/uk/docs/stdlib/net/tls/handshake) — що відбувається
  під час першого обміну пакетами.
- [Верифікація → рефлексія уточнень](/uk/docs/verification/refinement-reflection)
  — як перевіряються наведені вище теореми.
