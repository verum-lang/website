---
sidebar_position: 4
title: Prioridade HTTP (RFC 9218)
description: Valor Priority em cabeçalho estruturado, quadros PRIORITY_UPDATE e integração com o escalonador.
locale: "pt-br"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/pt-br/docs/stdlib/net/http3/priority"
---

# Prioridade HTTP — RFC 9218 {#http-priority-rfc-9218}

A RFC 9218 define um esquema de prioridade pequeno e independente de versão que
substitui a árvore de dependência de streams do HTTP/2. O mesmo esquema se aplica
ao HTTP/2 (RFC 9113 §5.3.2) e ao HTTP/3 (`core.net.h3.priority`).

## Prioridade tipada {#typed-priority}

`DEFAULT_URGENCY` é `3_u8` e `MAX_URGENCY` é `7_u8`.
`H3Priority.default()` retorna urgência `3_u8` com entrega incremental
desabilitada (`false`). `H3Priority.new(urgency, incremental)` limita a urgência
acima de `7_u8` a `7_u8`, com `0_u8` sendo a prioridade mais alta e `7_u8` para
tráfego em segundo plano. Use `urgency()` e `is_incremental()` para ler os valores,
e `beats(&other)` para comparar duas prioridades (urgência menor vence; empates favorecem
tráfego não incremental).

## Cabeçalho Priority (§4) {#priority-header-4}

A forma na rede é um dicionário Structured Field emitido em cabeçalhos de
requisição ou resposta:

```
priority: u=3, i
priority: u=0               ← maior urgência, não incremental
priority: u=6, i=?0         ← "não incremental" explícito
```

Analisador e codificador:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // bytes do cabeçalho codificado
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Regras de análise em `core.net.h3.priority.parse_header`:

- Chaves `u` ou `i` ausentes recorrem aos padrões da RFC 9218 (`urgency = 3_u8`,
  `incremental = false`).
- Valores de urgência de um dígito fora de `0..=7` (`u=8`, `u=9`) retornam
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- O analisador implementa o subconjunto mínimo da RFC 9218 (`u=<digit>`, `i`, `i=?1`,
  `i=?0` e vírgulas separadas por espaços em branco); chaves de dicionário desconhecidas ou
  tokens malformados retornam `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` do Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) recorre a `PrioritySlot.default()`
  sempre que o cabeçalho estiver ausente ou `parse_header` falhar. Use `is_explicit()` para
  verificar se um cabeçalho analisado foi usado, `into_h3_priority()` para obter o
  `H3Priority` e `before(&other)` para comparar slots.

Consulte [`priority_rfc9218`](#references).

## Quadro PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Clientes e servidores podem atualizar a prioridade de um stream ou push
pendente a qualquer momento por meio de um quadro no stream de controle:

```
PRIORITY_UPDATE (streams de requisição) — tipo de quadro 0xF0700
PRIORITY_UPDATE (IDs de push)           — tipo de quadro 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id ou push_id
    Priority Field Value (..)       ← bytes do Structured-Header
}
```

Os tipos de quadro são inteiros de comprimento variável QUIC de 4 bytes que sinalizam um
quadro de extensão que os pares podem ignorar quando não suportado (RFC 9114 §7.2.8).

Tipos e constantes em `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // bytes brutos do valor do campo Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interação com SETTINGS {#settings-interaction}

A RFC 9218 §5.1 define `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, valor `1`) para que
pares HTTP/2 sinalizem que a árvore legada de dependência de streams da RFC 7540 está
desabilitada em favor da RFC 9218. O HTTP/3 não possui árvore de dependência de streams da RFC 7540,
portanto `core.net.h3.frame` não define uma constante dedicada para `0x09`; qualquer
entrada `0x09` anunciada pelo par é repassada em `H3Settings.extras`.

## Integração com o escalonador {#scheduler-integration}

`core.net.h3.priority` é um codec de rede e modelo de prioridade — ele não
realiza escalonamento da fila de envio por si só. A ordenação é expressa por
`H3Priority.beats(&other)` (e encapsulada para manipuladores Weft por
`PrioritySlot.before(&other)`):

```
1. Urgência menor envia primeiro.
2. Dentro da mesma urgência, não incremental envia antes de incremental.
3. Empates entre urgência e flag incremental iguais ficam a cargo do escalonador (ex.: round-robin).
```

`core.net.h3.server` e `core.net.h3.client` atualmente emitem respostas em
ordem de conclusão e não reordenam streams de saída por `H3Priority`
automaticamente; escalonadores e camadas Weft consomem `H3Priority` / `PrioritySlot`
explicitamente.

## Referências {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
