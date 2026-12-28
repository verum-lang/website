---
sidebar_position: 7
title: Assiomi di framework
description: "Postulare risultati matematici esterni come assiomi fidati con attribuzione esplicita ed enumerare il confine di fiducia risultante tramite verum audit --framework-axioms."
locale: "it"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/it/docs/verification/framework-axioms"
---

# Assiomi di framework {#framework-axioms}

> Alcuni teoremi provengono dal resto della matematica. Verum consente di
> postularli come assiomi mantenendo il confine di fiducia
> **assolutamente esplicito**: ogni risultato esterno su cui si basa una prova
> compare per nome e citazione in `verum audit --framework-axioms` e
> `verum audit --coord`.

## Avvio rapido {#quick-start}

Mantieni esplicite le assunzioni di dominio nelle clausole `requires` anziché nasconderle come assiomi non verificati:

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

## Perché esistono gli assiomi di framework {#why-framework-axioms-exist}

Non tutti i teoremi possono, o devono, essere ridimostrati dai principi primi.

- **HTT 6.2.2.7** (*Higher Topos Theory* di Lurie) afferma che la
  ∞-categoria dei fasci su un piccolo ∞-sito è un ∞-topos. Non esiste alcuna
  dimostrazione meccanizzata di HTT in nessun assistente alla dimostrazione.
- **L'assioma (vii) di Connes 2008** (la condizione del primo ordine nel
  teorema di ricostruzione della tripla spettrale di Connes–Chamseddine) è un
  noto pacchetto di 7 assiomi; nessuno ha meccanizzato nemmeno la prova di
  ricostruzione circostante.
- **Petz 1996** classifica le metriche monotone sugli spazi di matrici — anche
  questo è noto ma non meccanizzato.

Rifiutarsi di procedere finché ogni risultato di questo tipo non sia
ridimostrato dalla nuda teoria dei tipi renderebbe irrealizzabile la
formalizzazione della fisica o della matematica non banali. Fingere che i
risultati siano locali alla prova renderebbe invece il confine di fiducia
invisibile ai revisori esterni.

La soluzione di Verum è un attributo tipizzato: **dichiarare la dipendenza
esplicitamente, presso l'assioma, con una citazione verificabile.**

## Dichiarare un assioma di framework {#declaring-a-framework-axiom}

La sintassi è un normale attributo su un `axiom` (o su qualsiasi `theorem` /
`lemma` / `corollary` che si voglia contrassegnare come dipendente
transitivamente da un risultato esterno):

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

Due argomenti, sempre in quest'ordine:

1. Un **identificatore di framework** — breve, leggibile dalle macchine, in `snake_case`.
   Convenzione: deve corrispondere al file sotto `core/math/frameworks/<name>.vr`
   dove risiede l'intero pacchetto di assiomi del framework. La libreria standard
   fornisce undici pacchetti canonici; la colonna di destra elenca il numero di
   assiomi in ciascuno:

   | Identificatore            | Fonte                                                     | File della stdlib                                    | Assiomi |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|--------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7       |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5       |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Teorema 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8       |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4       |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8       |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4       |
   | `diakrisis`               | Teoremi fondazionali Diakrisis (nucleo di dualità 108.T α/ε) | `core/math/frameworks/diakrisis.vr`                  | 5       |
   | `diakrisis_acts`          | Elenco Diakrisis Acts (azioni del Calcolo di Articolazione) | `core/math/frameworks/diakrisis_acts.vr`             | 16      |
   | `diakrisis_biadjunction`  | Teoremi di biaggiunzione Diakrisis                        | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2       |
   | `diakrisis_extensions`    | Estensioni fondazionali Diakrisis                         | `core/math/frameworks/diakrisis_extensions.vr`       | 4       |
   | `diakrisis_stack_model`   | Teoremi del modello a stack Diakrisis                     | `core/math/frameworks/diakrisis_stack_model.vr`      | 5       |

   La libreria standard fornisce **68 assiomi di framework in 11 framework a file singolo**
   sotto `core/math/frameworks/` (più 2 assiomi in
   `core/math/frameworks/registry.vr`), insieme a pacchetti di framework
   multi-modulo (`owl2_fs/`, `msfs/` e `bounded_arithmetic/`).
   Aggiungere un nuovo framework significa semplicemente inserire un nuovo file in
   `core/math/frameworks/` e citarlo dalle prove. La CLI di audit li rileva
   automaticamente; `verum audit --framework-axioms` enumera l'intero inventario.

   Ogni file della stdlib segue una struttura comune:

   - un protocollo portante (es. `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`) che
     testimonia i dati algebrici minimi di cui trattano gli assiomi;
   - un assioma `@framework(name, "citation")` per ciascun teorema dotato di nome
     nell'opera di riferimento;
   - clausole `requires` / `ensures` che esprimono la precondizione e la
     conclusione di ciascun teorema affinché le prove a valle basate su `apply`
     possano effettivamente consumarle.

