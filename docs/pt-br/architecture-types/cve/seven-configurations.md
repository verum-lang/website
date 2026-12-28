---
sidebar_position: 3
title: "CVE — sete configurações"
description: "A tabela-verdade sobre os eixos C/V/E que produz exatamente os sete símbolos canônicos do CVE. Por que nenhuma outra célula mapeia para status estáveis."
slug: "/pt-br/docs/architecture-types/cve/seven-configurations"
locale: "pt-br"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — sete configurações {#cve-seven-configurations}

## Autoaplicação CVE do documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Teorema de fechamento em sete células — o
espaço de configurações de 27 células $\mathcal{M}^3$, onde
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$, colapsa
sob o mapa de migração para as configurações produtivas da §1
(seis glifos produtivos, mais o metaestado `[✗]` Retratado fora
de $\mathcal{M}^3$). Testemunha construtiva: a §9 abaixo enumera
todas as 27 células com seus alvos de migração explícitos.
Verificador: o pino cruzado
`pin_seven_configurations_closure_exhaustive` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs` reexecuta a
análise de casos em tempo de teste. Executável: a função testemunha
`seven_configurations_closure_witness(c, v, e)` em
`core/architecture/types.vr` (espelhada em
`crates/verum_kernel/src/arch.rs`) retorna o glifo produtivo
canônico para qualquer célula de entrada.

Cada um dos três eixos C / V / E assume três valores (presente /
parcial-ou-condicional / ausente), produzindo um espaço de 27
células. Dessas 27 células, apenas **sete são produtivas** na
prática — o restante é incoerente (uma afirmação verificável sem
construtor é degenerada) ou instável (uma afirmação executável
que não possui construtor é, operacionalmente, um esboço).

As sete células produtivas são as sete configurações canônicas do
CVE. Esta página apresenta a semântica da tabela-verdade, mostra
por que as células não produtivas são filtradas e fornece um
exemplo prático para cada célula produtiva.

## 1. As sete configurações produtivas {#1-the-seven-productive-configurations}

| # | C | V | E | Glifo | Status |
|---|---|---|---|---|---|
| 1 | presente | presente | presente | `[T]` | Teorema |
| 2 | presente | trivial | presente | `[D]` | Definição |
| 3 | condicional | condicional | condicional | `[C]` | Condicional |
| 4 | presente | externo | presente | `[P]` | Postulado |
| 5 | parcial | ausente | ausente | `[H]` | Hipótese |
| 6 | ausente | ausente | ausente | `[I]` | Interpretação |
| 7 | n/a | n/a | n/a | `[✗]` | Retratado |

Cada célula produtiva responde a uma *questão de engenharia*
distinta.

## 2. Célula 1 — C∧V∧E = `[T]` Teorema {#2-cell-1-c-v-e-t-theorem}

**Pergunta:** *este artefato é estruturalmente portante?*

Um `[T]` Teorema é o status mais forte possível. Todos os três
eixos são positivos: existe um construtor, existe uma verificação
e o artefato reduz-se a código executável. Artefatos da classe
Teorema podem ser citados de qualquer contexto e podem ser
extraídos para qualquer alvo.

**Exemplo prático:** uma implementação `@verify(certified)` de
reversão in-loco ou funcional de `List<T>` (como `List.reverse`
pareada com contratos `ensures` provando preservação de
comprimento e inversão da ordem dos elementos) que compila para
um binário AOT executável satisfazendo ambas as propriedades.

## 3. Célula 2 — C∧trivial(V)∧E = `[D]` Definição {#3-cell-2-c-trivial-v-e-d-definition}

**Pergunta:** *isto é uma fronteira ou um teorema?*

Uma `[D]` Definição estabelece uma fronteira por decreto. Não há
teorema a provar (o eixo V é *trivial* — o artefato é a sua
própria verificação). O construtor está presente (a própria
definição). O eixo E está presente no sentido trivial (definições
reduzem-se a si mesmas).

**Exemplo prático:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. O refinamento estabelece a fronteira; nenhum
teorema está sendo afirmado nesta camada.

A célula "trivial" no eixo V é o que distingue definições de
teoremas. O verificador de uma definição é "a definição
corresponde à sua forma declarada" — uma tautologia. O
verificador de um teorema é um procedimento de decisão não
trivial.

## 4. Célula 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Condicional {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Pergunta:** *sob quais suposições o artefato se sustenta?*

Um `[C]` Condicional é de classe `[T]` *em relação às suposições
listadas*. Fora das suposições, o artefato é indefinido. Dentro
delas, lê-se como um `[T]` Teorema.

**Exemplo prático:** `fn realpath(path: &Text) -> Result<Text,
Error>` é um artefato da classe Teorema *condicional ao fato* de
o sistema operacional hospedeiro satisfazer a semântica POSIX de
`realpath(3)`. Fora do POSIX, o artefato é indefinido.

A crônica de auditoria registra as condições literalmente, de modo
que um auditor que verifique as condições externamente possa
elevar o veredito do cog de `[C]` para `[T]` no escopo específico
daquela auditoria.

## 5. Célula 4 — C∧external(V)∧E = `[P]` Postulado {#5-cell-4-c-external-v-e-p-postulate}

**Pergunta:** *isto é provado internamente ou citado externamente?*

Um `[P]` Postulado tem os eixos C e E positivos (existe um
construtor, o artefato executa), mas o eixo V é *externo* — a
verificação é delegada a uma base externa confiável por meio de
citação.

**Exemplo prático:** a regra de núcleo de base confiável
`K-Universe-Ascent` é um `[P]` Postulado citado sob
`@framework(verum_internal_meta, "K-Universe-Ascent")`. A
verificação é *externa* no sentido de que a solidez da regra é
admitida a partir da metateoria, em vez de ser rederivada
internamente.

A distinção entre V externo e interno é real. Uma afirmação
verificada *internamente* por reprodução de certificado de prova
é `[T]`; uma afirmação verificada *externamente* por citação é
`[P]`. Os dois casos recebem tratamentos distintos na crônica de
auditoria.

## 6. Célula 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hipótese {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Pergunta:** *isto é especulação, rascunho ou produção?*

Uma `[H]` Hipótese tem apenas C *parcial* — o artefato é
*formulado*, mas não realizado. Os eixos V e E estão ausentes.
Uma Hipótese é projetada para carregar um plano de maturação
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
verificado por
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(No passo atual do compilador, `@plan(...)` ainda não é analisado em
`DiagnosticContext.has_plan_attribute`, portanto `AP-034` atualmente
dispara em todo cog `Lifecycle.Hypothesis`, independentemente de um
atributo `@plan(...)` anexado.)

**Exemplo prático:** um cog de pesquisa
`my_app.experimental.zk_proof` formula um recurso futuro de prova
de conhecimento zero, mas não possui implementação, testes nem
prova. O cog é `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` acompanhado de seu
plano de maturação (`@plan(target: "v0.5", ...)`).

## 7. Célula 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretação {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Pergunta:** *isto é algo além de prosa?*

Uma `[I]` Interpretação tem *todos os três eixos ausentes*. Trata-se
apenas de prosa descritiva — redigida, mas não realizada,
verificada ou extraída.

Interpretações `[I]` são **apenas transicionais**. Corpora maduros
contêm zero entradas `[I]`; no modo `strict: true` ou dentro de
um corpus maduro, declarar um cog `[I]` dispara
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Por que o status existe:** durante a exploração, alguns
artefatos são redigidos antes que qualquer um de C/V/E seja
realizado. Nomear o status como `[I]` em vez de "todo" ou
"rascunho" força uma transição explícita em vez de uma degradação
silenciosa.

## 8. Célula 7 — n/a = `[✗]` Retratado {#8-cell-7-n-a-retracted}

**Pergunta:** *o que foi tentado e rejeitado?*

Um `[✗]` Retratado não é uma configuração CVE; é a *negação* do
espaço de configurações. O artefato foi deliberadamente retirado
— refutado, descontinuado ou removido do escopo. O registro é
preservado como um *exemplo negativo* na crônica de auditoria.

Citar um cog `[✗]` é
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Exemplo prático:** um cog que implementa a cifra legada DES é
retratado com o motivo "primitiva fraca — descontinuada pelo
NIST SP 800-131A" e substituto `my_app.crypto.aes256_gcm`.

## 9. Teorema de fechamento — análise exaustiva de casos {#closure-theorem}

> **Teorema (Fechamento em sete células do CVE).** Seja
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ a denotação
> dos modos por eixo (`CveAxisMode.Positive`, `Partial`, `Absent`).
> O espaço de configurações $\mathcal{M}^3$ possui 27 células.
> Toda célula migra unicamente sob
> `seven_configurations_closure_witness` para um dos seis glifos
> produtivos da §1 (`[T]`, `[D]`, `[C]`, `[P]`, `[H]`, `[I]`),
> enquanto o sétimo glifo `[✗]` Retratado situa-se fora de
> $\mathcal{M}^3$ como um metaestado (retirada deliberada).

A prova é por análise exaustiva de casos sobre $\mathcal{M}^3$.
Modos de caso:
- $\checkmark$ (`Positive`) — eixo positivo (construtor presente,
  verificador presente, executável);
- $\blacklozenge$ (`Partial`) — eixo parcial (testemunha
  formulada, verificação condicional, delegação externa ou
  trivial por definição);
- $\times$ (`Absent`) — eixo ausente.

O mapa de migração é operacional: cada célula ou *coincide* com
uma célula produtiva ou *migra* para uma quando o artefato
amadurece (conforme a [regra decisória §10](#deciding-rule)).

| # | C | V | E | Glifo testemunha | Motivo |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Teorema | fechamento completo — coincide com a célula 1 da §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Condicional | E parcial eleva-se a E-condicional sob o ambiente declarado |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Condicional | prova em papel e caneta; a condição registra o extrator ausente |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (padrão; especializa-se em `[D]` ou `[P]` pelo tipo de V-parcial) | V parcial faz triagem pelo tipo de parcialidade — veja a subclassificação de V-parcial abaixo |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Condicional | ambos V e E parciais; a conjunção lê-se como fechamento condicional |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Condicional | fechamento condicional registrando estado V-parcial e E-ausente |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hipótese | código executável sem verificação — rebaixado para `[H]` com plano de maturação até ser provado |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hipótese | construtor presente, sem V, E parcial — implementação especulativa sem especificação |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hipótese | construtor sem V nem E — formulação nua que compila |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Condicional | C parcial lê-se como construção condicional (esquema tipado ou impl. de referência limitada) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Condicional | C e E parciais com V presente — fechamento condicional |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Condicional | C parcial, V presente, E ausente — prova sem execução |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Condicional | C e V parciais, E presente — protótipo executável sob suposições |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Condicional | tudo parcial — coincide com a célula 3 da §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hipótese | C+V parciais, sem E — aposta que requer um plano de maturação |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hipótese | C parcial, sem V, E presente — protótipo executável sem especificação, aposta com plano |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hipótese | C parcial, sem V, E parcial — estado de hipótese |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hipótese | apenas C parcial — coincide com a célula 5 da §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretação *(transicional)* | V e E sem C é uma checagem em tempo de execução sem testemunha construtiva; deve adicionar testemunha-C ou ser removido |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transicional)* | igual à célula 19 com E mais fraco — deve amadurecer ou ser removido |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transicional)* | V sozinho é operacionalmente vazio; transicional |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transicional)* | E sem C é um artefato caixa-preta; deve amadurecer para `[H]` (com plano-C) ou ser removido |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transicional)* | V e E parciais sem C — apenas descritivo |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transicional)* | apenas V parcial — descritivo |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transicional)* | código executável sem especificação nem testemunha — deve amadurecer para `[H]` com um plano de maturação (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transicional)* | apenas E parcial — descritivo |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretação | célula vazia — coincide com a célula 6 da §1 |
| $\bot$ | n/a | n/a | n/a | `[✗]` Retratado | metaestado fora de $\mathcal{M}^3$: retirada deliberada; registro preservado como exemplo negativo |

**Subclassificação de V-parcial (usada na célula 4):**

| Modo V-parcial | Migra para |
|---|---|
| `trivial` (definição por decreto) | `[D]` Definição (célula 2 da §1) |
| `external` (delegado a uma citação confiável) | `[P]` Postulado (célula 4 da §1) |
| `conditional` (sob suposições declaradas) | `[C]` Condicional (célula 3 da §1) |

**Fechamento (fim da prova).** Toda célula de $\mathcal{M}^3$ recebeu
um alvo de migração produtivo único. Os representantes diretos em
$\mathcal{M}^3$ são as células 1 (`[T]`), 4 (`[D]` / `[P]` / `[C]`
dependendo do tipo de V-parcial), 14 (`[C]`), 18 (`[H]`) e 27
(`[I]`); todas as outras células são *transicionais* e a regra
decisória (§10) conduz cada uma delas ou a uma célula produtiva
(via Ação A — recomposição, ou Ação B — rebaixamento) ou à
retirada/remoção (Ação C). Junto com o metaestado `[✗]` Retratado,
as sete configurações da §1 são os **atratores estáveis** de todo
o espaço de configurações. ∎

A testemunha de fechamento do lado Verum é
`seven_configurations_closure_witness(c, v, e)` em
`core/architecture/types.vr` (retorna o glifo produtivo mais
geral — `[C]` para V-parcial — para qualquer célula de entrada),
espelhada em
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
e fixada por teste em `pin_seven_configurations_closure_exhaustive`
em `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. A regra decisória — três ações {#deciding-rule}

Quando o fechamento CVE é **violado em relação ao propósito
declarado do artefato** (consulte
[término da auditoria](./overview.md#purpose-disclosure)), a
auditoria aplica uma de três ações decisórias. Se o propósito
declarado for satisfeito e não houver defeito em relação a ele,
nenhuma ação é aplicada — o artefato é preservado como está e a
auditoria se encerra (a
[quarta resolução](./overview.md#purpose-disclosure): preservação
sem alteração).

### Ação A — Recomposição do componente ausente {#action-a-replenishment-of-the-missing-component}

Se o componente ausente puder ser construído em tempo razoável,
ele é construído.

- **Exemplo em matemática.** *"Existe um ponto fixo do operador
  $\mathcal{T}$"* com $\mathcal{T}$ contrativo satisfaz o eixo V
  (teorema de Banach), mas não o eixo C (nenhuma testemunha
  explícita). Recompor: declarar o procedimento iterativo
  $x_{n+1} = \mathcal{T}(x_n)$ e provar convergência; o ponto
  limite é a testemunha construtiva, e o eixo E decorre
  automaticamente. Configuração V → CVE⁺.
- **Exemplo em engenharia de software.** Uma especificação afirma
  uma API sem implementação de referência: o eixo C é violado.
  Recompor: escrever uma implementação de referência e validar via
  bateria de testes. Configuração V → CVE⁺.
- **Exemplo em sistema jurídico.** Uma lei declara um direito sem
  procedimento de efetivação: o eixo E é violado. Recompor:
  desenvolver um procedimento de aplicação e ratificá-lo por
  legislação subordinada. Configuração CV → CVE⁺.

### Ação B — Rebaixamento de status {#action-b-status-downgrade}

Se a recomposição não for possível em tempo razoável, o status do
artefato é rebaixado para um que reflita a configuração real. Uma
hipótese sem prova nem contraexemplo vai para o status `[H]` (ou
seu análogo no domínio: um item de backlog, uma questão científica
em aberto, um projeto de lei pendente).

### Ação C — Exclusão {#action-c-deletion}

Se nem a recomposição nem o rebaixamento produzirem um desfecho
sensato, o artefato é excluído. O caso canônico: uma asserção
metafísica *"X é Y"* sem especificar a categoria na qual a
identificação ocorre e sem um funtor formal entre os conceitos não
tem configuração CVE. Excluir.

### Remoção universal de asserções de status indefinido {#universal-removal-of-unclear-status-assertions}

Todo corpus CVE-L5 que reivindica status agregado maduro `[T]`
elimina asserções **sem uma configuração CVE-L0 definida**. O
mecanismo especializa-se por domínio: na teoria matemática,
asserções CVE-L0 de status `[I]` são removidas antes da edição
canônica; na engenharia de software, comentários *"TODO: figure
out"* são limpos antes do lançamento; em sistemas jurídicos, normas
sem procedimento de aplicação definido são removidas na
codificação; em normas técnicas, formulações vagas são removidas
na finalização. O predicado de maturidade CVE-L5 é: **todo
artefato CVE-L0 no corpus possui uma configuração CVE precisamente
determinada, fixada por um status explícito da
[taxonomia de sete símbolos](./seven-symbols.md)**.

### Regra resolutiva, em forma tabular {#solving-rule-in-tabular-form}

Conforme o [protocolo de auditoria](../audit-protocol.md#purpose-termination)
(em que `C` corresponde a `CveThresholdK` nos tipos de limiar do
Verum/núcleo):

| Configuração das respostas de C / V / E | Ação |
|---|---|
| Todos os três "sim" | Fechado em CVE, status maduro, preservar |
| Dois "sim" + um "não" ou "parcial" | Ação A (recompor) ou Ação B (rebaixar) |
| Um "sim" + dois "não" ou "parcial" | Ação B (rebaixar para hipótese) ou Ação C (excluir) |
| Todos os três "não" | Ação C (excluir) |

A regra decisória é uniforme entre domínios; apenas os critérios de
"sim" / "parcial" / "não" para cada eixo variam conforme o domínio.

## 11. A tabela-verdade é *fechada* {#11-the-truth-table-is-closed}

Adicionar uma nova configuração produtiva exigiria ou uma nova
combinação de modos C/V/E ou um novo modo em um dos eixos (além
de presente / parcial / condicional / externo / ausente). A
restrição de projeto do Verum é que as sete configurações são
*fechadas*: nenhuma nova variante é admitida sem uma extensão
correspondente aos modos C/V/E.

Esse fechamento é a *positividade-C do arcabouço em L6* — o
arcabouço CVE, indagado sobre si mesmo, responde "as sete
configurações canônicas são exatamente as células produtivas da
tabela-verdade". Uma nova configuração falsearia a resposta.

## 12. Referências cruzadas {#12-cross-references}

Marcadores de relação conforme a convenção introduzida em
[three-axes §5](./three-axes.md#5-cross-references):

- *arcabouço:* [Visão geral do CVE](./overview.md) — o arcabouço
  universal.
- *arcabouço:* [Três eixos](./three-axes.md) — as dimensões
  C / V / E cuja tabela-verdade esta página enumera.
- *especialização:* [Sete símbolos canônicos](./seven-symbols.md)
  — referência de glifos para as sete células.
- *refinamento:* [Sete camadas](./seven-layers.md) — aplicação em
  camadas do CVE por meio das mesmas configurações.
- *refinamento:* [Higiene de articulação](./articulation-hygiene.md)
  — disciplina de proibição de registro em CVE-L6.
- *operacionalização:* [Primitiva Lifecycle](../primitives/lifecycle.md)
  — a primitiva ATS-V que carrega os sete glifos.
