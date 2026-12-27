---
sidebar_position: 16
title: Importação de sistemas externos
description: "Documentação do Verum: Importação de sistemas externos."
locale: "pt-br"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/pt-br/docs/tooling/foreign-import"
---

# `verum foreign-import` — Ler teoremas do Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` lê um arquivo-fonte em Coq, Lean 4, Mizar ou
Isabelle e emite um esqueleto de declaração `.vr` em Verum para cada
enunciado extraído, atribuído de volta ao arquivo-fonte e à linha
originais por meio de `@framework(<tag>, "<source>:<line>")`.

Esqueletos de teorema, lema e corolário são emitidos com um corpo de
espaço reservado `proof by axiom;`. Em seguida, você traduz cada
enunciado externo (preservado como comentário) para uma proposição Verum
e substitui `proof by axiom;` por uma prova Verum — ou deixa a
declaração admitida e trata o sistema externo como a fronteira de
confiança. De qualquer forma, a **cadeia de citação é preservada**:
`verum audit --framework-axioms` expõe toda declaração atribuída a
fontes externas no corpus.

## Início rápido {#quick-start}

Defina uma estrutura de cabeçalho `@repr(C)` compatível com a ABI de C com campos
sem sinal de largura fixa (`UInt32`) e valide os valores de seu layout diretamente em Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Modelo mental {#mental-model}

Um corpus Verum e um corpus externo descrevem os mesmos teoremas a
partir de ângulos fundacionais diferentes. A importação torna um
inventário de teoremas externos **acessível a partir do código-fonte
Verum**: um arquivo `Mathlib.Algebra.Group.Basic` do Lean 4 se torna um
arquivo `.vr` com um esqueleto de declaração Verum por teorema extraído
do Lean, pronto para ser (a) traduzido e descarregado com uma prova
Verum, ou (b) mantido como uma admissão atribuída a fonte externa com o
Lean como fronteira de confiança explícita.

## Subcomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Tag de sistema `--from` {#from-system-tag}

Nomes canônicos, apelidos aceitos e tags `@framework` emitidas:

| Canônico | Apelidos | Extensão da fonte | Tag `@framework` emitida |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Apenas estes quatro sistemas contam com um importador de enunciados
(`verum foreign-import` não importa arquivos-fonte Agda, Dedukti ou
Metamath).

### `--format` {#format}

| Formato | Saída |
|---|---|
| `skeleton` (padrão) | Um código-fonte `.vr` completo que você pode copiar para o seu projeto. |
| `json` | Carga estruturada para ferramentas — cada teorema importado listado com `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Contagem legível por humanos + lista de nomes. |

### `--out` {#out}

Sem `--out`, a saída vai para `stdout`. Com `--out <PATH>`, ela é
gravada em disco.

## Exemplos {#examples}

### Importando um arquivo Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Editando declarações axiom importadas"}
Na gramática do Verum (`axiom_decl`), uma declaração `axiom` termina
diretamente com `;` e **não** aceita uma cláusula `proof by` (apenas
declarações `theorem`, `lemma` e `corollary` aceitam corpos de prova).
O emissor atual de esqueletos anexa `proof by axiom;` uniformemente a
todas as declarações emitidas — incluindo esqueletos `public axiom` — e
menciona `@axiom` em seu comentário de cabeçalho gerado (o Verum não
possui o atributo `@axiom`; `axiom` é uma palavra-chave de declaração
pura). Ao compilar um arquivo importado que contenha entradas
`public axiom`, remova a cláusula `proof by axiom;` final para que cada
`axiom` termine com `;`.
:::

Em seguida, você traduz os enunciados originais do Coq (preservados
como comentários) para proposições Verum e substitui `proof by axiom;`
em teoremas e lemas por um corpo de tática Verum.

### Importando um arquivo Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr agora contém uma declaração esqueleto
# Verum por item extraído da Mathlib, atribuída via
# @framework(lean_mathlib4, "<source>:<line>").
```

### Saída JSON para ferramentas {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Saída resumida {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Contrato de extração por sistema {#per-system-extraction-contract}

Os importadores extraem **enunciados** (tipo de declaração, nome,
caminho de escopo, linha de origem e texto literal do enunciado
externo); os corpos de prova não são traduzidos e são emitidos como
espaços reservados `proof by axiom;` (com itens `Definition` / `def`
mapeados para esqueletos `axiom` opacos). A extração em nível de
enunciado popula um corpus Verum com o inventário de teoremas externos;
a tradução completa de termos de prova ainda não está implementada.

### Coq {#coq}

Reconhece as palavras-chave de nível superior `Theorem` / `Lemma` /
`Corollary` / `Axiom` / `Definition`. O enunciado vai do `:` após o
nome até o `.` final (o terminador de enunciados do Coq). Comentários
`(* ... *)` são removidos antes da extração.

### Lean 4 {#lean-4}

Reconhece `theorem` / `lemma` / `axiom` / `def`. O enunciado vai do `:`
após o nome até `:=` (o separador de prova). Para no fim da linha caso
não haja `:=` (axiomas). Comentários de linha `-- ...` são removidos
antes da extração.

### Mizar {#mizar}

Reconhece `theorem` / `definition`. O enunciado vai até o próximo `;` (o
terminador de enunciados do Mizar). Comentários de linha `:: ...` são
removidos antes da extração.

### Isabelle/HOL {#isabelle-hol}

Reconhece `theorem` / `lemma` / `axiomatization`. O enunciado se estende
até a próxima palavra-chave `proof` / `by` / `apply` (onde o corpo da
prova começa). Comentários de bloco `(* ... *)` são removidos antes da
extração.

## Contrato de validação — `verum foreign-import` {#validation-contract}

| Regra | Erro |
|---|---|
| `--from` fora da lista canônica / de apelidos | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` diferente de `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Arquivo-fonte não existe | Erro de E/S relatado em `stderr`, saída diferente de zero. |

## Envelope de reprodutibilidade {#reproducibility-envelope}

A atribuição `@framework(<system>, "<source>:<line>")` sobrevive ao
pipeline de auditoria do Verum: `verum audit --framework-axioms` lista
todos os teoremas importados agrupados por sistema de origem, para que
revisores vejam exatamente quais teoremas o Verum está delegando a qual
fundação externa. Combinado com o gerador automático de artigos
(auto-paper), seus artefatos publicados citam a fonte do sistema externo
como uma fronteira de confiança de primeira classe.

## Relação com `verum export` {#relationship-to-verum-export}

`verum foreign-import` é um **fluxo de trabalho unidirecional de
importação de enunciados** de arquivos externos Coq, Lean 4, Mizar e
Isabelle para esqueletos `.vr` em Verum:

```text
   fonte externa                  corpus Verum                    verificação nativa Verum
   (Coq / Lean 4 /                (esqueleto .vr com              (verum verify /
    Mizar / Isabelle)              atribuição @framework)          reprodução nativa de provas)
       │                              │                                │
       │  verum foreign-import        │  traduzir enunciado e          │
       └────────────────────────────► │  substituir `proof by axiom;` ►│
```

Ele **não** forma atualmente um ciclo bidirecional de ida e volta com
`verum export`. `verum export` habilita `typed-ir` e `owl2-fs` e
**recusa** alvos externos de prova (`coq`, `lean`, `dedukti`, `agda` e
`metamath`) antes de criar arquivos de saída porque a tradução exata de
provas com preservação de enunciados para esses alvos ainda não está
implementada. Consulte
**[Verificação → exportação de provas](/pt-br/docs/verification/proof-export)**
para conhecer os limites de exportação e
**[Reprodução nativa de provas](/pt-br/docs/tooling/native-proof-replay)**
para revalidar provas traduzidas nativamente no Verum.

## Uso em CI {#ci-usage}

```bash
# Importação diária da Mathlib: baixa a versão mais recente da Mathlib,
# regenera os esqueletos de axiomas Verum e executa
# `verum audit --framework-axioms` para ver o delta desde a importação de ontem.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Referências cruzadas {#cross-references}

- **[Verificação → exportação de provas](/pt-br/docs/verification/proof-export)**
  — limites atuais de exportação (`verum export` habilita `typed-ir` e
  `owl2-fs` e recusa alvos externos de prova `coq`, `lean`, `dedukti`,
  `agda` e `metamath` antes de gravar).
- **[Verificação → axiomas de framework](/pt-br/docs/verification/framework-axioms)**
  — o que significa a atribuição `@framework(...)` e como as superfícies
  de auditoria a consomem.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** — todo
  teorema importado aparece no artigo renderizado com sua atribuição de
  sistema de origem.
- **[Verificação → corpora de provas](/pt-br/docs/verification/proof-corpora)**
  — convenções em nível de corpus (estrutura de arquivos, atribuição,
  higiene).
