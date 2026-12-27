---
sidebar_position: 8
title: "Corpora de provas"
description: "Como corpora de provas em larga escala são estruturados em Verum — layout, estratificação, rastreamento de status e CI de portão de lançamento."
locale: "pt-br"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/pt-br/docs/verification/proof-corpora"
---

# Corpora de provas {#proof-corpora}

A infraestrutura de verificação do Verum — o despacho em camadas `@verify(...)`,
a atribuição de axiomas `@framework(name, "citation")`, o
`verum_kernel` no estilo LCF, `verum audit --framework-axioms`,
`verum audit --proof-honesty` e `verum check-proof` — foi projetada para
dar suporte a **qualquer** corpus de provas em larga escala.

Esta página descreve como é um corpus de provas em Verum: seu layout
de cog, a forma como estratifica teoremas por nível de confiança, os inventários de auditoria
impostos na CI e o fluxo de trabalho de publicação que mantém toda suposição
confiável e todo certificado reproduzível.

## Início rápido {#quick-start}

Execute um arquivo mínimo de corpus estratificado contendo um lema base e um teorema derivado verificados em conjunto:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## O que é um corpus de provas {#what-a-proof-corpus-is}

Um corpus de provas é um projeto externo — um cog no registro de pacotes
do Verum — que:

1. Declara uma coleção de itens `theorem`, `lemma`, `corollary` e
   `axiom` cobrindo um assunto matemático ou científico definido.
2. Estratifica suas declarações por tags `@framework(name, …)` de modo que a
   fronteira confiável seja enumerável via
   `verum audit --framework-axioms` e verificada quanto à consistência mútua
   via `verum audit --framework-conflicts`.
3. Adota a estratégia `@verify(certified)` para teoremas de portão de
   lançamento e estratégias inferiores (`fast` / `static` / `formal` /
   `proof` / `thorough`) para lemas internos.
4. Reproduz certificados de prova nativos (`verum-native/1`, `.vproof`)
   por meio do núcleo confiável (`verum check-proof`), mantendo explícitas toda
   suposição admitida e toda correspondência com o código-fonte.

Um corpus não é uma extensão da stdlib — é um *consumidor* de Verum.
A stdlib do Verum fornece as primitivas (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); os corpora
as montam em bibliotecas de teoremas específicas de cada disciplina.

## Layout típico {#typical-layout}

Um corpus de provas em Verum é um cog comum com convenções
organizacionais adicionais:

- um `Verum.toml` com manifesto de perfil de pesquisa (tempos limite,
  padrões de `[verify]` e perfis nomeados, conjunto permitido de axiomas de framework);
- `src/` dividido em subdiretórios em camadas, dos fundamentos em direção a
  conteúdo progressivamente estratificado. Nomes de camadas típicos usados por corpora físicos
  / categoriais:
    - **foundations** — os tipos atômicos, invariantes e equações de
      balanço do corpus;
    - **combinatorial** — conteúdo enumerativo ou de estrutura finita que
      sustenta a camada analítica;
    - **analytical** — expoentes, assintótica, convergência (Banach ou
      mais forte);
    - **statistical** — entropia, métrica, conteúdo teórico da informação;
    - **categorical** — sítio de Grothendieck, modalidades coesivas,
      fechamento de ∞-topos (condicional ao framework);
    - **hott** — autorreferência no estilo de ponto fixo de Lawvere, teoremas com
      valores de caminho, raciocínio de identidade específico de HoTT;
    - **core_theorems** — resultados de alto nível em torno dos quais o corpus
      é organizado;
    - **fundamental_closures** — os teoremas principais com portão de lançamento
      que consumidores citam a jusante;
- uma árvore `tests/` com testes de regressão, verificações cruzadas de referência
  numérica e controles negativos que verificam que conclusões alteradas
  são rejeitadas;
- uma árvore `certificates/` contendo certificados `.vproof` nativos verificados
  por `verum check-proof` (além de eventuais exportações de IR tipada ou ontologia OWL 2
  produzidas por `verum export --to typed-ir` ou
  `verum export --to owl2-fs`);
- relatórios de auditoria gerados por máquina emitidos por `verum audit` e
  `verum verify --ladder --ladder-format json`.

Qualquer corpus que siga esse layout qualifica-se para o tratamento de CI de
portão de lançamento descrito abaixo.

## Estratificação {#stratification}

Corpora que combinam conteúdo de núcleo rigoroso e condicional a framework
estratificam teoremas em quatro níveis:

