---
title: "Canais (MPSC, broadcast, one-shot)"
description: "Troca de mensagens entre tarefas — limitado, ilimitado, broadcast, one-shot e os padrões que acompanham cada um."
locale: "pt-br"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/pt-br/docs/cookbook/channels"
---

# Canais {#channels}

Um canal é uma fila tipada de mensagens entre tarefas. `core.async` oferece quatro
variantes:

| Construtor                  | Emissores | Receptores | Garantias                                 |
|-----------------------------|-----------|------------|-------------------------------------------|
| `bounded<T>(n)`             | muitos    | um         | FIFO, limitado a `n`, contrapressão (*backpressure*). |
| `channel<T>()`              | muitos    | um         | FIFO, ilimitado — sem contrapressão.      |
| `broadcast_channel<T>(n)`   | muitos    | muitos     | Todo receptor recebe toda mensagem; atraso descarta as mais antigas. |
| `oneshot<T>()`              | um        | um         | Valor único; entregue ou descartado.       |

`bounded_channel<T>(n)` e `unbounded_channel<T>()` são apelidos para as
duas primeiras linhas — o mesmo par de funções sob os nomes que um leitor
vindo de outra linguagem espera. Cada uma delas recebe sua capacidade
posicionalmente: um argumento de chamada em Verum é uma expressão, nunca
`name: value`.

## Início rápido {#quick-start}

Crie um canal MPSC limitado com `bounded<Int>(2)`, envie itens até que a
contrapressão (*backpressure*) seja acionada via `try_send` e drene-os em
ordem FIFO com `try_recv`:

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — o cavalo de batalha {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// Produtor — a forma bloqueante, a partir de uma função comum:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // bloqueia enquanto estiver cheio
}

// Consumidor — a forma assíncrona, a partir de uma função assíncrona:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

Cada direção possui uma forma bloqueante e uma suspensiva, e elas são
métodos distintos — nada é implicitamente assíncrono:

| Desejo                      | Emissor                 | Receptor           |
|-----------------------------|-------------------------|--------------------|
| bloquear a thread           | `send(v)`               | `recv()`           |
| suspender a tarefa          | `send_async(v).await`   | `recv_fut().await` |
| nunca esperar               | `try_send(v)`           | `try_recv()`       |
| bloquear com prazo          | `send_timeout(v, d)`    | —                  |

- **`send`** retorna `Result<(), SendError<T>>`; em um canal limitado
  que esteja cheio, ele estaciona em um *futex* até que um receptor retire um item.
- **`send_async`** retorna um `SendFut<T>` cuja saída é esse mesmo
  `Result` — quando cheio, produz `Pending` e registra o *waker*.
- **`try_send`** retorna `Result.Err(TrySendError.Full(value))` em vez
  de esperar, devolvendo o valor para que nada se perca.
- **`send_timeout`** espera até `duration` por espaço em um canal
  limitado e retorna `Result.Err(SendError(value))` em caso de *timeout* ou
  fechamento.
- **`recv`** retorna `Maybe<T>`; **`try_recv`** retorna
  `Result<T, TryRecvError>` e responde `TryRecvError.Empty`
  imediatamente. `Receiver<T>` também implementa `Future`, `Stream` e
  `AsyncIterator`, portanto `for await e in rx { ... }` funciona diretamente.
- **`send_cancellable`** e **`recv_cancellable`** aceitam um
  `&CancellationToken` para cancelamento cooperativo.
- **Fechar o canal** faz chamadas `recv` pendentes retornarem
  `Maybe.None` e `send` retornar `Result.Err(SendError(value))` — o
  erro traz o valor de volta.

### Limitado vs ilimitado {#bounded-vs-unbounded}

Use canal limitado sempre que um produtor puder superar o ritmo de um consumidor:

```verum
let (tx, rx) = bounded<Event>(100);                 // limitado
let (tx, rx) = channel<Event>();                    // ilimitado
```

Ilimitado só é apropriado quando a profundidade da fila é pequena por
construção (por exemplo, um sinal por *heartbeat*). Um canal ilimitado
alimentado por um produtor rápido é um **bug de falta de memória** esperando
pela carga certa.

### Múltiplos produtores {#multiple-producers}

