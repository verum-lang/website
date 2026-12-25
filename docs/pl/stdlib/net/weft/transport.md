---
sidebar_position: 9
title: Transport — protokół dupleksu bajtowego
description: "WeftTransport — abstrakcyjny protokół dupleksu bajtowego nad List<Byte> z odczytami świadomymi anulowania, terminami fazowymi i ogólną implementacją dla TcpStream."
locale: "pl"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/pl/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Warstwa pośrednicząca pozwalająca potokowi połączeń HTTP/1.1 działać jednolicie nad zwykłym TCP, TCP opakowanym w TLS oraz innymi nośnikami dupleksu bajtowego.

Źródło: `core/net/weft/transport.vr`.

## `WeftTransport` — protokół dupleksu bajtowego {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Adres drugiej strony do logowania, śledzenia i list dostępu.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Wykonuje jedną nieblokującą próbę odczytu. Pending pozostawia `buf`
    /// bez zmian i żąda kolejnego odpytania, aby anulowanie i terminy
    /// pozostawały obserwowalne pomiędzy próbami.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Odczyt z obsługą anulowania. Zewnętrzny Result to kanał anulowania;
    /// wewnętrzny Result to zwykły wynik odczytu. Potok połączenia
    /// steruje tym tak, aby token zamykania nasłuchu (listener) mógł
    /// dotrzeć do dostępnych odczytów w ograniczonym czasie.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Wykonuje jedną próbę zapisu i raportuje liczbę przyjętych bajtów.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Przejmuje własność ramki i zwraca sukces po zapisaniu każdego bajtu.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Zamyka kierunek zapisu (half-close). Dozwolony no-op dla transportów
    /// bez znaczącego zamykania (pętla zwrotna vsock, makiety w pamięci).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Implementujący **muszą** obsługiwać anulowanie w `read_cancellable` — to właśnie pozwala tokenowi zamykania nasłuchu dotrzeć do dostępnych odczytów w ograniczonym czasie.

`write_async` oraz `write_frame` **mogą** ignorować anulowanie — rozpoczęty zapis odpowiedzi powinien zostać dokończony. Faza twardego zatrzymania (hard-stop) łagodnego zamykania stanowi zawór bezpieczeństwa dla zablokowanych zapisów.

## Terminy fazowe i `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Obok `WeftTransport` moduł `core.net.weft.transport` udostępnia jawne prymitywy odpytywania świadome terminów (deadlines) oraz anulowania:

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` przelicza dodatni budżet milisekundowy na bezwzględny monotoniczny `Instant` (`0` lub wartości ujemne zwracają `Maybe.None`, wyłączając budżet). Skonstruowanie `WeftReadFuture` za pomocą `read_until` nie wykonuje operacji I/O. Przy każdym `poll` najpierw sprawdza `token.throw_if_cancelled()`, następnie `read_deadline_elapsed(deadline, Instant.now())`, a dopiero potem wywołuje `poll_transport_read` — dzięki czemu anulowanie ma pierwszeństwo, jeśli zbiega się z gotowością lub upływem terminu. `transport_read_cancellable` dostosowuje `read_until` z `Maybe.None` do zagnieżdżonej postaci `Result<Result<Int, IoError>, CancellationError>`.

## Ogólna implementacja dla `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Zdefiniowanie protokołu oddzielnie od `core.net.tcp` pozwala typowi `TcpStream` przyjąć `WeftTransport` poprzez ogólną implementację (blanket implementation), dając jednocześnie adapterom TLS i własnym transportom jeden punkt wiązania.

## Inne implementacje {#other-implementors}

| Typ | Moduł | Uwagi |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Ogólna implementacja w `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Udostępnia nawiązany `TlsStream` wykonawcom (runners) HTTP i WebSocket. |
| Własne / makietowe transporty | Kod użytkownika lub testów | Dowolny typ implementujący `WeftTransport` (taki jak potok w pamięci do testów) współpracuje z `serve_http1` oraz `WsSession`. |

Implementacje `WeftTransport` dla gniazd domeny Uniksa (`UnixStream`), vsock oraz dwukierunkowych strumieni QUIC nie są zawarte w `core.net.weft`.

## Bufory o typie bajtowym {#byte-typed-buffers}

`WeftTransport` przekazuje `List<Byte>` od końca do końca przez `poll_transport_read`, `read_cancellable`, `write_async` oraz `write_frame`, dopasowując się bezpośrednio do `AsyncRead` i `AsyncWrite` bez konwersji elementów przy każdym `await`.

## Kontrakt anulowania {#cancellation-contract}

W `read_cancellable` zewnętrzne `Result<_, CancellationError>` przenosi anulowanie: gdy token zadziała, `WeftReadFuture.poll` zwraca `WeftReadError.Cancelled(reason)`, a `transport_read_cancellable` mapuje to na `Result.Err(reason)`. Wewnętrzne `Result<Int, IoError>` przenosi zwykły wynik odczytu: liczbę odczytanych bajtów albo błąd I/O, przy czym `0` oznacza EOF / czyste zamknięcie.

Pomiędzy oczekującymi odpytaniami `WeftReadFuture` wybudza `Waker` wywołującego, aby anulowanie i terminy fazowe pozostawały obserwowalne w ramach kooperatywnego odpytywania, nawet jeśli nie nadejdzie zdarzenie gotowości transportu; to kooperatywne ponowne odpytanie nie jest zaparkowanym wybudzeniem reaktora i nie gwarantuje określonego opóźnienia wybudzenia.

`write_async` oraz `write_frame` nie udostępniają zewnętrznego kanału anulowania — gdy środowisko uruchomieniowe przekaże bufor do jądra systemu, jego wycofanie grozi wyścigiem. Gdy zapis musi zostać przerwany podczas twardego zamykania, nasłuch wywołuje `shutdown_write`, aby połowicznie zamknąć gniazdo, dzięki czemu kolejne zapisy kończą się niepowodzeniem i zadanie połączenia może się zakończyć.

## Status {#status}

- **Implementacja**: protokół `WeftTransport`, funkcje pomocnicze `WeftReadFuture` / `read_until` / `read_deadline`, ogólna implementacja dla `TcpStream` oraz adapter `TlsTransport`.
- **Ograniczenia**: wbudowane adaptery `WeftTransport` dla gniazd domeny Uniksa, vsock i dwukierunkowych strumieni QUIC nie są dostępne; `WeftReadFuture` opiera się na kooperatywnym ponownym odpytywaniu zamiast parkowania w reaktorze.

## Powiązana dokumentacja {#related-documentation}

- [Połączenie — potok HTTP/1.1](./connection)
- [TLS](../tls/)
- [Listener](./listener)
