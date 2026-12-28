---
title: "Consulta DNS"
description: "Resolva nomes de host — A, AAAA, MX, TXT, SRV, CNAME, PTR — com consultas assíncronas e resolvedores personalizados."
locale: "pt-br"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/pt-br/docs/cookbook/dns"
---

# Consulta DNS {#dns-lookup}

Verum inclui um cliente DNS em Verum puro (RFC 1035 sobre UDP com fallback para TCP)
cuja implementação de protocolo não requer `getaddrinfo` da libc.
O caminho de soquete do interpretador de host subjacente pode usar libc; o
transporte AOT gerado deve obedecer ao [limite estrito de alvo](/pt-br/docs/architecture/no-libc-architecture).
As funções livres assíncronas participam do *runtime* assíncrono e respeitam
*timeouts* e concorrência estruturada.

## Início rápido {#quick-start}

Configure um `Resolver` personalizado em Verum puro e inspecione um valor
`DnsRecord` tipado offline sem dependências externas de rede:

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

## Resolução direta {#forward-resolution}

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

Saída:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` retorna tanto registros A quanto AAAA como uma
`List<IpAddr>`. As funções específicas de família são síncronas — não há
`lookup_host_v4_async` nem `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

A superfície assíncrona de `core.net.dns` consiste em três funções livres —
`lookup_host_async`, `lookup_addr_async` e `resolve_async`. Todas as
outras funções no módulo, incluindo todos os métodos de `Resolver`, são
síncronas.

## Resolução reversa (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Saída: 1.1.1.1 -> one.one.one.one
```

Consultas PTR sofrem limitação de taxa pela maioria dos resolvedores públicos.
Faça retentativas com *backoff* se precisar de resolução reversa em lote — consulte
[Resiliência](/pt-br/docs/cookbook/resilience).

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

`TcpStream.connect_async` é genérico sobre qualquer alvo `ToSocketAddrs`,
portanto na maioria dos códigos você não precisa chamar `resolve_async` diretamente:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Resolução DNS implícita + connect:
    TcpStream.connect_async("example.com:443").await
}
```

Nos bastidores, `ToSocketAddrs` resolve o nome de host, tenta cada endereço
resultante em ordem e retorna o primeiro soquete bem-sucedido.

### Conexão *happy-eyeballs* {#happy-eyeballs-connect}

:::caution{title="Indisponível"}
*Happy-eyeballs* (RFC 8305 — corrida entre IPv4 e IPv6 com vantagem inicial para
IPv6) não está implementado. Nem `TcpStream.connect_happy_eyeballs_async`
nem `HappyEyeballsOptions` existe em `core.net`.

`TcpStream.connect` e `TcpStream.connect_async` resolvem através de
`ToSocketAddrs` e tentam os endereços retornados sequencialmente:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Como o percurso é sequencial, um endereço inalcançável incorre em todo o seu
*timeout* de conexão antes que o próximo endereço seja tentado. Se você precisar
de corrida paralela entre endereços, faça a corrida das conexões candidatas
explicitamente com `select`.
:::

## Resolvedor personalizado {#custom-resolver}

Use um `Resolver` quando precisar de:

- Um conjunto específico de servidores de nomes (*nameservers*).
- Um *timeout* ou orçamento de retentativas diferente do padrão.
- Tipos de registro além de A e AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP primeiro, fallback TCP em caso de truncamento
        .search_domain("corp.internal")
        .ndots(1)
}
```

A superfície construtora em `Resolver` é `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`
e `use_tcp`. Validação DNSSEC e cache por resolvedor não estão incluídos.

### Tipos de registro {#record-types}

Todos os métodos de consulta em `Resolver` são **síncronos**. Nenhuma das três
funções livres assíncronas (`lookup_host_async`, `lookup_addr_async`,
`resolve_async`) recebe um `Resolver`. Chame esses métodos diretamente ou
descarregue-os de um executor assíncrono com `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA juntos
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (prioridade, exchange)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — nome de serviço completo montado; retorna (prioridade, peso, porta, alvo)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — consulta reversa
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME e SOA não possuem método de conveniência dedicado; solicite-os através
do método geral `query`.

