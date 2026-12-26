---
sidebar_position: 2
title: "Núcleo de capacidades e composição (AP-001 .. AP-010)"
description: "Os dez primeiros antipadrões do ATS-V: disciplina de capacidades, álgebra de composição, ordenação de ciclo de vida, deriva de fundação, mistura de registros, atravessamento de transações e recursos, completude do fechamento CVE."
slug: "/pt-br/docs/architecture-types/anti-patterns/classical"
locale: "pt-br"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# Núcleo de capacidades e composição (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

A Faixa 1 cobre os dez defeitos arquiteturais centrais que decorrem
diretamente das oito [primitivas do ATS-V](../primitives/overview.md) e da
disciplina de [fechamento CVE](../cve/overview.md). Os padrões desta faixa
disparam durante **arch-check** (cog a cog) ou **post-arch** (resolução de
pares entre cogs), e cada um possui uma remediação direcionada.

Esta página é a referência operacional: cada entrada apresenta o predicado
verificado por `crates/verum_kernel/src/arch_anti_pattern.rs`, por que
importa, uma saída de diagnóstico representativa e a remediação canônica.

Para a estrutura geral do catálogo, consulte
[Visão geral dos antipadrões](./overview.md). Para a formalização em nível
de predicado, consulte
[verificação → portas de solidez](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Severidade:** erro no modo estrito, aviso no modo brando · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** Quando `@arch_module(requires: [...])` é declarado,
`forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`. Um campo
`requires` omitido não é tratado como uma restrição vazia; uma vez que
`requires` é explicitamente declarado, o corpo do cog não pode invocar
nenhuma capacidade fora dele.

**Por que importa.** As declarações de capacidade são a trilha de
auditoria da arquitetura: um cog que *usa* algo que não *declarou* é uma
superfície não auditada. O auditor que lê o atributo `@arch_module`
concluiria que o cog é inofensivo; o tempo de execução discordaria.

**Diagnóstico.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remediação.** Adicione as capacidades inferidas à lista `requires` ou
remova o uso no corpo.

```verum
// Antes — o corpo usa leitura de banco de dados, o atributo declara apenas leitura de logger.
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// Depois — a declaração corresponde à superfície de capacidades inferida.
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Capacidades lineares / afins (sob `@quantity(1)`) devem ser consumidas
dentro do escopo emissor sem escapar.

**Por que importa.** Capacidades lineares codificam recursos que não devem
ser duplicados (um token de uso único, um manipulador de arquivo que deve
ser fechado, uma autorização que deve ser exercida). Deixar que uma
escape de seu escopo emissor quebra o contrato de multiplicidade — o
chamador pode gastar duas vezes inadvertidamente.

**Diagnóstico.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remediação.** Consuma a capacidade dentro do escopo ou altere
`@quantity(1)` para `@quantity(omega)` se a duplicação for aceitável.

---

## AP-003 — DependencyCycle {#ap-003}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** núcleo

**Predicado.** `acyclic(composes_with_graph)`. O cog não deve participar de
nenhum ciclo de declarações `@arch_module(composes_with: [...])`.

**Por que importa.** A composição arquitetural é uma floresta, não um
grafo. Um ciclo significa que a arquitetura não tem ordem bem fundada de
construção — os cogs dependem mutuamente sem um caso base. Isso
frequentemente indica a ausência de uma fronteira de protocolo que deveria
quebrar o ciclo.

**Detecção.** Qualquer ciclo envolvendo o cog (autolaço, ou dois ou mais
cogs formando um componente fortemente conectado) dispara o erro. A pura
alcançabilidade até *algum* componente cíclico a jusante **não** dispara —
a verificação pergunta se este cog participa de um ciclo, não se ele
alcança um a jusante.

**Diagnóstico.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remediação.** Quebre o ciclo introduzindo uma fronteira de protocolo (um
`type ... is protocol { ... }` que ambos os cogs utilizem) ou extraindo a
responsabilidade compartilhada para um terceiro cog.

---

## AP-004 — TierMixing {#ap-004}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Compatibilidade de níveis (conforme `tier_compatible_with` e `verum_kernel::arch::Tier::compatible_with` no núcleo):

- Composições no mesmo nível são sempre compatíveis.
- Um `MultiTier(allowed)` é compatível com todo nível em `allowed`.
- O nível `Check` é incompatível com todo nível de tempo de execução
  (`Interp`, `Aot`, `Gpu`), porque é apenas para verificação de tipos.
- Níveis de tempo de execução diferentes sem uma ponte de nível explícita
  são incompatíveis.

**Por que importa.** Nível 0 (`Interp`), Nível 1 (`Aot`) e Nível 2 (`Gpu`)
têm semântica de execução, convenções de chamada e invariantes de tempo
de execução distintos. Cruzar níveis sem uma ponte explícita quebra o
isolamento de níveis.

**Remediação.** Altere `at_tier` para `MultiTier` com os níveis chamados
incluídos ou introduza uma anotação explícita
`@bridge_tier(from: Tier.X, to: Tier.Y)` (analisada por
`verum_kernel::arch_parse::parse_bridge_tier`) descrevendo a fronteira de
cruzamento de níveis.

---

## AP-005 — FoundationDrift {#ap-005}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** núcleo

**Predicado.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Dois cogs só podem compor quando suas fundações são as mesmas ou quando
uma é *diretamente subsumida* pela outra (apenas inclusões canônicas:
`Mltt → Cic` e `Hott → Cubical`). A composição entre paradigmas exige uma
ponte-funtor explícita citada via `@framework(bridge_corpus, ...)` ou
`@arch_corpus(foundation_bridges: [...])`.

**Por que importa.** Fundações carregam suposições de força metateórica.
Compor um cog HoTT com um cog apenas ZFC mistura disciplinas de ascensão
de universo / cumulatividade que são demonstravelmente distintas; sem uma
ponte, teoremas provados em uma fundação não podem ser citados na outra.

**Remediação.** Alinhe as fundações (mova o cog em composição para a mesma
fundação) ou adicione uma declaração de ponte-funtor que traduza
predicados fielmente.

---

## AP-006 — RegisterMixing {#ap-006}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Conforme CVE §6.7 (invariante antifilosófico L6), teoremas formais não
podem citar fontes de apelo à autoridade, fenomenológicas, tradicionais,
interpretativas ou de declaração ontológica como justificativa de carga. A
taxonomia de registros proibidos é
[`ForbiddenRegisterKind`](../../reference/glossary)
(`AuthoritativeAppeal`, `Phenomenological`, `Traditional`,
`Interpretive`, `OntologicalDeclaration`).

**Por que importa.** A justificativa de carga de uma prova formal deve ser
estrutural / descarregada pelo núcleo / citada formalmente. Um apelo à
autoridade ("X disse isso") é um defeito arquitetural no nível da prova:
ele não se compõe sob a disciplina de citação transitiva.

**Remediação.** Substitua a citação de registro proibido por uma
referência estrutural / descarregada pelo núcleo / citada formalmente.

---

## AP-007 — TxStraddling {#ap-007}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `forall tx : Affine. !crosses_async(tx)`. Uma transação
afim (mantida sob `@quantity(1)`) não deve sobreviver além de seu escopo
assíncrono.

**Por que importa.** Uma transação mantida através de um ponto `await`
torna-se ambígua — a tarefa suspensa ainda mantém o bloqueio da transação?
Diferentes tempos de execução assíncronos respondem de maneira distinta;
a regra arquitetural elimina a ambiguidade por proibição estrutural.

**Remediação.** Faça commit / rollback antes do ponto `await`, ou
reestruture o bloco portador da transação dentro de um `nursery { ... }`
para que a concorrência estruturada imponha o escopo.

---

## AP-008 — ResourceStraddling {#ap-008}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `forall h : LinearResource. !escapes_scope(h)`.
Manipuladores de arquivo, conexões de banco de dados, mutexes — todo
recurso linear deve ser liberado dentro de seu escopo emissor (seja
explicitamente fechado ou descartado na saída do escopo).

**Por que importa.** Recursos lineares têm invariantes que o sistema de
tipos rastreia: um manipulador de arquivo fechado não deve ser legível, um
mutex liberado não deve ser mantido duas vezes. Deixar um recurso escapar
de seu escopo significa que esses invariantes vazam para um contexto que
não pode aplicá-los.

**Remediação.** Use `defer resource.close()` para que todo caminho de
saída libere o manipulador dentro do escopo, ou retorne a posse
explicitamente ao chamador via `@quantity(1)`.

---

## AP-009 — LifecycleRegression {#ap-009}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** núcleo

**Predicado.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`.
Um artefato de posto mais alto não pode citar um de posto estritamente
inferior (uma violação dispara sempre que
`citing.lifecycle.rank() > cited.lifecycle.rank()`). A classificação é fixa
(conforme `lifecycle_rank` e `verum_kernel::arch::Lifecycle::rank` no núcleo):

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`.

**Por que importa.** A citação transporta força de carga: um Teorema `[T]`
citando uma Hipótese `[H]` torna o teorema apenas tão forte quanto a
hipótese. Documentos que pretendem ser corpus maduro não devem se
enfraquecer silenciosamente por meio de citações regressivas.

**Diagnóstico.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**Remediação.** Amadureça o artefato citado para pelo menos o posto do
artefato citante, ou rebaixe explicitamente o artefato citante.

---

## AP-010 — CveIncomplete {#ap-010}

**Severidade:** erro no modo estrito e para `Lifecycle.Theorem` (obrigação não cumprida) · **Fase:** arch-check · **Faixa:** núcleo

**Predicado.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`, e
incondicionalmente `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Um cog sob qualquer uma das premissas deve declarar todos os três eixos do
fechamento CVE:

- **C** — Testemunha construtiva (caminho de função ou construtor).
- **V** — Estratégia de verificação (um dos nove degraus da escada
  `@verify(...)`).
- **E** — Artefato executável (ponto de entrada ou comando de auditoria).

Em `arch_anti_pattern.rs`, `check_cve_incomplete` emite `Error` quando
`strict: true` (retornando `None` para cogs não estritos), e a verificação
companheira AT-2 de fechamento `check_theorem_cve_required_v` emite
`CveIncomplete` com severidade `Error` para `Lifecycle.Theorem(…)`
independentemente de `strict` (consulte
[Ciclo de vida §4.1](../primitives/lifecycle.md) e
[Fechamento de red-team](../red-team.md)). Como
`AntiPatternCode.CveIncomplete` é classificado como uma obrigação não
cumprida (`is_unmet_obligation()`), a compilação comum o exibe como um
aviso com o mesmo código estável, enquanto `verum arch check --strict` e
`verum audit` o tratam como um erro de falha. Observe também que
`@arch_module(strict: true)` exige todos os três eixos CVE no momento da
análise sintática (`ArchParseError.MissingRequired`).

**Por que importa.** O fechamento CVE é o contrato operacional de
engenharia: toda afirmação tem uma testemunha construtiva, um mecanismo de
verificação e um artefato executável. A falta de um eixo significa que a
afirmação não se compõe sob a disciplina CVE.

**Remediação.** Adicione os eixos ausentes — seja pela grafia em registro

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

ou pelos campos planos `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (ambas as grafias alimentam a mesma
tripla) — **ou** rebaixe o ciclo de vida para o status honesto
(`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`).

---

## Veja também {#see-also}

- [Visão geral do catálogo de antipadrões](./overview.md) — a página de
  indexação com a tabela completa de 46 entradas e a faixa de honestidade
  de prova (AP-041..AP-046).
- [Ontologia de fronteira / ciclo de vida / capacidades + higiene de articulação CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Antipadrões modal-temporais (AP-027..AP-032)](./mtac.md)
- [Fechamento CVE de três eixos](../cve/overview.md)
- [Primitivas do ATS-V — capacidade, fundação, nível, ciclo de vida](../primitives/overview.md)
