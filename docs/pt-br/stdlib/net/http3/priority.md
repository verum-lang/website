---
sidebar_position: 4
title: "Prioridade HTTP (RFC 9218)"
description: "Valores tipados H3Priority, análise de cabeçalho estruturado Priority, quadros PRIORITY_UPDATE e ordenação no escalonador."
status: unverified
status_detail: "Análise e codificação de prioridade RFC 9218 e tipos PRIORITY_UPDATE estão implementados em core.net.h3.priority; core-tests/net/h3/priority está atualmente não verificado em INVENTORY.md."
locale: "pt-br"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "2a08472b70115273"
slug: "/pt-br/docs/stdlib/net/http3/priority"
---

# Prioridade HTTP — RFC 9218 {#http-priority-rfc-9218}

A RFC 9218 define um esquema de priorização HTTP independente de versão que
substitui a árvore de dependência depreciada do HTTP/2. `core.net.h3.priority`
fornece o parser wire, o codificador, o modelo tipado `H3Priority` e as
estruturas de dados de quadros `PRIORITY_UPDATE`.

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` é `3_u8` e `MAX_URGENCY` é `7_u8`.

- `H3Priority.default()` retorna urgência `3_u8` com entrega incremental `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` limita `urgency > 7_u8` a
  `7_u8` (`0_u8` é a maior urgência; `7_u8` é segundo plano).
- `p.urgency() -> UInt8` e `p.is_incremental() -> Bool` leem os campos privados.
- `p.beats(&other) -> Bool` define a ordem de preferência do escalonador: menor
  urgência vence; com urgência igual, não incremental (`false`) vence
  incremental (`true`).

## Cabeçalho `Priority` (§4) {#priority-header-4}

O cabeçalho wire é um dicionário de Campo Estruturado (Structured Field):

```text
priority: u=3, i
priority: u=0               // maior urgência, não incremental
priority: u=6, i=?0         // não incremental explícito
```

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header, PriorityParseError};

fn roundtrip_priority() -> Result<(), PriorityParseError> {
    let p = parse_header("u=0, i".as_bytes())?;
    assert_eq(p.urgency(), 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);
    let reparsed = parse_header(hdr_value.as_slice())?;
    assert_eq(reparsed.urgency(), 0_u8);
    Result.Ok(())
}
```

### Regras de análise (`parse_header`) {#parsing-rules-parseheader}

- Chaves `u` ou `i` omitidas assumem os padrões `urgency = 3_u8` e `incremental = false`.
- Valores de urgência de um dígito fora de `0..=7` (`u=8`, `u=9`) retornam `PriorityParseError.UrgencyOutOfRange(Int)`.
- Suporta o subconjunto compacto da RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, separadores de vírgula/espaço em branco); chaves desconhecidas ou tokens malformados retornam `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` do Weft (`extract(&req)` / `PrioritySlot.from_header_value(bytes)`) recorre a `PrioritySlot.default()` sempre que o cabeçalho estiver ausente ou falhar na análise, expondo `is_explicit()`, `into_h3_priority()` e `before(&other)`.

## Quadro `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Clientes e servidores podem repriorizar um stream ativo ou push no stream de
controle por meio dos tipos de quadros de extensão da RFC 9218 `0xF0700`
(streams de requisição) e `0xF0701` (IDs de push):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

O HTTP/3 não possui árvore de dependência RFC 7540, portanto `core.net.h3.frame`
não reserva uma constante dedicada para `SETTINGS_NO_RFC7540_PRIORITIES`
(`0x09`) do HTTP/2; qualquer entrada `0x09` fornecida pelo par passa por
`H3Settings.extras`.

## Integração com o escalonador {#scheduler-integration}

`core.net.h3.priority` modela e analisa sinais de prioridade sem realizar
reordenação da fila de envio por conta própria. `core.net.h3.server` e
`core.net.h3.client` atualmente emitem respostas na ordem de conclusão;
escalonadores e middlewares do Weft consomem `H3Priority.beats(&other)` ou
`PrioritySlot.before(&other)` explicitamente:

1. Menor urgência transmite primeiro.
2. Dentro da mesma urgência, streams não incrementais transmitem antes dos streams incrementais.
3. Empates entre urgência e indicador incremental iguais são resolvidos pela política do escalonador do chamador (por exemplo, round-robin).

## Veja também {#see-also}

- [Visão geral de `core.net.h3`](/pt-br/docs/stdlib/net/http3/) — mapa do módulo e status de conformidade.
- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — quadros de extensão do stream de controle.
- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — integração com `core.net.weft.h3_priority.PrioritySlot`.
