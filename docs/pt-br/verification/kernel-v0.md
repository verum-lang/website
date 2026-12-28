---
sidebar_position: 6
title: "kernel_v0 — a metateoria de bootstrap do Verum"
description: "Descrições de regras de bootstrap no lado do Verum, seu manifesto e a fronteira entre a política de auditoria e um verificador executável auto-hospedado."
slug: "/pt-br/docs/verification/kernel-v0"
locale: "pt-br"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — a metateoria de bootstrap do Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` é o espelho **em linguagem Verum** do verificador de termos de prova
da base confiável da implementação hospedeira. Ele reside em `core/verify/kernel_v0/`
e fornece uma descrição de regras de 10 regras auditável manualmente, usada pelo
manifesto de bootstrap e suas auditorias. Sua existência não estabelece todas as
outras regras do núcleo nem uma implementação de verificação auto-hospedada.

O objetivo arquitetural é um verificador Verum executável com uma cadeia de
bootstrap verificável. O slot de registro atual é um invólucro em Rust: ele chama
o verificador direto e em seguida inspeciona os manifestos de regras e a política.
A auto-hospedagem exige uma implementação adicional e um argumento de confiança
de compilação.

Para a arquitetura em camadas de três níveis de regras, consulte
[Núcleo confiável](./trusted-kernel.md). Para os testes diferenciais de três
núcleos — incluindo `kernel_v0` como o terceiro slot algorítmico — consulte
[Arquitetura de três núcleos](./two-kernel-architecture.md).

## Início rápido {#quick-start}

Verifique um lema mínimo de preservação de ordem checado de forma limpa sob a fronteira de confiança do núcleo:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. O panorama arquitetural {#1-the-architectural-picture}

```text
Descrições de regras no lado do Verum → manifesto de bootstrap e citações
                                                    ↓
.vproof → Certificate::verify direto → verificações de manifesto/política
                                                    ↓
                                       veredicto do slot de registro kernel_v0
```

O manifesto classifica as regras como estruturalmente descarregadas, atribuídas a
um arcabouço ou portadoras de uma obrigação pendente. Uma lista vazia de IOUs
pendentes é uma propriedade dessa classificação. Ela não significa que todo
resultado citado tenha sido reproduzido como uma prova local ou que a solidez da
implementação decorra da lista.

## 2. As 10 regras mínimas {#2-the-10-minimal-rules}

| Regra | Arquivo | Status | Descrição |
|-------|---------|--------|-----------|
| K-Var | `rules/k_var.vr` | Proved | Consulta de variável no contexto: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — estratificação de universos, polimórfica sobre expressões de nível (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Formação de tipo Π: `(A:U(n)) → (B:U(m))` em `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Introdução de λ: o tipo do corpo sob o vinculador fornece o tipo Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Eliminação de aplicação + substituição |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | A redução β `(λx.M) N ⤳ M[N/x]` preserva tipos |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | Equivalência η `λx.(f x) ≡ f` quando `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Subtipagem (cumulatividade de universos) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Admissão de axioma sensível à fundamentação (somente Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Verificação de positividade (Berardi 1998 — não positivo ⇒ ⊥) |

O manifesto de bootstrap de dez regras usa seu próprio `DischargeStatus`.
Ele classifica quatro regras como estruturalmente descarregadas e seis como
`DischargedByFramework`. Esse rótulo registra uma citação. O inventário separado
de esquemas de regras do núcleo usa `UnverifiedFrameworkReference` para citações
não verificadas e rastreia explicitamente os julgamentos de modelo ausentes.
[Axiomas de arcabouço](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

A porta de auditoria `verum audit --kernel-v0-roster` percorre o manifesto e
confirma que cada regra possui seu arquivo `.vr` correspondente. A deriva entre o
manifesto e o sistema de arquivos resulta em falha de compilação.

## 3. Base confiável — o que o auditor lê {#3-trust-base-what-the-auditor-reads}

A base confiável é pequena o suficiente para que um auditor a leia de ponta a
ponta:

| Componente | Contribuição de confiança |
|---|---|
| Módulo `proof_checker` | Verificador de CoC estendido (Π/Σ/Id, indutivos indexados de primeira ordem e definições locais transparentes com polimorfismo de universos) — 17 regras, `infer` + `check` bidirecionais |
| Código-fonte Verum `kernel_v0/` | Espelho de 10 regras auditável manualmente; um arquivo por regra mais lemas de solidez |
| Verificador de manifesto | Verificação estrutural de tipos + limpeza de auditoria do manifesto + pegada de metassolidez + despacho estrito por regra de intrínsecos |

As descrições no lado do Verum tornam os julgamentos e obrigações inspecionáveis
na linguagem. Uma alegação completa de auto-hospedagem exige adicionalmente a
execução do verificador, preservação através de seu compilador e uma cadeia
explícita de confiança de bootstrap. Apenas alterar a linguagem de implementação
não descarrega essas obrigações.

## 4. O papel no núcleo diferencial {#4-the-differential-kernel-role}

`kernel_v0` é o **terceiro slot** em `verum audit --differential-kernel`:

| Slot | Implementação | Status |
|------|---------------|--------|
| 1 | `proof_checker` (Algoritmo A — bidirecional + WHNF) | ativo |
| 2 | `proof_checker_nbe` (Algoritmo B — NbE) | ativo |
| 3 | `KernelV0Kernel` (Algoritmo C — verificador orientado por manifesto que consome o manifesto do código-fonte Verum `kernel_v0/`) | ativo |

A invariante da porta diferencial se fortalece: todo certificado é comparado entre
os slots selecionados no registro. O terceiro slot depende do primeiro;
discordâncias exigem inspeção tanto da verificação de termos quanto dos resultados
de política.

## 5. O layout de arquivos {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← visão geral arquitetural
├── mod.vr                    ← agregador do módulo
├── core_term.vr              ← indutivo CoreTerm (espelha proof_checker::Term)
├── context.vr                ← Context (pilha de tipos indexada por de Bruijn)
├── judgment.vr               ← julgamento Γ ⊢ t : T (boa tipagem)
├── soundness.vr              ← lema de solidez de nível superior
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← visão geral dos lemas
    ├── mod.vr                ← agregador de lemas
    ├── beta.vr               ← confluência β (lema de Newman)
    ├── eta.vr                ← confluência η
    ├── sub.vr                ← reflexividade/transitividade de subtipagem
    ├── subst.vr              ← lema de substituição
    └── cartesian.vr          ← fechamento cartesiano de contextos
```

