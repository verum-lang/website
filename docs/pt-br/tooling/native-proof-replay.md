---
sidebar_position: 21
title: "Reprodução nativa de provas"
description: "Documentação do Verum: Reprodução nativa de provas."
locale: "pt-br"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/pt-br/docs/tooling/native-proof-replay"
---

# Reprodução nativa de provas {#native-proof-replay}

`verum_proof` é a implementação portável do verificador de termos nativo do Verum. O núcleo do compilador reexporta essa implementação, de modo que integrações embarcadas e consumidores do compilador utilizam as mesmas regras. O pacote não requer o compilador, o LLVM nem um solucionador SMT.

## Início rápido {#quick-start}

Execute a contraparte executável em Verum para o julgamento de identidade polimórfica verificado pelo `verum_proof` sob `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Julgamento exato {#exact-judgment}

O perfil `verum-native/1` admite um julgamento fechado `term : statement`. Seus termos dão suporte a funções dependentes, pares dependentes, universos e tipos de identidade com eliminação. As variáveis utilizam índices de de Bruijn. Variáveis de universo nomeadas são parâmetros formais; nenhum axioma arbitrário de termos é importado dos metadados.

Um julgamento contém um `statement` fornecido de forma independente e um `certificate` com `term`, `claimed_type` e `metadata` inertes. O `statement` deve corresponder exatamente ao tipo reivindicado decodificado. Tanto o verificador por substituição quanto o verificador por normalização por avaliação (normalization-by-evaluation) devem aceitar. A verificação inclui a boa formação do tipo reivindicado, e não apenas a comparação com o tipo inferido.

Este exemplo completo prova que todo tipo no primeiro universo possui uma função identidade:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Salve-o como `identity.json` e execute a partir da árvore de código-fonte do Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

O processo emite um único relatório JSON. Um relatório bem-sucedido possui `outcome: "accepted"`, `accepted: true`, `diagnostic: null`, o perfil lógico e uma identidade derivada das fontes exatas de verificação. Os relatórios também registram os limites de admissão selecionados e, para a reprodução isolada, a política de processo solicitada e os tetos instalados do sistema operacional. Em caso de falha, o processo encerra com código diferente de zero. A identidade do verificador dá suporte à reprodutibilidade; ela não é uma assinatura digital nem uma prova da corretude (soundness) do verificador.

## Igualdade definicional {#definitional-equality}

Para uma função dependente, a conversão compara os dois lados no mesmo argumento ligado fresco. Por exemplo, se `g c` é uma função, então `λx. g ((λy. c) x) x` e `g c` são definicionalmente iguais. A aplicação interna reduz para `c`. Substituí-la por `x` preserva uma dependência real, de modo que a reflexividade por si só não pode estabelecer essa igualdade para um `g` arbitrário. O perfil intensional admite a primeira igualdade por reflexividade.

Os parâmetros de universo variam de forma independente sobre os números naturais. Duas expressões de nível são iguais exatamente quando toda atribuição lhes confere o mesmo valor. Por exemplo, `max(u, u + 1)` é igual a `u + 1`. As expressões `max(u, v)` e `u` diferem quando `v > u`. Deslocamentos compactos retêm seu valor matemático através da fronteira de inteiros do formato de transmissão (wire).

## Extensionalidade de funções {#function-extensionality}

O perfil separado `verum-native-funext/1` adiciona extensionalidade de funções
dependentes. Um termo `FunExt` fornece `function_type`, `lhs`, `rhs` e
`pointwise`. Para um tipo função Π(x : A). B(x), o verificador exige que ambas
as funções tenham esse tipo e uma prova de Id(B(x), lhs(x), rhs(x)) para todo x.
Ele então produz Id(Π(x : A). B(x), lhs, rhs). Domínios arbitrários e famílias
de codomínio dependentes são suportados; testar finitamente muitas entradas não
pode fornecer essa premissa.

O verificador deve selecionar explicitamente a fundação, e o julgamento deve
nomear esse perfil exato:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Chamadores embarcados selecionam `Foundation::FunctionExtensionality` por meio
de `process::replay_with_foundation`. As APIs padrão de reprodução e de
certificados permanecem intensionais. Metadados e um nome de perfil submetido
não podem habilitar o princípio adicional por conta própria. Um relatório
bem-sucedido registra o perfil selecionado.

Provas de extensionalidade permanecem opacas: elas não reduzem à reflexividade,
mesmo para extremidades idênticas. A regra não adiciona reflexão de igualdade
nem irrelevância de provas. Tanto os algoritmos nativos quanto o verificador
Lean independente validam a premissa dependente. A formulação direta em Lean
usa `funext`, cuja auditoria de fundação relata `Quot.sound`. Trata-se de uma
premissa fundacional explícita, não de um axioma específico do projeto nem de
uma prova da corretude (soundness) de todo o verificador. A elaboração de código-fonte
sob `verum-source-pi-id/1` permanece intensional; essa capacidade nativa não
adiciona uma tática `funext` ao código-fonte.

## Contratos finitos de funções-fonte {#finite-source-function-contracts}

O perfil explícito `verum-source-finite/1` conecta corpos de funções comuns às
suas cláusulas `requires` e `ensures`. Ele admite valores booleanos e tipos
variantes fechados e sem campos, variáveis locais imutáveis, casamentos de
padrões (`match`) completos e sem guardas, condicionais e chamadas acíclicas a
funções auxiliares locais, incluindo auxiliares com contrato. Os construtores
devem ser qualificados pelo seu tipo declarante. Operadores de igualdade neste
perfil comparam booleanos; relações entre variantes podem usar casamento de
padrões.

Por exemplo, o ramo em `publish` estabelece o requisito de `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

O produtor traduz cada corpo de função real e vincula seu valor computado a
`result` em suas pós-condições. Para cada função com contrato ele constrói uma
prova de que, para toda combinação de construtores de entrada, a conjunção das
pré-condições implica a conjunção das pós-condições. Cada chamada a uma função
auxiliar com uma pré-condição contribui com uma prova separada de que o
requisito vale sempre que essa chamada é executada. Essas obrigações incluem
chamadas em contratos, bem como chamadas em corpos de funções.

As obrigações seguem a avaliação: `if`, `match`, `&&` e `||` protegem os ramos
que selecionam; argumentos de função e inicializadores locais permanecem
ansiosos (eager) mesmo se seus valores não forem usados. Cláusulas de contrato
formam uma conjunção ordenada com curto-circuito. Uma chamada usada para avaliar
uma pré-condição não pode assumir essa pré-condição nem uma cláusula posterior.
Uma função auxiliar sem `requires` deve justificar suas próprias chamadas para
toda entrada, mesmo quando seu chamador fornece um argumento constante.

A indução dependente completa fornece todos os casos de entrada; ambos os
verificadores nativos validam as folhas por redução. Contratos auxiliares,
requisitos de chamada e o contrato da função selecionada formam um único pacote
balanceado de prova em par dependente. Todo componente deve passar na
verificação: `ensures true` não pode ocultar uma chamada inválida nem uma
promessa falsa de uma função auxiliar. Nem um resultado booleano do hospedeiro
nem um campo de estado de obrigação substituem a evidência. A reprodução
independente em Lean verifica o mesmo certificado, e a tradução direta em Lean
verifica os termos de prova emitidos.

