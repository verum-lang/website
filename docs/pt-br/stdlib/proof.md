---
sidebar_position: 2
title: proof
description: "Pacotes de código portador de prova, reflexão de refinamentos, instantâneos de contrato pré-estado, biblioteca padrão de táticas e declarações de ponte com o núcleo."
status: partial
status_detail: "core.proof.pcc é estável e core.proof.{reflection, contracts_old, kernel_bridge} possuem cobertura parcial sob o interpretador (refletibilidade de refinamentos, ContractsSnapshot pré-estado e análise de obrigações de quadro, e apelidos portadores K-Refine); core.proof.tactics permanece não auditado. Contêineres de prova em tempo de execução retêm artefatos e não estabelecem por si sós aceitação lógica."
locale: "pt-br"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/pt-br/docs/stdlib/proof"
---

# `core.proof` — Infraestrutura de provas {#core-proof-proof-infrastructure}

`core.proof` situa-se no **Anel 4 (`language-services` em `core/rings.toml`)** e
fornece a infraestrutura de provas da biblioteca padrão de Verum: pacotes de
Proof-Carrying Code, reflexão de refinamentos, análise de quadro de contrato
pré-estado, a biblioteca padrão de táticas e declarações de ponte com o núcleo.

`core.proof` declara seus cinco submódulos sem reexportá-los na raiz, de modo
que os consumidores montem apenas a subsuperfície específica de que precisam
(por exemplo, `mount core.proof.pcc.*;` ou `mount core.proof.tactics.*;`).

:::warning{title="Contêineres e pontes não estabelecem aceitação lógica"}
Contêineres em tempo de execução em `core.proof` retêm artefatos e metadados de
prova; construir um `ProofBundle`, anexar `@verify(certified)` ou citar uma
declaração `kernel_bridge` **não** constitui aceitação lógica. O verificador
portável de provas e o elaborador de código-fonte com escopo são separados
desses portadores de tempo de execução; consulte o
[perfil de verificação](../verification/knowledge-systems.md).

O modelo `core.verify.kernel_v0` da biblioteca também é distinto do verificador
nativo e não deve ser interpretado como uma implementação verificada nem como
uma prova de solidez do núcleo de produção.
:::

## Escolhendo um submódulo de prova {#choosing-a-proof-submodule}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Empacotar e consultar certificados de prova SMT endereçados por conteúdo em módulos VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Refletir funções puras em Verum para declarações e axiomas de definição SMT-LIB | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Rastrear instantâneos de contrato pré-estado `old(...)` e calcular obrigações de quadro | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Compor táticas padrão de prova (aritméticas, lógicas, estruturais, reescrita, meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Referenciar apelidos de pré-condição K-Refine e tipos de ponte `@framework` com o núcleo | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, declarações de ponte | `core.proof.kernel_bridge` |
| Configurar níveis/certificados de verificação gradual ou lógicas modais/lineares/de separação | [`core.verify`](./verify) ou [`core.logic`](./logic) | Módulos irmãos de verificação e lógica |

## Início rápido {#quick-start}

