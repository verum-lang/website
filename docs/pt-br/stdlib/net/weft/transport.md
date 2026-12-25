---
sidebar_position: 9
title: Transporte — protocolo duplex de bytes
description: "WeftTransport — protocolo abstrato duplex de bytes sobre List<Byte> com leituras sensíveis a cancelamento, prazos de fase e implementação abrangente (blanket) para TcpStream."
locale: "pt-br"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/pt-br/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infraestrutura que permite ao pipeline de conexão HTTP/1.1 operar uniformemente sobre TCP simples, TCP encapsulado em TLS e outros portadores duplex de bytes.

Código-fonte: `core/net/weft/transport.vr`.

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
    /// conexão conduz isso para que o token de desligamento do listener possa
    /// alcançar leituras disponíveis em tempo limitado.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Realiza uma tentativa de escrita e informa o número de bytes aceitos.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Assume a posse de um quadro e retorna sucesso quando todo byte for escrito.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Fecha pela metade a direção de escrita. No-op permitido para transportes
    /// sem um fechamento significativo (loopback vsock, mocks em memória).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementadores **devem** ser sensíveis a cancelamento em `read_cancellable` — é isso que permite que o token de desligamento do listener alcance leituras disponíveis em tempo limitado.

`write_async` e `write_frame` **podem** ignorar o cancelamento — respostas devem terminar de escrever uma vez iniciadas. A fase de parada abrupta (*hard-stop*) do desligamento gracioso é a válvula de segurança para escritas travadas.

## Prazos de fase e `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Ao lado de `WeftTransport`, `core.net.weft.transport` fornece primitivas explícitas de sondagem canceláveis e sensíveis a prazos:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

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

`read_deadline(ms)` converte um orçamento positivo em milissegundos em um `Instant` monotônico absoluto (`0` ou valores negativos retornam `Maybe.None`, desabilitando o orçamento). Construir `WeftReadFuture` via `read_until` não realiza nenhuma E/S. A cada `poll`, ele verifica `token.throw_if_cancelled()` primeiro, depois `read_deadline_elapsed(deadline, Instant.now())`, e só então invoca `poll_transport_read` — portanto, o cancelamento tem precedência se coincidir com a prontidão ou a expiração do prazo. `transport_read_cancellable` adapta `read_until` com `Maybe.None` para o formato aninhado `Result<Result<Int, IoError>, CancellationError>`.

## Implementação abrangente para `TcpStream` {#blanket-impl-for-tcpstream}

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

Definir o protocolo separadamente de `core.net.tcp` permite que `TcpStream` adote `WeftTransport` por meio de uma implementação abrangente (*blanket implementation*), ao mesmo tempo em que fornece a adaptadores TLS e transportes personalizados um único ponto de vinculação.

## Outros implementadores {#other-implementors}

| Tipo | Módulo | Notas |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementação abrangente em `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expõe um `TlsStream` estabelecido para executores HTTP e WebSocket. |
| Transportes personalizados / simulados | Código do usuário ou de teste | Qualquer tipo que implemente `WeftTransport` (como um pipe em memória para testes) funciona com `serve_http1` e `WsSession`. |

Implementações de `WeftTransport` para soquetes de domínio Unix (`UnixStream`), vsock e fluxos bidirecionais QUIC não estão incluídas em `core.net.weft`.

## Buffers tipados por byte {#byte-typed-buffers}

`WeftTransport` passa `List<Byte>` de ponta a ponta entre `poll_transport_read`, `read_cancellable`, `write_async` e `write_frame`, correspondendo diretamente a `AsyncRead` e `AsyncWrite` com zero conversão por elemento a cada `await`.

## Contrato de cancelamento {#cancellation-contract}

Em `read_cancellable`, o `Result<_, CancellationError>` externo transporta o cancelamento: quando o token é disparado, `WeftReadFuture.poll` retorna `WeftReadError.Cancelled(reason)` e `transport_read_cancellable` mapeia isso para `Result.Err(reason)`. O `Result<Int, IoError>` interno transporta o resultado normal da leitura: bytes lidos ou um erro de E/S, com `0` indicando EOF / fechamento limpo.

Entre sondagens pendentes, `WeftReadFuture` desperta o `Waker` do chamador para que o cancelamento e os prazos de fase permaneçam observáveis sob sondagem cooperativa, mesmo que um evento de prontidão do transporte não chegue; essa re-sondagem cooperativa não é um despertar estacionado do reator e não garante uma latência específica de despertar.

`write_async` e `write_frame` não expõem um canal de cancelamento externo — uma vez que o runtime entrega um buffer ao kernel, retraí-lo gera condição de corrida. Quando uma escrita precisa ser interrompida durante um desligamento abrupto, o listener chama `shutdown_write` para fechar pela metade (*half-close*) o soquete, de modo que escritas subsequentes falhem e a tarefa de conexão possa encerrar.

## Estado {#status}

- **Implementação**: protocolo `WeftTransport`, auxiliares `WeftReadFuture` / `read_until` / `read_deadline`, implementação abrangente para `TcpStream` e adaptador `TlsTransport`.
- **Limitações**: adaptadores `WeftTransport` integrados para soquetes de domínio Unix, vsock e fluxos bidirecionais QUIC não estão disponíveis; `WeftReadFuture` depende de re-sondagem cooperativa em vez de estacionamento no reator.

## Documentação relacionada {#related-documentation}

- [Conexão — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
