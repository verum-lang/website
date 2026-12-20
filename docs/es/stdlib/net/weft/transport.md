---
sidebar_position: 9
title: Transporte — protocolo dúplex de bytes
description: "WeftTransport — abstracción dúplex de bytes con lectura consciente de cancelación, implementación general para TcpStream y base para TCP plano, TLS, UDS, vsock y futuros portadores de flujos bidireccionales QUIC."
locale: "es"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/es/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infraestructura que permite que la tubería de conexión HTTP/1.1 funcione de manera uniforme
sobre TCP plano, TCP envuelto en TLS, sockets de dominio Unix y (eventualmente)
flujos bidireccionales QUIC.

Fuente: `core/net/weft/transport.vr`.

## `WeftTransport` — el protocolo dúplex de bytes {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Dirección del par para registro, trazado y listas de acceso.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Realiza un intento de lectura no bloqueante. `Pending` debe dejar `buf`
    /// sin cambios y solicitar un nuevo sondeo para que la cancelación y los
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

    /// Escritura — puede ser parcial; la tubería de conexión reintenta
    /// hasta vaciar `buf` por completo.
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

`write_async` **puede** ignorar la cancelación: las respuestas siempre deben
terminar de escribirse una vez iniciadas. La fase de detención forzosa del apagado
ordenado es la válvula de seguridad para escrituras bloqueadas.

## Implementación general para `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` ya expone los métodos esperados aquí: definir
el protocolo por separado nos permite añadir una implementación general sin tocar
el módulo TCP subyacente, y proporciona un único punto de enlace para
adaptadores TLS, UDS, vsock y flujos bidireccionales QUIC.

## Otros implementadores {#other-implementors}

| Tipo | Módulo | Notas |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implementación general, este archivo. |
| `TlsTransport` | `core.net.weft.tls` | Expone un `TlsStream` establecido al ejecutor HTTP. |
| `UnixStream` | `core.net.unix` | UDS — implementación general en el módulo unix. |
| `VsockStream` | (planificado) | vsock para casos límite VM-anfitrión. |
| `QuicBidiStream` | (planificado) | Un flujo QUIC bidireccional como transporte. |
| `MemPipe` | pruebas | Transporte en memoria para pruebas unitarias. |

## ¿Por qué búferes `List<Int>`? {#why-list-buffers}

La capa de sockets existente en la stdlib serializa bytes mediante `List<Int>`
(véase `core.net.tcp`). El protocolo de transporte conserva esa forma
para evitar una reescritura disruptiva en toda la stdlib. Una futura migración a
`List<Byte>` (optimización de la Fase 5) cambiará este único archivo sin
tocar la tubería de conexión.

## Contrato de cancelación {#cancellation-contract}

El `Result<_, CancellationError>` externo es el canal de
cancelación: cuando el token se cancela, `read_cancellable` devuelve
`Err(CancellationError.Cancelled)` en lugar de bloquearse
indefinidamente. El runtime registra un manejador de cancelación que
cancela la llamada al sistema `recv` disponible del kernel.

El `Result<Int, IoError>` interno es el resultado normal de lectura: bytes
leídos o un error de E/S. `0` significa EOF / cierre limpio.

`write_async` no tiene el canal de cancelación externo: una vez que
el runtime entrega un búfer al kernel, retractarlo produce condiciones de carrera y
no compensa la complejidad. Si hay que interrumpir una escritura, el
oyente invoca `shutdown_write` para semicerrar el socket; la siguiente
escritura fallará y la tarea de conexión podrá retornar.

## Estado {#status}

- **Implementación**: completa (protocolo más implementación general para `TcpStream`).
- **Conformidad**: probada implícitamente por cada suite que usa transporte.
- **Fase**: 1 cerrada; las implementaciones UDS y vsock son seguimientos de la Fase 4.

## Documentación relacionada {#related-documentation}

- [Conexión — tubería HTTP/1.1](./connection)
- [TLS](../tls/)
- [Oyente](./listener)
