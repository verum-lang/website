---
sidebar_position: 1
title: net
description: "TCP, UDP, HTTP, TLS i DNS poprzez sieciowe oraz platformowe interfejsy uruchomieniowe Verum."
status: partial
locale: "pl"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/pl/docs/stdlib/net"
---

# `core.net` — Sieć {#core-net-networking}

Interfejsy API sieci korzystają z interfejsu systemowego Verum. Procedury obsługi interpretera hosta mogą
używać rustowego `std::net` oraz libc; generowana sieć AOT musi przestrzegać ścisłej
granicy docelowej bez libc. Obie ścieżki muszą realizować tę samą semantykę API.
Zobacz [wymagania zależności hosta i AOT](/pl/docs/architecture/no-libc-architecture).

`core.net.url.Url.parse` parsuje adres URL na jego składowe. Metoda `host()`
zwraca hosta z sekcji authority. Dla adresu URL takiego jak
`https://user@example.org:443/path` zwracanym hostem jest `example.org`.
Adres URL bez sekcji authority zwraca `None`. Zamontuj `Url` z `core.net` dla ogólnego typu URL oraz `HttpUrl` dla typu URL klienta HTTP.

Sparsowany adres URL udostępnia także zapisany małymi literami schemat przez `scheme()` oraz jawny numeryczny port przez `port()`. Port ma wartość `None`, gdy adres URL go pomija.

Transport HTTP implementujący protokół `core.net.http.HttpClient` może przejąć
żądanie za pomocą `request.into_parts()`. Krotka zawiera metodę, adres URL, wersję
HTTP, nagłówki oraz opcjonalne posiadane ciało. `None` oraz jawnie dostarczone
puste ciało pozostają rozróżnialne.

Klonowanie `core.net.http.Cookie` zachowuje jego opcjonalną politykę `SameSite`. Ciasteczko bez polityki pomija ten atrybut w `to_set_cookie_header()`. Jawne `SameSite.None` wytwarza `SameSite=None`. `SameSite.Lax` i `SameSite.Strict` zachowują odpowiadające im wartości nagłówka.

## Rekordy DNS {#dns-records}

`core.net.dns.DnsRecord.record_type()` zwraca posiadany `Text` zawierający
mnemonik rekordu, taki jak `A`, `AAAA` lub `MX`. Etykieta pozostaje
dostępna po wyjściu rekordu poza zakres.

## Limit czasu połączenia TCP {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` przyjmuje punkt końcowy
`ToSocketAddrs` oraz dodatni limit czasu w milisekundach. Kandydujące
połączenia współdzielą jeden monotoniczny budżet czasu. Synchroniczne rozwiązywanie nazw również
zużywa ten budżet i może zakończyć się po upływie terminu. Pomyślne wywołanie
zwraca blokujący strumień wspierający standardowe protokoły `Read` i `Write`.

`SocketAddr` zachowuje swój adres IP, informacje o przepływie IPv6 oraz zakres
interfejsu przy wywołaniu `with_port(port)`. Porty mieszczą się w zakresie od 0 do 65535. Użyj
`address.with_port(0)`, aby poprosić o dostępny port podczas wiązania nowego gniazda.

## Limity czasu gniazd i klasa ruchu {#socket-timeouts-and-traffic-class}

W strumieniach TCP oraz gniazdach UDP metody `set_read_timeout` i `set_write_timeout`
wpływają na jeden kierunek naraz. Przekaż `Maybe.None`, aby wyczyścić dany limit czasu.
W systemie Windows limit czasu musi mieścić się w 32-bitowej wartości milisekundowej bez znaku.

Dla UDP metody `set_ip_tos` i `set_ipv6_tclass` żądają wychodzącej klasy
ruchu. Odpowiadające im wywołania `set_ip_recvtos` oraz `set_ipv6_recvtclass`
żądają danych pomocniczych (ancillary data) dla nadchodzących datagramów. Sprawdzaj każdy wynik. Dostawca
gniazd może odrzucić opcję. Samo pomyślne żądanie nie przesądza o tym, jaką
klasę ruchu odebrał partner.

## Własność gniazd {#socket-ownership}

`TcpStream` lub `UdpSocket` jest właścicielem swojego uchwytu gniazda. W systemach Linux i macOS
`try_clone()` zwraca drugi uchwyt do tego samego punktu końcowego. Każdy uchwyt
zamyka się niezależnie, więc duplikat może wysyłać i odbierać dane po tym, jak
oryginał wyjdzie poza zakres. W systemie Windows obie metody zwracają błąd I/O
rodzaju `Unsupported`.

