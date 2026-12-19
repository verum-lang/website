---
title: TCP-Echo-Server
description: Ein vollständiger blockierender Echo-Server und -Client, Byte-Stream-Framing, partielle E/A und Socket-Fehler.
locale: "de"
canonicalId: "cookbook/tcp"
canonicalSha256: "8cb669eb7ed45edc"
slug: "/de/docs/cookbook/tcp"
---

# TCP-Echo-Server {#tcp-echo-server}

TCP transportiert einen geordneten Strom von Bytes. Ein Schreibvorgang kann
auf mehrere Lesevorgänge verteilt ankommen, und mehrere Schreibvorgänge
können in einem Lesevorgang eintreffen. Ein Anwendungsprotokoll muss seine
eigenen Nachrichtengrenzen festlegen.

Die Programme unten nutzen blockierende Sockets und bedienen eine einzelne
Verbindung. Sie sind ein Ausgangspunkt zum Verständnis des
Transportverhaltens. Nebenläufige Annahme, Anfrage-Deadlines, Abbruch und
geordnetes Entleeren (Draining) erfordern zusätzliche Server-Logik; siehe
[Wefts Listener](/de/docs/stdlib/net/weft/listener).

Für einen asynchronen Listener wartet `accept_async().await` auf eine
Verbindung. Verwenden Sie `accept_future()`, wenn ein Executor oder ein
`select`-Zweig das Accept explizit abfragen muss. Ein leerer Listener gibt
`Pending` zurück. Das Verwerfen des ausstehenden Futures lässt den Listener
offen, und eingereihte Verbindungen bleiben für spätere Accepts verfügbar.
Erzeugen Sie nach `Ready` ein neues Future für die nächste Verbindung.

## Server {#server}

Speichern Sie dieses vollständige Programm in der `src/main.vr` eines Cogs
und führen Sie `verum run --tier interpret` aus. Es bindet das
Loopback-Interface, akzeptiert einen Client, sendet jeden empfangenen Block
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

`read` initialisiert nur die ersten `count` Bytes. Der Server schreibt
genau dieses Präfix, nicht den ungenutzten Rest des Puffers. Sein
Speicherbedarf wächst nicht mit der Anzahl der während der Verbindung
gesendeten Bytes.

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

Der Client kennt die Länge der Antwort, daher verwendet er `read_exact`. Das
Herunterfahren der Schreibhälfte signalisiert dem Server das Eingabeende,
während die Lesehälfte für seine Antwort verfügbar bleibt. Ein Protokoll,
das Verbindungen offen hält, benötigt stattdessen eine andere Begrenzung,
etwa ein Längenpräfix oder ein Trennzeichen.

## Partielle Operationen und leere Puffer {#partial-operations-and-empty-buffers}

`write` gibt die Anzahl der vom Transport akzeptierten Bytes zurück. Diese
Zahl kann kleiner sein als das übergebene Slice. `Write.write_all`
wiederholt den Vorgang, bis alle Bytes geschrieben sind oder ein Fehler
auftritt; ein Schreibvorgang ohne Fortschritt ist ein Fehler. Erfolgreiches
Schreiben bedeutet, dass der lokale Transport die Daten angenommen hat,
nicht dass die entfernte Anwendung sie verarbeitet oder gespeichert hat.

`read` kann weniger Bytes zurückgeben als angefordert. Bei einem
nicht-leeren Zielpuffer bedeutet `Ok(0)`, dass die Gegenseite ihre
Schreibseite geschlossen hat. Ein leerer Zielpuffer liefert ebenfalls null
und eignet sich daher nicht zur Erkennung eines Verbindungsabbruchs.
`Read.read_exact` füllt das gesamte Ziel oder meldet einen Fehler,
einschließlich eines unerwarteten Eingabeendes.

Synchrone Operationen akzeptieren Byte-Slices, einschließlich Slices in
`List<Byte>` und fester Arrays. Ihre beobachtbare Einheit ist das Byte,
unabhängig von der internen Darstellung des Containers. Binärdaten,
einschließlich Null-Bytes, dürfen nicht über Text konvertiert werden.

