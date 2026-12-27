---
sidebar_position: 8
title: "Corpora di prove"
description: "Come sono strutturati i corpora di prove su larga scala in Verum — layout, stratificazione, tracciamento dello stato, CI per i gate di rilascio."
locale: "it"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/it/docs/verification/proof-corpora"
---

# Corpora di prove {#proof-corpora}

L'infrastruttura di verifica di Verum — il dispatch stratificato
`@verify(...)`, l'attribuzione degli assiomi `@framework(name, "citation")`,
il kernel `verum_kernel` in stile LCF, `verum audit --framework-axioms`,
`verum audit --proof-honesty` e `verum check-proof` — è progettata per
supportare **qualsiasi** corpus di prove su larga scala.

Questa pagina descrive come si presenta un corpus di prove su Verum: la
struttura del suo cog, il modo in cui stratifica i teoremi per livello di
fiducia, gli inventari di audit applicati in CI e il flusso di
pubblicazione che mantiene ogni assunzione fidata e ogni certificato
riproducibili tramite replay.

## Avvio rapido {#quick-start}

Esegui un file minimale di corpus stratificato contenente un lemma di base e un teorema derivato verificati insieme:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Che cos'è un corpus di prove {#what-a-proof-corpus-is}

Un corpus di prove è un progetto esterno — un cog nel registro dei
pacchetti di Verum — che:

1. Dichiara una raccolta di item `theorem`, `lemma`, `corollary` e `axiom`
   che copre un soggetto matematico o scientifico definito.
2. Stratifica le proprie dichiarazioni mediante tag `@framework(name, …)`
   affinché il confine fidato sia enumerabile tramite
   `verum audit --framework-axioms` e verificabile per coerenza reciproca
   tramite `verum audit --framework-conflicts`.
3. Adotta la strategia `@verify(certified)` per i teoremi di gate di
   rilascio e strategie inferiori (`fast` / `static` / `formal` /
   `proof` / `thorough`) per i lemmi interni.
4. Esegue il replay dei certificati di prova nativi (`verum-native/1`,
   `.vproof`) attraverso il kernel fidato (`verum check-proof`),
   mantenendo esplicita ogni assunzione ammessa e la corrispondenza con
   il sorgente.

Un corpus non è un'estensione della stdlib — è un *consumatore* di Verum.
La stdlib di Verum fornisce le primitive (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); i corpora
le assemblano in librerie di teoremi specifiche per disciplina.

## Layout tipico {#typical-layout}

Un corpus di prove Verum è un normale cog con convenzioni organizzative
aggiuntive:

- un `Verum.toml` con un manifest di profilo di ricerca (timeout,
  impostazioni predefinite `[verify]` e profili nominati, insieme ammesso
  di assiomi di framework);
- `src/` suddiviso in sottodirectory stratificate, dai fondamenti verso
  contenuti progressivamente più stratificati. Nomi tipici degli strati
  usati da corpora fisici / categoriali:
    - **foundations** — i tipi atomici del corpus, gli invarianti, le
      equazioni di bilancio;
    - **combinatorial** — contenuto enumerativo o su strutture finite che
      sostiene lo strato analitico;
    - **analytical** — esponenti, asintotica, convergenza (Banach o
      più forte);
    - **statistical** — entropia, metrica, contenuto di teoria
      dell'informazione;
    - **categorical** — sito di Grothendieck, modalità coesive, chiusura
      ∞-topos (condizionata al framework);
    - **hott** — autoriferimento in stile punto fisso di Lawvere, teoremi
      a valori di cammino, ragionamento sull'identità specifico di HoTT;
    - **core_theorems** — risultati di primo livello attorno ai quali è
      organizzato il corpus;
    - **fundamental_closures** — i teoremi principali vincolati al gate di
      rilascio che i consumatori citano a valle;
- un albero `tests/` con test di regressione, controlli incrociati
  numerici di riferimento e controlli negativi che verificano il rifiuto
  di conclusioni alterate;
- un albero `certificates/` che contiene certificati `.vproof` nativi
  controllati da `verum check-proof` (oltre a eventuali esportazioni di
  typed-IR o ontologie OWL 2 prodotte da `verum export --to typed-ir` o
  `verum export --to owl2-fs`);
- report di audit generati automaticamente da `verum audit` e
  `verum verify --ladder --ladder-format json`.

Qualsiasi corpus che segua questo layout si qualifica per il trattamento
CI con gate di rilascio descritto di seguito.

## Stratificazione {#stratification}

I corpora che mescolano contenuto di nucleo rigoroso e contenuto
condizionato al framework stratificano i teoremi in quattro livelli:

| Strato                        | Descrizione |
|-------------------------------|-------------|
| **Nucleo rigoroso**           | Dimostrabile dai primi principi all'interno della teoria dei tipi dipendente / di raffinamento / cubica di Verum. Il livello di massimo rigore; nessun tag `@framework` sul teorema stesso. |
| **Condizionato al framework** | Si basa su risultati postulati da framework matematici esterni (ad es. HTT di Lurie, DCCT di Schreiber, ricostruzione di Connes, classificazione di Petz, catastrofe di Arnold–Mather, coerenza di Baez–Dolan). Ogni dipendenza di questo tipo è dichiarata tramite `@framework(name, "citation")`. |
| **Stratificato / interpretativo** | Contenuto a rigore misto — parzialmente rigoroso, parzialmente interpretativo; chiaramente separato dal nucleo certificato. |
| **Varie**                     | Note storiche, corollari, espansioni definitorie. |

I marcatori `@framework` rendono gli strati verificabili automaticamente:
`verum audit --framework-axioms` enumera ogni dichiarazione condizionata
al framework nel corpus insieme alle relative citazioni, e
`verum audit --framework-conflicts` rifiuta combinazioni fondazionali
incompatibili (come UIP accoppiato con l'univalenza).

## Perché ogni funzionalità di Verum conta per un corpus {#why-every-verum-feature-matters-for-a-corpus}

| Funzionalità di Verum    | Sito d'uso nel corpus |
|--------------------------|-----------------------|
| **Tipi di raffinamento** | `type FiniteDim is Dimension { self == 7 };` fissa un vincolo di dominio a livello di tipo — il motore di verifica soddisfa la compatibilità a ogni sito di chiamata senza controlli a runtime. |
| **Σ / Π dipendenti**     | Array indicizzati per lunghezza (ad es. di operatori di Kraus); tipi Π per costruzioni a torre; tipi Σ per dati di triple spettrali. |
| **HoTT cubica**          | Teoremi a valori di cammino (`Path<A>(ρ*, φ(ρ*))` è computazionale, non assiomatico). I meta-argomenti sul problema difficile (positività di Gödel-Lawvere) richiedono tipi di cammino. |
| **`@framework(...)`**    | Ogni citazione da Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan è un attributo tipizzato. `verum audit --framework-axioms` enumera l'insieme esatto. |
| **`verum verify`**       | Soddisfa gli obblighi di raffinamento ed `ensures` tramite il router delle capacità di verifica e valuta le annotazioni `@verify(...)` lungo la scala a 13 strategie (`--ladder`). I controesempi emergono automaticamente nella diagnostica quando un passo fallisce. |
| **`verum check-proof`**  | Esegue il replay dei certificati `.vproof` chiusi attraverso `verum_kernel`, inclusi i meta-controlli di sollevamento d'universo (`--meta-mode`). |
| **`verum export`**       | Emette IR tipizzato versionato (`--to typed-ir`) e ontologie in sintassi funzionale OWL 2 (`--to owl2-fs`). I target di prova esterni (`coq`, `lean`, `dedukti`, `agda`, `metamath`) sono rifiutati finché non sarà abilitata una traduzione esatta delle prove che preservi l'enunciato; vedi **[Esportazione delle prove](./proof-export.md)**. |
| **`verum audit`**        | Il revisore dei gate di rilascio. Enumera gli assiomi di framework (`--framework-axioms`), rileva conflitti fondazionali (`--framework-conflicts`), controlla le forme sintattiche dei corpi di prova (`--proof-honesty`) e verifica la monotonicità della scala `@verify(...)` (`--verify-ladder`). |

## Tracciamento dello stato {#status-tracking}

I corpora tracciano lo stato dei teoremi direttamente dall'output CLI
leggibile dalle macchine anziché da tabelle mantenute a mano:

- `verum audit --framework-axioms --format json` — ogni dipendenza e
  citazione `@framework`;
- `verum audit --proof-honesty --format json` — classificazione sintattica
  di ogni `axiom`, `theorem`, `lemma` e `corollary` di primo livello
  (incluse le diagnostiche di parsing e del sorgente);
- `verum verify --ladder --ladder-format json` — verdetti di dispatch
  `@verify(strategy)` per dichiarazione lungo la scala di verifica.

Uno script CI del corpus confronta questi report JSON con baseline
committate, così che le regressioni — come un teorema di nucleo rigoroso
che scende a una strategia `@verify(...)` più grossolana, una nuova
dipendenza `@framework` silenziosa oppure un `axiom` o `admit`
inatteso — facciano fallire esplicitamente la build.

## Integrazione CI con gate di rilascio {#release-gate-ci-integration}

Una pipeline CI tipica per un corpus di prove su Verum esegue quattro gate:

1. **Parsing + controllo dei tipi** — `verum check`. Fallisce su qualsiasi
   errore di parsing o di tipo.
2. **Verifica completa** — `verum verify --mode proof` (e
   `verum verify --ladder --ladder-format json` per imporre la strategia
   `@verify(...)` dichiarata per ogni dichiarazione). Fallisce su qualsiasi
   obbligo non dimostrato o fallimento della verifica.
3. **Audit degli assiomi di framework e dei conflitti** —
   `verum audit --framework-axioms --format json` e
   `verum audit --framework-conflicts`. L'output viene confrontato con una
   baseline committata; la CI fallisce se l'insieme di assiomi fidati
   subisce una deriva o introduce una coppia fondazionale incompatibile.
4. **Inventario di onestà delle prove + replay dei certificati** —
   `verum audit --proof-honesty --format json` per segnalare corpi di
   prova mancanti, ammissioni o contratti vacui, abbinato a
   `verum check-proof` sui certificati `.vproof` committati del corpus e
   a test di controllo negativo che confermino il rifiuto di conclusioni
   alterate.

I corpora di grandi dimensioni possono abilitare la cache degli hash di
chiusura per teorema (`verum verify --closure-cache`) o una cache di
verifica distribuita condivisa (`verum verify --distributed-cache <URL>`)
per riutilizzare i risultati verificati tra esecuzioni CI diverse.

## Pubblicazione e ricontrollo {#publication-and-re-check}

Un corpus viene distribuito come tre artefatti:

1. **Il sorgente Verum** (il cog stesso). Chiunque disponga di una
   toolchain Verum può rieseguire `verum check` e `verum verify` e
   riprodurre gli esatti verdetti di verifica.
2. **I certificati di prova nativi** (l'albero `certificates/` di
   artefatti `.vproof` / `verum-native/1`). I revisori possono eseguirne
   il replay attraverso `verum check-proof` (incluso `--meta-mode`) ed
   eseguire controlli incrociati su eventuali esportazioni di accompagnamento
   `typed-ir` o `owl2-fs`.
3. **I report di audit** (da `verum audit --framework-axioms --format json`
   e `verum audit --proof-honesty --format json`). Chiunque li legga
   vede a colpo d'occhio l'intero confine fidato e l'inventario delle
   dichiarazioni.

La combinazione mantiene ogni affermazione verificabile attraverso la
pipeline di verifica di Verum, il controllore del kernel fidato e
l'inventario degli assiomi revisionabile da esseri umani.

## Avanzamento di promozione: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` fornisce un inventario **esclusivamente
sintattico** (`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`) che classifica ogni `axiom`, `theorem`, `lemma`
e `corollary` di primo livello in nove categorie
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) e scrive testo semplice o JSON (`--format json`) su
stdout. Poiché ispeziona la sintassi anziché eseguire il replay dei
certificati, usalo per organizzare la revisione anziché come autorità di
prova.