Submeta o exemplo completo como `source` em uma requisição com
`"profile": "verum-source-finite/1"` e `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Para verificar se as pré-condições admitem alguma entrada, use `verum-source-replay --check-requires < request.json` com um worker que suporte essa opção. Selecione `finish` no exemplo acima. Uma testemunha deve ter `ready = true`. Leia `implementation.requires_evidence.status` separadamente do veredito do contrato. O valor `inhabited` inclui uma tupla de argumentos verificada, `empty` prova que nenhuma tupla se qualifica, e `inconclusive` deixa a questão em aberto. Selecionar `publish` produz `unconditional` porque ela não tem pré-condição de entrada.

Um relatório bem-sucedido inclui o julgamento fechado, a função traduzida e seu
tipo, os hashes exatos do código-fonte e da declaração, e os hashes das
declarações auxiliares e de tipo usadas pela prova. Suas entradas em
`implementation.obligations` localizam cada componente do pacote por
proprietário, tipo e, para obrigações de chamada, intervalo exato da chamada e
função chamada. Um componente com falha identifica a chamada ou o contrato de
função no intervalo de código-fonte do diagnóstico. A função selecionada deve
ter uma pós-condição explícita. Construções não suportadas são recusadas mesmo
em argumentos não utilizados ou ramos inalcançáveis. Esgotar um orçamento de
entradas, prova, processo ou saída é inconclusivo; isso nunca estabelece uma
prova nem um contraexemplo.

Execute `verum-source-replay --supervised < request.json` para monitorar o tempo decorrido e a memória residente do processo filho. Use `--supervised --check-requires` para verificar também as pré-condições. O comprovante `verum-source-supervised/1` registra os limites solicitados em `worker.requested` e os confirmados pelo sistema operacional em `worker.installed`. Sem confirmação, `worker.installed` vale `null`.

Consulte primeiro o resultado geral em `outcome`. O supervisor distingue entre esgotamento de recursos (`resource_exhausted`), rejeição (`rejected`) e falta de suporte (`unsupported`). Uma verificação incompleta das pré-condições impede o resultado `accepted`, mesmo que o contrato tenha sido provado. O campo `report` contém o resultado direto quando disponível. A verificação nativa ocorre dentro do processo que verifica o código-fonte, por isso `report.native.worker` vale `null`. Para obter um comprovante nativo separado, envie `report.judgment` ao `verum-proof`.

O [caso de teste de transição](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
expressa preservação de invariantes e refinamento ponto a ponto como funções
Verum comuns. O [caso de teste de chamadas com contrato](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
adiciona funções auxiliares aninhadas e chamadas protegidas. Ambos incluem
verificações executáveis sobre todas as entradas que satisfazem suas
pré-condições de ponto de entrada.

A prova estabelece os contratos de código-fonte traduzidos sob pré-condições
explícitas. Ela não estabelece que essas pré-condições sejam satisfazíveis ou
que os contratos capturem todo requisito pretendido. Definições auxiliares
permanecem na computação traduzida; isso não é reutilização opaca de provas em
módulos. O elaborador de código-fonte faz parte da fronteira de confiança; o
rebaixamento pelo compilador, o comportamento executável, a titularidade de heap,
o escalonamento e a vivacidade (liveness) exigem argumentos de correspondência
separados. O perfil recusa aritmética, mutação, recursão, chamadas externas e
declarações com atributos ou dependentes de contexto. Especificações circulares
são recusadas juntamente com corpos recursivos. No Studio, abra **Execution options**,
selecione **Finite function contract** em **Proof scope** e informe o nome da
função em **Proof declaration**. **Check a declaration** usa exatamente esse
perfil; **Logical theorem** seleciona o perfil separado de teorema intensional.
As ferramentas revisadas de agentes aceitam a mesma seleção explícita de
`proof_profile`.

## Observações reversíveis e leituras {#reversible-observations-and-readouts}

A bateria de reprodução `verification/certificates/check_adaptive_observation.py`
verifica leis universais para adicionar uma observação XOR preservando sua
origem, recuperar o estado original aplicando a elevação duas vezes e
transportar uma leitura por meio de um refinamento provado. Leituras parciais
preservam o valor `Option` completo, incluindo ausência. Um teorema de fibra
separada prova por que uma observação que funde alvos distintos não consegue
reconstruir ambos.

Essas provas quantificam sobre tipos e funções arbitrários com níveis de
universo independentes. As leis de elevação com valores de função usam a
fundação extensional explícita; as demais leis permanecem intensionais.
Controles rejeitam o apagamento da origem, a reconstrução de bits arbitrários
por meio de uma leitura constante e a omissão de evidências exigidas. O
código-fonte Lean correspondente é `VerumExternalReplay/AdaptiveObservation.lean`.
Nenhuma das reproduções estabelece tradução de código em tempo de execução, um
registrador físico finito, custo de execução ou garantias de risco estatístico.

## Fatores observacionais condicionados a ações {#action-conditioned-observational-factors}

O módulo Lean de reprodução [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
verifica uma projeção de estados concretos para estados abstratos. Seu contrato
`Factor` preserva o resultado de cada ação e de cada consulta, incluindo a
indefinição semântica. Essas leis de um passo preservam o comportamento sob
toda sequência finita de ações. Os estados concretos podem ser infinitos: uma
projeção de contador provada universalmente ainda pode ter um espaço de
estados abstratos finito.

`check_sound` exige cobertura completa dos estados concretos, ações e consultas.
Uma verificação bem-sucedida sobre linhas amostradas não fornece essa cobertura.
Para um domínio infinito, o contrato precisa de uma prova universal ou de uma
restrição justificada a um invariante fechado. Esgotamento do verificador e
suspensão de recursos permanecem inconclusivos; eles não podem representar
indefinição semântica.

Um espaço de estados finito não implica um relógio finito autônomo. Um
transdutor de um estado pode ecoar uma idade externa ilimitada. `Separating`
exige adicionalmente que estados abstratos distintos tenham comportamento futuro
distinguível; ele identifica classes comportamentais na imagem da projeção, sem
provar alcançabilidade de todos os estados abstratos. A divisibilidade de
relógio precisa de uma ação de fase comutativa e de um relógio de mundo fechado
provado. Relacionar seu período à ordem de um grupo de unidades requer um
argumento separado de grupo e de correspondência de implementação.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
inclui o ambiente de origem no estado concreto. Uma testemunha exige cobertura
do mundo declarado, concordância das ações concluídas com suas transições e
preservação de cada leitura. Ela, portanto, transporta todas as relações de
ação do mundo, incluindo ações identidade, para o observador. A dependência de
entradas externas pode ser válida quando essas entradas respeitam esse contrato.
Uma leitura de idade absoluta não pode descender para uma fase repetitiva se
duas idades com essa fase tiverem valores de leitura diferentes. A
divisibilidade de relógio exige adicionalmente um incremento de fase provado e
fechamento real do mundo; um ciclo interno de programa por si só não fornece
nenhum dos dois.

Essas são provas de modelo em Lean. Elas não certificam um executável
arbitrário, uma representação aprendida, aquisição dentro de um orçamento ou
correspondência com um mundo externo. Elas não são táticas adicionais de prova de
código-fonte nem uma passagem automática de verificação de Rust para Verum.

## Reutilização de evidências de execução {#reusing-execution-evidence}

O módulo Lean [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
prova concordância completa de relatórios para o modelo existente de execução
finita de primitivas e chamadas. Com código, semântica de primitivas, limites e
uso inicial idênticos, as entradas precisam concordar apenas na pegada de
entrada conservadora do modelo. Essa pegada inclui os operandos de entrada de
cada instrução, incluindo chamadas ansiosas e instruções cujos resultados não
são utilizados. Entradas ausentes permanecem distintas de valores presentes. O
teorema preserva paradas, todos os registradores retidos, uso e diagnósticos,
em vez de apenas a saída selecionada.

O modelo usa seu medidor limitado especificado e não cobre instruções nativas
de desvio ou dobra (fold). Um rastro de execução (trace) que registra todo o
ambiente de entrada precisa de concordância mais forte do que a fornecida por
essa pegada. A reutilização nativa também exige titularidade semântica imutável,
verificações de interface e de ciclo de vida específicas do destinatário e
seleção bem-sucedida de raiz. Reutilizar evidências históricas de execução não
conta como executar o programa novamente: um adaptador deve contabilizar o
trabalho real de execução compartilhada e de admissão do destinatário
separadamente. Essas provas não instalam um cache em tempo de execução nem
certificam um adaptador externo arbitrário.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
conecta essa pegada à semântica existente de vinculação de entradas. Seu
certificado computado pode excluir estado ou portas externas selecionadas apenas
quando nenhum operando de entrada executado ansiosamente se refere a eles. Uma
instrução não utilizada que pode falhar ainda contribui para a pegada. Uma
leitura em um corte e consulta fixos pode reter seu valor enquanto uma porta de
prefixo revelado excluída muda; leituras dependentes de prefixo não satisfazem
esse certificado. Slots de vinculação válidos por construtor e a largura de
entrada verificada implicam vinculação bem-sucedida no modelo de valor puro; o
sucesso da vinculação não precisa ser assumido separadamente. Todas as portas
relevantes devem concordar, incluindo se um valor está presente. Com larguras de
entrada iguais, a mesma interface e o mesmo orçamento inicial, o modelo também
preserva o resultado completo de admissão, o relatório de execução e o orçamento
resultante, incluindo recusas. A conclusão bem-sucedida e a saída selecionada
provam então o mesmo valor no rebaixamento tipado puro existente.

Esse modelo de vinculação projeta valores; ele não executa código externo de
clonagem. Uma implementação nativa pode clonar cada slot de vinculação, incluindo
portas não utilizadas. Uma implementação arbitrária de `Clone` em Rust pode
entrar em pânico ou alterar estado observável, e uma restrição `Copy` por si só
não impede uma implementação personalizada de `Clone`. A independência de
instruções, portanto, não estabelece independência completa de chamadas nativas.
Clonagem, comparação de interfaces, alocação e rastros capturados exigem sua
própria correspondência de implementação.

Isso permite raciocinar sobre o compartilhamento de um valor de leitura
bem-sucedido entre candidatos a observadores distintos. Cada candidato retém seu
próprio domínio de atualização, corte, nome, preço e evidência. Valores de
leitura iguais não transferem uma capacidade `Reading` entre cortes, e uma falha
de atualização posterior pertence ao seu próprio candidato. A recusa por recursos
não pode ser armazenada em cache como indefinição semântica. O teorema não
fornece nenhum cache em tempo de execução nem permissão para contornar a
admissão do destinatário; implementar a reutilização ainda exige titularidade
nativa e correspondência contábil.

## Suporte de domínio e varreduras retidas {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
separa leis gerais de suporte de um modelo finito de transição de memoização
exportado. As leis gerais preservam o suporte sob saídas iguais ponto a ponto,
combinam predicados de casos separados por conjunção e compõem uma varredura
parcialmente acumulada com seu sufixo restante. A reutilização exige uma chave de
domínio exata e uma entrada retida cujo valor seja o suporte das mesmas saídas
de filhos imutáveis.

Interseccionar **suportes de casos** é diferente de interseccionar conjuntos de
bits de domínio. Um conjunto de bits de saída `3` intersecciona tanto o domínio
`1` quanto o domínio `2`, enquanto esses dois domínios têm interseção vazia.
Substituir as duas verificações de suporte por uma única verificação de domínio
interseccionado descartaria um caso válido.

A reprodução congelada `synarc-domain-support-native-v1` verifica passos
unários de memoização capturados, alterações na contagem local de células,
recusas cobradas e estados de continuação. Ela retém o escopo desse formato de
exportação; não certifica projetos substitutos do produtor. Totais para trilhas
não registradas do produtor são verificados quanto à consistência aritmética,
não reconstruídos a partir da execução. Seu controle de proprietário externo diz
respeito à fronteira de achatamento existente. Essas observações finitas e leis
algébricas gerais não estabelecem escalonamento, comportamento de alocação ou um
refinamento universal de código Rust.

O adaptador `synarc-domain-incidence-native-v2` verifica uma representação
diferente: grupos imutáveis de posições originais de construtores, indexados pelo
domínio exato do argumento. [DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
prova que o agrupamento preserva cada posição indexada e sua multiplicidade.
O plano capturado deve ser igual ao agrupamento canônico das posições originais
consumidas, incluindo sua ordem. A reprodução de expansão verifica máscaras de
caso parciais e completas, omissão de grupos vazios, continuações de filhos com
titularidade, recusas cobradas e alterações locais de células retidas.

Essa exportação descreve construtores unários. Ela registra cursores de
expansão e contagens de células, mas não o conteúdo do bloco (slab) anexado pelo
Rust. Essas observações, portanto, não provam a escrita de publicação, o
comportamento de aridade superior nem implementações substitutas do produtor. As
leis gerais de agrupamento e as observações nativas finitas retêm esses
escopos distintos.

## Compromisso de acréscimo e observações de transferência {#append-commitment-and-handoff-observations}

O [adaptador de transferência por acréscimo](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
verifica os formatos explícitos de observação `synarc-causal-constructor-native-v4` e
`synarc-causal-constructor-native-v5`.
Ele verifica se o índice de catálogo é confirmado (committed) antes que uma
expressão seja entregue, se uma transação pendente retém sua identidade e cursores
comuns de escalonamento, e se passos recusados preservam cada campo registrado
do snapshot. O proprietário e as saídas emitidas devem corresponder à mesma
chegada previamente observada pelo indexador. A igualdade de snapshots utiliza
dados exatos, e não igualdade de resumos (digests) ou uma flag de sucesso
fornecida pelo produtor.

As [leis gerais de transferência](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
estabelecem as condições da função de transferência projetada. O formato mais
antigo registra uma flag `append_ready` sem o cursor necessário para derivá-la.
O formato mais novo exporta tanto o cursor bruto de despertar (wake cursor) quanto
o proprietário pendente do catálogo. Seu [modelo de despertar](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
deriva a prontidão a partir do índice pendente, do comprimento do catálogo
confirmado e da travessia completa do construtor. A reprodução verifica a
reinicialização do cursor na confirmação, cada visita paga e atualização do
construtor, e a sequência ordenada completa de visitas antes da transferência.
A indução prova que uma sequência concluída visita exatamente os índices do
construtor em ordem, sem visitas omitidas ou repetidas.

O proprietário pendente deve concordar com a mesma chegada indexada e com o
proprietário emitido. Durante a indexação, a postagem exibida de um construtor
pode mudar porque é uma consulta ao banco crescente de postagens. A reprodução
verifica essa consulta em relação ao banco registrado separadamente dos campos
retidos do construtor.

Ambos os formatos descrevem observações finitas congeladas. A reprodução retém
as identidades do código-fonte, do binário, da exportação e do recibo, e
verifica controles independentes de mutação. Ela não produz um certificado
nativo do Verum nem prova execuções arbitrárias de Rust. Estado oculto em tempo
de execução, comportamento de alocação, semântica de expressões e correspondência
universal de implementação exigem evidências adicionais. O sucesso para essa
exportação limitada não implica que outros testes do mesmo produtor passem.
Implementações alteradas do produtor continuam sendo alvos de verificação
separados.

A [prova de fusão derivada do código-fonte](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
vai além dessas observações para o método `merge` real do construtor. Ela
compila declarações inalteradas de método e tipo a partir das fontes nativas
retidas. Metadados do rustdoc são verificados em relação a testemunhas
exaustivas de campos e variantes compiladas com a configuração nativa de MIR:
o `cfg(doc)` implícito do rustdoc não deve alterar o layout admitido. A MIR do
método selecionado deve permanecer idêntica quando essas testemunhas estão
presentes. O Lean verifica a igualdade completa de registros para entradas
arbitrárias e campos retidos.
O mesmo modelo de despertar aceita um quadro retido arbitrário, de modo que a
prova conecta a reinicialização da implementação ao modelo quando sua condição
habilitadora é satisfeita. Nenhuma premissa assume que os campos intocados foram
preservados.

O perfil de tíquete de nascimento (birth-ticket) também extrai o getter
compartilhado real `idle`. Seu resultado é a flag explícita de adormecimento; um
nome de fase por si só não estabelece elegibilidade. A prova compõe esse getter
com a reinicialização e preserva o quadro completo de tíquete em construção,
tíquete admitido, tíquete ativo, heap e tupla. Esse é um resultado de primitiva
por visita. A conclusão do laço de despertar em Rust ao redor ainda é uma
obrigação de correspondência separada.

Campos portadores de titularidade permanecem valores arbitrários, em vez de
substitutos de contêineres vazios. O frontend recusa operações sobre campos não
interpretados e retém escritas que precedem um pânico de aritmética verificada.
Mutações semânticas compiladas devem produzir contraexemplos. Essa prova de
primitiva assume uma referência exclusiva válida e confia na seleção de
código-fonte revisada, no compilador Rust e no tradutor de MIR, incluindo suas
verificações nativas de metadados. Esse adaptador experimental de extração é
uma ferramenta de verificação externa, não o núcleo de provas do Verum nem um
certificado nativo do Verum. Ele ainda não prova a indexação de heap ao redor,
a contagem de referências, o laço de despertar, o escalonador ou o código de
máquina. Verificações nativas de alocação são controles finitos separados; elas
não estabelecem essas afirmações universais.

## Valores compartilhados em exportações externas {#shared-values-in-foreign-exports}

O [codec de observador adquirido](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
aceita árvores de valores históricas e o formato explícito de grafo
`synarc.value-dag.v1`. Um `ValueDag` possui raiz zero e uma tabela de nós não
vazia. Filhos em par referem-se a índices inteiros locais de nós; outros nós
usam os codecs estritos de folhas existentes. Todo nó deve ser alcançável.
Ciclos, índices externos, índices booleanos, nós de grafo aninhados e campos
inesperados são recusados. Referências para frente e para trás são válidas
quando o grafo é acíclico.

A extração utiliza uma travessia iterativa e emite uma vinculação Lean
compartilhada por nó, evitando a expansão em uma árvore exponencialmente maior.
Índices de nós e compartilhamento de alocação não são identidades semânticas:
compartilhar uma folha e alocar duas folhas iguais podem representar o mesmo
valor. A igualdade de valores é verificada no modelo Lean, não inferida a partir
da igualdade de JSON. A extração compacta não limita o custo da normalização
ou das provas de igualdade subsequentes. Em particular, um grafo compartilhado
profundo pode passar na validação estrutural enquanto sua definição Lean emitida
excede o orçamento de recursão ou de memória. Tal reprodução é inconclusiva:
aceitação estrutural, reexportação idêntica byte a byte e provas de igualdade
bem-sucedidas menores não podem substituir a verificação semântica inacabada.

O verificador periódico de fronteira de incumbente valida a codificação de valor
de cada corte enquanto verifica sua projeção de fronteira e de titularidade. Ele
não reproduz as transições de valor da VM. Uma verificação estrutural
bem-sucedida, portanto, não fornece prova dessas transições nem da implementação
nativa completa.

## Continuação exata de bancos de contagem {#exact-count-bank-continuation}

O módulo Lean [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
prova que acrescentar linhas aceitas concorda com somar seus bancos de contagem
rotulados. Ele conecta esses bancos ao pontuador categórico existente, de modo
que pontuar contagens fundidas concorda com pontuar as linhas concatenadas. Um
censo completo de células pode mudar de ordem; rótulos, multiplicidades e o
alfabeto declarado devem permanecer exatos. O suporte de células distintas
combina-se por união de conjuntos, e não pela soma de cardinalidades.

Razões finais são insuficientes para a continuação: dois prefixos com a mesma
pontuação podem pontuar de forma diferente após a mesma próxima observação. O
modelo inclui contraexemplos para identidades de células perdidas, evidências
duplicadas e preditores reiniciados independentemente. Seu teorema de
correspondência de passo bem-sucedido aceita qualquer representação de
armazenamento que prove a lei de consulta-atualização.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
adiciona uma junção verificada para resumos de intervalos físicos de observação.
Ambos os resumos devem ter o mesmo proprietário, identificando um livro-razão
de entrada imutável e uma revisão compatível de partição/classificador. Todo
intervalo deve ser disjunto, incluindo intervalos já presentes dentro de
qualquer uma das entradas. Dois ramos contendo o mesmo prefixo não vazio são
recusados; valores iguais em posições físicas diferentes ainda contribuem
separadamente. Divisões verificadas rejeitam cortes fora do intervalo original,
e juntar bancos válidos de prefixo/delta recupera o banco não dividido.

O teorema de junção aceita preserva contagens exatas e multiplicidade de
observação física quando os resumos de entrada correspondem a esse livro-razão e
classificador. A junção retém a ordem de intervalos fornecida; a equivalência
de tabelas de contagem não autoriza reordenar eventos físicos nem tratar a
reprodução como execução original. Um adaptador externo deve estabelecer a
identidade real do proprietário, a correspondência de entradas, o tratamento de
estouro de contadores finitos, a precedência de alocação e recusa e o tempo de
vida da evidência. Estado de execução pendente continua sendo uma obrigação
separada. Essas são leis de reprodução em Lean, não táticas adicionais de prova
de código-fonte do Verum nem um cache em tempo de execução.

Para um máximo exato sobre partições que preservam um histograma completo de
resultados, veja
[Máximo KT de contagem fixa](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Seus certificados nativos universais e a reprodução independente de termos em
Lean são distintos das verificações de exportações congeladas finitas e das
provas de implementações externas.

## Atualizações exatas de pontuação online {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
prova atualizações incrementais diretamente a partir do pontuador categórico
finito existente. Para um alfabeto fixo de tamanho `K`, total de contexto
antigo `N` e contagem antiga do símbolo selecionado `n`, o multiplicador KT é
`(2n + 1) / (2N + K)`. O multiplicador empírico de verossimilhança do pai é
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, com `0^0 = 1`.
Consequentemente, uma primeira observação tem multiplicador de verossimilhança
do pai igual a um e multiplicador KT igual a `1 / K`.

O mesmo multiplicador pode ser fatorado como `(n + 1) / (N + 1)` vezes
`((n + 1) / n)^n` vezes `(N / (N + 1))^N`. A igualdade exata e a positividade
de seus estágios são provadas. Um expoente zero ignora seu estágio antes de
construir a base: `n = 0` criaria, de outra forma, um denominador zero, e
`N = 0` um numerador zero que um cursor de razão positiva deve recusar. A
fatoração especifica um valor, não um limite de trabalho aritmético nem de
armazenamento.

Ambas as pontuações retêm o KT filho no numerador. A compressão multiplica pelo
fator KT do filho selecionado dividido pelo fator KT do seu pai; a pontuação
preditiva divide, em vez disso, pelo fator de verossimilhança do pai. As
contagens selecionadas são lidas antes de incrementar. O teorema de banco
completo preserva todas as outras células, e um filho vazio recém-alocado
contribui com um antes de sua primeira observação. Uma lei multilinha transporta
a correspondência através de uma atualização admitida existente, preservando
denominadores positivos. Recusas permanecem aderentes através da semântica de
continuação compartilhada; descartar uma linha rejeitada não pode produzir uma
pontuação bem-sucedida.

Essas leis racionais exatas permitem que uma implementação nativa evite copiar o
banco inteiro meramente para recomputar uma pontuação. Elas não eliminam as
contagens retidas, não estabelecem um limite de memória nem certificam uma
migração nativa. Um adaptador deve preservar o alfabeto congelado, a associação
filho-para-pai, as contagens antigas, a multiplicidade de amostras e o
comportamento de admissão. Estouro de inteiros de máquina, custos aritméticos de
tamanho arbitrário, suspensão e alocação permanecem obrigações separadas. O
comparador finito permanece um oráculo de validação independente.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
prova que multiplicidades completas de fatores podem ser agrupadas em potências
racionais exatas. O reagrupamento deve preservar cada fator original e sua
multiplicidade. Expoentes comuns podem ser cancelados em um quociente quando o
fator compartilhado é estritamente positivo; probabilidades absolutas permanecem
separadas. Essas leis assumem um único modelo fixo ao longo de todo o cálculo.
Fatores de probabilidade iguais não tornam as posições de observação
intercambiáveis: atualizações de bancos de contagem devem reter suas chaves
completas. Enumeração nativa, limites de inteiros, custos de execução e
publicação após conclusão bem-sucedida exigem verificações de correspondência
separadas.

## Tradução de programas e orçamentos de recursos {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` verifica traduções exatas
entre semânticas parciais de programas. Incorporações de programa, entrada e
saída possuem tipos independentes. A composição preserva ausência semântica e
resultados bem-sucedidos; refletir um valor bem-sucedido particular requer uma
incorporação de saída injetiva. Ausência semântica é distinta de suspensão
operacional.

