---
sidebar_position: 9
title: "Transport — дуплексний байтовий протокол"
description: "WeftTransport — абстрактний дуплексний байтовий протокол поверх List<Byte> із читанням із підтримкою скасування, дедлайнами фаз та blanket-реалізацією для TcpStream."
locale: "uk"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/uk/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Зв'язувальний шар, що дає конвеєру з'єднання HTTP/1.1 змогу однаково працювати
поверх звичайного TCP, TCP з обгорткою TLS та інших дуплексних байтових носіїв.

Джерело: `core/net/weft/transport.vr`.

## `WeftTransport` — дуплексний байтовий протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адреса віддаленої сторони для журналювання, трасування та списків доступу.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Виконати одну неблокувальну спробу читання. Повернення `Pending`
    /// залишає `buf` незмінним і запитує повторне опитування, щоб скасування
    /// та дедлайни залишалися спостережуваними між спробами.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Читання з підтримкою скасування. Зовнішній Result — канал скасування;
    /// внутрішній Result — звичайний результат читання. Конвеєр з'єднання
    /// використовує його, щоб токен завершення роботи слухача міг
    /// досягти активних читань за обмежений час.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Виконати одну спробу запису й повідомити кількість прийнятих байтів.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Прийняти володіння фреймом і повернути успіх після запису всіх байтів.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Напівзакриття напрямку запису. Для транспортів без змістовного
    /// завершення (петля vsock, моки в пам'яті) дозволено no-op.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Реалізатори **повинні** підтримувати скасування у `read_cancellable` —
саме це дає токену завершення роботи слухача змогу досягати активних
читань за обмежений час.

`write_async` і `write_frame` **можуть** ігнорувати скасування — відповіді мають
дописуватися до кінця, якщо запис уже почався. Фаза жорсткої зупинки плавного
завершення роботи слугує запобіжним клапаном для завислих записів.

## Дедлайни фаз і `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Поряд із `WeftTransport`, модуль `core.net.weft.transport` надає явні
примітиви опитування з підтримкою дедлайнів та скасування:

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

`read_deadline(ms)` перетворює додатний бюджет у мілісекундах на абсолютний
монотонний `Instant` (`0` або від'ємні значення повертають `Maybe.None`, вимикаючи
бюджет). Створення `WeftReadFuture` через `read_until` не виконує вводу-виведення.
Під час кожного `poll` вона спершу перевіряє `token.throw_if_cancelled()`, потім
`read_deadline_elapsed(deadline, Instant.now())` і лише після цього викликає
`poll_transport_read` — тож скасування має пріоритет, якщо воно збігається з
готовністю або спливом дедлайну. `transport_read_cancellable` адаптує `read_until`
з `Maybe.None` до вкладеної форми `Result<Result<Int, IoError>, CancellationError>`.

## Blanket-реалізація для `TcpStream` {#blanket-impl-for-tcpstream}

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

Окреме визначення протоколу поза `core.net.tcp` дає `TcpStream` змогу
прийняти `WeftTransport` через blanket-реалізацію, водночас надаючи
адаптерам TLS і користувацьким транспортам єдину точку прив'язки.

## Інші реалізатори {#other-implementors}

| Тип | Модуль | Примітки |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Blanket-реалізація у `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Надає встановлений `TlsStream` виконавцям HTTP і WebSocket. |
| Користувацькі / мок-транспорти | Код користувача або тестів | Будь-який тип, що реалізує `WeftTransport` (наприклад, канал у пам'яті для тестів), працює із `serve_http1` та `WsSession`. |

Реалізації `WeftTransport` для сокетів домену Unix (`UnixStream`), vsock та
двонапрямлених потоків QUIC не входять до `core.net.weft`.

## Буфери з байтовою типізацією {#byte-typed-buffers}

`WeftTransport` передає `List<Byte>` наскрізно через `poll_transport_read`,
`read_cancellable`, `write_async` і `write_frame`, напряму узгоджуючись з
`AsyncRead` та `AsyncWrite` без перетворення елементів на кожному `await`.

## Контракт скасування {#cancellation-contract}

У `read_cancellable` зовнішній `Result<_, CancellationError>` переносить
скасування: коли спрацьовує токен, `WeftReadFuture.poll` повертає
`WeftReadError.Cancelled(reason)`, а `transport_read_cancellable` відображає це
в `Result.Err(reason)`. Внутрішній `Result<Int, IoError>` містить звичайний
результат читання: кількість прочитаних байтів або помилку вводу-виведення, де `0`
означає EOF / чисте закриття.

Між незавершеними опитуваннями `WeftReadFuture` пробуджує `Waker` викликача, щоб
скасування та дедлайни фаз залишалися спостережуваними під час кооперативного
опитування, навіть якщо подія готовності транспорту не надходить; це кооперативне
повторне опитування не є пробудженням припаркованого реактора й не гарантує
конкретної затримки пробудження.

`write_async` і `write_frame` не мають зовнішнього каналу скасування — щойно
середовище виконання передає буфер ядру, його відкликання створює гонитву даних.
Коли запис потрібно перервати під час жорсткого завершення роботи, слухач викликає
`shutdown_write`, щоб напівзакрити сокет, унаслідок чого наступні записи
завершуються помилкою, а завдання з'єднання може завершити роботу.

## Статус {#status}

- **Реалізація**: протокол `WeftTransport`, допоміжні засоби `WeftReadFuture` / `read_until` / `read_deadline`, blanket-реалізація для `TcpStream` та адаптер `TlsTransport`.
- **Обмеження**: вбудовані адаптери `WeftTransport` для сокетів домену Unix, vsock і двонапрямлених потоків QUIC недоступні; `WeftReadFuture` покладається на кооперативне повторне опитування, а не на паркування в реакторі.

## Пов'язана документація {#related-documentation}

- [З'єднання — конвеєр HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слухач](./listener)
