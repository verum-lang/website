---
sidebar_position: 7
title: Glossário
description: "Documentação do Verum: Glossário."
locale: "pt-br"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/pt-br/docs/reference/glossary"
---

# Glossário {#glossary}

Termos que aparecem ao longo da documentação do Verum, com seus
significados precisos.

## Início rápido {#quick-start}

Veja quatro termos fundamentais do Verum juntos em um trecho executável: um
tipo de refinamento (`Score`), um tipo soma (`Outcome`), teste de padrão (`is`) e
um avaliador puro:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Tipo afim (Affine type)** — Um tipo cujos valores podem ser usados no
máximo uma vez; o compilador proíbe a duplicação, mas permite o descarte.
Declarado com `type affine T is ...`.

**AOT** — Compilação Ahead-of-Time. O backend LLVM do Verum que produz
binários nativos. Nível 1 do modelo de execução de dois níveis.

**Aliasing** — Múltiplas referências para o mesmo valor. As regras do
Verum permitem: qualquer quantidade de referências imutáveis (`&T`), ou
exatamente uma mutável (`&mut T`).

**Atributo (Attribute)** — Uma anotação em tempo de compilação escrita
com o prefixo `@`, como `@derive(Clone)` ou `@verify(formal)`.

## C {#c}

**Capacidade (Capability)** — (1) No sistema de contextos, uma dependência
ou permissão declarada em tempo de execução (como `Database` ou
`Database with [Read]`) fornecida via `provide` e solicitada via
`using [...]`. (2) No CBGR, um de oito bits que indicam as operações
permitidas de uma referência (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`,
`REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`), sujeito a atenuação monotônica.

**CBGR** — Referências geracionais baseadas em capacidades
(Capability-Based Generational References). O mecanismo padrão de
segurança de memória do Verum, visando uma sobrecarga de verificação em
tempo de execução de `< 15 ns` por desreferência.

**Cog** — Um pacote Verum. Arquivo distribuível contendo VBC,
metadados e certificados de prova opcionais.

**Propriedade computacional (Computational property)** — Uma classificação de
efeitos colaterais em tempo de compilação inferida pelo verificador de tipos
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`) com sobrecarga
zero em tempo de execução. Distinta de contextos em tempo de execução
(`using [...]`); o Verum não possui efeitos algébricos.

**Contexto (Context)** — Uma interface declarada de dependência em tempo de
execução solicitada via `using [...]` e fornecida via `provide`. Substitui
variáveis globais e locais de thread (thread-locals).

**Contrato (Contract)** — Uma especificação de função ou laço: `requires`,
`ensures` (ou `where ensures`), `invariant` de laço e `decreases`.

**Cúbica (Cubical)** — Teoria de tipos cúbica. A base do Verum para
tipos de caminho e tipos indutivos superiores com univalência
computacional.

## D {#d}

**Tipo dependente (Dependent type)** — Um tipo que depende de um valor.
Tipos Π (tipos de função cujo retorno depende de um argumento), tipos Σ
(pares cujo segundo elemento depende do primeiro) e tipos de caminho.

**Derive** — Geração automática de implementações de protocolo via
`@derive(P)`.

## E {#e}

**Época (Epoch)** — Uma versão adicional verificada em relação aos
metadados de alocação em snapshots de referência CBGR. Épocas avançam
por meio de operações explícitas, não por um relógio periódico. O
esgotamento de geração de alocação é tratado separadamente. Veja
[Gerenciamento de memória](/pt-br/docs/stdlib/mem).

**Análise de escape (Escape analysis)** — Inferência em tempo de
compilação para determinar se uma referência pode sobreviver ao escopo
que a produziu. Usada para promover `&T` para `&checked T`.

**Modo de execução (Execution mode)** — Interpretador (interpretação
direta de VBC, inicialização instantânea) ou AOT (VBC rebaixado via
LLVM para CPU, ou MLIR para código `@device(gpu)`). O Verum não possui
um nível JIT. Veja **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)**.

**Nível de execução (Execution tier)** — Um dos dois níveis de compilação e
execução do Verum: **Nível 0** (interpretador direto de bytecode VBC) e
**Nível 1** (compilação nativa AOT via LLVM). Independente do nível de
referência. Veja **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Referência de 32 bytes para tipos sem tamanho fixo (fatias,
`dyn`).

**FFI** — Foreign Function Interface (Interface de Função Estrangeira).
Blocos `ffi Name { ... }` portadores de contratos e declarações `@extern(...)`
com suporte às convenções de chamada `"C"`, `"stdcall"`, `"fastcall"`,
`"sysv64"`, `"system"`, `"interrupt"` e `"naked"`. Veja **[Linguagem → FFI](/pt-br/docs/language/ffi)**.

## G {#g}

**Geração (Generation)** — Um contador de 32 bits no cabeçalho CBGR de
uma alocação, incrementado na liberação. Uma referência com geração
obsoleta é rejeitada.

**Genérico (Generic)** — Um tipo ou função parametrizado por tipos,
valores constantes, tempos de vida, kinds ou contextos.

## H {#h}

**HIT** — Higher-Inductive Type (Tipo Indutivo Superior). Um tipo soma
com construtores de caminho — ou seja, construtores que produzem
igualdades, não apenas valores.

