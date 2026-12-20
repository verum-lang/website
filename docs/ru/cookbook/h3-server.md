---
title: HTTP/3-сервер
description: Привязка UDP-конечной точки и обработка запросов с помощью колбэка или асинхронного обработчика HTTP/3.
locale: "ru"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/ru/docs/cookbook/h3-server"
---

# HTTP/3-сервер {#http-3-server}

## Привязка UDP-конечной точки {#bind-a-udp-endpoint}

Передайте цепочку сертификатов и владеющий объект подписи (signer) в `ServerOptions.from_cert`.
Привязка открывает сокет. Следующая функция запрашивает у операционной системы
свободный локальный порт и освобождает его перед возвратом.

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

## Обработка запроса {#serve-a-request}

Передайте колбэк в `run` для обработки завершённых запросов. Каждый ответ возвращается по своему потоку запроса. Этот колбэк переносит тело запроса в ответ со статусом `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

После привязки вызовите `server.run(echo).await` на изменяемом сервере. Два конкурентных POST-запроса, содержащих `left` и `right`, получат эти же байты на своих соответствующих потоках.

Для асинхронной работы реализуйте `H3Handler.serve(&self, request: H3Request)` и передайте владеющий `Heap<dyn H3Handler>` в `run_with`. Сервер разделяет обработчик между задачами запросов. Каждая задача владеет своим запросом, а nursery дожидается завершения задач перед постановкой их ответов в очередь на отправку.

## Паттерн маршрутизатора {#router-pattern}

Для нетривиальной маршрутизации стройте композицию поверх `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Нет слоя промежуточных обработчиков (middleware), а также модулей CORS и ограничения частоты запросов"}

`Router` реален и богат возможностями — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Чего в нём нет, так это `middleware`, и в `core/net/weft` нет ни модуля
`weft.cors`, ни модуля `weft.rate_limit`, которые можно было бы туда передать.
Функции `permissive()` и `token_bucket(...)` нигде не существуют.

`router.handler()` также отсутствует — точкой входа служит `dispatch`, а
`nest` вместе с `fallback` определяют, как выражается композиция сегодня. Оборачивайте
сквозную функциональность в собственный обработчик или во вложенный (`nest`) подмаршрутизатор.

У `H3Response` есть `ok` / `status` / `with_header` / `to_field_list`;
построителя тела `.text(...)` нет, поэтому обработчик собирает тело
самостоятельно.

:::

## Потоковые ответы {#streaming-responses}

:::warning{title="Каждый построитель ниже — один из четырёх несуществующих"}

Та же проверка, что и в предупреждении к разделу **Минимальный рабочий
сервер** выше, перепроверена:
у `H3Response` есть `ok(body)`, `status(code)`, `with_header(name, value)`
и `to_field_list()`. Примеры отсюда и до конца страницы
вызывают по цепочке `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` и
`.header(…)` — ни один из этих методов не объявлен у `H3Response`.

Самый коварный из них — `.header`: он ДЕЙСТВИТЕЛЬНО существует у `Request` и
`Response` в `core/net/http.vr`, но не у этого типа. То, что имя существует
где-то в библиотеке, не означает, что оно есть здесь — поэтому предупреждение уровня страницы
повторяется, а не подразумевается действующим само собой.

Эти разделы описывают интерфейс, которого в библиотеке ещё нет; воспринимайте
их как замысел, а не как инструкцию к действию.

:::

Для фрагментированных (chunked) тел — server-sent events, крупных загрузок — используйте
асинхронную форму записи:

```verum
// ЗАМЫСЕЛ, а не инструкция — `.header` и `.streaming` не объявлены
// на `H3Response`; смотрите предупреждение выше. Сегодня компилируется
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // НЕ ПОСТАВЛЯЕТСЯ. У `H3Response` четыре метода — `ok`, `status`,
        // `with_header`, `to_field_list` — и нет `.streaming(…)`. Тело
        // ответа — это `List<Byte>`, передаваемый в `ok` заранее, поэтому
        // замыканию нечего передавать в качестве писателя. Блок ниже показывает,
        // какую форму МОГ БЫ иметь потоковый API; он не компилируется.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## Серверный push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter` управляет бюджетом `MAX_PUSH_ID` клиента и отслеживает
незавершённые обещания (promises):

```verum
// ЗАМЫСЕЛ, а не инструкция — пара `req.try_push` / `req.emit_pushed`
// ниже не существует, как и `.header` / `.text` /
// `.html` / `.bytes` на `H3Response`. Реальный интерфейс push назван в
// комментарии внутри.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Обещать связанный ресурс, который клиент, вероятно, запросит.
        // `req.try_push` / `req.emit_pushed` не существуют. Серверный push
        // работает через `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — а `reserve(encoded_headers)`
        // возвращает `Result<PushReservation, PushError>`. Заголовки передаются
        // В ЗАКОДИРОВАННОМ виде, поэтому сначала нужно собрать список полей.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Отдать напрямую.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Если клиент отправил `MAX_PUSH_ID = 0` (push отключён), `try_push`
возвращает `None`, и сервер продолжает работу без push.

## Остановка слушателя {#stop-the-listener}

Задача может владеть сервером и ожидать `run` или `run_with`. Отмена вмещающей группы задач (nursery) удаляет задачу и её слушатель, освобождая UDP-порт для следующей привязки. Простаивающий сервер во владении можно закрыть явно вызовом `server.close().await`.

## Наблюдаемость {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Полный экспорт в формате Prometheus через `core.net.h3.stats_prometheus.expose`
— агрегирует статистику транспорта QUIC, счётчики запросов H3 и показатели
попаданий/промахов таблицы QPACK.

## Смотрите также {#see-also}

- [Фреймы HTTP/3](/ru/docs/stdlib/net/http3/frames) — что отправляет сервер.
- [Серверный push](/ru/docs/stdlib/net/http3/server-push) — жизненный цикл `push_id`.
- [QUIC-сервер](/ru/docs/cookbook/quic-server) — нижележащий транспортный
  уровень.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — стек промежуточных
  обработчиков.
