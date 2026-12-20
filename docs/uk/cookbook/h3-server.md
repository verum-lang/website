---
title: Сервер HTTP/3
description: Прив'язка UDP-кінцевої точки та обслуговування запитів за допомогою функції зворотного виклику або асинхронного обробника HTTP/3.
locale: "uk"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/uk/docs/cookbook/h3-server"
---

# Сервер HTTP/3 {#http-3-server}

## Прив'язка UDP-кінцевої точки {#bind-a-udp-endpoint}

Передайте ланцюжок сертифікатів і підписувача у володінні до `ServerOptions.from_cert`.
Прив'язка відкриває сокет. Наведена нижче функція запитує в операційної системи
вільний локальний порт і звільняє його перед поверненням.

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

## Обслуговування запиту {#serve-a-request}

Передайте функцію зворотного виклику в `run`, щоб обробляти завершені запити. Кожна відповідь повертається у своєму потоці запиту. Ця функція переносить тіло запиту у відповідь зі статусом `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Після прив'язки викличте `server.run(echo).await` на змінюваному сервері. Два одночасні POST-запити, що містять `left` і `right`, отримують ті самі байти у своїх відповідних потоках.

Для асинхронної роботи реалізуйте `H3Handler.serve(&self, request: H3Request)` і передайте `Heap<dyn H3Handler>` у володінні до `run_with`. Сервер поділяє обробник між задачами запитів. Кожна задача володіє своїм запитом, а `nursery` очікує завершення задач перед тим, як їхні відповіді стануть у чергу на передачу.

## Шаблон маршрутизатора {#router-pattern}

Для нетривіальної маршрутизації будуйте композицію поверх `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Немає шару проміжних обробників (middleware), а також модулів CORS чи обмеження частоти запитів"}

`Router` реальний і багатий на можливості — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Чого в ньому немає, то це `middleware`, і в `core/net/weft` немає
ні модуля `weft.cors`, ні `weft.rate_limit`, які можна було б туди передати.
`permissive()` і `token_bucket(...)` не існують ніде.

`router.handler()` також відсутній — точкою входу є `dispatch`, а
композиція сьогодні виражається через `nest` і `fallback`. Обгортайте
наскрізну логіку у власному обробнику або у вкладеному (`nest`) підмаршрутизаторі.

`H3Response` має `ok` / `status` / `with_header` / `to_field_list`;
конструктора тіла `.text(...)` немає, тож обробник формує тіло
самостійно.

:::

## Потокові відповіді {#streaming-responses}

:::warning{title="Кожен наведений нижче конструктор належить до чотирьох неіснуючих"}

Те саме вимірювання, що й у попередженні в розділі **Мінімальний життєздатний
сервер** вище, перевірено повторно:
`H3Response` має `ok(body)`, `status(code)`, `with_header(name, value)`
і `to_field_list()`. Приклади звідси й до кінця сторінки
вибудовують ланцюжки `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` і
`.header(…)` — жодного з яких не оголошено на `H3Response`.

`.header` — найпідступніший із них: він СПРАВДІ реальний, на `Request` і
`Response` у `core/net/http.vr`, просто не на цьому типі. Те, що назва існує
десь у коді, не означає, що вона є тут — саме тому попередження на рівні сторінки
повторено, а не вважається таким, що автоматично поширюється сюди.

Ці розділи описують інтерфейс, якого бібліотека ще не має; читайте
їх як задум, а не як інструкцію.

:::

Для тіл частинами (chunked) — серверних подій (SSE), великих завантажень — використовуйте форму
асинхронного записувача:

```verum
// ЗАДУМ, а не інструкція — `.header` і `.streaming` не оголошені
// на `H3Response`; див. попередження вище. Сьогодні компілюються лише
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // НЕ ВИПУЩЕНО. `H3Response` має чотири методи — `ok`, `status`,
        // `with_header`, `to_field_list` — і не має `.streaming(…)`. Тіло
        // відповіді — це `List<Byte>`, переданий у `ok` одразу, тож
        // немає записувача, який можна передати в замикання. Блок нижче показує
        // форму, яку МАВ БИ потоковий інтерфейс; він не компілюється.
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

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter` керує клієнтським бюджетом `MAX_PUSH_ID` і відстежує
незавершені обіцянки (promises):

```verum
// ЗАДУМ, а не інструкція — пара `req.try_push` / `req.emit_pushed`
// нижче не існує, так само як і `.header` / `.text` /
// `.html` / `.bytes` на `H3Response`. Реальний API push названо в
// коментарі всередині.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Пообіцяти пов'язаний ресурс, який клієнт, імовірно, запитає.
        // `req.try_push` / `req.emit_pushed` не існують. Server push
        // працює через `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — а `reserve(encoded_headers)`
        // повертає `Result<PushReservation, PushError>`. Заголовки передаються
        // ЗАКОДОВАНИМИ, тож спочатку слід побудувати список полів.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Обслуговувати напряму.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Якщо клієнт надіслав `MAX_PUSH_ID = 0` (push вимкнено), `try_push`
повертає `None`, і сервер продовжує роботу без push.

## Зупинка слухача {#stop-the-listener}

Задача може володіти сервером і очікувати `run` або `run_with`. Скасування охоплювального блоку `nursery` знищує задачу та її слухач, звільняючи UDP-порт для іншої прив'язки. Неактивний сервер у володінні можна закрити явно за допомогою `server.close().await`.

## Спостережуваність {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Повний експорт у Prometheus через `core.net.h3.stats_prometheus.expose`
— агрегує статистику транспорту QUIC + лічильники запитів H3 + частоту
влучань/промахів таблиці QPACK.

## Див. також {#see-also}

- [Кадри HTTP/3](/uk/docs/stdlib/net/http3/frames) — що надсилає сервер.
- [Server push](/uk/docs/stdlib/net/http3/server-push) — життєвий цикл `push_id`.
- [Сервер QUIC](/uk/docs/cookbook/quic-server) — транспортний рівень
  нижче.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — стек
  проміжних обробників.