**HoTT** — Homotopy Type Theory (Teoria de Tipos Homotópica). A família
de teorias de tipos na qual tipos de caminho e univalência são cidadãos
de primeira classe. O Verum implementa um fragmento cúbico.

## I {#i}

**Compilação incremental (Incremental compilation)** — Recompilar apenas
as funções cujo código-fonte ou dependências mudaram. O modo padrão do
Verum.

**Invariante (Invariant)** — Uma propriedade que vale em toda iteração
de um laço, declarada com a cláusula `invariant`.

**`is`** — Palavra-chave reservada. Usada em `type T is ...` e como
operador de teste de padrão / tipo.

## L {#l}

**Tipo linear (Linear type)** — Um tipo cujos valores devem ser usados
exatamente uma vez. Mais restritivo que um tipo afim.

**LSP** — Language Server Protocol. `verum lsp` implementa o LSP 3.17.

## M {#m}

**Meta-função (Meta function)** — `meta fn` — uma função executada em
tempo de compilação.

**Módulo (Module)** — Um arquivo `.vr` ou um diretório com `mod.vr`.
Importado com `mount`.

## N {#n}

**Nursery** — Um escopo de concorrência estruturada. Detém a posse de um
conjunto de tarefas; não retorna até que todas tenham sido aguardadas
(joined) ou canceladas.

## O {#o}

**Obrigação (Obligation)** — Um requisito de prova gerado pelo
verificador, como "provar que `xs[i]` está dentro dos limites" ou
"provar que a pós-condição é válida".

**Regra de órfãos (Orphan rule)** — Coerência de implementação de
protocolos entre cogs: um `implement P for T` só é válido se `P` ou
`T` pertencer ao cog que o define.

## P {#p}

**Tipo de caminho (Path type)** — `Path<A>(a, b)` — uma prova de que
`a` e `b` são iguais no tipo `A`, tratada como dado que pode ser
transportado.

**Portfólio (verificação) (Portfolio (verification))** — Executar
múltiplos adaptadores de resolvedores em paralelo sobre a mesma
obrigação e realizar validação cruzada.

**Protocolo (Protocol)** — O termo do Verum para o que outras linguagens
chamam de trait ou interface. Declarado como `type P is protocol { ... };`.

## R {#r}

**Nível de referência (Reference tier)** — Um dos três níveis de segurança de
referência CBGR do Verum: **Nível 0** (`&T` / `&mut T`, referência CBGR
gerenciada padrão com meta de validação `< 15 ns`), **Nível 1** (`&checked T`
/ `&checked mut T`, referência comprovadamente segura quanto a escape pelo
compilador com verificação em tempo de execução de `0 ns`) e **Nível 2**
(`&unsafe T` / `&unsafe mut T`, referência não verificada com sobrecarga de
`0 ns` exigindo prova manual de segurança). Independente do nível de execução.

**Tipo de refinamento (Refinement type)** — Um tipo acrescido de um
predicado que todo valor deve satisfazer: `Int { self > 0 }`.

**Reflexão de refinamentos (Refinement reflection)** — Extensão do
vocabulário de refinamentos tornando predicados puros do usuário
disponíveis como definições SMT.

## S {#s}

**Honestidade semântica (Semantic honesty)** — A regra do Verum segundo
a qual os nomes dos tipos descrevem o significado, não a implementação:
`List` (não `Vec`), `Text` (não `String`).

**SMT** — Satisfiability Modulo Theories (Satisfatibilidade Módulo
Teorias). A classe de resolvedores para os quais o backend de
verificação do Verum despacha obrigações. No nível da linguagem, o Verum
não se vincula a um resolvedor SMT específico; a implementação despacha
obrigações para adaptadores de resolvedores por trás do roteador de
capacidades.

**SSA** — Static Single Assignment form (forma de atribuição única
estática). Usada pela análise do CBGR.

**Concorrência estruturada (Structured concurrency)** — Concorrência
organizada em escopos léxicos (nurseries) que detêm os tempos de vida
de suas tarefas.

## T {#t}

**Tarefa (Task)** — Uma unidade de execução assíncrona. Iniciada com
`spawn`; aguardada via um `JoinHandle`.

**Teorema (Theorem)** — Uma afirmação provada declarada com a
palavra-chave `theorem`.

**Interoperabilidade de teorias (Theory interop)** —
`core.theory_interop`, o módulo da biblioteca padrão voltado à pesquisa
que organiza teorias representadas formalmente como objetos em um
∞-topos, traduz entre elas via extensões de Kan e audita a coerência
por meio de condições de descida.

**ThinRef** — Referência de 16 bytes para tipos com tamanho conhecido.

**Nível (Tier)** — Veja "Nível de execução" e "Nível de referência".

**Transporte (Transport)** — Mover um valor ao longo de um caminho no
nível de tipos. Operação fundamental na teoria de tipos cúbica.

## U {#u}

**Univalência (Univalence)** — O axioma "equivalência de tipos é
igualdade de tipos". O Verum o implementa computacionalmente em seu
fragmento cúbico.

## V {#v}

**V-LLSI** — Verum Low-Level System Interface (Interface de Sistema de
Baixo Nível do Verum). Camada de núcleo sem FFI.

**VBC** — Verum Bytecode. A representação intermediária unificada do
compilador. Todo nível é executado sobre o VBC.

**VCS** — Verum Conformance Suite (Suíte de Conformidade do Verum). A
suíte abrangente de testes da linguagem em `vcs/`.
