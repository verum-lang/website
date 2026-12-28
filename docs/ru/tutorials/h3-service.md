---
sidebar_position: 5
title: Создание верифицированного HTTP/3-сервиса
description: Полное пошаговое руководство — настройка сертификата TLS 1.3, привязка QUIC-сервера, обработка запросов, потоковая передача и наблюдаемость — на чистом Verum-стеке Weft и HTTP/3.
locale: "ru"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/ru/docs/tutorials/h3-service"
---

# Создание верифицированного HTTP/3-сервиса {#build-a-verified-http-3-service}

:::note{title="Покрытие транспортного уровня"}
Сервер принимает зашифрованные потоки QUIC на своём UDP-сокете. Клиент, доверяющий сертификату, может согласовать `h3`, отправлять несколько запросов и получать ответ в каждом потоке запроса.
:::

**Время: 75 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[Рецепт HTTP/3-сервера](/ru/docs/cookbook/h3-server), [Паттерны типов-уточнений](/ru/docs/cookbook/refinements).**

Мы создадим `tickr` — компактный HTTP/3-сервис с конечными точками проверки
работоспособности и метрик Prometheus, а также с валидируемой конечной точкой
подписки. По ходу работы мы:

- Сгенерируем самоподписанный сертификат TLS 1.3 с ключом Ed25519 и настроим
  `ServerOptions`.
- Привяжем `H3Server` и реализуем `H3Handler` поверх `H3Request` и
  `H3Response`.
- Смоделируем темы подписки в виде типов-уточнений (а не обычных строк).
- Реализуем потоковые тела ответов с помощью `H3StreamingResponse`,
  `H3StreamWriter` и `H3DataSink`.
- Экспортируем метрики Prometheus через `WeftMetricsRegistry` и `MetricsLayer`
  и свяжем приложения Weft с HTTP/3 через `WeftH3Server`.

Весь стек написан на чистом Verum — без внешних библиотек TLS или QUIC.
Каждый байт в сети проходит через `core.net.tls13.handshake`,
`core.net.quic.frame` и `core.net.h3.qpack`, и всё это подкреплено теоремами
верификации V1–V10.

## Быстрый старт {#quick-start}

Проверьте чистый обработчик маршрутов HTTP/3 сервиса `tickr` и уточнённый
доменный тип `TopicName` автономно, прежде чем подключать TLS и UDP-сокеты:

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

## 1. Создание каркаса проекта {#1-scaffold}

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

Стандартная библиотека `core` встроена в инструментарий (`verum new` также по умолчанию записывает `stdlib = "0.1"` в `[dependencies]` для фиксации версии в манифесте, но модули `core.*` разрешаются автоматически без добавления дополнительных зависимостей).

## 2. Самоподписанный сертификат {#2-self-signed-certificate}

