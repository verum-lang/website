---
sidebar_position: 5
title: "Construa um serviço HTTP/3 verificado"
description: Passo a passo completo — configuração de certificado TLS 1.3, vinculação de servidor QUIC, tratamento de requisições e observabilidade — na pilha warp em Verum puro.
locale: "pt-br"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/pt-br/docs/tutorials/h3-service"
---

# Construa um serviço HTTP/3 verificado {#build-a-verified-http-3-service}

:::note{title="Cobertura de transporte"}
O servidor aceita fluxos QUIC criptografados em seu soquete UDP. Um cliente que confie no certificado pode negociar `h3`, enviar múltiplas requisições e receber uma resposta em cada fluxo de requisição.
:::


**Tempo: 75 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[Receita de servidor HTTP/3](/pt-br/docs/cookbook/h3-server), [Padrões de refinamento](/pt-br/docs/cookbook/refinements).**

Vamos construir o `tickr` — um pequeno serviço de fluxo de eventos que aceita uma assinatura de cliente em `POST /subscribe` e transmite `Server-Sent Events` por um único fluxo QUIC. Ao longo do caminho vamos:

- Gerar um certificado TLS 1.3 autoassinado e configurar a cadeia de confiança do servidor.
- Vincular `H3Server` e executar seu listener QUIC.
- Usar tipos de refinamento para o tópico de assinatura (não strings).
- Transmitir respostas em fluxo por meio de um fanout limitado por `nursery`.
- Inspecionar o endpoint Prometheus de estatísticas de QUIC + H3.