Um mapa de orçamento monótono transporta um limite de custo explícito. Mapas
escalares de orçamento só se compõem quando ambos os contratos usam a mesma
semântica de custo acumulado, incluindo as cobranças reivindicadas de tradução,
busca, aquisição de biblioteca e execução. Um mapa decrescente não pode
justificar o descarte de trabalho já pago.

O modelo separado de trabalho pago carrega um par `(A, B)`: trabalho de
aquisição já pago e orçamento restante de execução. Passos sucessivos com
sobrecargas `a`, `b` e mapas de execução `f`, `g` produzem `(A + a + b, g(f(B)))`.
O trabalho pago nunca diminui, e a execução dentro do orçamento final fornece um
limite de tempo de vida de `A + a + b + g(f(B))`. Essa contabilidade aditiva não
descreve memória de pico; cada dimensão de recurso precisa de sua própria lei
de composição.

Tanto os verificadores nativos quanto a reprodução independente em Lean
verificam os termos. O código-fonte correspondente é
`VerumExternalReplay/ResourceTransfer.lean`. O transporte de perda ponto a ponto
requer perdas compatíveis em resultados terminais exatos. Uma agregação fixa
dessas perdas é preservada sob a fundação explícita de extensionalidade de
funções. Esses contratos não estabelecem medições de custo em tempo de
execução, busca ótima, aproximação probabilística ou validade estatística.
Controles de corrupção rejeitam sobrecarga apagada, trabalho pago descartado e
substituição de ausência por sucesso.

