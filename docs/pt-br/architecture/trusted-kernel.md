---
sidebar_position: 9
title: Fronteiras de Confiança do Núcleo
description: O verificador duplo autônomo verum_proof (verum-native/1), a fronteira fora do processo verum_source_proof, a infraestrutura mais ampla CoreTerm de verum_kernel e as garantias exatas de reprodução de certificados, atestações de resolvedores e registros de auditoria.
locale: "pt-br"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/pt-br/docs/architecture/trusted-kernel"
---

# Fronteiras de Confiança do Núcleo {#kernel-trust-boundaries}

A Verum separa a construção de provas da verificação de provas. A fronteira é
um contrato executável: um determinado verificador aceita um determinado termo
em um determinado tipo. Três crates distintos formam a pilha de verificação —
`verum_proof`, `verum_source_proof` e `verum_kernel` — e nomear um
crate isoladamente não identifica qual contrato de confiança foi exercido.

O objetivo arquitetural é uma linguagem de sistemas na qual provas, programas
executáveis e suposições explícitas permaneçam conectados. Uma conexão confiável
exige distinguir as seguintes superfícies.

| Superfície | Crate | Entrada e autoridade | O que a aceitação estabelece |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | JSON estrito `Judgment` (`profile`, `statement`, `certificate`), verificado por **ambos** `proof_checker` (substituição + WHNF) e `proof_checker_nbe` (NbE) | Ambos os algoritmos aceitam o `Term` fechado em `statement == claimed_type` sob a fundação selecionada (`Intensional` ou `FunctionExtensionality` opt-in) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | O mesmo julgamento `verum-native/1` em um processo filho isolado com tetos de `setrlimit` do SO e supervisão de relógio de parede | O mesmo veredito de verificação dupla, além de um `WorkerReceipt` verificado isolando entradas não confiáveis do processo hospedeiro |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` estrito (`verum-source-pi-id/1` ou `verum-source-finite/1`), analisado via `verum_fast_parser` e elaborado para um julgamento `verum-native/1` em um worker isolado | Bytes UTF-8 exatos do código-fonte e spans correspondem às vinculações SHA-256, a decodificação limitada impõe o envelope JSON e os orçamentos de `AdmissionLimits`, e o julgamento elaborado passa por `verum_proof`; **não** certifica o abaixamento do compilador nem a execução nativa |
| `proof_checker::Certificate::verify` e `proof_checker_nbe::verify_certificate` | `verum_proof` (reexportado por `verum_kernel`) | `Term` fechado e `claimed_type` | Verificação direta por algoritmo único sobre funções dependentes, pares, tipos de identidade, tipos de dados de primeira ordem/indexados e definições locais |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` nomeado mais amplo, contexto e registros de axiomas/indutivos | Aceitação sob as regras daquela API e suposições registradas |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Envelope `SmtCertificate` e hash esperado da obrigação | Verificações de envelope e associação de meta, seguidas de recusa explícita (`KernelError::UnsupportedSmtCertificate`) até que a reconstrução verificada regra por regra esteja disponível |
| Registros de auditoria e `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifestos de regras, citações e requisitos declarados | Inspeção estrutural e registros de proveniência (`StructuralOnly`), distintos da reprodução de teorema `Discharged` |

Fontes:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Início rápido {#quick-start}

Execute um teorema aritmético fechado verificado sem axiomas externos junto com sua função executável `main`:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Onde o núcleo se posiciona {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Declaração em código-fonte Verum"] --> SP["verum_source_proof<br/>(worker isolado: pi-id/1 ou finite/1)"]
    SP --> C["Julgamento fechado verum-native/1"]
    P["Produtor direto de certificado"] --> C
    C --> ADM["verum_proof::admission<br/>(decodificação estrita + limites estruturais)"]
    ADM --> A["proof_checker (substituição + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(ambos devem concordar)"]
    B --> V
    S["Resultado do resolvedor SMT + SmtCertificate"] --> R["verum_kernel: verificações de envelope + hash"]
    R --> W["Recusado: UnsupportedSmtCertificate"]
    F["Declarações de framework e manifestos"] --> T["VerificationVerdict::StructuralOnly"]
```

Para a rota mínima de certificados, não é necessário confiar na busca de táticas nem na
elaboração para produzir termos bem-tipados: o resultado é verificado novamente.
Contudo, verificar um termo não estabelece que seu tipo reivindicado seja a
afirmação pretendida pelo usuário. Vincular enunciados de código-fonte, definições
importadas e certificados é uma obrigação separada do produtor e do consumidor.

