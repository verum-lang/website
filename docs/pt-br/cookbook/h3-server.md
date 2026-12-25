---
title: Servidor HTTP/3
description: Vincule um endpoint UDP e sirva requisições com um callback ou um manipulador HTTP/3 assíncrono.
locale: "pt-br"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/pt-br/docs/cookbook/h3-server"
---

# Servidor HTTP/3 {#http-3-server}

## Vincular um endpoint UDP {#bind-a-udp-endpoint}

Forneça uma cadeia de certificados e um assinante proprietário para `ServerOptions.from_cert`.
A vinculação abre o socket. A função a seguir solicita ao sistema operacional
uma porta local disponível e a libera antes de retornar.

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

## Servir uma requisição {#serve-a-request}

Passe um callback para `run` para tratar requisições completas. Cada resposta retorna em seu stream de requisição. Este callback transfere o corpo da requisição para uma resposta com status `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Após a vinculação, chame `server.run(echo).await` no servidor mutável. Duas requisições POST concorrentes contendo `left` e `right` recebem esses mesmos bytes em seus respectivos streams.

Para trabalho assíncrono, implemente `H3Handler.serve(&self, request: H3Request)` e passe um `Heap<dyn H3Handler>` próprio para `run_with`. O servidor compartilha o manipulador entre tarefas de requisição. Cada tarefa é dona de sua requisição e a nursery aguarda a conclusão das tarefas antes que suas respostas sejam enfileiradas para transmissão.

## Padrão de roteador {#router-pattern}

Para roteamento não trivial, faça a composição sobre `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Sem camada de middleware e sem módulo de CORS ou rate-limit"}

`Router` é real e completo — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. O que ele não tem é `middleware`, e não há
módulo `weft.cors` nem `weft.rate_limit` em `core/net/weft` para ele
receber. `permissive()` e `token_bucket(...)` não existem em lugar nenhum.

`router.handler()` também está ausente — `dispatch` é o ponto de entrada, e
`nest` mais `fallback` são a forma como a composição é expressa hoje. Envolva
preocupações transversais em seu próprio manipulador, ou em um sub-roteador com `nest`.

`H3Response` possui `ok` / `status` / `with_header` / `to_field_list`;
não há construtor de corpo `.text(...)`, portanto o próprio manipulador monta o corpo.

:::

## Respostas em streaming {#streaming-responses}

:::warning{title="Cada construtor abaixo é um dos quatro que não existem"}

Mesma constatação do aviso em **Minimum viable
server** acima, re-verificada:
`H3Response` possui `ok(body)`, `status(code)`, `with_header(name, value)`
e `to_field_list()`. Os exemplos daqui até o final da página
encadeiam `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` e
`.header(…)` — nenhum dos quais está declarado em `H3Response`.

`.header` é o caso mais sutil: ele É real, em `Request` e
`Response` em `core/net/http.vr`, mas não neste tipo. Um nome existir
em algum lugar não é o mesmo que existir aqui, razão pela qual o aviso em nível de página
é repetido em vez de assumido até este ponto.

Estas seções descrevem uma interface que a biblioteca ainda não possui; leia-as
como intenção, não como instruções.

:::

Para corpos em partes (chunked) — server-sent events, downloads grandes — use a
forma de escritor assíncrono:

```verum
// INTENÇÃO, não instruções — `.header` e `.streaming` não são declarados
// em `H3Response`; veja o aviso acima. O que compila hoje é
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NÃO DISTRIBUÍDO. `H3Response` possui quatro métodos — `ok`, `status`,
        // `with_header`, `to_field_list` — e nenhum `.streaming(…)`. Um
        // corpo de resposta é uma `List<Byte>` entregue a `ok` antecipadamente, portanto
        // não há escritor para passar a uma closure. O bloco abaixo mostra o
        // formato que uma superfície de streaming TERIA; ele não compila.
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

O `push_emitter` gerencia o orçamento `MAX_PUSH_ID` do cliente e rastreia
promessas pendentes:

```verum
// INTENÇÃO, não instruções — o par `req.try_push` / `req.emit_pushed`
// abaixo não existe, nem `.header` / `.text` /
// `.html` / `.bytes` em `H3Response`. A superfície real de push está nomeada no
// comentário interno.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Promete um recurso relacionado que o cliente provavelmente buscará.
        // `req.try_push` / `req.emit_pushed` não existem. O server push
        // passa por `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — e `reserve(encoded_headers)`
        // retorna `Result<PushReservation, PushError>`. Os cabeçalhos entram
        // CODIFICADOS, portanto você monta a lista de campos primeiro.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Servir diretamente.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Se o cliente enviou `MAX_PUSH_ID = 0` (push desabilitado), `try_push`
retorna `None` e o servidor prossegue sem enviar push.

## Parar o listener {#stop-the-listener}

Uma tarefa pode deter a posse do servidor e aguardar `run` ou `run_with`. Cancelar a nursery envolvente descarta a tarefa e seu listener, liberando a porta UDP para outra vinculação. Um servidor ocioso e de propriedade exclusiva pode ser fechado explicitamente com `server.close().await`.

## Observabilidade {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Exposição completa para Prometheus via `core.net.h3.stats_prometheus.expose`
— agrega estatísticas do transporte QUIC + contadores de requisições H3 + taxas de
acerto/erro da tabela QPACK.

## Veja também {#see-also}

- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — o que o servidor emite.
- [Server push](/pt-br/docs/stdlib/net/http3/server-push) — ciclo de vida de push_id.
- [Servidor QUIC](/pt-br/docs/cookbook/quic-server) — a camada de transporte
  abaixo.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — pilha de
  middleware.
