---
sidebar_position: 5
title: Listener — laço de aceitação, encerramento em duas fases, SO_REUSEPORT
description: Listener TCP com laço de aceitação compartilhado, protocolo ConnectionRunner para HTTP/1.1 simples e variantes TLS, drenagem graciosa mais parada rígida, isolamento de tarefas por conexão e imposição de orçamento de concorrência.
status: unverified
status_detail: "O laço de aceitação, ConnectionRunner, PlainHttp1Runner, drenagem/encerramento em duas fases e vinculação com SO_REUSEPORT estão implementados em core.net.weft.listener; o atendimento nativo completo e o ciclo de vida de encerramento exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "c03e03229773164a"
slug: "/pt-br/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

O listener detém o ciclo de vida de bind / accept. O comportamento por conexão
é conectável por meio do protocolo `ConnectionRunner`, de modo que
um único e mesmo laço de aceitação conduz as variantes TCP simples (`Server<H>.serve()`),
com terminação TLS (`Server<H>.serve_tls(tls)` via `TlsHttp1Runner<H>`)
e HTTP/2 em texto simples com conhecimento prévio (`Server<H>.serve_h2c(limits)` via
`Http2cRunner<H>`) sem código duplicado.

Fonte: `core/net/weft/listener.vr`.

## Início rápido {#quick-start}

