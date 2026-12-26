---
sidebar_position: 8
title: Um serviço, todos os recursos
description: Um registro de pacotes construído com os recursos que Verum possui e a maioria das linguagens não — cada um justificando seu lugar em uma regra real.
locale: "pt-br"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/pt-br/docs/guides/one-service-every-feature"
---

# Um serviço, todos os recursos {#one-service-every-feature}

Um registro de pacotes é um bom lugar para ver para que Verum serve. Ele tem regras
que importam e são fáceis de enunciar: uma versão publicada nunca anda para
trás, um token de envio é gasto uma única vez, uma assinatura precisa ser registrada,
o tempo é uma entrada em vez de um fato ambiente. Cada regra abaixo é
expressa no sistema de tipos ou provada pelo compilador, e cada seção
mostra quanto a alternativa teria custado.

Nada aqui é aspiracional — os trechos abaixo são excertos focados de um
serviço de registro de pacotes compilado e executável, omitindo boilerplate
de armazenamento e auxiliares onde não afetam o recurso mostrado.

## A invariante vive no tipo {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Um *tipo de refinamento* carrega seu predicado. `Component` não é "um `Int`
que validamos no construtor" — ele é o conjunto dos inteiros que não são
negativos, e o compilador sabe disso em todo lugar onde o tipo aparece.

A alternativa é um construtor inteligente mais um comentário, e a invariante
precisa ser restabelecida em cada ponto de uso porque o tipo a esqueceu.

## A regra central é provada, não testada {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` é descarregado pelo motor de verificação formal para **todas**
as entradas. Uma suíte de testes amostra; isto não.

Ambas as funções carregam fatos de nível de registro através da fronteira de prova:

- `rank` recebe um registro cujos *campos* carregam refinamentos (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). O verificador propaga cada refinamento de
  campo para o contexto de prova de modo que a combinação linear seja provada
  não negativa sem repetir as restrições em `requires`.
- `bump_patch` retorna um literal de registro e declara sua pós-condição sobre
  um campo de `result`. Inicializadores explícitos `field: value` em um
  literal de registro retornado vinculam cada campo de `result` diretamente, portanto
  `result.patch > v.patch` também é descarregado estaticamente.

Quando uma pós-condição não se sustenta, o compilador não apenas recusa —
ele devolve os valores que a violam:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Essa é a diferença entre "sua prova falhou" e "aqui está o seu
contraexemplo".

## Gastar um token é uma propriedade em tempo de compilação {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Reproduzir um token de publicação é um ataque à cadeia de suprimentos. `affine` torna o
segundo uso um **erro de compilação**, capturado onde o erro é escrito —
em vez de uma restrição de unicidade descoberta do outro lado de uma
chamada de rede, depois que a segunda requisição já foi aceita.

## Perder um registro de auditoria também é um erro de compilação {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum separa duas obrigações que a maioria das linguagens funde:

| Modificador | Obrigação | Descartar |
|---|---|---|
| `affine` | no máximo uma vez | permitido — o cliente desistiu |
| `linear` | exatamente uma vez | **rejeitado** — o registro seria perdido |

```
error<E303>: linear value `r` must be consumed exactly once
```

A semântica de movimentação do Rust dá a primeira linha. A segunda — um valor que
não pode ser descartado silenciosamente — é o que um log de transparência precisa, e trata-se
de uma garantia diferente.

## O compilador decide o que é puro {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Propriedades computacionais — incluindo `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` e `FFI` — são **inferidas a partir do
corpo**. `pure` não é uma promessa na qual o compilador acredita cegamente; é uma
afirmação que ele verifica:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Note o que *não* é recusado: uma `pure fn` pode atribuir às suas próprias variáveis locais. Um
laço acumulando em `let mut acc` é tão puro quanto o `fold` a partir do qual ele é
escrito, porque nenhum chamador consegue observá-lo. Propriedades computacionais rastreiam
efeitos colaterais observáveis, não mutabilidade sintática.

Em Haskell essa separação em camadas é feita manualmente com transformadores de mônadas. Aqui ela
é inferida, e a anotação é conferida contra a inferência.

## O tempo é uma entrada, não um fato ambiente {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

A cláusula `using [Clock]` faz parte da assinatura: um leitor vê de quais
capacidades ambientes uma função precisa, e um teste fornece um relógio fixo
sem tocar no código sob teste.

