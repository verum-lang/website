---
sidebar_position: 3
title: "signal"
description: "Streams assíncronos de sinais coalescentes, disposições de processo e guardas de sinal com escopo no Linux e no macOS."
status: partial
status_detail: "core-tests/signal possui cobertura parcial no interpretador sobre as variantes de Signal e os números de sinal POSIX; streams assíncronos de sinais e guardas de processo são exercitados na suíte de conformidade da linguagem."
locale: "pt-br"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/pt-br/docs/stdlib/signal"
---

# `core.signal` — Tratamento de sinais do SO {#core-signal-os-signal-handling}

O tratamento de sinais de processo em Verum é estruturado em três camadas que abrangem o Ring 3 (`core.sys.signal` e `core.signal`) e o Ring 5 (`core.shell.signal`). No Linux e no macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`), `core.signal` fornece assinaturas assíncronas e coalescentes de sinais respaldadas por observadores de kernel pertencentes ao processo, enquanto `core.sys.signal` expõe identificadores de sinais, callbacks síncronos e disposições brutas.

| Camada | Módulo | Anel | Plataforma | Caso de uso principal |
|---|---|---|---|---|
| **Disposições e callbacks** | `core.sys.signal` | Ring 3 | Linux, macOS (números de `Signal` também mapeados no Windows) | ADT `Signal`, `SignalFlag`, disposições brutas (`ignore_signal`, `reset_signal`, `raise_signal`), callbacks automáticos sem captura (`on_signal`) e registros com captura em escopo (`SignalRegistration`). |
| **Streams assíncronos coalescentes** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Esperadores assíncronos únicos (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) e `SignalStream` multi-sinal (`AsyncIterator`). |
| **Guardas RAII de shell** | `core.shell.signal` | Ring 5 | Linux, macOS | Invólucros para CLI e scripts: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Observador do kernel<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Escolhendo uma API de tratamento de sinais {#choosing-a-signal-api}

| Necessidade | API | Plataforma / ciclo de vida |
| --- | --- | --- |
| Coordenar encerramento gracioso ou recarregamento em servidores assíncronos (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux e macOS; streams assíncronos coalescentes observados pelo kernel |
| Manipulador com captura despachado deterministicamente em uma thread escolhida | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux e macOS; registro com escopo e sondagem explícita |
| Flag sem captura em todo o processo ou callback leve | `core.sys.signal.on_signal` + `SignalFlag` | Sobrecarga mínima; flag atômica definida a partir do contexto de sinal |
| Ignorar ou restaurar a disposição padrão de sinal do kernel (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Controle direto de disposição do processo |
| Armadilhas (traps) de CLI / script com escopo e restauração automática na saída | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux e macOS; guarda RAII `@must_consume` `affine` |

---

## Início rápido {#quick-start}

### Metadados puros de sinal e estado `SignalFlag` (executável sem sinais do SO) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Encerramento gracioso de servidor com `select` e `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Combine `shutdown_signals()` com `CancellationTokenSource` de `core.async.cancellation` para que `SIGINT`, `SIGTERM` ou `SIGHUP` iniciem uma drenagem coordenada entre workers ativos:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Aceita conexões ou processa unidades de trabalho até ser cancelado.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ignora SIGPIPE para que sockets desconectados retornem erros em vez de encerrar o processo.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Recarregamento dinâmico de configuração em `SIGHUP` {#live-configuration-reload-on-sighup}

Mantenha um `SignalStream` persistente aberto ao longo de entregas repetidas para recarregar a configuração sem reiniciar o processo:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Identificadores `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` representa os sinais POSIX padrão (com mapeamentos de eventos de controle de console para `to_raw` e `from_raw` no Windows). Ele implementa `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` e `Copy`.

### Variantes e números por plataforma {#variants-and-platform-numbers}

| Variante | Nome POSIX | Linux | macOS | Windows `to_raw()` | Capturável | Significado |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Sim | Desconexão de terminal ou recarregamento de configuração |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Sim | Interrupção interativa (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Sim | Saída pelo teclado (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Sim | Instrução ilegal |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Sim | Abortamento de processo |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Sim | Exceção de ponto flutuante |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Não** | Encerramento incondicional do processo |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Sim | Referência inválida de memória |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Sim | Escrita em um pipe ou socket sem leitores |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Sim | Temporizador de alarme expirado |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Sim | Solicitação de encerramento gracioso |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Sim | Sinal 1 definido pelo usuário |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Sim | Sinal 2 definido pelo usuário |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Sim | Processo filho parado ou encerrado |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Sim | Continuar um processo parado |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Não** | Parada incondicional do processo |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Sim | Parada de terminal (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Sim | Tamanho da janela do terminal alterado |

### Métodos de `Signal` {#signal-methods}

| Método | Assinatura | Comportamento |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Retorna o número bruto do sinal na plataforma alvo (`-1` para sinais não suportados no Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Converte um número de sinal da plataforma alvo em um `Signal`, ou `Maybe.None` se não reconhecido (`0`, `2` e `6` mapeiam para `Int`, `Term` e `Abort` no Windows). |
| `name` | `pure fn name(&self) -> Text` | Retorna o nome POSIX canônico (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Também usado por `Display` e `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Retorna `false` para `Signal.Kill` e `Signal.Stop`, e `true` para todas as outras variantes. |

---

## Espera assíncrona e streaming (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Todos os itens em `core.signal` são compilados somente quando `@cfg(any(target_os = "linux", target_os = "macos"))` é verdadeiro.

### Funções assíncronas de uso único {#one-shot-async-functions}

| Função | Assinatura | Conclui em |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Primeira entrega de `Signal.Int` após a inscrição |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Primeira entrega de `Signal.Term` após a inscrição |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Primeira entrega de `Signal.Hup` após a inscrição |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Primeira entrega de `Signal.Int`, `Signal.Term` ou `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Primeira entrega correspondente a qualquer sinal em `signals`; retorna `SignalStreamError.EmptySubscription` para uma fatia vazia |

### Assinaturas persistentes (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` valida cada sinal solicitado antes de instalar qualquer observador no kernel, remove entradas duplicadas, atualiza cada observador para registrar a época inicial do assinante e retorna um `SignalStream`.

| Método / Impl | Assinatura | Comportamento |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Cria um cursor de assinatura independente sobre observadores de kernel pertencentes ao processo. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Sondagem não bloqueante. Adquire o mutex do registro do processo, drena observadores de kernel em ordem circular (round-robin) de cursor e retorna `Maybe.Some(signal)` ou `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Sondagem assíncrona. Retorna `Maybe.None` imediatamente para um stream vazio; caso contrário sonda `try_next()` e aguarda 20 ms assincronamente enquanto silencioso. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Implementa `core.async.async_iterator.AsyncIterator`, delegando para `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` implementa `Display` e `Debug`. Falhas de sondagem e registro nunca sintetizam uma entrega de sinal.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | A assinatura solicitou `Signal.Kill` ou `Signal.Stop`. Validado antecipadamente antes de instalar qualquer observador. |
| `OperatingSystem(Signal, OSError)` | A instalação ou drenagem do `SignalWatch` da plataforma falhou com um erro de SO. |
| `Poisoned` | O mutex global do registro de sinais do processo foi envenenado por um pânico enquanto bloqueado. |
| `SequenceExhausted(Signal)` | O contador de época de entrega de 64 bits para `Signal` transbordou; notificações pendentes ainda são entregues antes de esse erro aparecer. |
| `EmptySubscription` | `wait_for(&[])` foi chamado com uma fatia de sinais vazia. |

### Semântica de entrega e posse {#delivery-and-ownership-semantics}

- **Notificações coalescentes:** Múltiplas entregas do SO entre sondagens avançam a época uma única vez por drenagem não vazia do kernel. `SignalStream` é um stream de notificações, não um contador sem perdas de chamadas individuais a `kill(2)`.
- **Cursores independentes:** Dois valores `SignalStream` sobrepostos inscritos no mesmo sinal rastreiam, cada um, sua própria época observada. Sondar um avança a época compartilhada sem consumir a notificação pendente do outro.
- **Sem repetição de entregas anteriores:** Criar um stream estabelece sua linha de base na época atual, de modo que sinais entregues antes de `signal_stream(...)` não sejam reproduzidos.
- **Equidade round-robin:** Cada chamada a `try_next()` rotaciona seu cursor inicial para que um sinal ruidoso não cause inanição a outros sinais na mesma assinatura.
- **Observadores com tempo de vida do processo:** Observadores instalados via `core.signal` vivem em um registro global de processo e permanecem instalados mesmo após valores individuais de `SignalStream` serem descartados. Se uma solicitação multi-sinal falhar no meio da instalação no kernel, os observadores já instalados permanecem sob posse do registro. Coordene quaisquer chamadas diretas a `ignore_signal`, `reset_signal` ou `SignalRegistration.install` com esse proprietário.

---

## Disposições e callbacks síncronos (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Use `core.sys.signal` diretamente quando precisar de controle bruto de disposição, uma flag atômica segura para sinais, callbacks automáticos de processo ou um callback com escopo que capture estado local.

### Funções livres {#free-functions}

| Função | Assinatura | Plataforma e comportamento |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala um callback de processo sem ambiente no Linux/macOS. Um worker assíncrono em segundo plano (`dispatch_async_worker`) sonda os observadores a cada 10 ms e executa o manipulador uma vez por lote coalescido. Um novo registro substitui o callback. Closures que capturam ambiente retornam `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Instala `SIG_IGN` no Linux/macOS (ou atualiza um observador automático ativo). Rejeita `Kill` e `Stop`. Comumente usado para `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Restaura `SIG_DFL` no Linux/macOS (ou atualiza um observador automático ativo). Rejeita `Kill` e `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Envia `sig` para o processo atual via `kill(getpid(), signum)`. Retorna antes que um worker automático necessariamente termine de invocar o callback. |

### `SignalFlag` — flag atômica segura para sinais {#signalflag-atomic-signal-safe-flag}

Como `raise_signal` pode retornar antes que o worker de sinais em segundo plano execute um callback `on_signal`, comunique a conclusão de um manipulador para o laço principal por meio de `SignalFlag` (respaldado por `AtomicBool` com ordenação `Acquire`/`Release`/`AcqRel`; implementa `Debug` e `Display`):

| Método | Assinatura | Ordenação e comportamento |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Cria uma flag desmarcada (`false`). Segura em vinculações `static`. |
| `set` | `fn set(&self)` | Marca a flag (`Release`). |
| `clear` | `fn clear(&self)` | Limpa a flag (`Release`). |
| `take` | `fn take(&self) -> Bool` | Lê atomicamente o valor anterior e o redefine para `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Lê o estado atual da flag (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — callbacks com captura e escopo {#signalregistration-scoped-capturing-callbacks}

No Linux e no macOS, `SignalRegistration` é um recurso `affine` que possui tanto o observador de disposição do SO quanto um callback síncrono `fn()` que **pode capturar dados locais** válidos durante o tempo de vida do registro:

| Método | Assinatura | Comportamento |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Reserva a disposição do SO exclusivamente para `sig` e vincula `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Troca por um novo callback; qualquer notificação já pendente invocará a substituição. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Drena o observador na **thread chamadora**. Retorna `Result.Ok(true)` após invocar `handler` uma vez para um lote não vazio, ou `Result.Ok(false)` quando silencioso. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Restaura explicitamente a disposição do SO que estava ativa antes da instalação. |
| `Drop` | `fn drop(&mut self)` | Restaura automaticamente a disposição anterior quando o registro é descartado. |

Enquanto um `SignalRegistration` estiver ativo, ele detém a posse exclusiva da disposição do SO para aquele sinal: outros observadores, `ignore_signal` e `reset_signal` não podem sobrescrevê-la até que `close()` ou o descarte restaure a disposição.

### `SignalError` {#signalerror}

`SignalError` implementa `Debug`, `Display`, `Describable`, `PartialEq` e `Eq`.

| Variante | Causa |
|---|---|
| `Uncatchable(Signal)` | Tentativa de tratar, ignorar ou redefinir `Signal.Kill` ou `Signal.Stop`. |
| `InvalidSignal(Int)` | Número de sinal da plataforma não reconhecido. |
| `RequiresOwnedRegistration(Signal)` | Passagem de uma closure com captura para `on_signal` ou `SignalGuard.install`; use `SignalRegistration.install` em vez disso. |
| `RegistrationFailed(Int)` | A instalação/restauração do observador de kernel ou de `sigaction` falhou, ou a disposição já está reservada exclusivamente. |
| `RaiseFailed(Signal, Int)` | `kill(2)` falhou com o código `errno` do SO transportado. |
| `Unsupported(Signal)` | A operação não possui backend na plataforma alvo (por exemplo, Windows). |

---

## Guardas RAII de shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Para utilitários de CLI e scripts, `core.shell.signal` (Ring 5) adiciona guardas RAII rastreados por geração sobre `core.sys.signal`:

| Item | Assinatura | Comportamento |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Mantém uma geração de registro de sinal; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` e `Drop`. Liberar o guarda atual restaura a disposição anterior do SO; liberar um guarda substituído deixa o manipulador mais novo ativo. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala um manipulador de processo sem captura (alias para `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Instala um manipulador para `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Instala um manipulador para `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Instala `handler` para `Signal.Int`, `Signal.Term` e `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Instala `handler` via `SignalGuard` pela duração de `body()` e então libera o guarda (entra em pânico se a instalação falhar). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` especializado para `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body()` e restaura `SIG_DFL` depois. |

---

## Limitações atuais e status {#current-limitations-and-status}

:::warning{title="Manipuladores com captura em Linux AArch64 freestanding"}
Um binário nativo freestanding para Linux AArch64 que instala um manipulador `SignalRegistration` com captura falha atualmente em tempo de ligação porque seus caminhos de alocação de closure e exceção referenciam símbolos de memória, E/S e armazenamento local de thread POSIX. Manipuladores sem captura e compilações hosted não são afetados.
:::

- **Cobertura no Windows:** `Signal.to_raw` e `Signal.from_raw` mapeiam `Int`, `Term` e `Abort` no Windows, mas `core.signal` e as APIs de callback/disposição em `core.sys.signal` possuem backends apenas no Linux e no macOS (`SignalError.Unsupported` em outros alvos).
- **Posse exclusiva de disposição:** Apenas um observador de kernel (o registro global de `core.signal`, `on_signal` ou um `SignalRegistration`) pode reservar a disposição do SO de um determinado sinal por vez.

| Módulo | Status | Suíte de testes |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Veja também {#see-also}

- **[`core.sys`](/pt-br/docs/stdlib/sys)** — camadas de syscall de plataforma, `OSError` e internos de `SignalWatch`.
- **[`core.async`](/pt-br/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` e temporizadores.
- **[`core.shell`](/pt-br/docs/stdlib/shell)** — auxiliares de scripting e `core.shell.signal`.
- **[`core.sync`](/pt-br/docs/stdlib/sync)** — primitivas atômicas que respaldam `SignalFlag` e `DeliveryEpoch`.
- **[`core.runtime`](/pt-br/docs/stdlib/runtime)** — pool de workers que conduz callbacks automáticos de sinais.
