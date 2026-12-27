---
sidebar_position: 9
title: Universos e verificação de níveis
description: "A hierarquia Type(n), universos de proposições, restrições de nível e os limites do polimorfismo de universos."
locale: "pt-br"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/pt-br/docs/language/universes"
---

# Universos {#universes}

Um universo classifica tipos. Tipos de valor comuns como `Int` e `Bool`
pertencem a `Type(0)`, também escrito `Type`. O próprio universo `Type(0)`
pertence a `Type(1)`; `Type(1)` pertence a `Type(2)`, e assim por diante.

A maioria dos programas não precisa de anotações de universo:

```verum
fn identity<A>(value: A) -> A { value }
```

Níveis de universo tornam-se relevantes quando uma API aceita tipos ou
quando uma prova quantifica sobre tipos. Eles distinguem um tipo do
universo que o contém; um universo não é seu próprio habitante.

## Início rápido {#quick-start}

Parametrize um registro no nível `Type` (`Identity<T>`) e um construtor
genérico (`wrap<T>`) sobre valores comuns de `Type 0` em um programa executável:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## A hierarquia {#the-hierarchy}

| Expressão | Universo que a contém |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

Em notação matemática, `Type(n) : Type(n + 1)`. Esta é uma regra de
formação, distinta de **cumulatividade**: um tipo pertencente a um universo
inferior pode ser considerado em um superior quando a desigualdade de nível
exigida é estabelecida. Nenhuma das regras permite identificar um nível com
seu sucessor.

Anotações concretas usam níveis inteiros não negativos:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Este exemplo verifica uma assinatura no nível de tipos. Ele não introduz
uma representação em tempo de execução para tipos arbitrários nem uma
operação para inspecionar provas.

## Expressões e restrições de nível {#level-expressions-and-constraints}

A representação interna de níveis contém constantes, variáveis, sucessor e
máximo. Sucessor e máximo retêm seus operandos completos, incluindo
expressões aninhadas. Uma variável tem identidade opaca: seu identificador
nunca é usado como seu nível numérico.

As equações a seguir descrevem a álgebra de níveis; elas são notação
matemática, não sintaxe adicional da linguagem:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Uma comparação de níveis e uma resolução de restrições respondem a perguntas
diferentes:

- **Comparação universal:** a relação vale para toda atribuição de números
  naturais? Por exemplo, `u ≤ max(u, v)` é válido, enquanto `u ≤ v` não é
  justificado para parâmetros independentes.
- **Resolução existencial de restrições:** existe uma atribuição às
  metavariáveis de inferência que satisfaça todas as restrições coletadas?
  A atribuição deve ser verificada contra as restrições originais antes de
  ser aceita.

Encontrar uma atribuição não é prova de que uma relação vale para toda
instanciação. As verificações de subtipo e igualdade não tratam uma
variável não resolvida como evidência para uma relação.

A implementação limita o tamanho da expressão, o trabalho de busca e os
resultados representáveis do solucionador. Exaustão, atribuições ausentes,
ciclos e estouro aritmético não podem produzir uma verificação de nível
bem-sucedida. Uma busca limitada que falha não significa necessariamente que
o problema matemático ilimitado correspondente não tenha solução.

## Polimorfismo explícito de universos {#explicit-universe-polymorphism}

Anotações concretas `Type` e `Type(n)` estão disponíveis sem habilitar o
polimorfismo de universos. Anotações simbólicas como `Type(u)` exigem
`universe_polymorphism` na configuração do sistema de tipos do projeto:

```toml
[types]
universe_polymorphism = true
```

Habilitar `universe_polymorphism` exige `[types].dependent = true`
(habilitado por padrão). A API do verificador de tipos e a fase de análise
semântica respeitam essa configuração; invocações independentes da CLI
`verum check` e `verum build` atualmente mantêm `universe_polymorphism`
desabilitado mesmo quando definido em `Verum.toml` ou passado via
`--universe-poly`.

Uma declaração introduz um nome de nível; anotações o resolvem nesse
escopo léxico:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

A grafia alternativa do vinculador é `u: Level`. Um parâmetro de nível não
é um valor em tempo de execução nem um tipo comum. Um nível não declarado é
um erro, e duas declarações não relacionadas que usam o nome `u` possuem
identidades distintas. Cada chamada recebe variáveis de inferência novas
para os parâmetros de nível da declaração. Ocorrências repetidas de um
parâmetro compartilham a substituição daquela chamada; chamadas
independentes não compartilham um nível inferido:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