## Titularidade de alocações compartilhadas {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` é um modelo Lean externo de
contabilidade de alocações compartilhadas. Um slot denota uma alocação;
apelidos (aliases) alteram sua contagem de referências sem duplicar sua cobrança
de bytes. A liberação final remove a cobrança. Armazenamento de substituição
coexiste com a alocação antiga até a liberação, de modo que o rollback preserva
o pico registrado. Envenenamento (poison) bloqueia nova admissão enquanto retém
a autoridade existente de apelido e liberação. A retomada preserva a identidade
de computação fornecida quando suas condições de conta e capacidade são
atendidas.

`VerumExternalReplay/ResourceWake.lean` modela o consumo de uma espera elegível
antes do trabalho retomado. Alterações posteriores de capacidade não podem
reativar essa comporta consumida. Esperas de alocação ainda bloqueadas e
fronteiras inalteradas apenas de evidência permanecem bloqueadas. A prontidão
não reserva capacidade nem garante progresso: outro proprietário ou a
continuação retomada pode consumi-la, exigindo uma nova recusa.

`VerumExternalReplay/AdmissionRound.lean` separa visitas enfileiradas do slot
ativo. Sua dívida matemática exata pode exceder uma palavra de máquina em um sem
causar wrap nos contadores armazenados. As provas estabelecem a contabilidade de
visitas e somas diagnósticas verificadas; a cobertura de proprietários FIFO
permanece uma obrigação separada do chamador.

