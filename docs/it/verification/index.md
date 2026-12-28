---
sidebar_position: 0
title: Verifica
slug: "/it/docs/category/verification"
description: "Documentazione di Verum: Verifica."
locale: "it"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# La verifica in Verum {#verification-in-verum}

Verum collega programmi eseguibili, contratti e prove esplicite. L'interfaccia
di verifica deve rendere ispezionabile ogni risultato: l'enunciato verificato,
le sue assunzioni, il meccanismo decisore e l'eventuale lavoro incompiuto.
Percorsi diversi forniscono tipi diversi di evidenza. Inizia dai
[confini del kernel](../architecture/trusted-kernel.md) quando un risultato
dovrà autorizzare le decisioni di un altro sistema.

Questa pagina è il **punto di ingresso architetturale approfondito**. Spiega
*quale problema risolve la verifica in Verum*, *come il compilatore codifica
quel problema* e *dove risiede ciascuna funzionalità nella pipeline*. Le
sottosezioni che seguono costituiscono ciascuna un primo piano su un singolo
livello; leggi prima questa pagina, poi naviga nel livello di cui hai bisogno.

:::note{title="Chi dovrebbe leggere questa pagina"}
Chiunque progetti prove, estenda il risolutore, scriva un assioma di framework
o conduca un audit della base di calcolo fidata. Se desideri soltanto aggiungere
una clausola `requires`/`ensures` e proseguire, inizia invece da
[Contratti](./contracts.md).
:::

---

## Avvio rapido {#quick-start}

