---
sidebar_position: 9
title: "Transport — дуплексний байтовий протокол"
description: "WeftTransport — абстрактний байтовий дуплекс із читанням, що підтримує скасування, blanket-реалізацією для TcpStream та основою для звичайного TCP, TLS, UDS, vsock і майбутніх двонапрямлених потоків QUIC."
locale: "uk"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/uk/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Зв'язувальний шар, що дає конвеєру з'єднання HTTP/1.1 змогу однаково працювати
поверх звичайного TCP, TCP з обгорткою TLS, сокетів домену Unix і (зрештою)
двонапрямлених потоків QUIC.

Джерело: `core/net/weft/transport.vr`.

## `WeftTransport` — дуплексний байтовий протокол {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Адреса віддаленої сторони для журналювання, трасування та списків доступу.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Виконати одну неблокувальну спробу читання. Повернення `Pending` має
    /// залишити `buf` незмінним і запросити повторне опитування, щоб скасування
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

    /// Запис — може бути частковим; конвеєр з'єднання повторює спроби,
    /// доки `buf` не буде повністю вичерпано.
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

`write_async` **може** ігнорувати скасування — відповіді завжди мають
дописуватися до кінця, якщо запис уже почався. Жорстка зупинка плавного
завершення роботи слугує запобіжним клапаном для завислих записів.

## Blanket-реалізація для `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` уже надає очікувані тут методи — окреме визначення
протоколу дає змогу додати blanket-реалізацію, не змінюючи
базовий модуль TCP, і забезпечує єдину точку прив'язки для
адаптерів TLS, UDS, vsock і двонапрямлених потоків QUIC.

## Інші реалізатори {#other-implementors}

| Тип | Модуль | Примітки |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Blanket-реалізація у цьому файлі. |
| `TlsTransport` | `core.net.weft.tls` | Надає встановлений `TlsStream` для HTTP-виконавця. |
| `UnixStream` | `core.net.unix` | UDS — blanket-реалізація в модулі unix. |
| `VsockStream` | (заплановано) | vsock для граничних випадків VM-хост. |
| `QuicBidiStream` | (заплановано) | Один двонапрямлений потік QUIC як транспорт. |
| `MemPipe` | тестування | Транспорт у пам'яті для модульних тестів. |

## Чому буфери `List<Int>`? {#why-list-buffers}

Наявний сокетний шар стандартної бібліотеки передає байти через `List<Int>`
(дивіться `core.net.tcp`). Транспортний протокол зберігає цю форму,
щоб уникнути масштабного переписування всієї стандартної бібліотеки. Майбутня міграція на
`List<Byte>` (оптимізація Етапу 5) змінить лише цей файл, не
зачіпаючи конвеєр з'єднання.

## Контракт скасування {#cancellation-contract}

Зовнішній `Result<_, CancellationError>` — це канал скасування:
коли токен скасовується, `read_cancellable` повертає
`Err(CancellationError.Cancelled)` замість нескінченного блокування.
Середовище виконання реєструє обробник скасування, який
перериває активний системний виклик ядра `recv`.

Внутрішній `Result<Int, IoError>` — це звичайний результат читання: кількість
прочитаних байтів або помилка вводу-виводу. `0` означає EOF / чисте закриття.

`write_async` не має зовнішнього каналу скасування — коли
середовище виконання передає буфер ядру, його відкликання створює гонитву даних і
не варте такої складності. Якщо запис потрібно перервати,
слухач викликає `shutdown_write` для напівзакриття сокета; наступний
запис завершиться помилкою, і завдання з'єднання зможе повернути керування.

## Статус {#status}

- **Реалізація**: завершена (протокол плюс blanket-реалізація `TcpStream`).
- **Відповідність**: неявно перевіряється кожним набором тестів, що використовує транспорт.
- **Етап**: Етап 1 закрито; реалізації UDS і vsock заплановані на Етап 4.

## Пов'язана документація {#related-documentation}

- [З'єднання — конвеєр HTTP/1.1](./connection)
- [TLS](../tls/)
- [Слухач](./listener)
