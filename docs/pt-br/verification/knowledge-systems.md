---
sidebar_position: 5
title: "Perfil de Verificação para Sistemas de Conhecimento"
description: "Um perfil reproduzível de termos de prova e um contrato de integração explícito para o Noesis e outros sistemas que gerenciam teorias, suposições e evidências de verificação."
locale: "pt-br"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/pt-br/docs/verification/knowledge-systems"
---

# Perfil de Verificação para Sistemas de Conhecimento {#knowledge-system-verification-profile}

Um sistema de conhecimento precisa de mais do que um campo booleano “verificado”.
Ele deve reter o que foi verificado, sob quais suposições, por qual mecanismo e se
essa verificação foi concluída. Esta página define um perfil Verum restrito e
reproduzível, bem como os requisitos de interface para utilizá-lo no Noesis. O
verificador nativo portátil e o elaborador de código-fonte com escopo estão
disponíveis. O Noesis os integra por meio de trabalhadores limitados; sinalizadores
de sucesso armazenados nunca substituem a reprodução do artefato exato.

## Início rápido {#quick-start}

Modele o relatório estruturado `Accepted` / `Rejected` retornado ao validar um enunciado fechado de termo de prova:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## O perfil mínimo de termo de prova {#the-minimal-proof-term-profile}

A entrada é um certificado JSON `.vproof` fechado contendo `term` e
`claimed_type`. A autoridade é
`verum_proof::proof_checker::Certificate::verify` (reexportado por
`verum_kernel`), exposto por `verum check-proof`. Seu cálculo inclui funções
dependentes, pares dependentes e tipos de identidade com indução de identidade
baseada completa. Ele não possui axioma arbitrário nem construtor de testemunha
de solucionador.

No nível do termo de prova, suposições suportadas podem ser vinculadores Π
explícitos em um teorema condicional. Uma fundamentação ou construção sem suporte
exige um perfil de verificador declarado diferente; uma etiqueta de fundamentação
não pode estender as regras de inferência deste perfil.

### Perfil exato de código-fonte Verum {#exact-verum-source-profile}

`verum_source_proof` usa o FastParser de produção e uma interpretação lógica
explícita, `verum-source-pi-id/1`. Ele retém um contexto de vinculadores ordenado e
tipado com identidades estáveis antes do rebaixamento para termos de de Bruijn
nativos. Tipos, valores, premissas explícitas e nomes de universos permanecem
distintos. A declaração fechada inclui **todos** os parâmetros: aceitar
`Π(h : P). P` não estabelece `P` sem `h`.

O transporte é um envelope JSON estrito contendo `profile`, `source` (texto UTF-8
Verum real) e `declaration` (a declaração de nível superior selecionada). Trata-se
de um portador de código-fonte, e não de uma segunda linguagem de teoremas. Um
pequeno exemplo:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

Neste **perfil lógico**, tipos de função denotam funções dependentes totais. Isso
não certifica a terminação nem os contratos de funções executáveis arbitrárias. O
fragmento suportado inclui tipos/universos explícitos, famílias de funções
dependentes, hipóteses de lei dependentes de posto 2 apenas meta
(`fn<i: meta X>() -> E(...)`, instanciadas diretamente via aplicação explícita de
termo `law(j)` sem um argumento de tempo de execução fictício e elaborando para o
mesmo produto dependente que `forall i: X. ...`), aplicação, tipos de
igualdade/identidade e construtores de prova suportados. Por exemplo:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Nomes desconhecidos são rejeitados; importações e axiomas de nível superior não
relacionados não são admitidos silenciosamente no contexto do teorema selecionado.
Importações de bibliotecas, efeitos, definições recursivas e sintaxe sem suporte
precisam de suas próprias extensões verificadas.

### Transporte de igualdade e táticas com escopo {#equality-transport-and-scoped-tactics}

