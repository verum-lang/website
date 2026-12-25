---
title: Códigos de diagnóstico
description: Os códigos de diagnóstico que você tem mais probabilidade de encontrar, o que significam e o que costuma causá-los.
locale: "pt-br"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/pt-br/docs/reference/diagnostics"
---

# Códigos de diagnóstico {#diagnostic-codes}

Todo diagnóstico do compilador carrega um código estável:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Esta página cobre os códigos que você tem mais probabilidade de encontrar, não
todos eles — o próprio registro do compilador guarda consideravelmente mais, e
`verum explain <code>` imprime a descrição de qualquer código, listado aqui ou
não.

Os códigos são agrupados por categoria, e o intervalo numérico informa qual
fase rejeitou o programa. Isso frequentemente basta para saber onde procurar: um
`E1xx` significa que o compilador não encontrou um nome, logo o problema é um
`mount` ou uma grafia; um `E4xx` significa que ele encontrou tudo e os tipos
discordam.

| Intervalo | Categoria | Fase |
|-----------|-----------|------|
| `E0xx` | Análise sintática | Análise léxica e sintática |
| `E1xx` | Resolução de nomes | Vinculação de nomes a declarações |
| `E2xx` | Módulo | Resolução de `mount` e visibilidade |
| `E3xx` | Memória | CBGR: movimentações, empréstimos, tempos de vida |
| `E4xx` | Tipo | Inferência, unificação, protocolos |
| `E5xx` | Verificação | Contratos, refinamentos, SMT |
| `E6xx` | Contexto | O sistema de dependências `using [...]` |
| `E7xx` | Assíncrono | Futuros, tarefas, cancelamento |
| `E8xx` | FFI | Fronteira externa e ABI |
| `E9xx` | Interno | Erros internos do compilador — por favor, relate |

## Códigos de quatro dígitos seguem outro esquema {#four-digit-codes-are-a-different-scheme}

Um código com QUATRO dígitos após o `E` não segue a tabela acima, e lê-lo como
se seguisse leva você à fase errada: `E0101` é um erro de **memória**, não um
erro de análise sintática.

    error<E0101>: use-after-free detected          ← memória, não E0xx de análise sintática
    error<E0900>: denied lint: unstable intrinsic  ← lint, uma categoria para a qual
                                                     a tabela de três dígitos não
                                                     tem intervalo algum

| Intervalo | Categoria | Códigos | Exemplo |
|-----------|-----------|---------|---------|
| `E00xx` | Análise sintática / Interno | 11 | `E0001` esperado corpo de função ou ponto e vírgula |
| `E01xx` | Memória | 3 | `E0101` uso após liberação detectado |
| `E02xx` | Tipo | 5 | `E0203` tipo de erro do operando `?` não se converte |
| `E03xx` | Tipo / Contexto / Verificação | 19 | `E0307` restrição avançada de protocolo não satisfeita |
| `E04xx` | Módulo / Nome / Análise sintática / Tipo | 9 | `E0401` bootstrap da stdlib não conseguiu resolver uma superfície de módulo |
| `E05xx` | Lint / Verificação | 2 | `E0500` lint negado (geral) |
| `E06xx` | Tipo | 2 | `E0601` padrões não exaustivos |
| `E07xx` | Contexto / Interno | 3 | `E0700` geração de código VBC recebeu a forma de entrada errada |
| `E08xx` | Contexto / Interno | 4 | `E0800` monomorfização VBC recebeu a forma de entrada errada |
| `E09xx` | Lint | 7 | `E0900` lint negado: intrínseca instável |
| `E10xx` | Lint | 6 | `E1000` lint negado: estágio não utilizado |

## A família de análise sintática é hexadecimal {#the-parse-family-is-hexadecimal}

Quarenta e oito códigos carregam uma LETRA onde você espera um dígito — `E0A0`
até `E0E2`. Não são erros de digitação. A família de análise sintática é
numerada em HEXADECIMAL, e sempre foi: `E010` é o erro de análise sintática 16,
não 10, e `E0E2` é o erro de análise sintática 226. Abaixo de `E0A0`, todo código
é grafado apenas com dígitos, então nada na página denuncia a base — razão pela
qual a família é lida como decimal até deixar de ser.