Promuovere un `axiom` postulato a un autentico `theorem` richiede:

1. **Enunciare l'affermazione matematica per intero** — preservarne i
   quantificatori, l'ambito e le assunzioni esplicite anziché
   collassarla a un vacuo `ensures true` o a un controllo su un accesso
   booleano.
2. **Definire i portatori e le relazioni formali** — collegare i termini
   del teorema alle interfacce fornite sotto `core.math.*` (o ai moduli
   fondazionali propri del corpus) con invarianti reali.
3. **Costruire un termine di prova verificato di quell'esatto enunciato** —
   mantenere ogni premessa residua visibile nella firma del teorema e
   soddisfare la prova senza ammissioni silenziose.
4. **Verificare con replay dei certificati e controlli negativi** —
   eseguire il replay del certificato attraverso il kernel e confermare
   che conclusioni materialmente alterate o premesse indebolite vengano
   rifiutate.

Vedi **[Audit di onestà delle prove](./proof-honesty.md)** per il walker
dell'audit, tutte e nove le categorie di classificazione, lo schema JSON v3
e il confine tra gli inventari sintattici e il replay dei certificati.

## Vedi anche {#see-also}

- **[Kernel fidato](./trusted-kernel.md)** — il nucleo LCF attraverso cui
  passano i certificati di ogni corpus.
- **[Assiomi di framework](./framework-axioms.md)** — come
  `@framework(name, "citation")` fa emergere la stratificazione.
- **[Esportazione delle prove](./proof-export.md)** — formati di
  esportazione ammessi, formati nativi dei certificati e condizioni per
  l'esportazione di prove verso sistemi esterni.
- **[Audit di onestà delle prove](./proof-honesty.md)** — walker di
  `verum audit --proof-honesty`, classificazione in nove categorie e
  disciplina di promozione `axiom` → `theorem`.
- **[Flusso di lavoro CLI](./cli-workflow.md)** — riferimento ai comandi
  `verum audit`, `verum verify`, `verum check-proof` e `verum export`.
