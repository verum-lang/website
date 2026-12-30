---
sidebar_position: 9
title: Transporte — protocolo duplex de bytes
description: "WeftTransport — protocolo abstrato duplex de bytes sobre List<Byte> com leituras sensíveis a cancelamento, prazos de fase e implementação concreta para TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport passa no interpretador cobrindo read_deadline, semântica de limite de read_deadline_elapsed e formatação de WeftReadError; E/S de WeftTransport em sockets reais e a paridade AOT nativa exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/pt-br/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infraestrutura que permite ao pipeline de conexão HTTP/1.1 operar uniformemente
sobre TCP simples, TCP encapsulado em TLS e outros portadores duplex de bytes.

Código-fonte: `core/net/weft/transport.vr`.

## Início rápido {#quick-start}

Calcule um prazo de fase opcional com `read_deadline` e verifique se ele já expirou em relação a `Instant.now()`:

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — o protocolo duplex de bytes {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Endereço do par para registro, rastreamento e listas de acesso.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Realiza uma tentativa de leitura não bloqueante. Pending deixa `buf`
    /// inalterado e solicita outra sondagem para que cancelamento e prazos
    /// permaneçam observáveis entre tentativas.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Leitura cancelável. O Result externo é o canal de cancelamento;
    /// o Result interno é o resultado normal da leitura. O pipeline de
    /// conexão conduz isso para que o token de desligamento do ouvinte
    /// alcance leituras disponíveis em tempo limitado.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Realiza uma tentativa de escrita e relata o número de bytes aceitos.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Toma posse de um quadro e retorna sucesso quando todo byte for escrito.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Semifechamento na direção de escrita. No-op permitido para transportes
    /// sem desligamento significativo (loopback vsock, mocks em memória).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Os implementadores **devem** ser sensíveis a cancelamento em `read_cancellable` —
é isso que permite que o token de desligamento do ouvinte alcance leituras
disponíveis em tempo limitado.

`write_async` e `write_frame` **podem** ignorar cancelamento — respostas devem
terminar de ser escritas após iniciadas. A fase de parada abrupta do desligamento
gracioso é a válvula de segurança para escritas travadas.

## Prazos de fase e `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Ao lado de `WeftTransport`, `core.net.weft.transport` fornece primitivas
explícitas de polling sensíveis a prazo e canceláveis:

```verum
// Implementa `Display` e `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Todos os quatro campos são privados; construa via `read_until(...)`.
// Implementa `Future<Output = Result<Int, WeftReadError>>`.
public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` converte um orçamento positivo em milissegundos para um
`Instant` monotônico absoluto (`0` ou valores negativos retornam `Maybe.None`,
desabilitando o orçamento). Construir `WeftReadFuture` via `read_until` não
realiza E/S. A cada `poll`, ele verifica `token.throw_if_cancelled()` primeiro,
depois `read_deadline_elapsed(deadline, Instant.now())` e só então invoca
`poll_transport_read` — portanto o cancelamento tem precedência caso coincida
com prontidão ou expiração do prazo. `transport_read_cancellable` adapta
`read_until` com `Maybe.None` para o formato aninhado
`Result<Result<Int, IoError>, CancellationError>`.

## Implementação para `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Definir o protocolo separadamente de `core.net.tcp` permite que `TcpStream`
adote `WeftTransport` por meio de uma implementação concreta,
fornecendo ao mesmo tempo aos adaptadores TLS e transportes personalizados um
único ponto de vinculação.

## Outros implementadores {#other-implementors}

| Tipo | Módulo | Observações |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementação concreta em `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expõe um `TlsStream` estabelecido para executores HTTP e WebSocket. |
| Transportes personalizados / mock | Código de usuário ou teste | Qualquer tipo que implemente `WeftTransport` (como um pipe em memória para testes) funciona com `serve_http1` e `WsSession`. |

Implementações de `WeftTransport` para sockets de domínio Unix (`UnixStream`),
vsock e fluxos bidirecionais QUIC não estão incluídas em `core.net.weft`.

## Buffers tipados por byte {#byte-typed-buffers}

`WeftTransport` passa `List<Byte>` ponta a ponta entre `poll_transport_read`,
`read_cancellable`, `write_async` e `write_frame`, correspondendo diretamente a
`AsyncRead` e `AsyncWrite` com zero conversão de elementos por `.await`.

## Contrato de cancelamento {#cancellation-contract}

Em `read_cancellable`, o `Result<_, CancellationError>` externo carrega o
cancelamento: quando o token dispara, `WeftReadFuture.poll` retorna
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` e
`transport_read_cancellable` mapeia isso para `Result.Err(reason)`. O `Result<Int, IoError>` interno carrega o resultado
normal da leitura: bytes lidos ou um erro de E/S, com `0` indicando EOF /
fechamento limpo.

Entre polls pendentes, `WeftReadFuture` desperta o `Waker` do chamador para
que o cancelamento e os prazos de fase permaneçam observáveis sob polling
cooperativo mesmo que um evento de prontidão do transporte não chegue; esse
re-poll cooperativo não é um despertar de reator estacionado e não garante uma
latência específica de despertar.

`write_async` e `write_frame` não expõem um canal externo de cancelamento —
uma vez que o runtime entrega um buffer ao kernel, retratá-lo gera condição de
corrida. Quando uma escrita precisa ser interrompida durante o desligamento
abrupto, o ouvinte chama `shutdown_write` para semifechar o socket de modo que
escritas subsequentes falhem e a tarefa de conexão possa encerrar.

## Limitações atuais {#known-limitations}

- Adaptadores `WeftTransport` integrados para sockets de domínio Unix, vsock e fluxos bidirecionais QUIC não estão incluídos em `core.net.weft`.
- `WeftReadFuture` depende de re-poll cooperativo em vez de despertares de reator estacionado ao verificar prazos e cancelamento entre leituras pendentes.

## Documentação relacionada {#related-documentation}

- [Conexão — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Ouvinte](./listener)