Cada um dos 48 é um erro de análise sintática, portanto a linha `E0xx` da
primeira tabela continua sendo o lugar certo para consultar.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Intervalo | Contagem | Primeiro | Último |
|-----------|----------|----------|--------|
| `E0Axx` | 13 | `E0A0` `throw` sem expressão | `E0AC` `yield` inválido |
| `E0Bxx` | 16 | `E0B0` argumentos de tipo genérico com colchete angular não fechado | `E0BF` operador unário inválido |
| `E0Cxx` | 10 | `E0C0` literal marcado sem string | `E0C9` padrão `let` inválido |
| `E0Dxx` | 6 | `E0D0` separador sobressalente | `E0D5` parâmetros de forma vazios |
| `E0Exx` | 3 | `E0E0` palavra-chave do Rust usada | `E0E2` sintaxe de macro do Rust |

O intervalo `E0Exx` é o intervalo de migração do Rust, e tem exatamente três
códigos de extensão — uma palavra-chave do Rust (`E0E0`), um nome de tipo do
Rust (`E0E1`), uma chamada de macro `name!(...)` (`E0E2`). São os únicos três
códigos em todo o registro cuja descrição menciona Rust.

O registro contém 361 códigos ao todo — 202 de três dígitos, 111 de quatro
dígitos, 48 hexadecimais. As seções abaixo cobrem as famílias de três dígitos,
que são as que programas comuns atingem; para qualquer código em qualquer um dos
três esquemas, `verum explain <code>` imprime sua entrada e, para `E0E2`,
imprime toda a tabela de mapeamento de Rust para Verum.

## Análise sintática — `E0xx` {#parse-e0xx}

| Código | Significado | Emitido? |
|--------|-------------|----------|
| `E001` | literal de caractere não terminado | sim |
| `E002` | sequência de escape inválida | sim |
| `E003` | literal numérico inválido | sim |
| `E004` | literal de caractere vazio | sim |
| `E005` | sintaxe de interpolação inválida | sim |
| `E006` | token/caractere desconhecido | sim |
| `E007` | literal de ponto flutuante inválido | **não** |

`E007` é uma entrada do registro sem ponto de emissão: um ponto flutuante
malformado é reportado pelo código de literal inteiro ou por `E001` no token
que o segue. Citado aqui porque o código existe e quem o procurar deve saber
disso, em vez de se perguntar por que ele nunca aparece.

Um erro de análise sintática que vale destacar separadamente, porque parece
estranho à primeira vista: colocar um literal de registro diretamente como
escrutínio de `match` faz o parser interpretar o `{` do literal como o corpo
do `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // vincule primeiro
match s { ... }
```

## Resolução de nomes — `E1xx` {#name-resolution-e1xx}

| Código | Significado | Emitido? |
|--------|-------------|----------|
| `E100` | variável indefinida | sim |
| `E101` | tipo não encontrado — nenhuma declaração desse nome está no escopo | sim |
| `E102` | número incorreto de argumentos para uma função ou método | sim |
| `E103` | campo não encontrado no tipo | sim |
| `E104` | definição duplicada | **não** |
| `E105` | nome ambíguo — pode se referir a vários protocolos ou ser importado de mais de um módulo | sim |
| `E106` | marcador de tipo não resolvido | sim |

`E104` não tem ponto de emissão — uma redeclaração é reportada pelos códigos
de tipo. `E106` faltava nesta tabela e de fato é disparado: é o que você
recebe quando um tipo é *referenciado mas nunca definido*, em contraste com
`E101` (tipo indefinido em um local de uso).

