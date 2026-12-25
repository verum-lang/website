---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS e DNS tramite il networking di Verum e le interfacce di runtime della piattaforma."
status: partial
locale: "it"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/it/docs/stdlib/net"
---

# `core.net` — Networking {#core-net-networking}

Le API di rete utilizzano l'interfaccia di sistema di Verum. I gestori dell'interprete host possono
usare Rust `std::net` e libc; il networking AOT generato deve rispettare il rigoroso
confine del target senza libc (*no-libc*). Entrambi i percorsi devono implementare la stessa semantica delle API.
Vedi i [requisiti delle dipendenze per host e AOT](/it/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` analizza un URL nei suoi componenti. Il metodo `host()`
restituisce l'host dalla sua authority. Per un URL come
`https://user@example.org:443/path`, l'host restituito è `example.org`.
Un URL privo di authority restituisce `None`. Importa (`mount`) `Url` da `core.net` per il tipo URL generico e `HttpUrl` per il tipo URL del client HTTP.

L'URL analizzato espone anche il proprio schema in minuscolo tramite `scheme()` e la porta numerica esplicita tramite `port()`. La porta è `None` quando l'URL la omette.

Un trasporto HTTP che implementa `core.net.http.HttpClient` può consumare la
richiesta con `request.into_parts()`. La tupla contiene il metodo, l'URL, la versione
HTTP, gli header e un corpo opzionale di proprietà. `None` e un corpo vuoto fornito
esplicitamente restano distinguibili.

La clonazione di un `core.net.http.Cookie` preserva la sua policy `SameSite` opzionale. Un cookie privo di policy omette l'attributo da `to_set_cookie_header()`. Un `SameSite.None` esplicito produce `SameSite=None`. `SameSite.Lax` e `SameSite.Strict` mantengono i rispettivi valori dell'header.

## Record DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` restituisce un `Text` di proprietà contenente
il mnemonico del record, come `A`, `AAAA` o `MX`. L'etichetta rimane
disponibile dopo che il record esce dallo scope.

## Timeout di connessione TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` accetta un
endpoint `ToSocketAddrs` e un timeout positivo in millisecondi. Le connessioni
candidate condividono un unico budget monotono. Anche la risoluzione sincrona dei nomi
consuma il budget e può terminare dopo la scadenza. Una chiamata riuscita
restituisce uno stream bloccante che supporta i protocolli standard `Read` e `Write`.

Un `SocketAddr` conserva il proprio indirizzo IP, le informazioni di flusso IPv6 e lo scope
dell'interfaccia quando chiami `with_port(port)`. Le porte vanno da 0 a 65535. Usa
`address.with_port(0)` per richiedere una porta disponibile quando esegui il bind di un nuovo socket.

## Timeout dei socket e classe di traffico {#socket-timeouts-and-traffic-class}

Su stream TCP e socket UDP, `set_read_timeout` e `set_write_timeout`
influenzano una direzione alla volta. Passa `Maybe.None` per cancellare quel timeout.
Su Windows il timeout deve rientrare in un valore millisecondi senza segno a 32 bit.

Per UDP, `set_ip_tos` e `set_ipv6_tclass` richiedono una classe di traffico
in uscita. Le corrispondenti chiamate `set_ip_recvtos` e `set_ipv6_recvtclass`
richiedono dati ausiliari per i datagrammi in ingresso. Controlla ogni risultato. Un provider
di socket può rifiutare un'opzione. Una richiesta riuscita da sola non può stabilire
la classe di traffico ricevuta dal peer.

## Proprietà dei socket {#socket-ownership}

Un `TcpStream` o `UdpSocket` possiede il proprio handle del socket. Su Linux e macOS,
`try_clone()` restituisce un secondo handle allo stesso endpoint. Ogni handle
si chiude indipendentemente, quindi il duplicato può inviare e ricevere dopo che
l'originale è uscito dallo scope. Su Windows, entrambi i metodi restituiscono un errore I/O
di tipo `Unsupported`.

`TcpListener` e `UnixListener` sono affini. Spostare un listener ne trasferisce
la proprietà. Rilasciare (*drop*) il proprietario chiude il suo descrittore. Il valore restituito da
`as_raw_fd()` è preso in prestito. Duplicalo prima di fornire a un altro proprietario un
handle chiudibile indipendentemente.

## Listener ereditati {#inherited-listeners}

Su Linux e macOS, chiama `core.net.shutdown.listen_fds()` all'avvio,
prima di riutilizzare descrittori o avviare thread. Confronta `LISTEN_PID`
con il processo corrente e legge un decimale positivo `LISTEN_FDS`.
Se il supervisore fornisce `LISTEN_PIDFDID`, il processo deve anche essere in
grado di verificare la propria identità pidfd Linux. Una chiamata riuscita abilita
close-on-exec su ogni descrittore annunciato, a partire da 3. Un errore
su un descrittore successivo può lasciare i descrittori precedenti marcati close-on-exec.

`listen_fd(index)` cerca una posizione a base zero. Recupera tutte le posizioni
prima di chiudere qualsiasi descrittore. L'ambiente viene conservato e ricerche
ripetute restituiscono lo stesso numero di descrittore.

Usa `core.net.shutdown.tcp_listener_from_raw_fd(fd)` o
`core.net.shutdown.unix_listener_from_raw_fd(fd)` in un blocco `unsafe`
solo se possiedi esclusivamente il descrittore e puoi prevenire chiusure o
sostituzioni concorrenti. La funzione verifica la famiglia del socket, il tipo di stream
e lo stato di ascolto e abilita close-on-exec. In caso di successo, usa solo
il listener restituito. In caso di `Err(IoError)`, possiedi ancora il descrittore.
Gli indirizzi dei listener Unix devono essere rappresentabili come UTF-8. Su altre
piattaforme queste funzioni restituiscono un errore di operazione non supportata.

## Stream su dominio Unix {#unix-domain-streams}

Su Linux e macOS, `core.net.unix.UnixListener.bind(&path)` crea un
listener di stream locale. Un client usa `UnixStream.connect(&path)`. Sia
`listener.accept()` sia `listener.accept_async().await` restituiscono lo stream del
peer e il suo percorso opzionale. Rimuovi il percorso di un socket su filesystem
dopo la chiusura del listener se devi riutilizzare quel nome.

`UnixStream.read_async(&mut bytes).await` accoda a una `List<Byte>` con
spazio riservato per la lettura. Il risultato fornisce il numero di byte accodati.
Dopo che il peer ha chiamato `shutdown(ShutdownKind.Write)`, una lettura restituisce zero
una volta consumati i byte precedentemente inviati.

Usa `stream.peer_cred()` per interrogare il kernel riguardo al peer connesso. Un
risultato riuscito contiene un record `PeerCred` con un ID di processo
(`pid: Int32`), un ID utente effettivo (`uid: UInt32`) e un ID di gruppo effettivo
(`gid: UInt32`). Un PID negativo indica un processo sconosciuto.
Usa il risultato della query quando verifichi l'identità. Il codice applicativo può
costruire record con numeri arbitrari.

### Passaggio di descrittori di file {#passing-file-descriptors}

L'implementazione di `SCM_RIGHTS` in `core/net/unix.vr` è destinata a Linux
e macOS a 64 bit little-endian. Entrambi i metodi restituiscono `Result<Int, FdPassingError>`.
Usa `core.sys.common.FileDesc` per il tipo di descrittore.
Il conteggio fornisce il numero di byte di payload trasferiti. Fornisci una slice di byte
non vuota. Ogni chiamata gestisce fino a 4096 byte e 253 descrittori.

- `stream.send_fds(buf, fds)` prende in prestito un `&[Byte]` e un `&[FileDesc]`.
  Il mittente conserva la proprietà. Dopo una scrittura breve positiva, invia i
  byte rimanenti senza ripetere i descrittori.
- `stream.recv_fds(buf, fds)` scrive in un `&mut [Byte]` e accoda
  i nuovi descrittori a una `&mut List<FileDesc>`. Il chiamante possiede ciascun nuovo
  descrittore e deve chiuderlo esattamente una volta. Se il peer invia solo dati,
  la lista rimane invariata. `Ok(0)` indica la fine dello stream.

Linux imposta close-on-exec all'installazione dei descrittori. Su macOS,
`recv_fds` imposta il flag dopo la ricezione. Serializza la chiamata con `fork`
ed `exec` per impedire a un processo figlio di ereditare i descrittori in quell'intervallo.

In caso di errore di ricezione, il metodo chiude tutti i descrittori recuperati e
lascia intatte le voci esistenti. Il socket potrebbe aver già consumato
i byte associati.

| Variante `FdPassingError` | Significato |
| --- | --- |
| `Os(code)` | Una chiamata di sistema è fallita con l'`errno` della piattaforma. |
| `Malformed(message)` | Input o dati di controllo non validi, inclusa una slice di byte vuota o troppi descrittori. |
| `ControlBufferTooSmall { need, have }` | I campi pubblici indicano lo spazio richiesto e disponibile in byte. In caso di troncamento, `need` può essere un limite inferiore. |
| `NotImplemented(message)` | La build non dispone del passaggio di descrittori per questo target. |

Le verifiche live sui socket coprono il trasferimento dei descrittori tramite l'interprete
macOS pacchettizzato. L'esecuzione su Linux e i binari nativi restano non verificati.

## Trasporto TLS {#tls-transport}

`core.net.tls` implementa il trasporto TLS 1.3 in puro Verum sopra
[`core.net.tls13`](/it/docs/stdlib/net/tls/) (RFC 8446), senza richiedere una
libreria TLS in C esterna o un provider TLS host separato.
`SystemCerts.load()` carica i certificati root attendibili da `SSL_CERT_FILE` (quando
impostata e leggibile) e dai bundle PEM canonici del sistema operativo su macOS,
Linux, Windows e FreeBSD.

`core.net.tls.TlsStream.connect` consuma uno stream TCP connesso, il nome del server
(SNI) e un `TlsConfig` client. Un server passa il proprio stream e una configurazione
con un'identità (`with_identity`) a `TlsStream.accept`.
`TlsConfig.is_server()` segnala il ruolo configurato. Uno stream stabilito
espone il proprio indirizzo locale tramite `local_addr()` e accetta un timeout sul socket
tramite `set_read_timeout()`.

Gli adattatori MySQL e PostgreSQL passano all'I/O cifrato solo dopo che
l'handshake è riuscito. `Server.serve_tls` di Weft accetta connessioni TCP e
passa ciascuna attraverso l'handshake server TLS 1.3 in puro Verum prima di
invocare HTTP.

## Vedi anche {#see-also}

- **[`core.net.tls13`](/it/docs/stdlib/net/tls/)** — motore di protocollo TLS 1.3
  in puro Verum (RFC 8446).
- **[`core.net.quic`](/it/docs/stdlib/net/quic/)** — trasporto QUIC v1 in puro Verum
  (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/it/docs/stdlib/net/http3/)** — HTTP/3 e QPACK
  in puro Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/it/docs/stdlib/http2)** — framing HTTP/2, HPACK e controllo
  di flusso in puro Verum.
- **[io](/it/docs/stdlib/io)** — protocolli `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/it/docs/stdlib/async)** — l'executor che guida l'I/O di rete.
- **[sys](/it/docs/stdlib/sys)** — syscall V-LLSI sotto lo stack di rete.
- **[encoding](/it/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/it/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / hashing delle password / token CSPRNG /
  HPKE / Merkle.
- **[Reverse proxy Weft](/it/docs/stdlib/net/weft/overview)** —
  middleware di connection pool, health check, load balancer, circuit breaker,
  retry e rate limiter.