## Timeouts und Fehlerbehandlung {#timeouts-and-error-handling}

`set_read_timeout` und `set_write_timeout` akzeptieren
`Maybe.Some(milliseconds)`; `Maybe.None` deaktiviert das jeweilige
Socket-Timeout. Dies sind Schranken auf Socket-Ebene für einzelne
blockierende Operationen. Sie setzen keine Deadline für eine gesamte
Anfrage, und der Verbindungsaufbau hat einen eigenen Lebenszyklus.

Fehler sind `StreamError`-Werte. Untersuchen Sie `error.kind()`, um ein
`IoErrorKind` zu erhalten; matchen Sie keine fiktiven Varianten
`IoError.Timeout` oder `IoError.Cancelled`. Socket-Timeouts können je nach
Betriebssystem als `WouldBlock` oder `TimedOut` auftreten.

| Fehlerart | Bedeutung und Reaktion |
|---|---|
| `WouldBlock`, `TimedOut` | Kein Fortschritt innerhalb der Betriebsbedingungen des Sockets. Retry- oder Deadline-Richtlinie der Anwendung anwenden. |
| `ConnectionReset`, `BrokenPipe` | Die Verbindung ist für die versuchte Operation nicht mehr nutzbar. Diese Sitzung beenden. |
| `ConnectionRefused` | Das Ziel hat die Verbindung abgelehnt. Retries und Backoff begrenzen. |
| `AddrInUse` | Die Bind-Adresse ist belegt. Eine freie Adresse wählen oder Listener-Sharing bewusst konfigurieren. |
| `Interrupted` | Ein Systemaufruf wurde unterbrochen. Nur wiederholen, solange die Anwendung die Operation noch zulässt. |
| `UnexpectedEof` | Die Gegenseite hat den Stream beendet, bevor `read_exact` abgeschlossen war. Nachricht als abgeschnitten behandeln. |

## Socket-Optionen und nebenläufige Dienste {#socket-options-and-concurrent-services}

`set_nodelay(true)` deaktiviert Nagles Algorithmus. Wählen Sie dies anhand
der Latenz- und Paketgrößenanforderungen des Protokolls.
`set_keepalive(true)` aktiviert TCP-Keepalive; es ersetzt keine
Anwendungs-Deadlines.

Ein `TcpListener` besitzt seinen gebundenen Socket. Die Übergabe des
Listeners per Wert überträgt die Eigentümerschaft. Leihen Sie ihn aus, um
Verbindungen anzunehmen oder seine lokale Adresse zu prüfen. Das Verwerfen
des Eigentümers schließt den Listener.

Backlog und Listener-Sharing werden beim Binden mit
`TcpListener.bind_with_backlog(address, backlog)` oder
`TcpListener.bind_reuseport(address)` gewählt. Ein Listen-Backlog ist eine
Kernel-Warteschlangengrenze, keine Grenze für aktive Anwendungs-Handler.
Setzen Sie letztere getrennt durch.

Die asynchronen E/A-Protokolle verwenden `List<Byte>`-Puffer. Ihre
Leseoperation hängt empfangene Bytes an, während die obige synchrone
`Read`-Operation ein übergebenes veränderliches Slice überschreibt.
Vertauschen Sie diese Pufferverträge nicht. Lesen Sie außerdem
[Eager Async-Aufrufe und Task-Handles](/de/docs/cookbook/async-basics),
bevor Sie eine blockierende Accept-Schleife in einen nebenläufigen Dienst
umwandeln. Ein `async`-Modifikator allein begründet weder nebenläufige
Verarbeitung noch Abbruchbereinigung oder begrenztes Leerlaufen.

## Siehe auch {#see-also}

- [Netzwerk-API](/de/docs/stdlib/net)
- [Weft-Listener und Verbindungslimits](/de/docs/stdlib/net/weft/listener)
- [Async-/Await-Grundlagen](/de/docs/cookbook/async-basics)
- [Fehlerbehandlung](/de/docs/language/error-handling)