`E102` também cobre chamar uma função com poucos argumentos — a mensagem nomeia
a aridade:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` é o código a ler com atenção quando um nome de campo *parece* certo. Ele
significa que o tipo não possui tal campo — geralmente uma renomeação que o
local da chamada nunca acompanhou (`pre_release` vs `prerelease`, `peer_addr`
vs `peer`).

## Módulo — `E2xx` {#module-e2xx}

| Código | Significado | Emitido? |
|--------|-------------|----------|
| `E200` | importação não encontrada | **não** — veja abaixo |
| `E201` | importação circular | sim |
| `E202` | erro de visibilidade — o item nomeado não é visível a partir deste módulo | sim |
| `E203` | módulo não encontrado | **não** — veja abaixo |
| `E204` | dependência circular de constante | sim |

:::note{title="Importações e módulos ausentes são reportados sob E401 e E402"}
`E201` (importação circular), `E202` (erro de visibilidade — impondo privacidade
de módulos e campos) e `E204` (dependência circular de constante) são
ativamente emitidos pelo verificador de tipos.

`E200` e `E203` são entradas do registro sem pontos de emissão. Módulos
ausentes e símbolos importados ausentes são reportados sob os códigos de tipo
`E4xx`:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Se você vir `E402` para um módulo ausente ou `E401` para um símbolo ausente em
uma instrução `mount`, consulte a tabela `E4xx` abaixo — esses códigos carregam
múltiplos significados além de falhas de busca de módulo.
:::

Para `E202` em um [campo de registro](/pt-br/docs/language/types#field-visibility),
use o construtor público ou os acessores do tipo. Se o compilador relatar
[metadados de visibilidade](/pt-br/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)
ausentes, recompile o cog declarante a partir do código-fonte.

## Memória — `E3xx` {#memory-e3xx}

| Código | Significado |
|--------|-------------|
| `E310` | conflito de empréstimo; também uso após movimentação, índice inválido e referência `&checked` que pode escapar |
| `E311` | campo já emprestado — não é possível emprestar enquanto um campo dele estiver emprestado |
| `E312` | erro de tempo de vida |
| `E313` | não é possível mover um valor enquanto ele estiver emprestado |
| `E314` | conflito de empréstimo |
| `E302` | valor afim usado em um laço |
| `E303` | valor linear não consumido exatamente uma vez |
| `E304` | valor afim usado mais de uma vez |
| `E305` | uso de valor não inicializado ou parcialmente inicializado |
| `E306` | violação de capacidade |
| `E320` | alocação na pilha excede o limite seguro |
| `E321` | recursão ilimitada detectada |
| `E370` | violação de positividade em um tipo recursivo |

Veja [CBGR](../language/cbgr.md) para o modelo de referências em três níveis que
esses diagnósticos impõem.

## Tipo — `E4xx` {#type-e4xx}

Quatro destes carregam mais de um significado. A tabela traz a própria redação
do registro, porque o segundo significado costuma ser o que você encontrará:

| Código | Significado |
|--------|-------------|
| `E400` | incompatibilidade de tipos |
| `E401` | um nome não foi encontrado no módulo nomeado; também atribuição ou conversão (*cast*) inválida |
| `E402` | **módulo não encontrado**; também `Send` não implementado e aritmética mista `Int`/`Float` |
| `E403` | tipo infinito (autorreferencial); também `Sync` não implementado e função indefinida |
| `E404` | o tipo inferido não está totalmente determinado — anote-o; também implementação de protocolo ausente e campo ou método desconhecido |
| `E405` | método de protocolo não implementado |
| `E406` | falha na inferência de tipos |
| `E407` | tipo recursivo sem indireção |
| `E408` | incompatibilidade na aridade de argumento de valor dependente |
| `E412` | o valor não é uma função |
| `E413` | incompatibilidade de parâmetro genérico constante |
| `E414` | tipo ambíguo: não inferível sem mais contexto |
| `E415` | o nome não é um tipo |
| `E416` | `?` usado fora de uma função |
| `E417` | ciclo entre definições de tipo |
| `E418` | tipo existencial escapa de seu escopo |
| `E419` | restrição existencial não satisfeita |
| `E420` | incompatibilidade de *kind* |
| `E421` | incompatibilidade na aridade do construtor de tipo |
| `E422` | tipo associado não pode ser resolvido |
| `E423` | tipo associado ambíguo |
| `E424` | restrição negativa violada |
| `E425` | sobreposição de especialização |
| `E426` | restrição de ordem superior (*higher-kinded*) não satisfeita |
| `E429` | um padrão refutável em uma posição que deve sempre corresponder |

`E400` cobre incompatibilidades de tipo de valor, de permissão de referência e
de propriedade chamável, bem como erros de método ausente e de receptor não
resolvido durante a verificação de tipos de métodos.

### `E429` — o padrão precisa corresponder {#e429-the-pattern-has-to-match}

Três posições vinculam exatamente uma vez contra exatamente um valor, portanto
um padrão usado nelas deve corresponder sempre: um parâmetro de função
(correspondido contra o que o chamador passar), um `let` simples e uma cláusula
`let` de compreensão (vinculada uma vez por linha).

```verum
let n = 5;
let 7 = n;                       // E429: um literal corresponde a um valor dentre muitos
let 1..=9 = n;                   // E429: um intervalo, mesma objeção
let 1 | 2 = n;                   // E429: um padrão ou, uma alternativa pode falhar

