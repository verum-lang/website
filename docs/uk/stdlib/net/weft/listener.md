---
sidebar_position: 5
title: "Listener — цикл прийняття, двоетапне завершення роботи, SO_REUSEPORT"
description: "TCP-слухач зі спільним циклом прийняття, протокол ConnectionRunner для звичайного HTTP/1.1 та TLS-варіантів, плавне дренування з жорсткою зупинкою, ізоляція завдань на кожне з'єднання, контроль бюджету конкурентності."
status: partial
status_detail: "core-tests/net/weft/listener проходить в інтерпретаторі, охоплюючи будівники ListenerConfig, RAII-звільнення при знищенні в ConnectionLimiter і ліміти PerIpLimiter; повноцінне нативне обслуговування сокетів і плавне завершення роботи потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/uk/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Слухач володіє життєвим циклом прив'язки та прийняття (`bind` / `accept`). Поведінка для кожного з'єднання
підключається через протокол `ConnectionRunner`, тож
один і той самий цикл прийняття обслуговує звичайний TCP (`Server<H>.serve()`),
варіант із термінацією TLS (`Server<H>.serve_tls(tls)` через `TlsHttp1Runner<H>`)
та відкритий HTTP/2 з попереднім знанням протоколу (`Server<H>.serve_h2c(limits)` через
`Http2cRunner<H>`) без дублювання коду.

Джерело: `core/net/weft/listener.vr`.

## Швидкий старт {#quick-start}