`VerumExternalReplay/PaidPrefix.lean` rastreia a próxima identidade exata em um
prefixo congelado de membros somente de acréscimo. A conclusão implica uma visita
positivamente paga a cada identidade capturada. Visitas não pagas, duplicadas e
fora de ordem não podem quitar identidades não visitadas. O chamador nativo deve
preservar essas identidades e fornecer despachos reais pagos; a prova não implica
progresso semântico nem que o escalonador eventualmente despachará cada membro.

O modelo mantém explícito o máximo de bytes representável. O adaptador de
exportação nativo `verification/external/lean/check_resource_ledger_export.py`
compara snapshots congelados de contas com operações provadas de reserva,
concessão, apelido e liberação. Ele verifica cota, bytes retidos, pico, cobranças
de classe e contagem de reservas, retendo o máximo exato sem sinal de 64 bits. A
porta de regressão recompila o modelo isoladamente, audita axiomas de teoremas e
exige rejeição semântica de observações alteradas. Esgotamento do verificador
não conta como uma afirmação falsa rejeitada.

Essas são leis de modelo e verificações finitas de correspondência, não
certificados nativos portáveis do Verum nem uma prova de toda a implementação
externa. Contadores de recusa diagnóstica, metadados de alocador, armazenamento
aninhado de carga útil, memória total do processo e vivacidade do escalonador
estão fora dessa projeção contábil. O desempacotamento (unboxing) descreve a
carga útil após o retorno de seu predicado de prontidão; ele não assume pureza
de callback. Novas alterações em tempo de execução exigem novas exportações
vinculadas ao código-fonte antes de reivindicar correspondência.

## Limitando a informação a partir de uma partição binária finita {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modela a predição binária fixa de
Krichevsky–Trofimov com probabilidades racionais exatas. Para qualquer partição
finita de observações, ele prova que a verossimilhança condicional dividida pela
verossimilhança do pai é no máximo o coeficiente binomial `C(n, k)`, onde `n`
conta todas as observações e `k` conta os resultados positivos. Separar os
resultados em células puras atinge o limite. O modelo também prova a recorrência
de predição e a positividade da probabilidade do pai.

Resultados positivos por si só não limitam o ganho de informação. Quatro
observações positivas e quatro negativas divididas em células puras dão uma
razão de verossimilhança de 70; misturar as mesmas contagens em duas células
balanceadas dá 18/35. Custos de nomeação permanecem parte da comparação:
multiplicar um fator de preço de 20 por oito nomes eleva-o acima de 70.
Contraexemplos exatos e controles de recusa semântica verificam essas
distinções sem logaritmos em ponto flutuante.

Essas são provas de modelo matemático finito verificadas pelo Lean. Elas não
provam uma garantia estatística a qualquer momento (anytime), correspondência com
um pontuador nativo ou aquisição bem-sucedida a partir de um rastro em tempo de
execução cujas contagens reais não tenham sido exportadas. Execução nativa e
termos de prova portáveis do Verum têm requisitos de evidência separados.

## Construindo números sem literais {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` verifica iteração parcial:
zero iterações preservam o resultado inicial, outra iteração aplica o sucessor
parcial e um resultado indefinido permanece indefinido. A indução prova que zero
seguido de sucessores expressa todo número natural matemático. Tanto os
verificadores nativos quanto a reprodução independente em Lean verificam esse
núcleo estrutural.

`VerumExternalReplay/NumeralPrograms.lean` conecta o resultado aos programas de
registradores intrinsecamente tipados existentes e ao seu teorema de composição.
O programa fechado não tem entradas e seu tipo literal é vazio. Uma
interpretação limitada separada retorna um número exatamente quando ele cabe no
intervalo declarado; o sucessor no máximo é indefinido. Para um intervalo sem
sinal de 64 bits isso significa que o estouro recusa, em vez de dar a volta para
zero ou produzir um valor ilimitado.
A conexão com o programa tipado e a aritmética limitada são teoremas em Lean, e não
primitivas nativas adicionais nem uma prova de que um enumerador em tempo de
execução emite todo programa desse tipo em tempo ou memória finitos.
`VerumExternalReplay/CheckedNumerals.lean`
conecta o sucessor verificado do modelo de VM observadora a essa interpretação
limitada, incluindo classificação de estouro, erros de aridade e de tipo. O
decodificador estendido de exportação em tempo de execução admite essa instrução
explicitamente; o decodificador legado retém seu vocabulário original.

`verification/external/lean/check_numeral_export.py` verifica programas
numerais nativos congelados, chamadas aninhadas e relatórios de execução de
fronteira em relação ao modelo de VM. A comparação inclui cada registrador
retido, contadores de despacho e chamada, conclusão ou recusa, e a localização
precisa e motivo da parada. Ela também verifica se as árvores de programas
originais e decodificadas exportadas concordam. Exemplos congelados cobrem
numerais fechados, o maior sucessor representável, estouro, aridade incorreta e
tipo de argumento incorreto; relatórios alterados devem falhar na verificação
pelo núcleo. Essas são verificações finitas de correspondência. Decodificação
portável de bytes, vinculação e contabilidade de células sintáticas,
comportamento de alocação e completude da enumeração em tempo de execução
exigem evidências separadas.