O perfil suporta `intro`, `rewrite`, `cases` e `induction` de identidade,
`exact`, `assumption`, `reflexivity` e composição sequencial com `;`. Cada prova
bem-sucedida produz um certificado nativo comum, verificado tanto por substituição
quanto por normalização por avaliação. Por exemplo, a igualdade de dois índices
transporta um valor entre os tipos correspondentes em uma família dependente:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` substitui ocorrências da extremidade esquerda de `h` na meta pela sua
extremidade direita; `rewrite < h` inverte essa direção. A correspondência usa a
estrutura de termo com escopo, incluindo identidades de vinculadores, em vez de
texto de identificador. `intro(name)` introduz um vinculador de função dependente;
`intro(x, y)` introduz dois. Um `intro` sem nome cria um vinculador anônimo
utilizável por `assumption`. Sequências aninhadas preservam esse escopo. Uma prova
deve fechar sua meta restante; sequências inacabadas e táticas após uma prova
concluída são rejeitadas.

Anotações de quantificadores compartilham o analisador de tipos regular, incluindo
famílias dependentes e tipos de identidade. Isso permite que uma prova introduza
uma hipótese de igualdade diretamente a partir de sua declaração quantificada:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Coloque a vinculação entre parênteses quando seu tipo contiver um nome
qualificado: fora desses parênteses, o primeiro ponto encerra a anotação e inicia
o corpo quantificado. Pontos dentro de argumentos de tipo delimitados permanecem
parte de seus nomes qualificados.

A reescrita constrói uma família de tipos e transporta evidência por meio do
eliminador de identidade nativo. Caminhos inversos são derivados usando a mesma
regra, sem um axioma de simetria. A família construída deve ser ela própria bem
tipada: alterar um índice não pode retipar silenciosamente um valor local que
dependa do índice original. Reescrever hipóteses com `at` e correspondência
implícita por conversão estão fora deste perfil. As verificações finais do núcleo
ainda usam igualdade definicional.

### Indução de identidade dependente de prova {#proof-dependent-identity-induction}

Uma prova de igualdade pode ocorrer na propriedade sendo provada. Para um caminho
`path: Path<a>(x, y)`, a indução de identidade baseada verifica uma família que
depende tanto da extremidade `y` quanto do próprio caminho. Evidência no ponto base,
com reflexividade, estende-se a toda extremidade e caminho:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` constrói a prova de reflexividade de `Path<a>(x, x)` neste
perfil lógico. Ele não introduz nenhuma suposição. `induction path` abstrai o
caminho e sua extremidade direita da meta e reduz a obrigação restante ao caso
reflexivo. Aqui `exact(base)` fornece essa evidência. `cases path` é equivalente
para provas de identidade; ambos se compõem com `intro` e outras táticas
suportadas. A mesma regra suporta famílias em universos explícitos distintos.

O certificado nativo contém `IdElim(motive, base, path)`. Seu motivo tem tipo
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, sua base tem tipo `motive(x, Refl(x))` e
seu resultado tem tipo `motive(y, path)`. Ele computa para a base somente quando
o caminho reduz à reflexividade. Meramente ter extremidades iguais não torna uma
prova neutra reflexiva, e a regra não afirma que todas as provas de uma igualdade
coincidem. O construtor de certificado existente `J` mantém sua semântica de
transporte dependente de extremidade.

### Hipóteses locais dependentes {#dependent-local-hypotheses}

A indução de identidade generaliza automaticamente hipóteses locais cujos tipos
dependem da extremidade ou da prova de igualdade, incluindo outros locais que
dependem dessas hipóteses. Isso funciona para parâmetros de declaração e locais
introduzidos por `intro`, mesmo quando um valor dependente ocorre antes do caminho
na lista de parâmetros:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

O motivo da indução quantifica `value` em cada extremidade. No ramo reflexivo,
`value` tem tipo `p(x)`, portanto `exact(value)` completa esse ramo. O certificado
gerado abstrai o valor do ramo com um lambda, realiza a indução de identidade e
aplica a função resultante ao `value: p(y)` original. O teorema retém todos os
seus parâmetros e suposições originais; nenhum valor existente é convertido para
um tipo diferente.

