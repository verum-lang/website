---
sidebar_position: 6
title: Protocolos
description: "Documentação do Verum: Protocolos."
locale: "pt-br"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/pt-br/docs/language/protocols"
---

# Protocolos {#protocols}

Um **protocolo** é o mecanismo de interfaces do Verum — um conjunto de assinaturas de métodos e
tipos associados que um tipo pode implementar. Protocolos são
a ponte entre o polimorfismo estático que você solicita e o
despacho que o compilador organiza.

## Formas de despacho em resumo {#dispatch-forms-at-a-glance}

| Forma | Sintaxe | Despacho | Melhor uso |
|---|---|---|---|
| **Restrição genérica estática** | `fn f<T: Display>(x: &T)` | Monomorfizado (0 ns) | Caminhos críticos, coleções, abstrações sem custo adicional |
| **Retorno existencial** | `fn items() -> some I: Iterator<Item = Int>` | Tipo concreto estático oculto atrás do protocolo | Retornar adaptadores complexos de iterador/future de forma limpa |
| **Objeto de protocolo dinâmico** | `&dyn Widget`, `Heap<dyn Shape>` | Indireção por vtable | Coleções heterogêneas, plugins, extensibilidade em tempo de execução |
| **Protocolo de contexto** | `context type Logger is protocol { ... }` | DI local à tarefa (`using [Logger]` / `provide`) | Serviços intercambiáveis (DB, Clock, Logger, HTTP) entre árvores de chamadas |

## Definindo um protocolo {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` declara o protocolo.
- Assinaturas de métodos usam `fn name(...) -> ReturnType` sem corpo.
- **Tipos associados** (`type Item;`) permitem que implementações forneçam
  parâmetros em nível de tipo.
- `Self` refere-se ao tipo implementador; `Self.Item` ao seu
  tipo associado.

:::warning{title="protocol P { ... } isolado não faz parte da gramática"}

A gramática só alcança `protocol` por meio de uma definição de tipo, portanto
`type P is protocol { ... };` é a superfície canônica. Escrever

```verum
public protocol P {           // não faz parte da gramática
    fn f(&self) -> Int;
}
```

ainda é aceito pelo parser e pode passar na verificação de tipos dentro do próprio arquivo,
mas declarações `protocol` isoladas não são exportadas de forma confiável entre importações
de módulos.

Use sempre a forma `type P is protocol { ... };`.

:::

## Implementação {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Quando um receptor concreto possui um método inerente aplicável, uma chamada como
`g.reading()` seleciona esse método mesmo que um protocolo defina um membro com
o mesmo nome. A ordem das duas implementações não afeta a
seleção. Em uma função genérica com `T: Sample`, o verificador usa a
assinatura declarada por `Sample` para verificar chamadas em `T`.

Uma implementação concreta preserva os tipos soma declarados de seus
parâmetros e resultados. Seus métodos de instância e associados podem trocar
valores do mesmo tipo soma. Duas declarações separadas permanecem distintas
mesmo quando listam as mesmas variantes com os mesmos tipos de carga (*payload*).

Vários protocolos podem herdar o mesmo método para um receptor concreto.
Quando eles se referem a uma única declaração e o receptor possui uma única implementação,
essa implementação determina para onde uma referência retornada aponta.
Por exemplo, `ListIter<Int>.next()` pode produzir uma referência para a lista
original. A lista deve permanecer viva enquanto seu elemento estiver em uso.

A limpeza automática usa uma implementação da declaração canônica
`core.base.protocols.Drop`; importações (`mount`) qualificadas e renomeadas preservam
essa identidade. Um protocolo não relacionado chamado `Drop` ou um método inerente chamado
`drop` não registra limpeza automática.

## Herança de protocolos {#protocol-inheritance}

Protocolos podem estender outros:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marcador: tipos são trivialmente copiáveis. Sem novos métodos.
};
```

## Métodos padrão {#default-methods}

`PartialEq` declara métodos de comparação. `Eq` adiciona o contrato de reflexividade.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Métodos padrão — podem ser sobrescritos nas implementações.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Um método com corpo fornece um padrão que as implementações podem sobrescrever.
Um método sem corpo é obrigatório. Implemente `eq` em `PartialEq` e
`cmp` em `Ord`. Uma implementação de `Eq` também deve satisfazer `PartialEq`, e
uma implementação de `Ord` deve satisfazer `Eq`. Cada obrigação parental é
verificada com os argumentos de tipo declarados e vinculações associadas.

Dentro de um método padrão, `Self.number()` chama o método `number` sem receptor
fornecido pelo tipo implementador. O protocolo pode declarar esse
método ou herdá-lo de um ancestral. A chamada verifica os argumentos de tipo
aplicados do ancestral e quaisquer contextos `using` exigidos. Se dois ancestrais
declararem métodos independentes com o mesmo nome, a chamada é ambígua.

Por exemplo, uma chave inteira pode fornecer sua comparação e então declarar
igualdade reflexiva.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` usa o corpo de comparação padrão. Colocar `eq` dentro da implementação
marcadora produz um diagnóstico de implementação ausente de `PartialEq`.