### Tipo de consulta arbitrário {#arbitrary-query-type}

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

`DnsRecordType` possui dez variantes: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` e `ANY`. Cada `DnsRecordEntry` emparelha um
`record: DnsRecord` com seu `ttl: Int` em segundos.

## Cache {#caching}

:::caution{title="Sem cache DNS integrado"}
`core.net.dns` não mantém um cache interno de respostas. Toda chamada
a `lookup`, `query` ou às funções livres de consulta interroga um servidor
de nomes diretamente.

Se sua aplicação precisar de cache DNS, armazene os resultados no seu próprio
cache (por exemplo, indexado por `(hostname, DnsRecordType)` e expirado usando
o campo `ttl` retornado em cada `DnsRecordEntry`).
:::

## DNS sobre HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Indisponível"}
`core.net.dns` não inclui um transporte DNS sobre HTTPS (DoH).
`Resolver` comunica-se sobre UDP simples com fallback para TCP (ou TCP diretamente
via `.use_tcp(true)`). Se você precisar de DoH, codifique mensagens de fio e emita
requisições HTTPS usando [`Http1Client`](/pt-br/docs/cookbook/http-client) contra
o *endpoint* DoH escolhido.
:::

## Auxiliares de validação {#validation-helpers}

`core.net.dns` exporta `is_ip_address(&Text) -> Bool` e
`is_valid_domain(&Text) -> Bool` para que você possa evitar emitir consultas DNS
para literais IP ou nomes de host malformados:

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

## Resolução em lote com contrapressão {#bulk-resolution-with-backpressure}

Para resolver muitos nomes de host concorrentemente sem sobrecarregar o
servidor de nomes, limite a concorrência com `core.async.semaphore.AsyncSemaphore`
dentro de uma `nursery` e proteja o mapa de saída compartilhado com `Mutex`:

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

## Erros de DNS {#dns-errors}

`core.net.dns.DnsError` define 13 variantes:

| Variante de `DnsError` | Significado |
|---|---|
| `NotFound` | O domínio não existe (`NXDOMAIN`). |
| `HostNotFound` | Não foi possível encontrar o host. |
| `TryAgain` | Falha temporária na consulta; seguro tentar novamente. |
| `NoRecovery` | Erro irrecuperável do resolvedor. |
| `NoData` | Nome de domínio válido, mas sem registros do tipo solicitado. |
| `Timeout` | Nenhuma resposta recebida dentro do *timeout* configurado. |
| `ServerError` | Erro do servidor de nomes (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Nome de domínio sintaticamente inválido. |
| `InvalidResponse` | Resposta DNS malformada (`FORMERR` ou falha de decodificação). |
| `NetworkError(Text)` | Falha subjacente de soquete ou rede. |
| `Truncated` | Resposta UDP truncada (flag `TC`) e requer TCP. |
| `Refused` | O servidor de nomes recusou a consulta (`REFUSED`). |
| `Other(Text)` | Qualquer outra falha de DNS com uma mensagem descritiva. |

## Testes {#testing}

:::caution{title="Sem contexto de simulação integrado"}
`core.net.dns` não inclui um `MockResolver`, e `Resolver` é um valor comum
em vez de um `context` de injeção de dependência.
:::

Aponte um `Resolver` para um servidor de nomes de teste em *loopback* para
testes offline:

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
        // Contra uma porta de loopback não vinculada, o SO pode retornar um erro
        // de rede em vez de `Timeout`; trate a variante de erro real.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

As funções livres (`lookup_host`, `lookup_addr`, `resolve` e suas
contrapartes `_async`) leem a configuração do resolvedor do sistema e não podem
ser redirecionadas para um servidor de nomes de teste; use um `Resolver`
configurado quando os testes precisarem ficar fora da rede pública.

## Veja também {#see-also}

- **[`stdlib/net`](/pt-br/docs/stdlib/net)** — API completa de resolvedor e
  tipos de registro.
- **[Servidor de eco TCP](/pt-br/docs/cookbook/tcp)** — usa resolução
  `ToSocketAddrs`.
- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — usa resolução DNS
  por baixo dos panos.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — padrões de retentativa e
  disjuntor (*circuit breaker*) em chamadas de rede.