Сгенерируйте сертификат TLS 1.3 и закрытый ключ, подписанный Ed25519 —
алгоритмом подписи по умолчанию, который предпочитает рукопожатие TLS 1.3
в Verum (`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Эта команда создаёт `tls/cert.pem` (цепочку из одного сертификата) и
`tls/key.pem` (закрытый ключ Ed25519). Проверьте результат командой
`openssl x509 -in tls/cert.pem -noout -text` — алгоритм подписи должен
отображаться как `ED25519`, а оба SAN должны присутствовать в списке.
Для промышленных развёртываний выпускайте сертификаты, подписанные ЦС
(например, через внешний ACME-клиент), и загружайте PEM-цепочку с помощью
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Типы предметной области {#3-domain-types}

Подписки адресуются по имени темы. Темы должны быть строчными ASCII-строками
длиной от 1 до 64 байт — выразите это как тип-уточнение, чтобы недопустимые
строки отклонялись на границе:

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

После создания значения `TopicName` нижележащим обработчикам не нужно
повторно проверять его — уточнение переносится вместе с типом.

## 4. Каркас сервера {#4-server-scaffold}

Создайте `ServerOptions` с DER-цепочкой сертификатов (начиная с конечного
сертификата, загруженной через `Certificate.from_pem_chain` и преобразованной
через `.der_bytes()`) и `Heap<dyn CertSigner>`, который подписывает транскрипт
рукопожатия TLS 1.3. С этими параметрами `H3Server.bind` открывает UDP-сокет:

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

## 5. Обработка запросов {#5-request-handling}

Синхронный обратный вызов `fn(H3Request) -> H3Response` можно передать в
`server.run`. Для асинхронных обработчиков реализуйте `H3Handler.serve` и
передайте `Heap<dyn H3Handler>` в `server.run_with`.

`H3Request` хранит свои поля приватными и передаёт владение через
`req.into_parts()` (или заимствует полезную нагрузку через `req.body_bytes()`).
`H3Response` предоставляет `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` и цепочечный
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

## 6. Потоковые ответы {#6-streaming-responses}

:::caution{title="Буферизованный H3Handler.serve против потокового H3StreamingResponse"}
`H3Handler.serve` возвращает буферизованный `H3Response`, который владеет всем
своим телом в виде `List<Byte>`. Долгоживущие или порционные тела — такие как
Server-Sent Events или крупные загрузки — используют `H3StreamingResponse`,
`H3StreamWriter` и `H3DataSink` из `core.net.h3.streaming`. Модуль также
поставляет `BytesWriter` (оборачивающий владеемый `List<Byte>`) и
`CallbackWriter` (запрашивающий фрагменты из обратного вызова
`fn() -> Maybe<List<Byte>> + Send`).
:::

Реализуйте `H3StreamWriter`, чтобы отправлять события SSE в `H3DataSink` с
обратным давлением управления потоком:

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

## 7. Обратное давление {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` возвращает писатель
(`H3DataSink`) и транспортный дескриптор (`H3DataDrain`), разделяющие одно
байтовое окно. Писатель принимает заимствованный срез через `write`, текст
UTF-8 через `write_text` или владеемый список байт через `write_chunk`. Когда
входные данные превышают доступный кредит, писатель ставит префикс в очередь и
ожидает выделения дополнительного кредита.

Транспорт вызывает `take_pending()`, чтобы забирать поставленные в очередь байты
по порядку. После записи их в поток QUIC он возвращает кредит через
`acknowledge(count)`. Отмена дренажа или его `CancellationToken` заставляет
ожидающего писателя вернуть `Result.Err(H3Error.StreamCancelled)`.

Адаптер Weft для HTTP/3 использует это окно при отправке потоковых ответов,
а затем отправляет трейлеры и закрывает поток, как только писатель возвращает
`Result.Ok(())`.

## 8. Наблюдаемость и интеграция с Weft {#8-observability-and-weft-integration}

Метрики собираются через `core.net.weft.metrics`: `WeftMetricsRegistry`
отслеживает именованные счётчики (`counter`) и гистограммы миллисекундных
задержек (`histogram`), формирует текстовое представление Prometheus через
`render_prometheus()` и предоставляет детерминированные снимки через
`counter_snapshot()` и `histogram_snapshot()`.

При обслуживании `Handler` или `Router` Weft поверх HTTP/3 оберните его в
`MetricsLayer` и смонтируйте в `WeftH3Server` (`core.net.weft.h3`):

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

Трассировки сетевого уровня расходятся через `core.tracing` — обработка пакетов
QUIC, этапы рукопожатия TLS и обновления таблицы QPACK испускают спаны без
дополнительной инструментации внутри кода обработчиков.

## 9. Проверка в работе {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# В другом терминале — с помощью curl по HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Флаг `--http3-only` принудительно выбирает путь QUIC + HTTP/3. Каждый байт в
сети проходит через модули TLS 1.3, QUIC и QPACK на чистом Verum, которые
соответствуют тестовым векторам RFC 9001 Appendix A для совместимости со
стандартными клиентами HTTP/3.

## 10. Что верифицировано, а что нет {#10-what-s-verified-what-isn-t}

Инварианты протокола, подкреплённые покрытием теоремами:

| Теорема | Что она доказывает |
|---------|--------------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` для различных меток |
| V2 | Счётчик поколений `KeyUpdate` монотонен, расхождение с узлом ≤ 1 |
| V3 | `AckRanges.insert(pn)` сохраняет непересечение и убывающий порядок |
| V4 | В пространстве PN всегда выполняется `next_pn > largest_acked` |
| V5 | Инвариант NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Число активных CID ≤ `active_connection_id_limit` |
| V7 | Бюджет защиты от усиления ≤ 3× принятых байтов |
| V8 | Счётчик `seq` записи AEAD строго монотонен в каждом направлении |
| V9 | Границы транспортных параметров (RFC 9000 §18.2) |
| V10 | Проверка цепочки X.509: непустота + полнота рёбер подписей |

Что остаётся на ответственности автора приложения:

- Валидация схем тем и полезной нагрузки (типы-уточнения помогают, а
  предикаты задаёте вы).
- Авторизация (внедряйте `using [Auth]` из `core.context.standard` или
  выполняйте проверки доступа в обработчике/middleware).
- Семантика хранения, если вы сохраняете состояние подписок.

## См. также {#see-also}

- [Рецепты HTTP/3-сервера](/ru/docs/cookbook/h3-server) — более сжатая версия этого примера.
- [Пакеты QUIC](/ru/docs/stdlib/net/quic/packets) — сетевой формат, которому соответствует каждый отправленный байт.
- [Рукопожатие TLS 1.3](/ru/docs/stdlib/net/tls/handshake) — что происходит при первом обмене пакетами.
- [Верификация → рефлексия уточнений](/ru/docs/verification/refinement-reflection) — как проверяются перечисленные выше теоремы.
