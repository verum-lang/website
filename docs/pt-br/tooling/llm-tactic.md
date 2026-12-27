---
sidebar_position: 17
title: Protocolo de táticas de LLM
description: "Documentação do Verum: Protocolo de táticas de LLM."
locale: "pt-br"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/pt-br/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Propositor de provas por LLM com falha segura (fail-closed) no estilo LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum é o primeiro assistente de provas em que a assistência de LLM tem
correção garantida *por construção*. Um LLM pode propor sequências de
táticas para qualquer objetivo, mas a proposta é **sempre reverificada
pelo núcleo** antes de ser confirmada. Se o núcleo rejeitar qualquer
passo, a proposta é descartada e a trilha de auditoria registra a
rejeição.

O LLM nunca contorna o núcleo. Esse é o princípio LCF, generalizado:
todo termo é verificado pelo núcleo independentemente de quem ou do que o
propôs.

## Início rápido {#quick-start}

Um objetivo aritmético verificado cuja transcrição de prova pode ser proposta, auditada e reproduzida por meio de `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Modelo mental {#mental-model}

O protocolo tem quatro partes:

1. **Resumo do objetivo** — uma projeção tipada do estado de prova em
   foco (nome do teorema + proposição + hipóteses + lemas em escopo +
   histórico recente de táticas + axiomas de framework em escopo).
2. **Adaptador de LLM** — propõe uma sequência de táticas para o
   objetivo. Retorna o ID do modelo + um hash do prompt + um hash da
   resposta gerada (completion) + a sequência de táticas analisada.
3. **Verificador do núcleo** — reverifica cada passo proposto em relação
   ao objetivo. Fail-closed: qualquer passo cuja correção o verificador
   não consiga *provar* é rejeitado.
4. **Trilha de auditoria** — registro de eventos apenas de anexação
   (append-only) indexado por ID do modelo + hash do prompt + hash da
   resposta, para que toda prova seja reproduzível a partir do registro.

`verum llm-tactic propose` orquestra uma rodada do protocolo de ponta a
ponta.

## Referência dos subcomandos {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Executa uma rodada: solicita uma sequência de táticas ao adaptador
configurado; reverifica cada passo pelo portão do núcleo; emite o
veredito. Passar `--hint <TEXT>` executa o adaptador `echo` (rotulado
com `--model`, cujo padrão é `mock`); omitir `--hint` executa o
adaptador `mock` com sua sequência padrão (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Uma proposta inválida:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(A rejeição pelo núcleo produz código de saída diferente de zero; a CI
captura isso automaticamente.)

### `audit-trail` {#audit-trail}

Lê todos os eventos registrados do disco:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Todo evento carrega **`model_id` + `prompt_hash` + `completion_hash`**
para que a prova seja reproduzível: reexecutar o adaptador com o mesmo
prompt deve produzir a mesma resposta, que o núcleo reverifica de forma
idêntica.

### `models` {#models}

Lista os adaptadores disponíveis:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Os quatro tipos de evento {#the-four-event-kinds}

Cada rodada do protocolo produz de 1 a 2 eventos de auditoria:

| Evento | Quando |
|---|---|
| `LlmInvoked` | O adaptador foi consultado e retornou uma proposta (independentemente do resultado no núcleo). |
| `KernelAccepted` | O núcleo reverificou todos os passos com sucesso. |
| `KernelRejected` | O núcleo rejeitou pelo menos um passo (carrega `failed_step_index` + `reason`). |
| `ProtocolError` | O próprio adaptador falhou (transporte / configuração / recusa). |

Rodadas bem-sucedidas emitem `LlmInvoked` + `KernelAccepted`. Rodadas
rejeitadas emitem `LlmInvoked` + `KernelRejected`. Falhas de adaptador
emitem apenas `ProtocolError`.

## Contrato de validação — `verum llm-tactic propose` {#validation-contract}

| Regra | Erro |
|---|---|
| `--theorem` vazio | `--theorem must be non-empty` |
| `--goal` vazio | `--goal must be non-empty` |
| `--format` diferente de `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformado (sem `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` com nome ou assinatura vazios | `--lemma name + signature must be non-empty` |
| `--hyp` malformado (sem `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` com nome ou tipo vazios | `--hyp name + type must be non-empty` |
| Núcleo rejeitou a proposta | saída diferente de zero, `kernel rejected the LLM proposal` |

## Persistência {#persistence}

Por padrão, a trilha de auditoria permanece em memória durante a execução
de uma chamada `propose`. Passe `--persist` para gravar os eventos em
disco:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Sem `--audit`, o caminho padrão é `target/.verum_cache/llm-proofs.jsonl`
(relativo ao diretório do manifesto do projeto).

## O contrato fail-closed {#the-fail-closed-contract}

O invariante definidor do protocolo: **o veredito do núcleo tem
autoridade absoluta**. Não importa o que o LLM proponha, não importa o
que diga a trilha de auditoria, a única maneira de confirmar uma
sequência de táticas no corpo da sua prova é o núcleo aceitar todos os
passos.

Isso significa que:

- Um LLM com defeito (alucinando táticas que não existem) sempre produz
  eventos `KernelRejected`. O corpo da prova permanece inalterado.
- Um adaptador malicioso (tentando injetar `apply axiom_of_choice` para
  provar `False`) não consegue ter sucesso a menos que
  `axiom_of_choice` já seja uma citação de framework legítima em escopo
  — caso em que o usuário é responsável por essa confiança.
- Uma falha de rede (LLM na nuvem inacessível) produz um evento
  `ProtocolError`. O corpo da prova permanece inalterado; o usuário pode
  tentar novamente ou trocar de adaptador.

Em todos os modos de falha, **o núcleo é a fonte da verdade**.

### Fronteira de verificação {#checking-boundary}

Na CLI, `verum llm-tactic propose` executa `PatternKernelChecker` de
`verum_verification::llm_tactic`, que valida o cabeçalho de tática de
cada passo contra o elenco canônico de táticas e verifica que todo alvo
de `apply NAME` aparece na lista `--lemma` fornecida. Consumidores de
biblioteca e compilador que detêm um `verum_kernel::AxiomRegistry` ativo
podem usar `KernelInferChecker` para exigir resolução de `apply NAME`
atestada pelo núcleo em axiomas e definições registrados; o descarregamento
semântico completo de provas ocorre por meio de `verum verify` e
`verum elaborate-proof`.

## Local vs. nuvem {#local-vs-cloud}

Atualmente, a CLI inclui dois adaptadores de referência (`mock` para
execuções de teste determinísticas e `echo` para sequências fornecidas
manualmente via `--hint`). Adaptadores locais no dispositivo ou remotos
via HTTP integram-se por meio da mesma interface Rust
`verum_verification::llm_tactic::LlmTacticAdapter` e passam pela mesma
reverificação `KernelGate` e pelo mesmo registro `AuditTrail` em JSONL
(`model_id`, `prompt_hash` e `completion_hash`).

## Uso em CI {#ci-usage}

Fixe a contagem de eventos da trilha de auditoria para um corpus de
testes de regressão de modo que qualquer regressão futura nas propostas
apareça imediatamente:

```bash
# Após registrar propostas com `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

A trilha de auditoria também é a linha de base para **auditoria do
histórico de provas**: um revisor pode executar
`verum llm-tactic audit-trail` para ver exatamente quais passos foram
propostos por qual modelo, permitindo decisões de confiança informadas
sobre provas assistidas por LLM no corpus.

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — a
  superfície de combinadores que toda tática proposta deve respeitar.
- **[Rascunho de provas](/pt-br/docs/tooling/proof-drafting)** — caminho
  de sugestão ranqueada sem LLM; útil para painéis de hover da IDE onde
  você não quer um modelo no ciclo.
- **[Reparo de provas](/pt-br/docs/tooling/proof-repair)** — quando o
  núcleo rejeitar, peça ao motor de reparo correções estruturadas
  ranqueadas.
- **[Verificação → contraexemplos](/pt-br/docs/verification/counterexamples)**
  — quando o SMT retorna SAT em um passo rejeitado pelo núcleo, o modelo
  é o detalhe da falha.
