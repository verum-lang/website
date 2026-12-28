---
sidebar_position: 4
title: Núcleo Confiável
description: "Documentação da Verum: Núcleo Confiável."
locale: "pt-br"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/pt-br/docs/verification/trusted-kernel"
---

# O Núcleo Confiável {#the-trusted-kernel}

A Verum possui um pequeno verificador de termos de prova e uma infraestrutura de
verificação mais ampla na mesma crate. Esta página descreve o cálculo mínimo
de certificados e os mecanismos de auditoria em torno dele. Um certificado
aceito estabelece o juízo formal verificado por aquele ponto de entrada,
sujeito à sua implementação e ao seu ambiente de execução.

| Superfície | Papel |
|---|---|
| `proof_checker` | Verificação direta de certificados fechados com tipos dependentes e indução ordinária |
| `proof_checker_nbe` | Algoritmo alternativo de conversão e verificação para o mesmo fragmento |
| `kernel_v0` e `KernelRuleId` | Descrições de bootstrap, manifestos de regras e requisitos de metateoria declarados |

A [fronteira arquitetural](../architecture/trusted-kernel.md) distingue estes
elementos do cálculo mais amplo `CoreTerm` e das atestações de SMT. O
[perfil de sistemas de conhecimento](./knowledge-systems.md) descreve a
admissão reproduzível e o uso no Noesis.

---

## Início rápido {#quick-start}

