---
sidebar_position: 12
title: CBGR
description: "Documentação do Verum: CBGR."
locale: "pt-br"
canonicalId: "language/cbgr"
canonicalSha256: "ddaa91b5cbf15823"
slug: "/pt-br/docs/language/cbgr"
---

# CBGR — Referências Geracionais Baseadas em Capacidades {#cbgr-capability-based-generational-references}

**CBGR** é o mecanismo padrão de segurança de memória do Verum para referências `&T`.
Ele detecta *use-after-free* e *double-free* em tempo de execução com cerca de **15
nanossegundos** de sobrecarga por desreferenciação — mais rápido que um `malloc`,
mais lento que um acesso a registrador.

Esta página explica a ideia. Para detalhes das estruturas de dados, veja
**[Aspectos internos do CBGR](/pt-br/docs/architecture/cbgr-internals)**.

## O problema {#the-problem}

O gerenciamento manual de memória falha quando você desreferencia um ponteiro após
seu objeto ter sido liberado. A coleta de lixo resolve isso recusando-se
a liberar até que ninguém mais possa alcançar o objeto; o custo são picos de latência
e perda de controle.

Verum quer o controle _e_ a segurança. O CBGR é o compromisso.

## A ideia em um parágrafo {#the-idea-in-one-paragraph}

Cada alocação no heap carrega um pequeno **cabeçalho** com um **contador
de geração**. Cada referência inclui uma cópia da geração em relação à qual foi
emitida. Ao desreferenciar, o runtime compara os dois valores. Se
coincidirem, o objeto ainda é aquele para o qual você obteve uma referência, e
o acesso prossegue. Se diferirem, o objeto foi liberado (ou
revogado) e o acesso é rejeitado.

## Como é uma referência {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 bytes:**

| Deslocamento | Tamanho | Campo           | Finalidade                                    |
|-------------:|--------:|-----------------|-----------------------------------------------|
|            0 | 8 B     | `pointer`       | endereço do objeto                            |
|            8 | 4 B     | `generation`    | contador contra o qual foi emitida            |
|           12 | 4 B     | `epoch / caps`  | época de escopo + vetor de bits de capacidade |

Para tipos sem tamanho fixo (*unsized*), fatias (*slices*), objetos de protocolo e
referências interiores, o runtime usa `FatRef<T>` — 32 bytes no total. Ela empilha
três campos sobre uma `ThinRef`: uma palavra de metadados de 8 bytes (comprimento
para fatias, ponteiro de *vtable* para `dyn`), um deslocamento de 4 bytes (para
referências interiores) e um campo reservado de 4 bytes para alinhamento e uso futuro.

## Como é um cabeçalho {#what-a-header-looks-like}

**`AllocationHeader` — 32 bytes, `@repr(C, align(32))`, posicionado imediatamente antes da carga útil do objeto (`core/mem/header.vr`):**

| Deslocamento | Tipo | Campo | Finalidade |
|-------:|------|-------|---------|
| 0 | `UInt32` | `size` | tamanho da carga útil em bytes (excluindo o cabeçalho) |
| 4 | `UInt16` | `alignment` | alinhamento solicitado pelo usuário (validado ≤ 4096) |
| 6 | `UInt16` | `base_offset` | endereço do cabeçalho − base de malloc (folga inicial de alinhamento) |
| 8 | `UInt32` | `generation` | contador de geração atual (atômico; incrementado na liberação/revogação) |
| 12 | `UInt32` | `epoch_and_caps` | palavra atômica compactada: `UInt16` época (deslocamento 12, 16 bits inferiores) + `UInt16` capacidades (deslocamento 14, 16 bits superiores) |
| 16 | `UInt32` | `type_id` | identificador de tipo em tempo de execução |
| 20 | `UInt32` | `flags` | flags de estado de alocação |
| 24 | `UInt32` | `ref_count` | contador de referências atômico (inicia em 1) |
| 28 | `UInt32` | `total` | extensão total de malloc (folga inicial + cabeçalho de 32 bytes + tamanho do usuário) |

