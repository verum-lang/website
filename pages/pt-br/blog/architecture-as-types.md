---
id: "page:/pt-br/blog/architecture-as-types"
slug: "/pt-br/blog/architecture-as-types"
title: "O cache diz 42. O que sobrevive a uma reinicialização?"
description: "Mova uma linha em um teste Verum para confirmar uma escrita cedo demais. Depois, perca apenas a chave da requisição e veja por que uma nova tentativa criaria a versão 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "pt-br"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# O cache diz 42. O que sobrevive a uma reinicialização? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog de Engenharia Verum](/pt-br/blog) · 2 / 3 · *Publicado em 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Essa linha vem de um teste Verum que falhou. Um cliente recebeu a confirmação da versão 42. Uma leitura pelo cache retornaria 42. Um leitor com acesso apenas à linha confirmada obteria 41.

Basta uma linha de código para produzir essa discrepância. Vamos mover a confirmação para antes do commit e, em seguida, tentar uma segunda alteração que preserva o documento, mas perde a informação necessária para tratar uma nova tentativa. O experimento é executado inteiramente em memória. Nós escolhemos exatamente qual estado sobrevive a cada interrupção.

## O que foi prometido ao cliente? {#start-with-questions-the-system-must-answer}

Considere um documento e um escritor. A versão 41 contém `"red"`. Uma requisição com a chave 7 pede para substituí-la por `"blue"`. Não há edições posteriores. Queremos três coisas.

- Assim que o cliente receber sucesso, a recuperação deve retornar a versão 42 com o corpo `"blue"`.
- Se o cliente perder a resposta, tentar novamente uma requisição já confirmada com a mesma chave e o mesmo corpo deve reutilizar a versão 42. A mesma chave com conteúdo diferente deve gerar um conflito.
- No caminho sem interrupções, o cliente deve de fato receber uma resposta. O silêncio tornaria a primeira condição fácil demais de satisfazer.

Modelaremos um commit atômico da versão, da chave e do corpo. O cache mantém a linha proposta. Apenas `saved` sobrevive a uma interrupção simulada. O cliente mantém sua própria observação, `ack`, de modo que uma falha do escritor não possa apagar uma promessa que o cliente já recebeu.

## Pare em três pontos da escrita {#architectural-analysis-has-a-model-boundary}

Em um diretório vazio, crie `tests/recovery.vr`. Cada chamada a `probe` pergunta o que dois leitores veriam se a escrita parasse ali. A execução então continua para que a mesma execução cubra o próximo ponto de interrupção. A função de nova tentativa recebe apenas a linha sobrevivente e a requisição recebida. Seu resultado descreve o que fazer em seguida.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

O interpretador imprime três linhas e encerra com sucesso.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Observe as duas primeiras linhas. Um cliente aguardando uma resposta vê a mesma coisa nos dois casos. O mesmo vale para um leitor usando o cache. No entanto, uma nova tentativa precisa realizar um trabalho diferente. Antes do commit, ela deve acrescentar a versão 42. Depois do commit, deve reutilizar a 42. Um teste que verifica apenas o número retornado pela nova tentativa poderia deixar passar essa distinção. É por isso que as asserções verificam tanto a variante quanto sua carga útil, `Append(42)` ou `Reuse(42)`.

## Faça uma leitura do cache dar uma falsa garantia {#three-axes-three-different-obligations}

Mova `ack = true;` do final de `main` para logo antes de `probe("queued", cache, saved, ack);`. Mantenha as duas sondagens seguintes e execute os comandos novamente.

O código-fonte ainda passa por `check`. O interpretador imprime a linha no topo deste artigo e encerra com código 1. A asserção sobre `warm` é bem-sucedida. A primeira asserção dentro de `if ack` falha porque `cold` ainda é 41. Esse é o intervalo exato em que uma resposta bem-sucedida pode sobreviver aos dados que ela descreve.

Para manter isso como um [teste de projeto](/pt-br/docs/tooling/testing), adicione um arquivo chamado `Verum.toml` ao lado do diretório `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

O executor encontra um teste de arquivo completo. Com a resposta antecipada, ele relata uma falha em `probe`. Retorne a linha à sua posição original e execute o teste novamente. Ele deve relatar uma aprovação. Um manifesto ausente interrompe a descoberta antes que o programa seja executado.

## Perca apenas a chave {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Partindo da versão aprovada, substitua `saved = cache;` por `saved = Row { version: 42, key: 6, body: "blue" };`. Execute o interpretador novamente. As duas primeiras linhas impressas parecem exatamente iguais às da execução aprovada. A asserção que espera `Reuse(42)` agora falha.

A linha sobrevivente carrega a chave da requisição anterior. Quando a chave 7 chega novamente, `retry` segue o primeiro ramo e propõe `Append(43)`. Mesmo um leitor novo verificando a versão e o corpo não teria percebido a chave perdida. Essa é uma razão para confirmar o registro da requisição junto com o seu resultado.

Restaure a atribuição e experimente remover `ack = true;` por completo. Todas as três chamadas a `probe` terminam. O `assert(ack)` final falha. Essa última asserção verifica o caminho específico de sucesso neste programa. Um limite para o tempo que um cliente real deve esperar precisaria de um teste separado.

## O que uma declaração arquitetural estabelece? {#what-the-compiler-actually-checks}

As duas alterações acima dizem respeito à ordem das operações e ao conteúdo de uma linha. Você pode fazer ambas mantendo exatamente a mesma permissão de escrita. Para ver o escopo de um [tipo arquitetural](/pt-br/docs/architecture-types/primitives), salve a declaração a seguir separadamente como `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

No array `modules`, encontre `example.publisher`. Seu indicador `annotated` é verdadeiro, e `shape.requires` registra acesso de escrita ao banco de dados chamado `versions`. Esse arquivo passa sem nenhuma implementação de escritor.

Altere `Lifecycle.Definition` para `Lifecycle.Theorem("1.0")` e execute o comando novamente. O verificador relata `CveIncomplete`. Esse ciclo de vida exige uma testemunha construtiva, uma estratégia de verificação e um artefato executável. Alterar apenas o rótulo não fornece nenhum deles. Você ainda precisa especificar qual propriedade do escritor a evidência deve estabelecer.

## Onde interromper um escritor real {#the-direction-less-annotation-stronger-correspondence}

No modelo, uma única atribuição torna toda a linha recuperável. Em um teste real de armazenamento, identifique a operação cujo contrato promete esse resultado para a falha que lhe interessa. Pause o escritor em qualquer um dos lados dessa operação. Registre qualquer resposta fora do escritor, interrompa-o e, em seguida, abra um leitor novo e verifique a versão, o conteúdo e a decisão de nova tentativa. Inclua uma execução que perca a resposta após o commit.

O exemplo nunca chama `fsync` nem grava um arquivo. Reiniciar um processo pode deixar intactas as escritas em cache do sistema operacional. Uma afirmação sobre perda de energia precisa de um ambiente de teste capaz de descartar escritas não descarregadas em disco. E, uma vez que edições posteriores sejam permitidas, manter apenas a chave da requisição mais recente deixa de ser suficiente para reconhecer novas tentativas mais antigas.

[O exemplo da porta](/pt-br/blog/verum-examined) mostra como um contrato aparentemente razoável pode aceitar uma função inútil. [O próximo artigo](/pt-br/blog/ai-agents-tests-and-proofs) pergunta o que um revisor pode deixar passar mesmo após verificar cada valor de retorno.