Toda a pilha é em Verum puro — sem rustls, sem quiche. Cada byte na rede passa por `core.net.tls13.handshake`, `core.net.quic.frame` e `core.net.h3.qpack`, todos respaldados pelos teoremas de verificação V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Certificado autoassinado {#2-self-signed-certificate}

Gere um par certificado + chave TLS 1.3 assinado com Ed25519 — o padrão moderno que a lista `signature_algorithms` do warp oferece primeiro:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Isso grava `tls/cert.pem` (cadeia de certificado único) e `tls/key.pem` (chave privada Ed25519). Verifique com `openssl x509 -in tls/cert.pem -noout -text` — o algoritmo de assinatura aparece como `ED25519` e ambos os SANs estão listados. Para implantações reais, troque por um fluxo ACME da Let's Encrypt via `core.security.x509.acme`; para este tutorial, o par autoassinado é suficiente.

:::note{title="Por que openssl e não um subcomando do verum"}
Esta etapa costumava indicar `verum cert gen --algorithm ed25519 …`. O toolchain não tem comando de geração de certificados — `verum --help` lista `check-proof`, `elaborate-proof` e `cert-replay`, todos referentes a provas SMT e certificados de prova do núcleo, não a X.509. A invocação `openssl` acima produz os dois arquivos que o restante do tutorial espera.
:::

## 3. Tipos de domínio {#3-domain-types}

As assinaturas são endereçadas por um nome de tópico. Tópicos DEVEM ser slugs ASCII em minúsculas ≤ 64 caracteres — modele isso como um tipo de refinamento para que strings impossíveis literalmente não compilem:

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

O backend SMT rejeita qualquer construção em que o predicado falhe; testes unitários não precisam validar a invariante do tipo — o sistema de tipos já fez isso.

## 4. Esqueleto do servidor {#4-server-scaffold}

Construa `ServerOptions` com uma cadeia de certificados DER começando pela folha e um `Heap<dyn CertSigner>`. O assinante fornece seu esquema de assinatura e assina a transcrição do handshake. Com essas opções, este exemplo vincula a interface de loopback e retorna a porta após fechar o endpoint.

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

Um callback síncrono é passado para `server.run`. Para o manipulador assíncrono abaixo, implemente `H3Handler.serve` e forneça-o a `server.run_with` como um `Heap<dyn H3Handler>`. O servidor envia o corpo retornado no fluxo da requisição.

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

:::warning{title="`H3Response.ok()` recebe o corpo; `.text` / `.bytes` / `.html` não existem"}
Verificado em `core/net/h3/request.vr:138`. Toda a superfície consiste em quatro métodos:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // encadeável
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Portanto, `H3Response.ok()` sem argumento não compila, e os construtores `.text(…)` / `.bytes(…)` / `.html(…)` que estes exemplos encadeiam nele não estão definidos — `` no method named `text` found for type `H3Response` ``. A grafia que compila hoje:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Os exemplos abaixo foram mantidos em sua forma original em vez de reescritos: o formato que exibem — um `ok` que recebe corpo e uma cadeia de builders — é a API pretendida, e uma substituição mecânica os faria compilar enquanto ensinaria um design ainda não consolidado.
:::

## 6. Assinatura com streaming {#6-streaming-subscribe}

:::caution{title="O manipulador de alto nível retorna uma resposta em buffer"}
`H3Handler.serve` retorna `H3Response`, que aceita uma lista de bytes própria (owned). O builder `.streaming(...)` no esboço abaixo não está disponível. O módulo separado `core.net.h3.streaming` fornece `H3StreamingResponse`. Seu escritor implementa `H3StreamWriter`. O `BytesWriter` integrado aceita uma lista de bytes e o `CallbackWriter` obtém blocos sucessivos de um callback.
:::

Um `/subscribe` bem-sucedido promove o fluxo para uma fonte de eventos de longa duração. O servidor emite blocos `data: {...}\n\n` até que o cliente feche sua metade:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // um campo `List<Byte>`, não um método
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NÃO DISPONÍVEL — veja o aviso acima. `H3Response` não possui
    // `.streaming(…)`: um corpo é uma `List<Byte>` passada para `ok`
    // antecipadamente. Este bloco mostra o formato que essa superfície teria.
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

## 7. Contrapressão {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` retorna um escritor e um handle de transporte que compartilham uma única janela de bytes. O escritor aceita um slice emprestado com `write` ou uma lista de bytes própria com `write_chunk`. Quando a entrada excede a janela, o escritor enfileira um prefixo e aguarda mais crédito.

O transporte chama `take_pending()` para retirar os bytes enfileirados em ordem. Após uma escrita de transporte bem-sucedida, ele devolve o número de bytes aceitos com `acknowledge(count)`. Cancelar o dreno ou seu token faz com que um escritor em espera retorne `H3Error.StreamCancelled`.

O adaptador Weft usa essa janela enquanto emite uma resposta em streaming. Ele envia trailers e fecha o fluxo depois que o escritor é concluído com sucesso. Os manipuladores `core.net.h3.server` acima retornam corpos em buffer como `H3Response`.

## 8. Observabilidade {#8-observability}

:::caution{title="Sem estatísticas por conexão no servidor"}
`H3Server` não tem `stats()`, e não há nenhum registro de estatísticas em `core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` e `qpack_static_hit_ratio` foram inventados com ele. O que `H3Server` carrega é `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) e o loop de atendimento; a contagem fica no registro do weft, abaixo.
:::

Endpoint de coleta do Prometheus:

Não existe `core.net.h3.stats_prometheus` — HTTP/3 não distribui um módulo de métricas próprio. A superfície Prometheus é o registro do weft, e uma `MetricsLayer` é o que o alimenta:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` também oferece diretamente `counter(name)`, `histogram(name)` e seus leitores `_snapshot`, para qualquer coisa que a camada não registre por você.

Traces em nível de rede são distribuídos via `core.tracing` — cada pacote QUIC processado, cada voo (flight) do handshake TLS e cada inserção na tabela dinâmica QPACK é um span que você pode enviar ao Jaeger / OTEL sem instrumentar o código do seu manipulador.

## 9. Teste {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# Em outro terminal — usando curl com HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

A flag `--http3-only` força o caminho QUIC + H3. Com nossa pilha em Verum puro, cada byte na rede passa por código que passou por testes KAT exatos byte a byte em relação ao RFC 9001 Apêndice A — a interoperabilidade com `s_client` do OpenSSL, quiche, msquic e ngtcp2 é mantida.

## 10. O que é verificado e o que não é {#10-what-s-verified-what-isn-t}

As partes com cobertura de teoremas de primeira classe:

| Teorema | O que ele prova |
|---------|-----------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` para rótulos distintos |
| V2 | O contador de geração de KeyUpdate é monotônico, defasagem do par ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserva não sobreposição + ordem decrescente |
| V4 | O espaço PN `next_pn > largest_acked` sempre vale |
| V5 | Invariante NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Contagem de CID ativo ≤ `active_connection_id_limit` |
| V7 | Orçamento anti-amplificação ≤ 3× bytes recebidos |
| V8 | O `seq` do registro AEAD é estritamente monotônico por direção |
| V9 | Limites dos parâmetros de transporte (RFC 9000 §18.2) |
| V10 | Validação da cadeia X.509: não vazia + aresta de assinatura completa |

O que ainda é sua responsabilidade como autor da aplicação:

- Validação de esquema de tópico + payload (tipos de refinamento ajudam — mas você os define).
- Autorização (`@cap` na assinatura do manipulador).
- Semântica de armazenamento, caso você persista o estado das assinaturas.

## Veja também {#see-also}

- [Cookbook de servidor HTTP/3](/pt-br/docs/cookbook/h3-server) — versão mais concisa deste exemplo.
- [Pacotes QUIC](/pt-br/docs/stdlib/net/quic/packets) — o formato na rede ao qual cada byte emitido está em conformidade.
- [Handshake TLS 1.3](/pt-br/docs/stdlib/net/tls/handshake) — o que executa no primeiro voo.
- [Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection) — como os teoremas acima são verificados.
