---
sidebar_position: 5
title: "Server push do HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Emissão de PUSH_PROMISE, ciclo de vida de push_id, orçamento MAX_PUSH_ID e CANCEL_PUSH."
locale: "pt-br"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/pt-br/docs/stdlib/net/http3/server-push"
---

# Server push do HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

O server push permite que uma origem envie preventivamente respostas de que o
cliente precisará antes que este as requisite. O HTTP/3 delimita o server push
explicitamente: os clientes aderem ao recurso anunciando um teto `MAX_PUSH_ID`,
o servidor anuncia um push com `PUSH_PROMISE` em um fluxo de requisição
existente e o servidor entrega a resposta enviada por push em um fluxo de push
unidirecional dedicado.

## Ciclo de vida {#lifecycle}

```
Cliente                   Servidor
───────                   ────────
MAX_PUSH_ID(n) ────────►                          ← eleva o orçamento
                        ◄──── PUSH_PROMISE(id,H)   ← anuncia no fluxo de requisição
                        ◄──── fluxo de push (id)   ← abre uni (tipo 0x01)
                              [push_id][HEADERS][DATA...]
[opcionalmente]
CANCEL_PUSH(id) ───────►                          ← rejeita push pendente
                        ◄──── CANCEL_PUSH(id)    ← servidor recusa
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (reexportado por `core.net.h3.*`) fornece `PushEmitter`,
`PushReservation`, `PushError` e `PUSH_STREAM_TYPE`.

`PushEmitter.new()` inicia sem concessão do cliente. Chamar `reserve(headers)`
antes de qualquer concessão retorna
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` permite uma única
reserva para o ID de push `0`; limites mais altos são inclusivos em relação ao
ID anunciado. Repetir uma concessão ou passar um valor inferior preserva o
maior limite já recebido.

Uma chamada bem-sucedida a `reserve(encoded_headers)` retorna um
`PushReservation`:

- `id(&self) -> UInt64` retorna o ID de push alocado.
- `into_frame(self) -> H3Frame` retorna um `H3Frame.PushPromiseFrame` contendo
  o ID de push e os cabeçalhos de requisição codificados em QPACK fornecidos a
  `reserve`.

Passe o quadro resultante para `core.net.h3.frame.encode_frame(&frame, &mut out)`
para serializar o `PUSH_PROMISE` no fluxo de requisição de origem:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexado :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Quando um cliente cancela um ID de push, registre-o com
`mark_cancelled(push_id)` e verifique `is_cancelled(push_id)` antes de abrir
ou escrever no fluxo de push. `mark_client_goneaway(max_push_id)` registra um
limiar de `GOAWAY` do cliente para que reservas subsequentes iguais ou
superiores a `max_push_id` falhem com `PushError.ClientGoneAway`. `PushError`
também define `AlreadyCancelled(UInt64)` para chamadores que impõem
verificações de cancelamento na camada de integração.

`PushEmitter` gerencia localmente o orçamento de IDs de push do lado do
servidor, o conjunto de cancelamentos e o teto de `GOAWAY`; `H3Connection`
aceita quadros `CANCEL_PUSH` e `MAX_PUSH_ID` no fluxo de controle, enquanto a
abertura e a escrita de fluxos unidirecionais de push de ponta a ponta são
conduzidas pelo chamador ou pela camada de integração do servidor.

## Quadro PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← seção de campos QPACK
}
```

Emitido no *fluxo de requisição* (não no fluxo de push). O `Push ID` identifica
qual fluxo unidirecional de push transporta a resposta. `Encoded Field Section`
é a seção de campos QPACK para os cabeçalhos de *requisição* que o servidor
está simulando.

## Corpo do fluxo unidirecional de push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← tipo de fluxo = Push Stream
[varint push_id]                ← corresponde ao PUSH_PROMISE
[HEADERS frame]                 ← status da resposta + cabeçalhos da resposta
[DATA frame × N]                ← corpo da resposta
[opcional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` define o byte de tipo de fluxo `0x01_u8`.
`core.net.h3.frame` também fornece `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` e
`decode_stream_type` para enquadrar e analisar o prefixo do fluxo unidirecional.

## Quadro MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Um cliente eleva o teto enviando `H3Frame.MaxPushIdFrame(id)` em seu fluxo de
controle. O servidor pode usar IDs de push até o máximo anunciado, inclusive.

## Quadro CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Qualquer um dos pares pode enviar `H3Frame.CancelPushFrame(push_id)`: o cliente
para rejeitar uma promessa pendente, ou o servidor para retratar uma antes de
abrir o fluxo de push. Se o servidor já tiver aberto o fluxo, ele redefine o
fluxo com `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Configuração {#configuration}

Um cliente mantém o server push desabilitado omitindo `MAX_PUSH_ID`. Um
servidor pode ignorar um erro de reserva `PushError.BudgetExhausted` ou
`PushError.ClientGoneAway` e continuar atendendo à requisição original sem
fazer push.

## Referências {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — codificadores de `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` e `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT exato em bytes de
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
