---
locale: "de"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/de/docs/cookbook/tcp"
title: "TCP-Echo-Server"
description: "Ein vollständiger blockierender Echo-Server und -Client, Bytestrom-Framing, partielle E/A-Operationen und Socket-Fehler."
---

# TCP-Echo-Server {#tcp-echo-server}

TCP transportiert einen geordneten Strom von Bytes. Ein einzelner Schreibvorgang
kann über mehrere Lesevorgänge hinweg ankommen, und mehrere Schreibvorgänge
können in einem einzigen Lesevorgang eintreffen. Ein Anwendungsprotokoll muss
daher seine eigenen Nachrichtengrenzen festlegen.

Die folgenden Programme verwenden blockierende Sockets und verarbeiten jeweils
eine Verbindung. Sie dienen als Ausgangspunkt für das Verständnis des
Transportverhaltens. Nebenläufige Verbindungsannahme, Anfrage-Fristen,
Abbruchbehandlung und geordnetes Leerlaufen (Draining) erfordern zusätzliche
Serverlogik; siehe [Wefts Listener](/de/docs/stdlib/net/weft/listener).

Bei einem asynchronen Listener wartet `accept_async().await` auf eine
Verbindung. Verwenden Sie `accept_future()`, wenn ein Executor oder ein
`select`-Zweig das Accept explizit pollen muss. Ein leerer Listener liefert
`Pending`. Das Verwerfen des ausstehenden Futures lässt den Listener geöffnet
und hält eingereihte Verbindungen für spätere Accepts bereit. Nach `Ready`
muss für die nächste Verbindung ein neues Future erzeugt werden — erneutes
Pollen eines abgeschlossenen `TcpAcceptFut` führt zu einer Panic. Für
abbrechbare Accepts nutzen Sie `accept_cancellable(&token)`.

## Server {#server}

Speichern Sie dieses vollständige Programm in der Datei `src/main.vr` eines Cogs
und führen Sie `verum run --tier interpret` aus. Es bindet an die
Loopback-Schnittstelle, akzeptiert einen Client, sendet jeden empfangenen Block
zurück und beendet sich, sobald der Client seine Schreibseite schließt.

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

`read` initialisiert nur die ersten `count` Bytes. Der Server schreibt genau
dieses Präfix zurück und nicht den ungenutzten Rest des Puffers. Sein
Speicherbedarf wächst nicht mit der Anzahl der während der Verbindung
übertragenen Bytes.

## Client {#client}

Führen Sie dieses zweite vollständige Programm aus einem anderen Cog aus,
während der Server wartet:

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

Der Client kennt die Länge der Antwort und verwendet daher `read_exact`. Das
Schließen der Schreibhälfte signalisiert dem Server das Eingabeende, während die
Lesehälfte für die Antwort offen bleibt. Ein Protokoll, das Verbindungen
dauerhaft offen hält, benötigt stattdessen eine andere Begrenzung, etwa ein
Längenpräfix oder ein Trennzeichen.

## Partielle Operationen und leere Puffer {#partial-operations-and-empty-buffers}

`write` gibt die Anzahl der vom Transport akzeptierten Bytes zurück. Diese Zahl
kann kleiner sein als das übergebene Slice (ein einzelner blockierender Aufruf
übergibt höchstens 4096 Bytes pro Systemaufruf). `Write.write_all` wiederholt
den Vorgang, bis alle Bytes geschrieben wurden oder ein Fehler auftritt; ein
Schreibvorgang ohne Fortschritt liefert `WriteZero`. Erfolgreiches Schreiben
bedeutet, dass der lokale Transport die Daten angenommen hat, nicht dass die
entfernte Anwendung sie bereits verarbeitet oder persistiert hat.

`read` kann weniger Bytes zurückgeben als angefordert. Bei einem nicht-leeren
Zielpuffer bedeutet `Ok(0)`, dass die Gegenseite ihre Schreibseite geschlossen
hat. Ein leerer Zielpuffer liefert ebenfalls Null zurück und eignet sich daher
nicht zur Erkennung eines Verbindungsabbruchs. `Read.read_exact` füllt den
gesamten Zielpuffer oder meldet einen Fehler, einschließlich `UnexpectedEof` bei
einem unerwarteten Ende der Eingabe.

Synchrone Operationen akzeptieren Byte-Slices, einschließlich Slices in
`List<Byte>` und feste Arrays. Ihre beobachtbare Einheit ist das Byte,
unabhängig von der internen Darstellung des Containers. Binärdaten —
einschließlich Nullbytes — dürfen nicht über Text konvertiert werden.

## Timeouts und Fehlerbehandlung {#timeouts-and-error-handling}