Configure um `ListenerConfig` com temporização de drenagem graciosa, `SO_REUSEPORT` e limites de concorrência por IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Resumo da API {#api-summary}

| Símbolo | Papel | Comportamento principal |
|---|---|---|
| `ListenerConfig` | Configuração de laço de aceitação e drenagem | `default()` define máximo de 10.000 conexões, carência de drenagem de 30 s e limite de 100 por IP; construtores `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Protocolo conectável por conexão | `run(&self, stream, peer)` conduz conexões aceitas; `refuse_overloaded(&self, stream)` rejeita conexões quando os orçamentos estão esgotados. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Executores de protocolo integrados | HTTP/1.1 em texto simples (gera um escritor `503` limitado a 1 s em sobrecarga), HTTP/1.1 com terminação TLS e estrutura base h2c com conhecimento prévio (atualmente retorna `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Primitivas de orçamento de concorrência | Contadores globais e por IP de conexões ativas com liberação RAII ao descartar. |

:::caution{title="Cobertura de listener e encerramento"}

Controles focados no interpretador e nativos preservam os valores armazenados por meio de
`Shared<AtomicBool>` e `Shared<AtomicInt>`. Essas verificações atômicas não
estabelecem um ciclo de vida completo de listener, cancelamento ou encerramento.

Controles HTTP no interpretador cobrem respostas binárias, prazos de cabeçalho e
cancelamento antes da leitura. O tempo de vida de guarda de mutex permanece incompleto, e
a propagação de cancelamento nativo e o atendimento ponta a ponta exigem validação
separada. Trate as APIs abaixo como contratos sujeitos a esses limites; consulte
[cobertura de backends assíncronos](/pt-br/docs/stdlib/async#backend-coverage) e
[tempo de vida de guarda](/pt-br/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` usa um limite de 10.000 conexões, configurações
padrão de conexão HTTP/1, um período de carência de drenagem de 30 segundos e um limite
por IP de 100. `max_connections()` lê o limite de conexões configurado.

Em um `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)` e
`with_listener_config(cfg)` configuram orçamentos de conexão e configurações por
conexão (`listener_config()` toma emprestada a configuração resultante). Em
`ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`
e `with_io_uring_strategy` configuram o encerramento gracioso, o compartilhamento
de porta, os limites por par e a seleção da estratégia de aceitação no Linux.

## `ConnectionRunner` — estratégia conectável por conexão {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Conduz uma conexão aceita até a conclusão. Detém a posse do fluxo.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Recusa uma conexão porque o orçamento no nível do listener está
    /// esgotado. Invocado sincronamente dentro do laço de aceitação;
    /// executa na tarefa de aceitação, não em uma tarefa gerada.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Os implementadores decidem:

- se devem encapsular o socket em TLS ou em qualquer outro transporte,
- qual protocolo falar (HTTP/1.1, HTTP/2 via ALPN, WebSocket),
- o que dizer a um cliente recusado por sobrecarga.

Dois implementadores HTTP/1.1 acompanham a biblioteca padrão:

- `PlainHttp1Runner<H>` — HTTP/1.1 em texto simples, recusa sobrecarga com
  um `503 Service Unavailable` mínimo.
- `TlsHttp1Runner<H>` — encapsula o fluxo em TLS antes do HTTP/1.1,
  descarta silenciosamente sockets em sobrecarga (não pode falar texto simples).

Além de `Http2cRunner<H>` para conexões HTTP/2 em texto simples com conhecimento
prévio (lê diretamente o prefácio de cliente HTTP/2 de 24 bytes; atualmente é uma
estrutura base que responde `501 Not Implemented` sem despachar `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` implementa `ConnectionRunner`, `Clone` e (para
`H: Send + Sync`) `Send` e `Sync`. `run` chama `serve_http1` de
`core.net.weft.connection`. `refuse_overloaded` gera uma tarefa desacoplada com
um tempo limite de 1.000 ms para escrever uma resposta `503 Service Unavailable`
fixa sem travar novas aceitações.

## `accept_loop` — núcleo compartilhado para toda variante de servidor Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Genérico sobre o executor — polimorfismo de custo zero via
monomorfização, sem objetos de protocolo encaixotados no caminho quente. O laço:

1. Verifica o token de cancelamento; interrompe se cancelado.
2. Verifica a flag `draining`; interrompe se a drenagem foi solicitada.
3. Chama `listener.accept_cancellable(&token)`. Em erro diferente de
   cancelamento (`EMFILE` etc.), dorme 10 ms antes de tentar novamente.
4. Em sucesso, o laço de aceitação consulta o par em seu próprio mapa e
   adquire um slot por par, depois um slot global de conexão. Uma conexão
   recusada vai para `runner.refuse_overloaded`.
5. A tarefa da conexão recebe seu tíquete e um executor que compartilha o
   handler. Descartar o tíquete libera os contadores. O mapa de pares
   permanece no laço de aceitação.

Após o laço sair, drena: aguarda as conexões disponíveis
concluírem por até `drain_grace_ms` (baseado em poll, tick de 50 ms).

## `Server<H>` — servidor HTTP/1.1 em TCP simples {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Vincula um listener TCP e o envolve com o handler fornecido.
    /// Honra config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Drenagem graciosa: para de aceitar novas conexões e sinaliza
    /// às conexões keep-alive para carimbar `Connection: close` em seguida.
    public fn begin_drain(&self)

    /// Encerramento completo: drenagem mais cancelamento do token. Handlers em execução
    /// veem o cancelamento no seu próximo ponto de await.
    public fn shutdown(&self)

    /// Executa HTTP/1.1 em texto simples até que o token dispare ou o listener drene.
    public async fn serve(self) -> Result<(), Text>

    /// Executa HTTP/1.1 com terminação TLS usando `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Executa HTTP/2 em texto simples com conhecimento prévio usando `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Conexões WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` assume a posse de um
handler. Cada conexão aceita passa sua própria `WsSession` para o método
`on_connect` daquele handler. Um contador armazenado no handler observa, portanto,
cada sessão atendida por aquele servidor. O tipo do handler deve implementar
`WsHandler`, `Send` e `Sync` e satisfazer `'static`. Ele pode manter estado
que não possui implementação de `Clone`.

## Encerramento em duas fases {#two-phase-shutdown}

Estágio 1 — `begin_drain()`:

- A flag `draining` muda para `true`.
- O laço de aceitação verifica a flag no topo de cada iteração e interrompe.
- Conexões keep-alive existentes detectam a flag na sua próxima
  mensagem HTTP/1.1 e carimbam `Connection: close` na resposta,
  para que o cliente se desconecte de forma limpa após mais uma ida e volta.

Estágio 2 — `shutdown()`:

- Chama `begin_drain()`.
- Cancela o token de cancelamento.
- Tarefas de conexão já em execução observam o cancelamento no seu próximo
  ponto `.await` ciente de cancelamento por meio do token clonado do listener.
- Após realizar polling por até `drain_grace_ms` (em intervalos de 50 ms),
  `accept_loop` retorna `Result.Ok(())` mesmo que tarefas de conexão desacopladas
  ainda não tenham encerrado.

As duas fases dão aos operadores uma escolha: uma drenagem suave (sem novas
conexões, concluir as disponíveis) versus uma parada rígida (cancelar tudo
com carência).

## Transferência azul/verde com `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Quando configurado com `.with_reuseport(true)` (`ListenerConfig.reuseport` é
privado), `ListenerConfig.bind_listener` realiza o bind por meio de
`TcpListener.bind_reuseport`,
permitindo que múltiplos processos vinculem a mesma porta. Padrão:

1. O novo processo inicia com `reuseport: true`. Tanto o processo antigo quanto o novo
   aceitam simultaneamente.
2. O novo processo anuncia que está pronto; o processo antigo inicia a drenagem.
3. Depois que o processo antigo drena todas as disponíveis, ele encerra.
4. O novo processo agora detém a porta.

Zero conexões descartadas, nenhuma lacuna no listener.

Para QUIC / UDP, o padrão análogo usa um roteador eBPF de ID de conexão
para que conexões QUIC existentes continuem chegando ao processo antigo
enquanto as novas vão para o novo processo. Esse suporte de roteamento eBPF
de ID de conexão para QUIC ainda não está implementado.

## Propagação de cancelamento {#cancellation-propagation}

O tempo de vida de uma conexão é limitado por:

- o token de cancelamento no nível do listener (`shutdown()`),
- o `ConnectionConfig.idle_deadline_ms` por conexão imposto por `read_until` dentro de `serve_http1`,
- `TimeoutLayer.ms(N)` por requisição,
- erros em nível de protocolo (RST, GOAWAY).

O token do listener é clonado para toda tarefa de conexão gerada.
Quando o token no nível do listener é cancelado, toda conexão disponível
o vê no seu próximo `.await` — `read_cancellable`,
`write_cancellable`, recebimentos em canais, esperas de temporizadores — todos verificam o
token. Estes são os limites de propagação pretendidos; a corretude total de
encerramento e limpeza nativos permanece sujeita aos limites de cobertura acima.

## Limitações conhecidas {#known-limitations}

- Controles focados de atômicos e HTTP no interpretador não estabelecem corretude total de atendimento ou encerramento nativos (veja o aviso acima).
- Accept multi-shot de `io_uring`, buffers fixos registrados e envio com cópia zero exigem intrínsecos adicionais de kernel no Linux.
- Roteamento eBPF de ID de conexão para reinicializações azul/verde UDP/QUIC sem perda de pacotes não está implementado.

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — pipeline HTTP/1.1](./connection)
- [WeftApp](./overview)
