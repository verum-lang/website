---
id: "page:/pt-br/blog/verum-examined"
slug: "/pt-br/blog/verum-examined"
title: "Por que a Verum aceita a porta zero em um lugar e a rejeita em outro"
description: "Compare duas chamadas da biblioteca padrão, detecte um erro em 65535 e veja por que um verificador pode aceitar uma função que rejeita todas as portas."
publishedAt: "2026-04-17"
authors: ["Equipe Verum"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "pt-br"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Por que a Verum aceita a porta zero em um lugar e a rejeita em outro {#verum-examined-making-program-intent-checkable}

[Blog de Engenharia da Verum](/pt-br/blog) · 1 / 3 · *Publicado em 2026-04-17 · Equipe Verum*

Zero funciona em uma parte da biblioteca padrão da Verum e falha em outra. Construa um endereço de socket IPv4 com porta zero e você consegue ler zero de volta. Passe o mesmo inteiro para o analisador de configuração de shell e você recebe um erro. Qual deles um validador deve seguir?

Queremos um campo de configuração que nomeie uma **porta fixa**. Isso nos dá uma regra precisa. Aceitar todo inteiro de 1 a 65535 e rejeitar todo o resto. Vamos comparar uma pequena implementação com a biblioteca, introduzir um erro de um dígito e, em seguida, entregar ao verificador uma implementação muito pior que ele ainda consegue provar correta.

## Qual operação aceita zero? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) constrói um endereço. Seu intervalo inclui zero. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) recebe um inteiro e retorna um `Result`. Seu limite inferior é um. Podemos chamar ambos sem abrir um socket.

Salve isto como `ports.vr`. A primeira linha coloca o arquivo em [modo script](/pt-br/docs/getting-started/script-mode), para que as chamadas possam ficar ao lado das declarações de função.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

A asserção do endereço passa. O interpretador imprime estas linhas e encerra com sucesso.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Por que fornecer `expected` quando já temos duas implementações para comparar? Se ambas por acaso aceitassem zero, elas concordariam entre si e violariam a regra de configuração. Cada asserção compara sua resposta com a decisão escrita no caso de teste.

## A última linha antes da falha na asserção {#verification-results-have-different-meanings}

Apenas em `valid_port`, altere `n < 65536` para `n < 65535`. Execute os mesmos comandos. Ambas as expressões têm o tipo `Bool`, portanto `check` continua tendo sucesso. O interpretador chega até este par de linhas.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

A segunda asserção em `sample` falha e o processo encerra com código 1. A linha ausente para 65536 importa ao ler um relatório de testes. Esse caso está presente no arquivo, mas esta execução nunca chegou até ele. Restaure a comparação original.

## Peça a entrada que viola a regra {#types-and-contracts-make-requirements-inspectable}

Coloque o predicado em seu próprio arquivo, `policy.vr`. Escreva a [pós-condição](/pt-br/docs/verification/contracts) usando os limites inclusivos do requisito. Mantenha o limite superior exclusivo no corpo.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

O relatório de verificação mostra `1 proved`. Para procurar uma violação, o verificador precisa de um inteiro para o qual o corpo e a pós-condição discordem. Nos inteiros, o maior valor estritamente abaixo de 65536 é 65535. Na outra ponta, o menor inteiro acima de zero é um. As expressões concordam em todo o intervalo e fora dele.

Faça a mesma edição no corpo de `policy.vr`, deixando `ensures` intacto. Desta vez `verify` encerra com uma falha e fornece o seguinte contraexemplo.

```text
n = 65535
result = false
```

O verificador não recebeu nenhuma lista de portas de amostra. Sua entrada foi uma função e uma afirmação sobre o valor que ela retorna. Um tempo limite esgotado ou um relatório sem obrigações deixaria essa afirmação sem resolução.

## Uma função verificada que rejeita todas as portas {#packages-and-foundations-need-an-auditable-trust-boundary}

Um comentário de revisão plausível é “garanta que toda porta aceita esteja dentro do intervalo”. Experimente exatamente esse requisito em `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

O relatório diz novamente `1 proved`. Leia `!result || …` da esquerda para a direita. Sempre que a função rejeita uma porta, o primeiro termo já é verdadeiro. Não há nenhuma entrada em que o segundo termo precise fazer qualquer trabalho.

Substitua apenas `!result ||` por `result ==` e verifique o arquivo novamente. Com a regra bidirecional original, nossa execução encontrou `n = 1` e `result = false`. Qualquer inteiro no intervalo permitido exporia o mesmo defeito.

## O que manter na suíte de testes {#dependencies-computation-and-architecture-answer-different-questions}

Mantenha o caso zero ao lado das duas chamadas da biblioteca. Ele registra qual API corresponde a este campo. Mantenha o caso 65535 porque ele distingue os dois limites superiores. E, ao revisar um novo contrato, tente substituir o corpo por uma constante. Se a prova ainda passar, verifique qual direção do requisito você escreveu.

A prova para `policy.vr` cobre o predicado de inteiros. O script verifica o analisador em sete entradas. Nenhum dos dois exercícios analisa uma string de configuração nem tenta fazer bind em um endereço. Uma verificação de implantação ainda precisa tentar o bind real e lidar com uma porta ocupada.

[O próximo artigo](/pt-br/blog/architecture-as-types) pergunta quando um escritor pode confirmar uma alteração. [O terceiro](/pt-br/blog/ai-agents-tests-and-proofs) examina uma alteração que preserva todas as saídas enquanto viola uma condição em uma chamada.