`generation` (`UInt32` no deslocamento 8) e `epoch_and_caps` (`UInt32` no
deslocamento 12) ficam adjacentes em um limite de 8 bytes para caberem em uma única
carga atômica `Acquire` de 64 bits no caminho crítico; liberar ou revogar um
objeto os atualiza com ordenação `Release`/`AcqRel`. Veja
**[arquitetura → aspectos internos do CBGR](/pt-br/docs/architecture/cbgr-internals#allocationheader)**
para o layout exato de bits.

## A verificação {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Três cargas, uma comparação, um desvio condicional — mantendo a validação de Nível 0
bem dentro do orçamento de projeto `< 15 ns` do Verum (modelo de
referência em três níveis). O mecanismo em si é descrito em
[Arquitetura → Aspectos internos do CBGR](/pt-br/docs/architecture/cbgr-internals).

Em AOT nativo de Nível 1, a validação em tempo de execução (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) e a
revogação (`verum_cbgr_invalidate`) verificam a pertinência a uma alocação ativa sob
a trava de *bucket* do registro de alocações antes de ler os campos de geração, época ou
capacidade. Isso evita falhas em alocações não mapeadas ou liberadas
(incluindo páginas grandes não mapeadas pelo sistema operacional) e elimina condições de corrida
TOCTOU de aposentadoria concorrente sem mascaramento de sinais nem leituras de cabeçalho não verificadas após a validação.

A desreferenciação verificada por meio de `ThinRef<T>.try_deref` ou `deref_thin` retorna um
`ThinRefGuard<T>` `affine` com escopo (`Deref<Target = T>`, `as_ref`, `as_ptr`,
`release` e `Drop`). Após rejeitar ponteiros nulos e ausência de capacidade de
leitura, ele publica um ponteiro de perigo (*hazard pointer*) com ordenação `SeqCst` antes de
executar a validação completa de geração e época em todo nível de execução, incluindo
AOT (sem atalho apenas de nulidade), e retém o slot de perigo em todas as leituras
até ser descartado, vinculando estaticamente empréstimos derivados ao escopo do guarda.
`Heap<T>.drop` e `cbgr_dealloc` revogam a geração imediatamente enquanto
adiam a destruição da carga útil e a desalocação física até que guardas de perigo
ativos sejam liberados, recuperando a memória de forma determinística quando o último guarda protetor
é descartado.

## Por que não apenas verificar limites? {#why-not-just-bounds-check}

A verificação de limites impede indexação fora do intervalo; ela nada faz contra
ponteiros obsoletos após a liberação. Inversamente, o CBGR impede acesso por
ponteiros obsoletos, mas não verifica limites de índices por si só. Eles são
mecanismos de segurança ortogonais — e Verum usa ambos.

## Estouro de geração {#generation-wraparound}

Gerações têm 32 bits. A uma alocação por objeto por nanossegundo,
o estouro leva ~4,3 segundos. Para impedir o reuso de uma geração enquanto
referências antigas ainda apontam para ela, o alocador usa **épocas**: um
contador de época local por thread avança periodicamente, e referências são
invalidadas através de fronteiras de época. Isso é tratado automaticamente pelo
runtime.

## Bits de capacidade {#capability-bits}

A palavra `epoch / caps` de uma referência é particionada entre a
identidade de época e **oito bits de capacidade**, extraídos de um conjunto fixo
com **atenuação monotônica** (capacidades só podem ser removidas conforme
a referência é repassada):

| Bit | Nome | Significado |
|-----|------|-------------|
| 0 | `READ`       | leituras permitidas (definido para toda referência ativa) |
| 1 | `WRITE`      | escritas permitidas |
| 2 | `EXECUTE`    | o alvo é invocável |
| 3 | `DELEGATE`   | pode ser entregue a outro contexto |
| 4 | `REVOKE`     | o detentor pode revogar cópias pendentes |
| 5 | `BORROWED`   | isto é um empréstimo, não um proprietário |
| 6 | `MUTABLE`    | semântica de `&mut` (acesso exclusivo) |
| 7 | `NO_ESCAPE`  | dica de otimização — não pode escapar |

É assim que `Database with [Read]` se torna um valor em tempo de execução — a
referência `Database` tem `Write` zerado, e uma chamada a
`Database.write(...)` falha em uma verificação de capacidade que custa um AND mais
um desvio (~1 ns).

Em tempo de compilação, a subtipagem de capacidades impõe atenuação monotônica em
apenas uma direção:

    um valor [ReadWrite] onde [Read] é exigido    aceito
    um valor [Read] onde [ReadWrite] é exigido    error<E411>

`ReadWrite` concede `Read` e `Write`, e `Admin` concede tudo, portanto
entregar uma capacidade não requer cerimônia — passe o valor. Adquirir
uma capacidade é recusado: "uma capacidade pode ser cedida, nunca adquirida".

Nos locais de chamada, a atenuação acontece diretamente a partir do conjunto de capacidades
declarado do parâmetro. Referências também podem ser atenuadas explicitamente com
`r.attenuate(Capability.ReadOnly)` ou `r.attenuate(Capability.ReadWrite)`,
o que codifica uma máscara de bits de capacidade CBGR autoritativa (`READ` ou
`READ | WRITE`) e impõe não ampliação monotônica tanto no Nível 0
(interpretador VBC — Verum Bytecode) quanto no Nível 1 (AOT nativo) para `ThinRef`, `FatRef`,
slots projetados e empréstimos de campos expostos. Atenuar uma referência somente leitura ou
já atenuada com `Capability.ReadWrite` nunca recupera
permissão de escrita, e capacidades sem suporte ou máscaras de capacidade forjadas na
codificação de transmissão são rejeitadas explicitamente durante a geração de código,
decodificação de bytecode, despacho no Nível 0 e redução no Nível 1. Concessões locais de
empréstimo somente leitura também são impostas nativamente em armazenamentos brutos de largura fixa
(`store_byte`, `store_i32`, `store_i64` e `*ptr = value` bruto), de modo que um ponteiro derivado
de um empréstimo imutável não possa contornar a proteção somente leitura.

## Quando a verificação é elidida {#when-the-check-is-elided}

O compilador emite a verificação CBGR completa (visando `< 15 ns`) para
`&T`. Ele não emite **nada** para `&checked T` — a análise de escape
(uma das onze análises em tempo de compilação em `verum_cbgr`) provou
que a verificação é desnecessária. A prova é testemunhada nos artefatos de compilação;
você pode inspecionar quais referências foram promovidas com:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Ou gerar o despejo completo do conjunto de análises com `verum analyze --all`. Em
código idiomático, a taxa típica de promoção é de 60–95 %.

## Execução em níveis {#tiered-execution}

No interpretador VBC, as verificações CBGR executam em software. No backend LLVM AOT,
elas são reduzidas a instruções nativas e frequentemente
colapsadas pelo otimizador do LLVM quando adjacentes entre si ou dentro
de laços estreitos. Em kernels de GPU, o CBGR é desabilitado por construção (kernels
operam em uma arena de memória separada com acessos verificados estaticamente).

## Números de desempenho {#performance-numbers}

Perfil de custo representativo em hardware moderno de 64 bits (compilação *release* com LTO):

| Operação | Ciclos | Nanossegundos |
|----------|--------|---------------|
| Desreferenciação de ponteiro não verificada | 2 | 0,5 |
| Desreferenciação de `&checked T` | 2 | 0,5 |
| Verificação CBGR + desreferenciação de `&T` | 55 | 13,8 |
| Verificação de `&T` + falha de cache no cabeçalho | 220 | 55 |
| Liberação + incremento de geração | 80 | 20 |

A linha "falha de cache" é o pior caso — o cabeçalho é projetado para compartilhar
uma linha de cache com o objeto, portanto em padrões típicos de acesso ele
já está aquecido.

## Modelo mental {#mental-model}

Pense no CBGR como **trocar uma pequena sobrecarga de fator constante em cada
desreferenciação de referência pela eliminação completa de uma classe inteira
de CVEs**. A alguns nanossegundos por verificação essa sobrecarga é invisível na
maioria do código. Para laços quentes, a análise de escape elide a verificação. Para código onde ela não consegue elidir,
você pode ser explícito sobre querer `&checked T` e deixar o compilador indicar o que
precisa ser refatorado.

## Veja também {#see-also}

- **[Referências](/pt-br/docs/language/references)** — os três níveis na perspectiva
  do usuário.
- **[Aspectos internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** — o
  runtime, o algoritmo de análise de escape e detalhes de implementação.
- **[Ferramentas → analyze](/pt-br/docs/tooling/cli)** — executando o relatório de
  promoção do CBGR.