A ponte de AST para meta mínima recusa explicitamente parâmetros de teorema e
cláusulas `requires`, contratos de funções de código-fonte e tipos de refinamento de código-fonte.
Essas rotas retornam `UnsupportedExpression` antes de construir uma meta do núcleo.
Entradas formais explícitas `VerificationGoal` permanecem uma API separada. Veja a [fronteira de código-fonte para meta](../verification/knowledge-systems.md#source-to-goal-boundary)
para o fragmento aceito e os resultados de recusa.

## `verum_proof` e o verificador duplo `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) é o crate autônomo e portátil
de verificação de termos de prova; `verum_kernel::proof_checker` e
`verum_kernel::proof_checker_nbe` são reexportações finas de seus módulos.

O ponto de entrada de admissão `verum_proof::admission::replay` impõe um pipeline
estrito de múltiplos estágios para o perfil **`verum-native/1`** (intensional; o
verificador também pode optar explicitamente por `verum-native-funext/1` para extensionalidade
funcional, e artefatos submetidos não podem fortalecer silenciosamente o
perfil selecionado):

1. **Decodificação estrita e limites estruturais (`AdmissionLimits`)**: impõe
   tamanho máximo de entrada em bytes, profundidade iterativa de aninhamento de contêineres JSON, contagem de nós
   e profundidade de termos sem estouro recursivo de desserialização; rejeita campos
   JSON desconhecidos ou duplicados.
2. **Vinculação de escopo e enunciado**: verifica se todas as variáveis de de Bruijn estão
   fechadas dentro de seus ligadores e se `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Verificação dupla e independente de termos**: executa **ambos** o verificador por
   substituição/WHNF (`Certificate::verify_with_foundation`) e o verificador por normalização
   por avaliação (`proof_checker_nbe::verify_certificate_with_foundation`). Ambos
   precisam ter sucesso para obter `ReplayOutcome::Accepted`.
4. **Resultados operacionais tipados e identidade do verificador**: cada falha mapeia para
   um `ReplayOutcome` explícito (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) de modo que combustível de normalização ou limites estruturais
   nunca se passem por rejeição semântica. Cada `Report` carrega um
   resumo BLAKE3 `checker_identity()` sobre a política de admissão, perfil
   e fontes do verificador.

Para entradas não confiáveis, `verum_proof::process` (e o binário `verum-proof`)
executa a reprodução em um processo filho isolado com tetos de `setrlimit` do SO
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0`, e
`RLIMIT_AS` em Unix não macOS), além de supervisão por relógio de parede no processo pai, verificando
o `WorkerReceipt` retornado antes de aceitar o veredito.

## Fronteira de código-fonte fora do processo `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` fornece elaboração opt-in e exata do código-fonte sobre
o analisador de produção (`verum_fast_parser`) e `verum_proof`:

- **Dois perfis explícitos**: `verum-source-pi-id/1` elabora uma declaração
  de nível superior selecionada de `theorem`, `lemma` ou `corollary` (incluindo produtos
  dependentes escritos com `forall` ou hipóteses de lei dependentes de posto 2 apenas meta
  `fn<i: meta X>() -> E(...)` instanciadas via aplicação explícita de termo
  `law(j)`, enquanto recusa declarações com atributos que exijam semântica
  explícita); `verum-source-finite/1` verifica contratos de um fragmento de código-fonte
  finito total.
- **Vinculação exata do código-fonte**: cada `SourceReport` vincula o resumo SHA-256 de
  todos os bytes do código-fonte, o span UTF-8 exato da declaração, a identidade do
  elaborador e os `Report` e `Judgment` embutidos de `verum-native/1`
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Isolamento fora do processo e decodificação limitada de relatórios**: requisições de código-fonte
  não confiáveis executam em um processo worker limitado (`WORKER_LIMITS`,
  binário `verum-source-replay`) em vez de em processo dentro de um servidor ou IDE.
  Chamadores decodificam e validam a saída do worker via `SourceReport::decode_for(&bytes, &request)`
  (ou `SourceReport::decode_bounded` + `validate_for`), que realiza uma verificação
  iterativa em pilha `O(1)` do envelope JSON (`REPORT_JSON_NESTING_LIMIT`) e
  impõe os limites estruturais de `AdmissionLimits` — lidando com relatórios de prova válidos
  mais profundos que 128 contêineres JSON em pilhas comuns — antes de verificar perfil,
  declaração, hashes de código-fonte/span, identidade do elaborador e consistência do
  verificador nativo.