## Históricos físicos e escalonamento {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` verifica leis
universais para uma máquina de estados cujas observações físicas atualizam o
estado e cujos eventos de serviço o deixam inalterado. Apagar eventos de serviço
preserva o estado final completo. Dois históricos com as mesmas observações
físicas ordenadas, iniciados a partir do mesmo estado, portanto produzem o mesmo
resultado. Cargas úteis de observação podem reter identidades de origem e
identificadores físicos de eventos; nem a ordem nem a identidade da carga útil
são descartadas.

Os termos quantificam sobre tipos arbitrários de estado, observação e serviço em
níveis de universo independentes. Tanto os verificadores nativos quanto a
reprodução independente em Lean validam as provas indutivas. Controles rejeitam
a alteração de estado durante o serviço, o apagamento de uma observação e a
troca entre observações. O código-fonte correspondente é
`VerumExternalReplay/PhysicalTransducers.lean`. A repetição silenciosa
(stuttering) de serviço faz parte desse modelo matemático: aplicar o teorema a
um tempo de execução requer evidências separadas para suas transições reais,
incluindo comportamento de capacidade, estouro e recusa. Ele não certifica um
algoritmo de calibração nem uma garantia estatística.

## Tempo físico próprio e reinicialização {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modela um relógio de despacho com as
fases pronto (ready), em voo (in-flight) e terminal-pendente (pending-terminal).
Um recibo deve corresponder à origem, ao episódio e à idade pré-ação do relógio.
Um passo observado ou recusa avança a idade uma vez; um terminal reinicia a
idade mantendo o episódio antigo até o fechamento terminal. Entrega desconhecida
deixa a titularidade pendente. Publicar uma entrada de diário não torna seu
recibo de tempo não confirmado descartável, e um despacho não rastreado ainda
bloqueia a reinicialização enquanto estiver pendente. Uma reinicialização
recusada preserva o relógio e o estado local de episódio do chamador. O
esgotamento verificado de episódios nunca dá a volta para zero.

`verification/external/lean/check_physical_clock_export.py` compara
transferências (handoffs) nativas congeladas com essas operações. Ele verifica
continuidade de estado, recibos retidos, consumo, novas origens de
reinicialização e o estado de reinicialização projetado. O corpus retido inclui
execução comum e limites aritméticos injetados e explicitamente rotulados no
limite exato sem sinal de 64 bits. Regressões de prova auditam axiomas e exigem
rejeição semântica de observações alteradas.