`set_read_timeout` und `set_write_timeout` akzeptieren
`Maybe.Some(milliseconds)`; `Maybe.None` deaktiviert das entsprechende
Socket-Timeout. Dies sind Grenzen auf Socket-Ebene für einzelne blockierende
Operationen. Sie setzen keine Frist für eine gesamte Anfrage durch. Um den
initialen Verbindungsaufbau selbst zu begrenzen, verwenden Sie
`TcpStream.connect_timeout(address, timeout_ms)`, das ein gemeinsames
Millisekunden-Budget über aufgelöste Endpunkte anwendet (synchrone
Adressauflösung zählt zum Budget) und einen blockierenden `TcpStream`
zurückgibt.

Fehler sind `StreamError`-Werte (in `core.io` als `IoError` re-exportiert).
Prüfen Sie `error.kind()`, um einen `IoErrorKind` zu erhalten; führen Sie kein
Pattern-Matching auf fiktive Varianten wie `IoError.Timeout` oder
`IoError.Cancelled` durch. Socket-Timeouts können je nach Betriebssystem als
`WouldBlock` oder `TimedOut` auftreten.

| Fehlerart | Bedeutung und Reaktion |
|---|---|
| `WouldBlock`, `TimedOut` | Kein Fortschritt innerhalb der Betriebsbeschränkungen des Sockets. Wenden Sie die Wiederholungs- oder Fristrichtlinie der Anwendung an. |
| `ConnectionReset`, `BrokenPipe` | Die Verbindung ist für die versuchte Operation nicht mehr nutzbar. Beenden Sie diese Sitzung. |
| `ConnectionRefused` | Das Ziel hat die Verbindung abgelehnt. Begrenzen Sie Wiederholungsversuche und nutzen Sie Backoff. |
| `AddrInUse` | Die Bind-Adresse ist belegt. Wählen Sie eine verfügbare Adresse oder konfigurieren Sie bewusst Listener-Sharing. |
| `Interrupted` | Ein Systemaufruf wurde unterbrochen. Wiederholen Sie den Aufruf nur, solange die Anwendung die Operation noch zulässt. |
| `UnexpectedEof` | Die Gegenseite hat den Stream beendet, bevor `read_exact` abgeschlossen war. Behandeln Sie die Nachricht als abgeschnitten. |

## Socket-Optionen und nebenläufige Dienste {#socket-options-and-concurrent-services}

`set_nodelay(true)` deaktiviert den Nagle-Algorithmus. Wählen Sie diese Option
entsprechend den Latenz- und Paketgrößenanforderungen des Protokolls.
`set_keepalive(true)` aktiviert TCP-Keepalive; es ersetzt keine
Anwendungsfristen.

`TcpListener` und `TcpStream` sind `affine` Ressourcentypen, die ihre gebundenen
oder verbundenen Sockets besitzen. Die Übergabe eines Handles per Wert überträgt
das Eigentum; leihen Sie einen Listener aus, um Verbindungen zu akzeptieren oder
`local_addr()` abzufragen. Beim Verwerfen des Eigentümers wird der
zugrundeliegende Dateideskriptor geschlossen.

Backlog und Listener-Sharing werden beim Binden über
`TcpListener.bind_with_backlog(address, backlog)` (Standard-Backlog ist 1024)
oder `TcpListener.bind_reuseport(address)` gewählt. Ein Listen-Backlog ist ein
Limit der Kernel-Warteschlange, kein Limit für aktive Anwendungshandler. Letzteres
muss separat durchgesetzt werden.

Die asynchrone E/A-Oberfläche (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`)
arbeitet auf `List<Byte>`-Puffern (oder `&[Byte]` bei `write_all_bytes`).
`AsyncRead.poll_read` und `read_async` lesen bis zu `buf.capacity()` Bytes
(begrenzt auf 64 KiB pro Poll) und hängen empfangene Bytes an `buf` an;
allokieren Sie daher Kapazität mit `List.with_capacity(...)` vor. Synchrones
`Read.read` überschreibt hingegen ein übergebenes veränderliches Slice.
Vertauschen Sie diese Pufferverträge nicht. Lesen Sie außerdem
[Eager-Async-Aufrufe und Task-Handles](/de/docs/cookbook/async-basics), bevor
Sie eine blockierende Accept-Schleife in einen nebenläufigen Dienst umwandeln.
Ein `async`-Modifikator allein sorgt weder für nebenläufige Verarbeitung noch
für saubere Abbruchbereinigung oder begrenztes Leerlaufen.

## Siehe auch {#see-also}

- [Netzwerk-API](/de/docs/stdlib/net)
- [Weft-Listener und Verbindungslimits](/de/docs/stdlib/net/weft/listener)
- [Grundlagen zu async / await](/de/docs/cookbook/async-basics)
- [Fehlerbehandlung](/de/docs/language/error-handling)