- **Limite de escopo**: nenhum dos perfis de código-fonte certifica o abaixamento do compilador,
  execução em bytecode ou geração de código nativo.

Para um grafo de provas Pi/Id, `verum-source-replay --modules-review` propõe um objetivo para revisão. Guarde o objetivo aprovado separadamente dos dados de entrada. `verum-source-replay --modules-replay approved.json` compara todo o grafo de importações com esse objetivo e envia cada juízo fechado ao executável `verum-proof` no mesmo diretório. A proposta por si só não certifica o teorema.

## O cálculo CoreTerm {#the-coreterm-calculus}

Duas linguagens de termos possuem papéis distintos:

- **`proof_checker::Term`** usa índices de de Bruijn, expressões de nível de
  universo, funções e pares dependentes, tipos de identidade, reflexividade
  e um eliminador de transporte indexado por extremidades. Ele também carrega declarações
  completas de tipos de dados de primeira ordem com campos dependentes e índices, construtores
  próprios, indução indexada e definições locais verificadas. Ele não possui construtor
  arbitrário de `Axiom`, SMT, refinamento ou cúbico.
- **`term::CoreTerm`** é a representação mais ampla com ligadores nomeados usada pela
  infraestrutura de elaboração e verificação. Ela também representa
  refinamentos, operações cúbicas, quocientes, indutivos, modalidades e
  axiomas registrados. A presença de um construtor não é prova de que todo
  uso na linguagem de superfície seja rebaixado para a linguagem mínima de certificados.

Veja a [referência de regras de termos de prova](../verification/trusted-kernel.md)
para o fragmento aceito. Consumidores devem nomear qual cálculo um artefato
armazenado utiliza; os dois não podem ser intercambiados mudando um rótulo de formato.

## Regras de tipagem {#typing-rules}

O verificador mínimo de certificados parte de um contexto vazio. Ele valida
o tipo reivindicado, infere o tipo do termo de prova e, em seguida, verifica a conversão.
Níveis de universo e substituições dependentes fazem parte dessa verificação.
Um julgamento aceito em contexto aberto é condicional àquele contexto; ele não
é um teorema fechado até que suas suposições sejam descarregadas ou abstraídas.

A função nomeada `verify_full` recebe um registro de axiomas; `verify_with_inductives`
também recebe um registro de indutivos. Suas fronteiras de confiança incluem as
declarações verificadas e as suposições explícitas usadas por essas rotas. Uma auditoria de registro bem-sucedida não substitui a
verificação de uma prova específica contra seu enunciado completo.

Para `CoreTerm::Refine` nomeado, a formação exige um tipo base em um universo
e um predicado aberto de tipo `Prop` no contexto estendido pelo ligador do
refinamento. O verificador normaliza o tipo inferido do predicado e impõe
independentemente a restrição de profundidade. Um booleano comum, valor de dados, tipo ou prova
de outra proposição não pode substituir a própria proposição. Um predicado booleano de
código-fonte precisa de reflexão verificada para uma proposição antes dessa fronteira.
A formação estabelece que o refinamento é um tipo; ela não fornece nenhum habitante
nem prova nenhuma instância de seu predicado. Essa regra não estende o cálculo
portátil separado de certificados com um construtor de refinamento.

## A função substitute {#the-substitute-function}

O verificador mínimo implementa a prevenção de captura por meio de deslocamento de de Bruijn
e substituição. A implementação mais ampla de `CoreTerm` usa
ligadores nomeados e geração de nomes frescos. Os algoritmos operam sobre
portadores diferentes e são testados separadamente.

Um teste de substituição pode detectar um defeito concreto de implementação. Um teorema completo
de preservação metateórica relacionaria adicionalmente todas as entradas admissíveis,
contextos e reduções. Essas são formas diferentes de evidência.

## Igualdade definicional {#definitional-equality}

A conversão depende do verificador escolhido e do ambiente disponível para
ele. O normalizador mais amplo pode desdobrar definições transparentes do registro
quando fornecido com seu registro; um axioma opaco permanece opaco. Assim,
adicionar um registro pode habilitar igualdades que uma chamada sem registro não
consegue estabelecer. Código de normalização compartilhado não torna os pontos de entrada
intercambiáveis.