2. Una **citazione** — un letterale stringa in formato libero. Deve essere abbastanza
   specifica da permettere a un revisore di individuare il risultato esatto: numero
   di sezione, numero di teorema, nome dell'assioma, riferimento di pagina. Ogni
   assioma distribuito nella stdlib segue lo schema `"<short-ref> (<short-description>)"`,
   es. `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

L'attributo è valido secondo la grammatica tramite la produzione generica
`identifier , [ '(' , attribute_args , ')' ]` (vedi
[Riferimento alla grammatica — Visibilità e attributi](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
e tipizzato da `verum_ast::attr::FrameworkAttr`. Un `@framework(...)` malformato
(numero errato di argomenti, citazione non stringa) genera un errore utente
segnalabile, non un'accettazione silenziosa.

## Enumerare il confine di fiducia {#enumerating-the-trusted-boundary}

Prima di accettare un corpus di prove per la pubblicazione, l'audit o l'uso
a valle, ogni revisore vuole vedere l'insieme esatto dei risultati esterni
da cui dipende. Verum emette tale insieme su richiesta:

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

- Lo strumento esplora ogni file `.vr` sotto la radice del progetto, saltando
  `target/`, le directory nascoste e `node_modules/`.
- Vengono raccolti tutti i marcatori sulle dichiarazioni `axiom`, `theorem`,
  `lemma` e `corollary`.
- Vengono ispezionati sia `Item.attributes` sia `{Theorem,Axiom}Decl.attributes`,
  quindi la posizione dell'attributo (all'esterno della parola chiave o all'interno
  della dichiarazione) non influisce sulla visibilità.
- Gli attributi `@framework(...)` malformati fanno terminare il comando con codice
  d'uscita diverso da zero, così la CI può imporre il gate "nessun assioma nascosto":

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

## Confini di esportazione e certificati {#export-and-certificate-boundaries}

`verum export` abilita attualmente soltanto due target: `--to typed-ir` (AST
tipizzato versionato) e `--to owl2-fs` (OWL 2 Functional-Style Syntax). I
target di prova esterni (`coq`, `lean`, `dedukti`, `agda` e `metamath`) sono
rifiutati in modo fail-closed con codice di uscita `106` prima di scrivere
qualsiasi output, e `isabelle` non è un target CLI riconosciuto. Vedi
[Esportazione delle prove](./proof-export.md) per l'esatta politica di rifiuto
e i criteri di ammissione.

Quando si esporta un'ontologia OWL 2 con
`verum export --to owl2-fs --with-provenance`, il file sidecar associato
`<output>.provenance.json` registra `framework_name` e `framework_citation`
di ciascuna dichiarazione come metadati di attribuzione (non come certificato
di prova rieseguito). Nel calcolo nativo minimale dei certificati (`.vproof` /
`verum-native/1`), non esiste alcun costruttore per gli assiomi di framework —
ogni premessa assunta deve essere dichiarata esplicitamente nel giudizio chiuso
oppure verificata sotto un profilo separato.

## Tag dei teoremi stratificati {#stratified-theorem-tags}

Per i corpus che distinguono teoremi *rigorosi*, *condizionati al framework* e
*stratificati*, il flusso di lavoro è:

1. Un teorema del nucleo rigoroso non ha `@framework` su se stesso e dipende
   solo da assiomi contrassegnati con `@framework`. La prova è forte quanto i
   risultati citati.
2. Un teorema condizionato al framework porta il proprio marcatore `@framework`,
   così i fruitori vedono immediatamente che è condizionato a X.
3. Un teorema stratificato elenca ogni marcatore pertinente e l'output dell'audit
   rende la stratificazione un semplice `grep`.

La convenzione: la base fidata di ogni teorema è visibile a qualsiasi revisore
in pochi secondi e la provenienza non trapela mai in modo incontrollato.

## Interazione con il kernel fidato {#interaction-with-the-trusted-kernel}

Nel verificatore nativo a termini nominali, `infer` risolve un `CoreTerm::Axiom`
per nome nell'`AxiomRegistry` fornito. Una ricerca riuscita restituisce il tipo
memorizzato dal registro. Un nome sconosciuto fallisce. Quando sia il teorema
corrente sia l'assioma registrato hanno coordinate, il verificatore applica anche
la politica delle coordinate. L'autorizzazione per tale uso proviene dalla
dichiarazione registrata. Una citazione registra l'origine di un'assunzione.
[API di verifica](../architecture/verification-pipeline.md#checking-apis)

## Il registro degli assiomi IOU — estensione della fiducia delle regole del kernel {#the-iou-axiom-registry-kernel-rule-trust-extension}

Le dichiarazioni utente contrassegnate con `@framework` registrano le assunzioni
compiute da una prova. L'inventario delle regole del kernel descrive quali regole
di inferenza dispongono di uno schema astratto e quali obblighi restano aperti
per tali regole.
L'esportatore legge `canonical_rules()` in `verum_kernel::soundness`.

| Stato | Cosa registra l'inventario |
|---|---|
| `Proved` | Una derivazione locale dello schema di regola rispetto alla relazione di tipizzazione esportata. |
| `UnverifiedFrameworkReference` | Un riferimento a monte, con `lemma_path`, `framework` e `citation`. La sua applicabilità all'implementazione rimane aperta. |
| `Admitted` | Un obbligo di regola esplicitamente irrisolto e la relativa motivazione. L'esportatore omette il teorema. L'inventario IOU nominale è disponibile tramite `iou_axiom_specs()`. |
| `Unsupported` | Un rifiuto eseguibile o un'inferenza priva di regola nativa. |
| `ModelUnavailable` | Un giudizio nativo la cui evidenza richiesta è assente dall'esportazione. |

Ad esempio, le sette regole per funzioni dipendenti e coppie dotate di riferimenti
hanno prove tramite costruttori nei modelli Lean e Coq. L'applicazione di uno di
questi costruttori dimostra lo schema dichiarato. Importare e istanziare il
risultato a monte citato per il verificatore concreto richiederebbe una prova separata.
`K_FwAx` stesso è `ModelUnavailable` perché l'esportazione è priva della ricerca
autorevole nel registro e della politica delle coordinate usate dal verificatore nativo.

### L'audit `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` elenca le classificazioni delle
regole, i riferimenti e le motivazioni. Le 38 voci comprendono 21 classificate come
`Proved`, sette riferimenti non verificati, cinque regole non supportate e cinque
giudizi nativi esterni al modello. Il conteggio esplicito di `Admitted` e la lista
IOU nominale sono entrambi pari a zero. Tali due conteggi coprono solo le assunzioni
esplicite registrate attraverso quel meccanismo. Il replay esterno ha una copertura
differente per ciascun backend. [Verifica con dimostratori esterni](../architecture/external-prover-verification.md)

## Esempio svolto — collegare due sistemi di prova {#worked-example-bridging-two-proof-systems}

```verum
// File: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Un sito di Grothendieck nel senso di HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// L'assioma HTT 6.2.2.7 — il risultato principale.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Un teorema che consuma l'assioma. Non è a sua volta contrassegnato
/// con @framework — è rigoroso in Verum *modulo* l'assioma registrato,
/// e la dipendenza transitiva è visibile tramite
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

`verum audit --framework-axioms` su questo file stampa:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— esattamente le informazioni sul confine di fiducia di cui un revisore esterno
ha bisogno prima di accettare `bures_topology_is_topos` come risultato valido.

## Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — la sezione che introduce l'attributo nel contesto dello spettro a
  13 strategie.
- **[Architettura → kernel fidato](/it/docs/architecture/verification-pipeline#trusted-kernel)**
  — come `AxiomRegistry::register` si collega al ciclo di verifica LCF.
- **[Contratti](/it/docs/verification/contracts)** — la sintassi `requires` /
  `ensures` usata dalle dichiarazioni di assiomi.
- **[Prove](/it/docs/verification/proofs)** — applicazione degli assiomi
  all'interno degli script di tattiche tramite `apply`.
