---
title: Server echo TCP
description: "Un server e un client echo bloccanti completi, framing su flusso di byte, I/O parziale ed errori di socket."
locale: "it"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/it/docs/cookbook/tcp"
---

# Server echo TCP {#tcp-echo-server}

TCP trasporta un flusso ordinato di byte. Una singola scrittura può arrivare in
più letture e più scritture possono arrivare in una sola lettura. Un protocollo
applicativo deve specificare i propri confini di messaggio.

I programmi seguenti usano socket bloccanti e gestiscono una connessione alla
volta. Sono un punto di partenza per comprendere il comportamento del trasporto.
L'ammissione concorrente, le scadenze delle richieste, la cancellazione e lo
svuotamento ordinato richiedono ulteriore logica lato server; vedi il
[listener di Weft](/it/docs/stdlib/net/weft/listener).

Per un listener asincrono, `accept_async().await` attende una connessione. Usa
`accept_future()` quando un executor o un ramo `select` deve eseguire il polling
dell'accept in modo esplicito. Un listener vuoto restituisce `Pending`.
Scartare il future pendente lascia il listener aperto e le connessioni in coda
disponibili per gli accept successivi. Dopo `Ready`, crea un nuovo future per la
connessione successiva — eseguire nuovamente il polling di un `TcpAcceptFut`
completato provoca un panic. Per accept sensibili alla cancellazione, usa
`accept_cancellable(&token)`.

## Server {#server}

Salva questo programma completo in `src/main.vr` di un cog ed esegui
`verum run --tier interpret`. Si associa all'interfaccia di loopback, accetta
un client, rimanda in eco ogni blocco ricevuto ed esce quando il client chiude
il proprio lato in scrittura.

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

`read` inizializza solo i primi `count` byte. Il server scrive quel prefisso,
non il resto inutilizzato del buffer. Il suo fabbisogno di memoria non cresce
con il numero di byte inviati durante la connessione.

## Client {#client}

Esegui questo secondo programma completo da un altro cog mentre il server è in
attesa:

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

Il client conosce la lunghezza della risposta, quindi usa `read_exact`. Chiudere
la metà in scrittura segnala la fine dell'input al server lasciando disponibile
la metà in lettura per la risposta. Un protocollo che mantiene le connessioni
aperte necessita invece di un altro delimitatore di confine, come un prefisso di
lunghezza o un separatore.

## Operazioni parziali e buffer vuoti {#partial-operations-and-empty-buffers}

`write` restituisce il numero di byte accettati dal trasporto. Tale numero può
essere inferiore alla slice fornita (una singola chiamata bloccante prepara al
massimo 4096 byte per syscall). `Write.write_all` ripete l'operazione finché
tutti i byte non sono stati scritti o non si verifica un errore; una scrittura
senza progresso restituisce `WriteZero`. Una scrittura riuscita significa che il
trasporto locale ha accettato i dati, non che l'applicazione remota li abbia
elaborati o resi persistenti.

`read` può restituire meno byte di quelli richiesti. Con una destinazione non
vuota, `Ok(0)` significa che il peer ha chiuso il proprio lato in scrittura.
Anche una destinazione vuota restituisce zero e pertanto non può essere usata per
rilevare la disconnessione. `Read.read_exact` riempie l'intera destinazione
oppure segnala un errore, incluso `UnexpectedEof` in caso di fine inattesa
dell'input.

Le operazioni sincrone accettano slice di byte, incluse slice su `List<Byte>` e
array a dimensione fissa. La loro unità osservabile è il byte, indipendentemente
dalla rappresentazione interna del contenitore. I dati binari, inclusi i byte
nulli, non devono essere convertiti tramite testo.

## Timeout e gestione degli errori {#timeouts-and-error-handling}

