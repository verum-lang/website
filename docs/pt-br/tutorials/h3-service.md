---
sidebar_position: 5
title: "Construa um serviço HTTP/3 verificado"
description: Passo a passo completo — configuração de certificado TLS 1.3, vinculação de servidor QUIC, tratamento de requisições, streaming e observabilidade — na pilha Weft e HTTP/3 em Verum puro.
locale: "pt-br"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/pt-br/docs/tutorials/h3-service"
---

# Construa um serviço HTTP/3 verificado {#build-a-verified-http-3-service}

:::note{title="Cobertura de transporte"}
O servidor aceita fluxos QUIC criptografados em seu soquete UDP. Um cliente que confie no certificado pode negociar `h3`, enviar múltiplas requisições e receber uma resposta em cada fluxo de requisição.
:::

**Tempo: 75 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[Receita de servidor HTTP/3](/pt-br/docs/cookbook/h3-server), [Padrões de refinamento](/pt-br/docs/cookbook/refinements).**

Vamos construir o `tickr` — um serviço HTTP/3 compacto com endpoints de integridade
e métricas Prometheus, além de um endpoint de assinatura validado.
Ao longo do caminho vamos:

- Gerar um certificado TLS 1.3 Ed25519 autoassinado e configurar
  `ServerOptions`.
- Vincular `H3Server` e implementar `H3Handler` sobre `H3Request` e
  `H3Response`.
- Modelar tópicos de assinatura como tipos de refinamento (não strings brutas).
- Implementar corpos de resposta em fluxo com `H3StreamingResponse`,
  `H3StreamWriter` e `H3DataSink`.
- Expor métricas Prometheus com `WeftMetricsRegistry` e `MetricsLayer`
  e conectar aplicações Weft ao HTTP/3 por meio de `WeftH3Server`.

Toda a pilha é em Verum puro — nenhuma biblioteca TLS ou QUIC externa.
Cada byte na rede passa por `core.net.tls13.handshake`,
`core.net.quic.frame` e `core.net.h3.qpack`, respaldados pelos teoremas
de verificação V1–V10.

## Início rápido {#quick-start}

Exercite offline o manipulador de rotas HTTP/3 puro do `tickr` e o tipo de
domínio refinado `TopicName` antes de conectar TLS e soquetes UDP:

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

## 1. Estrutura inicial {#1-scaffold}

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

A biblioteca padrão `core` é integrada à toolchain (`verum new` também escreve `stdlib = "0.1"` em `[dependencies]` por padrão para fixação de versão do manifesto, mas os módulos `core.*` são resolvidos automaticamente sem adicionar dependências extras).

## 2. Certificado autoassinado {#2-self-signed-certificate}