O parâmetro permanece rígido enquanto o corpo de sua função é verificado.
Um corpo não pode igualar níveis declarados independentes apenas porque uma
chamada poderia atribuir a eles o mesmo valor. Da mesma forma, passar um
valor de `Type(2)` através de `retain_at` não justifica retorná-lo como
`Type(1)`.

Uma restrição de chamável pode se referir ao mesmo nível de sua função
envolvente:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Aqui `F: fn() -> Type(u)` restringe o resultado da invocação de um chamável;
não é uma restrição de formação `F: Type(u)`. O corpo da função e suas
restrições de chamável compartilham uma substituição de nível em cada
chamada. Funções nomeadas e closures devem satisfazer a restrição, e uma
anotação explícita de retorno de closure não pode substituir o resultado
exigido. Um apelido imutável de uma função polimórfica retém os
quantificadores e restrições da sua declaração. Valores de função tipados e
argumentos de ordem superior retêm obrigações pendentes até que seus tipos
circundantes tenham sido inferidos.

Importações de funções livres preservam quantificadores de nível por meio de
módulos-fonte e metadados tipados de biblioteca. Uma assinatura de
metadados é elaborada em seu módulo proprietário usando as regras de
verificação de código-fonte. Esquemas de arquivo obsoletos e vinculadores
de nível malformados exigem reconstruir ou corrigir a biblioteca; eles não
são interpretados como tipos irrestritos. Publicar metadados de biblioteca
verifica uma assinatura de função livre transportada contra sua fonte
declarante, incluindo anotações de nível e contratos. Um nome curto e sua
grafia exata qualificada pelo proprietário identificam a mesma declaração;
um sufixo correspondente em outro módulo não. Corresponder apenas o nome e
a contagem de parâmetros é insuficiente.

A inferência de chamadas trata igualdades estruturais de nível, com
composição verificada de substituições e detecção de ciclos. Equações que
exigem uma busca mais geral sobre expressões de máximo podem ser recusadas.
Restrições de espécie de universo como `A: Type(u)`, assinaturas de posto
superior portadoras de universo e metadados autônomos de métodos portadores
de universo são recusados até que suas regras de formação e vinculação
sejam totalmente transportadas pela verificação. Parâmetros de universo
nominais, incluindo vinculadores de nível locais ao método em uma
declaração nominal, permanecem sem suporte em metadados de biblioteca.
Constantes e estáticas com anotações de universo também exigem um
portador de declaração suportado.

Metadados de biblioteca preservam anotações concretas de universo em
campos de registros nominais e assinaturas de protocolos. Anotações
transportadas de campo e método são elaboradas em seu módulo proprietário;
argumentos de tipo comuns permanecem distintos dos níveis de universo.
Consumidores do compilador e do serviço de linguagem usam o mesmo
carregador de declarações. Por exemplo:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Importar essa declaração retém tanto o nível de `value` quanto o argumento
de `extra`. Alterar `read` para retornar `Type(0)` é rejeitado. Anotações de
resultado de protocolo recebem as mesmas verificações de nível, incluindo
chamadas por meio de restrições qualificadas de protocolo. O leitor de
arquivos verifica a declaração transportada contra o layout estrutural do
descritor e rejeita declarações conflitantes para um mesmo proprietário.
Importações nomeadas, importações com curinga e cadeias de reexportação
retêm o tipo declarante canônico nos metadados de biblioteca. Importações de
tipos privados e vinculações renomeadas permanecem locais ao módulo da
declaração: um tipo não relacionado com o mesmo nome não pode suprir uma
importação ausente. Metadados de declaração conflitantes ou um ambiente de
importação alterado devem ser rejeitados antes que um tipo em cache possa
ser reutilizado. Um carregamento de declaração malsucedido não pode
certificar seu tipo provisório ou construtores de variante para uma busca
posterior. Essas verificações não estabelecem o transporte e a imposição
completos de restrições genéricas de protocolo ou de igualdade de tipos
associados em todos os caminhos de arquivo, nem provam cada layout em
tempo de execução ou um compilador inteiro.

### Registros com um campo de valor de tipo {#records-with-a-type-valued-field}

