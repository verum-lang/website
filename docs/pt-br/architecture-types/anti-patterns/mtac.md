---
sidebar_position: 5
title: "Antipadrões modal-temporais (AP-027 .. AP-032)"
description: "A faixa MTAC: inconsistência temporal, fragilidade contrafactual, adjunto ausente, violação de propriedade universal, evolução fantasma, refatoração Yoneda-inequivalente."
slug: "/pt-br/docs/architecture-types/anti-patterns/mtac"
locale: "pt-br"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Antipadrões modal-temporais (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

A Faixa 3 cobre defeitos arquiteturais no **cálculo arquitetural
modal-temporal** (conforme spec §20–§23). Os padrões desta faixa exigem
entradas adicionais além do `Shape` do cog — especificamente os campos de
[`DiagnosticContext`](../../reference/glossary) `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions`
e `yoneda_observer_diff`.

Portanto, esses padrões disparam na fase **bundle**, quando a porta de
auditoria tem acesso ao projeto completo mais as amostras modal-temporais
fornecidas pelo arcabouço de auditoria.

Esta página parafraseia o predicado de cada entrada a partir de
`crates/verum_kernel/src/arch_anti_pattern.rs`. Para a estrutura geral do
catálogo, consulte [Visão geral dos antipadrões](./overview.md). Para as
próprias primitivas do MTAC, consulte
[a página de arquitetura MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Severidade:** erro · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Em cada par de pontos no tempo
amostrados (quando pelo menos duas amostras são fornecidas), a fundação do
cog deve permanecer estável.

**Por que importa.** Um invariante `Always(Φ)` do MTAC exige que `Φ` seja
válido em todo ponto futuro no tempo. A estabilidade de fundação é a
instância canônica disso para a arquitetura: um cog que é HoTT em `t₀` e
Cubical em `t₁` possui duas fundações metateóricas distintas, e qualquer
teorema citado através da fronteira temporal perde sua força metateórica.

**Diagnóstico.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediação.** Alinhe a fundação ao longo da trajetória (mantenha uma
única fundação entre as amostras de tempo), ou declare uma ponte de
fundação explícita via `@arch_corpus(foundation_bridges: [...])` ou
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Severidade:** aviso · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Todo par de decisão contrafactual
declarado deve especificar pelo menos um invariante de estabilidade que é
avaliado entre a decisão base e a decisão alternativa.

**Por que importa.** A fragilidade contrafactual é o análogo arquitetural
de alegar estabilidade a partir da ausência de evidência: uma troca de
decisão com uma lista `stability_invariants` vazia não afirma nada sobre o
que sobrevive quando uma decisão alternativa é escolhida.

**Remediação.** Preencha `stability_invariants` em cada
`CounterfactualPair` (por exemplo `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) e verifique se cada invariante listado
se mantém sob ambas as decisões por meio do avaliador contrafactual.

---

## AP-029 — MissedAdjoint {#ap-029}

**Severidade:** aviso · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Cada refatoração declarada deve ter seu par adjunto inverso declarado
(via `AdjunctionWitness` em [`core.architecture.mtac`](../mtac.md)).

**Por que importa.** Refatorações são funtores `F: Old → New`. Uma
refatoração sem seu adjunto à direita `G: New → Old` não pode ser
desfeita — a arquitetura perde opcionalidade. Toda refatoração canônica
(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
`Strengthen ⊣ Weaken`) é um par adjunto; declarar apenas uma metade viola
a disciplina de reversibilidade.

**Remediação.** Pareie cada refatoração com sua contraparte adjunta em
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` e `gained`), ou marque a evolução explicitamente como
irreversível (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Severidade:** erro · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Toda unicidade de
propriedade universal alegada deve carregar uma testemunha.

**Por que importa.** Afirmações de propriedade universal ("este é o único
cog que satisfaz X") são mais fortes do que afirmações existenciais; sem
uma testemunha de unicidade, o cog não pode servir como um modelo canônico
de Yoneda.

**Remediação.** Forneça `uniqueness_witness` juntamente com a afirmação de
propriedade universal, ou enfraqueça a afirmação para existencial.

---

## AP-031 — PhantomEvolution {#ap-031}

**Severidade:** aviso · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Todo caminho de evolução
declarado deve carregar um gatilho concreto e satisfazível, em vez de uma
string vazia ou `"never"`.

**Por que importa.** Uma evolução fantasma é um caminho de evolução que a
arquitetura *declara* com um gatilho que nunca pode disparar. Ela induz
revisores humanos e ferramentas automatizadas a supor que existe um
caminho de atualização quando o sistema nunca pode alcançar o gatilho.

**Remediação.** Forneça uma condição de gatilho concreta na entrada
`ArchEvolution` ou remova a declaração de evolução.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Severidade:** erro · **Fase:** bundle · **Faixa:** mtac

**Predicado.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, e (sob a
verificação de fechamento AT-3 `check_yoneda_canonical_roster_complete_v`)
todo veredicto `equivalent: true` alegado em `yoneda_verdicts_claimed` deve
cobrir todos os cinco observadores canônicos (`EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`).

**Por que importa.** Pelo princípio arquitetural de Yoneda, duas
arquiteturas são Yoneda-equivalentes se e somente se a projeção de todo
observador canônico concordar (consulte
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Uma refatoração
declarada Yoneda-equivalente enquanto altera a projeção para qualquer
observador — ou omite observadores canônicos da verificação — é uma
alegação de equivalência não sólida.

**Remediação.** Atualize a refatoração para que todos os cinco
observadores canônicos (`observer_full_canonical_roster()`) concordem, ou
rebaixe a alegação para uma relação estrutural mais fraca e notifique os
observadores afetados.

---

## Veja também {#see-also}

- [Visão geral do catálogo de antipadrões](./overview.md) — página de
  indexação com a tabela completa de 46 entradas e a faixa de honestidade
  de prova (AP-041..AP-046).
- [Núcleo de capacidades e composição (AP-001..AP-010)](./classical.md)
- [Ontologia de fronteira / ciclo de vida / capacidades + higiene de articulação CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Página de arquitetura MTAC](../mtac.md) — primitivas modal-temporais
  estendidas por esta faixa.
- [Adjunções](../adjunctions.md) — fundamentação formal para
  AP-029 `MissedAdjoint`.
- [Raciocínio contrafactual](../counterfactual.md) — fundamentação formal
  para AP-028 `CounterfactualBrittleness`.
