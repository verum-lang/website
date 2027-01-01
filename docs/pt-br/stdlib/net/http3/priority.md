---
sidebar_position: 4
title: "Prioridade HTTP (RFC 9218)"
description: "Valores tipados H3Priority, análise de cabeçalho estruturado Priority, quadros PRIORITY_UPDATE e ordenação no escalonador."
status: partial
status_detail: "Análise e codificação de prioridade RFC 9218 e tipos PRIORITY_UPDATE em core.net.h3.priority possuem cobertura parcial de conformidade no interpretador em core-tests/net/h3/priority; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/pt-br/docs/stdlib/net/http3/priority"
---

# Prioridade HTTP — RFC 9218 {#http-priority-rfc-9218}

A RFC 9218 define um esquema de priorização HTTP independente de versão que
substitui a árvore de dependência depreciada do HTTP/2. `core.net.h3.priority`
fornece o parser wire, o codificador, o modelo tipado `H3Priority` e as
estruturas de dados de quadros `PRIORITY_UPDATE`.

## Início rápido {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Analisa um cabeçalho Priority de Campo Estruturado e compara com o padrão da RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // A codificação canônica de rede faz ida e volta sem perdas.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Urgência fora do intervalo é limitada a MAX_URGENCY (7); PRIORITY_UPDATE embute os bytes do cabeçalho.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` é `3_u8` e `MAX_URGENCY` é `7_u8`.

- `H3Priority.default()` retorna urgência `3_u8` com entrega incremental `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` limita `urgency > 7_u8` a
  `7_u8` (`0_u8` é a maior urgência; `7_u8` é segundo plano).
- `p.urgency() -> UInt8` e `p.is_incremental() -> Bool` leem os campos privados.
- `p.beats(&other) -> Bool` define a ordem de preferência do escalonador: menor
  urgência vence; com urgência igual, não incremental (`false`) vence
  incremental (`true`).

### Resumo da API {#api-summary}

| Símbolo | Assinatura / Papel | Comportamento |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Retorna o padrão RFC 9218 com urgência `3_u8` e `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Limita urgências acima de `7_u8` (`MAX_URGENCY`) para `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Acessores somente leitura sobre os campos privados de prioridade. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Preferência estrita do escalonador (`u` menor primeiro, depois não incremental). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Analisa dicionário de Campo Estruturado RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Codifica os bytes canônicos do valor do cabeçalho `Priority` (`u=<d>`, além de `, i` quando incremental). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Constrói uma carga útil `PRIORITY_UPDATE` direcionada a um stream de requisição ou ID de push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Decodifica o `field_value` embutido de volta para `H3Priority`. |

## Cabeçalho `Priority` (§4) {#priority-header-4}

O cabeçalho wire é um dicionário de Campo Estruturado (Structured Field):

```text
priority: u=3, i
priority: u=0               // maior urgência, não incremental
priority: u=6, i=?0         // não incremental explícito
```

Use `parse_header` e `encode_header` para fazer ida e volta de valores de cabeçalho (consulte [Início rápido](#quick-start)).

### Regras de análise (`parse_header`) {#parsing-rules-parseheader}

- Chaves `u` ou `i` omitidas assumem os padrões `urgency = 3_u8` e `incremental = false`.
- Valores de urgência de um dígito fora de `0..=7` (`u=8`, `u=9`) retornam `PriorityParseError.UrgencyOutOfRange(Int)`.
- Suporta o subconjunto compacto da RFC 9218 (`u=<digit>`, `i`, `i=?1`, `i=?0`, separadores de vírgula/espaço em branco); chaves desconhecidas ou tokens malformados retornam `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` do Weft expõe a função livre `extract(&req)` ao lado de `PrioritySlot.from_header_value(bytes)`, recorrendo a `PrioritySlot.default()` sempre que o cabeçalho estiver ausente ou falhar na análise, com `is_explicit()`, `into_h3_priority()` e `before(&other)`.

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
(`0x09`) do HTTP/2; qualquer entrada `0x09` fornecida pelo par é preservada
dentro de `H3Settings` (observável via `to_entries(&self)`; o campo subjacente
`extras` é privado).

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