Monte um `ProofBundle` endereçado por conteúdo usando `core.proof.pcc` (verificado como **stable** sob o interpretador):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Mapa de módulos {#module-map}

| Submódulo | Papel | Itens principais |
|---|---|---|
| `core.proof.pcc` | Pacotes de prova no estilo de Necula endereçados por conteúdo | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Reflexão de funções puras para declarações e axiomas SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Instantâneos de contrato pré-estado `old(...)` e análise de quadro | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Biblioteca padrão de táticas (8 submódulos reexportados via `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Apelidos de pré-condição K-Refine e pontes `@framework` para intrínsecos do núcleo | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 pontes parametrizadas estritas, 20 pontes sem argumentos |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` representa pacotes de prova no estilo de Necula: um módulo VBC
pode carregar certificados para os objetivos SMT descarregados em sua compilação
para que consumidores a jusante possam reverificar provas offline sem invocar o
compilador completo.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // hash determinístico do objetivo SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // objetivo SMT-LIB renderizado
    public solver: Text,                 // ex.: "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // termo de prova nativo do solucionador (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` e `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Os certificados são armazenados em um `Map<Text, ProofCertificate>` indexado pelo
resumo (*digest*) do hash do objetivo, oferecendo busca em **O(1) amortizado**
(`bundle_lookup`) e consultas de tamanho em **O(1)** (`bundle_size`). As
estatísticas acumuladas ficam em `b.metadata`:

- `empty_bundle` inicializa `certificate_count` e `total_duration_ms` como `0`.
- `bundle_add` é idempotente em colisões de hash de objetivo: substituir um
  digest existente atualiza `total_duration_ms` pela diferença de duração sem
  contar `certificate_count` duas vezes.
- `bundle_remove` remove uma entrada obsoleta e decrementa ambos os contadores
  quando o digest está presente (retornando o pacote inalterado caso contrário).
- `bundle_clear` descarta todos os certificados e zera ambos os contadores,
  preservando `compiler_version` e `source_path`.

`GoalHash` e `ProofCertificate` implementam `PartialEq`, `Eq`, `Display` e
`Debug`; `GoalHash` também implementa `Hash` e `Clone`. Para mesclar dois
pacotes, aplique `bundle_add` em fold sobre as entradas do mapa `certificates` do
segundo pacote.

### Exemplo {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Incorporação ao VBC {#embedding-into-vbc}

`verum_vbc` serializa um `ProofBundle` na seção `proof_certificates` do arquivo
VBC quando `@verify(certified)` está ativo. Um consumidor pode confiar no
certificado sob sua política de implantação, reverificá-lo offline alimentando
`cert.goal_text` e `cert.proof_object` no verificador, ou rejeitar arquivos com
pacotes ausentes ou inválidos.

---

## Reflexão de refinamentos — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` expõe o modelo de dados e o renderizador SMT-LIB que
permitem que predicados de usuário puros, totais e fechados apareçam como
axiomas definidores no solucionador SMT em vez de permanecerem símbolos não
interpretados.

### `ReflectedFunction` e guardas de injeção SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Como axiomas refletidos entram em toda consulta subsequente ao solucionador, a
construção impõe validação estrita de SMT-LIB v2.6 para evitar injeção de
cláusulas:

- `parameters.len()` deve ser igual a `parameter_sorts.len()`.
- `name` e cada nome de parâmetro devem satisfazer `is_smtlib_simple_symbol`
  (letra ASCII não vazia ou pontuação de símbolo simples SMT-LIB v2.6 seguida
  pelos mesmos caracteres mais dígitos; símbolos entre barras `|...|` são
  rejeitados intencionalmente).
- `return_sort` e cada tipo (*sort*) de parâmetro devem satisfazer
  `is_smtlib_sort_safe` (não vazio, no máximo 256 bytes, parênteses balanceados
  e sem `;`, `|`, `"`, `\`, DEL nem bytes de controle C0 além de espaço e
  tabulação).
- `reflected_fn` entra em pânico em caso de violação; `try_reflected_fn` retorna
  `Maybe.None` para entradas não confiáveis ou desserializadas.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Uma função passa pelo portal de solidez se e somente se todas as três condições
forem verdadeiras: pura (sem propriedades computacionais `Mutates` / `IO` /
`Async` / `Fallible`), comprovadamente total e fechada (referenciando apenas
seus parâmetros e símbolos já refletidos). `ReflectabilityVerdict` implementa
`PartialEq`, `Eq`, `Display` e `Debug`.

### Renderização SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emite `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` emite
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, ou
  `(assert (= (NAME) BODY))` para funções nulárias — permanecendo dentro de
  fragmentos de primeira ordem sem exigir `define-fun-rec`.

### Exemplo {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Instantâneos de contrato pré-estado — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` fornece as estruturas de dados da biblioteca padrão
e o verificador de análise de quadro para pós-condições que comparam o estado
pós-execução ao estado pré-execução via `old(expr)` (como em Eiffel, JML, Dafny
e SPARK).

:::note{title="Por que o módulo se chama contracts_old"}
O sufixo `_old` refere-se ao **operador de instantâneo pré-estado `old(expr)`**
em pós-condições de função — ele **não** é um marcador de obsolescência. Este
módulo é atual e fundamental para funções mutáveis cujas cláusulas `ensures`
referem-se a valores anteriores à chamada.
:::

### Tipos e operações {#types-and-operations}

Instantâneos são apoiados por `Map<Text, Text>` e pós-condições/quadros por
`Set<Text>`, de modo que buscas e verificações de pertinência executam em tempo
**O(1) amortizado** e a análise de quadro executa em tempo
**O(|old_refs| + |modifies|)**.

| Tipo | Construtores e funções | Semântica |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Mapa pré-estado indexado por nome de localização; a última escrita vence; `Maybe.None` (não rastreado) é distinto de `Maybe.Some("")` (string vazia rastreada) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Referência abstrata a uma localização capturada por `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Rastreia localizações lidas via `old(...)` e localizações restringidas no pós-estado |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Declara o conjunto de localizações que uma função tem permissão para modificar |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Relata `locations_to_snapshot`, `unconstrained_modifications` (modificadas no quadro mas nunca referenciadas via `old(...)`) e `redundant_old_refs` (referenciadas via `old(...)` fora do quadro, portanto tautologicamente iguais ao pós-estado) |

### Exemplo: verificando obrigações de quadro para um contrato mutável {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modela: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Adicionar uma localização modificada sem restrição gera um aviso
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Biblioteca padrão de táticas — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` organiza as táticas de prova embutidas de Verum em oito
submódulos específicos por tópico e reexporta publicamente todos eles para que
um único `mount core.proof.tactics.*;` traga toda a biblioteca para o escopo.
Definições de táticas locais do projeto sombreiam cogs importados, que por sua
vez sombreiam a biblioteca padrão.

### 1. Básicas (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Fechadores estruturais sem SMT tentados primeiro nas escadas de descarga:

| Tática | Comportamento |
|---|---|
| `refl()` | Fecha reflexividade sintática (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); não simplifica |
| `assumption()` | Fecha o objetivo usando a hipótese local correspondente declarada mais recentemente |
| `trivial()` | Executa `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Fecha o objetivo com um termo de prova fornecido explicitamente e verificado estruturalmente pelo núcleo |
| `by_axiom(name: Text)` | Pesquisa e aplica um axioma registrado pelo nome, preservando sua atribuição de framework para auditorias |

### 2. Aritmética (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Ordene tentativas aritméticas em blocos `first { ... }` da mais barata
(`norm_num` / `omega`) para a mais cara (`nlinarith`):

| Tática | Fragmento |
|---|---|
| `norm_num()` | Normalização de literais constantes (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Aritmética linear inteira livre de quantificadores (LIA) sobre `Int` com escalonamento por constantes |
| `linarith()` | Aritmética linear real/racional (LRA) sobre `Float` / `Real` |
| `nlinarith()` | Aritmética polinomial não linear sobre inteiros e reais |
| `ring()` | Normalização polinomial em anel comutativo (mais rápida que SMT não linear para identidades puras de anel) |
| `field()` | Normalização em corpo admitindo divisão; emite condições laterais `denominator != 0` |

### 3. Lógica (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Tática | Comportamento |
|---|---|
| `intro()` / `intro_as(name: Text)` | Introduz um antecedente de implicação (`P -> Q`) ou quantificador universal (`forall x: T. P(x)`) |
| `split()` | Divide um objetivo de conjunção `P && Q` nos subobjetivos `P` e `Q` |
| `left()` / `right()` | Compromete-se com o ramo esquerdo ou direito de um objetivo de disjunção `P \|\| Q` |
| `witness(term: Expr)` | Fornece uma testemunha `t` para um objetivo existencial `exists x: T. P(x)` |
| `auto()` | Ferramenta padrão: `trivial` → `simp` → `intro` → conectivos estruturais → fallback `smt` |
| `smt()` | Despacho de solucionador SMT roteado por capacidade |
| `blast()` | Busca paralela em portfólio entre múltiplas táticas (o primeiro sucesso vence) |
| `by_contradiction()` | Prova clássica por contradição (nega o objetivo e deriva `False`) |

### 4. Estruturais (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Consome os princípios de indução e análise de casos derivados para tipos soma
indutivos de Verum (`type T is A | B(...)`):

| Tática | Comportamento |
|---|---|
| `induction(var: Hypothesis)` | Indução estrutural sobre `var`, abrindo um subobjetivo por construtor com hipóteses de indução para posições recursivas |
| `induction_on(measure: Expr)` | Indução bem fundada sobre uma medida decrescente `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Divisão de casos não indutiva sobre as variantes de `var` com novos nomes de carga útil |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Divisão de casos nomeando explicitamente cada carga útil de construtor |
| `case(prop: Expr)` | Divisão de casos clássica sobre uma proposição (`P` e `¬P`) |
| `cases(var: Hypothesis)` | Atalho para `destruct` seguido do fechamento de cada ramo com `trivial` / `auto` |

### 5. Reescrita (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Tática | Comportamento |
|---|---|
| `simp()` | Normaliza com o conjunto ativo de simplificação até o ponto fixo |
| `simp_with(lemmas: List<Expr>)` | Executa o simplificador restrito a uma lista explícita de lemas |
| `rewrite(eq: Expr)` | Reescreve ocorrências de `a` para `b` dado `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Reescreve ocorrências de `b` para `a` dado `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Expande ou redobra uma definição anotada com `@logic` |
| `change(new_goal: Expr)` | Substitui o objetivo por uma expressão definicionalmente igual |
| `symm()` | Inverte `a == b` para `b == a` |
| `trans(mid: Expr)` | Divide `a == c` em `a == mid` e `mid == c` |
| `congr()` | Congruência em símbolos de cabeça correspondentes (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Combinadores (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Tática | Semântica de superfície / programática |
|---|---|
| `skip()` / `fail()` | Identidades de monoide: `skip` tem sucesso sem alterar o estado; `fail` sempre falha |
| `seq(first: Tactic, then: Tactic)` | Composição sequencial (`first; then`) executando `then` em todo subobjetivo produzido por `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Tenta `primary`; em caso de falha executa `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | `try { body }` de melhor esforço (equivalente a `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Repetição limitada a até `count` passos (para em falha ou objetivo inalterado) |
| `repeat_until_done(body: Tactic)` | Repetição ilimitada parando automaticamente quando o objetivo para de mudar |
| `first_of(alternatives: List<Tactic>)` | Tenta alternativas em ordem e mantém o primeiro sucesso |
| `all_goals(body: Tactic)` | Aplica `body` independentemente a todo subobjetivo aberto; falha se algum subobjetivo falhar |
| `focus(index: Int, body: Tactic)` | Restringe a execução ao `index`-ésimo subobjetivo |
| `case_focus(label: Text, body: Tactic)` | Foca em um subobjetivo nomeado introduzido por `intro_as` ou `case` |
| `per_goal_split(branches: List<Tactic>)` | Distribui `branches` um a um pelos subobjetivos abertos (falha se as contagens diferirem) |
| `solve(body: Tactic)` | Guarda de descarga total: executa `body` e falha se algum objetivo permanecer aberto |

Leis algébricas de combinadores impostas pelo simplificador de táticas:

- `skip ; t ≡ t` e `t ; skip ≡ t` (identidade à esquerda/direita para sequenciamento)
- `(t ; u) ; v ≡ t ; (u ; v)` (associatividade)
- `fail | t ≡ t` e `t | fail ≡ t` (identidade à esquerda/direita para alternância)
- `repeat_n(0, t) ≡ skip` e `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` sempre que houver objetivos abertos

### 7. Raciocínio progressivo (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Tática | Comportamento |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Prova um fato intermediário `ty` via `proof` e o vincula como `name` no contexto de hipóteses locais |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Aplica um lema com argumentos explícitos de instanciação de tipo/termo na ordem da declaração |

### 8. Metaprimitivas de táticas (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Tática | Comportamento |
|---|---|
| `quote(body: Tactic)` | Adia uma expressão de tática como um handle manipulável |
| `unquote(handle: Tactic)` | Executa um handle de tática citado (satisfaz a lei estrutural de ida e volta `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Captura um instantâneo de valor imutável da expressão do objetivo atual para despacho baseado em formato |
| `hypotheses_intro()` | Captura um instantâneo de valor da lista atual de hipóteses locais |

### Exemplo: combinando encadeamento progressivo e guardas de descarga {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Ponte com o núcleo — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` expõe declarações de axioma `@framework` pareadas com
despachantes algorítmicos do núcleo em `crates/verum_kernel/` (inspecionados via
`verum audit --kernel-intrinsics` e `verum audit --kernel-discharged-axioms`).

:::warning{title="Fronteira de confiança"}
Toda declaração em `core.proof.kernel_bridge` é um axioma `@framework`, não um
corpo de prova Verum autônomo. Citar um axioma de ponte registra a dependência
no módulo correspondente do núcleo em Rust no grafo de auditoria; isso não
constrói um modelo semântico concreto nem descarrega premissas independentes de
teorema.
:::

### Apelidos de pré-condição K-Refine {#k-refine-precondition-aliases}

Quatro apelidos de tipos de refinamento elevam pré-condições de despachantes do
núcleo diretamente para tipos de argumentos, de modo que chamadas inválidas
falhem no momento da construção do tipo sob a regra `K-Refine` do núcleo antes
de alcançar o despachante:

| Apelido | Definição | Papel |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Tamanhos de diagramas não vazios, contagens de fibras e contagens de níveis de testemunha |
| `NonNegInt` | `Int{>= 0}` | Níveis ordinais não negativos, índices de truncamento e índices de universo |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-categorias ou níveis superiores (ex.: retificação, fatoração epi-mono) |
| `True` | `Bool{== true}` | Testemunhas booleanas de pré-condição obrigatórias (axiomas de Giraud, Pronk BF1–BF5, condições SAFT) |

### Pontes parametrizadas estritas {#strict-parameterised-bridges}

| Axioma | Parâmetros | Rotina subjacente do núcleo |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | regra do núcleo `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Pontes de núcleo sem argumentos {#zero-argument-kernel-bridges}

| Família | Axiomas |
|---|---|
| Yoneda e extensões de Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibrações e retificação | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjunções e subcategorias reflexivas | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Equivalências, limites e truncamento | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Fatoração, frações e topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Fundamentos, táticas e portais de auditoria | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Status de conformidade {#conformance-status}

| Submódulo | Status | Suíte de conformidade e notas |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — adição/busca/remoção/limpeza/idempotência de `GoalHash`, `ProofCertificate`, `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` e `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — `ContractsSnapshot` pré-estado (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` e `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Oito submódulos padrão de táticas |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — apelidos portadores K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); axiomas `@framework` de ponte com o núcleo são separados |

## Veja também {#see-also}

- **[Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)** — guia do usuário para reflexão `@logic`.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — sintaxe de teoremas e lemas que produzem certificados de prova.
- **[Verificação → DSL de táticas](/pt-br/docs/verification/tactic-dsl)** — escrevendo táticas e combinadores personalizados.
- **[Verificação → contratos](/pt-br/docs/verification/contracts)** — `requires`, `ensures` e pós-condições `old(...)`.
- **[Verificação → núcleo confiável](/pt-br/docs/verification/trusted-kernel)** — arquitetura do verificador de provas nativo.
- **[Arquitetura → integração SMT](/pt-br/docs/architecture/smt-integration)** — como o solucionador consome axiomas refletidos e certificados.
- **[Arquitetura → bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — a seção `proof_certificates` de um arquivo VBC.
- **[Stdlib → verify](/pt-br/docs/stdlib/verify)** — níveis de verificação, política de tentativas, certificados e inventários de solidez.
- **[Stdlib → meta](/pt-br/docs/stdlib/meta)** — `core.meta.tactic` e metaprogramação em tempo de compilação.