Gere um certificado TLS 1.3 e uma chave privada assinados com Ed25519 — o
algoritmo de assinatura padrão preferido pelo handshake TLS 1.3 do Verum
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Isso cria `tls/cert.pem` (uma cadeia com um único certificado) e
`tls/key.pem` (uma chave privada Ed25519). Verifique com
`openssl x509 -in tls/cert.pem -noout -text` — o algoritmo de assinatura
exibe `ED25519` e ambos os SANs estão listados. Para implantações em produção,
provisione certificados assinados por CA (por exemplo, via um cliente ACME
externo) e carregue a cadeia PEM com
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Tipos de domínio {#3-domain-types}

Assinaturas são endereçadas por um nome de tópico. Tópicos devem ser slugs
ASCII em minúsculas de 1 a 64 bytes — modele isso como um tipo de refinamento
para que strings inválidas sejam rejeitadas na fronteira:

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

Uma vez construído um `TopicName`, manipuladores a jusante não precisam
revalidá-lo — o refinamento acompanha o tipo.

## 4. Estrutura inicial do servidor {#4-server-scaffold}

Construa `ServerOptions` com uma cadeia de certificados DER com a folha primeiro
(carregada via `Certificate.from_pem_chain` e convertida com `.der_bytes()`) e
um `Heap<dyn CertSigner>` que assina a transcrição do handshake TLS 1.3.
Com essas opções, `H3Server.bind` abre o soquete UDP:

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

## 5. Tratamento de requisições {#5-request-handling}

Um callback síncrono `fn(H3Request) -> H3Response` pode ser passado para
`server.run`. Para manipuladores assíncronos, implemente `H3Handler.serve` e
passe um `Heap<dyn H3Handler>` para `server.run_with`.

`H3Request` mantém seus campos privados e transfere propriedade via
`req.into_parts()` (ou toma emprestado o payload via `req.body_bytes()`).
`H3Response` expõe `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` e `.with_header(name: Text, value: Text)`
encadeável:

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

## 6. Respostas em fluxo (streaming) {#6-streaming-responses}

:::caution{title="H3Handler.serve em buffer vs. H3StreamingResponse em fluxo"}
`H3Handler.serve` retorna um `H3Response` em buffer, que possui todo o seu
corpo como `List<Byte>`. Corpos de longa duração ou em partes — como Server-Sent
Events ou downloads grandes — usam `H3StreamingResponse`, `H3StreamWriter`
e `H3DataSink` de `core.net.h3.streaming`. O módulo também fornece
`BytesWriter` (envolvendo um `List<Byte>` próprio) e `CallbackWriter`
(puxando partes a partir de um callback `fn() -> Maybe<List<Byte>> + Send`).
:::

Implemente `H3StreamWriter` para emitir eventos SSE em um `H3DataSink` com
contrapressão (*backpressure*) de controle de fluxo:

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

## 7. Contrapressão {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` retorna um escritor
(`H3DataSink`) e um handle de transporte (`H3DataDrain`) compartilhando uma janela
de bytes. O escritor aceita uma fatia emprestada com `write`, texto UTF-8
com `write_text` ou uma lista de bytes própria com `write_chunk`. Quando uma
entrada excede o crédito disponível, o escritor enfileira um prefixo e
aguarda crédito adicional.

O transporte chama `take_pending()` para drenar bytes enfileirados em ordem.
Após escrevê-los no stream QUIC, ele devolve crédito com
`acknowledge(count)`. Cancelar o dreno ou seu `CancellationToken`
faz um escritor em espera retornar `Result.Err(H3Error.StreamCancelled)`.

O adaptador HTTP/3 do Weft usa essa janela ao emitir respostas em fluxo,
e então emite trailers e fecha o stream assim que o escritor
retorna `Result.Ok(())`.

## 8. Observabilidade e integração com Weft {#8-observability-and-weft-integration}

As métricas são coletadas por meio de `core.net.weft.metrics`:
`WeftMetricsRegistry` rastreia contadores nomeados (`counter`) e histogramas
de latência em milissegundos (`histogram`), renderiza exposição de texto
Prometheus via `render_prometheus()` e expõe snapshots determinísticos via
`counter_snapshot()` e `histogram_snapshot()`.

Ao servir um `Handler` ou `Router` do Weft sobre HTTP/3, envolva-o em
`MetricsLayer` e monte-o em `WeftH3Server` (`core.net.weft.h3`):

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

Rastreamentos no nível de rede se propagam por meio de `core.tracing` —
processamento de pacotes QUIC, voos de handshake TLS e atualizações da tabela
QPACK emitem spans sem instrumentação extra dentro do código do manipulador.

## 9. Teste {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# Em outro terminal — usando curl com HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

A flag `--http3-only` força o caminho QUIC + HTTP/3. Cada byte na rede
passa pelos módulos TLS 1.3, QUIC e QPACK em Verum puro,
que estão em conformidade com os vetores de teste do Apêndice A da RFC 9001
para interoperabilidade com clientes HTTP/3 padrão.

## 10. O que é verificado e o que não é {#10-what-s-verified-what-isn-t}

Invariantes de protocolo respaldadas por cobertura de teoremas:

| Teorema | O que prova |
|---------|-------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` para rótulos distintos |
| V2 | Contador de geração de KeyUpdate é monotônico, diferença do par ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserva não sobreposição + ordem decrescente |
| V4 | Espaço de PN `next_pn > largest_acked` sempre vale |
| V5 | Invariante NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Contagem de CID ativos ≤ `active_connection_id_limit` |
| V7 | Orçamento anti-amplificação ≤ 3× bytes recebidos |
| V8 | `seq` de registro AEAD estritamente monotônico por direção |
| V9 | Limites de parâmetros de transporte (RFC 9000 §18.2) |
| V10 | Validação de cadeia X.509: não vazia + aresta de assinatura completa |

O que ainda cabe a você como autor da aplicação:

- Validação de esquema de tópicos e payloads (tipos de refinamento ajudam, e
  você define os predicados).
- Autorização (injete `using [Auth]` de `core.context.standard` ou imponha
  verificações de acesso em seu manipulador/middleware).
- Semântica de armazenamento caso você persista o estado de assinaturas.

## Veja também {#see-also}

- [Livro de receitas de servidor HTTP/3](/pt-br/docs/cookbook/h3-server) — versão mais
  concisa deste exemplo.
- [Pacotes QUIC](/pt-br/docs/stdlib/net/quic/packets) — o formato de rede
  ao qual cada byte emitido obedece.
- [Handshake TLS 1.3](/pt-br/docs/stdlib/net/tls/handshake) — o que executa no
  primeiro voo.
- [Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)
  — como os teoremas acima são verificados.
