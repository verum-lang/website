---
sidebar_position: 16
title: Importação de sistemas externos
description: "Documentação do Verum: Importação de sistemas externos."
locale: "pt-br"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/pt-br/docs/tooling/foreign-import"
---

# `verum foreign-import` — Ler teoremas do Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` é o **inverso da exportação entre formatos**.
Ele lê um arquivo-fonte em Coq / Lean4 / Mizar / Isabelle e emite um
esqueleto `.vr` em Verum com uma declaração de corpo `@axiom` por
teorema importado, atribuída de volta à fonte original por meio de
`@framework(<system>, "<source>:<line>")`.

O usuário ou a tática de LLM preenche então o corpo da prova com
táticas do Verum, ou mantém o `@axiom` e trata o sistema externo como a
fronteira de confiança. De qualquer forma, a **cadeia de citação é
preservada**: `verum audit --framework-axioms` expõe todo teorema
atribuído a fontes externas no corpus.

## Modelo mental {#mental-model}

Um corpus Verum e um corpus externo descrevem os mesmos teoremas a
partir de ângulos fundacionais diferentes. A importação torna o corpus
externo **acessível a partir do código-fonte Verum**: um arquivo
`Mathlib.Algebra.Group.Basic` do Lean4 se torna um arquivo `.vr` com um
esqueleto de teorema Verum por teorema do Lean, pronto para ser (a)
descarregado com uma tática Verum, ou (b) admitido via `@axiom` mantendo
o Lean como fronteira de confiança.

## Subcomando {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Tag de sistema `--from` {#from-system-tag}

Nomes canônicos + apelidos:

| Canônico | Apelidos | Extensão da fonte |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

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
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Em seguida, você traduz os enunciados originais do Coq (preservados
como comentários) para proposições Verum e substitui `proof by axiom`
por um corpo de tática Verum.

### Importando um arquivo Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr agora contém uma declaração Verum com
# corpo `@axiom` por teorema da Mathlib, atribuída de volta aos números
# de linha originais.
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

Os importadores extraem **enunciados** (assinatura + proposição); os
corpos de prova são admitidos como `@axiom`. A extração em nível de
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

## Reprodutibilidade bidirecional {#bidirectional-reproducibility}

Junto com `verum export`, este comando fecha o ciclo neutro em relação à
fundação:

```text
   fonte externa                  corpus Verum                   alvo externo
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  corpo de prova no lado Verum
                                      │  (ou mantido como @axiom)
```

Um teorema provado em Verum pode ser exportado para Lean; um teorema
provado em Lean pode ser importado para Verum e (re)provado pelo núcleo
do Verum. Divergência em qualquer etapa indica um bug em algum ponto da
cadeia — a **verificação de consistência entre sistemas** usa a
identidade de ida e volta para revelar bugs no núcleo de qualquer um dos
sistemas.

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
  — a direção inversa (Verum → externo).
- **[Verificação → axiomas de framework](/pt-br/docs/verification/framework-axioms)**
  — o que significa a atribuição `@framework(...)` e como as superfícies
  de auditoria a consomem.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** — todo
  teorema importado aparece no artigo renderizado com sua atribuição de
  sistema de origem.
- **[Verificação → corpora de provas](/pt-br/docs/verification/proof-corpora)**
  — convenções em nível de corpus (estrutura de arquivos, atribuição,
  higiene).
