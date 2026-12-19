---
title: "Servidor de eco TCP"
description: "Un servidor y cliente de eco bloqueantes completos, entramado de flujo de bytes, E/S parcial y errores de socket."
locale: "es"
canonicalId: "cookbook/tcp"
canonicalSha256: "8cb669eb7ed45edc"
slug: "/es/docs/cookbook/tcp"
---

# Servidor de eco TCP {#tcp-echo-server}

TCP transporta un flujo ordenado de bytes. Una escritura puede llegar en
varias lecturas, y varias escrituras pueden llegar en una sola lectura. Un
protocolo de aplicación debe especificar sus propios límites de mensaje.

Los programas siguientes usan sockets bloqueantes y atienden una sola conexión.
Son un punto de partida para comprender el comportamiento del transporte. La
admisión concurrente, los plazos de petición, la cancelación y el drenado
requieren lógica adicional de servidor; consulta
[el listener de Weft](/es/docs/stdlib/net/weft/listener).

Para un *listener* asíncrono, `accept_async().await` espera una conexión. Usa
`accept_future()` cuando un ejecutor o una rama `select` necesite sondear el
`accept` explícitamente. Un *listener* vacío devuelve `Pending`. Soltar el
futuro pendiente deja el *listener* abierto y las conexiones en cola
disponibles para aceptaciones posteriores. Después de `Ready`, crea un nuevo
futuro para la siguiente conexión.

## Servidor {#server}

Guarda este programa completo en el `src/main.vr` de un cog y ejecuta
`verum run --tier interpret`. Enlaza la interfaz de *loopback*, acepta un
cliente, hace eco de cada fragmento recibido y termina cuando el cliente cierra
su lado de escritura.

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

`read` inicializa solo los primeros `count` bytes. El servidor escribe ese
prefijo, no el resto sin usar del búfer. Su requerimiento de memoria no crece
con el número de bytes enviados durante la conexión.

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

El cliente conoce la longitud de la respuesta, así que usa `read_exact`. Cerrar
la mitad de escritura señala el fin de entrada al servidor mientras deja la
mitad de lectura disponible para su respuesta. Un protocolo que mantenga las
conexiones abiertas necesita en cambio otro límite, como un prefijo de longitud
o un delimitador.

## Operaciones parciales y búferes vacíos {#partial-operations-and-empty-buffers}

`write` devuelve el número de bytes aceptados por el transporte. Ese número
puede ser menor que la porción (*slice*) suministrada. `Write.write_all`
repite la operación hasta escribir todos los bytes o producirse un error; una
escritura sin progreso es un error. Una escritura exitosa significa que el
transporte local aceptó los datos, no que la aplicación remota los haya
procesado o persistido.

`read` puede devolver menos bytes de los solicitados. Con un destino no vacío,
`Ok(0)` significa que el par ha cerrado su lado de escritura. Un destino vacío
también devuelve cero y, por tanto, no puede usarse para detectar desconexión.
`Read.read_exact` rellena todo el destino o informa un error, incluido un fin
de entrada inesperado.

Las operaciones síncronas aceptan porciones de bytes (*byte slices*), incluidas
porciones dentro de `List<Byte>` y arreglos fijos. Su unidad observable es el
byte, independiente de la representación interna del contenedor. Los datos
binarios, incluidos los bytes cero, no deben convertirse pasando por texto.

## Tiempos de espera y manejo de errores {#timeouts-and-error-handling}

`set_read_timeout` y `set_write_timeout` aceptan `Maybe.Some(milliseconds)`;
`Maybe.None` desactiva el tiempo de espera correspondiente del socket. Son
límites a nivel de socket sobre operaciones bloqueantes individuales. No
imponen un plazo sobre toda una petición, y la operación de conexión tiene un
ciclo de vida separado.

Los errores son valores `StreamError`. Inspecciona `error.kind()` para obtener
un `IoErrorKind`; no hagas coincidencia de patrones contra variantes ficticias
`IoError.Timeout` o `IoError.Cancelled`. Los tiempos de espera de socket pueden
aparecer como `WouldBlock` o `TimedOut`, según el sistema operativo.

| Tipo de error | Significado y respuesta |
|---|---|
| `WouldBlock`, `TimedOut` | Sin progreso dentro de las restricciones operativas del socket. Aplica la política de reintentos o plazos de la aplicación. |
| `ConnectionReset`, `BrokenPipe` | La conexión ya no es utilizable para la operación intentada. Termina esa sesión. |
| `ConnectionRefused` | El destino rechazó la conexión. Acota los reintentos y el retroceso. |
| `AddrInUse` | La dirección de enlace está ocupada. Elige una dirección disponible o configura deliberadamente la compartición del *listener*. |
| `Interrupted` | Una llamada al sistema fue interrumpida. Reintenta solo mientras la aplicación siga permitiendo la operación. |
| `UnexpectedEof` | El par cerró el flujo antes de completarse `read_exact`. Trata el mensaje como truncado. |

## Opciones de socket y servicios concurrentes {#socket-options-and-concurrent-services}

`set_nodelay(true)` desactiva el algoritmo de Nagle. Elígelo según los
requisitos de latencia y tamaño de paquete del protocolo. `set_keepalive(true)`
activa el *keepalive* TCP; no sustituye a los plazos de aplicación.

Un `TcpListener` posee su socket enlazado. Pasar el *listener* por valor
transfiere la propiedad. Tómalo prestado para aceptar conexiones o inspeccionar
su dirección local. Soltar al propietario cierra el *listener*.

La cola de espera (*backlog*) y la compartición del *listener* se eligen al
enlazar con `TcpListener.bind_with_backlog(address, backlog)` o
`TcpListener.bind_reuseport(address)`. Un *backlog* de escucha es un límite de
cola del núcleo, no un límite sobre los manejadores activos de la aplicación.
Aplica este último por separado.

Los protocolos de E/S asíncronos usan búferes `List<Byte>`. Su operación de
lectura añade al final los bytes recibidos, mientras que la operación síncrona
`Read` anterior sobrescribe una porción mutable suministrada. No intercambies
estos contratos de búfer. Revisa también
[llamadas asíncronas inmediatas y manejadores de tareas](/es/docs/cookbook/async-basics)
antes de convertir un bucle bloqueante de `accept` en un servicio concurrente.
Un modificador `async` por sí solo no establece manejo concurrente, limpieza de
cancelación ni drenado acotado.

## Véase también {#see-also}

- [API de redes](/es/docs/stdlib/net)
- [Listener de Weft y límites de conexión](/es/docs/stdlib/net/weft/listener)
- [Fundamentos de async / await](/es/docs/cookbook/async-basics)
- [Manejo de errores](/es/docs/language/error-handling)
