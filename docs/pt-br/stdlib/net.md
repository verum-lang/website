---
sidebar_position: 1
title: net
description: TCP, UDP, HTTP, TLS e DNS por meio das interfaces de rede e runtime de plataforma do Verum.
status: partial
locale: "pt-br"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/pt-br/docs/stdlib/net"
---

# `core.net` — Redes {#core-net-networking}

As APIs de rede utilizam a interface de sistema do Verum. Os manipuladores do interpretador no host podem
usar `std::net` do Rust e libc; o código de rede AOT gerado deve obedecer estritamente à
fronteira de destino sem libc (*no-libc*). Ambos os caminhos devem implementar a mesma semântica de API.
Consulte os [requisitos de dependência do host e AOT](/pt-br/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` analisa uma URL em seus componentes. O método `host()`
retorna o host da sua autoridade. Para uma URL como
`https://user@example.org:443/path`, o host retornado é `example.org`.
Uma URL sem autoridade retorna `None`. Importe `Url` de `core.net` para o tipo geral de URL e `HttpUrl` para o tipo de URL do cliente HTTP.

A URL analisada também expõe seu esquema em letras minúsculas por meio de `scheme()` e sua porta numérica explícita por meio de `port()`. A porta é `None` quando a URL a omite.

Um transporte HTTP que implementa `core.net.http.HttpClient` pode consumir a
requisição com `request.into_parts()`. A tupla contém o método, a URL, a versão
HTTP, os cabeçalhos e o corpo próprio opcional. `None` e um corpo vazio
fornecido explicitamente permanecem distinguíveis.

Clonar um `core.net.http.Cookie` preserva sua política `SameSite` opcional. Um cookie sem política omite o atributo de `to_set_cookie_header()`. Um `SameSite.None` explícito produz `SameSite=None`. `SameSite.Lax` e `SameSite.Strict` mantêm seus respectivos valores de cabeçalho.

## Registros DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` retorna um `Text` próprio contendo
o mnemônico do registro, como `A`, `AAAA` ou `MX`. O rótulo permanece
disponível após o registro sair de escopo.

## Tempo limite de conexão TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` aceita um
endpoint `ToSocketAddrs` e um tempo limite positivo em milissegundos. Conexões
candidatas compartilham um único orçamento monotônico. A resolução síncrona de nomes também
consome o orçamento e pode retornar após o prazo. Uma chamada bem-sucedida
retorna um fluxo bloqueante que suporta os protocolos padrão `Read` e `Write`.

Um `SocketAddr` mantém seu endereço IP, informações de fluxo IPv6 e escopo de
interface quando você chama `with_port(port)`. As portas variam de 0 a 65535. Use
`address.with_port(0)` para solicitar uma porta disponível ao vincular um novo soquete.

## Tempos limite de soquete e classe de tráfego {#socket-timeouts-and-traffic-class}

Em fluxos TCP e soquetes UDP, `set_read_timeout` e `set_write_timeout`
afetam uma direção por vez. Passe `Maybe.None` para limpar esse tempo limite.
No Windows, o tempo limite deve caber em um valor sem sinal de 32 bits em milissegundos.

Para UDP, `set_ip_tos` e `set_ipv6_tclass` solicitam uma classe de tráfego de
saída. As chamadas correspondentes `set_ip_recvtos` e `set_ipv6_recvtclass`
solicitam dados auxiliares para datagramas de entrada. Verifique cada resultado. Um provedor
de soquetes pode recusar uma opção. Uma solicitação bem-sucedida por si só não pode estabelecer
a classe de tráfego que um par recebeu.

## Posse de soquetes {#socket-ownership}

Um `TcpStream` ou `UdpSocket` detém a posse do seu handle de soquete. No Linux e no macOS,
`try_clone()` retorna um segundo handle para o mesmo endpoint. Cada handle
fecha de forma independente, de modo que a duplicata pode enviar e receber depois que o
original sai de escopo. No Windows, ambos os métodos retornam um erro de E/S
do tipo `Unsupported`.

`TcpListener` e `UnixListener` são afins. Mover um listener transfere a
posse. Descartar o proprietário fecha seu descritor. O valor retornado por
`as_raw_fd()` é emprestado. Duplique-o antes de entregar a outro proprietário um
handle que possa ser fechado de forma independente.

## Listeners herdados {#inherited-listeners}

No Linux e no macOS, chame `core.net.shutdown.listen_fds()` na inicialização,
antes de reutilizar descritores ou iniciar threads. Ele verifica `LISTEN_PID`
em relação ao processo atual e lê um `LISTEN_FDS` decimal positivo.
Se o supervisor fornecer `LISTEN_PIDFDID`, o processo também deve ser
capaz de verificar sua identidade de pidfd no Linux. Uma chamada bem-sucedida habilita
close-on-exec em todos os descritores anunciados, começando em 3. Um erro
em um descritor posterior pode deixar descritores anteriores marcados com close-on-exec.

`listen_fd(index)` consulta uma posição baseada em zero. Busque todas as posições
antes de fechar qualquer descritor. O ambiente é retido e consultas
repetidas retornam o mesmo número de descritor.

Use `core.net.shutdown.tcp_listener_from_raw_fd(fd)` ou
`core.net.shutdown.unix_listener_from_raw_fd(fd)` em um bloco `unsafe`
apenas se você detiver a posse exclusiva do descritor e puder impedir fechamento
ou substituição concorrente. A função verifica a família do soquete, o tipo do fluxo
e o estado de escuta, e habilita close-on-exec. Em caso de sucesso, use apenas
o listener retornado. Em `Err(IoError)`, você ainda detém a posse do descritor.
Endereços de listener Unix devem ser representáveis como UTF-8. Em outras
plataformas, essas funções retornam um erro de operação não suportada.

## Fluxos de domínio Unix {#unix-domain-streams}

No Linux e no macOS, `core.net.unix.UnixListener.bind(&path)` cria um
listener de fluxo local. Um cliente usa `UnixStream.connect(&path)`. Tanto
`listener.accept()` quanto `listener.accept_async().await` retornam o fluxo do par
e seu nome de caminho opcional. Remova o nome de caminho de um soquete do sistema de arquivos
após fechar o listener se você precisar reutilizar esse nome.

`UnixStream.read_async(&mut bytes).await` anexa a um `List<Byte>` com
espaço reservado para a leitura. O resultado fornece o número de bytes anexados.
Depois que o par chama `shutdown(ShutdownKind.Write)`, uma leitura retorna zero
assim que os bytes enviados anteriormente tiverem sido consumidos.

Use `stream.peer_cred()` para consultar o kernel pelo par conectado. Um
resultado bem-sucedido contém um registro `PeerCred` com um ID de processo
(`pid: Int32`), um ID de usuário efetivo (`uid: UInt32`) e um ID de grupo
efetivo (`gid: UInt32`). Um PID negativo indica um processo desconhecido.
Use o resultado da consulta ao verificar a identidade. Código da aplicação pode
construir registros com números arbitrários.

### Passagem de descritores de arquivo {#passing-file-descriptors}

A implementação de `SCM_RIGHTS` em `core/net/unix.vr` tem como alvo Linux e macOS
de 64 bits little-endian. Ambos os métodos retornam `Result<Int, FdPassingError>`.
Use `core.sys.common.FileDesc` para o tipo do descritor.
A contagem fornece o número de bytes de payload transferidos. Forneça uma fatia de bytes
não vazia. Cada chamada lida com até 4096 bytes e 253 descritores.

- `stream.send_fds(buf, fds)` toma emprestado um `&[Byte]` e um `&[FileDesc]`.
  O remetente mantém a posse. Após uma escrita curta positiva, envie os
  bytes restantes sem repetir os descritores.
- `stream.recv_fds(buf, fds)` escreve em um `&mut [Byte]` e anexa
  novos descritores a um `&mut List<FileDesc>`. O chamador detém a posse de cada novo
  descritor e deve fechá-lo exatamente uma vez. Se o par enviar apenas dados,
  a lista permanece inalterada. `Ok(0)` indica fim de fluxo.

O Linux define close-on-exec ao instalar os descritores. No macOS,
`recv_fds` define a flag após o recebimento. Serialize a chamada com `fork`
e `exec` para evitar que um filho herde descritores nesse intervalo.

Em um erro de recebimento, o método fecha quaisquer descritores que recuperou e
deixa as entradas existentes intactas. O soquete pode já ter consumido
os bytes associados.

| Variante `FdPassingError` | Significado |
| --- | --- |
| `Os(code)` | Uma chamada de sistema falhou com o `errno` da plataforma. |
| `Malformed(message)` | Entrada ou dados de controle inválidos, incluindo uma fatia de bytes vazia ou descritores demais. |
| `ControlBufferTooSmall { need, have }` | Os campos públicos fornecem o espaço necessário e disponível em bytes. Em caso de truncamento, `need` pode ser um limite inferior. |
| `NotImplemented(message)` | A compilação não possui passagem de descritores para este alvo. |

Verificações com soquetes ao vivo cobrem a transferência de descritores por meio do interpretador
empacotado para macOS. A execução no Linux e binários nativos permanecem não verificados.

## Transporte TLS {#tls-transport}

`core.net.tls` implementa o transporte TLS 1.3 em Verum puro sobre
[`core.net.tls13`](/pt-br/docs/stdlib/net/tls/) (RFC 8446), sem exigir uma
biblioteca TLS externa em C nem um provedor TLS separado no host.
`SystemCerts.load()` carrega certificados raiz confiáveis de `SSL_CERT_FILE` (quando
definido e legível) e dos pacotes PEM canônicos do sistema operacional no macOS,
Linux, Windows e FreeBSD.

`core.net.tls.TlsStream.connect` consome um fluxo TCP conectado, o nome do servidor
(SNI) e o `TlsConfig` do cliente. Um servidor passa seu fluxo e uma configuração
com uma identidade (`with_identity`) para `TlsStream.accept`.
`TlsConfig.is_server()` informa o papel configurado. Um fluxo estabelecido
expõe seu endereço local por meio de `local_addr()` e aceita um tempo limite de soquete
por meio de `set_read_timeout()`.

Os adaptadores MySQL e PostgreSQL mudam para E/S criptografada somente após o
handshake ser bem-sucedido. O `Server.serve_tls` do Weft aceita conexões TCP e
passa cada uma pelo handshake de servidor TLS 1.3 em Verum puro antes de
invocar HTTP.

## Veja também {#see-also}

- **[`core.net.tls13`](/pt-br/docs/stdlib/net/tls/)** — motor do protocolo
  TLS 1.3 em Verum puro (RFC 8446).
- **[`core.net.quic`](/pt-br/docs/stdlib/net/quic/)** — transporte QUIC v1 em Verum puro
  (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/pt-br/docs/stdlib/net/http3/)** —
  HTTP/3 e QPACK em Verum puro (RFC 9114 / 9204).
- **[`core.net.http2`](/pt-br/docs/stdlib/http2)** — enquadramento HTTP/2,
  HPACK e controle de fluxo em Verum puro.
- **[io](/pt-br/docs/stdlib/io)** — protocolos `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/pt-br/docs/stdlib/async)** — o executor que conduz a E/S de rede.
- **[sys](/pt-br/docs/stdlib/sys)** — chamadas de sistema V-LLSI sob a pilha de rede.
- **[encoding](/pt-br/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/pt-br/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / hashing de senhas / tokens CSPRNG /
  HPKE / Merkle.
- **[Proxy reverso Weft](/pt-br/docs/stdlib/net/weft/overview)** —
  middleware de pool de conexões, verificação de integridade, balanceador de carga, disjuntor (*circuit-breaker*),
  novas tentativas e limitador de taxa.