Um verificador limitado pode falhar ao concluir uma conversão. Consumidores devem reter
esse resultado de recurso em vez de inferir que a proposição é falsa.
O [perfil de sistema de conhecimento](../verification/knowledge-systems.md)
especifica como manter essa distinção na evidência de verificação armazenada.

## `AxiomRegistry` {#axiomregistry}

O registro armazena declarações nomeadas, tipos declarados e atribuição de
framework. Definições transparentes e suposições opacas têm papéis
diferentes: uma definição tem um corpo para verificar; um postulado estende o que pode ser
assumido. Uma referência bibliográfica descreve a proveniência de uma suposição,
não um termo de prova que estabeleça essa suposição.

A classificação de perfis fundacionais pode expor incompatibilidades declaradas
e citações não resolvidas. Ela não prova consistência relativa nem
constrói uma interpretação fiel entre fundações arbitrárias.

## O certificado SMT {#the-smt-certificate}

`SmtCertificate` carrega uma versão de envelope, identidade do backend, bytes de rastro,
hash da obrigação e metadados de diagnóstico. O núcleo executável valida o
envelope antes de reportar `UnsupportedSmtCertificate`: saída opaca de resolvedor
não possui reconstrução verificada e não pode produzir uma testemunha de axioma nem uma prova.
Envelopes malformados retêm seus erros específicos de validação.

`replay_smt_cert_with_obligation` adicionalmente compara o hash esperado fornecido
antes de recusar evidência não suportada. Isso detecta um envelope de uma
obrigação diferente; um hash correspondente não é uma prova nem permissão para
admitir o resultado do resolvedor. O hash esperado deve vir da meta consumidora,
não do próprio certificado.

A admissão exige reconstrução verificada regra por regra ou um procedimento de decisão
verificado aplicado à obrigação exata. Diagnósticos e rastros de resolvedores continuam sendo
evidências úteis para investigação, mas não são derivações mínimas `.vproof`.
O inventário abstrato de regras registra `K_Smt` como `Unsupported` e o exclui
das regras de inferência exportadas e dos agregados de teoremas. Em `verum_kernel::verdict`,
inspeções estruturais, auditorias de manifesto e verificações de citação reportam
`VerificationVerdict::StructuralOnly` — explicitamente separado de
`VerificationVerdict::Discharged` — de modo que observações diagnósticas nunca conferem
autoridade de descarga de teoremas.

## Enumeração da TCB {#tcb-enumeration}

Para um certificado mínimo fechado, a fronteira de execução inclui o
verificador escolhido, o decodificador de certificados, a cadeia de ferramentas/runtime hospedeira e a máquina.
A fronteira de significado inclui adicionalmente a correspondência entre
`claimed_type` e o enunciado pretendido pelo usuário.

Rotas mais amplas adicionam suas próprias suposições: registros, atestações de resolvedores,
suposições de provas estrangeiras ou semântica de compilação. Mantenha essas dependências
anexadas ao resultado. A auto-hospedagem muda a linguagem de implementação;
ela não remove por si só a confiança no compilador nem estabelece consistência.

`KernelV0Kernel` chama o verificador direto de certificados antes de inspecionar
seu manifesto de bootstrap e requisitos de metateoria declarados. Portanto, ele
adiciona verificações de política, em vez de um terceiro algoritmo independente de verificação de termos.
Veja [verificação diferencial](../verification/two-kernel-architecture.md).

## Cobertura de testes {#test-coverage}

Execute a partir de um checkout da linguagem Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Os comandos de auditoria usam o binário `verum` no caminho selecionado. Registre sua
identidade e mantenha controles positivos e de rejeição junto ao relatório. Uma suíte que passa
fornece evidência para os casos exercitados; um manifesto limpo ou concordância
entre verificadores não é uma prova da solidez da implementação completa.

## Veja também {#see-also}

- [Perfil de verificação de sistemas de conhecimento](../verification/knowledge-systems.md)
  — verificações reproduzíveis e um contrato de integração com o Noesis.
- [Verificador confiável de termos de prova](../verification/trusted-kernel.md)
  — regras, linguagem de certificados e limites.
- [Verificação por provador externo](./external-prover-verification.md)
  — o que a aceitação por ferramentas externas estabelece.
- [Pipeline de verificação](./verification-pipeline.md)
  — integração voltada ao compilador.
