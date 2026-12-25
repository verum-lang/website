---
title: "Auditorias de consistência de coordenadas e solidez de frameworks"
sidebar_position: 19
description: "Documentação do Verum: Auditorias de consistência de coordenadas e solidez de frameworks."
locale: "pt-br"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/pt-br/docs/verification/coord-consistency-audit"
---

# Auditorias de consistência de coordenadas e solidez de frameworks {#coord-consistency-framework-soundness-audits}

Esses subcomandos inspecionam a sintaxe de declarações e os metadados de frameworks. Eles não
provam proposições, não estabelecem consistência e não substituem a verificação de provas.

| Auditoria | Entradas | O que ela expõe |
|---|---|---|
| `verum audit --framework-soundness` | Sintaxe de proposições de axiomas públicos | Literal `true` e conjunções compostas inteiramente por `true` |
| `verum audit --coord-consistency` | Citações de framework e anotações de verificação | Anotações de verificação sem linhagem de framework registrada, além de classificações de coordenadas |

Ambos os comandos suportam saída em texto e JSON na saída padrão. Redirecione o JSON
quando um arquivo de relatório for necessário. A auditoria de coordenadas falha em linhas com framework
ausente; a auditoria de frameworks relata classificações sem falhar em marcadores reservados.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Percorre cada `public axiom` no projeto e classifica sua
**proposição** (a conjunção requires-AND-ensures do analisador sintático armazenada
em `AxiomDecl::proposition: Heap<Expr>`):

| Classificação | Definição | O que significa |
|---|---|---|
| `sound` | a proposição não é um literal `true` nem uma conjunção composta inteiramente por `true` | Uma classificação sintática; veracidade e consistência não são estabelecidas |
| `trivial-placeholder` | a proposição é apenas `Literal::Bool(true)` (ou uma cadeia AND de literais `true`) | A proposição não carrega nenhuma afirmação além de `true`; revise o significado pretendido |

A implementação é `expr_is_trivially_true` em
`crates/verum_cli/src/commands/audit.rs`. Ela não invoca as verificações de
`AxiomRegistry::register` do núcleo. Até mesmo o literal `false` recebe a classificação `sound`
porque não é uma expressão `true` trivial; esse rótulo não é
um veredito de prova.

### Saída ilustrativa {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Esquema JSON (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpretando linhas de marcador reservado {#interpreting-placeholder-rows}

Um marcador reservado pode assinalar uma definição, citação de fonte ou fronteira de confiança pretendida.
Seu nome ou citação não estabelece a lei matemática associada. Um
marcador cuja proposição é `true` prova apenas `true`. Antes de reivindicar a lei,
declare sua proposição real e forneça evidências verificadas ou uma suposição explícita e
revisada.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Coleta coordenadas por declaração a partir de citações de framework e anotações de verificação
usando `invert_to_per_theorem`. Compara cada coordenada relatada
com a coordenada nua do framework citado e classifica citações ausentes:

| Classificação | Definição | O que significa |
|---|---|---|
| `consistent` | `inferred_nu` corresponde ao ν nu do framework citado máximo | O ν do teorema vem puramente de citações de framework |
| `verify-lift` | `inferred_nu` difere da coordenada nua do framework inferido | Relata a diferença de coordenada derivada da anotação; não verifica uma prova |
| `missing-framework` | O teorema tem `@verify(...)`, mas **nenhuma** citação `@framework(...)` | **Violação** — a afirmação do teorema não tem linhagem de framework registrada |

A auditoria de metadados permanece separada da verificação de provas.
`infer_with_full_context` em `crates/verum_kernel/src/infer.rs` propaga a coordenada do teorema
através de obrigações de tipagem recursivas e verifica cada referência a axioma
quando ambas as coordenadas estão disponíveis. Definições transparentes retêm o requisito de citação
mais forte de seu tipo e corpo, de modo que um apelido não possa apagá-lo.
Axiomas sem anotação e chamadores sem uma coordenada de teorema não recebem essa
verificação de política de coordenadas; uma classificação de auditoria por si só não estabelece a validade da prova.

### Saída ilustrativa {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

O analisador encerra com código de saída 1 se qualquer linha `missing_framework` for encontrada.

### Lendo as classificações {#reading-the-classifications}

- `consistent` significa que a coordenada relatada corresponde à coordenada nua
  do framework citado. Não é um resultado de validade do teorema.
- `verify-lift` registra uma diferença de coordenada associada à estratégia de
  verificação. Uma anotação por si só não descarrega suas obrigações de prova.
- `missing-framework` significa que uma declaração tem uma anotação de verificação sem
  uma citação de framework. Trata-se de uma violação de política de linhagem, não uma demonstração
  de que a proposição seja falsa.

## Padrão de portão de CI {#ci-gate-pattern}

Ambas as auditorias integram-se ao `Makefile` do lado do corpus:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` retorna código de saída diferente de zero em qualquer violação —
`make audit-coord-consistency` falha o build. `audit-framework-soundness`
emite o relatório, mas não falha (espera-se que o conjunto `trivial-placeholder` seja
não nulo em um corpus que contenha tais marcadores).

## Superfícies relacionadas {#related-surfaces}

* **[Auditoria de honestidade de provas](./proof-honesty.md)** — percorredor `verum audit
  --proof-honesty` para classificação de forma de corpos de prova.
* **[`verum audit --coord`](./msfs-coord)** — coordenada MSFS
  `(Framework, ν, τ)` por teorema (o substrato que esta auditoria
  valida).
* **[`verum audit --coherent`](./actic-dual)** — coerência operacional
  (correspondência α-cert ⟺ ε-cert).
* **[Núcleo confiável](./trusted-kernel)** — o núcleo LCF +
  portão de admissão `K-FwAx` no módulo `axiom`.
