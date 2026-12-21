---
sidebar_position: 9
title: "Транспорт — двунаправленный байтовый протокол"
description: "WeftTransport — абстрактный двунаправленный байтовый протокол поверх List<Byte> с чтением, поддерживающим отмену, фазовыми дедлайнами и сплошной реализацией для TcpStream."
locale: "ru"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/ru/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Связующий уровень, позволяющий конвейеру соединений HTTP/1.1 единообразно работать
поверх обычного TCP, TCP с обёрткой TLS и других двунаправленных байтовых транспортов.

Исходный код: `core/net/weft/transport.vr`.

## `WeftTransport` — двунаправленный байтовый протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адрес пира для логирования, трассировки и списков доступа.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Выполнить одну неблокирующую попытку чтения. Возврат `Pending`
    /// оставляет `buf` неизменным и запрашивает повторный опрос, чтобы отмена и
    /// дедлайны оставались наблюдаемыми между попытками.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Отменяемое чтение. Внешний Result — канал отмены;
    /// внутренний Result — обычный результат чтения. Конвейер соединений
    /// использует его, чтобы токен завершения слушателя мог
    /// достичь активных операций чтения за ограниченное время.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Выполнить одну попытку записи и вернуть число принятых байтов.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Принять владение фреймом и вернуть успех после записи всех байтов.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Полузакрытие направления записи. Для транспортов без осмысленного
    /// закрытия (loopback vsock, заглушки в памяти) допускается пустая операция.
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Реализаторы **должны** учитывать отмену в `read_cancellable` —
именно это позволяет токену завершения слушателя достигать активных
операций чтения за ограниченное время.

`write_async` и `write_frame` **могут** игнорировать отмену — начатую запись ответа
следует доводить до конца. Фаза жёсткой остановки плавного завершения работы служит
предохранителем для зависших записей.

## Фазовые дедлайны и `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Наряду с `WeftTransport`, модуль `core.net.weft.transport` предоставляет явные
примитивы опроса с поддержкой дедлайнов и отмены:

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

`read_deadline(ms)` преобразует положительный бюджет времени в миллисекундах в
абсолютный монотонный `Instant` (`0` и отрицательные значения возвращают `Maybe.None`,
отключая ограничение). Конструирование `WeftReadFuture` через `read_until` не выполняет
ввода-вывода. При каждом вызове `poll` сначала проверяется `token.throw_if_cancelled()`,
затем `read_deadline_elapsed(deadline, Instant.now())`, и только после этого вызывается
`poll_transport_read` — поэтому отмена имеет приоритет при совпадении с готовностью или
истечением дедлайна. `transport_read_cancellable` адаптирует `read_until` с `Maybe.None`
к вложенному типу `Result<Result<Int, IoError>, CancellationError>`.

## Сплошная реализация для `TcpStream` {#blanket-impl-for-tcpstream}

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

Определение протокола отдельно от `core.net.tcp` позволяет `TcpStream` реализовать
`WeftTransport` через сплошную реализацию, одновременно давая адаптерам TLS и
пользовательским транспортам единую точку привязки.

## Другие реализаторы {#other-implementors}

| Тип | Модуль | Примечания |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Сплошная реализация в `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Предоставляет установленный `TlsStream` исполнителям HTTP и WebSocket. |
| Пользовательские / тестовые транспорты | Код пользователя или тестов | Любой тип, реализующий `WeftTransport` (например, канал в памяти для тестов), работает с `serve_http1` и `WsSession`. |

Реализации `WeftTransport` для сокетов домена Unix (`UnixStream`), vsock и
двунаправленных потоков QUIC не входят в состав `core.net.weft`.

## Типизированные байтовые буферы {#byte-typed-buffers}

`WeftTransport` передаёт `List<Byte>` сквозным образом через `poll_transport_read`,
`read_cancellable`, `write_async` и `write_frame`, напрямую совпадая с `AsyncRead`
и `AsyncWrite` без преобразования элементов на каждом `await`.

## Контракт отмены {#cancellation-contract}

В `read_cancellable` внешний `Result<_, CancellationError>` передаёт отмену:
когда токен срабатывает, `WeftReadFuture.poll` возвращает
`WeftReadError.Cancelled(reason)`, а `transport_read_cancellable` преобразует это
в `Result.Err(reason)`. Внутренний `Result<Int, IoError>` содержит обычный результат
чтения: число прочитанных байтов или ошибку ввода-вывода, где `0` означает EOF /
корректное закрытие.

Между проходами с возвратом `Pending` футура `WeftReadFuture` пробуждает `Waker`
вызывающей стороны, чтобы отмена и фазовые дедлайны оставались наблюдаемыми при
кооперативном опросе, даже если событие готовности транспорта не приходит; этот
кооперативный повторный опрос не является пробуждением запаркованного реактора и
не гарантирует конкретной задержки пробуждения.

`write_async` и `write_frame` не имеют внешнего канала отмены — после того как
среда выполнения передала буфер ядру, его отзыв порождает гонки. Если запись
необходимо прервать при жёстком завершении работы, слушатель вызывает
`shutdown_write` для полузакрытия сокета, чтобы последующие записи завершились
ошибкой и задача соединения смогла выйти.

## Статус {#status}

- **Реализация**: протокол `WeftTransport`, вспомогательные примитивы `WeftReadFuture` / `read_until` / `read_deadline`, сплошная реализация для `TcpStream` и адаптер `TlsTransport`.
- **Ограничения**: встроенные адаптеры `WeftTransport` для сокетов домена Unix, vsock и двунаправленных потоков QUIC недоступны; `WeftReadFuture` опирается на кооперативный повторный опрос, а не на парковку в реакторе.

## Связанная документация {#related-documentation}

- [Соединение — конвейер HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слушатель (Listener)](./listener)
