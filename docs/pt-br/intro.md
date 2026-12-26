---
sidebar_position: 1
title: Introdução
description: Explore a plataforma da linguagem Verum — linguagem, execução, bibliotecas, ferramentas e verificação — e escolha um ponto de partida.
slug: "/pt-br/docs/intro"
locale: "pt-br"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# A plataforma da linguagem Verum {#the-verum-language-platform}

**Verum reúne uma linguagem de sistemas, um motor de execução, uma biblioteca padrão,
ferramentas de desenvolvimento e uma infraestrutura de verificação em uma única plataforma.** Sua
questão central de design é como fazer com que tipos, memória, dependências,
contratos e arquitetura cooperem ao longo de toda a vida de um programa.

Você pode começar com funções comuns, registros e correspondência de padrões.
Refinamentos expressam restrições sobre valores; contextos nomeiam dependências;
contratos e provas permitem declarar e verificar propriedades mais fortes. A
ambição da plataforma é conectar essas camadas de forma tão estreita que uma
afirmação sobre um sistema possa ser rastreada tanto até sua implementação quanto
até sua validação.

## Verum em 30 segundos {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Salve isto como `order.vr` e execute `verum run --interp order.vr`
(`--interp` é uma abreviação para `--tier interpret`, imprimindo
`Order 1 paid: 42`) ou `verum verify order.vr` para descarregar estaticamente os
refinamentos de `Positive`. Uma única forma unificada `type ... is`
abrange tipos de refinamento, registros e tipos soma; `implement` associa
métodos; `match` verifica exaustividade; `print(f"...")` formata e
escreve a saída sem sintaxe de macro.

## Escolha um ponto de partida {#choose-a-starting-point}

| Seu objetivo | Comece aqui | Continue com |
|--------------|-------------|--------------|
| Vindo de Rust, TypeScript, Go ou C++ | [Modelo mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model) | [Guias de migração](/pt-br/docs/migrating/from-rust) |
| Executar um programa | [Instalação](/pt-br/docs/getting-started/installation) | [Sua primeira hora](/pt-br/docs/getting-started/first-hour) |
| Aprender a sintaxe | [Tour pela linguagem](/pt-br/docs/getting-started/tour) | [Referência da linguagem](/pt-br/docs/language/overview) |
| Construir uma aplicação | [Estrutura do projeto](/pt-br/docs/getting-started/project-structure) | [Biblioteca padrão](/pt-br/docs/stdlib/overview) |
| Adicionar verificações de corretude | [Tipos de refinamento](/pt-br/docs/language/refinement-types) | [Contratos](/pt-br/docs/verification/contracts) |
| Entender a execução | [Níveis de execução](/pt-br/docs/architecture/runtime-tiers) | [Pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline) |
| Investigar um diagnóstico | [Diagnósticos](/pt-br/docs/reference/diagnostics) | [Referência da CLI](/pt-br/docs/reference/cli-commands) |

## Como as camadas se integram {#how-the-layers-fit-together}

### Linguagem e dados {#language-and-data}

Registros, tipos soma e correspondência exaustiva modelam seu domínio. Protocolos
e genéricos expressam comportamento reutilizável. `List`, `Map`, `Set` e `Text`
fornecem um vocabulário comum de coleções, enquanto `Result` e `Maybe`
representam operações falíveis e valores opcionais.

Comece com [tipos](/pt-br/docs/language/types) e depois explore
[protocolos](/pt-br/docs/language/protocols) e
[genéricos](/pt-br/docs/language/generics). Nomes de tipos qualificados identificam o
módulo que detém uma declaração; dois registros com campos idênticos ainda
podem ser tipos diferentes.

### Execução e memória {#execution-and-memory}

O compilador rebaixa o código-fonte para bytecode Verum. O interpretador executa
esse bytecode diretamente, enquanto o LLVM AOT o compila para um programa nativo.
Use modos explícitos ao comparar comportamentos:

```bash
verum run --tier interpret events.vr   # abreviação: verum run --interp events.vr
verum run --tier aot events.vr         # abreviação: verum run --aot events.vr
```

`--interp` e `--aot` são abreviações para `--tier interpret` e `--tier aot`.
Os modos compartilham uma linguagem e uma representação intermediária, mas sua
cobertura de implementação deve ser avaliada para a carga de trabalho que você utiliza.
O [guia de execução](/pt-br/docs/architecture/runtime-tiers) explica a seleção de
modos e suas limitações.