Isso é injeção de dependência como constructo da linguagem em vez de um
framework. Sem contêiner, sem variável global, sem reflexão — e o requisito
é visível no tipo.

## Um tamanho faz parte do tipo {#a-size-is-part-of-the-type}

Um registro armazena resumos (*digests*). Um resumo completo tem 32 bytes e uma
prévia de exibição tem 8, e misturá-los é a classe de bug que termina com dois
pacotes compartilhando um endereço.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Passar o curto onde se espera o longo é um erro de compilação,
e o compilador informa quais larguras:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Não é um assert em tempo de execução, não é um comentário acima da constante, não é uma
convenção de revisão. C++ chega lá com templates e paga caro em diagnósticos;
a maioria das linguagens nem sequer chega lá.

## Uma afirmação sobre o design é uma declaração {#a-claim-about-the-design-is-a-declaration}

`requires` e `ensures` descrevem o que uma função promete. Eles não
conseguem descrever o que o design como um todo garante — "uma republicação
nunca pode mover um pacote para trás" é uma afirmação sobre a *relação*
entre duas operações, e não existe uma única função onde pendurá-la.

Na maioria das linguagens essa afirmação vive em um documento de design e se desatualiza.
Aqui ela é uma declaração que o compilador descarrega:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Esse segundo caso é a regra em que um registro erra quando empacota uma
versão em um inteiro com espaço insuficiente: `1.2.1000` não deve
ultrapassar `1.3.0`. Como teorema, a largura do campo torna-se uma propriedade *provada*
da codificação em vez de um comentário ao lado de uma constante —
mude o `1000` em `rank` e a compilação para.

Uma prova que não pode falhar não prova nada, portanto eis o controle.
Alargar o limite para `patch < 2000` admite `patch = 1500`, a afirmação
deixa de valer e o teorema é recusado:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Teoremas são descarregados em tempo de compilação. Nada os executa; o que executa é
código comum que se apoia no que eles estabeleceram.

## Três níveis de referência, escolhidos por uso {#three-tiers-of-reference-chosen-per-use}

Um espelho de registro distribui bytes de pacotes. Copiá-los a cada requisição é
desperdício; entregar um ponteiro bruto é como espelhos ganham CVEs. A maioria
das linguagens responde a isso uma única vez, para o programa inteiro:

- um coletor de lixo — seguro, e você paga em toda alocação para sempre;
- C — gratuito, e o argumento de segurança vive em uma convenção de revisão;
- Rust — gratuito e seguro, mas o tempo de vida precisa ser provável em cada etapa,
  então as formas que ele não consegue provar não são expressáveis.

Verum torna isso uma decisão por referência, com um padrão seguro:

```verum
type Blob is { name: Text, size: Int };

// nível 0 — nada escrito, e a referência tem checagem de geração
pure fn describe(b: &Blob) -> Text { b.name }

// nível 1 — o mesmo acesso com a checagem removida POR PROVA
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Nível | Sintaxe | Custo | Quem carrega o argumento |
|---|---|---|---|
| 0 | `&T` | orçamento `< 15 ns` | o runtime — uma comparação de geração na desreferência |
| 1 | `&checked T` | 0 | o compilador — a análise de escape provou |
| 2 | `&unsafe T` | 0 | você, e isso fica registrado por escrito |

`&checked` é uma afirmação mais forte do que `&T`, não mais fraca: uma referência
que o compilador não consegue provar **não pode ser escrita dessa forma**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

O conjunto de níveis também é fechado — `&totallyfake T` é um erro de sintaxe, não um
modificador desconhecido ignorado silenciosamente.

O que importa é a direção do ônus. O Nível 0 é o que você obtém sem
escrever nada, então o caso não considerado é o seguro, e descer
para um nível mais barato é deliberado, local e visível ao leitor.

## No que isso resulta {#what-this-adds-up-to}

Cada recurso acima substituiu alguma coisa: um comentário de validação, um teste que
amostra, uma restrição de banco de dados, uma convenção de revisão de código, um framework
de mocking, uma variável global. Esse é o ponto — não que a linguagem tenha muitos
recursos, mas que cada um assume um trabalho que a alternativa estava fazendo
mal.
