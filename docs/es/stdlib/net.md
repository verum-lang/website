---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS y DNS mediante las interfaces de red y de tiempo de ejecución de plataforma de Verum."
status: partial
locale: "es"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/es/docs/stdlib/net"
---

# `core.net` — redes {#core-net-networking}

Las API de red utilizan la interfaz de sistema de Verum. Los manejadores del
intérprete anfitrión pueden usar `std::net` de Rust y libc; la red AOT
generada debe obedecer el límite estricto del objetivo sin libc. Ambas rutas
deben implementar la misma semántica de API. Consulte los
[requisitos de dependencias de anfitrión y AOT](/es/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` analiza una URL en sus componentes. El método `host()`
devuelve el anfitrión de su autoridad. Para una URL como
`https://user@example.org:443/path`, el anfitrión devuelto es `example.org`.
Una URL sin autoridad devuelve `None`. Monte `Url` desde `core.net` para el tipo
general de URL y `HttpUrl` para el tipo de URL del cliente HTTP.

La URL analizada también expone su esquema en minúsculas mediante `scheme()` y
su puerto numérico explícito mediante `port()`. El puerto es `None` cuando la
URL lo omite.

Un transporte HTTP que implemente `core.net.http.HttpClient` puede consumir la
solicitud con `request.into_parts()`. La tupla contiene el método, la URL, la
versión HTTP, las cabeceras y el cuerpo propio opcional. `None` y un cuerpo
vacío suministrado explícitamente permanecen distinguibles.

Clonar una `core.net.http.Cookie` conserva su política opcional `SameSite`. Una
cookie sin política omite el atributo de `to_set_cookie_header()`. Un
`SameSite.None` explícito produce `SameSite=None`. `SameSite.Lax` y
`SameSite.Strict` conservan sus valores de cabecera correspondientes.

## Registros DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` devuelve un `Text` propio que contiene el
mnemónico del registro, como `A`, `AAAA` o `MX`. La etiqueta permanece
disponible después de que el registro salga de ámbito.

## Tiempo de espera de conexión TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` acepta un destino
`ToSocketAddrs` y un tiempo de espera positivo en milisegundos. Las conexiones
candidatas comparten un único presupuesto monótono. La resolución síncrona de
nombres también consume del presupuesto y puede retornar después del plazo. Una
llamada exitosa devuelve un flujo bloqueante que soporta los protocolos estándar
`Read` y `Write`.

Un `SocketAddr` conserva su dirección IP, la información de flujo IPv6 y el
ámbito de interfaz al llamar a `with_port(port)`. Los puertos abarcan de 0 a
65535. Use `address.with_port(0)` para solicitar un puerto disponible al enlazar
un socket nuevo.

## Tiempos de espera de socket y clase de tráfico {#socket-timeouts-and-traffic-class}

En flujos TCP y sockets UDP, `set_read_timeout` y `set_write_timeout` afectan
a una dirección cada vez. Pase `Maybe.None` para limpiar ese tiempo de espera.
En Windows, el tiempo de espera debe caber en un valor de milisegundos sin signo
de 32 bits.

Para UDP, `set_ip_tos` y `set_ipv6_tclass` solicitan una clase de tráfico
saliente. Las llamadas correspondientes `set_ip_recvtos` y `set_ipv6_recvtclass`
solicitan datos auxiliares para datagramas entrantes. Compruebe cada resultado.
Un proveedor de sockets puede rechazar una opción. Una solicitud exitosa por sí
sola no puede establecer qué clase de tráfico recibió un par.

## Propiedad de sockets {#socket-ownership}

Un `TcpStream` o `UdpSocket` posee su manejador de socket. En Linux y macOS,
`try_clone()` devuelve un segundo manejador hacia el mismo extremo. Cada
manejador se cierra de forma independiente, por lo que el duplicado puede enviar
y recibir después de que el original salga de ámbito. En Windows, ambos métodos
devuelven un error de E/S de tipo `Unsupported`.

`TcpListener` y `UnixListener` son afines. Mover un listener transfiere su
propiedad. Liberar al propietario cierra su descriptor. El valor devuelto por
`as_raw_fd()` es prestado. Duplíquelo antes de entregar a otro propietario un
manejador que pueda cerrarse de forma independiente.

## Listeners heredados {#inherited-listeners}

En Linux y macOS, llame a `core.net.shutdown.listen_fds()` al arrancar, antes de
reutilizar descriptores o iniciar hilos. Comprueba `LISTEN_PID` frente al
proceso actual y lee un `LISTEN_FDS` decimal positivo. Si el supervisor
proporciona `LISTEN_PIDFDID`, el proceso también debe poder verificar su
identidad `pidfd` de Linux. Una llamada exitosa habilita `close-on-exec` en cada
descriptor anunciado, empezando en 3. Un error en un descriptor posterior puede
dejar descriptores anteriores marcados con `close-on-exec`.

`listen_fd(index)` busca una posición basada en cero. Obtenga todas las
posiciones antes de cerrar cualquier descriptor. El entorno se conserva, y las
búsquedas repetidas devuelven el mismo número de descriptor.

Use `core.net.shutdown.tcp_listener_from_raw_fd(fd)` o
`core.net.shutdown.unix_listener_from_raw_fd(fd)` dentro de un bloque `unsafe`
solo si posee exclusivamente el descriptor y puede evitar el cierre o reemplazo
concurrente. La función comprueba la familia del socket, el tipo de flujo y el
estado de escucha, y habilita `close-on-exec`. En caso de éxito, use únicamente
el listener devuelto. En `Err(IoError)`, usted sigue siendo propietario del
descriptor. Las direcciones de listeners Unix deben poder representarse en
UTF-8. En otras plataformas, estas funciones devuelven un error de operación no
soportada.

## Flujos de dominio Unix {#unix-domain-streams}

En Linux y macOS, `core.net.unix.UnixListener.bind(&path)` crea un listener de
flujo local. Un cliente usa `UnixStream.connect(&path)`. Tanto
`listener.accept()` como `listener.accept_async().await` devuelven el flujo del
par y su ruta opcional. Elimine la ruta de un socket del sistema de archivos
tras cerrar el listener si necesita reutilizar ese nombre.

`UnixStream.read_async(&mut bytes).await` añade bytes a una `List<Byte>` con
espacio reservado para la lectura. El resultado indica el número de bytes
añadidos. Después de que el par llame a `shutdown(ShutdownKind.Write)`, una
lectura devuelve cero una vez consumidos los bytes enviados previamente.

Use `stream.peer_cred()` para consultar al núcleo por el par conectado. Un
resultado exitoso contiene un registro `PeerCred` con un ID de proceso
(`pid: Int32`), un ID de usuario efectivo (`uid: UInt32`) y un ID de grupo
efectivo (`gid: UInt32`). Un PID negativo indica un proceso desconocido. Use el
resultado de la consulta al verificar la identidad. El código de aplicación puede
construir registros con números arbitrarios.

### Paso de descriptores de archivo {#passing-file-descriptors}

La implementación `SCM_RIGHTS` en `core/net/unix.vr` apunta a Linux y macOS de
64 bits little-endian. Ambos métodos devuelven `Result<Int, FdPassingError>`.
Use `core.sys.common.FileDesc` para el tipo de descriptor. El recuento indica el
número de bytes de carga útil transferidos. Proporcione un segmento de bytes no
vacío. Cada llamada gestiona hasta 4096 bytes y 253 descriptores.

- `stream.send_fds(buf, fds)` toma prestados un `&[Byte]` y un `&[FileDesc]`.
  El emisor conserva la propiedad. Tras una escritura corta positiva, envíe los
  bytes restantes sin repetir los descriptores.
- `stream.recv_fds(buf, fds)` escribe en un `&mut [Byte]` y añade los nuevos
  descriptores a un `&mut List<FileDesc>`. El llamador posee cada nuevo
  descriptor y debe cerrarlo exactamente una vez. Si el par solo envía datos,
  la lista permanece sin cambios. `Ok(0)` indica fin de flujo.

Linux establece `close-on-exec` al instalar los descriptores. En macOS,
`recv_fds` establece el indicador tras la recepción. Serialice la llamada con
`fork` y `exec` para evitar que un hijo herede descriptores en ese intervalo.

Ante un error de recepción, el método cierra cualquier descriptor que haya
recuperado y deja intactas las entradas existentes. El socket puede haber
consumido ya los bytes asociados.

| Variante de `FdPassingError` | Significado |
| --- | --- |
| `Os(code)` | Una llamada al sistema falló con el `errno` de la plataforma. |
| `Malformed(message)` | Entrada o datos de control inválidos, incluido un segmento de bytes vacío o demasiados descriptores. |
| `ControlBufferTooSmall { need, have }` | Los campos públicos indican el espacio requerido y disponible en bytes. En caso de truncamiento, `need` puede ser una cota inferior. |
| `NotImplemented(message)` | La compilación carece de paso de descriptores para este objetivo. |

Las comprobaciones con sockets reales cubren la transferencia de descriptores
mediante el intérprete empaquetado de macOS. La ejecución en Linux y los binarios
nativos permanecen sin verificar.

## Transporte TLS {#tls-transport}

`core.net.tls` implementa el transporte TLS 1.3 en Verum puro sobre
[`core.net.tls13`](/es/docs/stdlib/net/tls/) (RFC 8446), sin requerir una
biblioteca TLS externa en C ni un proveedor TLS separado del anfitrión.
`SystemCerts.load()` carga los certificados raíz de confianza desde
`SSL_CERT_FILE` (cuando está definida y es legible) y desde los paquetes PEM
canónicos del sistema operativo en macOS, Linux, Windows y FreeBSD.

`core.net.tls.TlsStream.connect` consume un flujo TCP conectado, un nombre de
servidor (SNI) y una configuración de cliente `TlsConfig`. Un servidor pasa su
flujo y una configuración con una identidad (`with_identity`) a
`TlsStream.accept`. `TlsConfig.is_server()` informa el rol configurado. Un
flujo establecido expone su dirección local mediante `local_addr()` y acepta
un tiempo de espera de socket mediante `set_read_timeout()`.

Los adaptadores de MySQL y PostgreSQL cambian a E/S cifrada únicamente después
de que la negociación tenga éxito. `Server.serve_tls` de Weft acepta
conexiones TCP y pasa cada una por la negociación TLS 1.3 de servidor en Verum
puro antes de invocar HTTP.

## Véase también {#see-also}

- **[`core.net.tls13`](/es/docs/stdlib/net/tls/)** — motor del protocolo
  TLS 1.3 en Verum puro (RFC 8446).
- **[`core.net.quic`](/es/docs/stdlib/net/quic/)** — transporte QUIC v1 en
  Verum puro (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/es/docs/stdlib/net/http3/)** —
  HTTP/3 y QPACK en Verum puro (RFC 9114 / 9204).
- **[`core.net.http2`](/es/docs/stdlib/http2)** — entramado HTTP/2, HPACK y
  control de flujo en Verum puro.
- **[io](/es/docs/stdlib/io)** — protocolos `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/es/docs/stdlib/async)** — el ejecutor que impulsa la E/S de red.
- **[sys](/es/docs/stdlib/sys)** — llamadas al sistema V-LLSI bajo la pila de red.
- **[encoding](/es/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/es/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / hashing de contraseñas / tokens CSPRNG /
  HPKE / Merkle.
- **[Proxy inverso Weft](/es/docs/stdlib/net/weft/overview)** —
  middleware de pool de conexiones, comprobación de estado, balanceo de carga,
  disyuntor, reintento y limitador de tasa.