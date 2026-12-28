---
title: Resolución DNS
description: Resuelve nombres de host — A, AAAA, MX, TXT, SRV, CNAME, PTR — con consultas asíncronas y resolutores personalizados.
locale: "es"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/es/docs/cookbook/dns"
---

# Resolución DNS {#dns-lookup}

Verum incluye un cliente DNS en Verum puro (RFC 1035 sobre UDP con respaldo TCP)
cuya implementación de protocolo no requiere `getaddrinfo` de libc.
La ruta subyacente de sockets del intérprete anfitrión puede usar libc; el
transporte AOT generado debe obedecer la
[frontera estricta de destino](/es/docs/architecture/no-libc-architecture).
Las funciones libres asíncronas participan en el entorno de ejecución asíncrono
y respetan los tiempos límite y la concurrencia estructurada.

## Inicio rápido {#quick-start}

Configura un `Resolver` personalizado en Verum puro e inspecciona un valor tipado
`DnsRecord` sin conexión ni dependencias de red externas:

```verum
mount core.net.addr.{Ipv4Addr};
mount core.net.dns.{DnsRecord, Resolver};

fn main() {
    let _resolver = Resolver.new()
        .nameserver(&"1.1.1.1")
        .timeout_ms(2500)
        .retries(2);

    let rec = DnsRecord.A(Ipv4Addr.new(127, 0, 0, 1));
    assert_eq(rec.record_type(), "A");
    assert_eq(rec.value_string(), "127.0.0.1");
    print(f"dns ok: {rec.record_type()} -> {rec.value_string()}");
}
```

## Resolución directa {#forward-resolution}

```verum
mount core.net.*;

async fn print_ips(host: &Text) {
    match lookup_host_async(host).await {
        Result.Ok(addrs) => {
            for a in &addrs { print(f"{host} -> {a}"); }
        }
        Result.Err(e) => eprint(f"dns: {e:?}"),
    }
}
```

Salida:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` devuelve tanto registros A como AAAA en forma de
`List<IpAddr>`. Las funciones específicas por familia son síncronas — no existen
`lookup_host_v4_async` ni `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

La superficie asíncrona de `core.net.dns` consiste en tres funciones libres:
`lookup_host_async`, `lookup_addr_async` y `resolve_async`. Todas las demás
funciones del módulo, incluido cada método de `Resolver`, son síncronas.

## Resolución inversa (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Salida: 1.1.1.1 -> one.one.one.one
```

Las búsquedas PTR están limitadas por tasa en la mayoría de resolutores
públicos. Reintenta con retroceso exponencial si necesitas resolución inversa
masiva — véase [Resiliencia](/es/docs/cookbook/resilience).

## Resolver para `connect()` {#resolve-for-connect}

```verum
mount core.net.{SocketAddr, TcpStream, resolve_async};

async fn connect_first() -> Result<TcpStream, Text> {
    let addrs: List<SocketAddr> = resolve_async(&"example.com", 443)
        .await
        .map_err(|e| f"{e}")?;

    TcpStream.connect_async(addrs[0])
        .await
        .map_err(|e| f"{e}")
}
```

`TcpStream.connect_async` es genérico sobre cualquier destino `ToSocketAddrs`,
así que en la mayor parte del código no necesitas llamar a `resolve_async`
directamente:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Resolución DNS implícita + connect:
    TcpStream.connect_async("example.com:443").await
}
```

Internamente, `ToSocketAddrs` resuelve el nombre de host, prueba cada dirección
resultante en orden y devuelve el primer socket exitoso.

### Conexión happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="No disponible"}
Happy-eyeballs (RFC 8305 — competir IPv4 e IPv6 con ventaja inicial para IPv6)
no está implementado. Ni `TcpStream.connect_happy_eyeballs_async` ni
`HappyEyeballsOptions` existen en `core.net`.

`TcpStream.connect` y `TcpStream.connect_async` resuelven mediante
`ToSocketAddrs` y prueban las direcciones devueltas secuencialmente:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Como el recorrido es secuencial, una dirección inalcanzable incurre en su tiempo
límite de conexión completo antes de intentar la siguiente dirección. Si
necesitas competir direcciones en paralelo, lanza explícitamente las conexiones
candidatas con `select`.
:::

## Resolutor personalizado {#custom-resolver}

Usa un `Resolver` cuando necesites:

