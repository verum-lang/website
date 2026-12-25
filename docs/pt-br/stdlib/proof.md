---
sidebar_position: 2
title: proof
description: Pacotes de código portador de prova e reflexão de refinamentos — cada tipo público.
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/pt-br/docs/stdlib/proof"
---

# `core.proof` — Infraestrutura de provas {#core-proof-proof-infrastructure}

Suporte em tempo de execução para armazenamento de pacotes de prova, reflexão de refinamentos,
combinadores de táticas e ponte com o núcleo de provas. Esses contêineres retêm artefatos;
construir um pacote ou anexar `@verify(certified)` não constitui aceitação lógica.
O verificador portável e o elaborador de código-fonte com escopo são separados desses
portadores de tempo de execução; consulte o
[perfil de verificação](../verification/knowledge-systems.md).

O modelo mais antigo `core.verify.kernel_v0` da biblioteca também é distinto do verificador
nativo. Suas rotinas inacabadas de substituição/redução não devem ser interpretadas
como uma implementação verificada nem como uma prova de solidez do núcleo de produção.

| Arquivo | O que contém |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, operações de pacote |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, validação e renderização SMT-LIB |
| `kernel_bridge.vr` | Primitivas de tradução de AST para termos de prova do núcleo |
| `tactics/` | Combinadores de táticas, táticas padrão e registro de táticas personalizadas |
| `contracts_old.vr` | Auxiliares de contrato de instantâneo `old(...)` |

---

## Código portador de prova — `pcc.vr` {#proof-carrying-code-pcc-vr}

O pacote de provas no estilo Necula: um módulo VBC pode carregar certificados
para os objetivos SMT descarregados durante sua compilação, para que consumidores
posteriores possam reverificar as provas sem invocar todo o compilador.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 do objetivo SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // objetivo SMT-LIB renderizado
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // termo de prova nativo do solver (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Estatísticas acumuladas estão disponíveis no próprio pacote via
`b.metadata.certificate_count` e `b.metadata.total_duration_ms`
— `empty_bundle` inicializa ambas com zero, `bundle_add` as atualiza
de forma idempotente em colisões de hash de objetivo (substituindo qualquer
entrada anterior e ajustando `total_duration_ms` pela diferença sem contar
`certificate_count` em duplicidade), `bundle_remove` decrementa ambas quando
um resumo está presente e `bundle_clear` zera todas as entradas preservando
`compiler_version` e `source_path`. `GoalHash` e `ProofCertificate`
implementam `PartialEq`, `Eq`, `Display` e `Debug` (`GoalHash` também
implementa `Hash` e `Clone`). Para combinar dois pacotes, faça um fold de
`bundle_add` sobre as entradas do mapa `certificates` do segundo pacote.

### Exemplo {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Embutimento em VBC {#embedding-into-vbc}

`verum_vbc` serializa um `ProofBundle` na seção `proof_certificates`
do arquivo VBC quando `@verify(certified)` está ativo.
Um consumidor pode:

- **confiar** no certificado e pular a verificação;
- **reverificar** offline alimentando `cert.goal_text` + `cert.proof_object`
  de volta no `solver` nomeado;
- **rejeitar** se o pacote estiver ausente ou inválido.

---

## Reflexão de refinamentos — `reflection.vr` {#refinement-reflection-reflection-vr}

Permite que predicados puros definidos pelo usuário apareçam como definições
no solver SMT. A **porta de solidez** impõe que apenas funções puras,
de expressão única e fechadas sejam refletíveis — o restante é
deixado sem interpretação pelo
compilador.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` valida a paridade de comprimento entre parâmetros e sorts e rejeita
identificadores ou sorts SMT-LIB inseguros (retornando `Maybe.None` em vez de
entrar em pânico com entrada não confiável).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Uma função é refletível se, e somente se, todas as três condições forem satisfeitas.
Motivos típicos de falha: chamadas de E/S, recursão não estrutural sem uma
medida decrescente ou variáveis livres capturadas do ambiente.

### Renderização SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emite `(declare-fun NAME (S₁ … Sₙ) S)` — uma
  declaração de função não interpretada.
- `to_smtlib_axiom` emite `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — ou `(assert (= (NAME) BODY))` para
  funções nulárias. Uma equação universalmente quantificada em vez de
  uma definição recursiva, para que o solver permaneça em fragmentos de
  primeira ordem sem precisar de suporte a `define-fun-rec`.

### Exemplo {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// O compilador gera o ReflectedFunction equivalente:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// A forma axiomática é o que o solver enxerga:
let ax = to_smtlib_axiom(r);
```

Agora `Sorted<Int> is List<Int> { is_sorted(self) }` é um refinamento
utilizável, com `is_sorted` como um predicado nomeado que o solver SMT
pode desdobrar sob demanda.

---

## Referências cruzadas {#cross-references}

- **[Verificação → reflexão de refinamentos](/pt-br/docs/verification/refinement-reflection)** — superfície de usuário.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — DSL de teoremas / lemas que produz esses certificados.
- **[Arquitetura → integração SMT](/pt-br/docs/architecture/smt-integration)** — como o solver consome esses tipos.
- **[Arquitetura → bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — a seção `proof_certificates` de um arquivo VBC.