Налаштуйте `ListenerConfig` із часом плавного дренування, `SO_REUSEPORT` та обмеженнями конкурентності на одну IP-адресу:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Короткий довідник API {#api-summary}

| Символ | Роль | Ключова поведінка |
|---|---|---|
| `ListenerConfig` | Конфігурація циклу прийняття та дренування | `default()` встановлює максимум 10 000 з'єднань, пільговий період дренування 30 с, ліміт 100 на одну IP-адресу; будівельники `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Змінний протокол на з'єднання | `run(&self, stream, peer)` обслуговує прийняті з'єднання; `refuse_overloaded(&self, stream)` відхиляє з'єднання при вичерпанні бюджету. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Вбудовані виконавці протоколів | Звичайний HTTP/1.1 (породжує записувач `503` із обмеженням у 1 с при перевантаженні), HTTP/1.1 із термінацією TLS та заготовка для prior-knowledge h2c (наразі повертає `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Примітиви бюджету конкурентності | Глобальний та по-IP лічильники активних з'єднань із RAII-звільненням при скиданні. |

:::caution{title="Покриття слухача та завершення роботи"}

Сфокусовані контрольні тести інтерпретатора та нативного бекенда зберігають записані значення через
`Shared<AtomicBool>` і `Shared<AtomicInt>`. Ці атомарні перевірки не
підтверджують повноцінного життєвого циклу слухача, скасування або завершення роботи.

HTTP-тести інтерпретатора охоплюють бінарні відповіді, дедлайни заголовків і
скасування до читання. Час життя охоронця м'ютекса залишається неповним, а
нативне поширення скасування та наскрізне обслуговування потребують окремої
валідації. Розглядайте наведені нижче API як контракти з урахуванням цих обмежень; дивіться
[покриття асинхронних бекендів](/uk/docs/stdlib/async#backend-coverage) та
[час життя охоронця](/uk/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` використовує ліміт у 10 000 з'єднань, усталені налаштування
з'єднання HTTP/1, пільговий період дренування 30 секунд і ліміт на одну IP-адресу в
100 з'єднань. `max_connections()` зчитує налаштований ліміт з'єднань.

У `WeftApp` методи `with_max_connections(n)`, `with_connection_config(cfg)` та
`with_listener_config(cfg)` налаштовують бюджети з'єднань і параметри окремих
з'єднань (`listener_config()` позичає підсумкову конфігурацію). У `ListenerConfig`
методи `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` та
`with_io_uring_strategy` налаштовують плавне завершення роботи, спільне
використання порту, обмеження на вузол і вибір стратегії прийняття в Linux.

## `ConnectionRunner` — змінна стратегія на з'єднання {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Довести одне прийняте з'єднання до завершення. Володіє потоком.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Відхилити з'єднання, оскільки вичерпано бюджет на рівні слухача.
    /// Викликається синхронно всередині циклу прийняття;
    /// виконується в завданні прийняття, а не в породженому завданні.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Реалізатори вирішують:

- чи обгортати сокет у TLS або інший транспорт,
- яким протоколом спілкуватися (HTTP/1.1, HTTP/2 через ALPN, WebSocket),
- що відповісти клієнту, якому відмовлено через перевантаження.

Два реалізатори HTTP/1.1 постачаються в стандартній бібліотеці:

- `PlainHttp1Runner<H>` — відкритий HTTP/1.1, відмовляє при перевантаженні
  мінімальною відповіддю `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — обгортає потік у TLS перед HTTP/1.1,
  мовчки закриває сокети при перевантаженні (не може говорити відкритим текстом).

А також `Http2cRunner<H>` для з'єднань відкритого HTTP/2 з попереднім знанням
протоколу (безпосередньо зчитує 24-байтову клієнтську преамбулу HTTP/2; наразі є
заготовкою, що відповідає `501 Not Implemented` без диспетчеризації до `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` реалізує `ConnectionRunner`, `Clone` і (для
`H: Send + Sync`) `Send` та `Sync`. `run` викликає `serve_http1` із
`core.net.weft.connection`. `refuse_overloaded` породжує відокремлене завдання
з тайм-аутом 1 000 мс для запису фіксованої відповіді `503 Service Unavailable`
без затримки нових прийнятих з'єднань.

## `accept_loop` — спільне ядро для кожного варіанта сервера Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Узагальнена за виконавцем функція — поліморфізм із нульовими накладними витратами завдяки
мономорфізації, без упакованих об'єктів протоколів на гарячому шляху. Цикл:

1. Перевіряє токен скасування; переривається, якщо скасовано.
2. Перевіряє прапорець `draining`; переривається, якщо надіслано запит на дренування.
3. Викликає `listener.accept_cancellable(&token)`. У разі помилки, відмінної від
   скасування (`EMFILE` тощо), робить паузу 10 мс перед повтором.
4. У разі успіху цикл прийняття шукає вузол у власній мапі та
   захоплює слот на вузол, а потім глобальний слот з'єднання. Відхилене
   з'єднання передається в `runner.refuse_overloaded`.
5. Завдання з'єднання отримує свій квиток і виконавця, який спільно використовує
   обробник. Звільнення квитка зменшує лічильники. Мапа вузлів
   залишається в циклі прийняття.

Після виходу з циклу відбувається дренування: очікування завершення наявних з'єднань
до `drain_grace_ms` (на основі опитування з кроком 50 мс).

## `Server<H>` — сервер HTTP/1.1 поверх звичайного TCP {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Прив'язати TCP-слухач і обгорнути його заданим обробником.
    /// Враховує config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Плавне дренування: припинити приймати нові з'єднання та сигналізувати
    /// keep-alive з'єднанням додати `Connection: close` наступного разу.
    public fn begin_drain(&self)

    /// Повне завершення роботи: дренування плюс скасування токена. Активні обробники
    /// побачать скасування у своїй наступній точці await.
    public fn shutdown(&self)

    /// Виконувати звичайний HTTP/1.1, доки не спрацює токен або слухач не завершить дренування.
    public async fn serve(self) -> Result<(), Text>

    /// Виконувати HTTP/1.1 із термінацією TLS через `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Виконувати відкритий HTTP/2 з попереднім знанням протоколу через `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## З'єднання WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` переймає володіння одним
обробником. Кожне прийняте з'єднання передає власний `WsSession` методу
`on_connect` цього обробника. Отже, лічильник, збережений в обробнику,
спостерігає за кожною сесією, яку обслуговує цей сервер. Тип обробника має реалізовувати
`WsHandler`, `Send` і `Sync` та задовольняти `'static`. Він може зберігати стан,
який не має реалізації `Clone`.

## Двоетапне завершення роботи {#two-phase-shutdown}

Етап 1 — `begin_drain()`:

- Прапорець `draining` перемикається на `true`.
- Цикл прийняття перевіряє прапорець на початку кожної ітерації та завершується.
- Наявні keep-alive з'єднання виявляють прапорець на наступному
  повідомленні HTTP/1.1 і проставляють `Connection: close` у відповіді,
  завдяки чому клієнт коректно роз'єднується після ще одного циклу запит-відповідь.

Етап 2 — `shutdown()`:

- Викликає `begin_drain()`.
- Скасовує токен скасування.
- Завдання з'єднань, що вже виконуються, спостерігають скасування у своїй
  наступній точці `.await`, чутливій до скасування, через клонований токен слухача.
- Після опитування протягом часу до `drain_grace_ms` (з інтервалом 50 мс) `accept_loop`
  повертає `Result.Ok(())`, навіть якщо відокремлені завдання з'єднань ще не завершилися.

Два етапи дають операторам вибір: м'яке дренування (без нових
з'єднань, завершити наявні) або жорстка зупинка (скасувати все
з пільговим періодом).

## Передача портів `SO_REUSEPORT` (blue/green) {#soreuseport-blue-green-handoff}

Коли налаштовано `.with_reuseport(true)` (`ListenerConfig.reuseport` є
приватним), `ListenerConfig.bind_listener` виконує прив'язку через `TcpListener.bind_reuseport`,
дозволяючи кільком процесам прив'язуватися до того самого порту. Патерн:

1. Новий процес запускається з `reuseport: true`. І старий, і новий
   процеси приймають з'єднання одночасно.
2. Новий процес оголошує готовність, старий процес починає дренування.
3. Після того як старий процес дренує всі наявні з'єднання, він завершується.
4. Новий процес тепер володіє портом.

Жодного втраченого з'єднання, жодної паузи в роботі слухача.

Для QUIC / UDP аналогічний патерн використовує маршрутизатор
ідентифікаторів з'єднань eBPF, щоб наявні QUIC-з'єднання й надалі потрапляли до старого
процесу, тоді як нові спрямовуються до нового. Ця підтримка маршрутизації
ідентифікаторів з'єднань eBPF для QUIC ще не реалізована.

## Поширення скасування {#cancellation-propagation}

Час життя з'єднання обмежується:

- токеном скасування рівня слухача (`shutdown()`),
- тайм-аутом простою `ConnectionConfig.idle_deadline_ms` для окремого з'єднання, що забезпечується через `read_until` всередині `serve_http1`,
- порозрядним на запит `TimeoutLayer.ms(N)`,
- помилками рівня протоколу (RST, GOAWAY).

Токен слухача клонується в кожне породжене завдання з'єднання.
Коли токен рівня слухача скасовується, кожне активне
з'єднання бачить це на своєму наступному `.await` — `read_cancellable`,
`write_cancellable`, отримання з каналу, очікування таймера — усі перевіряють
токен. Це проєктні межі поширення; повна нативна
коректність завершення роботи та очищення залишається обмеженою згаданими вище рамками покриття.

## Відомі обмеження {#known-limitations}

- Сфокусовані атомарні та інтерпретаторні HTTP-перевірки не підтверджують повної коректності нативного обслуговування чи завершення роботи (див. застереження вище).
- `io_uring` multi-shot accept, реєстровані фіксовані буфери та zero-copy send потребують додаткових інтринсиків ядра Linux.
- Маршрутизація ідентифікаторів з'єднань eBPF для безперервних blue/green перезапусків UDP/QUIC не реалізована.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [З'єднання — конвеєр HTTP/1.1](./connection)
- [WeftApp](./overview)