| Estrato                       | Descrição |
|-------------------------------|-----------|
| **Núcleo rigoroso**           | Provável a partir de primeiros princípios dentro da teoria de tipos dependentes / de refinamento / cúbica do Verum. O nível mais alto de rigor; sem tags `@framework` no próprio teorema. |
| **Condicional a framework**   | Apoia-se em resultados postulados de frameworks matemáticos externos (por exemplo, Lurie HTT, Schreiber DCCT, reconstrução de Connes, classificação de Petz, catástrofe de Arnold–Mather, coerência de Baez–Dolan). Toda dependência desse tipo é declarada via `@framework(name, "citation")`. |
| **Estratificado / interpretativo** | Conteúdo de rigor misto — parcialmente rigoroso, parcialmente interpretativo; claramente separado do núcleo certificado. |
| **Diversos**                  | Notas históricas, corolários, desdobramentos definicionais. |

Os marcadores `@framework` tornam os estratos verificáveis por máquina:
`verum audit --framework-axioms` enumera toda declaração condicional a framework
no corpus juntamente com suas citações, e
`verum audit --framework-conflicts` rejeita combinações de fundamentos
incompatíveis (como UIP pareado com univalência).

## Por que cada recurso de Verum importa para um corpus {#why-every-verum-feature-matters-for-a-corpus}

| Recurso do Verum        | Uso no corpus |
|-------------------------|-----------------|
| **Tipos de refinamento** | `type FiniteDim is Dimension { self == 7 };` fixa uma restrição de domínio no nível de tipos — o motor de verificação descarrega a compatibilidade em cada local de chamada sem verificações em tempo de execução. |
| **Σ / Π dependentes**    | Arrays indexados por comprimento (por exemplo, de operadores de Kraus); tipos Π para construções de torre; tipos Σ para dados de tripla espectral. |
| **HoTT cúbica**          | Teoremas com valores de caminho (`Path<A>(ρ*, φ(ρ*))` é computacional, não axiomático). Meta-argumentos de problema difícil (positividade de Gödel-Lawvere) exigem tipos de caminho. |
| **`@framework(...)`**    | Toda citação de Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan é um atributo tipado. `verum audit --framework-axioms` enumera o conjunto exato. |
| **`verum verify`**       | Descarrega obrigações de refinamento e `ensures` por meio do roteador de capacidades de verificação e avalia anotações `@verify(...)` ao longo da escada de 13 estratégias (`--ladder`). Contraexemplos surgem automaticamente no diagnóstico quando um passo falha. |
| **`verum check-proof`**  | Reproduz certificados `.vproof` fechados por meio de `verum_kernel`, incluindo metaverificações de elevação de universo (`--meta-mode`). |
| **`verum export`**       | Emite IR tipada versionada (`--to typed-ir`) e ontologias OWL 2 Functional Syntax (`--to owl2-fs`). Alvos de prova estrangeiros (`coq`, `lean`, `dedukti`, `agda`, `metamath`) são rejeitados até que a tradução exata de provas preservando enunciados seja habilitada; consulte **[Exportação de provas](./proof-export.md)**. |
| **`verum audit`**        | O auditor de portão de lançamento. Enumera axiomas de framework (`--framework-axioms`), detecta conflitos de fundamentos (`--framework-conflicts`), verifica formas sintáticas de corpos de prova (`--proof-honesty`) e verifica a monotonicidade da escada `@verify(...)` (`--verify-ladder`). |

## Rastreamento de status {#status-tracking}

Corpora rastreiam o status dos teoremas diretamente a partir da saída da CLI
legível por máquina em vez de tabelas mantidas manualmente:

- `verum audit --framework-axioms --format json` — cada dependência e citação
  `@framework`;
- `verum audit --proof-honesty --format json` — classificação sintática
  de cada `axiom`, `theorem`, `lemma` e `corollary` de nível superior
  (incluindo diagnósticos de análise sintática e de código-fonte);
- `verum verify --ladder --ladder-format json` — veredictos de despacho
  `@verify(strategy)` por declaração ao longo da escada de verificação.

Um script de CI do corpus compara esses relatórios JSON com linhas de base
versionadas para que regressões — como um teorema do núcleo rigoroso caindo para uma
estratégia `@verify(...)` mais branda, uma nova dependência `@framework` silenciosa
ou um `axiom` ou `admit` inesperado — falhem o build explicitamente.

## Integração com CI de portão de lançamento {#release-gate-ci-integration}

Um pipeline típico de CI para um corpus de provas em Verum executa quatro portões:

1. **Análise sintática + verificação de tipos** — `verum check`. Falha em qualquer erro de análise
   sintática ou de tipo.
