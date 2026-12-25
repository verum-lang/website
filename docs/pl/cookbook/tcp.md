---
title: Serwer echa TCP
description: "Kompletny blokujący serwer i klient echa, ramkowanie strumienia bajtów, częściowe operacje I/O oraz błędy gniazd."
locale: "pl"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/pl/docs/cookbook/tcp"
---

# Serwer echa TCP {#tcp-echo-server}

Protokół TCP przesyła uporządkowany strumień bajtów. Jeden zapis może dotrzeć
w kilku operacjach odczytu, a kilka zapisów może zostać odebranych w jednym
odczycie. Protokół warstwy aplikacji musi sam definiować granice komunikatów.

Poniższe programy wykorzystują gniazda blokujące i obsługują jedno połączenie.
Stanowią punkt wyjścia do zrozumienia zachowania warstwy transportowej.
Równoczesne przyjmowanie połączeń, limity czasu żądań, anulowanie oraz
bezpieczne opróżnianie (draining) wymagają dodatkowej logiki po stronie serwera;
zobacz [listener Weft](/pl/docs/stdlib/net/weft/listener).

W przypadku asynchronicznego nasłuchiwania wywołanie `accept_async().await`
oczekuje na jedno połączenie. Użyj `accept_future()`, gdy egzekutor lub gałąź
`select` muszą jawnie odpytywać operację akceptacji. Pusty listener zwraca
`Pending`. Porzucenie oczekującego future pozostawia listener otwarty, a
zakolejkowane połączenia są nadal dostępne dla kolejnych wywołań `accept`. Po
otrzymaniu `Ready` utwórz nowy future dla następnego połączenia — ponowne
odpytanie zakończonego `TcpAcceptFut` powoduje panikę. Do akceptacji świadomej
anulowania użyj `accept_cancellable(&token)`.

## Serwer {#server}

Zapisz ten kompletny program w pliku `src/main.vr` modułu cog i uruchom
`verum run --tier interpret`. Program dowiązuje się do interfejsu pętli
zwrotnej, akceptuje jednego klienta, odsyła każdy odebrany fragment danych i
kończy działanie, gdy klient zamknie swoją stronę zapisu.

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

`read` inicjalizuje tylko pierwsze `count` bajtów. Serwer zapisuje ten
prefiks, a nie nieużywaną resztę bufora. Jego zapotrzebowanie na pamięć nie
rośnie wraz z liczbą bajtów wysłanych w trakcie połączenia.

## Klient {#client}

Uruchom ten drugi kompletny program z innego coga, gdy serwer oczekuje na
połączenie:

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

Klient zna długość odpowiedzi, więc używa `read_exact`. Zamknięcie połowy
zapisu sygnalizuje serwerowi koniec danych wejściowych, pozostawiając połowę
odczytu dostępną na odebranie odpowiedzi. Protokół utrzymujący otwarte
połączenia wymaga zamiast tego innego wyznacznika granic, takiego jak prefiks
długości lub separator.

## Operacje częściowe i puste bufory {#partial-operations-and-empty-buffers}

`write` zwraca liczbę bajtów zaakceptowanych przez warstwę transportową. Ta
liczba może być mniejsza niż przekazany wycinek (pojedyncze wywołanie
blokujące przekazuje maksymalnie 4096 bajtów na wywołanie systemowe).
`Write.write_all` powtarza operację do momentu zapisania wszystkich bajtów lub
wystąpienia błędu; zapis bez postępu zwraca `WriteZero`. Pomyślny zapis
oznacza, że lokalny transport przyjął dane, a nie że zdalna aplikacja je
przetworzyła lub utrwaliła.

`read` może zwrócić mniej bajtów, niż zażądano. Przy niepustym buforze
docelowym `Ok(0)` oznacza, że druga strona zamknęła swoją stronę zapisu. Pusty
bufor docelowy również zwraca zero, dlatego nie można go używać do wykrywania
rozłączenia. `Read.read_exact` wypełnia cały bufor docelowy albo zgłasza błąd,
w tym `UnexpectedEof` w razie nieoczekiwanego końca danych.

Operacje synchroniczne akceptują wycinki bajtów, w tym wycinki do `List<Byte>`
oraz tablic o stałym rozmiarze. Ich obserwowalną jednostką jest bajt,
niezależnie od wewnętrznej reprezentacji kontenera. Danych binarnych, w tym
bajtów zerowych, nie wolno konwertować przez typ tekstowy.

## Limity czasu i obsługa błędów {#timeouts-and-error-handling}

