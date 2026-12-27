---
sidebar_position: 8
title: Verificação Diferencial de Núcleos
description: "Verificação direta e por NbE de provas, um invólucro de políticas baseado em manifesto e o escopo da verificação entre implementações."
slug: "/pt-br/docs/verification/two-kernel-architecture"
locale: "pt-br"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Verificação Diferencial de Núcleos {#differential-kernel-verification}

O registro da Verum executa múltiplos mecanismos de verificação sobre o mesmo
certificado. O verificador direto e o verificador NbE utilizam algoritmos
diferentes. O slot `kernel_v0` encapsula o verificador direto com verificações
adicionais de manifesto e de política metateórica. Essa distinção determina
quais tipos de defeitos compartilhados uma comparação pode expor.

## Início rápido {#quick-start}

Verifique uma identidade aritmética fechada que tanto o verificador por substituição quanto o verificador NbE do Verum validam de forma idêntica:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Por que múltiplos núcleos? {#1-why-multiple-kernels}

Implementações independentes podem divergir devido a um defeito de
substituição, conversão, tipagem ou tratamento de universos. Compará-las em
certificados válidos e inválidos torna essas divergências reproduzíveis.
A concordância não descarta um erro compartilhado de especificação, um defeito
em um auxiliar compartilhado ou um caso não exercitado.

A unidade de comparação é um certificado no fragmento suportado, e não cada
recurso representado pela crate mais ampla `verum_kernel`. Um resultado deve
identificar as implementações participantes e informar se suas verificações
foram concluídas dentro dos limites selecionados.

## 2. O núcleo da base confiável — Algoritmo A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` verifica uma linguagem `Term` em índices de de
Bruijn com funções dependentes, pares dependentes, expressões de nível de
universo e tipos de identidade com o eliminador de transporte implementado.
Ele executa deslocamento/substituição explícitos e verificação de conversão.

Um `Certificate` fechado contém o termo e o seu tipo reivindicado.
`Certificate::verify` verifica o tipo reivindicado e o termo no contexto
vazio. Nós arbitrários de SMT, refinamento, cúbicos e de axiomas de framework
não fazem parte desta linguagem. Consulte a [referência de regras](./trusted-kernel.md).

## 3. O núcleo NbE — Algoritmo B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` verifica a mesma linguagem de termos usando
Normalização por Avaliação (*Normalisation by Evaluation*, NbE). Os termos são
avaliados para valores e clausuras; a citação (*quotation*) reconstrói formas
normais para comparação.

Os algoritmos de avaliação e de tratamento de vinculadores diferem daqueles do
verificador direto. As implementações compartilham sintaxe, representações de
nível e tipos de erro, incluindo auxiliares de nível. Portanto, um defeito na
normalização compartilhada de universos pode afetar ambos. “Algoritmo
diferente” é uma propriedade de engenharia útil, não uma afirmação de
independência completa entre implementações.

## 4. O verificador de manifesto kernel_v0 — Algoritmo C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` executa as seguintes operações:

1. Chama `Certificate::verify`, o verificador direto.
2. Verifica a política de status de descarga do manifesto de bootstrap.
3. Verifica os requisitos de metateoria declarados contra um teto configurado.
4. Verifica os resultados correspondentes do despacho estrito de intrínsecos.

Esse invólucro pode detectar desvios de manifesto ou de política. Ele não
pode refutar de forma independente um veredicto de termo incorreto já
compartilhado com sua primeira etapa. Tampouco compila e executa o corpus de
bootstrap em linguagem Verum como um verificador de provas separado. O rótulo
“Algoritmo C” nomeia um slot do registro, não uma terceira implementação
independente de conversão.

A autoridade está visível em
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. A porta diferencial {#5-the-differential-gate}

Execute a partir de um checkout da Verum com o binário pretendido selecionado:

```bash
verum audit --differential-kernel --format json
```

A auditoria usa a bateria canônica de `verum_kernel::canonical_battery`. O
registro relata aceitação unânime, rejeição unânime ou discordância com os
diagnósticos dos verificadores participantes. A bateria inclui casos de
rejeição esperados: aceitar toda entrada é um defeito, não uma auditoria
bem-sucedida.

`verum check-proof file.vproof` usa o verificador direto. Ele não executa
implicitamente todo o registro. Consumidores que exigem múltiplas
verificações devem invocar o perfil de comparação selecionado e reter seu
resultado.

Um erro de um verificador pode refletir entrada não suportada, um limite de
recursos ou uma restrição de política. Investigue o desfecho concreto antes de
afirmar que outro verificador aceitou um teorema inválido. Um certificado mal
formado e uma proposição matemática falsa também são afirmações distintas.

## 6. Camada de fuzzing por mutação {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

A auditoria por mutação explora alterações em certificados-semente e retém
contraexemplos à concordância. A cobertura depende do corpus de sementes, das
operações de mutação e do orçamento. Uma discordância minimizada é evidência
útil de regressão; a ausência de discordância não é verificação exaustiva do
cálculo ou de suas implementações.

Para a comparação entre linguagens:

```bash
verum audit --differential-lean-checker --format json
```

Isso executa um verificador de referência executável da Verum escrito em
Lean. Isso é diferente de provar que o verificador é sólido em Lean, e
diferente novamente de exportar cada prova da Verum como uma derivação na
própria teoria de tipos do Lean.
Consulte [o protocolo de comparação com Lean](../architecture/differential-lean-checker.md).

## 7. Pino de vivacidade — a verificação da própria auditoria {#7-liveness-pin-the-audit-s-own-check}

Um verificador deliberadamente sempre-aceitante é um dublê de teste útil: ele
deve discordar nos controles de rejeição. Isso verifica que o arcabouço compara
resultados reais. Controles positivos adicionalmente impedem que uma
implementação quebrada que sempre rejeita pareça bem-sucedida.

Mantenha esses controles separados da autoridade de produção. Um dublê de teste
pode exercitar a auditoria; ele nunca deve contribuir com um voto que autorize
um teorema.

## 8. Por que isso importa na prática {#8-why-this-matters-in-practice}

Para um sistema de gerenciamento de teorias, um recibo de comparação
identifica um artefato, os mecanismos que o verificaram, seus resultados e
qualquer discordância. Ele dá suporte a relatórios de regressão precisos e à
reverificação após uma atualização de verificador. O
[perfil do Noesis](./knowledge-systems.md) mantém essa evidência separada das
suposições de fundamentação e das afirmações de tradução.

Essa técnica tem precedentes. A própria documentação do Lean descreve
implementações independentes de verificadores; a contribuição da Verum deve ser
julgada por sua cobertura implementada e integração útil, em vez de uma
afirmação de que outros sistemas carecem de verificação independente.
[Documentação do núcleo do Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. A delegação de confiança {#9-the-trust-delegation}

Cada certificado aceito permanece condicionado à corretude do verificador
selecionado, do decodificador e do ambiente de execução. Comparar algoritmos
reduz a exposição a alguns erros de implementação. Isso não remove código
compartilhado, dependências de compilador ou de hardware, e não prova
correspondência entre o enunciado formal e a afirmação externa pretendida.

Entradas de manifesto e citações de framework documentam suposições
adicionais; elas não podem substituir uma derivação ausente. Mantenha
distintas a verificação de provas, os inventários de suposições e a evidência
de preservação na compilação.

## 10. Contrato de auto-hospedagem {#10-self-hosting-contract}

Um verificador auto-hospedado precisaria de uma implementação executável em
Verum, de um caminho de bootstrap/compilador fixado e de testes de comparação
sobre a mesma linguagem de certificados. Sua própria compilação e metateoria
ainda exigiriam um argumento explícito de confiança. O invólucro de manifesto
existente não estabelece essas propriedades ao ler declarações escritas em
Verum.

## 11. Referências cruzadas {#11-cross-references}

- [Regras de termos de prova](./trusted-kernel.md)
- [Fronteiras de confiança do núcleo](../architecture/trusted-kernel.md)
- [Protocolo diferencial em processo](../architecture/three-kernel-differential.md)
- [Reprodução de provadores externos](../architecture/external-prover-verification.md)
- [Perfil de verificação para sistemas de conhecimento](./knowledge-systems.md)