Execute um lema limitado de ponto médio e sua função executável correspondente pelo pipeline de obrigações de prova:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Por que LCF, e por que tão pequeno {#1-why-lcf-and-why-so-small}

A rota de termos de prova segue o princípio do pequeno verificador confiável,
também central em sistemas de estilo LCF e em assistentes de prova modernos. A
construção da prova pode ser complexa; a aceitação é determinada por regras
explícitas de verificação.

1. Um cálculo fixo especifica os termos, juízos e regras de conversão.
2. Táticas ou outros produtores propõem termos nesse cálculo.
3. O verificador valida cada termo em relação ao seu tipo completo reivindicado.

O argumento condicional é preciso: se essas regras de verificação são sólidas e
sua implementação e execução as preservam, um termo aceito estabelece seu
juízo formal sob as suposições declaradas. Esse argumento não certifica uma
tradução de código-fonte nem substitui uma testemunha de resolvedor por uma
derivação nativa. As rotas mais amplas de SMT e de registro possuem dependências
adicionais de confiança, descritas na
[referência da fronteira do núcleo](../architecture/trusted-kernel.md).

O verificador mínimo suporta deliberadamente uma linguagem menor do que o
compilador mais amplo. Isso torna seu contrato mais fácil de inspecionar, mas
não estabelece uma vantagem de tamanho ou de solidez em relação a outros
assistentes de prova. Termos de refinamento, cúbicos, modais e de axiomas SMT
não se tornam admissíveis meramente porque suas implementações compartilham a
crate `verum_kernel`.

---

## 2. Camada A — `kernel_v0` (bootstrap no lado Verum, 10 regras) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` é o espelho em **linguagem Verum** do verificador da base
confiável. Ele reside em `core/verify/kernel_v0/` e fornece:

- Um manifesto canônico de 10 regras (um arquivo `.vr` por regra em `rules/`).
- Lemas de solidez em `lemmas/` (um arquivo por lema estrutural derivado:
  `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Formas de juízo por regra em `judgment.vr` (no nível superior ao lado de
  `context.vr` e `core_term.vr`).

As dez regras:

| Arquivo | Regra | O que faz |
|---------|-------|-----------|
| `rules/k_var.vr` | `K-Var` | Consulta de variável `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Formação de universo `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Formação de tipo Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Introdução de abstração λ |
| `rules/k_app_elim.vr` | `K-App-Elim` | Eliminação por aplicação |
| `rules/k_sub.vr` | `K-Sub` | Cumulatividade de universos |
| `rules/k_beta.vr` | `K-Beta` | Conversão β `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | Equivalência η `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Positividade estrita (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Admissão de axioma de framework |

O modelo-fonte expõe termos brutos da linguagem-objeto por meio de
`core_term`. O módulo `judgment` detém os payloads privados de `Derivation`.
Funções de regra verificam os contextos e tipos de suas premissas antes de
construir um resultado. Use `extend_context` com uma derivação cujo termo seja
um tipo. A consulta de variável eleva o tipo do vinculador armazenado para o
contexto atual. A introdução de universo retorna `None` quando o próximo nível
de universo excede `Int.MAX`. A aplicação substitui o argumento pelo vinculador
no contradomínio e rejeita um índice irrepresentável. A conversão reproduz
passos direcionados de testemunha contra o tipo carregado pela derivação
original.

`term_of` e `type_of` retornam valores opcionais. Uma testemunha de
positividade descreve uma declaração de construtor e não possui termo nem
tipo. Um axioma avançado (*forward axiom*) possui um tipo declarado e requer
uma autorização selada e vinculada ao contexto. A biblioteca-fonte não possui
emissor público para tais autorizações. O verificador de provas nativo e a
auditoria de manifesto fornecem evidência separada da verificação de tipos
desses módulos-fonte.

A porta de auditoria `verum audit --kernel-v0-roster` percorre o manifesto e
confirma que cada regra possui seu arquivo `.vr` correspondente. Desvio entre
o manifesto e o sistema de arquivos é uma falha de compilação.

`kernel_v0` é intencionalmente escrito em código-fonte Verum, não na linguagem
de implementação hospedeira. O manifesto mantido em `core/verify/kernel_v0/`
é consumido por `KernelV0Kernel` — o slot de invólucro respaldado por manifesto
na [porta diferencial de núcleos](./two-kernel-architecture.md). O slot ancora
a verificação estrutural de tipos, a limpeza da auditoria de manifesto, a
pegada de metassolidez e o despacho estrito de intrínsecos por regra; revisões
futuras podem adicionalmente compilar o próprio manifesto Verum em um
verificador auto-hospedado.

---

## 3. Camada B — `proof_checker` (a base confiável) {#3-layer-b-proofchecker-the-trusted-base}

A base confiável reside no módulo `proof_checker` e implementa um Cálculo das
Construções estendido: funções dependentes (Π), pares dependentes (Σ) e tipos
de identidade intensionais (Id), tipos indutivos de primeira ordem e
definições locais transparentes, com expressões de nível polimórficas em
universos.

As regras de verificação são:

| # | Regra | Assinatura (informal) |
|---|-------|-----------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Domínios de índice e campos de construtor são bem formados; campos situam-se no universo declarado; índices recursivos e de resultado são verificados contra o telescópio de índices |
| 15 | T-Construct | O construtor pertence à declaração completa; seus argumentos são verificados contra os campos dependentes e determinam os índices de resultado |
| 16 | T-Induct | O motivo varia sobre todos os índices e o valor indexado; cada ramo é verificado contra seu telescópio gerado, incluindo hipóteses indutivas recursivamente indexadas |
| 17 | T-Let | Verifica o valor e, em seguida, verifica o corpo com essa definição transparente em escopo |

A igualdade definicional (T-Conv) verifica `α + β + η + level-eq + ι`, em que
`ι` é a regra β da indução de caminho `J(_, h, refl) → h` e a projeção β
`fst(a, _) → a` / `snd(_, b) → b`. A indução ordinária reduz em um construtor,
inserindo chamadas recursivas apenas nos campos recursivos declarados. Uma
definição local desdobra-se por substituição segura contra captura. A regra η de
par dependente identifica `(fst(p), snd(p))` com `p` em seu tipo comum
verificado; ela não identifica componentes trocados ou duplicados.

A linguagem `Term` carrega estas variantes:

| Variante | Carrega | Papel |
|---|---|---|
| `Var(i)` | índice de de-Bruijn `i` | consulta de variável vinculada |
| `Universe(l)` | expressão de nível `l` | um universo; habita `Universe(succ l)` |
| `Pi(A, B)` | domínio + contradomínio | tipo de função dependente `Π x:A. B` |
| `Lam(A, b)` | corpo anotado com tipo | λ-abstração tipada |
| `App(f, x)` | função + argumento | aplicação |
| `Sigma(A, B)` | domínio + contradomínio | tipo de par dependente `Σ x:A. B` |
| `Pair(a, b)` | ambos os componentes | construtor de par `(a, b)` |
| `Fst(p)` | o par | primeira projeção |
| `Snd(p)` | o par | segunda projeção |
| `Id { ty, lhs, rhs }` | portador + extremos | tipo de identidade `Id(A, a, b)` |
| `Refl(value)` | o valor | prova de reflexividade `refl a` |
| `J { motive, base, scrutinee }` | predicado + caso base + caminho | transporte de igualdade dependente de extremo |
| `IdElim { motive, base, scrutinee }` | motivo dependente de caminho + caso base + caminho | indução baseada de identidade (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | declaração completa e telescópio de índices | identidade de tipo de dado indexado |
| `Construct { data, constructor, args }` | declaração + índice do construtor + campos | aplicação de construtor pertencente |
| `Induct { scrutinee, motive, cases }` | valor + família de resultado + ramos | indução dependente ordinária |
| `Let { value, body }` | valor verificado + corpo vinculando o índice zero | definição local transparente |

A identidade de tipo de dado inclui a declaração completa, não apenas seu nome.
Um campo de construtor é `Value(type)`, `Dependent(type)`, `Recursive` ou
`RecursiveAt(indices)`. Tipos `Value` usam o contexto circundante; tipos
`Dependent` enxergam adicionalmente um vinculador para cada campo precedente,
com o campo mais recente no índice zero. `Recursive` denota a mesma declaração
não indexada; `RecursiveAt` aplica a família envolvente aos índices no
contexto dos campos precedentes. Cada construtor também fornece seus índices
de resultado no contexto de todos os seus campos. Domínios de índice podem
depender de índices anteriores. A construção verifica cada argumento e deriva o
resultado a partir desses índices; ela não confia em um índice de resultado
reivindicado. Todos os tipos de campo devem ser bem formados dentro do
universo da declaração. Ramos vinculam cada campo em ordem de declaração,
seguido imediatamente por sua hipótese indutiva quando o campo é recursivo.
Campos dependentes posteriores referem-se aos valores dos campos, não às
hipóteses inseridas. Essa representação verifica positividade por construção e
não admite apelidos de nomes adiantados (*forward-name aliases*).

Definições locais transparentes mantêm seus tipos verificados. Reutilizar uma
definição verifica a conversão contra esse tipo antes de considerar seu corpo;
famílias de pares dependentes esperadas ainda podem exigir a verificação da
introdução original. O verificador por substituição mantém definições acíclicas
e seus tipos compartilhados em seu quadro original de vinculadores. A redução
de cabeça fraca desdobra uma definição apenas quando seu valor é necessário; a
conversão rastreia cada vinculador adicional de telescópio. Isso evita expandir
bibliotecas inteiras de provas em cada uso, preservando o escopo léxico e o
orçamento de redução existente. O verificador por normalização captura apenas
slots de ambiente referenciados, preservando os vinculadores locais de
telescópio. A inferência lambda verifica cada domínio em ordem e normaliza a
assinatura dependente final uma única vez, evitando normalização repetida em
cada vinculador circundante.

A admissão nativa limita o tamanho de entrada, nós lógicos e profundidade de
vinculadores separadamente do aninhamento físico de JSON. O worker isolado
também impõe orçamentos de CPU e de tempo de relógio de parede e um limiar de
encerramento por memória. Exceder qualquer orçamento de recursos resulta em uma
recusa inconclusiva, nunca em uma prova aceita ou em um contraexemplo.

### 3.0 Polimorfismo de universos — Expressões de nível {#3-0-universe-polymorphism-level-expressions}

Os universos não são uma escada plana de 32 bits; o portador é uma expressão
estruturada `Level` que suporta esquemas polimórficos em universos. Um nível
possui as seguintes formas:

- **`Concrete(n)`** — um nível fechado `Type@n` para algum natural `n`.
- **`Var(u)`** — uma variável de nível `Type@u`, usada por esquemas
  polimórficos.
- **`Succ(l)`** — o sucessor `l + 1`.
- **`Max(a, b)`** — a junção `max(a, b)` de dois níveis.
- **`Offset(l, n)`** — adição exata `l + n`, armazenada de forma compacta em
  vez de alocar um nó sucessor por unidade.

A igualdade sobre níveis usa normalização algébrica de sucessores e máximos.
Expressões fechadas cujos valores cabem no portador concreto podem reduzir para
um nível `Concrete`. Um sucessor além desse portador deve reter sua estrutura
simbólica exata; saturá-lo para o maior nível concreto identificaria universos
diferentes. Os verificadores direto e NbE compartilham essa álgebra de níveis,
portanto a comparação entre eles isoladamente não pode detectar todos os
defeitos nela. O verificador de referência independente em Lean também
decodifica e normaliza expressões `Offset` compactas. Seus controles de
reprodução cobrem deslocamentos grandes e aninhados, fatoração de prefixo
comum, estouro concreto e limites de nível alterados. Ambos os decodificadores
de transmissão rejeitam campos inteiros fora da faixa e objetos de construtor
ambíguos. A representação compacta evita trabalho proporcional ao deslocamento
numérico; a igualdade permanece conservadora para expressões simbolicamente
diferentes.

A inferência de universo concreto ainda pode rejeitar um sucessor que não possa
ser representado por sua API limitada. A normalização simbólica exata não
estabelece completude para níveis arbitrariamente grandes nem elimina limites
de recursos. O decodificador aceita níveis numéricos legados e as formas
estruturadas suportadas. Um consumidor que não implemente `Offset` deve rejeitar
esse construtor; não deve reinterpretá-lo como um nível concreto saturado. As
identidades de verificador e de formato de certificado pertencem ao perfil de
verificação.

Um esquema polimórfico `λ(A : Type@u). λ(x : A). x` passa na verificação de
tipos com `Π(A : Type@u). Π(_ : A). A` para toda variável de nível `u` — o
núcleo nunca precisa instanciar `u`.

Um `Concrete(MAX)` maximamente saturado não tem sucessor concreto
representável, portanto `Universe(Concrete(MAX))` é rejeitado com
`UniverseOverflow` em vez de dar a volta para `Universe(Concrete(0))`,
preservando a estratificação estrita de universos.

O núcleo expõe uma API bidirecional: `infer` sintetiza um tipo para um termo
em um contexto; `check` verifica que um termo possui um dado tipo. Juntos,
eles implementam toda a disciplina de verificação de tipos das dezessete
regras.

### 3.1 O que esta camada NÃO faz {#3-1-what-this-layer-does-not-do}

Uma restrição deliberada de escopo. A base confiável NÃO:

- Verifica tipos de refinamento (`Int { p }` requer SMT — tratado pela
  infraestrutura mais ampla, não pela base confiável).
- Decide proposições arbitrárias ou igualdade além das regras de conversão
  implementadas.
- Verifica primitivos cúbicos (`HComp` / `Transp` / `Glue`) — estes ficam em
  camada acima da base confiável por meio do conjunto de regras do núcleo mais
  amplo.
- Inspeciona axiomas citados via `@framework` (estes são folhas tratadas pela
  auditoria do grafo de aplicação).
- Suporta tipos de dados mutuamente recursivos, nem campos recursivos aninhados
  ou com valor funcional. Tipos de dados de primeira ordem e famílias
  indexadas, incluindo vetores indexados por comprimento, são suportados
  diretamente.
  Um axioma de `kernel_v0` não estende `proof_checker::Term`.

A escolha é deliberada. Um núcleo mais amplo admite mais programas diretamente;
um núcleo mais restrito torna menor a *superfície que um revisor precisa
auditar*. A Verum equilibra essa escolha incluindo Π / Σ / Id e indução
estrutural de primeira ordem. Operações cúbicas, refinamentos e assinaturas
de tipos de dados mais ricas permanecem separados deste fragmento portátil de
certificados. Nem um manifesto de regras nem um rótulo de auditoria suprem
evidências ausentes.

### 3.1a Construções derivadas na base confiável {#3-1a-derived-constructions-in-the-trusted-base}

Com Π / Σ / Id todos verificáveis pelo núcleo, as seguintes construções são
deriváveis sem nenhuma adição de regras:

- **Conjunção** como `Σ x:A. B` (Σ não dependente)
- **Existencial** como `Σ x:A. P x` (Σ dependente)
- **Simetria** da igualdade: `J(λx. Id(A, x, a), refl_a, p)` tem tipo
  `Id(A, b, a)` dado `p : Id(A, a, b)`
- **Transitividade** como `J` aninhado
- **Transporte** ao longo de um caminho: `J(λx. P x, h, p)` leva `h : P a` a
  um valor de tipo `P b`
- **Congruência** de `f`: motivo `λx. Id(B, f(a), f(x))` descarregado por `J`
  em `refl_(f(a))`

Essas derivações são verificadas pelo núcleo assim que o usuário as nomeia;
a base confiável não precisa reconhecê-las sintaticamente.

A extensionalidade de funções é uma fundamentação separada e explicitamente
selecionada. O
[perfil `verum-native-funext/1`](/pt-br/docs/tooling/native-proof-replay#function-extensionality)
verifica uma prova pontual universal antes de construir a igualdade de funções
dependentes. O perfil intensional padrão e `Certificate::verify` rejeitam essa
regra adicional. Seu termo de prova permanece opaco; ele não introduz reflexão
de igualdade nem irrelevância de prova.

### 3.2 O ciclo de vida de `Certificate` nesta camada {#3-2-the-certificate-lifecycle-at-this-layer}

Um `Certificate` é a testemunha estruturada que a base confiável consome — um
par `(term, claimed_type)` em que `term` é o termo de prova e `claimed_type` é
o tipo que se reivindica que o termo habita.

`verum check-proof file.vproof` invoca `Certificate::verify` em um certificado
JSON fechado. Seu campo `metadata` é diagnóstico, não uma fonte de axiomas
adicionais. `verum audit --proof-term-library` exercita a coleção de
certificados versionada, incluindo controles de rejeição.

A elaboração a partir do código-fonte é uma interface mais estreita.
`from_theorem_decl` recusa parâmetros genéricos/de valor e cláusulas
`requires`; `from_fn_decl` e `from_refined_type` recusam suas formas de
código-fonte. Isso mantém disponíveis a construção explícita de objetivos
formais e a verificação de termos de prova sem reivindicar uma tradução fiel
da AST. Consulte a
[fronteira de código-fonte para objetivo](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` é uma rota diferente: ela varre os módulos do
projeto e invoca a fachada mais ampla `KernelRecheck` para verificações
selecionadas de refinamento, universo e coerência. Ela não é uma asserção de
que todo teorema nesses módulos foi traduzido para este cálculo mínimo.
Inspecione os arquivos ignorados e o verificador real nomeado em cada
relatório.

---

## 4. Camada C — Registro de auditoria `KernelRuleId` (7 regras) {#4-layer-c-kernelruleid-audit-registry-7-rules}

A terceira camada *não* é um verificador — é um **registro de auditoria** para
enumeração da pegada de metassolidez. Ela reside no módulo
`zfc_self_recognition`. Sete regras canônicas carregam uma decomposição
explícita em ZFC + inacessíveis:

| Rótulo | Finalidade |
|---|---|
| `K-Refine` | compreensão estrita em profundidade |
| `K-Univ` | consistência de universos |
| `K-Pos` | positividade estrita (Berardi 1998) |
| `K-Norm` | normalização forte |
| `K-FwAx` | admissão de axioma de framework (somente Prop) |
| `K-Adj-Unit` | identidade de unidade α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | identidade de counidade α ⊣ ε |

O método `required_meta_theory()` de cada regra retorna seus axiomas de ZFC
declarados (dentre os 9 em `ZfcAxiom::full_list()`) mais os inacessíveis
(dentre `InaccessibleLevel = { Kappa1, Kappa2 }`) sobre os quais a regra se
apoia:

| Regra | Axiomas de ZFC | Inacessíveis | Citação |
|-------|----------------|--------------|---------|
| K-Refine | Separação, Substituição, Fundação | — | Estratificação em profundidade sobre compreensão (Yanofsky 2003) |
| K-Univ | Substituição, Emparelhamento, União, Conjunto das Partes | κ_1 + κ_2 | Modelo de universo de Grothendieck: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (hospedeiro para o classificador de ∞-cat) |
| K-Pos | Fundação, Separação | — | Berardi 1998: recursão não positiva ⇒ ⊥; a prova de bloqueio usa ∈-indução (Fundação) |
| K-Norm | Fundação, Substituição, Separação | κ_1 | Huber 2019 + condição lateral K-FwAx; modelo de SN transfinito reside em U_κ_1 |
| K-FwAx | Emparelhamento, União, Separação | — | Admissão somente Prop; Emparelhamento+União constroem o conjunto de axiomas, Separação restringe o tipo do corpo |
| K-Adj-Unit | Substituição, Emparelhamento, União | κ_1 | Unidade α ⊣ ε (Diakrisis 108.T); adjunção (∞,1)-categórica modelada em U_κ_1 |
| K-Adj-Counit | Substituição, Emparelhamento, União | κ_1 | Counidade α ⊣ ε (Diakrisis 108.T); mesma forma de adjunção da Unidade |

Tomando a união das sete regras, o núcleo alcança **6 dos 9 axiomas de ZFC**
— Emparelhamento, União, Separação, Substituição, Fundação, Conjunto das
Partes — mais **2 cardinais fortemente inacessíveis** (κ_1 e κ_2).
Extensionalidade, Infinito e Escolha não são usados por nenhuma regra atual do
núcleo. A união das sete regras é, portanto, um subconjunto estrito da base
canônica “ZFC + 2-inacessíveis”, que é o que torna sustentável o veredicto de
metassolidez (consulte [§4.1](#4-1-the-kernel-meta-soundness-predicate)).

### 4.1 O predicado de metassolidez do núcleo {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` expõe um predicado `kernel_meta_soundness_holds()` que
percorre o `required_meta_theory()` de cada regra do núcleo e confirma que
cada requisito é **limitado por** ZFC + 2-inacessíveis (inclusão de conjuntos,
não igualdade). A base completa de nove axiomas + dois inacessíveis é a margem
com a qual o núcleo se compromete; a pegada efetiva de seis axiomas + dois
inacessíveis é o que o acumulador de auditoria relata.

Esta é uma verificação de política sobre a tabela de requisitos declarada.
Ela não deriva normalização, consistência ou solidez semântica a partir dessa
tabela. A implementação a utiliza como condição base de auditoria para o
estágio `REF^0` da [torre de reflexão](./reflection-tower.md). A camada
[Teorema MSFS 9.6 / 8.2 / 5.1](./reflection-tower.md) a estende para os
estágios superiores.

---

## 5. A camada diferencial de múltiplos núcleos {#5-the-multi-kernel-differential-layer}

A Camada B possui um algoritmo alternativo em `proof_checker_nbe` e um
invólucro respaldado por manifesto em `KernelV0Kernel`. Este último chama
primeiro `Certificate::verify` e, em seguida, verifica declarações de
bootstrap e política. Portanto, ele compartilha o veredicto de termo do
verificador direto e não é uma terceira implementação independente de
substituição ou conversão. As implementações direta e NbE também compartilham
as representações de `Term`, `Level` e erro; a independência é algorítmica e
tem um escopo declarado.

A camada diferencial é documentada em detalhes em
[Arquitetura de três núcleos](./two-kernel-architecture.md). Em resumo:

- `verum audit --differential-kernel` — executa a bateria de certificados
  canônicos (`verum_kernel::canonical_battery::canonical_battery()`, construída
  a partir de entradas `CanonicalCert::accept` / `CanonicalCert::reject`) por
  meio de todos os três núcleos.
- `verum audit --differential-kernel-fuzz` — encadeia 1–3 mutações por iteração
  sobre um elenco de sementes de fuzzing (os certificados de caminho de
  aceitação da bateria canônica + uma semente mais profunda do combinador K;
  consulte `verum_kernel::differential_fuzz::seed_certificates`), reduz
  automaticamente qualquer discordância para um caso mínimo de falha por meio
  de remoção gulosa de 1 elemento e expõe instrumentação de cobertura por
  mutação, por semente e por comprimento de cadeia. Consulte
  [fuzzing de propriedades](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — mesma bateria canônica por meio
  do núcleo em Rust e de um executável `ReferenceChecker` em Lean; concordância
  veredicto a veredicto exigida por asserção.
- Um slot *sintético sempre-aceitante* é registrado como um pino de vivacidade:
  o diferencial não é vacuoso porque o sintético *deve* discordar dos núcleos
  reais nos certificados rejeitados.

A concordância é evidência útil de regressão no fragmento testado. Ela não
exclui defeitos compartilhados nem estabelece completude sobre todas as
entradas.

---

## 6. O padrão de registro de núcleos {#6-the-kernel-registry-pattern}

As três camadas de regras + a camada diferencial + o futuro núcleo
auto-hospedado da Verum cooperam por meio de um **registro de núcleos**
(módulo `kernel_registry`). O registro expõe um trait uniforme `KernelChecker`
(`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`) para
que o pipeline de auditoria possa consultar cada núcleo registrado sem se
importar com qual é qual.

Os veredictos por núcleo são `Result<(), CheckError>` (aceitação = `Ok`,
rejeição = `Err` com um `CheckError` tipado). A porta diferencial chama
`KernelRegistry::verify_all(cert)`, que retorna
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`,
onde `AgreementVerdict` possui quatro variantes: `Unanimous` (todos os
núcleos aceitaram), `UnanimousReject` (todos os núcleos rejeitaram),
`Disagreement { accepting, rejecting }` (os núcleos divergiram) ou
`Incomplete` (nenhuma decisão unânime completa). Uma
discordância é um sinal de investigação. Ela pode expor um erro de
implementação, uma incompatibilidade de política ou limites diferentes de
conclusão; o relatório deve preservar o motivo em vez de fundir toda não
aceitação em falsidade.

Adicionar um novo núcleo é, portanto, aditivo — o pipeline de auditoria não
precisa mudar quando (por exemplo) o núcleo auto-hospedado da Verum se tornar
exercitável; apenas o registro no catálogo muda.

---

## 7. A camada de axiomas de framework {#7-the-framework-axiom-layer}

Declarações de axiomas de framework associam suposições a fontes. O comando
`verum audit --framework-axioms` varre declarações de projeto e relata sua
atribuição de framework. Sua cobertura é a entrada varrida; a cobertura
completa de dependências transitivas deve ser verificada separadamente.

Uma citação pode identificar um teorema em outro corpus, mas por si só não
fornece a prova formal desse teorema nem uma interpretação para o cálculo da
Verum. Os consumidores devem reter tanto a citação quanto o tipo de evidência.
A linguagem mínima de certificados não possui construtor de axioma de
framework; suposições devem ser explícitas em seu enunciado formal ou usar
outro perfil.

---

## 8. A camada de atestação de codegen {#8-the-codegen-attestation-layer}

Uma prova sobre um programa em nível de código-fonte e uma prova de que seu
binário compilado preserva o mesmo comportamento são obrigações diferentes.
`codegen_attestation` registra passes do compilador e seus invariantes de
simulação declarados. Seu `DischargeStatus` distingue prova estrutural,
atribuição de framework, uma obrigação pendente nomeada e ausência de
atestação.

Uma referência ao CompCert ou ao Vellvm não instancia seus resultados para a
implementação da Verum. Uma afirmação concluída de preservação precisa da
semântica real de origem/destino, da transformação implementada e de um teorema
de simulação verificado que as conecte. A política de auditoria pode aceitar
um status citado; consumidores de sistemas de conhecimento devem mantê-lo
distinto de uma prova reproduzida localmente.

---

## 9. Resumo da delegação de confiança {#9-the-trust-delegation-summary}

Um certificado mínimo fechado é verificado contra o cálculo implementado, seu
decodificador e ambiente de execução. Seu enunciado formal também deve
corresponder à afirmação pretendida. Essas são as dependências dessa rota
específica; resultados de classificação MSFS e bibliografias de framework não
se tornam premissas adicionais de prova meramente por aparecerem em outro
lugar na crate.

Rotas de verificação mais amplas mantêm suas próprias suposições registradas e
dependências de resolvedor/tradução. O requisito é proveniência explícita, não
um rótulo universal de “verificado” compartilhado por todas as rotas. Consulte
o [perfil de integração do Noesis](./knowledge-systems.md) para o contrato de
recibo correspondente.

---

## 10. Referências cruzadas {#10-cross-references}

- [Arquitetura de três núcleos](./two-kernel-architecture.md) — a camada
  diferencial que executa a Camada B contra `proof_checker_nbe`.
- [Torre de reflexão](./reflection-tower.md) — a camada de metassolidez
  fundamentada no MSFS acima da Camada C.
- [Axiomas de framework](./framework-axioms.md) — o inventário de citações.
- [Portas de solidez](./soundness-gates.md) — a formalização em nível de
  predicado de cada porta de auditoria.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md) — o
  catálogo completo de 52 portas de auditoria (além dos modificadores
  `--no-coord` e `--docker`; 28 implementações integradas do trait
  `AuditGate` registradas em `AuditGateRegistry::with_builtin_gates`).
- [Arquitetura → núcleo confiável](../architecture/trusted-kernel.md) — as
  fronteiras distintas de cálculo, resolvedor e suposições.
- [Arquitetura → integração SMT](../architecture/smt-integration.md) —
  pontos de integração para substituição de backends.