`set_read_timeout` i `set_write_timeout` przyjmują `Maybe.Some(milliseconds)`;
`Maybe.None` wyłącza odpowiedni limit czasu gniazda. Są to limity na poziomie
gniazda dla pojedynczych operacji blokujących. Nie narzucają one terminu na
całe żądanie. Aby ograniczyć sam początkowy uścisk dłoni nawiązywania
połączenia, użyj `TcpStream.connect_timeout(address, timeout_ms)`, który
stosuje pojedynczy budżet milisekundowy dla rozwiązanych punktów końcowych
(synchroniczne rozwiązywanie nazw wlicza się do tego budżetu) i zwraca
blokujący `TcpStream`.

Błędy są wartościami typu `StreamError` (reeksportowanego jako `IoError` w
`core.io`). Sprawdzaj `error.kind()`, aby uzyskać `IoErrorKind`; nie
dopasowuj wzorców do fikcyjnych wariantów `IoError.Timeout` ani
`IoError.Cancelled`. Przekroczenia limitu czasu gniazda mogą pojawić się jako
`WouldBlock` lub `TimedOut`, w zależności od systemu operacyjnego.

| Rodzaj błędu | Znaczenie i reakcja |
|---|---|
| `WouldBlock`, `TimedOut` | Brak postępu w ramach ograniczeń operacyjnych gniazda. Zastosuj politykę ponowień lub terminów aplikacji. |
| `ConnectionReset`, `BrokenPipe` | Połączenie nie nadaje się już do próbowanej operacji. Zakończ tę sesję. |
| `ConnectionRefused` | Miejsce docelowe odrzuciło połączenie. Ogranicz ponowienia i zastosuj wycofywanie (backoff). |
| `AddrInUse` | Adres powiązania jest zajęty. Wybierz dostępny adres lub świadomie skonfiguruj współdzielenie listenera. |
| `Interrupted` | Wywołanie systemowe zostało przerwane. Ponawiaj tylko dopóki aplikacja wciąż zezwala na operację. |
| `UnexpectedEof` | Druga strona zakończyła strumień przed ukończeniem `read_exact`. Potraktuj komunikat jako urwany. |

## Opcje gniazd i usługi współbieżne {#socket-options-and-concurrent-services}

`set_nodelay(true)` wyłącza algorytm Nagle’a. Dobierz tę opcję zgodnie z
wymaganiami protokołu dotyczącymi opóźnień i rozmiaru pakietów.
`set_keepalive(true)` włącza TCP keepalive; nie zastępuje to jednak limitów
czasu na poziomie aplikacji.

`TcpListener` i `TcpStream` są afinicznymi (`affine`) typami zasobów, które
posiadają własność swoich powiązanych lub połączonych gniazd. Przekazanie
któregokolwiek uchwytu przez wartość przenosi własność; pożycz listener, aby
akceptować połączenia lub odczytać `local_addr()`. Porzucenie właściciela
zamyka bazowy deskryptor pliku.

Rozmiar kolejki połączeń oczekujących (backlog) oraz współdzielenie listenera
wybiera się w momencie powiązania za pomocą
`TcpListener.bind_with_backlog(address, backlog)` (domyślny backlog to 1024)
lub `TcpListener.bind_reuseport(address)`. Backlog nasłuchiwania jest limitem
kolejki jądra systemu, a nie limitem aktywnych procedur obsługi aplikacji. Ten
drugi należy egzekwować osobno.

Asynchroniczny interfejs I/O (`AsyncRead`, `AsyncWrite`, `read_async`,
`write_async`, `write_all_bytes`, `read_cancellable`, `write_cancellable`)
operuje na buforach `List<Byte>` (lub `&[Byte]` dla `write_all_bytes`).
`AsyncRead.poll_read` oraz `read_async` czytają do `buf.capacity()` bajtów (z
limitem 64 KiB na jedno odpytanie) i dopisują odebrane bajty na koniec `buf`,
dlatego zaalokuj pojemność z wyprzedzeniem przez `List.with_capacity(...)`;
synchroniczny `Read.read` natomiast nadpisuje przekazany wycinek mutowalny.
Nie mieszaj tych kontraktów buforowych. Przed przekształceniem blokującej
pętli `accept` w usługę współbieżną zapoznaj się również z materiałem
[gorliwe wywołania async i uchwyty zadań](/pl/docs/cookbook/async-basics).
Sam modyfikator `async` nie zapewnia jeszcze współbieżnej obsługi,
sprzątania przy anulowaniu ani ograniczonego opróżniania.

## Zobacz także {#see-also}

- [API sieciowe](/pl/docs/stdlib/net)
- [Listener Weft i limity połączeń](/pl/docs/stdlib/net/weft/listener)
- [Podstawy async / await](/pl/docs/cookbook/async-basics)
- [Obsługa błędów](/pl/docs/language/error-handling)