`TcpListener` i `UnixListener` są afiniczne. Przeniesienie nasłuchiwacza przenosi
własność. Zrzucenie (drop) właściciela zamyka jego deskryptor. Wartość zwracana przez
`as_raw_fd()` jest pożyczona. Zduplikuj ją przed przekazaniem innemu właścicielowi
uchwytu zamykanego niezależnie.

## Odziedziczone nasłuchiwacze {#inherited-listeners}

W systemach Linux i macOS wywołaj `core.net.shutdown.listen_fds()` przy starcie,
przed ponownym użyciem deskryptorów lub uruchomieniem wątków. Funkcja sprawdza `LISTEN_PID`
względem bieżącego procesu i odczytuje dodatnią liczbę dziesiętną `LISTEN_FDS`.
Jeśli nadzorca dostarcza `LISTEN_PIDFDID`, proces musi także być w stanie
zweryfikować swoją linuksową tożsamość pidfd. Pomyślne wywołanie włącza
`close-on-exec` na każdym ogłoszonym deskryptorze, począwszy od 3. Błąd
na późniejszym deskryptorze może pozostawić wcześniejsze deskryptory oznaczone jako `close-on-exec`.

`listen_fd(index)` wyszukuje pozycję indeksowaną od zera. Pobierz wszystkie pozycje
przed zamknięciem jakiegokolwiek deskryptora. Środowisko jest zachowywane, a powtórne
wyszukiwania zwracają ten sam numer deskryptora.

Użyj `core.net.shutdown.tcp_listener_from_raw_fd(fd)` lub
`core.net.shutdown.unix_listener_from_raw_fd(fd)` w bloku `unsafe`
tylko wtedy, gdy masz wyłączną własność deskryptora i potrafisz zapobiec współbieżnemu
zamknięciu lub podmianie. Funkcja sprawdza rodzinę gniazda, typ strumienia
i stan nasłuchiwania oraz włącza `close-on-exec`. Po sukcesie używaj wyłącznie
zwróconego nasłuchiwacza. Przy `Err(IoError)` nadal jesteś właścicielem deskryptora.
Adresy nasłuchiwacza Unix muszą być reprezentowalne jako UTF-8. Na innych
platformach funkcje te zwracają błąd nieobsługiwanej operacji.

## Strumienie domeny Unix {#unix-domain-streams}

W systemach Linux i macOS `core.net.unix.UnixListener.bind(&path)` tworzy
lokalny nasłuchiwacz strumieniowy. Klient używa `UnixStream.connect(&path)`. Zarówno
`listener.accept()`, jak i `listener.accept_async().await` zwracają strumień
partnera oraz jego opcjonalną ścieżkę. Usuń ścieżkę gniazda w systemie plików
po zamknięciu nasłuchiwacza, jeśli potrzebujesz użyć tej nazwy ponownie.

`UnixStream.read_async(&mut bytes).await` dopisuje dane do `List<Byte>` z
miejscem zarezerwowanym na odczyt. Wynik podaje liczbę dopisanych bajtów.
Gdy partner wywoła `shutdown(ShutdownKind.Write)`, odczyt zwróci zero
po skonsumowaniu wcześniej wysłanych bajtów.

Użyj `stream.peer_cred()`, aby zapytać jądro o połączonego partnera. Pomyślny
wynik zawiera rekord `PeerCred` z identyfikatorem procesu
(`pid: Int32`), efektywnym identyfikatorem użytkownika (`uid: UInt32`) oraz efektywnym
identyfikatorem grupy (`gid: UInt32`). Ujemny PID oznacza nieznany proces.
Przy sprawdzaniu tożsamości korzystaj z wyniku zapytania. Kod aplikacji może
konstruować rekordy z dowolnymi liczbami.

### Przekazywanie deskryptorów plików {#passing-file-descriptors}

Implementacja `SCM_RIGHTS` w `core/net/unix.vr` jest przeznaczona dla 64-bitowych systemów
Linux i macOS w porządku little-endian. Obie metody zwracają `Result<Int, FdPassingError>`.
Dla typu deskryptora użyj `core.sys.common.FileDesc`.
Liczba określa rozmiar przesłanego ładunku w bajtach. Przekaż niepusty
wycinek bajtów. Każde wywołanie obsługuje do 4096 bajtów i 253 deskryptorów.

- `stream.send_fds(buf, fds)` pożycza `&[Byte]` oraz `&[FileDesc]`.
  Nadawca zachowuje własność. Po częściowym zapisie o dodatniej długości wyślij
  pozostałe bajty bez powtarzania deskryptorów.
