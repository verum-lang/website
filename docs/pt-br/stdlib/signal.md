---
title: "signal"
description: "Inscreva-se em sinais de processo no Linux e no macOS"
status: partial
locale: "pt-br"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/pt-br/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

No Linux e no macOS, use `core.signal` para aguardar um sinal de processo ou para manter uma inscrição aberta ao longo de várias entregas. Os nomes de sinais vêm de `core.sys.signal.Signal`.

## Aguardar um sinal {#wait-for-one-signal}

| Função | Resultado bem-sucedido |
| --- | --- |
| `ctrl_c()` | `()` após `Signal.Int` |
| `terminate()` | `()` após `Signal.Term` |
| `hup()` | `()` após `Signal.Hup` |
| `shutdown_signals()` | O primeiro `Signal.Int`, `Signal.Term` ou `Signal.Hup` observado |
| `wait_for(signals)` | Um sinal da fatia (slice) fornecida |

Cada função é assíncrona e retorna um `Result` com tipo de erro `SignalStreamError` (`Result<(), SignalStreamError>` para `ctrl_c`, `terminate` e `hup`; `Result<Signal, SignalStreamError>` para `shutdown_signals` e `wait_for`). `wait_for` retorna `SignalStreamError.EmptySubscription` para uma fatia vazia.

## Manter uma inscrição aberta {#keep-a-subscription-open}

`signal_stream(signals)` registra os sinais solicitados e retorna `Result<SignalStream, SignalStreamError>`. Uma aplicação de terminal pode se inscrever em alterações de tamanho de janela uma única vez e manter o stream junto às suas demais entradas.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` retorna `Result.Ok(Maybe.Some(signal))` para uma notificação pendente ou `Result.Ok(Maybe.None)` quando não houver nenhuma. Ele adquire o bloqueio do registro e retorna sem aguardar uma entrega.
- `stream.next().await` retorna `Maybe.Some(Result.Ok(signal))` na entrega e `Maybe.Some(Result.Err(error))` em uma falha de sondagem. Um stream vazio retorna `Maybe.None` imediatamente. Um stream ativo sonda novamente após uma pausa assíncrona de 20 ms quando nada está pendente.
- `SignalStream` implementa `AsyncIterator` com tipo de item `Result<Signal, SignalStreamError>`.

Cada inscrição começa no estado de entrega atual. Duas inscrições sobrepostas podem ambas observar uma entrega posterior, e a sondagem de uma mantém a notificação da outra disponível. Repetir um sinal na entrada cria uma única inscrição para esse sinal. Múltiplas entregas podem coalescer em uma única notificação.

## Registro e erros {#registration-and-errors}

O processo retém cada observador de kernel durante todo o seu tempo de vida, inclusive após o descarte de streams individuais. Coordene quaisquer alterações diretas na disposição do mesmo sinal com esse proprietário. Se o registro de um conjunto falhar na metade, os registros que já obtiveram sucesso permanecem sob posse do processo.

`SignalStreamError.Uncatchable(signal)` identifica `Signal.Kill` ou `Signal.Stop`. `SignalStreamError.OperatingSystem(signal, error)` preserva um erro de plataforma ao registrar ou sondar o observador. `SignalStreamError.Poisoned` relata um bloqueio de registro envenenado. `SignalStreamError.SequenceExhausted(signal)` relata o esgotamento da sequência de notificações para esse sinal.

## Callbacks automáticos {#automatic-callbacks}

No macOS e no Linux, `core.sys.signal.on_signal(signal, handler)` registra uma
`fn()` síncrona sem capturas. Um worker de runtime recebe notificações do sistema
operacional e invoca o callback atual. O processo pode receber várias
instâncias de um sinal antes que o worker execute. O callback executa uma vez para esse
lote. Um registro subsequente substitui o callback para entregas futuras.

`raise_signal` pode retornar antes que o worker invoque o callback. Um chamador que
precisa observar a conclusão pode aguardar um contador atômico ou uma
`core.sys.signal.SignalFlag` (`set()`, `clear()`, `take()`, `is_set()`) atualizada
pelo manipulador.

`core.shell.signal.SignalGuard.install(signal, handler)` associa o callback
a um guardião (guard). Liberar o guardião atual restaura a disposição anterior do sistema
operacional. Liberar um guardião mais antigo mantém sua substituição ativa. Um callback
que captura dados retorna `SignalError.RequiresOwnedRegistration(signal)` de
`on_signal`. Use um registro com escopo para controlar onde e quando tal callback
executa.

## Entrega de callback com escopo {#scoped-callback-delivery}

No macOS e no Linux, `core.sys.signal.SignalRegistration.install(signal, handler)`
adquire um observador e armazena uma `fn()` síncrona em um registro `affine`.
O manipulador pode capturar dados que permaneçam válidos durante o registro. Chame
`dispatch_pending()` na thread que deve executar o manipulador. Ele retorna
`Result.Ok(true)` após um callback para um lote não vazio de sinais, ou
`Result.Ok(false)` quando o observador estiver silencioso.

`registration.replace(handler)` retorna o registro com seu novo callback.
O novo callback recebe qualquer notificação pendente. `close()` (ou o descarte do
registro) restaura a disposição anterior. Um registro com escopo impede que
outros observadores e as operações brutas `ignore_signal` e `reset_signal`
alterem sua disposição.
Sem observador ativo, `ignore_signal` instala a ação de ignorar do sistema operacional
e `reset_signal` restabelece sua ação padrão. Ambos rejeitam `Signal.Kill`
e `Signal.Stop`.

Uma aplicação nativa autônoma Linux AArch64 que instala um manipulador com captura
atualmente para em tempo de vinculação. Seus caminhos de alocação e exceção
referenciam funções de memória e E/S e a API de armazenamento local de thread POSIX.