O exportador Lean fornece evidências finitas de correspondência nativa.
Verificações complementares em Rust vinculadas ao código-fonte executam os
métodos de relógio de produção por meio do
[Kani](https://model-checking.github.io/kani/usage.html), usando inteiros
simbólicos de largura total e identidades reais de `Arc` da biblioteca padrão.
Elas verificam titularidade de primitivas, preservação de reinicialização
recusada, novas origens, recibos rejeitados retidos e estouro terminal em todas
as entradas admitidas por seus harnesses. Casos de alcançabilidade obrigatórios
exercitam limites aritméticos e ramos de recusa; guardas deliberadamente
quebradas, verificações de origem e comportamento de estouro devem produzir
contraexemplos.

A [regressão nativa de relógio](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
executável também verifica se o consumo bem-sucedido retém a aresta exata em
`Applied`, se a evidência terminal não pode produzir um sucessor de tick e se uma
reinicialização admitida invalida pontos retidos da origem antiga. Seus bytes de
código-fonte de produção são correspondidos ao mesmo recibo de compilação nativa
usado pelo corpus de rastros.

`verification/external/kani/rust_replay.py` retém bytes exatos do código-fonte,
seleções explícitas de código-fonte, harnesses, identidades da cadeia de
ferramentas e resultados brutos de verificação. Ele rejeita obrigações ausentes,
asserções de contrato inalcançáveis e coberturas obrigatórias não satisfeitas.
Esse resultado simbólico externo é separado de um certificado do núcleo do Verum
ou do Lean. A seleção de código-fonte e as premissas dos harnesses permanecem
partes revisáveis do contrato; um hash de código-fonte não prova que uma
especificação seja adequada.

Essas verificações de primitivas usam semântica sequencial de Rust e confiam no
compilador, no modelo da biblioteca padrão/alocador e no solucionador. Elas não
verificam intercalações concorrentes, composição completa de chamadores do
organismo nem autenticidade de captura. A disciplina afim da API privada de
recibos é imposta pelo verificador de tipos do Rust. Uma nova execução declarada
não certifica que o mundo externo foi reiniciado, e essas leis não estabelecem
nem um período finito nem uma representação em fator finito desse mundo.

## Ciclos do observador através de transições físicas {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
conecta os modelos de titularidade do observador e de relógio físico. Um fator
de fase finito deve avançar em toda atualização admitida dentro de seu
invariante e determinar leituras para toda consulta. Ecoar uma idade de consulta
externa não satisfaz esse contrato de autonomia. O fator não precisa ter um
período mínimo nem aceitar toda entrada possível.

Um passo pareado vincula ambos os recibos a uma única identidade de despacho
retida, à entrada real, ao corte exato do observador e à transição física
confirmada. Um tick preserva o deslocamento de fase relativo a partir do estado
e da idade retidos da âncora. A idade física não precisa ser igual à fase do
observador módulo o período. Um passo terminal ainda confirma a atualização do
observador e, em seguida, invalida a âncora de idade. Uma nova execução admitida
altera a origem do relógio e invalida essa âncora enquanto retém o estado do
observador; uma reinicialização recusada preserva ambos. A reancoragem usa a
fase real do estado retido e não pode fabricar a fase zero.

Essas são leis condicionais universais de modelo, com controles de rejeição
semântica para sucessores forjados, despachos externos, alocações obsoletas e
reinicializações inventadas. O adaptador nativo deve estabelecer que
identidades privadas de despacho autenticam ambos os recibos e sua entrada, e
que a avaliação real do observador implementa o fator de fase. Exemplos
congelados por si só não podem quitar essas obrigações. As leis não estabelecem
nem um período do mundo físico nem a descoberta automática de um fator adequado.

`verification/external/lean/check_source_cycle_export.py` junta recibos nativos
de preparação e confirmação da VM com o despacho capturado, o recibo físico
consumido e a transição de relógio aplicada. Ele verifica valores completos de
portadores e relatórios de execução, identidades exatas de alocação, inspeção
pública, metades pendentes e preservação de reinicialização. Uma ação incorreta
não pode se tornar um par válido meramente porque uma atualização autônoma
produz o mesmo valor sucessor.

Para programas de primitivas e chamadas léxicas suportados, o adaptador verifica
de forma independente toda a pegada de entrada ansiosa e prova a concordância de
execução sob alterações em entradas externas excluídas. Uma leitura externa não
utilizada ainda impede esse certificado. A flag de autonomia exportada por si só
não fornece prova. O argumento utiliza semântica fixa de primitivas e
vinculações independentemente válidas; efeitos externos, autenticidade de
captura e cobertura completa de chamadores permanecem obrigações de
implementação.

A reprodução de pertinência atrasada deriva as atualizações decorridas a partir
da cadeia de confirmações registrada e verifica seu resumo limitado e o índice
final de portador. Ela não infere o histórico a partir do resumo. Recibos de
trabalho nativo devem conservar sua concessão; relatórios de execução usam
orçamentos explícitos de verificação, sem reivindicar a reconstrução do débito
de recursos nativos. Prefixos omitidos e controles sintéticos permanecem escopos
de evidência explícitos.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
prova como um resultado de pertinência atrasada pode seguir um grafo de
transição determinístico fechado com um caminho inicial e um ciclo repetitivo.
Para um portador de tamanho `N` cujo estado final retorna ao índice `c`, ele
representa qualquer número `k` de atualizações com `min(k, N)` e
`k mod (N - c)`. A lei de transporte preserva o caminho inicial antes de aplicar
o módulo do ciclo, funciona a partir de todo índice de portador e prova a
composição incremental exata. A aritmética protegida limita os valores
armazenados e evita somar dois resíduos de largura total.

Esse resumo representa uma função de transição, não um histórico único nem uma
contagem de confirmações: voltas completas de ciclo podem ter o mesmo resumo.
Verificações reais de titularidade e revisão ainda devem impor um incremento por
atualização confirmada. A prova fornece um contrato aritmético para transportar
análise atrasada; ela não estabelece progresso de escalonamento nativo,
correspondência de implementação nem um ciclo do mundo físico.

A [reprodução aritmética respaldada pelo compilador](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
conecta uma implementação nativa congelada de transporte a esse modelo. Ela
compila o código-fonte Rust real selecionado para MIR, traduz suas operações sem
sinal e fluxo de controle suportados e verifica a aritmética resultante com o
Lean. A prova cobre todos os estados de 64 bits que satisfazem o invariante de
laço (lasso) e contagens lógicas decorridas arbitrárias. Guardas de estouro,
verificações de divisão por zero e a falha de pertinência original permanecem
explícitas. Verificações nativas de fronteira e mutações semânticas compiladas
separadamente complementam a prova universal.

Esse adaptador suporta um subconjunto escalar acíclico restrito e rejeita
instruções não suportadas. O compilador Rust, a seleção revisada de código-fonte
e o tradutor de MIR permanecem componentes confiáveis do frontend; o núcleo do
Lean verifica a prova traduzida. Esse resultado suplementar ainda não possui um
certificado nativo do Verum. Ele não certifica código de máquina Rust, programas
externos em geral nem os chamadores que avançam e consomem o resumo. Tempos
esgotados e falhas de ferramentas permanecem inconclusivos e não podem
satisfazer um controle de rejeição semântica.

## Partições canônicas de construção {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` particiona toda tupla finita não vazia
de IDs de chegada de filhos pelo seu ID máximo e pela primeira posição que
atinge esse máximo. Posições antes da âncora variam estritamente abaixo do
máximo; posições depois dela podem ser iguais ao máximo. O seletor construtivo
prova cobertura completa e disjunção para aridade arbitrária, incluindo máximos
repetidos.

Um predicado exato de admissão, como um limite de tamanho de árvore, preserva
essa partição única para tuplas admitidas. Isso permite que regiões cartesianas
finitas sejam escalonadas incrementalmente sem exigir primeiro uma camada
completa de tamanho. As leis dizem respeito a IDs imutáveis e à partição
matemática; elas não estabelecem tratamento nativo de estouro, justiça
(fairness) do escalonador, limites de recursos ou corretude dos programas
gerados. Tuplas vazias exigem um caso separado de construtor nulário.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
prova postos (ranks) para blocos alternativos ordenados e palavras de instrução
cartesianas. Uma alternativa ocupa `pool^arity × product(child cardinalities)`
nomes. Alternativas primitivas e de chamadas já capturadas têm peso de filho
igual a um; uma família de filhos vazia torna todo o seu bloco alternativo
vazio. Selecionar apenas um subconjunto plano preserva os radices ponderados
completos do catálogo original.

As leis estabelecem cobertura, injetividade e limites de posto, o passo
aritmético `rank′ = rank × radix + digit` e blocos disjuntos de comprimento
cumulativo incluindo seleção de saída. Endereços precedentes não precisam ser
enumerados. Contagens de filhos devem ser exatas: limites inferiores saturados
não determinam um ordinal. Aplicar essas leis a um tempo de execução exige
adicionalmente o mesmo catálogo imutável, titularidade de fatores e ordenação
que sua enumeração e codificação nativas.

## Serviço FIFO com trabalho retomável {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` estende o modelo compartilhado de
serviço FIFO com micropassos de cabeça retida. Chegadas são anexadas enquanto o
proprietário selecionado permanece na cabeça; um quantum concluído remove esse
proprietário ou o recoloca na fila após chegadas já admitidas. Recusa de
trabalho ou de armazenamento preserva a fila e não conta como serviço concluído.

Um proprietário já em uma fila finita recebe serviço concluído dentro de um
quantum por predecessor inicial mais o seu próprio, desde que cada quantum
interveniente tenha uma testemunha finita de conclusão. Aplicar essa premissa
exige armazenamento retido, concessões de trabalho e de armazenamento
eventualmente utilizáveis, entradas congeladas finitas e callbacks de primitivas
que terminam. Prefixos arbitrários de pausa não fornecem garantia de serviço. O
limite conta quanta concluídos; ele não fornece latência fixa, aceitação
garantida de candidatos, retenção ilimitada em memória fixa nem refinamento em
Rust.

`VerumExternalReplay/WorkDrain.lean` prova a contabilidade para uma visita
externa de serviço usando a concessão de trabalho existente do callback. Uma
concessão positiva é passada ao callback sem alterações; seu trabalho restante
não deve aumentar. Se ele não gastar nada, a transferência (handoff) consome
uma unidade. Caso contrário, não há cobrança extra. O custo exato da visita é
`max(1, native work spent)`, com um resto estritamente menor e não negativo.
Essa cobrança externa não refatura alterações de fase não pagas dentro de um
callback.

Para qualquer sequência finita admitida, os custos das visitas mais o resto
final igualam a concessão original. Tanto sua soma quanto o número de visitas são
limitados por essa concessão; rodadas adjacentes preservam a igualdade.
Concessões zero não admitem visitas. A sobrecarga administrativa pode variar com
o particionamento de concessões. Essas leis aritméticas não estabelecem
término de callbacks, preservação de titularidade nem correspondência de
implementação nativa.

## Reservando evidências antes da computação {#reserving-evidence-before-computation}

Uma computação adiada deve reter a declaração que determinou seu orçamento de
evidências. `verification/certificates/check_predeclared_evidence.py` verifica
leis de modelo para índices de reserva crescentes e injetivos, reservas
inalteradas na conclusão e recusa sem reembolso de um índice. A declaração é um
valor imutável: ela pode conter a origem, a procedência, o fim da calibração, a
assinatura, o endereço da família e o critério. Concluir computações em uma ordem
diferente não lhes atribui novos índices de reserva.

Buffers ordenados retêm sua reserva e sequência exata de linhas. Anexar lotes
compõe-se por concatenação; pausar deixa o prefixo inalterado, e transferir
retém esse prefixo. Um buffer de validação separado começa vazio em uma
fronteira de seleção fornecida. Essas leis estruturais possuem termos de prova
portáveis verificados tanto pelos verificadores nativos quanto pela reprodução
independente em Lean.

`VerumExternalReplay/PredeclaredEvidence.lean` também prova leis exatas de
admissão e de contabilidade de risco. Sua transição vinculada ao código-fonte
rejeita origens externas, ordinais de linha não crescentes e capacidade
esgotada. A calibração registra a última linha consumida, de modo que linhas de
ensaio devem ter ordinais estritamente maiores. A seleção registra o próximo
ordinal físico: a validação admite esse ordinal e os posteriores, mantendo as
mesmas verificações de origem, ordenação e capacidade. A alocação racional
`1 / ((j + 1) * (j + 2))` tem massa total de prefixo finito de no máximo um,
incluindo prefixos com reservas ignoradas. Essas extensões aritméticas e de
admissão são provas em Lean; elas não são primitivas aritméticas adicionais no
verificador de termos nativo.

`verification/external/lean/check_predeclared_export.py` verifica snapshots
congelados de declaração e seleção em relação a essas leis. Ele compara
identidade da declaração, ordinais nativos pagos, origem e procedência retidas,
prefixos ordenados de amostras, capacidade, entradas em cache versus derivadas
independentemente e admissão de validação. Para uma linha de pré-seleção
recusada, ele verifica se guardas comuns de origem, ordem e capacidade a
admitiriam, enquanto a fronteira de seleção a recusa e preserva o buffer. A
primeira linha fresca deve passar pelas mesmas guardas com a fronteira imposta.
Uma assinatura ausente permanece ausente; campos nulos correspondentes não podem
estabelecer uma assinatura. O relatório lista obrigações não verificadas,
incluindo texto diagnóstico de recusa, origens de substituição entre épocas,
semântica de critério e cardinalidade exata da gramática.

Aplicar o modelo a um programa requer testemunhas exportadas para a declaração
congelada real, proveniência de linhas, recusas de recursos e fronteira de
seleção. O modelo por si só não estabelece consumo único de um recurso em
tempo de execução, independência estatística ou que a validação começou após a
seleção física.

## Entradas não confiáveis e limites {#untrusted-inputs-and-limits}

Use o adaptador de processo para artefatos não confiáveis. Ele inicia um filho
novo antes de analisar os termos, limpa variáveis de ambiente herdadas e colhe o
processo filho na conclusão, erro ou tempo esgotado. O pai valida o perfil lógico
do worker, a identidade do verificador, a política de recursos e a consistência
do resultado. Metadados de prova não podem selecionar nem ampliar o orçamento do
verificador.

A política padrão de admissão permite 1 MiB de entrada, 65.536 nós de termos e
universos, e profundidade estrutural lógica 128. Uma verificação iterativa de
envelope JSON limita o aninhamento físico antes da decodificação; limites
lógicos são verificados separadamente.
`verum_source_proof` aplica a mesma verificação iterativa de envelope JSON com
pilha `O(1)` (`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`)
juntamente com limites estruturais de `AdmissionLimits` em
`SourceReport::decode_bounded` e `SourceReport::decode_for`, de modo que
relatórios de prova serializados válidos e recibos persistidos do Studio com
profundidade superior a 128 contêineres JSON sejam decodificados normalmente em
pilhas comuns sem atingir um limite fixo de 128 contêineres no analisador. A
política padrão de worker permite cinco segundos de tempo de relógio de parede,
três segundos de tempo de CPU, uma pilha de 16 MiB, 64 KiB de saída e um limiar
de encerramento por memória de 512 MiB. Esses são padrões do verificador, não
limites sobre o tamanho de teoremas matemáticos.

Chamadores selecionam uma política explicitamente. Para o exemplo da identidade
acima:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

A CLI também aceita `--max-bytes`, `--max-depth`, `--cpu-seconds`,
`--memory-bytes`, `--stack-bytes` e `--output-bytes`. Integrações embarcadas
usam `process::replay_with_limits` com um valor `limits::ReplayLimits`. A
reprodução confiável direta usa `admission::replay_with_limits` com
`limits::AdmissionLimits`. Políticas explícitas não são silenciosamente
limitadas aos padrões. Limites herdados do sistema operacional podem impor tetos
mais estritos, os quais o worker registra. Configurações de limites de processo
não suportadas não recorrem à reprodução ilimitada.

Os relatórios distinguem `accepted`, `rejected`, `unsupported`,
`resource_exhausted` e `inconclusive`. Um esgotamento estrutural ou conhecido de
orçamento do processo é `resource_exhausted`; um worker indisponível, falha
abrupta (crash) ou resposta inválida do worker é `inconclusive`. Códigos de
saída são 0 para aceitação, 1 para rejeição, 2 para requisição não suportada ou
erro de uso, 3 para esgotamento de recursos e 4 para resultado inconclusivo. Nem
o esgotamento nem um resultado inconclusivo estabelecem que o teorema seja falso.
Aumentar um orçamento autoriza mais trabalho de verificação; isso não fornece
evidência de prova ausente.

Sistemas Unix que suportam limites de espaço de endereçamento impõem o limite
selecionado. O macOS usa monitoramento amostrado de memória residente: o limiar
pode ser excedido entre amostras e não é uma garantia instantânea de alocação.
Implantações que exigem um limite rígido de memória agregada devem
adicionalmente restringir o serviço de worker no nível do sistema operacional ou
do contêiner.

A reprodução nativa verifica primeiro um julgamento por substituição explícita e,
em seguida, por normalização por avaliação. Cada algoritmo rastreia as premissas
de tipagem que ainda precisa estabelecer em uma pilha explícita de trabalho. Se
uma derivação esgotar seu orçamento de premissas, o relatório traz
`resource_exhausted` com o código de diagnóstico `derivation_limit`. O
verificador por substituição relata separadamente `normalization_limit` quando a
redução fraca de cabeça (weak-head reduction) fica sem passos. Ambos os
resultados deixam o julgamento em aberto.

A reprodução independente em Lean executa suas próprias regras de tipagem e
relata seus próprios limites de recursos. Seu orçamento de profundidade de
recursão e os orçamentos de premissas e redução dos verificadores nativos contam
operações diferentes. Use reprodução isolada para entradas não confiáveis para
limitar também o tempo de CPU e a memória.

Controles de certificados portáveis exigem vereditos semânticos concluídos da
verificação nativa e independente. Baterias vazias, resultados não suportados,
verificações esgotadas e relatórios inconsistentes reprovam na porta (gate).
Campanhas diferenciais também exigem trabalho não vazio e pelo menos dois
verificadores registrados distintos. A concordância entre algoritmos é
evidência de regressão, não uma prova da corretude (soundness) do núcleo.

Recibos de reprodução portáveis vinculam um UUID novo de invocação à bateria
exata, resultados esperados, fundações, fontes do produtor e hashes do
executável verificador. Use `--run-id` com um UUID novo gerado pelo chamador
para fluxos de trabalho automatizados; nunca o reutilize em uma nova tentativa.
A publicação usa substituição atômica. Trabalho interrompido permanece como
`running` ou `failed`, e recibos por execução ficam ao lado do relatório no seu
diretório `.runs`. Consumidores usam `certificate_runner.require_replay_report`
com o ID de execução esperado, manifesto de requisição e código de saída do
processo. A comparação de requisições preserva valores JSON exatos em cada
profundidade: `true`, `1` e `1.0` não podem substituir uns aos outros. Um
caminho, um recibo antigo ou um código de saída por si só não podem estabelecer
que a reprodução solicitada foi concluída.

Artefatos legados de auditoria de CLI não possuem essa vinculação de
entrada/execução. `verum audit --bundle` registra o estado atual de execução da
porta e a identidade do executável, e não carrega esses arquivos como evidência.
Seu campo `checks_passed` descreve a execução configurada da porta;
`l4_load_bearing` é falso. A admissão independente de provas ainda exige uma
declaração exata, premissas e um certificado verificado.

Níveis de universo usam inteiros limitados para serialização compacta e
sucessores estruturados para valores maiores. A largura do inteiro não limita a
hierarquia de universos. Tanto os algoritmos nativos quanto a reprodução
independente em Lean verificam a formação comum nesses níveis, incluindo a
espécie (kind) do tipo reivindicado, sem isenções de estouro. O teorema do
sucessor em Lean prova incremento exato e crescimento estrito. A implementação
real de deslocamento compacto é estruturalmente total; o Lean prova denotação
exata, preservação de literais limitados do formato de transmissão (wire) e
cancelamento de um deslocamento comum sob as condições declaradas do domínio do
formato de transmissão. Extração e remoção de prefixo também são estruturalmente
totais. O Lean prova que remover um prefixo disponível subtrai exatamente essa
quantia, preserva literais válidos do formato de transmissão e restaura a
denotação original quando o prefixo é adicionado novamente. A condição de
disponibilidade é essencial: remoção em excesso não é justificada por subtração
truncada de números naturais.
Achatamento e remontagem de máximos são funções totais no verificador Lean.
Suas provas preservam o máximo finito completo, incluindo entrada vazia e
remoção de zero, e retêm sintaxe válida do formato de transmissão sob condições
de entrada válida. Essas leis não estabelecem a corretude (soundness) de todo o
normalizador de níveis ou verificador de tipos.

## Escopo da evidência {#scope-of-the-evidence}

A aceitação diz respeito exatamente ao julgamento formal fornecido. Ela não
certifica que um teorema em prosa foi traduzido corretamente, que um programa em
tempo de execução implementa um modelo matemático ou que citações externas e
arestas de grafo são premissas válidas. A elaboração de código-fonte e teorias
importadas exigem contratos e evidências separados.

Um sistema de conhecimento deve vincular os resultados de reprodução ao
artefato de código-fonte exato, à revisão e ao verificador. Bytes alterados
exigem outra reprodução. JSON importado que afirma verificação bem-sucedida
nunca deve ser considerado confiável no lugar da execução do verificador.
Atualidade de dependências e validade de prova são propriedades distintas: uma
prova de uma declaração exata não justifica uma editada.