- Un conjunto específico de servidores de nombres.
- Un tiempo límite o presupuesto de reintentos distinto al predeterminado.
- Tipos de registro más allá de A y AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP primero, respaldo TCP si se trunca
        .search_domain("corp.internal")
        .ndots(1)
}
```

La superficie de construcción de `Resolver` comprende `new`, `system`,
`nameserver`, `nameserver_ip`, `timeout_ms`, `retries`, `search_domain`,
`ndots` y `use_tcp`. No se incluyen validación DNSSEC ni almacenamiento en caché
por resolutor.

### Tipos de registro {#record-types}

Todos los métodos de consulta en `Resolver` son **síncronos**. Ninguna de las
tres funciones libres asíncronas (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) recibe un `Resolver`. Llama a estos métodos directamente o
descárgalos de un ejecutor asíncrono con `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA juntos
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (prioridad, servidor de intercambio)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — nombre completo del servicio ensamblado; devuelve (prioridad, peso, puerto, destino)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — búsqueda inversa
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME y SOA no tienen un método de conveniencia dedicado; solicítalos mediante
el método general `query`.

### Tipo de consulta arbitrario {#arbitrary-query-type}

```verum
mount core.net.{DnsError, DnsRecord, DnsRecordEntry, DnsRecordType, Resolver};

fn dump_records(resolver: &Resolver) -> Result<(), DnsError> {
    let entries: List<DnsRecordEntry> = resolver.query(&"example.com", DnsRecordType.A)?;

    for entry in &entries {
        print(f"ttl={entry.ttl}");
        match &entry.record {
            DnsRecord.A(addr)                    => print(f"A {addr}"),
            DnsRecord.AAAA(addr)                 => print(f"AAAA {addr}"),
            DnsRecord.CNAME(name)                => print(f"CNAME {name}"),
            DnsRecord.MX { priority, exchange }  => print(f"MX {priority} {exchange}"),
            DnsRecord.TXT(text)                  => print(f"TXT {text}"),
            DnsRecord.NS(host)                   => print(f"NS {host}"),
            DnsRecord.PTR(name)                  => print(f"PTR {name}"),
            DnsRecord.SRV { priority, weight, port, target } => {
                print(f"SRV {priority} {weight} {target}:{port}");
            }
            DnsRecord.SOA { mname, serial, .. }  => print(f"SOA {mname} {serial}"),
        }
    }
    Result.Ok(())
}
```

`DnsRecordType` tiene diez variantes: `A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`,
`PTR`, `SRV`, `SOA` y `ANY`. Cada `DnsRecordEntry` empareja un
`record: DnsRecord` con su `ttl: Int` en segundos.

## Almacenamiento en caché {#caching}

:::caution{title="Sin caché DNS integrada"}
`core.net.dns` no mantiene una caché interna de respuestas. Cada llamada a
`lookup`, `query` o a las funciones libres de resolución consulta directamente a
un servidor de nombres.

Si tu aplicación necesita caché DNS, almacena los resultados en tu propia caché
(por ejemplo, indexada por `(hostname, DnsRecordType)` y expirada usando el
campo `ttl` devuelto en cada `DnsRecordEntry`).
:::

## DNS sobre HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="No disponible"}
`core.net.dns` no incluye un transporte DNS sobre HTTPS (DoH). `Resolver` se
comunica sobre UDP plano con respaldo TCP (o TCP directamente mediante
`.use_tcp(true)`). Si necesitas DoH, codifica mensajes de red y envía peticiones
HTTPS usando [`Http1Client`](/es/docs/cookbook/http-client) contra el punto
final DoH que elijas.
:::

## Ayudantes de validación {#validation-helpers}

`core.net.dns` exporta `is_ip_address(&Text) -> Bool` e
`is_valid_domain(&Text) -> Bool` para evitar emitir consultas DNS para literales
IP o nombres de host mal formados:

```verum
mount core.net.{
    DnsError, IpAddr, Ipv4Addr, Ipv6Addr,
    is_ip_address, is_valid_domain, lookup_host_async,
};

fn parse_ip_literal(input: &Text) -> Maybe<IpAddr> {
    if let Result.Ok(v4) = Ipv4Addr.parse(input) {
        return Maybe.Some(IpAddr.V4(v4));
    }
    if let Result.Ok(v6) = Ipv6Addr.parse(input) {
        return Maybe.Some(IpAddr.V6(v6));
    }
    Maybe.None
}

fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) && is_valid_domain(input) && input.len() <= 253
}

async fn resolve_or_parse(host: &Text) -> Result<List<IpAddr>, DnsError> {
    if should_resolve(host) {
        lookup_host_async(host).await
    } else if let Maybe.Some(ip) = parse_ip_literal(host) {
        Result.Ok([ip])
    } else {
        Result.Err(DnsError.InvalidName)
    }
}
```