2. **Verificação completa** — `verum verify --mode proof` (e
   `verum verify --ladder --ladder-format json` para impor a estratégia
   `@verify(...)` declarada por declaração). Falha em qualquer obrigação não provada
   ou falha de verificação.
3. **Auditoria de axiomas de framework e conflitos** —
   `verum audit --framework-axioms --format json` e
   `verum audit --framework-conflicts`. A saída é comparada com uma
   linha de base versionada; a CI falha se o conjunto de axiomas confiáveis divergir ou
   introduzir um par de fundamentos incompatível.
4. **Inventário de honestidade de provas + reprodução de certificados** —
   `verum audit --proof-honesty --format json` para sinalizar corpos de prova
   ausentes, admissões ou contratos vazios, em conjunto com
   `verum check-proof` nos certificados `.vproof` versionados do corpus
   e testes de controle negativo que confirmam que conclusões alteradas são
   rejeitadas.

Corpora grandes podem habilitar o cache por hash de fechamento por teorema
(`verum verify --closure-cache`) ou um cache distribuído compartilhado de verificação
(`verum verify --distributed-cache <URL>`) para reutilizar resultados
verificados entre execuções de CI.

## Publicação e reverificação {#publication-and-re-check}

Um corpus é distribuído como três artefatos:

1. **O código-fonte Verum** (o próprio cog). Qualquer pessoa com uma toolchain
   Verum pode reexecutar `verum check` e `verum verify` e reproduzir os veredictos
   exatos de verificação.
2. **Os certificados de prova nativos** (a árvore `certificates/` de
   artefatos `.vproof` / `verum-native/1`). Revisores podem reproduzi-los
   por meio de `verum check-proof` (incluindo `--meta-mode`) e fazer verificação cruzada
   de quaisquer exportações complementares `typed-ir` ou `owl2-fs`.
3. **Os relatórios de auditoria** (de `verum audit --framework-axioms
   --format json` e `verum audit --proof-honesty --format json`).
   Quem os lê enxerga imediatamente toda a fronteira de confiança e o inventário
   de declarações.

A combinação mantém cada afirmação verificável por meio do pipeline de
verificação do Verum, do verificador do núcleo confiável e do
inventário de axiomas revisável por humanos.

## Progresso de promoção: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` fornece um inventário **somente sintático**
(`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`) que classifica cada `axiom`,
`theorem`, `lemma` e `corollary` de nível superior em nove tipos
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) e grava texto simples ou JSON (`--format json`) em
stdout. Como ele inspeciona a sintaxe em vez de reproduzir certificados,
use-o para organizar a revisão, e não como autoridade de prova.

Promover um `axiom` postulado a um `theorem` genuíno exige:

1. **Enunciar a afirmação matemática integralmente** — preserve seus quantificadores,
   escopo e suposições explícitas em vez de reduzi-la a um
   `ensures true` vazio ou a uma verificação booleana de acessor.
2. **Definir os portadores e relações formais** — conecte os termos do
   teorema às interfaces fornecidas em `core.math.*` (ou aos módulos de
   fundação do próprio corpus) com invariantes reais.
3. **Construir um termo de prova verificado exatamente desse enunciado** — mantenha
   toda premissa remanescente visível na assinatura do teorema e
   descarregue a prova sem admissões silenciosas.
4. **Verificar com reprodução de certificados e controles negativos** — reproduza
   o certificado por meio do núcleo e confirme que conclusões materialmente
   alteradas ou premissas enfraquecidas são rejeitadas.

Consulte **[Auditoria de honestidade de provas](./proof-honesty.md)** para o percorredor de auditoria,
todos os nove tipos de classificação, o esquema JSON v3 e a fronteira
entre inventários sintáticos e reprodução de certificados.

## Veja também {#see-also}

- **[Núcleo confiável](./trusted-kernel.md)** — o núcleo LCF pelo qual
  passam os certificados de todo corpus.
- **[Axiomas de framework](./framework-axioms.md)** — como
  `@framework(name, "citation")` evidencia a estratificação.
- **[Exportação de provas](./proof-export.md)** — alvos de exportação admitidos,
  formatos nativos de certificado e condições para exportação de provas estrangeiras.
- **[Auditoria de honestidade de provas](./proof-honesty.md)** —
  percorredor `verum audit --proof-honesty`, classificação de nove tipos e
  disciplina de promoção `axiom` → `theorem`.
- **[Fluxo de trabalho na CLI](./cli-workflow.md)** — referência dos comandos `verum audit`,
  `verum verify`, `verum check-proof` e `verum export`.