`tx.clone()` produz outro emissor; todos os emissores alimentam a mesma
fila.

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // descarta o original para que N clones == todos os emissores encerrados ao concluir
```

`Sender<T>` implementa `Drop` e `clone` incrementa o mesmo contador, de modo
que descartar o último emissor é o que sinaliza "não há mais dados": o
`recv` do consumidor responde `Maybe.None` assim que a fila for esvaziada.

## One-shot — canal de resposta de uso único {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

Use quando o receptor espera **exatamente uma** resposta para uma requisição.
Um canal `oneshot` é mais barato que um canal MPSC de capacidade 1.

## Broadcast — distribuição (*fan-out*) {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` vive no emissor e entrega mais um receptor.
// O receptor próprio do par já está inscrito.
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// Publica para todos os assinantes. `send` aqui é síncrono: ele retorna
// `Result<Int, BroadcastSendError<T>>`, e o `Int` é quantos
// receptores a mensagem alcançou.
let reached = tx.send(ConfigChange.Reload).unwrap();
```

Assinantes que ficarem mais de `capacity` mensagens atrás recebem
`Result.Err(BroadcastRecvError.Lagged(n))` — um tipo de erro diferente
do lado MPSC, com duas variantes, `Closed` e `Lagged(Int)` —
e então retomam a partir da mensagem mais antiga ainda retida (use
`broadcast_channel_with(capacity, policy)` com `LagPolicy` se quiser
`DropOldest` ou `DropSlowReceiver` em vez disso). Estratégias para lidar com atraso:

- **Tolerar**: leia, ignore e continue.
- **Abandonar**: saia do laço — o produtor esperava que você acompanhasse.
- **Desacelerar o produtor**: use um limitador de taxa separado que observe o
  progresso dos assinantes.

## `select` sobre múltiplos canais {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` consulta cada ramo concorrentemente; o primeiro a ficar pronto vence.
Consulte [language/async-concurrency](/pt-br/docs/language/async-concurrency#select).

## Padrão de contrapressão — fila de trabalho limitada {#backpressure-pattern-bounded-work-queue}

Um canal MPSC possui **um** receptor — `Receiver<T>` não é clonável,
e a declaração explicita isso no próprio local. Um pool de trabalhadores,
portanto, recebe um canal cada, e o alimentador faz *round-robin*; a contrapressão
é a mesma, pois uma fila de trabalhador cheia suspende o alimentador exatamente
como uma fila compartilhada faria.

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // Uma fila limitada por trabalhador.
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // Alimentador — suspende no trabalhador que estiver atrasado.
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // Último emissor encerrado → o laço de cada trabalhador termina.
        senders.clear();
    }
}
```

A capacidade de cada fila limita o trabalho pendente naquele trabalhador, e
`send_async` suspende quando o trabalhador escolhido está lento — contrapressão
natural. Usar uma única fila compartilhada exigiria um receptor que várias
tarefas pudessem ler, o que este canal deliberadamente não fornece; veja a
receita de `select` acima para a forma que mescla vários canais em um único
consumidor.

## Pub/sub — broadcast com filtros de tópico {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// Assinante com filtro — um receptor por assinante, a partir do emissor:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

Para filtragem complexa em alto volume, considere um sistema *pub-sub* dedicado;
o *broadcast* de Verum destina-se a *fan-out* leve dentro de um processo.

## Canal de canais — requisição/resposta {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// Trabalhador:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` consome o emissor e devolve o valor
        // em `Result.Err` se ninguém mais estiver escutando.
        let _ = req.reply.send(resp);
    }
};

// Chamador:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

Cada requisição carrega seu próprio canal de resposta *one-shot*. Ergonômico;
escala para grande paralelismo disponível.

## Armadilhas {#pitfalls}

### Descartar todos os emissores sem esvaziar o receptor {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() responde Maybe.None após esvaziar — não é um erro, apenas EOF
```

Esse é o comportamento correto — é assim que os consumidores detectam "concluído".
Observe a ordem: o acúmulo na fila não é descartado, portanto um consumidor ainda
lê tudo o que já foi enfileirado antes de ver `Maybe.None`. `rx.close()` é a
outra extremidade da mesma chave, para quando o consumidor é quem terminou.

### Reter o receptor enquanto realiza trabalho lento por mensagem {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` bloqueia toda a thread e `recv_fut().await` estaciona a tarefa;
de qualquer forma, o consumidor não está lendo enquanto trabalha. Se esse trabalho
for lento *por mensagem*, os produtores se acumulam contra a capacidade. Mova-o
para uma tarefa separada supervisionada por *nursery* para que o laço de recepção
permaneça responsivo.

### Canais não servem para estado mutável compartilhado {#channels-are-not-for-shared-mutable-state}

Não coloque um `Shared<T>` em um canal como manipulador para memória compartilhada.
Para estado compartilhado, use `Shared<Mutex<T>>` diretamente. Canais servem para
**entregar um valor** de uma tarefa a outra — transferência de propriedade,
não *aliasing*.

### Broadcast com um consumidor lento {#broadcast-with-a-slow-consumer}

O assinante mais lento de um canal *broadcast* limita o uso de memória de todo
o canal (até `capacity`). Consumidores lentos recebem
`BroadcastRecvError.Lagged(n)` — `n` é quantas mensagens perderam — e retomam
a partir da mensagem mais antiga ainda retida. Se você não puder tolerar
descartes, dê a cada consumidor seu próprio canal MPSC.

### `drop(tx)` esquecido em trabalhadores {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // faltando: drop(tx); — mas isto é descartado na saída da tarefa de qualquer forma
    };
}
drop(tx);    // descarta o manipulador principal
```

A saída da tarefa descarta os valores capturados; um `drop(tx)` explícito ao
final do alimentador é a forma canônica de sinalizar fim de entrada aos consumidores.

## Veja também {#see-also}

- **[`stdlib/async`](/pt-br/docs/stdlib/async)** — API completa de canais.
- **[Nursery](/pt-br/docs/cookbook/nursery)** — *fan-out* supervisionado com
  padrões de paralelismo limitado.
- **[Escalonador](/pt-br/docs/cookbook/scheduler)** — despacho de tarefas com
  ciência de prioridade.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativa / disjuntores
  (*circuit breakers*) em camadas sobre padrões de canais.
- **[Tutorial de pipeline assíncrono](/pt-br/docs/tutorials/async-pipeline)** —
  exemplo em formato de produção usando todos os quatro tipos de canal.