## Especialização {#specialisation}

Uma implementação genérica pode ter uma sobrescrita mais específica:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // genérico
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // caminho rápido com memcpy
        /* ... */
    }
}
```

O compilador executa uma fase de coerência a cada compilação, regida por
`[protocols].coherence` em `Verum.toml` (`strict` por padrão, com
`lenient` e `unchecked` disponíveis). Ela verifica três regras:

- **Sobreposição** — duas implementações não podem se aplicar ao mesmo
  par `(protocol, type)` sem `@specialize`. No modo padrão `strict`,
  implementações sobrepostas são rejeitadas com `error<E405>` (e
  rebaixadas para avisos em `lenient`).
- **Adesão explícita (opt-in)** — uma especialização sobreposta deve carregar `@specialize`.
- **Regra dos órfãos** — uma implementação deve residir onde o
  protocolo ou o tipo é definido (atualmente relatada como um aviso `[coherence]`;
  veja [Coerência (regra dos órfãos)](#coherence-orphan-rule)).

O que ela **não** verifica é a equivalência de contratos. Nada garante
que o corpo especializado satisfaça os mesmos contratos que o
genérico: uma sobrescrita `@specialize` que se comporte de modo diferente da implementação
genérica é aceita — manter ambas intercambiáveis é responsabilidade sua.

## Projeções de tipos associados — `Self.Item` {#associated-type-projections-self-item}

Um tipo associado pertence ao protocolo que o declara. Neste
exemplo, `Samples` declara `Item`. Seu filho `Readable` usa esse mesmo
tipo como resultado de `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

A cláusula `where` de um método usa o tipo associado do seu protocolo declarante. Se tanto `Supplier` quanto `Sibling` definirem `Item` para um mesmo tipo concreto, um método de `Supplier` com `where Self.Item: Enabled` verifica o tipo selecionado por `Supplier`. A mesma regra se aplica quando o protocolo vem de um módulo importado.

Quando uma implementação declara `S: Source` e `P: fn(&S.Item) -> Bool`, a restrição `Source` determina o argumento de `P`. Para um tipo com `Source.Item = Int` e `Alternate.Item = Bool`, o predicado recebe `&Int`. Uma igualdade de tipo associado pode fornecer o tipo concreto de `S` antes de o compilador verificar o predicado.

Um método pode desestruturar um item cuja forma é fixada por uma igualdade de tipo associado. Com `where Self.Piece = (Int, Int)`, um método que lê um `Self.Piece` pode desempacotá-lo com `let (left, right) = self.read();`. Com `where Self.Piece = Choice<Int>`, ele pode casar `Choice.Value(value)` e `Choice.Empty`. A visibilidade de campos segue o tipo soma declarado.

Um método padrão pode passar seu item para uma função genérica com restrição. Para uma função declarada como `fn identity<T: Mark>(value: T) -> T`, tanto `identity(value)` quanto `identity<Self.Item>(value)` usam a restrição `Self.Item: Mark` do método.

