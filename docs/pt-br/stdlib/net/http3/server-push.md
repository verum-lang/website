---
sidebar_position: 5
title: "Server push do HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Rastreamento de orçamento de PushEmitter, emissão de PUSH_PROMISE, enquadramento de fluxo de push, MAX_PUSH_ID e CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation e os codecs de quadros de push em core.net.h3.{push, frame} possuem cobertura parcial de conformidade no interpretador em core-tests/net/h3/push e core-tests/net/h3/frame; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/pt-br/docs/stdlib/net/http3/server-push"
---

# Server push do HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

O server push do HTTP/3 é estritamente opt-in: um cliente anuncia um
orçamento de push via `MAX_PUSH_ID`, o servidor reserva e anuncia um push via
`PUSH_PROMISE` em um fluxo de requisição existente, e o servidor entrega a
resposta enviada por push em um fluxo de push unidirecional dedicado (`0x01`).

## Início rápido {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK indexado :method GET

    // Antes de uma concessão MAX_PUSH_ID do cliente, as reservas falham com BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Concede os IDs de push inclusivos 0..=1, reserva o ID 0 e codifica seu quadro PUSH_PROMISE.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Rastreia CANCEL_PUSH e tetos GOAWAY do cliente.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Ciclo de vida {#lifecycle}

```text
Cliente                   Servidor
-------                   --------
MAX_PUSH_ID(n) --------->                           // eleva orçamento inclusivo
                        <----- PUSH_PROMISE(id, H)  // anunciado no fluxo de requisição
                        <----- uni-fluxo push (id)  // tipo 0x01 + push_id + HEADERS + DATA
[opcionalmente]
CANCEL_PUSH(id) -------->                           // rejeita push pendente
                        <----- CANCEL_PUSH(id)      // servidor retrata o push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (reexportado por `core.net.h3`) fornece `PushEmitter`,
`PushReservation`, `PushError` e `PUSH_STREAM_TYPE` (`0x01_u8`).

### Resumo da API {#api-summary}

| Símbolo | Assinatura / Papel | Comportamento |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Byte de prefixo de fluxo de push unidirecional (RFC 9114 §6.2.2; `Byte` é um alias para `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Cria um emissor sem orçamento de push até que `grant(...)` seja chamado. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Eleva o teto inclusivo `MAX_PUSH_ID` (nunca reduz uma concessão existente). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Aloca o próximo ID de push dentro do orçamento ou retorna `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Rastreia quadros `CANCEL_PUSH` antes de abrir fluxos de push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Limita reservas futuras ao limite de ID de push do `GOAWAY` do par. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Lê o ID de push reservado ou converte em `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` começa sem concessão do cliente; chamar `reserve(headers)` antes de uma concessão retorna `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` define um teto inclusivo (`grant(0_u64)` permite o ID de push `0`). Concessões menores ou duplicadas preservam o maior limite recebido.
- `reserve(encoded_headers)` retorna `Result<PushReservation, PushError>`, expondo `id(&self) -> UInt64` e `into_frame(self) -> H3Frame` (produzindo `H3Frame.PushPromiseFrame`; consulte [Início rápido](#quick-start)).
- Registre cancelamentos do cliente com `mark_cancelled(push_id)` e teste com `is_cancelled(push_id)` antes de abrir um fluxo de push.
- Registre limites `GOAWAY` do cliente com `mark_client_goneaway(max_push_id)` para que reservas subsequentes em `max_push_id` ou acima dele retornem `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` está disponível para imposição de cancelamento na camada de integração.
- `PushEmitter` rastreia orçamentos de push, cancelamentos e tetos `GOAWAY` localmente; `H3Connection.on_control_frame` atualmente aceita `MAX_PUSH_ID` e `CANCEL_PUSH` como no-ops sem atualizar o estado de push, portanto conectar `PushEmitter` e abrir/gravar fluxos unidirecionais de push de ponta a ponta é tratado pela camada de integração do servidor.

## Enquadramento na rede {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // cabeçalhos de requisição simulada codificados em QPACK
}
```

### Fluxo unidirecional de push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // corresponde a PUSH_PROMISE
[quadro HEADERS]                  // status + cabeçalhos da resposta enviada por push
[quadro DATA * N]                 // corpo da resposta enviada por push
[HEADERS finais opcionais]
```

`core.net.h3.frame` fornece `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` e
`decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) e `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: enviado pelo cliente em seu fluxo de controle para permitir IDs de push até `id` inclusive. Omitir `MAX_PUSH_ID` mantém o server push desabilitado.
- **`H3Frame.CancelPushFrame(push_id)`**: enviado por qualquer uma das partes para cancelar um push pendente. Se o servidor já tiver aberto o fluxo de push, ele reinicia esse fluxo com `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Veja também {#see-also}

- [Visão geral de `core.net.h3`](/pt-br/docs/stdlib/net/http3/) — mapa de módulos e status de conformidade.
- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — tipos de fluxo de controle e fluxo unidirecional.
- [QPACK](/pt-br/docs/stdlib/net/http3/qpack) — codificação de cabeçalhos de requisição simulada para `PUSH_PROMISE`.
