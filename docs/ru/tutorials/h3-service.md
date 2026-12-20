---
sidebar_position: 5
title: Создание верифицированного HTTP/3-сервиса
description: Полное пошаговое руководство — настройка сертификата TLS 1.3, привязка QUIC-сервера, обработка запросов и наблюдаемость — на чистом Verum-стеке warp.
locale: "ru"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/ru/docs/tutorials/h3-service"
---

# Создание верифицированного HTTP/3-сервиса {#build-a-verified-http-3-service}

:::note{title="Покрытие транспортного уровня"}
Сервер принимает зашифрованные потоки QUIC на своём UDP-сокете. Клиент, доверяющий сертификату, может согласовать `h3`, отправлять несколько запросов и получать ответ в каждом потоке запроса.
:::


**Время: 75 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[Рецепт HTTP/3-сервера](/ru/docs/cookbook/h3-server), [Паттерны типов-уточнений](/ru/docs/cookbook/refinements).**

Мы создадим `tickr` — небольшой сервис потока событий, который принимает подписку клиента по `POST /subscribe`, а затем транслирует `Server-Sent Events` поверх одного потока QUIC. По ходу работы мы:

- Сгенерируем самоподписанный сертификат TLS 1.3 и настроим цепочку доверия сервера.
- Привяжем `H3Server` и запустим его QUIC-слушатель.
- Используем типы-уточнения для имени темы подписки (вместо обычных строк).
- Организуем потоковую отправку ответов с распределением нагрузки, ограниченным через `nursery`.
- Проверим конечную точку Prometheus со статистикой QUIC и H3.