A generalização preserva a ordem de dependência, o sombreamento léxico e os
parâmetros de universo explícitos. Ela também trata hipóteses cujos tipos
mencionam a própria prova de igualdade e se compõe com novas induções de
identidade. Nomes locais referem-se aos seus valores de ramo reintroduzidos. Os
próprios parâmetros de extremidade e caminho permanecem disponíveis com seus tipos
originais; use `x` e `@builtin_refl(x)` ao expressar a extremidade e a prova
reflexivas em um termo de ramo.

O portador do caminho, a origem fixa e os parâmetros de que necessitam permanecem
fixos. A abstração de meta usa correspondência estrutural com escopo e deve
produzir uma família bem tipada para uma extremidade e um caminho arbitrários. Uma
família mal tipada é rejeitada; a generalização não justifica a eliminação de
laços fixos nem identifica provas arbitrárias. Reescrever uma hipótese nomeada com
`rewrite ... at ...` permanece uma operação separada e sem suporte neste perfil.
Tanto os verificadores nativos quanto a reprodução independente de certificados em
Lean validam as funções dependentes e os eliminadores de identidade gerados usando
suas regras existentes.

Compile o trabalhador hospedeiro autônomo sem LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

É necessário o conjunto de ferramentas Rust configurado do repositório. Um
hospedeiro confiável executa `verum-source-replay --worker` com um envelope de
código-fonte na entrada padrão (stdin), por meio do supervisor compartilhado
`verum_proof::process::run_worker`. A execução do trabalhador possui limites de
entrada/saída, tempo de relógio, CPU, pilha e memória. O uso direto do
trabalhador é uma interface de baixo nível; o supervisor hospedeiro fornece o
limite de tempo de relógio.

Um relatório bem-sucedido contém o SHA-256 completo do código-fonte, o intervalo
de bytes e o resumo da declaração, a identidade do elaborador, o telescópio
ordenado, a conclusão com escopo, a correspondência de universos e o julgamento
nativo. A identidade do elaborador cobre a implementação do analisador sintático e
da tradução; o verificador nativo tem uma identidade separada. Tanto a reprodução
por substituição quanto por normalização por avaliação devem concordar (sob
`verum-native/1` ou `verum-native-funext/1` selecionado explicitamente).
Os consumidores decodificam a saída do trabalhador por meio de
`SourceReport::decode_bounded` ou `SourceReport::decode_for`, que aplicam uma
verificação iterativa de envelope de contêiner JSON com pilha `O(1)`
(`REPORT_JSON_NESTING_LIMIT`) juntamente com os limites estruturais de
`AdmissionLimits`, de modo que relatórios de prova válidos com mais de 128
contêineres JSON sejam decodificados de forma limpa em pilhas de thread comuns.
O hash do código-fonte identifica a entrada; ele não prova que a tradução está
correta. Oráculos independentes de declaração/termo e testes adversariais de
escopo exercitam essa fronteira adicional.

O Noesis admite esse portador como `application/vnd.verum.source+json`. Apenas a
configuração de inicialização confiável seleciona
`--verum-source-checker /absolute/path`; o conteúdo do corpus e solicitações
remotas não podem escolher um programa. O motor verifica as identidades do
código-fonte e do intervalo, reconstrói a declaração completa a partir do
telescópio, verifica sua igualdade com o tipo reivindicado pelo certificado e
repete a reprodução nativa usando seu próprio verificador instalado. Uma
discordância entre elaborador e verificador nativo é inconclusiva.

Dependências exatas de código-fonte preservam citações e revisões de artigos.
Elas **não** certificam a equivalência semântica entre prosa e formalização. A
restauração de arquivos preserva esses bytes e vínculos, e a verificação é
executada novamente. Um relatório para uma revisão não pode certificar uma prova
alterada ou uma revisão futura por meio de um instantâneo histórico.

