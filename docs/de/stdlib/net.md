---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS und DNS über die Netzwerk- und Plattform-Laufzeitschnittstellen von Verum."
status: partial
locale: "de"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/de/docs/stdlib/net"
---

# `core.net` — Netzwerkprogrammierung {#core-net-networking}

Netzwerk-APIs nutzen die Systemschnittstelle von Verum. Host-Interpreter-Handler
dürfen Rusts `std::net` und libc verwenden; generiertes AOT-Networking muss die strikte
Zero-libc-Zielgrenze einhalten. Beide Pfade müssen dieselbe API-Semantik implementieren.
Siehe die [Host- und AOT-Abhängigkeitsanforderungen](/de/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` parst eine URL in ihre Bestandteile. Die Methode `host()`
gibt den Host aus ihrer Authority zurück. Für eine URL wie
`https://user@example.org:443/path` ist der zurückgegebene Host `example.org`.
Eine URL ohne Authority liefert `None`. Importieren Sie `Url` aus `core.net` für den allgemeinen URL-Typ und `HttpUrl` für den URL-Typ des HTTP-Clients.

Die geparste URL legt außerdem ihr kleingeschriebenes Schema über `scheme()` und ihren expliziten numerischen Port über `port()` offen. Der Port ist `None`, wenn die URL keinen angibt.

Ein HTTP-Transport, der `core.net.http.HttpClient` implementiert, kann die
Anfrage mit `request.into_parts()` konsumieren. Das Tupel enthält Methode, URL, HTTP-Version,
Header und einen optionalen eigenen Body. `None` und ein explizit übergebener
leerer Body bleiben unterscheidbar.

Das Klonen eines `core.net.http.Cookie` bewahrt seine optionale `SameSite`-Richtlinie. Ein Cookie ohne Richtlinie lässt das Attribut in `to_set_cookie_header()` weg. Ein explizites `SameSite.None` erzeugt `SameSite=None`. `SameSite.Lax` und `SameSite.Strict` behalten ihre jeweiligen Header-Werte bei.

## DNS-Einträge {#dns-records}

`core.net.dns.DnsRecord.record_type()` gibt einen eigenen `Text` zurück, der
die Mnemonik des Eintrags enthält, wie etwa `A`, `AAAA` oder `MX`. Das Label bleibt
verfügbar, nachdem der Eintrag seinen Gültigkeitsbereich verlässt.

## TCP-Verbindungs-Timeout {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` akzeptiert einen
`ToSocketAddrs`-Endpunkt und ein positives Timeout in Millisekunden. Kandidatenverbindungen
teilen ein gemeinsames monotones Zeitbudget. Auch die synchrone Namensauflösung
verbraucht das Budget und kann nach Ablauf der Frist zurückkehren. Ein erfolgreicher Aufruf
gibt einen blockierenden Stream zurück, der die Standardprotokolle `Read` und `Write` unterstützt.

Eine `SocketAddr` behält ihre IP-Adresse, IPv6-Flow-Informationen und den Interface-Scope,
wenn Sie `with_port(port)` aufrufen. Ports reichen von 0 bis 65535. Verwenden Sie
`address.with_port(0)`, um beim Binden eines neuen Sockets einen verfügbaren Port anzufordern.

## Socket-Timeouts und Traffic Class {#socket-timeouts-and-traffic-class}

Bei TCP-Streams und UDP-Sockets wirken `set_read_timeout` und `set_write_timeout`
jeweils auf eine Richtung. Übergeben Sie `Maybe.None`, um das betreffende Timeout zu löschen.
Unter Windows muss das Timeout in einen vorzeichenlosen 32-Bit-Millisekundenwert passen.

Für UDP fordern `set_ip_tos` und `set_ipv6_tclass` eine ausgehende Traffic Class an.
Die entsprechenden Aufrufe `set_ip_recvtos` und `set_ipv6_recvtclass`
fordern Zusatzdaten für eingehende Datagramme an. Prüfen Sie jedes Ergebnis. Ein Socket-Anbieter
kann eine Option ablehnen. Eine erfolgreiche Anfrage allein kann nicht garantieren,
welche Traffic Class ein Peer empfangen hat.

## Socket-Eigentümerschaft {#socket-ownership}

Ein `TcpStream` oder `UdpSocket` besitzt sein Socket-Handle. Unter Linux und macOS
gibt `try_clone()` ein zweites Handle auf denselben Endpunkt zurück. Jedes Handle
schließt unabhängig, sodass das Duplikat senden und empfangen kann, nachdem das
Original seinen Gültigkeitsbereich verlassen hat. Unter Windows geben beide Methoden einen I/O-Fehler
der Art `Unsupported` zurück.

`TcpListener` und `UnixListener` sind affin. Das Verschieben eines Listeners überträgt
die Eigentümerschaft. Das Verwerfen des Eigentümers schließt seinen Deskriptor. Der von
`as_raw_fd()` zurückgegebene Wert ist entliehen. Duplizieren Sie ihn, bevor Sie einem anderen Eigentümer ein
unabhängig schließbares Handle übergeben.

## Geerbte Listener {#inherited-listeners}

Rufen Sie unter Linux und macOS `core.net.shutdown.listen_fds()` beim Start auf,
bevor Sie Deskriptoren wiederverwenden oder Threads starten. Es prüft `LISTEN_PID`
gegen den aktuellen Prozess und liest eine positive dezimale `LISTEN_FDS`.
Falls der Supervisor `LISTEN_PIDFDID` bereitstellt, muss der Prozess außerdem
seine Linux-pidfd-Identität verifizieren können. Ein erfolgreicher Aufruf aktiviert
close-on-exec für jeden angekündigten Deskriptor ab 3. Ein Fehler
bei einem späteren Deskriptor kann frühere Deskriptoren als close-on-exec markiert lassen.

`listen_fd(index)` schlägt eine nullbasierte Position nach. Rufen Sie alle Positionen ab,
bevor Sie einen Deskriptor schließen. Die Umgebung bleibt erhalten, und wiederholte
Abfragen geben dieselbe Deskriptornummer zurück.

Verwenden Sie `core.net.shutdown.tcp_listener_from_raw_fd(fd)` oder
`core.net.shutdown.unix_listener_from_raw_fd(fd)` in einem `unsafe`-Block
nur dann, wenn Sie den Deskriptor exklusiv besitzen und ein nebenläufiges
Schließen oder Ersetzen verhindern können. Die Funktion prüft Socket-Familie, Stream-Typ
und Listening-Zustand und aktiviert close-on-exec. Bei Erfolg verwenden Sie ausschließlich
den zurückgegebenen Listener. Bei `Err(IoError)` besitzen Sie den Deskriptor weiterhin.
Unix-Listener-Adressen müssen als UTF-8 darstellbar sein. Auf anderen
Plattformen geben diese Funktionen einen Fehler für nicht unterstützte Operationen zurück.

## Unix-Domain-Streams {#unix-domain-streams}

Unter Linux und macOS erstellt `core.net.unix.UnixListener.bind(&path)` einen
lokalen Stream-Listener. Ein Client verwendet `UnixStream.connect(&path)`. Sowohl
`listener.accept()` als auch `listener.accept_async().await` geben den Peer-Stream
und dessen optionalen Pfadnamen zurück. Entfernen Sie den Pfadnamen eines Dateisystem-Sockets
nach dem Schließen des Listeners, wenn Sie diesen Namen wiederverwenden müssen.

`UnixStream.read_async(&mut bytes).await` hängt an eine `List<Byte>` mit
für den Lesevorgang reserviertem Platz an. Das Ergebnis gibt die Anzahl der angehängten Bytes an.
Nachdem der Peer `shutdown(ShutdownKind.Write)` aufgerufen hat, liefert ein Lesevorgang null,
sobald zuvor gesendete Bytes konsumiert wurden.

Verwenden Sie `stream.peer_cred()`, um den Kernel nach dem verbundenen Peer abzufragen. Ein
erfolgreiches Ergebnis enthält einen `PeerCred`-Record mit einer Prozess-ID
(`pid: Int32`), einer effektiven Benutzer-ID (`uid: UInt32`) und einer effektiven
Gruppen-ID (`gid: UInt32`). Eine negative PID weist auf einen unbekannten Prozess hin.
Verwenden Sie das Ergebnis der Abfrage bei der Identitätsprüfung. Anwendungscode kann
Records mit beliebigen Zahlen konstruieren.

### Dateideskriptoren übergeben {#passing-file-descriptors}

Die `SCM_RIGHTS`-Implementierung in `core/net/unix.vr` zielt auf Little-Endian-64-Bit-Linux
und macOS ab. Beide Methoden geben `Result<Int, FdPassingError>` zurück.
Verwenden Sie `core.sys.common.FileDesc` als Deskriptortyp.
Die Anzahl gibt die Menge der übertragenen Nutzlastbytes an. Übergeben Sie ein nichtleeres
Byte-Slice. Jeder Aufruf verarbeitet bis zu 4096 Bytes und 253 Deskriptoren.

- `stream.send_fds(buf, fds)` entleiht ein `&[Byte]` und ein `&[FileDesc]`.
  Der Sender behält die Eigentümerschaft. Senden Sie nach einem positiven Teil-Schreibvorgang die
  verbleibenden Bytes, ohne die Deskriptoren zu wiederholen.
- `stream.recv_fds(buf, fds)` schreibt in ein `&mut [Byte]` und hängt
  neue Deskriptoren an eine `&mut List<FileDesc>` an. Der Aufrufer besitzt jeden neuen
  Deskriptor und muss ihn genau einmal schließen. Sendet der Peer nur Daten,
  bleibt die Liste unverändert. `Ok(0)` zeigt das Ende des Streams an.

Linux setzt close-on-exec beim Installieren der Deskriptoren. Unter macOS
setzt `recv_fds` das Flag nach dem Empfang. Serialisieren Sie den Aufruf mit `fork`
und `exec`, um zu verhindern, dass ein Kindprozess Deskriptoren in diesem Zeitfenster erbt.

Bei einem Empfangsfehler schließt die Methode alle wiederhergestellten Deskriptoren und
lässt bestehende Einträge unberührt. Der Socket kann die zugehörigen Bytes bereits
konsumiert haben.

| `FdPassingError`-Variante | Bedeutung |
| --- | --- |
| `Os(code)` | Ein Systemaufruf ist mit dem `errno` der Plattform fehlgeschlagen. |
| `Malformed(message)` | Ungültige Eingabe oder Steuerdaten, einschließlich eines leeren Byte-Slices oder zu vieler Deskriptoren. |
| `ControlBufferTooSmall { need, have }` | Die öffentlichen Felder geben benötigten und verfügbaren Platz in Bytes an. Bei Abschneidung kann `need` eine untere Schranke sein. |
| `NotImplemented(message)` | Dem Build fehlt die Deskriptorübergabe für dieses Zielsystem. |

Live-Socket-Prüfungen decken die Deskriptorübertragung über den paketierten macOS-Interpreter ab.
Die Ausführung unter Linux und native Binärdateien bleiben ungetestet.

## TLS-Transport {#tls-transport}

`core.net.tls` implementiert den TLS-1.3-Transport in reinem Verum auf Basis
von [`core.net.tls13`](/de/docs/stdlib/net/tls/) (RFC 8446), ohne eine
externe C-TLS-Bibliothek oder einen separaten Host-TLS-Provider zu benötigen.
`SystemCerts.load()` lädt vertrauenswürdige Wurzelzertifikate aus
`SSL_CERT_FILE` (sofern gesetzt und lesbar) sowie aus den kanonischen
PEM-Bundles des Betriebssystems unter macOS, Linux, Windows und FreeBSD.

`core.net.tls.TlsStream.connect` konsumiert einen verbundenen TCP-Stream,
einen Servernamen (SNI) und eine Client-`TlsConfig`. Ein Server übergibt
seinen Stream und eine Konfiguration mit Identität (`with_identity`) an
`TlsStream.accept`. `TlsConfig.is_server()` meldet die konfigurierte Rolle.
Ein etablierter Stream legt seine lokale Adresse über `local_addr()` offen und
akzeptiert ein Socket-Timeout über `set_read_timeout()`.

Die MySQL- und PostgreSQL-Adapter wechseln erst nach erfolgreichem Handshake
zu verschlüsselter I/O. Wefts `Server.serve_tls` nimmt TCP-Verbindungen an und
leitet jede einzelne durch den TLS-1.3-Server-Handshake in reinem Verum, bevor
HTTP aufgerufen wird.

## Siehe auch {#see-also}

- **[`core.net.tls13`](/de/docs/stdlib/net/tls/)** — TLS-1.3-Protokoll-Engine
  in reinem Verum (RFC 8446).
- **[`core.net.quic`](/de/docs/stdlib/net/quic/)** — QUIC-v1-Transport in
  reinem Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/de/docs/stdlib/net/http3/)** —
  HTTP/3 und QPACK in reinem Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/de/docs/stdlib/http2)** — HTTP/2-Framing, HPACK und
  Flusskontrolle in reinem Verum.
- **[io](/de/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite`-Protokolle.
- **[async](/de/docs/stdlib/async)** — der Executor, der Netzwerk-I/O antreibt.
- **[sys](/de/docs/stdlib/sys)** — V-LLSI-Syscalls unterhalb des Netzwerk-Stacks.
- **[encoding](/de/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / Hex / PEM / JCS / JSON Pointer /
  Varint / DER.
- **[security/auth-primitives](/de/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / Passwort-Hashing / CSPRNG-Tokens /
  HPKE / Merkle.
- **[Weft-Reverse-Proxy](/de/docs/stdlib/net/weft/overview)** —
  Middleware für Connection-Pool, Health-Check, Load-Balancer, Circuit-Breaker,
  Retry und Rate-Limiter.
