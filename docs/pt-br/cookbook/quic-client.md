---
title: Cliente QUIC
description: Conecte-se a um servidor QUIC v1 sobre UDP e TLS 1.3, abra fluxos multiplexados, troque datagramas, trate erros e exporte métricas.
locale: "pt-br"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/pt-br/docs/cookbook/quic-client"
---

# Cliente QUIC {#quic-client}

O transporte QUIC puro em Verum (`core.net.quic`) implementa RFC 9000,
RFC 9001 (escalonamento de chaves e handshake TLS 1.3) e RFC 9002 (detecção de
perdas e controle de congestionamento) diretamente sobre UDP. Use `QuicConfig` e
`QuicConnection` para conexões ativas de cliente e `core.net.quic.transport_params` /
`core.net.quic.stats` para inspeção de parâmetros no nível de transmissão e
observabilidade com Prometheus.

## Conecte-se e troque bytes em um fluxo bidirecional {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Construa uma configuração de cliente com `QuicConfig.client(server_name)` (que
habilita a verificação do certificado do par por padrão), selecione os protocolos ALPN
e os limites de controle de fluxo, resolva o `SocketAddr` do par e conecte-se com
`QuicConnection.connect(&peer, config).await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // o par enviou FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Principais construtores de cliente de `QuicConfig`:

| Construtor | Efeito |
| --- | --- |
| `QuicConfig.client(server_name)` | Papel de cliente com SNI `server_name`, `verify_peer = true`, tempo limite de ociosidade de 30 s, janela de conexão de 16 MiB. |
| `.with_alpn(&[Text])` | Acrescenta identificadores de protocolo ALPN (por exemplo `&["h3"]` ou `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Habilita ou desabilita a validação do certificado do par (mantenha `true` em produção). |
| `.with_initial_max_data(UInt64)` | Janela de controle de fluxo de recepção no nível da conexão, em bytes. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Janela inicial de recepção para fluxos bidirecionais abertos localmente. |
| `.with_initial_max_streams_bidi(UInt64)` | Máximo de fluxos bidirecionais simultâneos iniciados pelo par. |
| `.with_max_idle_timeout(Duration)` | Tempo limite de ociosidade da conexão (também limita a conclusão do handshake). |
| `.with_datagrams(Bool)` | Anuncia suporte a datagramas não confiáveis da RFC 9221. |
| `.with_early_data(Bool)` | Habilita dados antecipados 0-RTT quando suportado. |

Inspecione os endpoints ativos com `conn.local_addr()`, `conn.peer_addr()` e
`conn.is_established()`.

## Fluxos unidirecionais e encerramento de fluxo {#unidirectional-streams-and-stream-termination}

Use `conn.open_uni_stream().await?` para mensagens de controle ou telemetria do tipo
"dispare e esqueça", nas quais nenhuma resposta retorna pelo mesmo fluxo. Cada `QuicStream`
expõe `stream_id()`, `direction()` (`StreamDirection.Bidirectional` ou
`StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, abortando o
lado de envio) e `stop_sending(code)` (`STOP_SENDING`, abortando o lado de
recepção):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Eventos de conexão e datagramas não confiáveis (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Habilite datagramas em `QuicConfig` com `.with_datagrams(true)` e transmita
cargas úteis com `conn.send_datagram(bytes).await?`. Receba fluxos iniciados
pelo par, datagramas recebidos e notificações de ciclo de vida consultando
`conn.next_event().await?`:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Tratamento de erros {#error-handling}

`core.net.quic.QuicError` distingue falhas no estabelecimento de conexão,
erros de transporte da RFC 9000 §20 (`TransportErrorCode`), códigos de fechamento e
redefinição no nível de aplicação (`ApplicationErrorCode`) e timeouts:

| Variante de `QuicError` | Significado |
| --- | --- |
| `ConnectionRefused(Text)` | O par ou a tabela de sessão local recusou a conexão. |
| `HandshakeFailed(Text)` | Falha no handshake TLS 1.3 ou na verificação do certificado. |
| `TransportError { code, frame_type, reason }` | Erro de transporte da RFC 9000 §20.1 portando um `TransportErrorCode` e o tipo de quadro desencadeador. |
| `ApplicationError { code, reason }` | O par fechou a conexão com um `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | O par redefiniu `stream_id` via `RESET_STREAM`. |
| `IdleTimeout` | O temporizador de handshake ou de ociosidade expirou sem progresso do par. |
| `StatelessReset` | Token de redefinição sem estado recebido do par (RFC 9000 §10.3). |
| `VersionMismatch` | O par não oferece suporte ao QUIC v1. |
| `InvalidTransportParameter(Text)` | Parâmetro de transporte do par malformado ou fora do intervalo. |
| `Closed` | Operação tentada em uma conexão ou fluxo fechado. |

## Parâmetros de transporte de baixo nível e `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Ao codificar ou validar parâmetros de transporte QUIC diretamente (RFC 9000 §18),
use `core.net.quic.transport_params.{TransportParams, encode, decode}` ou
`core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` constrói uma oferta TLS 1.3 e `TransportParams.client_defaults()` com um repositório de confiança vazio (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` carrega as âncoras de confiança do sistema, e `.with_alpn(protocols)` (`List<List<Byte>>`) configura ofertas ALPN codificadas em formato de transmissão.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

O anúncio padrão de cliente ocupa 53 bytes: uma janela de recepção de conexão de
1 MiB, 256 KiB por fluxo, 100 fluxos bidirecionais e 100 fluxos unidirecionais,
um tempo limite de ociosidade de 30 segundos e um limite de IDs de conexão ativos de dois.

:::note{title="QuicConnection vs. core.net.quic.api.QuicClient"}

Use `core.net.quic.QuicConnection.connect` (mostrado acima) para conexões QUIC
ativas sobre UDP + TLS 1.3. A fachada separada `core.net.quic.api.QuicClient`
resolve nomes de host via `core.net.dns.resolve_async` (reportando
`QuicClientError.Resolve` em falha de DNS) e retorna `QuicClientError.Handshake`
porque seu gancho de transporte não está conectado ao runtime UDP; chamadas de
fluxo, datagrama e fechamento em `QuicClient` retornam `QuicClientError.Closed`.

:::

## Observabilidade {#observability}

Registre contadores e medidores observados da conexão em um snapshot `QuicStats` e
exporte a exposição em texto do Prometheus com `render_connection`:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

As amostras renderizadas carregam o rótulo de conexão `conn="conn-1"`.

## Veja também {#see-also}

- [`core.net.quic`](/pt-br/docs/stdlib/net/quic/) — referência do módulo e matriz de contratos.
- [Pacotes](/pt-br/docs/stdlib/net/quic/packets) — formatos de transmissão QUIC.
- [Parâmetros de transporte](/pt-br/docs/stdlib/net/quic/transport-params) — catálogo de parâmetros da RFC 9000 §18.
- [Servidor QUIC](/pt-br/docs/cookbook/quic-server) — aceitando conexões e fluxos QUIC.
- [Cliente HTTP/3](/pt-br/docs/cookbook/h3-client) — API de requisição/resposta HTTP/3 construída sobre `QuicConnection`.