### Localizando erros de código-fonte {#locating-source-errors}

Um relatório de código-fonte malsucedido pode incluir `diagnostic_span`: um
intervalo semiaberto de bytes UTF-8 e o SHA-256 desse fragmento exato. O hash
completo do código-fonte e a declaração selecionada vinculam seu contexto. O
intervalo é independente do intervalo da declaração selecionada; um erro de análise
sintática de módulo pode ocorrer fora dessa declaração. Um intervalo vazio marca
um ponto de inserção, incluindo o fim da entrada.

Um consumidor verifica os limites, as fronteiras de UTF-8 e ambos os hashes antes
de destacar. Áreas de texto usam coordenadas UTF-16 e podem normalizar CRLF para
LF: a navegação deve considerar essa projeção sem alterar o código-fonte
armazenado. Se o texto, a declaração ou a projeção não corresponderem mais, o
cliente solicita uma nova verificação em vez de procurar uma palavra semelhante em
outro lugar. Um inspetor de grafo lê a revisão exata verificada, nunca
substituindo silenciosamente pela mais recente.

O relatório retém o diagnóstico primário do analisador sintático ou o intervalo de
elaboração conhecido mais interno. Ele não é uma lista exaustiva de erros.
Relatórios históricos sem esse campo opcional permanecem legíveis; relatórios
bem-sucedidos o omitem. Coordenadas não conferem autoridade de prova. Parênteses
agrupam expressões sem adicionar uma regra lógica: o termo encapsulado deve
passar pelas mesmas verificações nativas.

### Fronteira de código-fonte para meta {#source-to-goal-boundary}

Uma declaração de código-fonte e um termo de núcleo corretamente tipado são
entradas diferentes. A ponte mais antiga entre compilador e tática é uma API
diferente do perfil de código-fonte com escopo acima. Seus limites de admissão
permanecem:

| Ponto de entrada | Entrada aceita ou recusa explícita |
|---|---|
| `from_theorem_decl` | Proposições de teorema/lema sem parâmetros e sem premissas no vocabulário de proposições suportado; parâmetros genéricos, parâmetros de valor e cláusulas `requires` retornam `UnsupportedExpression` |
| `elaborate_theorem` | Usa a mesma conversão de meta e exige um corpo de prova suportado; tradução de meta sem suporte não produz certificado |
| `from_fn_decl` | A conversão de contrato de função de código-fonte retorna `UnsupportedExpression`; assinatura, resultado, relação de corpo e semântica de conectivos não são fornecidos por esta ponte |
| `from_refined_type` | A conversão de refinamento de código-fonte retorna `UnsupportedExpression`; seu tipo base real e vinculador não são substituídos por `Universe(0)` |
| `VerificationGoal` / `from_refinement` | A construção formal explícita de meta permanece disponível; `from_refinement` exige um `Term` de núcleo fornecido pelo chamador para o tipo base e um predicado/contexto suportado |

As APIs de baixo nível exigem entradas formais com escopo correto. Elas não
estabelecem uma tradução de uma declaração arbitrária de código-fonte, e construir
uma meta não a prova. Verificações de contrato voltadas ao compilador em tempo de
execução e via SMT são rotas separadas com suas próprias evidências e fronteiras
de confiança.

Proposições literais booleanas estão fora da codificação suportada pelo tradutor
de código-fonte. A CLI relata elaboração sem suporte como `Skipped`; uma execução
na qual todo teorema é ignorado falha, a menos que `--allow-empty` seja
solicitado. Um perfil de admissão não deve usar essa substituição para alegar
cobertura de provas.

Átomos de proposição livres podem ser generalizados como parâmetros formais
opacos; isso é distinto de traduzir o tipo de um parâmetro de código-fonte
declarado. O Noesis deve vincular o `claimed_type` formal exato à sua declaração
pretendida. O rótulo “verificado” de um produtor não estabelece essa
correspondência. O [exportador externo de provas](./proof-export.md) recusa alvos
de prova até que possa preservar a declaração de código-fonte tipada exata.

