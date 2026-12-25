---
sidebar_position: 90
title: "ATS-V-2 — Arquitetura Orientada à Inferência"
description: "Tipagem arquitetural orientada à inferência: linhas de capacidades computadas, intenção fixada, julgamento bidirecional, fronteiras limitadas de protocolo e o contrato de verum arch query."
locale: "pt-br"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/pt-br/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Orientado à Inferência {#ats-v-2-inference-first}

O ATS-V-1, documentado ao longo desta seção, é um sistema *declarativo*:
o autor escreve `@arch_module(...)`, e o compilador audita a afirmação
declarada. A experiência com anotações declarativas mostra o modo de falha
que essa direção induz — uma camada de anotações que não é continuamente
comparada ao código real acumula falsidades confiantes (veja a nota de
atualização na
[postagem de blog sobre Arquitetura como Tipos](/pt-br/blog/architecture-as-types)).

O ATS-V-2 inverte a direção da verdade: o compilador infere primeiro os fatos
de capacidade diretamente do código e compara esses fatos inferidos com
qualquer fixação `@arch_module(...)` escrita pelo autor.

## A lei de duas camadas {#the-two-layer-law}

1. **Forma Inferida.** O compilador coleta fatos de capacidade para operações
   reconhecidas e os propaga por chamadas resolvidas, incluindo auxiliares
   mutuamente recursivos. Uma sessão de compilação pode fornecer resumos para
   módulos compilados anteriormente. Uma consulta de arquivo único lista os
   destinos de chamada montados que não pôde resolver. Um resumo de ordem
   superior pode manter uma linha aberta para um callback até que seu
   chamador forneça um argumento.
2. **Forma Fixada.** Um módulo pode restringir as capacidades exigidas com
   `requires`. A comparação identifica capacidades inferidas fora dessa
   restrição (`escalations`). Quando todas as arestas rastreadas e variáveis
   de linha são resolvidas, ela também identifica direitos declarados ausentes
   nos fatos extraídos (`dead_rights`). Um `requires` omitido não restringe
   essa superfície; `requires: []` permite explicitamente nenhuma capacidade
   exigida. `exposes` declara de forma independente a superfície oferecida e
   não concede permissão para exercer essas capacidades no corpo.

Cada fato carrega sua proveniência. Um fato `computed` vem diretamente da
análise do corpo. Um fato `cited` apoia-se em um limite declarado (por exemplo,
um `@max_shape` de protocolo ou uma anotação de FFI). Uma citação encontrada
em qualquer ponto de uma cadeia de chamadas recursiva propaga-se aos
chamadores que dependem dela. Um argumento de callback ausente mantém sua
linha aberta; para fechar um callback como puro, seu argumento real deve
fornecer uma linha vazia.

## Fronteiras limitadas {#bounded-seams}

- **Protocolos declaram `@max_shape(...)`** — o limite superior de suas
  implementações (por exemplo,
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Uma chamada por meio de um parâmetro tipado com protocolo contribui o limite
  como um fato citado e mantém o resumo do chamador fechado. O apagamento não
  lava capacidades: armazenar em um slot tipado com protocolo é julgado pelo
  mesmo limite.
- **Extern / FFI** nunca é inferido através da fronteira externa: ele carrega
  uma fixação obrigatória, registrada como `cited` sob a autoridade do autor.

## Fronteira de aplicação em nível de processo {#process-level-enforcement-boundary}

Outro objetivo de projeto para o ATS-V-2 é compilar formas de capacidade
declaradas em mecanismos de aplicação no nível do sistema operacional —
filtros de syscalls de processo derivados da Shape, combinados com verificação
estática de fluxo de valores entre domínios que rejeita, em tempo de
compilação, payloads portando direitos proibidos pelo domínio de destino.
Como os filtros de syscalls do sistema operacional apenas restringem, ampliar
direitos exige uma nova fronteira de processo em vez de mutar um filtro
existente.

**Limitação atual:** a emissão de filtros de syscalls em nível de processo e
a aplicação de fluxo de capacidades entre domínios são especificações de
projeto e ainda não são emitidas pelo compilador. A inferência estática, as
fronteiras `@max_shape` de protocolo e a comparação via `verum arch query`
constituem a superfície implementada.

## Superfície atual de consulta e inferência {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — relata a superfície de
  capacidades inferida, a fixação escrita pelo autor, a proveniência por átomo
  (`computed` ou `cited: <source>`), os resumos por função (`function`,
  `atoms`, `open_over`) e `unresolved_calls`. Na saída JSON:
  - `comparison` distingue `unpinned`, `partial`, `ground_match` e
    `ground_difference`.
  - Um resultado `partial` retém as `escalations` conhecidas e deixa
    `dead_rights` como `null` (linhas abertas ou chamadas não resolvidas
    impedem afirmar que um direito é morto).
  - `pinned` relata a restrição `requires` escrita pelo autor;
    `pinned_exposes` relata `exposes` separadamente. Em ambos os campos, `null`
    significa omitido e `[]` significa explicitamente vazio. Metadados sem
    capacidades por si só não criam uma restrição vazia.
  - Declarações `@arch_module(...)` inválidas fazem a consulta falhar.
  - Um `ground_match` compara os fatos de capacidade extraídos com a
    restrição `requires`; ele não estabelece equivalência comportamental nem
    verifica a superfície `exposes`.
- **Inferência transitiva entre módulos** na fase ATS-V do compilador
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), alimentando os
  mesmos diagnósticos `ATS-V-AP-001` (`CapabilityEscalation`) documentados ao
  longo desta seção.
- **Declarações `@max_shape` de protocolo**, coletadas por módulo na sessão do
  compilador e aplicadas nas fronteiras de chamada tipadas com protocolo.