Um campo anterior de tipo `Type` pode determinar o tipo de um campo
posterior. Neste exemplo, escolher `Int` para `carrier` exige um valor do
tipo `Witness<Int>` para `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

A declaração estabelece a dependência. Argumentos nomeados podem aparecer em
qualquer ordem. Em `repack`, ambas as projeções vêm da mesma vinculação
imutável. Dado um segundo parâmetro `y: &Pack`, substituir `x.witness` por
`y.witness` falha porque os dois portadores não têm igualdade estabelecida.

Em `repack_alias`, o verificador consegue rastrear o corpo de `forward` de
volta à sua entrada. Um apelido local imutável preserva essa identidade. Se
um auxiliar seleciona entre duas referências, seu tipo de retorno por si só
não consegue identificar qual portador forneceu a testemunha. O verificador
rejeita uma projeção dependente por meio desse resultado.

Para alterar um portador, construa a substituição completa junto com uma
testemunha para o novo portador. Um spread que herda uma testemunha antiga
deve satisfazer a mesma verificação. Escritas diretas no portador e
empréstimos mutáveis desse campo são rejeitados. Para projeções
dependentes, use um valor local imutável ou uma referência compartilhada.
Uma vinculação mutável pode receber uma substituição completa. Uma vez que
uma projeção identifica o receptor no tipo de uma testemunha, chamar um
método com `&mut self` nesse receptor também é rejeitado. Um método
declarado com `&self` ainda pode inspecioná-lo. A mesma regra se aplica
quando o receptor é um campo ou quando o método vem de uma restrição de
protocolo.

A biblioteca padrão usa essa relação em `core.math.hott.NType`. Seu campo
`truncation` tem tipo `IsTrunc<carrier, N>`, de modo que tanto o portador do
receptor quanto seu índice inteiro de truncamento importam. Os campos têm
visibilidade de módulo.

Arquivos VBC retêm o registro declarante e a posição do campo do portador e
preservam o índice `meta` `N` na ordem dos parâmetros genéricos. Isso
preserva a declaração; não fornece execução completa de tipos dependentes.
Código executável com uma projeção de tipo de campo não substituída é
rejeitado pelo interpretador e pelo AOT. Argumentos genéricos ambíguos que
poderiam ocultar uma dependência de portador também são rejeitados até que
seus papéis de tipo ou valor sejam estabelecidos a partir da declaração de
destino.

Uma assinatura verificada não fornece uma representação em tempo de
execução para tipos arbitrários. A álgebra de níveis também não implica
suporte a `imax`, níveis infinitos ou aritmética arbitrária dentro de
`Type(...)`.

## Proposições e computação {#propositions-and-computation}

`Prop` classifica proposições; `Bool` é um tipo de dados com valores
distinguíveis `true` e `false`. Verificar uma expressão booleana e construir
uma prova de uma proposição são operações diferentes.

A estratificação de universos por si só não estabelece nem irrelevância de
provas nem eliminação segura de provas. Isso depende das regras de igualdade
e eliminação do verificador de provas e do backend de execução. Seria
portanto incorreto derivar igualdade arbitrária entre termos de prova, ou
permissão para eliminar uma prova em dados de tempo de execução, a partir de
uma verificação de universo bem-sucedida.

Veja a [DSL de Provas](./proof-dsl.md) para construção verificada de provas
e [tipos de refinamento](./refinement-types.md) para obrigações em valores
comuns.

## Limite de verificação {#verification-boundary}

A implementação de níveis usa uma forma normal finita composta por uma
constante e termos de variável-mais-deslocamento. Provas independentes em
Lean estabelecem a semântica de normalização e a solidez de sua regra de
ordenação universal. Verificações de reprodução vinculam uma forma normal
produzida à sua expressão-fonte exata, incluindo identidades de variáveis e
operandos aninhados, antes de derivar uma desigualdade de nível. Uma
testemunha não relacionada não pode certificar uma expressão diferente.

A reprodução independente também verifica o mapa exato de declaração para
metavariável e as expressões de nível resolvidas produzidas pela
instanciação nativa. O teorema de substituição preserva a denotação sob
acordo explícito de valoração; metavariáveis não resolvidas permanecem
universalmente quantificadas. Para exemplos resolvidos, a atribuição
fornecida é verificada contra todas as vinculações antes que uma equação
seja certificada. Isso distingue uma substituição válida de uma flag de
sucesso de um solucionador.

Esse resultado diz respeito à álgebra de níveis e às suas testemunhas
verificadas. Não é uma prova de todo o compilador, do runtime, do
elaborador polimórfico ou da consistência da linguagem. Da mesma forma, o
status de sucesso de um solucionador SMT por si só não certifica uma
atribuição de universo: a implementação reavalia as restrições originais e
a substituição resultante.

## Veja também {#see-also}

- [Tipos dependentes](./dependent-types.md)
- [Tipos de refinamento](./refinement-types.md)
- [DSL de Provas](./proof-dsl.md)
- [Referência da gramática — Tipos](../reference/grammar-ebnf.md#2-7-types)
