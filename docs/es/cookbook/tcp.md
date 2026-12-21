---
locale: "es"
title: "Servidor de eco TCP"
description: "Un servidor y cliente de eco bloqueantes completos, entramado de flujo de bytes, E/S parcial y errores de socket."
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/es/docs/cookbook/tcp"
---

# Servidor de eco TCP {#tcp-echo-server}

TCP transporta un flujo ordenado de bytes. Una sola escritura puede llegar
dividida en varias lecturas, y varias escrituras pueden llegar en una sola
lectura. Todo protocolo de aplicación debe definir sus propios límites de
mensaje.

Los programas siguientes usan sockets bloqueantes y atienden una sola conexión.
Sirven como punto de partida para comprender el comportamiento del transporte.
La admisión concurrente, los plazos de petición, la cancelación y el drenaje
requieren lógica adicional en el servidor; consulta el
[escucha de Weft](/es/docs/stdlib/net/weft/listener).

Para un escucha asíncrono, `accept_async().await` espera una conexión. Usa
`accept_future()` cuando un ejecutor o una rama `select` necesite sondear la
aceptación de forma explícita. Un escucha vacío devuelve `Pending`. Descartar el
futuro pendiente deja abierto el escucha y mantiene disponibles las conexiones
en cola para aceptaciones posteriores. Después de `Ready`, crea un nuevo futuro
para la siguiente conexión — volver a sondear un `TcpAcceptFut` ya completado
provoca un pánico. Para aceptaciones con soporte de cancelación, usa
`accept_cancellable(&token)`.

## Servidor {#server}

