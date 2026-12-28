---
sidebar_position: 5
title: "Provas"
description: "Documentação do Verum: Provas."
locale: "pt-br"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/pt-br/docs/verification/proofs"
---

# Provas {#proofs}

Quando o SMT não consegue descarregar uma obrigação — porque a teoria é
indecidível, a estrutura de quantificadores é difícil ou o invariante
exige indução — você escreve um **termo de prova**.

A DSL de provas do Verum é inspirada nas táticas do Coq e nas provas em
modo de termos do Lean, mas integrada diretamente à linguagem.

## Início rápido {#quick-start}

Declare e descarregue um `theorem` com `proof by auto` no mesmo arquivo que uma
`fn main()` executável:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Teorema, lema, axioma {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — uma prova nomeada usada em verificações posteriores.
- **`lemma`** — um auxiliar local (igual a `theorem`, com menor visibilidade).
- **`axiom`** — uma asserção não verificada. Usada com moderação.
- **`corollary`** — açúcar sintático para "decorre de X".

## Escolhendo uma tática {#choosing-a-tactic}

| Forma do objetivo | Tática recomendada | Exemplo de uso |
|---|---|---|
| Aritmética linear inteira / desigualdades | `omega` | `a <= b => 2 * a <= 2 * b`, limites de array |
| Igualdades em anéis / polinomiais | `ring` | `a * (b + c) == a * b + a * c` |
| Simplificação algébrica e definicional | `simp` / `unfold` | Expandir definições auxiliares puras |
| Recursão estrutural sobre listas, árvores e naturais | `induction x { ... }` | `reverse_reverse`, preservação de comprimento |
| Raciocínio equacional passo a passo | `calc { a == { by ... } b }` | Derivações algébricas legíveis em múltiplas etapas |
| Teorias mistas / de primeira ordem em geral | `auto` / `smt` | Combinar desigualdades, arrays e lemas |
| Refutar um ramo impossível | `contradiction` | Descarregar braços `match` inalcançáveis |

## Táticas {#tactics}

A produção `tactic_name` da gramática lista estes nomes:

### Procedimentos de decisão {#decision-procedures}

| Tática | Papel |
|--------|-------|
| `auto`    | tenta SMT + procedimentos de decisão comuns |
| `smt`     | despacha diretamente para o roteador de capacidades |
| `simp`    | reescrita por simplificação |
| `ring`    | reescrita por axiomas de anel (para aritmética) |
| `field`   | reescrita por axiomas de corpo |
| `omega`   | aritmética linear inteira / racional |
| `blast`   | fechamento de congruência agressivo + reescrita |
| `trivial` | descarrega por reflexividade / imediato |

### Estrutura de prova {#proof-structure}

| Tática | Papel |
|--------|-------|
| `assumption`    | fecha o objetivo a partir de uma hipótese no escopo |
| `contradiction` | deriva falso a partir do conjunto de hipóteses |
| `induction x`   | indução estrutural em `x` |
| `cases x`       | análise de casos em `x` |
| `rewrite lemma` / `rewrite < lemma` | reescreve usando um lema (`<` opcional inverte a direção; `at h` opcional tem uma hipótese como alvo; `rw` é uma abreviação) |
| `unfold name`   | desdobra uma definição |
| `apply lemma`   | aplica um lema nomeado |
| `exact term`    | fecha com o termo fornecido |
| `intro` / `intros` | introduz hipóteses |

### Específicas de Cubical / HoTT {#cubical-hott-specific}

| Tática | Papel |
|--------|-------|
| `cubical`         | encaminha ao normalizador cubical |
| `category_simp`   | reescritas de teoria das categorias |
| `category_law`    | aplica leis categóricas automaticamente ao objetivo (`category_law<C>()`, sem argumento de nome de lei) |
| `descent_check`   | verifica uma propriedade do tipo descida |

### Combinadores {#combinators}

```
try { T } [else { T' }]      // tenta T, recorre a T' em caso de falha
repeat { T }                 // aplica T até o ponto fixo (repeat(n) limitado é reservado na EBNF)
first { T1; T2; ... }        // tenta alternativas em ordem, para no primeiro sucesso
all_goals { T }              // aplica T a todos os objetivos restantes
focus { T }                  // aplica T ao objetivo em foco (focus(n) é reservado na EBNF)
```

### Palavras-chave de prova estruturada {#structured-proof-keywords}

```
have   h : T by ...          // introduz uma suposição local com prova
show   goal                  // afirma o que estamos provando
suffices T by ...            // reduz a mostrar T
obtain (a, b) from ex        // desestrutura uma existencial
qed                          // fecha o objetivo atual (terminal)
```

Táticas de usuário estendem esse conjunto via a palavra-chave de
declaração `tactic` (veja **Extensibilidade de táticas** abaixo).

## `calc` — raciocínio equacional {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Verificação por máquina {#machine-checking}

Todo termo de prova — seja escrito à mão, produzido por uma tática ou
gerado a partir de um certificado SMT — chega ao **`verum_kernel`**, o
verificador confiável no estilo LCF. O núcleo reverifica o termo de prova
contra seu tipo declarado usando uma regra de tipagem por construtor de
`CoreTerm` — Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd /
PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient /
QuotIntro / QuotElim / Inductive / Elim / Axiom, além dos operadores de
Diakrisis ε/α + modais + coesivos (∫ ⊣ ♭ ⊣ ♯). A taxonomia completa de
regras enumera 38 regras de núcleo nomeadas (`KernelRule` em
`proof_tree.rs::full_list()`); veja [núcleo confiável](/pt-br/docs/architecture/trusted-kernel)
para a lista completa e os limites exatos de imposição (os nomes `HComp`
e `Glue` atualmente retornam `UnsupportedCubical`, e `replay_smt_cert`
valida o envelope do certificado e o hash da obrigação antes de retornar
`Err(KernelError.UnsupportedSmtCertificate)` — certificados SMT não são
confiados nem reproduzidos no núcleo). A reprodução portátil de provas fechadas
(`verum-native/1` e o opcional `verum-native-funext/1`) executa pelos
verificadores duais de substituição + NbE de `verum_proof`, e teoremas de
nível superior exatos (incluindo hipóteses de leis dependentes de rank-2
exclusivamente meta `fn<i: meta X>() -> E(...)` instanciadas via `law(j)`)
são elaborados através de `verum_source_proof`.

É por isso que as táticas ficam *fora* da base de computação confiável do
Verum — uma tática com defeito ou falha em construir um termo de prova ou
constrói um termo mal tipado que o núcleo rejeita; ela não consegue
infiltrar um teorema falso além dessa barreira.

`@verify(certified)` adicionalmente executa validação cruzada por meio de
uma técnica de verificação ortogonal (via `solve_cross_validate` em
`verum_smt::portfolio_executor`) e verificações de formação do núcleo.
Certificados nativos fechados de prova usam o formato `.vproof` /
`verum-native/1` reverificado via `verum check-proof`. Observe que
`verum export` suporta `typed-ir` e `owl2-fs` e recusa formatos de
assistentes de prova externos (Lean, Coq, Agda, Dedukti, Metamath) com
código de saída `106` antes de gravar quaisquer arquivos — veja
[Exportação de provas](./proof-export.md). Veja
**[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
para o conjunto completo de regras e
**[Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)** para
saber como resultados postulados são auditados em um corpus.

## Bytecode portador de provas {#proof-carrying-bytecode}

O formato VBC (Verum Bytecode) opcionalmente incorpora certificados de
prova junto ao bytecode (via `verum_smt::proof_carrying_code`). Um
consumidor do módulo pode:

- verificar as provas independentemente (sem executar novamente o compilador);
- confiar no certificado e pular a verificação;
- rejeitar o módulo se o certificado for inválido.

Isso possibilita a distribuição de bibliotecas verificadas cujos
consumidores podem auditar as provas offline.

## Construindo uma prova de baixo para cima {#building-a-proof-bottom-up}

1. Comece com `by auto` e veja até onde o SMT chega.
2. Se falhar, examine o contraexemplo.
3. Introduza lemas (`have h: T by ...`) que decomponham o problema.
4. Faça indução onde for necessário.
5. Chegue ao `qed`.

Fluxo típico de um usuário experiente: 60% das obrigações são `by auto`,
30% são `by induction X; auto`, 10% exigem trabalho real.

## Padrões comuns {#common-patterns}

### Indução estrutural sobre listas {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Análise de casos sobre tipos soma {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Contradição {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... derive um absurdo a partir de como len() é definido
        qed
    }
}
```

## Extensibilidade de táticas {#tactic-extensibility}

Usuários podem definir táticas personalizadas reutilizáveis com a
palavra-chave de declaração `tactic` (`tactic_decl` em
`grammar/verum.ebnf`). Observe que o despacho direto de busca de provas
para táticas personalizadas nomeadas a partir de `proof by custom_tactic()`
ainda não está conectado ao `verum verify` (veja
[DSL de táticas](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Veja **[DSL de táticas](./tactic-dsl.md)** para táticas parametrizadas,
álgebra de combinadores, primitivas de metaprogramação e a biblioteca
padrão de táticas (`core.proof.tactics`).

## Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification)**
  — quando recorrer a provas; o despacho de estratégias em duas camadas.
- **[Cubical & HoTT](/pt-br/docs/verification/cubical-hott)** — técnicas
  de prova para tipos de caminho.
- **[Axiomas de arcabouço](/pt-br/docs/verification/framework-axioms)** —
  postulados de resultados externos (Lurie HTT, Connes, Petz, …) com
  citações explícitas, consumidos por `apply` dentro de corpos de prova.
- **[Arquitetura → integração SMT](/pt-br/docs/architecture/smt-integration)**
  — como táticas invocam o solucionador.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**
  — o laço de verificação LCF que reverifica todo termo de prova que as
  táticas emitem; cada uma das 22 táticas da gramática fica fora da TCB
  porque a verificação do núcleo é a única barreira.