Qualificadores de referência descrevem a política de acesso e de verificação. Eles são
independentes do modo de execução e da posse ou liberação de recursos.
Leia o [guia de referências](/pt-br/docs/language/references) antes de depender de um
qualificador de referência para expressar uma garantia de tempo de vida.

### Dependências, concorrência e bibliotecas {#dependencies-concurrency-and-libraries}

A cláusula `using [...]` de uma função nomeia os contextos de que ela precisa. Isso torna
dependências como registro de logs e relógios parte de sua interface. Consulte o
[sistema de contextos](/pt-br/docs/language/context-system).

APIs assíncronas também possuem contratos de execução. Na implementação atual,
chamar uma função assíncrona inicia seu corpo imediatamente; não assuma que
passar um resultado já computado para um invólucro de timeout ou cancelamento
torna a operação original interrompível. O
[guia de assincronia](/pt-br/docs/language/async-concurrency) explica os limites das operações.

A [biblioteca padrão](/pt-br/docs/stdlib/overview) abrange coleções fundamentais,
E/S, concorrência e módulos de aplicação. Use a referência e o status documentado
de cada módulo para avaliar sua API e os caminhos suportados.

### Contratos, provas e arquitetura {#contracts-proofs-and-architecture}

Refinamentos colocam predicados sobre tipos. Contratos expressam requisitos e
pós-condições. As configurações de verificação determinam se uma obrigação é
verificada durante a execução, descarregada estaticamente ou acompanhada por um
certificado. Verificações em tempo de execução têm um custo em tempo de execução; garantias de prova dependem
da propriedade, dos construtos suportados e das premissas declaradas.

Leia [contratos](/pt-br/docs/verification/contracts) para propriedades em nível
de aplicação, [provas](/pt-br/docs/verification/proofs) para trabalho explícito com provas
e o [núcleo confiável](/pt-br/docs/architecture/trusted-kernel) para a
fronteira de verificação. A verificação de uma propriedade não certifica, por si só,
o compilador, as bibliotecas ou o ambiente de implantação.

[Arquitetura como tipos](/pt-br/docs/architecture-types) estende a mesma ideia
a capacidades, dependências e invariantes de fronteira. Declarações arquiteturais
e seu status no ciclo de vida tornam a estrutura pretendida inspecionável.

### Ferramentas e o ciclo de desenvolvimento {#tools-and-the-development-loop}

A CLI reúne compilação e execução com comandos para
formatação, testes e análise. Para um workspace local integrado com
editor, visão de arquitetura do código-fonte e resultados de execução
vinculados ao código-fonte, inicie o **Verum Studio** com `verum studio .`
(veja a [visão geral do Studio](/pt-br/studio) e o
[manual do Studio](/pt-br/docs/tooling/studio)).
A integração com editores utiliza o servidor de linguagem. Comece com as
[ferramentas da CLI](/pt-br/docs/tooling/cli),
[suporte a editores](/pt-br/docs/tooling/lsp) ou a
[referência de comandos](/pt-br/docs/reference/cli-commands).

## Implementação atual {#current-implementation}

**Limitações conhecidas:** a cobertura do interpretador e do AOT nativo
não é intercambiável. A destruição nativa de recursos e algumas
combinações de tipos genéricos e invocáveis importados ainda possuem lacunas de
corretude em aberto. A presença de uma API, uma verificação de tipos bem-sucedida ou uma execução
aprovada no interpretador não estabelecem que o mesmo programa esteja pronto para uma
implantação nativa. Consulte o [guia de execução](/pt-br/docs/architecture/runtime-tiers)
e [referências](/pt-br/docs/language/references) para os contratos afetados.

Para uma avaliação concreta, registre a versão da cadeia de ferramentas, o alvo,
o modo de execução e as configurações; exercite os caminhos de sucesso e de falha do programa
nessa configuração. Verifique a saída observável e o comportamento dos recursos,
bem como o código de saída do processo. Mantenha essas verificações junto com a
aplicação para que mudanças na cadeia de ferramentas possam ser avaliadas em relação aos
mesmos requisitos.

Confiabilidade industrial é o objetivo de engenharia da plataforma. A prontidão é
uma propriedade de uma configuração suportada e de uma carga de trabalho validada, com
limites explícitos e evidências por trás das garantias das quais você depende.
