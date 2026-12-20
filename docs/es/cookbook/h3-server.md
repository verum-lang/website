---
title: Servidor HTTP/3
description: Vincula un punto final UDP y atiende peticiones con una función de retorno o un manejador HTTP/3 asíncrono.
locale: "es"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/es/docs/cookbook/h3-server"
---

# Servidor HTTP/3 {#http-3-server}

## Vincular un punto final UDP {#bind-a-udp-endpoint}

Proporciona una cadena de certificados y un firmante propietario a `ServerOptions.from_cert`.
La vinculación abre el socket. La siguiente función solicita al sistema operativo
un puerto local disponible y lo libera antes de retornar.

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

## Atender una petición {#serve-a-request}

Pasa una función de retorno a `run` para gestionar peticiones completas. Cada respuesta vuelve por su flujo de petición. Esta función de retorno transfiere el cuerpo de la petición a una respuesta con estado `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Tras vincular, llama a `server.run(echo).await` sobre el servidor mutable. Dos peticiones POST concurrentes que contengan `left` y `right` reciben esos mismos bytes en sus respectivos flujos.

Para trabajo asíncrono, implementa `H3Handler.serve(&self, request: H3Request)` y pasa un `Heap<dyn H3Handler>` en propiedad a `run_with`. El servidor comparte el manejador entre las tareas de petición. Cada tarea posee su petición y el `nursery` espera a las tareas antes de que sus respuestas se encolen para transmisión.

## Patrón de enrutador {#router-pattern}

Para enrutamiento no trivial, compón sobre `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Sin capa de middleware y sin módulo de CORS ni de limitación de tasa"}

`Router` es real y completo — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Lo que no tiene es `middleware`, y no existe ningún módulo
`weft.cors` ni `weft.rate_limit` en `core/net/weft` que pueda
recibir. `permissive()` y `token_bucket(...)` no existen en ninguna parte.

`router.handler()` tampoco está presente — `dispatch` es el punto de entrada, y
`nest` junto con `fallback` son la forma en que se expresa la composición hoy. Envuelve
las preocupaciones transversales en tu propio manejador o en un subenrutador anidado con `nest`.

`H3Response` es `ok` / `status` / `with_header` / `to_field_list`;
no hay constructor de cuerpo `.text(...)`, así que el propio manejador ensambla el cuerpo.

:::

## Respuestas en flujo continuo {#streaming-responses}

:::warning{title="Cada constructor a continuación es uno de los cuatro que no existen"}

La misma medición que en la advertencia bajo **Servidor mínimo
viable** arriba, recomprobada:
`H3Response` tiene `ok(body)`, `status(code)`, `with_header(name, value)`
y `to_field_list()`. Los ejemplos desde aquí hasta el final de la página
encadenan `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` y
`.header(…)` — ninguno de los cuales está declarado en `H3Response`.

`.header` es el caso más llamativo: SÍ es real, en `Request` y
`Response` en `core/net/http.vr`, simplemente no en este tipo. Que un nombre exista
en algún lugar no es lo mismo que existir aquí, razón por la cual se repite la advertencia
a nivel de página en lugar de asumir que alcance hasta aquí abajo.

Estas secciones describen una interfaz que la biblioteca aún no tiene; léelas
como intención, no como instrucciones.

:::

Para cuerpos fragmentados — eventos enviados por el servidor, descargas grandes — usa la
forma de escritor asíncrono:

```verum
// INTENCIÓN, no instrucciones — `.header` y `.streaming` no están declarados
// en `H3Response`; consulta la advertencia de arriba. Lo que compila hoy es
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NO PUBLICADO. `H3Response` tiene cuatro métodos — `ok`, `status`,
        // `with_header`, `to_field_list` — y ningún `.streaming(…)`. Un
        // cuerpo de respuesta es un `List<Byte>` entregado a `ok` de antemano, así que
        // no hay escritor que pasar a un cierre. El bloque de abajo es la
        // forma que TENDRÍA una superficie de flujo continuo; no compila.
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

## Empuje del servidor (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

El `push_emitter` gestiona el presupuesto `MAX_PUSH_ID` del cliente y rastrea
las promesas pendientes:

```verum
// INTENCIÓN, no instrucciones — el par `req.try_push` / `req.emit_pushed`
// de abajo no existe, y tampoco existen `.header` / `.text` /
// `.html` / `.bytes` en `H3Response`. La superficie real de push se nombra en
// el comentario interior.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Promete un recurso relacionado que el cliente probablemente solicitará.
        // `req.try_push` / `req.emit_pushed` no existen. El push del servidor
        // pasa por `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — y `reserve(encoded_headers)`
        // devuelve `Result<PushReservation, PushError>`. Las cabeceras entran
        // CODIFICADAS, así que primero construyes la lista de campos.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Sirve directamente.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Si el cliente envió `MAX_PUSH_ID = 0` (push deshabilitado), `try_push`
devuelve `None` y el servidor continúa sin realizar push.

## Detener el oyente {#stop-the-listener}

Una tarea puede poseer el servidor y esperar con `await` a `run` o `run_with`. Cancelar el `nursery` que lo envuelve descarta la tarea y su oyente, liberando el puerto UDP para otra vinculación. Un servidor inactivo y en propiedad puede cerrarse explícitamente con `server.close().await`.

## Observabilidad {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Exposición completa de Prometheus mediante `core.net.h3.stats_prometheus.expose`
— agrega estadísticas de transporte QUIC + contadores de peticiones H3 + tasas de
aciertos/fallos de la tabla QPACK.

## Véase también {#see-also}

- [Tramas HTTP/3](/es/docs/stdlib/net/http3/frames) — lo que emite el servidor.
- [Empuje del servidor](/es/docs/stdlib/net/http3/server-push) — ciclo de vida de `push_id`.
- [Servidor QUIC](/es/docs/cookbook/quic-server) — la capa de transporte
  subyacente.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — pila de
  middleware.