set{ y for x in xs let 7 = x }   // E429: a cláusula vincula uma vez por linha
```

O caso refutável tem sua própria forma — `let … else { … }` — e uma
compreensão filtra com uma cláusula `if` ANTES de vincular:

```verum
let Maybe.Some(x) = v else { return; };            // válido

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // filtra primeiro
     let pair = email.split_once(&"@").unwrap() }  // depois vincula
```

:::caution{title="Um padrão de variante ainda não é capturado"}
`let Maybe.Some(x) = v;` sem um `else` ainda é aceito e vincula uma carga útil
não verificada — ler um campo de `x` então desreferencia nulo. Decidir a
refutabilidade para uma variante exige o tipo resolvido, e a verificação que
levanta E429 atua sobre a sintaxe do padrão: um *newtype* de variante única
desestruturado pelo nome (`let UserId(n) = id;`) sempre corresponde e precisa
permanecer válido. Até que essa metade chegue, escreva `let … else` sempre que o
tipo tiver mais de uma variante.
:::

Um código com três significados não pode ser consultado da forma como esta
página pretende ser usada — você lê a mensagem, não o número. A sobrecarga é
o motivo pelo qual `E200`/`E203` acima estão inativos: suas condições foram
incorporadas em `E401`/`E402` e o espaço de nomes de módulos foi mantido de pé.

Para `E400`, leia a mensagem para identificar qual informação de tipo está
disponível.

**O compilador não consegue inferir o tipo do receptor.** Em `item.consume()`, o
receptor é `item`. Verifique sua definição em busca de um erro anterior. Se uma
chamada no inicializador falhou, corrija essa chamada primeiro e verifique
novamente. Se o receptor for um parâmetro de *closure* sem restrições, forneça
seu tipo. Quando a mensagem nomeia um tipo concreto e um método ausente,
verifique a grafia do método e os protocolos no escopo.

**Uma incompatibilidade de tipos** nomeia o tipo esperado e o tipo que a
expressão produziu. Casos comuns incluem os seguintes.

**Um contêiner não é o seu elemento.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

A indexação produz o elemento — `let y: Int = xs[0];` — e `xs.len()` produz uma
contagem. Uma coleção nunca substitui um inteiro. Veja
[Marcadores de coerção](../language/coercion-markers.md) para saber quais tipos
podem substituir outros e por que contêineres são excluídos.

**Um tipo soma não é a sua carga útil.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Desembrulhe-o deliberadamente — `match`, `unwrap_or`, `?` — para que o caso
ausente tenha uma resposta.

**Um `Maybe` encapsulado duas vezes.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() JÁ É Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

A correção é retornar `xs.first()` diretamente.

**Uma chamada indireta precisa de uma assinatura resolvida.**

Quando o compilador não consegue determinar o tipo de uma função armazenada, o
diagnóstico identifica um parâmetro por sua posição baseada em um ou aponta para
o tipo de retorno. Verifique os argumentos de tipo fornecidos ao construir ou
chamar a função. Para um tipo associado não resolvido, verifique qual
implementação de protocolo o fornece. Um limite de aninhamento ou tamanho de
tipo significa que o compilador não conseguiu terminar de verificar a
assinatura.

**O acesso a arrays nativos precisa de um layout de armazenamento conhecido.**

Um array fixo pode usar armazenamento empacotado ou uma representação de lista.
Para ler seu comprimento ou acessar um elemento, o compilador nativo precisa
saber qual layout chega àquela operação. Verifique os valores de retorno em cada
ramo e os argumentos passados à função nomeada no diagnóstico.

Para um erro dentro de uma função, o número da instrução VBC é uma posição
baseada em zero no bytecode da função. Uma mensagem que mencione verificação de
parâmetros, em vez disso, aponta para o layout do argumento de entrada. Inclua o
nome da função e o diagnóstico completo ao relatar uma falha.

**Uma restrição de chamável é separada de suas propriedades observadas.**

Quando restrições de propriedades chamáveis discordam, o diagnóstico mostra
tanto a restrição exigida quanto a informação disponível do corpo. Por exemplo,
`bound: excludes {Async}` promete execução síncrona, enquanto
`bound: unrestricted` não fornece tal promessa. `observed: unknown` significa
que nenhum conjunto finito de propriedades de corpo foi estabelecido; não
significa que a função seja conhecida como assíncrona ou síncrona. Um limite
superior como `bound: at most {Async}` permite essa propriedade sem afirmar que
ela foi observada. Um `observed: {Async}` conhecido é exibido com o prefixo
`async fn`, e um `observed: Pure` conhecido não possui propriedade assíncrona.

Essas anotações entre colchetes são evidências de diagnóstico, não sintaxe de
código-fonte. Um retorno de chamada (*callback*) com propriedades desconhecidas
ainda não pode satisfazer uma restrição que exclua `Async`. Veja
[Funções](../language/functions.md) para anotações de chamáveis.

`E407` significa que um tipo contém a si mesmo sem indireção — um valor dele
exigiria tamanho infinito. Insira `Heap<T>`, que coloca a ocorrência recursiva
atrás de uma alocação:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Observe que um *percurso* recursivo sobre uma árvore assim precisa que o `Heap`
seja aberto antes de o filho ser passado adiante — passar `left` onde se espera
um `&Tree` é um `E400`, não um `E407`.


## Verificação — `E5xx` {#verification-e5xx}

| Código | Significado |
|--------|-------------|
| `E500` | contrato violado |
| `E501` | predicado de refinamento inválido; também: uma função meta declarada pura possui efeitos colaterais |
| `E502` | uma função meta usa contextos de tempo de execução, que não estão disponíveis em tempo de compilação |
| `E503` | uma função pura possui efeitos colaterais |
| `E504` | `.await` usado fora de um contexto assíncrono |
| `E505` | função correcursiva é não produtiva |
| `E506` | argumento meta viola seu refinamento |

`E501` **é** uma rejeição do seu programa, e este parágrafo costumava dizer o
oposto — que o resolvedor havia esgotado o orçamento. Essa era a redação do
registro, não a do compilador. O código tem exatamente dois pontos de emissão e
nenhum deles menciona tempo limite:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Executar `grep` pelo próprio código é o comando óbvio e o errado: `.code("E501")`
e a mensagem que ele carrega ficam em linhas diferentes, portanto uma busca
orientada a linhas mostra o código sem o texto ou o texto sem o código. As duas
mensagens acima são o que os pontos de emissão constroem.

Portanto, leia-o como "o predicado em si não é um refinamento válido", ou como
uma violação de pureza em uma função meta. Veja
[Tipos de refinamento](../language/refinement-types.md).

`E504` foi corrigido na mesma revisão e pelo mesmo motivo. O registro o chama
de "pós-condição não estabelecida"; seu único produtor no verificador de tipos
relata

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

que é o que o leitor realmente verá. Esse caso é invisível para a verificação
automática de códigos de erro do site, porque a mensagem é montada como
`format!("E504: {}", message)` com o texto fornecido de outro lugar — algo útil
de saber se você estiver contando com essa verificação para capturar essa
classe.

## Contexto — `E6xx` {#context-e6xx}

| Código | Significado | Emitido? |
|--------|-------------|----------|
| `E600` | contexto não fornecido | sim |
| `E601` | conflito de contexto | **não** |
| `E602` | ciclo de contexto | **não** |
| `E603` | incompatibilidade de contexto | sim |
| `E604` | contexto não permitido aqui | sim |
| `E605` | contexto indefinido | sim |
| `E606` | contexto não possui tal método | sim |
| `E607` | subcontexto inválido | sim |
| `E608` | contexto excluído utilizado | sim |
| `E609` | violação transitiva de contexto negativo | sim |
| `E610` | protocolo não contextual em uma cláusula `using` | sim |
| `E611` | violação direta de contexto negativo | sim |
| `E612` | conflito de apelido de contexto | sim |
| `E613` | contexto usado mas não declarado na assinatura da função | sim |

`E600` significa que uma função declarada com `using [Database]` foi chamada a
partir de um escopo sem `provide` para ele. Veja
[Sistema de contextos](../language/context-system.md).

`E601` e `E602` são reservados em vez de ativos. Ambos costumavam ser emitidos —
mas para condições pertencentes a outras categorias: `E601` relatava uma
violação de visibilidade e `E602` um nome ambíguo, nenhum dos quais é um erro
de contexto. Agora eles são relatados sob os códigos que já significavam isso,
[`E202`](#module-e2xx) e [`E105`](#name-resolution-e1xx), de modo que o contrato
de intervalos com o qual esta página abre — `E1xx` um nome, `E6xx` o sistema
de contextos — vale para eles também. Nada emite `E601` ou `E602` hoje.

## Assíncrono — `E7xx`, FFI — `E8xx`, Interno — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Nenhum destes nove tem ponto de emissão"}
todo código abaixo é uma entrada do registro que nenhuma parte do compilador
produz. Três categorias inteiras estão reservadas em vez de ativas.

| Código | Significado | Emitido? |
|--------|-------------|----------|
| `E700` | futuro cancelado inesperadamente | não |
| `E701` | violação de fronteira assíncrona | não |
| `E702` | erro de junção (*join*) de tarefa | não |
| `E800` | violação insegura de FFI | não |
| `E801` | incompatibilidade de ABI | não |
| `E802` | desreferência de ponteiro nulo em FFI | não |
| `E803` | tipo inválido para operando constante de assembly em linha | sim |
| `E804` | operando de saída de assembly em linha não é um *lvalue* | sim |
| `E808` | `provide` duplicado para um contexto | sim |
| `E900` | erro interno do compilador | não |
| `E901` | asserção do compilador falhou | não |
| `E902` | estado inesperado do compilador | não |

Eles estão listados porque o registro os contém e `verum --explain` responde
por eles — não porque um programa possa provocar um deles. Um uso indevido
assíncrono ou um erro de FFI aparece hoje como um erro de tipo comum `E4xx`, e
uma falha interna aparece como um pânico com *backtrace* em vez de um
diagnóstico codificado.

`make check-doc-error-codes` mantém isso em quatorze códigos citados porém não
emitidos, de modo que a lista não pode crescer silenciosamente.
:::

Um `E9xx`, se algum dia aparecer, é um bug do compilador e nunca um problema
com o seu programa. Relate-o com a menor entrada que o reproduza.

## Lendo um diagnóstico {#reading-a-diagnostic}

Três hábitos compensam:

1. **Comece pela expressão que falhou primeiro.** Para uma incompatibilidade de
   tipos, compare `expected` com `found`. Ou a anotação ou a expressão pode
   precisar mudar. Se uma chamada posterior de método não tiver tipo de
   receptor inferido, verifique-a novamente após corrigir a expressão anterior.
2. **Confie no acento circunflexo (`^`) mais do que na linha.** Linhas de
   contexto são exibidas para orientação; o `^^^^` marca a subexpressão que
   falhou.
3. **Um `E1xx` antes de um `E4xx` geralmente o explica.** Um nome que o
   compilador não conseguiu resolver degrada tudo o que vem depois dele. Corrija
   o primeiro diagnóstico e execute novamente antes de ler o restante.