## Resolución masiva con contrapresión {#bulk-resolution-with-backpressure}

Para resolver muchos nombres de host de forma concurrente sin saturar al
servidor de nombres, acota la concurrencia con
`core.async.semaphore.AsyncSemaphore` dentro de un `nursery` y protege el mapa
de salida compartido con `Mutex`:

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.net.{IpAddr, lookup_host_async};
mount core.sync.Mutex;

async fn resolve_many(hosts: &List<Text>, concurrency: Int) -> Map<Text, List<IpAddr>> {
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out: Shared<Mutex<Map<Text, List<IpAddr>>>> = Shared.new(Mutex.new(Map.new()));

    nursery(on_error: wait_all) {
        for host in hosts {
            let sem_ref = sem.clone();
            let out_ref = out.clone();
            let host_owned = host.clone();
            spawn {
                if let Result.Ok(_permit) = sem_ref.acquire().await {
                    let ips = match lookup_host_async(&host_owned).await {
                        Result.Ok(found) => found,
                        Result.Err(_) => List.new(),
                    };
                    let mut guard = out_ref.lock().unwrap();
                    guard.insert(host_owned, ips);
                }
            };
        }
    }

    let guard = out.lock().unwrap();
    guard.clone()
}
```

## Errores DNS {#dns-errors}

`core.net.dns.DnsError` define 13 variantes:

| Variante de `DnsError` | Significado |
|---|---|
| `NotFound` | El dominio no existe (`NXDOMAIN`). |
| `HostNotFound` | No se pudo encontrar el host. |
| `TryAgain` | Fallo temporal de resolución; es seguro reintentar. |
| `NoRecovery` | Error no recuperable del resolutor. |
| `NoData` | Nombre de dominio válido, pero sin registros del tipo solicitado. |
| `Timeout` | No se recibió respuesta dentro del tiempo límite configurado. |
| `ServerError` | Error del servidor de nombres (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Nombre de dominio sintácticamente inválido. |
| `InvalidResponse` | Respuesta DNS mal formada (`FORMERR` o fallo de decodificación). |
| `NetworkError(Text)` | Fallo subyacente de socket o de red. |
| `Truncated` | La respuesta UDP quedó truncada (indicador `TC`) y requiere TCP. |
| `Refused` | El servidor de nombres rechazó la consulta (`REFUSED`). |
| `Other(Text)` | Cualquier otro fallo DNS con un mensaje descriptivo. |

## Pruebas {#testing}

:::caution{title="Sin contexto simulado integrado"}
`core.net.dns` no incluye un `MockResolver`, y `Resolver` es un valor plano en
lugar de un `context` de inyección de dependencias.
:::

Apunta un `Resolver` a un servidor de nombres de prueba en loopback para
pruebas sin conexión:

```verum
mount core.net.{Ipv4Addr, Resolver};

fn test_loopback_resolver() {
    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
        .timeout_ms(200)
        .retries(0)
        .use_tcp(false);

    match resolver.lookup(&"example.com") {
        Result.Ok(ips) => assert(ips.len() > 0),
        // Contra un puerto loopback sin enlazar, el SO puede devolver un error
        // de red en lugar de `Timeout`; maneja la variante de error real.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Las funciones libres (`lookup_host`, `lookup_addr`, `resolve` y sus
equivalentes `_async`) leen la configuración del resolutor del sistema y no
pueden redirigirse a un servidor de nombres de prueba; usa un `Resolver`
configurado cuando las pruebas deban permanecer fuera de la red pública.

## Véase también {#see-also}

- **[`stdlib/net`](/es/docs/stdlib/net)** — API completa de resolutor y tipos
  de registro.
- **[Servidor de eco TCP](/es/docs/cookbook/tcp)** — usa resolución con
  `ToSocketAddrs`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — usa resolución DNS
  internamente.
- **[Resiliencia](/es/docs/cookbook/resilience)** — patrones de reintento y
  disyuntor alrededor de llamadas de red.
