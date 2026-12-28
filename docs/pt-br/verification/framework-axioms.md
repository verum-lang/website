---
sidebar_position: 7
title: "Axiomas de Framework"
description: "Postulação de resultados matemáticos externos como axiomas confiáveis com atribuição explícita e enumeração da fronteira confiável resultante via verum audit --framework-axioms."
locale: "pt-br"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/pt-br/docs/verification/framework-axioms"
---

# Axiomas de Framework {#framework-axioms}

> Alguns teoremas vêm do restante da matemática. O Verum permite
> postulá-los como axiomas mantendo a fronteira confiável
> **absolutamente explícita** — todo resultado externo do qual uma
> prova depende aparece por nome e citação em
> `verum audit --framework-axioms` e `verum audit --coord`.

## Início rápido {#quick-start}

Mantenha as suposições de domínio explícitas nas cláusulas `requires` em vez de ocultá-las como axiomas não verificados:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Por que os axiomas de framework existem {#why-framework-axioms-exist}

Nem todo teorema pode, ou deve, ser reprovado a partir dos primeiros
princípios.

- **HTT 6.2.2.7** (*Higher Topos Theory*, de Lurie) afirma que a
  ∞-categoria de feixes sobre um ∞-sítio pequeno é um ∞-topos. Não
  existe prova mecanizada do HTT em nenhum assistente de provas.
- **Axioma (vii) de Connes 2008** (a condição de primeira ordem no
  teorema de reconstrução de tripla espectral de Connes–Chamseddine)
  é um conhecido pacote de 7 axiomas; ninguém mecanizou a prova de
  reconstrução subjacente tampouco.
- **Petz 1996** classifica métricas monótonas em espaços de matrizes —
  novamente conhecido, mas não mecanizado.

Recusar-se a prosseguir até que cada resultado desse tipo seja
reprovado a partir da teoria de tipos nua tornaria inviável a
formalização de física ou matemática não triviais. Fingir que os
resultados são locais à prova tornaria a fronteira confiável invisível
para revisores externos.

A solução do Verum é um atributo tipado: **declare a dependência
explicitamente, no axioma, com uma citação que você possa consultar.**

## Declarando um axioma de framework {#declaring-a-framework-axiom}

A sintaxe é um atributo comum em um `axiom` (ou qualquer teorema /
lema / corolário que você queira marcar como dependente transitivamente
de um resultado externo):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Dois argumentos, sempre nesta ordem:

1. Um **identificador de framework** — curto, legível por máquina, em
   `snake_case`. Convenção: corresponder ao arquivo em
   `core/math/frameworks/<name>.vr` onde reside o pacote completo de
   axiomas do framework. A biblioteca padrão fornece onze pacotes
   canônicos; a coluna da direita lista a quantidade de axiomas em cada
   um:

   | Identificador             | Fonte                                                     | Arquivo na stdlib                                    | Axiomas |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Teorema 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Teoremas fundacionais de Diakrisis (núcleo de dualidade 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Elenco de Atos de Diakrisis (ações do Cálculo de Articulação) | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Teoremas de biadjunção de Diakrisis                       | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Extensões fundacionais de Diakrisis                       | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Teoremas do modelo de pilha de Diakrisis                  | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   A biblioteca padrão fornece **68 axiomas de framework em 11 frameworks
   de arquivo único** sob `core/math/frameworks/` (além de 2 axiomas em
   `core/math/frameworks/registry.vr`), juntamente com pacotes de framework
   multimódulo (`owl2_fs/`, `msfs/` e `bounded_arithmetic/`).
   Adicionar um novo framework consiste em colocar um novo arquivo em
   `core/math/frameworks/` e citá-lo a partir das provas. A CLI de
   auditoria descobre-os automaticamente; `verum audit --framework-axioms`
   enumera o inventário completo.

   Cada arquivo da stdlib segue uma forma comum:

   - um protocolo portador (por exemplo, `Site`, `InfinityTopos`,
     `SpectralTriple`, `OperatorMonotoneFunction`, `FunctionGerm`,
     `Tricategory`) que testemunha os dados algébricos mínimos de que
     tratam os axiomas;
   - um axioma `@framework(name, "citation")` por teorema nomeado na
     obra de origem;
   - cláusulas `requires` / `ensures` carregando a pré-condição e a
     conclusão de cada teorema para que provas subsequentes baseadas em
     `apply` possam realmente consumi-las.

2. Uma **citação** — um literal de texto livre. Seja específico o
   suficiente para que um auditor possa localizar o resultado exato:
   número da seção, número do teorema, nome do axioma, referência de
   página. Todo axioma distribuído com a stdlib segue o padrão
   `"<ref-curta> (<descrição-curta>)"`, por exemplo, `"HTT 6.2.2.7"`,
   `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008 axiom (vii) —
   Poincaré duality"`.

O atributo é válido na gramática pela produção genérica de atributo
`identifier , [ '(' , attribute_args , ')' ]` (veja a
[Referência da gramática — Visibilidade e atributos](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
e tipado por `verum_ast::attr::FrameworkAttr`. Um `@framework(...)`
malformado (contagem incorreta de argumentos, citação não textual) é
um erro reportável ao usuário, não uma aceitação silenciosa.

## Enumerando a fronteira confiável {#enumerating-the-trusted-boundary}

Antes de aceitar um corpus de provas para publicação, auditoria ou uso
subsequente, todo revisor deseja ver o conjunto exato de resultados
externos dos quais ele depende. O Verum emite esse conjunto sob demanda:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- A ferramenta percorre todo arquivo `.vr` sob a raiz do projeto,
  pulando `target/`, diretórios ocultos e `node_modules/`.
- Marcadores em declarações `axiom`, `theorem`, `lemma` e `corollary`
  são todos coletados.
- Tanto `Item.attributes` quanto `{Theorem,Axiom}Decl.attributes` são
  percorridos, de modo que o posicionamento do atributo (fora da
  palavra-chave ou dentro da declaração) não afeta a visibilidade.
- Atributos `@framework(...)` malformados fazem o comando sair com
  código diferente de zero, para que a CI possa barrar «nenhum axioma
  oculto»:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Limites de exportação e certificados {#export-and-certificate-boundaries}

`verum export` atualmente habilita apenas dois alvos: `--to typed-ir` (AST
tipada versionada) e `--to owl2-fs` (OWL 2 Functional-Style Syntax). Alvos
de prova externos (`coq`, `lean`, `dedukti`, `agda` e `metamath`) são recusados
com falha fechada (exit code `106`) antes da gravação de qualquer saída, e
`isabelle` não é um alvo de CLI reconhecido. Consulte
[Exportação de provas](./proof-export.md) para a política exata de recusa e
os critérios de admissão.

Ao exportar uma ontologia OWL 2 com
`verum export --to owl2-fs --with-provenance`, o arquivo auxiliar
`<output>.provenance.json` registra o `framework_name` e a `framework_citation`
de cada declaração como metadados de atribuição (e não como um certificado de
prova reproduzido). No cálculo mínimo de certificados nativos
(`.vproof` / `verum-native/1`), não há construtor de axioma de framework — qualquer
premissa assumida deve ser declarada explicitamente no julgamento fechado ou
verificada sob um perfil separado.

## Marcadores de teoremas estratificados {#stratified-theorem-tags}

Para corpora que distinguem teoremas *rigorosos*, *condicionais a
framework* e *estratificados*, o fluxo de trabalho é:

1. Um teorema do núcleo rigoroso não possui `@framework` em si mesmo e
   depende apenas de axiomas marcados com `@framework`. A prova é tão
   forte quanto os resultados citados.
2. Um teorema condicional a framework carrega seu próprio marcador
   `@framework`, de modo que os consumidores veem imediatamente que ele
   é condicional a X.
3. Um teorema estratificado lista todo marcador relevante, e a saída da
   auditoria torna a estratificação um simples `grep`.

A convenção: a base confiável de todo teorema é visível para qualquer
revisor em segundos, e a proveniência nunca vaza.

## Interação com o núcleo confiável {#interaction-with-the-trusted-kernel}

No verificador nativo de termos nomeados, `infer` resolve um
`CoreTerm::Axiom` pelo nome no `AxiomRegistry` fornecido. Uma busca
bem-sucedida retorna o tipo armazenado pelo registro. Um nome
desconhecido falha. Quando tanto o teorema atual quanto o axioma
registrado possuem coordenadas, o verificador também aplica a política
de coordenadas. A autorização para esse uso vem da declaração
registrada. Uma citação registra a origem de uma suposição.
[APIs de verificação](../architecture/verification-pipeline.md#checking-apis)

## O registro de axiomas IOU — extensão de confiança de regras do núcleo {#the-iou-axiom-registry-kernel-rule-trust-extension}

Declarações de usuário marcadas com `@framework` registram suposições
feitas por uma prova. O inventário de regras do núcleo descreve quais
regras de inferência possuem um esquema abstrato e quais obrigações
permanecem para essas regras. O exportador lê `canonical_rules()` em
`verum_kernel::soundness`.

| Status | O que o inventário registra |
|---|---|
| `Proved` | Uma derivação local de esquema de regra sobre a relação de tipagem exportada. |
| `UnverifiedFrameworkReference` | Uma referência externa anterior (*upstream*), com `lemma_path`, `framework` e `citation`. Sua aplicabilidade à implementação permanece em aberto. |
| `Admitted` | Uma obrigação de regra explicitamente não resolvida e seu motivo. O exportador omite o teorema. O inventário nomeado de IOU está disponível por meio de `iou_axiom_specs()`. |
| `Unsupported` | Uma recusa executável ou uma inferência sem regra nativa. |
| `ModelUnavailable` | Um julgamento nativo cuja evidência exigida está ausente da exportação. |

Por exemplo, as sete regras dependentes de função e de par com
referências possuem provas de construtor nos modelos em Lean e Coq.
Aplicar um desses construtores prova o esquema declarado. Importar e
instanciar o resultado externo citado para o verificador concreto seria
uma prova separada. `K_FwAx` em si é `ModelUnavailable` porque a
exportação não conta com a consulta autoritativa ao registro e a política
de coordenadas usadas pelo verificador nativo.

### A auditoria `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` lista as
classificações, referências e motivos das regras. As 38 entradas incluem
21 classificadas como `Proved`, sete referências não verificadas, cinco
regras não suportadas e cinco julgamentos nativos fora do modelo. A
contagem explícita de `Admitted` e a lista nomeada de IOU são ambas
zero. Essas duas contagens cobrem apenas as suposições explícitas
registradas por meio desse mecanismo. A reprodução externa possui
cobertura diferente para cada backend.
[Verificação em provadores externos](../architecture/external-prover-verification.md)

## Exemplo trabalhado — conectando dois sistemas de prova {#worked-example-bridging-two-proof-systems}

```verum
// Arquivo: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Um sítio de Grothendieck no sentido de HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// O axioma HTT 6.2.2.7 — o resultado principal.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Um teorema que consome o axioma. Não marcado em si com
/// @framework — ele é rigoroso em Verum *módulo* o axioma
/// registrado, e a dependência transitiva é visível para
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

`verum audit --framework-axioms` neste arquivo imprime:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— exatamente a informação da fronteira confiável de que um revisor
externo precisa antes de aceitar `bures_topology_is_topos` como um
resultado válido.

## Veja também {#see-also}

- **[Verificação gradual](/pt-br/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — a seção que apresenta o atributo no contexto do espectro de 13
  estratégias.
- **[Arquitetura → núcleo confiável](/pt-br/docs/architecture/verification-pipeline#trusted-kernel)**
  — como `AxiomRegistry::register` se integra ao laço de verificação LCF.
- **[Contratos](/pt-br/docs/verification/contracts)** — sintaxe
  `requires` / `ensures` usada por declarações de axiomas.
- **[Provas](/pt-br/docs/verification/proofs)** — aplicação de axiomas
  dentro de scripts de táticas via `apply`.
