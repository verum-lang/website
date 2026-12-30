---
sidebar_position: 9
title: Transporte — protocolo dúplex de bytes
description: "WeftTransport — protocolo dúplex de bytes abstracto sobre List<Byte> con lecturas conscientes de cancelación, plazos límite por fase e implementación concreta para TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport pasa bajo el intérprete cubriendo read_deadline, la semántica de límites de read_deadline_elapsed y el formato de WeftReadError; la E/S de WeftTransport en sockets reales y la paridad nativa AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/es/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infraestructura que permite que la canalización de conexión HTTP/1.1 funcione de manera uniforme
sobre TCP plano, TCP envuelto en TLS y otros portadores dúplex de bytes.

Fuente: `core/net/weft/transport.vr`.

## Inicio rápido {#quick-start}

Calcule un plazo límite de fase opcional con `read_deadline` y compruebe si ha vencido respecto a `Instant.now()`:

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

## `WeftTransport` — el protocolo dúplex de bytes {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Dirección del par para registro, trazado y listas de acceso.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Realiza un intento de lectura no bloqueante. Un estado pendiente deja `buf`
    /// sin cambios y solicita otro sondeo para que la cancelación y los plazos límite
    /// sigan siendo observables entre intentos.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Lectura cancelable. El Result exterior es el canal de cancelación;
    /// el Result interior es el resultado normal de lectura. La canalización de
    /// conexión impulsa esto para que el token de apagado del oyente alcance
    /// las lecturas disponibles en tiempo acotado.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Realiza un intento de escritura e informa el número de bytes aceptados.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Toma propiedad de una trama y devuelve éxito una vez escrito cada byte.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Semicierre de la dirección de escritura. Se permite no hacer nada para
    /// transportes sin un apagado significativo (bucle local vsock, simulacros en memoria).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Los implementadores **deben** ser conscientes de la cancelación en `read_cancellable` —
esto es lo que permite que el token de apagado del oyente alcance las lecturas
disponibles en tiempo acotado.

`write_async` y `write_frame` **pueden** ignorar la cancelación — las respuestas deben
terminar de escribirse una vez iniciadas. La fase de detención brusca del apagado
elegante es la válvula de seguridad para escrituras bloqueadas.

## Plazos límite por fase y `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Junto con `WeftTransport`, `core.net.weft.transport` proporciona primitivas explícitas
de sondeo cancelables y conscientes de plazos límite:

```verum
// Implementa `Display` y `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Los cuatro campos son privados; constrúyase mediante `read_until(...)`.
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

`read_deadline(ms)` convierte un presupuesto positivo en milisegundos en un
`Instant` monótono absoluto (`0` o valores negativos devuelven `Maybe.None`,
desactivando el presupuesto). Construir `WeftReadFuture` mediante `read_until`
no realiza ninguna E/S. En cada `poll`, comprueba primero `token.throw_if_cancelled()`,
luego `read_deadline_elapsed(deadline, Instant.now())` y solo entonces invoca
`poll_transport_read` — por lo que la cancelación tiene prioridad si coincide con
la disponibilidad o el vencimiento del plazo límite. `transport_read_cancellable`
adapta `read_until` con `Maybe.None` a la forma anidada
`Result<Result<Int, IoError>, CancellationError>`.

## Implementación de `TcpStream` {#blanket-impl-for-tcpstream}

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

Definir el protocolo separado de `core.net.tcp` permite que `TcpStream` adopte
`WeftTransport` mediante una implementación concreta mientras ofrece a los
adaptadores TLS y transportes personalizados un único punto de enlace.

## Otros implementadores {#other-implementors}

| Tipo | Módulo | Notas |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementación concreta en `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expone un `TlsStream` establecido a los ejecutores HTTP y WebSocket. |
| Transportes personalizados / simulados | Código de usuario o pruebas | Cualquier tipo que implemente `WeftTransport` (como una tubería en memoria para pruebas) funciona con `serve_http1` y `WsSession`. |

Las implementaciones de `WeftTransport` para sockets de dominio Unix (`UnixStream`),
vsock y flujos bidireccionales QUIC no están incluidas en `core.net.weft`.

## Búferes tipados por bytes {#byte-typed-buffers}

`WeftTransport` pasa `List<Byte>` de extremo a extremo a través de `poll_transport_read`,
`read_cancellable`, `write_async` y `write_frame`, coincidiendo directamente con
`AsyncRead` y `AsyncWrite` sin conversión por elemento en cada `.await`.

## Contrato de cancelación {#cancellation-contract}

En `read_cancellable`, el `Result<_, CancellationError>` exterior transporta la
cancelación: cuando el token se dispara, `WeftReadFuture.poll` devuelve
`Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` y
`transport_read_cancellable` lo mapea a `Result.Err(reason)`. El `Result<Int, IoError>` interior transporta el resultado
normal de lectura: bytes leídos o un error de E/S, indicando `0` EOF / cierre limpio.

Entre sondeos pendientes, `WeftReadFuture` despierta al `Waker` del llamador para
que la cancelación y los plazos límite por fase sigan siendo observables bajo
sondeo cooperativo incluso si no llega un evento de disponibilidad del transporte;
este resondeo cooperativo no es un despertar de reactor estacionado y no garantiza
una latencia de despertar concreta.

`write_async` y `write_frame` no exponen un canal externo de cancelación — una vez
que el entorno de ejecución entrega un búfer al núcleo, retractarlo produce condiciones
de carrera. Cuando una escritura debe interrumpirse durante un apagado brusco, el
oyente llama a `shutdown_write` para semicerrar el socket de modo que las escrituras
posteriores fallen y la tarea de conexión pueda terminar.

## Limitaciones conocidas {#known-limitations}

- No se incluyen adaptadores integrados de `WeftTransport` para sockets de dominio Unix, vsock ni flujos bidireccionales QUIC en `core.net.weft`.
- `WeftReadFuture` depende de resondeo cooperativo en lugar de despertares de reactor estacionados al comprobar plazos límite y cancelación entre lecturas pendientes.

## Documentación relacionada {#related-documentation}

- [Conexión — canalización HTTP/1.1](./connection)
- [TLS](../tls/)
- [Oyente](./listener)
