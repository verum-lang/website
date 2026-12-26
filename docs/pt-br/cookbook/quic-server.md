---
title: Servidor QUIC
description: Vincule um QuicListener com credenciais TLS 1.3, aceite conexões QUIC concorrentes e fluxos multiplexados, trate datagramas e exporte métricas de endpoint.
locale: "pt-br"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/pt-br/docs/cookbook/quic-server"
---

# Servidor QUIC {#quic-server}

Use `QuicConfig.server()` e `QuicListener` de `core.net.quic` para aceitar
conexões QUIC v1 conforme RFC 9000 / RFC 9001 sobre UDP com terminação
TLS 1.3 em Verum puro. Para serviços HTTP/3, construa sobre
[`Servidor HTTP/3`](/pt-br/docs/cookbook/h3-server).

## Carregar credenciais e vincular `QuicListener` {#load-credentials-and-bind-quiclistener}

Carregue um certificado PEM (ou cadeia via `Certificate.from_pem_chain`) e uma
chave privada com `core.io.file.read_to_string`, anexe-os a `QuicConfig.server()`,
configure ALPN e limites de controle de fluxo e vincule um `SocketAddr` UDP:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` é um recurso `affine` cuja implementação de `Drop` fecha o
ouvinte subjacente e libera automaticamente seu socket UDP quando sai de escopo.

## Tratar fluxos recebidos e datagramas {#handle-incoming-streams-and-datagrams}

Cada `QuicConnection` aceita entrega fluxos multiplexados e datagramas RFC 9221
por meio de `conn.next_event().await`. Crie uma tarefa filha dentro de um
`nursery` por conexão para cada `IncomingStream`, de modo que fluxos
independentes progridam sem bloqueio de cabeça de fila (*head-of-line blocking*):

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## Fechamento gracioso e tratamento de erros {#graceful-close-and-error-handling}

Feche uma conexão individual explicitamente com um código de erro de aplicação e
uma string de motivo:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Ao tratar erros por fluxo, faça correspondência com
`QuicError.StreamReset { stream_id, code }` para abortos de fluxo pelo par sem
derrubar o restante da conexão, enquanto `QuicError.IdleTimeout`,
`QuicError.StatelessReset`, `QuicError.TransportError` e `QuicError.Closed`
indicam que a própria conexão foi encerrada.

## Parâmetros de transporte de baixo nível e `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Para inspecionar ou codificar parâmetros de transporte de servidor da RFC 9000 §18
independentemente de sockets ativos, use `TransportParams.server_defaults()` e
`core.net.quic.transport_params.encode`:

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

O anúncio padrão do servidor ocupa 53 bytes: uma janela de recepção de conexão de
10 MiB, 1 MiB por fluxo, 128 fluxos bidirecionais e 128 unidirecionais, um
tempo limite de ociosidade de 30 segundos e um limite de quatro IDs de conexão
ativos.

Para backends de assinatura personalizados (como um HSM),
`QuicServerOptions.from_cert(chain, signer)` em `core.net.quic.api` aceita uma
cadeia de certificados DER iniciada pela folha (`List<List<Byte>>`) e um
`Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), com
`.with_alpn(protocols)` e `.transport_params()`.

:::note{title="QuicListener vs. core.net.quic.api.QuicServer"}

Use `core.net.quic.QuicListener.bind` (mostrado acima) para vincular um servidor
QUIC UDP + TLS 1.3 ativo. A fachada separada `core.net.quic.api.QuicServer`
analisa endereços via `SocketAddr.from_text` e retorna `QuicServerError.Bind`
porque seu gancho de transporte de escuta não está conectado ao runtime UDP;
`accept()` em `QuicServer` retorna `QuicServerError.Closed` e
`accept_loop(handler)` para em `QuicServerError.Closed`.

:::

## Observabilidade {#observability}

Mantenha um valor `EndpointStats` (`core.net.quic.stats`) para agregar
instantâneos por conexão e contadores de endpoint
(`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`,
`StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`,
`AmplificationLimitHits`, `DatagramsDroppedUntracked`). Renderize a exposição
em formato texto Prometheus com `render_endpoint`:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` emite séries em nível de endpoint sob `verum_quic_endpoint_*`
seguidas por métricas agregadas de conexão rotuladas com `conn="aggregate"`.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — referência do módulo.
- [Parâmetros de transporte](/pt-br/docs/stdlib/net/quic/transport-params) — o que é anunciado em `EncryptedExtensions` do servidor.
- [Handshake TLS 1.3](/pt-br/docs/stdlib/net/tls/handshake) — máquina de estados do servidor que conduz cada handshake.
- [Cliente QUIC](/pt-br/docs/cookbook/quic-client) — conectando e abrindo fluxos a partir de um cliente.
- [Servidor HTTP/3](/pt-br/docs/cookbook/h3-server) — servindo aplicações HTTP/3 e Weft sobre QUIC.