Um método de protocolo pode usar um tipo associado como argumento para um registro
com restrições. Por exemplo, o `Pool` de banco de dados declara `type Conn: Connection`.
Essa restrição permite que seu método `acquire` retorne `PoolHandle<Self.Conn>` dentro de
um `Result`, já que `PoolHandle<C>` exige `C: Connection`.
[Protocolo de pool de banco de dados](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Para `Sample<T>`, a implementação de `Samples` define `Item = T` sempre que
`T: Sensor`. A mesma restrição na implementação de `Readable` estabelece
que seu método `read` retorna o tipo exigido. Remover essa restrição
deixa a implementação parental sem prova.

Uma implementação deve preservar toda assinatura de método aplicável, incluindo
assinaturas herdadas, após substituir seus argumentos de protocolo e tipos
associados. Escolher `Item = Bool` não pode satisfazer um método que retorna `Self.Item`
com um método que retorna `Int`. A posse do receptor e o modo assíncrono também devem
concordar. Nomes genéricos locais do método podem diferir, mas uma implementação não pode
exigir restrições mais fortes do que os chamadores do protocolo precisam fornecer. Isso
verifica conformidade de tipos; leis comportamentais ainda precisam de suas próprias provas.

Para refinamentos inteiros, a conformidade de método exige o mesmo tipo base e
implicação verificada em ambas as direções. Repetir `Int{>=0}` em declarações
separadas preserva o domínio; substituí-lo por `Int{>0}` não.
Predicados fora do fragmento de prova suportado precisam de uma identidade comum
estabelecida, como o mesmo apelido declarado; texto idêntico por si só é insuficiente.
Veja [verificações automáticas de implicação](/pt-br/docs/language/refinement-types#automatic-implication-checks)
para predicados suportados e casos de recusa.

Uma restrição sobre um tipo associado fornece seus métodos a chamadores genéricos. Se
`Source` declara `type Failure: Render;` e `issue(&self) -> Self.Failure`,
um chamador restrito por `S: Source` pode chamar `sample.issue().status()` quando
`Render` declara `status`. A implementação selecionada pertence ao tipo de falha
real. Uma restrição herdada `Source<Int>` também preserva o argumento `Int`
de `Render<Int>`. Se duas restrições declararem o mesmo método, a
chamada não qualificada é ambígua.

### Genéricos locais de método sob projeção {#method-local-generics-under-projection}

Um método de protocolo pode introduzir seus próprios genéricos, que se
compõem com os tipos associados do protocolo na mesma
assinatura:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` vem da implementação do iterador. Cada chamada escolhe
`U`. A verificação de assinatura preserva ambos os escopos. O abaixamento para VBC ainda
rejeita uma chamada como `self.iter.rfold(init, f)` em `Rev.fold` da biblioteca
padrão, onde o receptor é conhecido por meio de uma restrição de protocolo
e o método selecionado possui seus próprios parâmetros de tipo.

### Corpos de métodos padrão {#default-method-bodies}

Corpos de métodos padrão são verificados em relação à superfície de projeção
que declaram, não ao refinamento posterior do implementador.
Um corpo padrão que retorna `Maybe<Self.Item>` passa pela verificação de tipos
uma vez no momento da declaração do protocolo e é reinstanciado por
implementação; o corpo não pode depender da escolha específica de `Item`
de um implementador.

## Tipos associados genéricos (GATs) {#generic-associated-types-gats}

Um tipo associado pode receber parâmetros de tipo ou de valor. GATs são habilitados por
padrão (`[protocols].generic_associated_types = true` em `Verum.toml`,
exigindo `associated_types = true`); projetos que desativam a opção
rejeitam declarações de tipos associados genéricos. O protocolo a seguir mapeia
cada tipo de entrada para um tipo de saída.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

A implementação deve vincular o tipo associado com a **mesma
quantidade** de parâmetros declarada pelo protocolo. Vincular
`type Out = Int` contra um `type Out<T>` declarado é um erro de conformidade
(`E405`), relatado na vinculação.

Valores padrão de tipos associados podem incluir refinamentos: `type Size = Int{it > 0};`
coloca o predicado no tipo padrão. Restrições após `:` nomeiam protocolos;
um refinamento escalar não é uma restrição de protocolo. Uma declaração associada pode
colocar sua cláusula `where` antes ou depois do padrão, mas não em ambas as posições.

### Restrições em famílias associadas {#bounds-on-associated-families}

Para famílias parametrizadas por tipos comuns, o verificador de código-fonte verifica
restrições de protocolo e igualdades de tipos associados para cada argumento admitido.
Uma declaração como `type Rows<R>: Stream<Item = R>;` promete que a
família selecionada implementa `Stream` e que seu `Item` é exatamente `R`.
Uma implementação não pode satisfazer essa promessa com um fluxo de `Text` para um
`R` arbitrário, nem com uma implementação condicional que exija uma suposição `R: Row`
não declarada. Declare esse requisito na família do protocolo quando ele fizer
parte da API. Uma implementação não pode fortalecer esse requisito
mesmo quando a família não possui restrições de resultado.

Parâmetros do proprietário, parâmetros de família e parâmetros de método têm escopos
separados. Restrições herdadas e padrões de tipos associados são verificados usando
seus escopos declarantes. Uma possível implementação especializada deve preservar
as igualdades de tipos associados prometidas pela família. Evidência ausente, conflitante ou
não suportada produz um diagnóstico de conformidade.

**Limite de implementação:** Famílias com parâmetros de tipo comuns mantêm
escopos separados de receptor e parâmetros locais durante a verificação de código-fonte e
em arquivos VBC. A aplicação substitui os próprios parâmetros locais da
implementação, incluindo parâmetros renomeados ou sombreados, sem substituir
tipos fixos no resultado. Parâmetros de receptor reordenados mantêm sua
identidade. Cada aplicação verifica sua contagem de argumentos e o domínio declarado;
condições da implementação, incluindo contratos chamáveis, também devem valer.
Famílias herdadas mantêm os argumentos reais do seu protocolo declarante.

Os metadados do arquivo mantêm o cabeçalho da implementação e os parâmetros locais
e expressão de resultado da família. A publicação e a importação elaboram essa
assinatura em seu módulo declarante e verificam a titularidade do protocolo e do receptor,
o domínio declarado e as restrições de resultado. Evidência de declaração ausente ou
inconsistente é rejeitada. Essas verificações validam assinaturas e aplicações de tipos;
a correspondência da implementação em tempo de execução exige verificação separada.

Um parâmetro de valor como `type Cell<N: meta Int{>= 0}>;` indexa o
resultado por um inteiro não negativo específico. Se uma implementação define
`Cell<M>` como `Indexed<M>`, então `Owner.Cell<3>` tem tipo `Indexed<3>`.
Um chamador que solicita `Indexed<4>` recebe uma incompatibilidade de tipos. A mesma regra
aplica-se a índices simbólicos e a parâmetros booleanos declarados com
`meta Bool`. Uma implementação deve aceitar todo valor no domínio declarado
do protocolo. O compilador verifica essas regras ao publicar uma biblioteca
e ao resolver uma aplicação a partir de seu arquivo.

Parâmetros de família de ordem superior (*higher-kinded*) e de tempo de vida (*lifetime*) permanecem sem suporte.
Aplicações de família explicitamente qualificadas por protocolo e refinamentos de resultado associado
sem prova verificada são rejeitados. Referências a famílias herdadas
por meio de `Self` dentro da própria declaração de um protocolo não são totalmente
suportadas.

### Tempos de vida não parametrizam um GAT {#lifetimes-do-not-parameterise-a-gat}

O parser aceita `type Item<'a>`, mas a verificação de código-fonte rejeita esse
parâmetro de família associada com `E405`. Não é uma lista de parâmetros vazia
e não fornece quantificação de tempo de vida ao estilo Rust. Use um parâmetro
de tipo para uma família cujo resultado varia com um tipo.

## Despacho estático vs. dinâmico {#static-vs-dynamic-dispatch}

Com um receptor concreto, uma chamada genérica preserva o tipo desse receptor. Um objeto `dyn` permite que os chamadores escolham entre diferentes tipos de receptores em tempo de execução. Igualdades de tipos associados mantêm a assinatura do método visível através dessa fronteira.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` verifica a chamada usando a restrição em `R`. Em `read_dynamic`, o chamador sabe que `read()` retorna um `Int` e o objeto seleciona o método implementador. Uma implementação com `Item = Bool` não pode ser passada para nenhuma das duas funções.

Quando um método retorna `Self.Item`, vincule `Item` explicitamente no objeto. Isso também se aplica quando o resultado contém a projeção dentro de uma tupla ou de outro tipo. Um padrão de tipo associado fornece uma escolha para os implementadores, que podem sobrescrevê-lo. Um método que retorna o próprio tipo do receptor `Self` exige um receptor concreto.

Uma referência de objeto retém sua evidência de protocolo declarada em chamadas genéricas.
Um receptor do tipo `&dyn Reading<Item = Int>` também pode ser passado para `read_static`.
A evidência inclui o protocolo definidor, suas igualdades associadas exatas
e restrições herdadas com seus argumentos declarados. O compilador preserva
esses requisitos ao carregar uma biblioteca compilada.

Argumentos de protocolo posicionais em uma anotação de objeto, como
`dyn Policy<Int>`, atualmente produzem `E405`. Igualdades nomeadas de tipos associados,
como `dyn Reading<Item = Int>`, descrevem o contrato de tipo associado
suportado.

O abaixamento para VBC preserva a aplicação completa do protocolo ao resolver um
receptor por meio de uma implementação declarada de `Deref` ou de um apelido. O `Self`
oculto do objeto permanece com escopo restrito a esse objeto; ele não pode se tornar o
parâmetro genérico de um chamador. A limitação do frontend acima ainda se aplica. Abertura
existencial geral e resultados arbitrários de tipos associados exigem suas próprias
testemunhas de declaração suportadas.

Cargas úteis dinâmicas com posse exigem um descritor concreto de recurso em tempo de execução.
O interpretador recusa uma testemunha de declaração ausente ou não resolvida com
`generic ownership requires a resolved declaration witness`. Restrições de protocolo
descrevem operações disponíveis; elas não estabelecem um layout de alocação
nem um plano de destruição. Um portador envolvente deve reter seu próprio contrato
de recurso declarado. Chamadas de método em objetos emprestados, incluindo métodos que retornam
um tipo associado vinculado, executam via VBC e mantêm seu contrato
após a serialização.

Um `Heap<dyn P>` com posse retém o tipo concreto usado por `Heap.new`.
Quando o proprietário sai de escopo, o interpretador e o código nativo executam o
destrutor para aquele valor concreto, incluindo seus campos com posse. Passar o
heap para outra função transfere o mesmo proprietário.

### Referências dinâmicas mutáveis {#mutable-dynamic-references}

Uma referência dinâmica mutável direta suporta métodos declarados com `&mut self`.
A implementação selecionada opera sobre o armazenamento do receptor concreto.
Um método como `fn measure(&mut self, q: &Quota) -> Int64` pode atualizar
o receptor e ler `q.amount` do registro fornecido por cada chamada.
Uma referência de objeto mutável também pode ser encaminhada para um parâmetro genérico
`&mut T` cuja restrição declara os métodos invocados.

Referências mutáveis para contêineres nominais mantêm seus argumentos de tipo exatos.
Para um registro `type Carrier<T> is { value: T };`, um `&mut Carrier<Counter>`
não pode se tornar um `&mut Carrier<dyn Reading<Item = Int>>`. Tal referência
permitiria substituir o `Counter` armazenado por uma implementação diferente.
Apelidos, conversões explícitas e conversões de valores de função preservam essa regra.
Ela se aplica aos níveis de referência gerenciada, verificada e insegura.

A cópia de valor inteiro por meio de uma referência apagada ainda possui uma limitação
não resolvida de verificação de armazenamento. Uma função genérica que atribui `*destination = *source`
pode aceitar receptores apagados independentemente cujos tipos concretos diferem.
Verificações de despacho de método e invariância de contêiner não estabelecem a corretude
dessa operação. Mantenha o tipo concreto apontado ao copiar ou substituir um valor
inteiro por meio de uma referência.

## Restrições negativas {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Lê-se "`T` deve ser `Send`, mas _não_ deve ser `Sync`." Útil para
APIs de único proprietário por thread.

## Protocolos de contexto {#context-protocols}

Um protocolo pode ser declarado como um contexto:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Protocolos de contexto podem ser tanto **exigidos** por funções (`using
[Logger]`) quanto **implementados** por tipos que servem como backends de registro.
Veja **[Sistema de contextos](/pt-br/docs/language/context-system)**.

## Coerência (regra dos órfãos) {#coherence-orphan-rule}

Uma implementação `implement P for T` só é coerente se:
- O cog que fornece a implementação define o protocolo `P`, ou
- O cog que fornece a implementação define o tipo `T`.

Dois cogs fornecendo ambos um `implement P for T` deixam chamadas a jusante
ambíguas, o que é justamente o que a regra existe para prevenir.

Implementações sobrepostas do mesmo protocolo para o mesmo tipo concreto
sem `@specialize` são rejeitadas com `error<E405>` no modo padrão
`strict`. Uma implementação órfã não sobreposta atualmente emite um
aviso `[coherence]` nomeando os cogs envolvidos e sugerindo um invólucro
newtype:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Escreva código como se a regra dos órfãos fosse estritamente imposta — o
invólucro newtype é a forma portável.

## Protocolos marcadores {#marker-protocols}

Protocolos sem métodos que comunicam um fato ao verificador de
tipos. De `core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // seguro para mover entre threads
type Sync  is protocol {};                  // seguro para compartilhar entre threads
type Copy  is protocol extends Clone {};    // semântica de cópia trivial
type Sized is protocol {};                  // tamanho estático
type Unpin is protocol {};                  // pode ser movido enquanto fixado (pinned)
```

O compilador os deriva automaticamente onde consegue prová-los; você pode
desativar explicitamente com `!Send`, `!Sync`, etc.
