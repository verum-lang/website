---
sidebar_position: 9
title: Transporte — protocolo dúplex de bytes
description: "WeftTransport — protocolo dúplex de bytes abstracto sobre List<Byte> con lecturas conscientes de cancelación, plazos límite por fase e implementación general para TcpStream."
locale: "es"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/es/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infraestructura que permite que la tubería de conexión HTTP/1.1 funcione de manera uniforme
sobre TCP plano, TCP envuelto en TLS y otros portadores dúplex de bytes.

Fuente: `core/net/weft/transport.vr`.

## `WeftTransport` — el protocolo dúplex de bytes {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Dirección del par para registro, trazado y listas de acceso.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Realiza un intento de lectura no bloqueante. `Pending` deja `buf`
    /// sin cambios y solicita un nuevo sondeo para que la cancelación y los
    /// plazos sigan siendo observables entre intentos.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Lectura cancelable. El Result externo es el canal de cancelación;
    /// el Result interno es el resultado normal de la lectura. La tubería
    /// de conexión lo controla para que el token de apagado del oyente
    /// alcance las lecturas disponibles en tiempo acotado.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Realiza un intento de escritura e informa el número de bytes aceptados.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Toma posesión de una trama y devuelve éxito una vez escritos todos los bytes.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Semicierre de la dirección de escritura. Se permite no-op en transportes
    /// sin cierre significativo (bucle invertido vsock, simulacros en memoria).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Los implementadores **deben** ser conscientes de la cancelación en `read_cancellable`:
esto es lo que permite que el token de apagado del oyente alcance las
lecturas disponibles en tiempo acotado.

`write_async` y `write_frame` **pueden** ignorar la cancelación: las respuestas
deben terminar de escribirse una vez iniciadas. La fase de detención forzosa del apagado
ordenado es la válvula de seguridad para escrituras bloqueadas.

## Plazos límite por fase y `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Junto con `WeftTransport`, `core.net.weft.transport` proporciona primitivas
explícitas de sondeo cancelables y conscientes de plazos límite:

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

`read_deadline(ms)` convierte un presupuesto positivo en milisegundos en un
`Instant` monótono absoluto (`0` o valores negativos devuelven `Maybe.None`,
desactivando el presupuesto). Construir `WeftReadFuture` mediante `read_until`
no realiza E/S. En cada `poll`, comprueba primero `token.throw_if_cancelled()`,
después `read_deadline_elapsed(deadline, Instant.now())`, y solo entonces
invoca `poll_transport_read` — así la cancelación prevalece si coincide con la
disponibilidad de datos o el vencimiento del plazo límite.
`transport_read_cancellable` adapta `read_until` con `Maybe.None` a la forma
anidada `Result<Result<Int, IoError>, CancellationError>`.

## Implementación general para `TcpStream` {#blanket-impl-for-tcpstream}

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

Definir el protocolo por separado de `core.net.tcp` permite que `TcpStream` adopte
`WeftTransport` mediante una implementación general y, al mismo tiempo, ofrece
un único punto de enlace para adaptadores TLS y transportes personalizados.

## Otros implementadores {#other-implementors}

| Tipo | Módulo | Notas |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementación general en `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expone un `TlsStream` establecido a los ejecutores HTTP y WebSocket. |
| Transportes personalizados / simulados | Código de usuario o pruebas | Cualquier tipo que implemente `WeftTransport` (como una tubería en memoria para pruebas) funciona con `serve_http1` y `WsSession`. |

Las implementaciones de `WeftTransport` para sockets de dominio Unix (`UnixStream`),
vsock y flujos bidireccionales QUIC no están incluidas en `core.net.weft`.

## Búferes tipados por byte {#byte-typed-buffers}

`WeftTransport` pasa `List<Byte>` de extremo a extremo a través de `poll_transport_read`,
`read_cancellable`, `write_async` y `write_frame`, coincidiendo directamente con `AsyncRead` y
`AsyncWrite` sin conversiones de elementos por `await`.

## Contrato de cancelación {#cancellation-contract}

En `read_cancellable`, el `Result<_, CancellationError>` externo transporta la
cancelación: cuando el token se activa, `WeftReadFuture.poll` devuelve
`WeftReadError.Cancelled(reason)` y `transport_read_cancellable` lo asigna a
`Result.Err(reason)`. El `Result<Int, IoError>` interno transporta el resultado
normal de lectura: bytes leídos o un error de E/S, donde `0` indica EOF / cierre
limpio.

Entre sondeos pendientes, `WeftReadFuture` despierta al `Waker` del llamador
para que la cancelación y los plazos límite por fase sigan siendo observables
bajo sondeo cooperativo incluso si no llega ningún evento de disponibilidad del
transporte; este nuevo sondeo cooperativo no es un despertar de reactor
estacionado y no garantiza una latencia de despertar concreta.

`write_async` y `write_frame` no exponen un canal de cancelación externo: una
vez que el runtime entrega un búfer al kernel, retractarlo produce condiciones
de carrera. Cuando hay que interrumpir una escritura durante un apagado forzoso,
el oyente invoca `shutdown_write` para semicerrar el socket, de modo que las
escrituras posteriores fallen y la tarea de conexión pueda salir.

## Estado {#status}

- **Implementación**: protocolo `WeftTransport`, auxiliares `WeftReadFuture` / `read_until` / `read_deadline`, implementación general para `TcpStream` y adaptador `TlsTransport`.
- **Limitaciones**: los adaptadores integrados de `WeftTransport` para sockets de dominio Unix, vsock y flujos bidireccionales QUIC no están disponibles; `WeftReadFuture` se apoya en nuevo sondeo cooperativo en lugar de estacionamiento en reactor.

## Documentación relacionada {#related-documentation}

- [Conexión — tubería HTTP/1.1](./connection)
- [TLS](../tls/)
- [Oyente](./listener)