Cada arquivo é código-fonte Verum legível manualmente.

## 6. Verbosidade por regra — exemplo prático `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Um arquivo representativo (`rules/k_var.vr`) contém:

- O julgamento: `Γ ⊢ Var(n) : Γ[n]` para um contexto bem formado.
- A codificação em Verum `introduce_var` (definida em `judgment.vr` e
  reexportada por `rules/k_var.vr`), retornando `Maybe<Derivation>` — uma
  derivação de variável quando a consulta é bem-sucedida e `None` caso
  contrário.
- O teorema aritmético de solidez de limites de índice `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  anotado com `@verify(formal)` e `@kernel_discharge("kernel_var_strict")`
  e descarregado via `proof by auto;`.

Cada um dos 10 arquivos de regras tem a mesma estrutura — julgamento +
codificação + lema + descarregamento ou admissão. Auditores leem o arquivo de
ponta a ponta sem dependências externas.

## 7. Lendo o elenco de bootstrap {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` lista, para cada entrada do
manifesto, o nome da regra, o símbolo do lema, o arquivo-fonte e o status de
bootstrap. Linhas classificadas como `discharged_by_framework` também incluem o
caminho do lema local, o identificador do arcabouço e a citação de origem. A
auditoria verifica o elenco em relação aos arquivos-fonte. Verificar a prova
citada e sua correspondência com a regra de bootstrap exige evidência separada.

## 8. Por que um espelho separado no lado do Verum {#8-why-a-separate-verum-side-mirror}

O espelho expõe os julgamentos pretendidos, suas dependências e sua apresentação
em nível de código-fonte. Ele dá suporte a verificações de deriva do manifesto e
fornece uma interface para um eventual verificador Verum executável.

A porta diferencial existente compara os algoritmos direto e NbE; seu slot de
bootstrap adiciona verificações no manifesto do espelho enquanto reutiliza o
veredicto direto. Trata-se de infraestrutura útil de auditoria com uma fronteira
clara, e não de evidência de que uma segunda implementação já esteja sendo
executada em Verum.

## 9. Referências cruzadas {#9-cross-references}

- [Núcleo confiável](./trusted-kernel.md) — a arquitetura de regras em três
  camadas.
- [Arquitetura de três núcleos](./two-kernel-architecture.md) — a camada
  diferencial onde `kernel_v0` é registrado como o terceiro slot algorítmico
  (Algoritmo C).
- [Torre de reflexão](./reflection-tower.md) — a camada de metassolidez acima
  dos núcleos.
- [Portas de solidez](./soundness-gates.md) — a formalização em nível de
  predicado.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md) — as portas
  `--kernel-v0-roster` e `--soundness-iou`.