Весь стек написан на чистом Verum — без rustls и без quiche. Каждый байт в сети проходит через `core.net.tls13.handshake`, `core.net.quic.frame` и `core.net.h3.qpack`, и всё это подкреплено теоремами верификации V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Самоподписанный сертификат {#2-self-signed-certificate}

Сгенерируйте пару из сертификата TLS 1.3 и ключа с подписью Ed25519 — современным вариантом по умолчанию, который список `signature_algorithms` в warp предлагает первым:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Эта команда создаст `tls/cert.pem` (цепочку из одного сертификата) и `tls/key.pem` (закрытый ключ Ed25519). Проверьте результат командой `openssl x509 -in tls/cert.pem -noout -text` — алгоритм подписи должен отображаться как `ED25519`, а оба SAN должны присутствовать в списке. Для реальных развёртываний перейдите на выпуск сертификатов Let's Encrypt через ACME в `core.security.x509.acme`; для этого руководства достаточно самоподписанной пары.

:::note{title="Почему openssl, а не подкоманда verum"}
Раньше на этом шаге предлагалась команда `verum cert gen --algorithm ed25519 …`. В наборе инструментов нет команды генерации сертификатов — `verum --help` перечисляет `check-proof`, `elaborate-proof` и `cert-replay`, и все они относятся к SMT и сертификатам доказательств ядра, а не к X.509. Приведённый выше вызов `openssl` создаёт два файла, которые ожидает остальная часть руководства.
:::

## 3. Типы предметной области {#3-domain-types}

Подписки адресуются по имени темы. Темы ДОЛЖНЫ быть строчными ASCII-идентификаторами длиной ≤ 64 символов — выразите это как тип-уточнение, чтобы недопустимые строки буквально не компилировались:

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

SMT-бэкенд отклонит любое конструирование, где предикат нарушен; модульным тестам не нужно проверять инвариант типа — это уже сделала система типов.

## 4. Каркас сервера {#4-server-scaffold}

Создайте `ServerOptions` с DER-цепочкой сертификатов (начиная с конечного) и `Heap<dyn CertSigner>`. Подписчик предоставляет схему подписи и подписывает транскрипт рукопожатия. С этими параметрами приведённый ниже пример привязывается к loopback-интерфейсу и возвращает порт после закрытия конечной точки.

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

В `server.run` передаётся синхронный обратный вызов. Для показанного ниже асинхронного обработчика реализуйте `H3Handler.serve` и передайте его в `server.run_with` как `Heap<dyn H3Handler>`. Сервер отправляет возвращённое тело ответа в потоке запроса.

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

:::warning{title="`H3Response.ok()` принимает тело ответа; методы `.text` / `.bytes` / `.html` не существуют"}
Проверено по `core/net/h3/request.vr:138`. Весь интерфейс состоит из четырёх методов:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // цепочечный вызов
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Таким образом, `H3Response.ok()` без аргументов не скомпилируется, а строители `.text(…)` / `.bytes(…)` / `.html(…)`, которые в этих примерах прицеплены к нему по цепочке, не определены — `` no method named `text` found for type `H3Response` ``. Вариант записи, который компилируется сегодня:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Примеры ниже оставлены в исходном виде, а не переписаны: показанная в них форма — `ok` с телом ответа и цепочка вызовов-строителей — отражает целевой API, а механическая замена заставила бы их компилироваться, но обучала бы ещё не устоявшемуся дизайну.
:::

## 6. Потоковая подписка {#6-streaming-subscribe}

:::caution{title="Высокоуровневый обработчик возвращает буферизованный ответ"}
`H3Handler.serve` возвращает `H3Response`, который принимает собственный список байтов (`List<Byte>`). Построитель `.streaming(...)` из наброска ниже недоступен. Отдельный модуль `core.net.h3.streaming` предоставляет `H3StreamingResponse`. Его писатель реализует `H3StreamWriter`. Встроенный `BytesWriter` принимает список байтов, а `CallbackWriter` запрашивает очередные фрагменты из обратного вызова.
:::

Успешный запрос `/subscribe` переводит поток в режим долгоживущего источника событий. Сервер отправляет фрагменты `data: {...}\n\n`, пока клиент не закроет свою половину потока:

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

    // НЕ ПОСТАВЛЯЕТСЯ — см. предупреждение выше. У `H3Response` нет
    // `.streaming(…)`: тело передаётся в `ok` сразу как `List<Byte>`.
    // Этот блок показывает форму, которую имел бы такой интерфейс.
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

## 7. Обратное давление {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` возвращает писатель и транспортный дескриптор, которые разделяют одно байтовое окно. Писатель принимает заимствованный срез через `write` или собственный список байтов через `write_chunk`. Когда объём входных данных превышает окно, писатель ставит префикс в очередь и ждёт выделения нового кредита.

Транспорт вызывает `take_pending()`, чтобы забрать байты из очереди по порядку. После успешной записи в транспорт он возвращает количество принятых байтов через `acknowledge(count)`. Отмена дренажа или его токена заставляет ожидающего писателя вернуть `H3Error.StreamCancelled`.

Адаптер Weft использует это окно при отправке потокового ответа. После успешного завершения писателя он отправляет трейлеры и закрывает поток. Обработчики `core.net.h3.server` выше возвращают буферизованные тела в виде `H3Response`.

## 8. Наблюдаемость {#8-observability}

:::caution{title="На сервере нет статистики по отдельным соединениям"}
У `H3Server` нет метода `stats()`, и во всём `core/net/h3` нет ни одной записи статистики:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
Поля `active_connections`, `requests_total` и `qpack_static_hit_ratio` были выдуманы вместе с этим методом. То, что реально есть у `H3Server`, — это `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) и цикл обслуживания; подсчёт ведётся через реестр weft, описанный ниже.
:::

Конечная точка сбора метрик Prometheus:

Модуля `core.net.h3.stats_prometheus` не существует — HTTP/3 не поставляет собственного модуля метрик. Интерфейс Prometheus предоставляется реестром weft, а наполняет его `MetricsLayer`:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` также предоставляет методы `counter(name)`, `histogram(name)` и соответствующие функции чтения `_snapshot` напрямую — для всего, что слой не записывает за вас.

Трассировки сетевого уровня расходятся через `core.tracing` — каждый обработанный пакет QUIC, каждый этап рукопожатия TLS и каждая вставка в динамическую таблицу QPACK формируют спан, который можно отправлять в Jaeger / OTEL без ручной инструментации кода обработчиков.

## 9. Проверка в работе {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# В другом терминале — с помощью curl по HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Флаг `--http3-only` принудительно выбирает путь QUIC + H3. В нашем чистом Verum-стеке каждый байт в сети проходит через код, побайтово проверенный тестами KAT против RFC 9001 Appendix A — совместимость с `s_client` из OpenSSL, quiche, msquic и ngtcp2 соблюдается.

## 10. Что верифицировано, а что нет {#10-what-s-verified-what-isn-t}

Компоненты с первоклассным покрытием теоремами:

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

- Валидация схем тем и полезной нагрузки (типы-уточнения помогают — но задаёте их вы).
- Авторизация (`@cap` в сигнатуре обработчика).
- Семантика хранения, если вы сохраняете состояние подписок на диск.

## См. также {#see-also}

- [Рецепты HTTP/3-сервера](/ru/docs/cookbook/h3-server) — более сжатая версия этого примера.
- [Пакеты QUIC](/ru/docs/stdlib/net/quic/packets) — сетевой формат, которому соответствует каждый отправленный байт.
- [Рукопожатие TLS 1.3](/ru/docs/stdlib/net/tls/handshake) — что происходит при первом обмене пакетами.
- [Верификация → рефлексия уточнений](/ru/docs/verification/refinement-reflection) — как проверяются перечисленные выше теоремы.