Esegui un singolo modulo Verum che riunisce un tipo raffinato, un contratto di funzione, un teorema risolto tramite SMT e una `main` eseguibile:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. La tesi centrale {#1-the-core-thesis}

L'obiettivo progettuale è un linguaggio in cui i contratti, l'implementazione e
gli obblighi di prova di un programma rimangano connessi lungo l'intera
compilazione. I raffinamenti esprimono i valori ammissibili, le dichiarazioni di
teorema esprimono affermazioni formali e le strategie di verifica scelgono come
indagare tali affermazioni.

La connessione comporta diversi obblighi indipendenti: tradurre fedelmente
l'enunciato sorgente, ottenere una derivazione valida, verificarne le assunzioni
e preservare il comportamento a runtime durante la compilazione. Condividere un
AST o un hash dell'obbligo aiuta a tracciare tali obblighi, ma non li dimostra
tutti.

Verum espone meccanismi concreti per questo lavoro: un verificatore minimale di
termini di prova, l'integrazione con i risolutori, inventari delle citazioni di
framework, verificatori di confronto e registri di attestazione del compilatore.
Le loro evidenze devono comporsi senza essere confuse tra loro. Il
[profilo per i sistemi di conoscenza](./knowledge-systems.md) rende esplicita
tale disciplina per Noesis e altri sistemi di gestione delle teorie.

---

## 2. Il modello di instradamento a due livelli {#2-the-two-layer-dispatch-model}

Ogni obbligo di prova attraversa **due livelli indipendenti**. Il primo
sceglie *che tipo di garanzia desideri*; il secondo sceglie *quale motore la
fornisce*. Confondere questi due livelli è la singola fonte più comune di
segnalazioni di bug indirizzate male — la maggior parte dei problemi del tipo
«la mia prova è lenta» o «la mia prova non viene eseguita» deriva da un
disallineamento tra intento e motore.

### Livello 1 — `VerificationLevel` {#layer-1-verificationlevel}

Enum a tre valori definito in `verum_verification::level`:

| Livello    | Intento                                                           | Effetto nella pipeline                                                                     |
|------------|-------------------------------------------------------------------|--------------------------------------------------------------------------------------------|
| `Runtime`  | Controllo all'esecuzione; nessuna prova richiesta.                | Compila i controlli di raffinamento in guardie bytecode. Nessuna invocazione SMT.          |
| `Static`   | Dimostra a tempo di compilazione; fallisci la build se la prova fallisce. | Invoca SMT; segnala i fallimenti attraverso la pipeline diagnostica.               |
| `Proof`    | Dimostra a tempo di compilazione ED emetti un certificato.        | Invoca SMT o dimostrazioni con tattiche; i termini di prova nativi chiusi (`.vproof` / `verum-native/1`) vengono controllati dal kernel, mentre le tracce opache dei risolutori SMT vengono rifiutate da `replay_smt_cert` con `KernelError::UnsupportedSmtCertificate`. |

La selezione del livello avviene per dichiarazione, per file o per progetto. Il
compilatore usa per impostazione predefinita `Static` per il codice con
raffinamenti e `Runtime` altrimenti; le sovrascritture risiedono in
`verum.toml` (progetto), `@verify(<strategy>)` (dichiarazione) o `--mode` (CLI).

### Livello 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Enum a tredici strategie definito in `verum_smt::verify_strategy`, ordinato
lungo una scala monotona (con `Synthesize` ortogonale):

| Strategia         | Significato operativo                                                                            |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | Emetti asserzioni a runtime; nessuno scarico tramite risolutore a tempo di compilazione.         |
| `Static`          | Analisi statica conservativa (CBGR, flusso di dati, propagazione delle costanti, semplificazione dei limiti); nessun SMT. |
| `Fast`            | SMT con singolo risolutore e timeout breve limitato (100 ms predefinito).                        |
| `ComplexityTyped` | Verifica in aritmetica limitata su strati in tempo polinomiale.                                  |
| `Formal`          | Portafoglio SMT con timeout predefinito bilanciato (5 s predefinito).                            |
| `Proof`           | Blocco esplicito di tattiche `proof { … }` riverificato dal kernel (supporta l'induzione).       |
| `Thorough`        | `Formal` più clausole obbligatorie `decreases`, `invariant` e `frame`.                           |
| `Reliable`        | `Thorough` più controvalidazione con doppio risolutore che richiede accordo su `unsat`.          |
| `Certified`       | `Reliable` più controvalidazione e controlli del kernel (i termini di prova nativi usano `.vproof` / `verum-native/1`; `verum export` supporta `typed-ir` e `owl2-fs` e rifiuta i formati di assistenti alla dimostrazione esterni con codice d'uscita `106`). |
| `CoherentStatic`  | Verifica certificata di articolazione abbinata a una pretesa simbolica di coerenza delle azioni. |
| `CoherentRuntime` | Verifica certificata di articolazione abbinata a un monitor di coerenza a runtime.               |
| `Coherent`        | Verifica bidirezionale a tempo di compilazione di articolazione e coerenza delle azioni.         |
| `Synthesize`      | Ricerca inversa / sintesi SyGuS dalla specifica `ensures` (ortogonale alla scala).               |

### Proiezione su `VerificationLevel` {#projection-to-verificationlevel}

Al livello grossolano della pipeline (`VerificationLevel::from_annotation`),
`runtime` mappa su `Runtime`, `static` mappa su `Static`, e tutte le strategie
di prova e SMT (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`,
`coherent`, `synthesize`) proiettano su `Proof`, mentre l'instradamento fine e
le politiche di timeout e controvalidazione vengono gestite da `VerifyStrategy`.
I convertitori tipizzati a valle (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) e i
flag CLI `--mode` / `--ladder` / `--coord` rifiutano i nomi di strategia
sconosciuti anziché ignorarli silenziosamente (il parser di superficie e
`Manifest::validate()` grezzo accettano forme arbitrarie di attributo/stringa).

---

## 3. La pipeline di verifica, da un capo all'altro {#3-the-verification-pipeline-end-to-end}

Il percorso SMT lato compilatore organizza gli obblighi IR negli stadi seguenti.
È separato dal ponte sorgente minimale `.vproof`. Un tipo di dato comune per
l'obiettivo non stabilisce che ogni forma sorgente disponga di una traduzione
fedele; vedi il [confine sorgente-obiettivo](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A["AST tipizzato"] --> B["Generazione degli obblighi"]
    B --> C["Traduzione"]
    C --> D["Instradamento strategia"]
    D --> E["Risoluzione / prova"]
    E --> F["Controlli dell'evidenza<br/>percorso selezionato"]
    F --> G["Certificato"]
    B -.-> H["Ipotesi<br/>assiomi<br/>lemmi"]
    H -.-> C
    D -.-> I["Cache"]
    I -.-> D
```

### 3.1 Generazione degli obblighi {#3-1-obligation-generation}

Il passo sull'AST tipizzato in `verum_types` emette **obblighi di prova a
livello IR** man mano che verifica ciascuna dichiarazione. Fonti:

- **Tipi di raffinamento.** Ogni `Int { p }`, `List<T> { p }` o alias di
  raffinamento dotato di nome si abbassa in un obbligo presso ciascun sito di
  binding: `p` deve valere per ogni ingresso, ogni assegnazione e ogni ritorno.
- **Contratti di funzione.** `requires p` diventa un'ipotesi all'ingresso del
  corpo; `ensures q` diventa l'obiettivo all'uscita del corpo. Le clausole
  quantificate (`forall i in 0..len(xs)`) si espandono in una formula
  universalmente quantificata.
- **Specifiche di ciclo.** `invariant p` deve valere a ogni ingresso e uscita
  del corpo del ciclo; `decreases m` deve decrescere a ogni iterazione (un
  controllo di buona fondatezza).
- **Dichiarazioni di teoremi.** Il percorso IR rappresenta la proposizione
  enunciata e le sue premesse come obblighi. Ciò non implica il supporto nel
  ponte sorgente minimale: `from_theorem_decl` rifiuta i parametri generici/di
  valore e le clausole `requires` anziché alterare l'obiettivo formale.
- **Codifica dei tipi di dati algebrici.** I tipi nullari e a varianti emettono
  assiomi strutturali (disgiunzione, esaustività) — vedi
  [Codifica degli ADT](./adt-encoding.md).

Ogni obbligo trasporta nello stadio successivo il proprio **span sorgente**, la
**provenienza** (`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`)
e il **contesto di ipotesi**. Nessun obbligo viene mai emesso senza uno span
reale — i messaggi diagnostici puntano sempre a qualcosa che l'utente ha scritto.

### 3.2 Traduzione {#3-2-translation}

Il modulo `verum_smt::translate` trasforma un obbligo IR in una formula
SMT-LIB. Responsabilità principali:

- **Selezione delle teorie.** Int / Real / Bool / Bitvector / Array / String /
  Sequence — ciascun termine sceglie il proprio sort SMT nativo.
- **Simboli non interpretati.** Una funzione definita dall'utente che non si
  qualifica per la riflessione diventa un simbolo di funzione non interpretato;
  le forme dei suoi argomenti vengono preservate ma il corpo rimane nascosto al
  risolutore.
- **Riflessione dei raffinamenti.** Una funzione pura, parametrizzata e a
  singola espressione il cui corpo rientra nel frammento tradotto riceve un
  assioma definitorio che vincola il suo simbolo, così i risolutori possono
  ragionare sul suo comportamento. Vedi
  [Riflessione dei raffinamenti](./refinement-reflection.md).
- **Codifica delle varianti.** Gli ADT usano lo schema di
  disgiunzione/esaustività descritto in [Codifica degli ADT](./adt-encoding.md).
  Il traduttore mantiene un registro dei tag di variante per tipo affinché
  pattern come `x is Cons(_, _)` diventino assiomi solidi.
- **Selezione dei trigger per i quantificatori.** Le clausole `forall` /
  `exists` ricevono trigger estratti automaticamente dalle forme dei termini da
  `verum_smt::translate::PatternExtractor` e validati strutturalmente
  rispetto alle diagnostiche `W502` / `W503` / `W504` (i trigger sono inferiti
  automaticamente; non esiste alcun attributo manuale per i trigger).
- **Canale degli assiomi pendenti.** Additività della lunghezza per la
  concatenazione, identità per le collezioni vuote, lettura attraverso
  aggiornamento di array (`arr.update(i, v).at(i) == v`) e simili leggi
  algebriche generiche vengono emesse in modo pigro solo quando l'obbligo vi fa
  riferimento.

### 3.3 Instradamento della strategia {#3-3-strategy-dispatch}

Il router delle capability in `verum_smt::capability_router` classifica la
formula SMT in base a **quali teorie e pattern di quantificatori tocca**, poi
consulta `VerifyStrategy` per scegliere un backend:

```text
Classificazione         → Backend preferito               → Ripiego
--------------------      -------------------------------   --------------
Solo LIA                  adattatore primario
Aritm. non lineare        adattatore primario (tattica NLA) adattatore di ripiego (farkas)
Stringhe                  adattatore primario (teoria seq)
FMF/quantificatori        adattatore primario (fmf_enum)    adattatore di ripiego (mbqi)
Solo array                adattatore primario
Molti bitvector           adattatore primario               (nessun BV simmetrico sul ripiego)
Non lineare + quantif.    adattatore primario (portafoglio) adattatore di ripiego (passaggio rlimit)
```

Vedi [Instradamento SMT](./smt-routing.md) per la tabella completa. Il router è
**trasparente per l'utente**: richiedi una strategia, non un risolutore.
Sostituire o estendere i backend dei risolutori non richiede modifiche al codice
utente.

### 3.4 Risoluzione / prova {#3-4-solve-prove}

Ogni strategia si traduce in un'invocazione concreta del risolutore:

- `Static` / `Formal`: singola chiamata `(check-sat)` con un timeout.
- `Thorough`: una **corsa di portafoglio** — più worker di risoluzione lanciati
  in parallelo, vince il primo che restituisce `unsat`; in caso di disaccordo il
  risultato viene registrato come `Split` ed escalato.
- `Certified`: verifica di portafoglio controvalidata più controlli di
  formazione nel kernel sugli obblighi di prova supportati.
- `Synthesize`: sintesi di funzioni in stile SyGuS dalla clausola `ensures`;
  restituisce un corpo candidato + un certificato della sua correttezza.

Ogni chiamata scrive dati di telemetria (tassonomia delle teorie, backend,
esito, tempo) nella cache delle statistiche di sessione; vedi `verum smt-stats`.

### 3.5 Controlli del kernel e certificati SMT {#3-5-kernel-checking-and-smt-certificates}

Esistono due percorsi distinti per gli artefatti di verifica:

- Un certificato chiuso `.vproof` (o giudizio portabile `verum-native/1`)
  trasporta un termine di prova esplicito e il tipo dichiarato per il
  verificatore minimale di tipi Π/Σ/identità. `verum check-proof` riverifica
  direttamente tale giudizio all'interno di `verum_kernel`.
- `SmtCertificate` trasporta una traccia opaca del risolutore, il nome del
  backend, il tag della regola e l'hash dell'obbligo. `replay_smt_cert` valida
  la versione dello schema, il backend noto, la traccia non vuota, il tag
  della regola e l'hash dell'obbligo, quindi restituisce
  `Err(KernelError.UnsupportedSmtCertificate)` — i certificati SMT **non**
  sono fidati né rieseguiti come derivazioni del kernel. Il wrapper
  `replay_smt_cert_with_obligation` verifica inoltre che l'hash dell'obbligo
  del certificato corrisponda all'hash atteso dal chiamante prima di delegare
  a `replay_smt_cert`.

L'associazione dell'hash impedisce di scambiare artefatti tra obblighi dotati di
nome, ma non dimostra che una traccia del risolutore sia sana. Gli obblighi
scaricati tramite SMT mantengono la fiducia nel risolutore e nello strato di
traduzione perché i passi di inferenza del risolutore non vengono ricostruiti e
verificati in modo indipendente in `verum_kernel`. Né una strategia chiamata
`Certified` né un audit riuscito trasformano un risultato SMT opaco in una
derivazione minimale di termini di prova.

Vedi [confini di fiducia del kernel](../architecture/trusted-kernel.md) per i
controlli implementati e [regole dei termini di prova](./trusted-kernel.md) per
il calcolo minimale separato.


---

## 4. Dove risiede ciascuna funzionalità nello stack {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["Codice utente<br/>contratti + prove"] --> Types["verum_types<br/>emissione obblighi"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>tassonomia delle teorie"]
    Router --> Adapter1["adattatore primario"]
    Router --> Adapter2["adattatore di ripiego"]
    Router --> Portfolio["corsa di portafoglio"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>valida l'involucro, restituisce Err(UnsupportedSmtCertificate)"]

    TacticDSL["DSL delle tattiche<br/>verum_smt::proof_search"] --> NativeProof["Termine di prova nativo<br/>verum_kernel::verify_full"]
    NativeProof --> Module["giudizio verificato"]
    Logic["predicati puri<br/>riflessione dei raffinamenti"] --> Translate
    Framework["assiomi di framework"] --> Registry["Registro CoreTerm esteso"]
    Cubical["termini cubici/HoTT"] --> Registry
```

- **Tipi di raffinamento e predicati riflessi** → codificati come assiomi nel
  traduttore; invisibili al kernel (vincolano simboli non interpretati, non
  termini del nucleo).
- **Dichiarazioni `theorem`/`lemma`** → elaborazione e generazione degli obblighi.
  I termini di prova nativi supportati vengono verificati rispetto al loro tipo
  formale dichiarato; le esportazioni non supportate e la corrispondenza
  sorgente-obiettivo restano esplicite. I convertitori AST minimali rifiutano
  teoremi parametrici o con premesse, contratti di funzione e tipi di
  raffinamento; gli obiettivi formali espliciti e gli obblighi SMT del
  compilatore rimangono interfacce distinte.
- **`@framework(id, "citation")`** → attribuzione di framework nel registro più
  ampio. L'audit dei framework inventaria tali dichiarazioni, non ogni componente
  del confine di fiducia dell'esecuzione o della traduzione.
- **Cubico / HoTT** → costruttori e regole di verifica nell'infrastruttura
  `CoreTerm` più ampia. Sono esterni al calcolo minimale `.vproof`; la
  preservazione nella generazione di codice è un obbligo separato.
- **Certificati SMT** → gli involucri `SmtCertificate` vengono validati per
  schema, backend, tag della regola e integrità dell'hash dell'obbligo da
  `replay_smt_cert`, che restituisce poi
  `Err(KernelError.UnsupportedSmtCertificate)` anziché ammettere nel kernel
  una traccia non verificata del risolutore.

---

## 5. Tipi di obbligo, tipi di prova {#5-kinds-of-obligation-kinds-of-proof}

Non tutte le garanzie hanno la stessa forma. Verum supporta **quattro famiglie
distinte di obblighi**, ciascuna con la propria tecnica di prova naturale:

### 5.1 Proposizionale del primo ordine {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Pura logica booleana / LIA /
aritmetica. Ogni risolutore la gestisce, di norma in meno di un millisecondo.

### 5.2 Raffinamento + riflessione {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Il predicato fa riferimento a
funzioni utente (es. `len`). Se la funzione riflette, il risolutore ragiona
simbolicamente; altrimenti diventa una UF opaca.

### 5.3 Induttivo / strutturale {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Richiede l'induzione su
`xs`. Verum offre tre meccanismi:
- `proof by induction(xs)` — la tattica genera i casi e il caso base.
- Assiomi con quantificatori derivati da predicati riflessi — funziona per leggi
  semplici quando la gestione dei quantificatori del risolutore coopera. La
  riflessione dei raffinamenti è non ricorsiva, quindi un predicato auto-ricorsivo
  non diventa un assioma.
- Prova strutturata manuale (catena di `have` + tattica `ind`) per i casi che il
  risolutore non riesce a chiudere direttamente.

### 5.4 Equazionale / cubico {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Cammini HoTT,
univalenza, tipi Glue. Non scaricati da SMT; il kernel dispone di regole native
(`Refl`, `HComp`, `Transp`, `Glue`). Vedi [Cubico & HoTT](./cubical-hott.md).

### 5.5 Condizionato ad assiomi di framework {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
L'assioma non viene verificato — è **esplicitamente fidato** con una citazione.
`verum audit` elenca ogni assioma di framework nel cono di dipendenza, così
il confine di fiducia è enumerabile e verificabile tramite audit.

---

## 6. Il DSL delle tattiche {#6-the-tactic-dsl}

Un blocco `proof { … }` è un piccolo programma che produce incrementalmente un
termine del kernel. Forme di tattica integrate riconosciute da
`grammar/verum.ebnf` e `verum_fast_parser` (riferimento completo in [Prove](./proofs.md)):

**Procedure di decisione**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Strutturali**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Cubiche / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (più `refl` per la riflessività).

**Combinatori**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Impalcatura**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (i modificatori `using` vengono rifiutati sulle tattiche di prova).

**Vie d'uscita**: `admit` (assume l'obiettivo, contrassegnato nel certificato),
`sorry` (assume l'obiettivo). Usa `verum audit --proof-honesty` e
`verum audit --framework-axioms` per enumerare gli obblighi ammessi e le
dipendenze da framework fidati.

Il DSL delle tattiche è estensibile — le tattiche personalizzate si dichiarano
con la parola chiave `tactic` (`tactic name(...) { ... }`), compongono tattiche
integrate e di libreria tramite combinatori algebrici e restano al di fuori del
kernel fidato perché i termini di prova prodotti vengono riverificati. Vedi
[DSL delle tattiche](./tactic-dsl.md) per scrivere tattiche personalizzate.

---

## 7. Stratificazione degli assiomi di framework {#7-framework-axiom-stratification}

I teoremi del mondo reale dipendono da framework matematici esterni: una prova di
teoria quantistica dei campi poggia sulla teoria della misura; una prova
statistica poggia sugli assiomi di Kolmogorov; un risultato di teoria delle
categorie può citare HTT di Lurie. Verum rende questa dipendenza **esplicita ed
enumerabile**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Eseguire `verum audit --framework-axioms` elenca ogni assioma di framework
raggiungibile dall'API pubblica di un modulo, completo di citazioni. L'output
`--format json` è analizzabile dalle macchine per l'applicazione in CI (ad es.
«la PR è vietata se aggiunge una nuova dipendenza da framework»).

La libreria standard distribuisce moduli di assiomi di framework sotto
`core/math/frameworks/`, tra cui `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` e `msfs`. Vedi
[Assiomi di framework](./framework-axioms.md) per l'inventario completo e per
scriverne di nuovi.

---

## 8. Strategia di migrazione graduale {#8-gradual-migration-strategy}

Un progetto realistico non parte completamente verificato. Il gradiente di Verum
ti permette di salire progressivamente:

1. **Prototipo** — nessuna annotazione. Tutto è a livello `Runtime`; `check` e
   `run` funzionano con zero chiamate SMT.
2. **Aggiungi raffinamenti** — `Int { > 0 }` su un parametro chiave. Il
   comportamento predefinito sale al livello `Static` con strategia `Formal`; le
   prove fallite emergono come errori di build. Contrassegnare singole
   dichiarazioni con `@verify(runtime)` ti permette di differire i fallimenti
   mentre iteri.
3. **Aggiungi contratti** — `requires` / `ensures` sulle firme delle funzioni.
   Gli obblighi di prova si espandono; un predicato ausiliario riflette
   automaticamente se è puro e a singola espressione. La riflessione ha costo
   basso.
4. **Scrivi teoremi** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Ora stai scrivendo prove, non solo annotazioni.
5. **Certifica** — `@verify(certified)` sui teoremi e sulle funzioni che
   richiedono verifica controvalidata e controlli di formazione nel kernel.
6. **Replay e audit** — `verum check-proof <file.vproof>` per riverificare i
   certificati nativi attraverso il kernel fidato, e
   `verum audit --external-prover-replay` per i controlli di schema supportati nei
   dimostratori esterni. Nota che `verum export` supporta `typed-ir` e
   `owl2-fs`, e rifiuta i formati di assistenti alla dimostrazione esterni
   (`lean`, `coq`, `agda`, `dedukti`, `metamath`) con codice d'uscita `106`
   prima di scrivere qualsiasi file.

Vedi [Flusso di lavoro CLI](./cli-workflow.md) per l'insieme completo dei comandi;
vedi [Corpus di prove](./proof-corpora.md) per il modo in cui i corpus su larga
scala vengono strutturati in Verum.

---

## 9. Cosa NON fa la verifica {#9-what-verification-does-not-do}

L'onestà fa parte del progetto. Il compilatore **non**:

- **Elimina ogni bug.** La verifica dimostra le *proprietà che scrivi*. La
  correttezza della specifica stessa è esterna al sistema.
- **Elimina il risolutore dalla TCB per gli obblighi SMT.** `Fast`, `Formal`,
  `Thorough`, `Reliable` e `Certified` fanno affidamento sul risolutore SMT e
  sullo strato di traduzione per gli obblighi scaricati tramite SMT, poiché
  `replay_smt_cert` restituisce `Err(KernelError.UnsupportedSmtCertificate)`
  anziché accettare tracce opache del risolutore come derivazioni del kernel.
  La verifica indipendente nel kernel si applica ai termini di prova nativi
  chiusi (`.vproof` / `verum-native/1`).
- **Gestisce il non-determinismo concorrente illimitato.** Il ragionamento
  asincrono è sequenziale (happens-before + scheduling ben fondato); la
  preemption arbitraria non è un obiettivo di verifica di prima classe. Usa
  `@lock_level(level: N)` e `@lock_order` per verificare l'ordine di
  acquisizione dei lock per l'assenza di deadlock.
- **Sostituisce i test.** Le prove coprono la macchina astratta; i test coprono
  quella concreta (precisione dei float, peculiarità del sistema operativo, casi
  limite dell'ABI). Eseguili entrambi.
- **Sostituisce la revisione.** Un assioma `@framework` è affidabile quanto la
  sua citazione. Se la citazione è errata, la prova è vacua. Gli assiomi di
  framework devono essere revisionati dal manutentore.

---

## 10. Sequenza di lettura {#10-reading-sequence}

Se sei nuovo alla verifica in Verum e desideri il quadro completo, leggi le
sottosezioni in quest'ordine:

1. [Contratti](./contracts.md) — il linguaggio di annotazione.
2. [Riflessione dei raffinamenti](./refinement-reflection.md) — come i tipi di
   raffinamento si estendono con logica definita dall'utente.
3. [Codifica degli ADT](./adt-encoding.md) — come vengono assiomatizzati i tipi
   somma.
4. [Instradamento SMT](./smt-routing.md) — come gli obblighi raggiungono un
   risolutore.
5. [Ottimizzazione del risolutore](./solver-tuning.md) — ogni manopola di
   configurazione esposta dal sottosistema del risolutore, con ricette pronte
   per i flussi di lavoro comuni (sensibili alla latenza, CI, debugging,
   ricerca).
6. [Prove](./proofs.md) — il DSL delle tattiche.
7. [DSL delle tattiche](./tactic-dsl.md) — scrivere tattiche personalizzate.
8. [Kernel fidato](./trusted-kernel.md) — il nucleo LCF.
9. [Controesempi](./counterexamples.md) — cosa restituisce il risolutore quando
   la prova fallisce.
10. [Esportazione delle prove](./proof-export.md) — formato dell'involucro,
    importazione tra strumenti.
11. [Cubico & HoTT](./cubical-hott.md) — ragionamento equazionale oltre SMT.
12. [Assiomi di framework](./framework-axioms.md) — fiducia stratificata.
13. [Verifica graduale](./gradual-verification.md) — lo spettro delle
    strategie (riferimento completo).
14. [Flusso di lavoro CLI](./cli-workflow.md) — uso completo dei comandi.
15. [Corpus di prove](./proof-corpora.md) — come i corpus di prove su larga
    scala vengono strutturati in Verum.
16. [Audit di onestà delle prove](./proof-honesty.md) — classificazione dei
    corpi di prova, diagnostica sorgente e output JSON di
    `verum audit --proof-honesty`.
17. [Audit di coerenza delle coordinate + solidità dei framework](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (gate del supremo delle coordinate
    citate) e `verum audit --framework-soundness` (classificatore K-FwAx lato
    corpus), a ponte tra i controlli di solidità a tempo di kernel e a tempo di
    audit.
18. [Coerenza operativa](./coherence.md) —
    `core/verify/coherence.vr`: protocollo portante `CoherenceCert`, somma a
    3 vie `CoherenceVerdict`, istanza concreta `IdentityCoherenceCert` e i
    gradini `VerifyStrategy` `coherent_static` / `coherent_runtime` / `coherent`
    (ν = ω·2+3 / ω·2+4 / ω·2+5).

Se hai solo dieci minuti, leggi
[Verifica graduale](./gradual-verification.md) e
[Kernel fidato](./trusted-kernel.md). Insieme coprono l'80% del progetto.

---

## 11. La disciplina multi-kernel {#11-the-multi-kernel-discipline}

Verum confronta la verifica diretta dei termini di prova con un'implementazione
di Normalisation-by-Evaluation. Entrambe consumano lo stesso linguaggio dei
certificati e condividono sintassi e rappresentazioni dei livelli di universo. Un
terzo slot nel registro, `KernelV0Kernel`, invoca il verificatore diretto prima
di controllare la policy del manifest di bootstrap; non è un terzo algoritmo
indipendente di verifica dei termini.

L'audit differenziale in-process, l'audit per mutazione e l'audit del
verificatore di riferimento in Lean esercitano modalità di guasto complementari.
I controlli positivi stabiliscono i casi supportati; i controlli di rifiuto e
una controfigura always-accept verificano che i fallimenti siano osservabili. La
concordanza su questi input è evidenza di regressione, non una prova generale di
solidità né una rivendicazione di tecnologia unica.

Vedi [verifica differenziale](./two-kernel-architecture.md) per i meccanismi e
[il profilo Noesis](./knowledge-systems.md) per come registrare separatamente i
loro risultati.

---

## 12. Oltre il kernel — strati di meta-solidità {#12-beyond-the-kernel-meta-soundness-layers}

Moduli aggiuntivi descrivono riflessione, dipendenze tra teorie, logica di
separazione e obblighi di preservazione del compilatore. Il loro contributo deve
essere letto al livello che implementano:

- **Gli inventari di riflessione e fondazione** registrano i requisiti
  metateorici dichiarati. Un innalzamento di universo o un controllo di
  inclusione insiemistica sulle etichette dei requisiti non è una prova di
  coerenza della teoria stessa.
- **Il ragionamento di separazione** dispone di asserzioni esplicite sull'heap e
  classificazioni di fedeltà del ponte. La preservazione attraverso il ponte
  selezionato fa parte della pretesa, non un'implicazione del suo nome.
- **L'attestazione della generazione di codice** registra gli invarianti di
  simulazione proposti e lo stato delle relative evidenze. Un teorema citato sui
  compilatori non verifica automaticamente i passi di abbassamento di Verum.
- **Il corpus `kernel_v0`** descrive giudizi e manifest di bootstrap. Il
  wrapper Rust del registro verifica tali dichiarazioni; non esegue un
  verificatore Verum auto-ospitato.

Queste superfici sostengono un obiettivo ambizioso: dipendenze ispezionabili dai
fondamenti fino ai programmi e al comportamento operativo. Ogni meccanismo
aggiunto richiede un proprio contratto eseguibile e una propria evidenza prima
che i risultati a valle possano farvi affidamento.

---

## 13. Il catalogo completo dei gate di audit {#13-the-full-audit-gate-catalog}

Ogni affermazione di verifica è ispezionabile meccanicamente. `verum audit`
espone **51 gate di audit individuali** su otto fasce di ispezione più
l'aggregatore `--bundle` (52 flag di gate in totale), insieme a sette
modificatori di output e selezione specifici del comando: `--backend`,
`--details`, `--direct-only`, `--docker` (modificatore del backend container
per `--cross-format-roundtrip`), `--format`, `--no-coord` (salta l'audit coord
per singolo teorema attivo per impostazione predefinita durante un `verum audit`
semplice) e `--strict`.

**Fascia solidità del kernel** (12 gate): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Fascia ATS-V** (6 gate): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Fascia framework + citazioni** (10 gate): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Fascia igiene + coerenza** (7 gate): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Fascia cross-format + esportazione** (3 gate): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Fascia meccanizzazione + copertura** (6 gate): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Fascia strumenti** (2 gate): `--proof-term-library` ·
`--signatures`.

**Fascia stdlib precompilata + registro** (5 gate):
`--stdlib-layers` (classificazione a strati sull'archivio incorporato) ·
`--proof-archive` (decodifica la tabella `theorems` dell'archivio e ne
risolve nuovamente ciascuna voce) · `--cross-format-roundtrip` (roundtrip per
teorema su ogni `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (istantanea per regola di proved/admitted) ·
`--attribute-registry` (esporta ogni attributo noto al compilatore, con
destinazioni e arità).

**Aggregatore**: `--bundle` esegue i gate di audit configurati e pubblica le
ricevute di esecuzione correnti in `target/audit-reports/bundle.json`, con un
nuovo ID di esecuzione e l'hash dell'eseguibile. `checks_passed` registra lo
stato dell'esecuzione; `l4_load_bearing` è falso. Il bundle non carica i
precedenti report per singolo gate come evidenza e non certifica ogni teorema o
livello di verifica. Usa il [replay nativo delle prove](../tooling/native-proof-replay.md)
per l'ammissione dei certificati riferita all'esecuzione esatta.

Vedi [Gate di solidità](./soundness-gates.md) per la formalizzazione a livello
di predicato e
[ATS-V → protocollo di audit](../architecture-types/audit-protocol.md)
per il dettaglio fascia per fascia e gli schemi JSON.

---

## Inventario delle funzionalità {#feature-inventory}

Riepilogo dei componenti di verifica in questa sezione:

**Nucleo di verifica**

- **Instradamento a due livelli** — `VerificationLevel` × `VerifyStrategy`
  con tabella delle policy verificata meccanicamente (`evaluate_attempt`).
  Tredici strategie nella scala graduale.
- **Tipi di raffinamento + riflessione** — predicati utente puri sollevati ad
  assiomi del risolutore, incluse proiezioni su campi di record e metodi di
  protocollo.
- **Codifica degli ADT** — tipi di dati SMT nativi per variante con riutilizzo
  dei sort in cache.
- **Primitive cubiche / HoTT** — `PathTy`, `HComp`, `Transp`, `Glue` come
  regole di prima classe del kernel con validazione dei sottotermini.
- **DSL delle tattiche** — combinatori in forma di blocco, metaprogrammazione
  Quote/Unquote/GoalIntro, registro dei pacchetti di tattiche a livello di cog
  (oscuramento Project &gt; ImportedCog &gt; Stdlib) e moduli di tattiche della
  libreria standard.
- **Ciclo di vita dei controesempi** — estrazione → minimizzazione sintattica
  (pura, sempre attiva) → minimizzazione semantica (delta-debugging,
  Thorough/Certified) → suggerimenti di correzione.
- **Diagnostica dei trigger** — validazione strutturale W502 / W503 / W504 di
  ogni trigger dei quantificatori.

**Confine di fiducia**

- **Verificatore minimale dei certificati** — termini chiusi di tipi
  Π/Σ/identità; la sua autorità è separata dai meccanismi `CoreTerm` più ampi.
- **Confronto NbE** — un algoritmo alternativo con sintassi condivisa e helper
  per i livelli di universo.
- **Involucri dei certificati SMT** — `replay_smt_cert` valida lo schema
  dell'involucro, il backend, il tag della regola e l'hash dell'obbligo prima
  di restituire `Err(KernelError.UnsupportedSmtCertificate)`; le tracce del
  risolutore non vengono rieseguite né ritenute fidate come derivazioni di
  prova del kernel.
- **Inventari di fondazione e riflessione** — requisiti dichiarati e controlli
  di policy, distinti dalle prove di coerenza.
- **Logica di separazione e attestazione del compilatore** — obblighi espliciti
  di ponte e preservazione con il rispettivo stato di evidenza individuale.
- **Corpus di bootstrap `kernel_v0`** — descrizioni delle regole lato Verum e
  un wrapper basato su manifest attorno al verificatore diretto.

**Output**

- **Esportazione (`verum export`)** — supporta `typed-ir` (AST tipizzato
  con versione per singolo file) e `owl2-fs` (ontologia OWL 2); rifiuta i
  formati di assistenti alla dimostrazione esterni (`lean`, `coq`, `agda`,
  `dedukti`, `metamath`) con codice d'uscita `106` prima di scrivere qualsiasi
  output; vedi [Esportazione delle prove](./proof-export.md).
- **Estrazione di programmi** — sollevamento di Curry-Howard di prove
  costruttive in codice eseguibile (Verum / OCaml / Lean / Coq) tramite
  `@extract` / `@extract_witness` / `@extract_contract` oltre alla direttiva
  `realize="<fn>"` per i wrapper di binding nativi.

**Osservabilità**

- **Profilazione a livello di obbligo** — scomposizione `--profile-obligation`
  con tempi per singolo obbligo.
- **Canali laterali diagnostici del risolutore** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` collegati attraverso ogni adattatore di
  risolutore.
- **Stdlib `core.verify`** — superficie rivolta all'utente che rispecchia i
  tipi `VerificationLevel` / `ProofAttempt` / `VerificationOutcome` /
  `CoherenceCert` / involucro del certificato del compilatore.
- **Involucro `SmtCertificate` (schema v1)** — gate `schema_version`,
  `verum_version` + `created_at` + `metadata` in formato libero, validazione
  meccanica dello schema prima del rifiuto con `UnsupportedSmtCertificate` al
  replay.
- **Catalogo dei gate di audit** — 51 gate di ispezione individuali su otto
  fasce più l'aggregatore `--bundle` che registra ricevute di esecuzione per
  singola corsa (`l4_load_bearing: false`) e sette modificatori specifici del
  comando.

## Vedi anche {#see-also}

- [Architettura → kernel fidato](../architecture/trusted-kernel.md)
  (prospettiva hardware/ABI sullo stesso kernel)
- [Architettura → integrazione SMT](../architecture/smt-integration.md)
  (punti di integrazione per la sostituzione dei backend)
- [Linguaggio → tipi di raffinamento](../language/refinement-types.md)
  (sintassi superficiale)
- [Strumenti → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