Guarda este programa completo en el archivo `src/main.vr` de un cog y ejecuta
`verum run --tier interpret`. Se enlaza a la interfaz loopback, acepta un
cliente, devuelve como eco cada bloque recibido y termina cuando el cliente
cierra su extremo de escritura.

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` inicializa únicamente los primeros `count` bytes. El servidor escribe
ese prefijo, no el resto sin usar del búfer. Su consumo de memoria no crece con
la cantidad de bytes enviados durante la conexión.

## Cliente {#client}

Ejecuta este segundo programa completo desde otro cog mientras el servidor está
esperando:

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

El cliente conoce la longitud de la respuesta, así que utiliza `read_exact`.
Cerrar la mitad de escritura señala el fin de entrada al servidor dejando
disponible la mitad de lectura para recibir la respuesta. Un protocolo que
mantenga abiertas las conexiones necesita otro delimitador, como un prefijo de
longitud o un separador.

## Operaciones parciales y búferes vacíos {#partial-operations-and-empty-buffers}

`write` devuelve el número de bytes aceptados por el transporte. Ese número
puede ser menor que la porción suministrada (una sola llamada bloqueante
prepara como máximo 4096 bytes por llamada al sistema). `Write.write_all` repite
la operación hasta escribir todos los bytes o producirse un error; una escritura
sin progreso devuelve `WriteZero`. Una escritura exitosa significa que el
transporte local aceptó los datos, no que la aplicación remota los haya
procesado o persistido.

`read` puede devolver menos bytes de los solicitados. Con un destino no vacío,
`Ok(0)` indica que el par remoto cerró su lado de escritura. Un destino vacío
también devuelve cero y, por tanto, no puede utilizarse para detectar una
desconexión. `Read.read_exact` llena todo el destino o informa de un error,
incluido `UnexpectedEof` ante un fin de entrada inesperado.

Las operaciones síncronas aceptan porciones de bytes, incluidas porciones sobre
`List<Byte>` y arreglos fijos. Su unidad observable es el byte, con
independencia de la representación interna del contenedor. Los datos binarios,
incluidos los bytes cero, no deben convertirse a través de texto.

## Tiempos de espera y manejo de errores {#timeouts-and-error-handling}

`set_read_timeout` y `set_write_timeout` aceptan `Maybe.Some(milliseconds)`;
`Maybe.None` desactiva el tiempo de espera correspondiente del socket. Son
límites a nivel de socket sobre operaciones bloqueantes individuales y no
imponen un plazo global a una petición completa. Para acotar el propio
handshake de conexión inicial, usa
`TcpStream.connect_timeout(address, timeout_ms)`, que aplica un único
presupuesto en milisegundos entre los extremos resueltos (la resolución
síncrona de direcciones consume parte del presupuesto) y devuelve un
`TcpStream` bloqueante.

Los errores son valores `StreamError` (reexportados como `IoError` en
`core.io`). Inspecciona `error.kind()` para obtener un `IoErrorKind`; no hagas
coincidencia de patrones con variantes inexistentes como `IoError.Timeout` o
`IoError.Cancelled`. Los tiempos de espera de socket pueden manifestarse como
`WouldBlock` o `TimedOut`, según el sistema operativo.

| Tipo de error | Significado y respuesta |
|---|---|
| `WouldBlock`, `TimedOut` | No hubo progreso dentro de las restricciones operativas del socket. Aplica la política de reintento o plazo de la aplicación. |
| `ConnectionReset`, `BrokenPipe` | La conexión ya no es utilizable para la operación intentada. Finaliza esa sesión. |
| `ConnectionRefused` | El destino rechazó la conexión. Acota los reintentos y aplica espera exponencial. |
| `AddrInUse` | La dirección de enlace ya está ocupada. Elige una dirección disponible o configura deliberadamente la compartición del escucha. |
| `Interrupted` | Se interrumpió una llamada al sistema. Reintenta solo mientras la aplicación siga permitiendo la operación. |
| `UnexpectedEof` | El par remoto cerró el flujo antes de completarse `read_exact`. Trata el mensaje como truncado. |

## Opciones de socket y servicios concurrentes {#socket-options-and-concurrent-services}

`set_nodelay(true)` desactiva el algoritmo de Nagle. Elígelo según los
requisitos de latencia y tamaño de paquete del protocolo. `set_keepalive(true)`
activa TCP keepalive; no sustituye a los plazos de aplicación.

`TcpListener` y `TcpStream` son tipos de recurso `affine` propietarios de sus
sockets enlazados o conectados. Pasar cualquiera de los dos manejadores por
valor transfiere la propiedad; toma prestado un escucha para aceptar conexiones
o inspeccionar `local_addr()`. Descartar al propietario cierra el descriptor de
archivo subyacente.

La cola de conexiones pendientes y la compartición del escucha se seleccionan en
el momento del enlace con `TcpListener.bind_with_backlog(address, backlog)` (el
valor predeterminado de backlog es 1024) o `TcpListener.bind_reuseport(address)`.
El backlog de escucha es un límite de cola del núcleo, no un límite sobre los
manejadores activos de la aplicación. Aplica ese límite por separado.

La superficie de E/S asíncrona (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`)
opera sobre búferes `List<Byte>` (o `&[Byte]` para `write_all_bytes`).
`AsyncRead.poll_read` y `read_async` leen hasta `buf.capacity()` bytes (con un
tope de 64 KiB por sondeo) y añaden los bytes recibidos al final de `buf`, por
lo que debes preasignar capacidad con `List.with_capacity(...)`; en cambio, el
`Read.read` síncrono sobrescribe la porción mutable suministrada. No
intercambies estos contratos de búfer. Revisa también
[llamadas asíncronas tempranas y manejadores de tareas](/es/docs/cookbook/async-basics)
antes de convertir un bucle de aceptación bloqueante en un servicio concurrente.
Un modificador `async` por sí solo no establece atención concurrente, limpieza
por cancelación ni drenaje acotado.

## Véase también {#see-also}

- [API de redes](/es/docs/stdlib/net)
- [Escucha de Weft y límites de conexión](/es/docs/stdlib/net/weft/listener)
- [Fundamentos de async / await](/es/docs/cookbook/async-basics)
- [Manejo de errores](/es/docs/language/error-handling)