A fronteira de código-fonte é implementada em
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
e [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` não é inspecionado para aceitação lógica. Um nome de
teorema, caminho de código-fonte, rótulo de fundamentação ou contagem de recursos
reivindicada ali colocado não deve conceder autoridade a um consumidor.

## Reproduzir aceitação e rejeição {#reproduce-acceptance-and-rejection}

A partir de um checkout da linguagem Verum, selecione o binário explicitamente:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

O certificado de identidade deve ser aceito. O certificado de variável livre deve
ser rejeitado com um diagnóstico de variável não vinculada. Uma falha de
instalação, análise sintática ou processo não é o resultado negativo esperado.
Quando um verificador recém-compilado estiver sob avaliação, defina `VERUM_BIN`
para esse binário exato; um executável instalado globalmente não precisa conter
alterações do código-fonte.

Para a coleção de certificados versionada e os mecanismos de comparação:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Essas são verificações distintas. A auditoria da biblioteca exercita os
certificados retidos. A comparação em processo inclui os algoritmos direto e NbE
e um invólucro apoiado por manifesto em torno do algoritmo direto. A comparação
com Lean executa o verificador de referência do Verum escrito em Lean; ela não
prova todo teorema do Verum na própria lógica de objeto do Lean. Ferramentas
externas ausentes, entradas ignoradas e discordâncias entre verificadores devem
permanecer visíveis no relatório. O Noesis deve exigir que suas verificações
selecionadas sejam concluídas antes de publicar um recibo de aceitação.

Para propriedade de código-fonte e testes, consulte
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
e os [exemplos canônicos](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Limites da reconstrução a partir de diagnósticos {#limits-of-reconstruction-from-diagnostics}

Se dois históricos produzem diagnósticos retidos idênticos, mas exigem respostas
diferentes a uma consulta histórica, nenhum decodificador total desses
diagnósticos pode responder corretamente para ambos. Isso requer igualdade da
representação retida **completa**; a igualdade de um subconjunto selecionado de
campos é insuficiente. O resultado geral é provado em
`VerumExternalReplay.DiagnosticFactorization` e verificado como certificados
portáteis por `verification/certificates/check_diagnostic_fibres.py`. Aplicá-lo
a uma implementação de armazenamento ou mesclagem exige evidência separada para a
colisão de projeção e as respostas diferentes. Ele não certifica essa
implementação.

## Evidência que o Noesis deve reter {#evidence-that-noesis-must-retain}

O seguinte é um contrato de consumidor, separado do formato de transmissão atual
`.vproof`. Ele pode ser implementado sem depender do SYNARC.

| Registro | Significado exigido |
|---|---|
| Declaração | Declaração formal exata, sua codificação e um vínculo estável com a afirmação legível por humanos |
| Ambiente | Suposições, definições, importações e suas identidades de conteúdo; a fundamentação lógica selecionada |
| Artefato | Bytes exatos do certificado e um hash de conteúdo; proveniência do produtor |
| Perfil do verificador | Identidade do executável, versão do verificador/cálculo, política de decodificação e invocação |
| Política de recursos | Limites declarados, uso observado quando disponível, resultado de tempo limite ou esgotamento |
| Resultado | Aceito por este perfil, certificado rejeitado ou verificação incompleta/indisponível, com diagnósticos |
| Tradução | Declarações de origem/destino e a evidência de que seus significados pretendidos correspondem |

Um certificado rejeitado não prova a negação de seu teorema reivindicado. Uma
verificação incompleta não prova nem o teorema nem sua negação. Uma verificação
bem-sucedida prova o julgamento formal sob as suposições do perfil; ela não
verifica uma glosa em linguagem natural nem uma afirmação empírica sobre o mundo.

Toda alteração de dependência cria um novo contexto de verificação. Resultados
podem ser reutilizados somente quando as identidades completas de declaração,
ambiente e política ainda corresponderem, ou quando um transporte verificado
estabelecer a preservação necessária. Um título de teorema ou cadeia de citação
idêntica é insuficiente. Preserve o recibo antigo para seu contexto antigo em vez
de reescrever silenciosamente seu significado.

## Fundamentações e traduções {#foundations-and-translations}

`foundation_profile::FoundationDistribution` classifica citações de arcabouço
declaradas, relata nomes não resolvidos e verifica uma coleção finita de
incompatibilidades conhecidas. Em particular, o conflito UIP/univalência deve ser
interpretado no mesmo escopo de tipo/universo: UIP para uma família restrita de
conjuntos é diferente de afirmar UIP para todos os tipos em um universo
univalente. Um rótulo de categoria por si só não pode dirimir essa distinção.

O Noesis deve manter ambientes de teoria separados e tornar as interpretações
explícitas. Para uma tradução `T` da teoria `A` para a teoria `B`, a preservação
de provas exige um mapa justificado de cada derivação de origem admitida
`A ⊢ p : P` para uma derivação de destino `B ⊢ T(p) : T(P)`, com as suposições
traduzidas registradas. Fidelidade, conservatividade e equivalência são
propriedades mais fortes e precisam de seus próprios argumentos. Um arquivo de
destino que introduz `T(P)` como um axioma registrou uma suposição, e não
transportou sua prova de origem.

[Exportação de provas](./proof-export.md) e
[reprodução em provador externo](../architecture/external-prover-verification.md)
devem, portanto, ser classificados pelo artefato que realmente verificam:
andaimes de declarações, derivações formais e exportações condicionais de
metateoria têm força evidencial diferente.

## Disciplina de recursos {#resource-discipline}

A admissão nativa de certificados verifica o escopo de vinculadores durante a
travessia estrutural. Uma variável fora de escopo produz `unbound_variable` no
estágio `admission`, incluindo ocorrências em argumentos descartados, campos de
tipos de dados e ramos de indução. Uma validação de escopo bem-sucedida não
implica uma verificação de tipos bem-sucedida.

Um serviço de provas aceita artefatos não confiáveis. Os limites devem cobrir
decodificação, tamanho e profundidade de termo, conversão, alocações e o processo
externo. Um contador de combustível em uma única rotina de redução não limita toda
a transação de verificação nem seu pico de RAM. Use isolamento de processo e
limites externos de recursos onde o verificador selecionado não fornecer essas
garantias.

O contrato pretendido é monótono em evidência: esgotar um orçamento não concede
nenhuma nova autoridade lógica. Um serviço pode tentar novamente com um orçamento
maior enquanto retém a declaração e o ambiente. Seu recibo deve distinguir uma
tentativa limitada de uma rejeição concluída e não deve transformar uma forma
normal truncada em uma forma normal afirmada.

## O que esta arquitetura torna possível {#what-this-architecture-makes-possible}

A direção útil do Verum é uma interface comum e inspecionável entre código
executável, termos de prova e dependências de teoria. Para o Noesis, isso dá
suporte a diversas capacidades concretas:

- **Reutilização de conhecimento sensível a suposições:** preservar quais
  resultados permanecem disponíveis quando uma fundamentação, definição ou teorema
  importado muda.
- **Trabalho verificado entre teorias:** separar traduções de vocabulário de
  interpretações que preservam provas e reter as obrigações de cada ponte.
- **Múltiplos produtores de provas:** humanos, táticas, solucionadores e agentes
  cognitivos podem propor artefatos por meio da mesma interface de admissão. Sua
  identidade não altera o requisito de prova.
- **Verificação limitada e revisável:** manter o trabalho inacabado acionável,
  reproduzível e distinto de afirmações estabelecidas.

Esses são requisitos arquiteturais com interfaces testáveis. A conclusão
significa que um adaptador real preserva essas distinções através de importação,
verificação, armazenamento e recuperação. O perfil não pressupõe um decisor geral
de consistência, uma fundamentação universal nem tradução automática de provas.