- `stream.recv_fds(buf, fds)` zapisuje do `&mut [Byte]` i dopisuje
  nowe deskryptory do `&mut List<FileDesc>`. Wywołujący staje się właścicielem każdego nowego
  deskryptora i musi zamknąć go dokładnie raz. Jeśli partner wyśle tylko dane,
  lista pozostaje bez zmian. `Ok(0)` oznacza koniec strumienia.

Linux ustawia flagę `close-on-exec` podczas instalowania deskryptorów. W macOS
`recv_fds` ustawia tę flagę po odebraniu. Serializuj to wywołanie względem `fork`
i `exec`, aby zapobiec odziedziczeniu deskryptorów przez proces potomny w tym przedziale czasu.

W przypadku błędu odbioru metoda zamyka wszystkie odzyskane deskryptory i
pozostawia istniejące wpisy nietknięte. Gniazdo mogło już skonsumować
powiązane bajty.

| Wariant `FdPassingError` | Znaczenie |
| --- | --- |
| `Os(code)` | Wywołanie systemowe nie powiodło się z platformowym `errno`. |
| `Malformed(message)` | Nieprawidłowe dane wejściowe lub sterujące, w tym pusty wycinek bajtów albo zbyt wiele deskryptorów. |
| `ControlBufferTooSmall { need, have }` | Pola publiczne podają wymagane i dostępne miejsce w bajtach. Przy obcięciu `need` może być dolnym ograniczeniem. |
| `NotImplemented(message)` | Kompilacja nie zawiera przekazywania deskryptorów dla tego celu. |

Sprawdzenia na żywych gniazdach obejmują transfer deskryptorów przez spakowany
interpreter macOS. Wykonanie w systemie Linux oraz natywne binaria pozostają niezweryfikowane.

## Transport TLS {#tls-transport}

`core.net.tls` implementuje transport TLS 1.3 w czystym Verum na bazie
[`core.net.tls13`](/pl/docs/stdlib/net/tls/) (RFC 8446), bez wymagania
zewnętrznej biblioteki TLS w C ani osobnego dostawcy TLS hosta.
`SystemCerts.load()` wczytuje zaufane certyfikaty główne ze zmiennej `SSL_CERT_FILE` (gdy jest
ustawiona i czytelna) oraz kanonicznych pakietów PEM systemu operacyjnego w macOS,
Linux, Windows i FreeBSD.

`core.net.tls.TlsStream.connect` przyjmuje połączony strumień TCP, nazwę serwera
(SNI) i kliencki `TlsConfig`. Serwer przekazuje swój strumień i konfigurację
z tożsamością (`with_identity`) do `TlsStream.accept`.
`TlsConfig.is_server()` raportuje skonfigurowaną rolę. Zestawiony strumień
udostępnia swój adres lokalny przez `local_addr()` i przyjmuje limit czasu gniazda
przez `set_read_timeout()`.

Adaptery MySQL i PostgreSQL przełączają się na szyfrowane I/O dopiero po pomyślnym
uzgodnieniu (handshake). `Server.serve_tls` z Weft akceptuje połączenia TCP i
przepuszcza każde z nich przez serwerowe uzgodnienie TLS 1.3 w czystym Verum przed
wywołaniem obsługi HTTP.

## Zobacz też {#see-also}

- **[`core.net.tls13`](/pl/docs/stdlib/net/tls/)** — silnik protokołu TLS 1.3
  w czystym Verum (RFC 8446).
- **[`core.net.quic`](/pl/docs/stdlib/net/quic/)** — transport QUIC v1
  w czystym Verum (RFC 9000 / 9001 / 9002).
- **[`core.net.http3` / `core.net.h3`](/pl/docs/stdlib/net/http3/)** — HTTP/3
  i QPACK w czystym Verum (RFC 9114 / 9204).
- **[`core.net.http2`](/pl/docs/stdlib/http2)** — ramkowanie HTTP/2,
  HPACK i sterowanie przepływem w czystym Verum.
- **[io](/pl/docs/stdlib/io)** — protokoły `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/pl/docs/stdlib/async)** — egzekutor napędzający sieciowe I/O.
- **[sys](/pl/docs/stdlib/sys)** — wywołania systemowe V-LLSI pod stosem sieciowym.
- **[encoding](/pl/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER.
- **[security/auth-primitives](/pl/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / haszowanie haseł / tokeny CSPRNG /
  HPKE / Merkle.
- **[Odwrotne proxy Weft](/pl/docs/stdlib/net/weft/overview)** —
  oprogramowanie pośredniczące dla puli połączeń, kontroli stanu, równoważenia obciążenia,
  wyłączników automatycznych (circuit-breaker), ponowień i ograniczania przepływności.