`set_read_timeout` e `set_write_timeout` accettano `Maybe.Some(milliseconds)`;
`Maybe.None` disabilita il corrispondente timeout del socket. Si tratta di limiti
a livello di socket sulle singole operazioni bloccanti. Non impongono una
scadenza sull'intera richiesta. Per limitare la stessa fase iniziale di
handshake della connessione, usa `TcpStream.connect_timeout(address, timeout_ms)`,
che applica un singolo budget in millisecondi attraverso gli endpoint risolti
(la risoluzione sincrona degli indirizzi rientra nel budget) e restituisce un
`TcpStream` bloccante.

Gli errori sono valori `StreamError` (riesportati come `IoError` in `core.io`).
Ispeziona `error.kind()` per ottenere un `IoErrorKind`; non fare pattern matching
su varianti inesistenti come `IoError.Timeout` o `IoError.Cancelled`. I timeout
di socket possono emergere come `WouldBlock` o `TimedOut`, a seconda del sistema
operativo.

| Tipo di errore | Significato e risposta |
|---|---|
| `WouldBlock`, `TimedOut` | Nessun progresso entro i vincoli operativi del socket. Applica la politica di retry o scadenza dell'applicazione. |
| `ConnectionReset`, `BrokenPipe` | La connessione non è più utilizzabile per l'operazione tentata. Termina quella sessione. |
| `ConnectionRefused` | La destinazione ha rifiutato la connessione. Limita i tentativi e usa backoff. |
| `AddrInUse` | L'indirizzo di bind è occupato. Scegli un indirizzo disponibile oppure configura intenzionalmente la condivisione del listener. |
| `Interrupted` | Una chiamata di sistema è stata interrotta. Ripeti solo finché l'applicazione consente ancora l'operazione. |
| `UnexpectedEof` | Il peer ha chiuso il flusso prima del completamento di `read_exact`. Tratta il messaggio come troncato. |

## Opzioni dei socket e servizi concorrenti {#socket-options-and-concurrent-services}

`set_nodelay(true)` disabilita l'algoritmo di Nagle. Sceglilo in base ai
requisiti di latenza e dimensione dei pacchetti del protocollo. `set_keepalive(true)`
abilita il keepalive TCP; non sostituisce le scadenze applicative.

`TcpListener` e `TcpStream` sono tipi risorsa `affine` che possiedono i propri
socket associati o connessi. Passare uno dei due handle per valore ne trasferisce
la proprietà; prendi in prestito un listener per accettare connessioni o
ispezionare `local_addr()`. La distruzione del proprietario chiude il descrittore
di file sottostante.

Backlog e condivisione del listener si selezionano al momento del bind con
`TcpListener.bind_with_backlog(address, backlog)` (il backlog predefinito è
1024) o `TcpListener.bind_reuseport(address)`. Un backlog di listen è un limite
della coda del kernel, non un limite agli handler applicativi attivi. Applica
quest'ultimo separatamente.

La superficie di I/O asincrona (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`) opera
su buffer `List<Byte>` (o `&[Byte]` per `write_all_bytes`). `AsyncRead.poll_read`
e `read_async` leggono fino a `buf.capacity()` byte (con limite di 64 KiB per
poll) e accodano i byte ricevuti a `buf`, quindi prealloca la capacità con
`List.with_capacity(...)`; `Read.read` sincrono sovrascrive invece una slice
mutabile fornita. Non scambiare questi contratti sui buffer. Consulta inoltre
[chiamate asincrone eager e handle dei task](/it/docs/cookbook/async-basics)
prima di trasformare un ciclo di accept bloccante in un servizio concorrente. Un
modificatore `async` da solo non stabilisce gestione concorrente, pulizia alla
cancellazione o svuotamento limitato.

## Vedi anche {#see-also}

- [API di rete](/it/docs/stdlib/net)
- [Listener Weft e limiti di connessione](/it/docs/stdlib/net/weft/listener)
- [Basi di async / await](/it/docs/cookbook/async-basics)
- [Gestione degli errori](/it/docs/language/error-handling)
