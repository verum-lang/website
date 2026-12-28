---
sidebar_position: 9
title: "Esportazione delle prove"
description: "Formati di esportazione supportati, rifiuto dei target di prova esterni, percorsi di output, sidecar di provenienza e requisiti di ammissione per verum export."
locale: "it"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/it/docs/verification/proof-export"
---

# Esportazione delle prove {#proof-export}

`verum export` (e il suo alias `verum export-proofs`) offre due target di
esportazione abilitati — **IR tipizzato con versione** (`typed-ir`) e
**OWL 2 Functional-Style Syntax** (`owl2-fs`) — mentre **rifiuta** in modo
fail-closed i target di prova esterni (`lean`, `coq`, `dedukti`, `agda` e
`metamath`) prima di cercare o creare qualsiasi file di output.

:::warning{title="I target di prova esterni sono rifiutati prima dell'I/O su file"}
L'esportatore di progetto non preserva ancora l'esatto enunciato sorgente
tipizzato attraverso i renderer verso gli assistenti alla dimostrazione
esterni. Stampare `axiom name : Prop`, `sorry`, `Admitted`, `postulate`
oppure `$= ? $.` non dimostrerebbe l'enunciato sorgente, e una citazione del
sorgente o un sidecar di provenienza non può rimediare a una traduzione
mancante. Richiedere `lean`, `coq`, `dedukti`, `agda` o `metamath` termina
con il codice di uscita `106` (`FeatureNotImplemented`) e lascia intatto
qualsiasi output già esistente selezionato dall'utente.
:::

## Avvio rapido {#quick-start}

Verifica localmente un semplice teorema aritmetico prima di esportarne l'IR di prova tipizzato con `verum export --to typed-ir` (o l'alias `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Sintassi del comando {#command-synopsis}

Sia `verum export` sia `verum export-proofs` passano attraverso la stessa
implementazione in `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flag / Argomento | Obbligatorio | Comportamento |
|---|---|---|
| `--to <FORMAT>` | Sì | Seleziona il formato di destinazione (vedi la tabella dei target sotto). |
| `[FILE]` | Solo per `typed-ir` | Singolo file sorgente `.vr` da sottoporre a type checking ed esportare. Non utilizzato da `owl2-fs`, che percorre il progetto radicato in `Verum.toml`. |
| `-o`, `--output <PATH>` | No | Percorso del file di destinazione. Valore predefinito `<source>.vtir` per `typed-ir` e `certificates/owl2-fs/export.ofn` per `owl2-fs`. Le directory padre vengono create automaticamente. |
| `--with-provenance` | No | Per `owl2-fs`, scrive un sidecar di attribuzione presso `<output>.provenance.json`. Ignorato da `typed-ir`. Non abilita i target di prova esterni rifiutati e non conferisce alcuna autorità di prova. |

## Formati target {#target-formats}

| Target (`--to`) | Alias accettati | Estensione | Stato | Percorso di output predefinito | Comportamento in uscita |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Abilitato | `<source>.vtir` | `0` su esportazione verificata; diverso da zero se il type checking fallisce o `[FILE]` viene omesso |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Abilitato | `certificates/owl2-fs/export.ofn` | `0` su esportazione riuscita; diverso da zero se non viene trovato alcun manifest o se l'I/O su file fallisce |
| `lean` | `lean4` | `.lean` | Rifiutato | Nessuno scritto | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Rifiutato | Nessuno scritto | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Rifiutato | Nessuno scritto | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Rifiutato | Nessuno scritto | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Rifiutato | Nessuno scritto | `106` (`FeatureNotImplemented`) |

Qualsiasi nome di formato non riconosciuto (ad esempio `isabelle`) viene
rifiutato durante il parsing degli argomenti con una diagnostica di
argomento non valido e codice di uscita `1`.

## Esportazione dell'IR tipizzato (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` emette una serializzazione JSON canonica, dotata di versione e
autodescrittiva di un singolo modulo Verum verificato
(`verum_compiler::typed_export`, schema `verum-typed-ir` versione `2.0.0`)
dopo il type checking del front-end e prima dell'abbassamento a bytecode o
codice nativo.

```bash
# Output predefinito: src/main.vtir
verum export --to typed-ir src/main.vr

# Percorso di output esplicito
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Contratto e byte canonici {#contract-and-canonical-bytes}

1. **Verificato prima dell'esportazione.** Il front-end esegue parsing
   completo, registrazione e inferenza dei tipi (`check_only`) prima di
   costruire l'artefatto. Un file con un qualsiasi errore di tipo viene
   rifiutato e non scrive alcun file `.vtir`.
2. **Confine esplicito dello schema.** I tipi wire vengono convertiti
   esplicitamente anziché essere serializzati direttamente dalle strutture
   AST interne.
3. **Determinismo dei byte.** Le mappe usano chiavi ordinate, le
   dichiarazioni sono ordinate per nome, gli elementi annidati preservano
   l'ordine sorgente e l'output è JSON formattato con una newline finale.
   Nessun timestamp, percorso assoluto del filesystem o valore dell'ambiente
   entra nel file.
4. **Espressioni strutturate con ripiego senza perdita.** I contratti
   (`requires`, `ensures`, `decreases`), gli attributi e i corpi vengono
   emessi strutturalmente dove coperti, ripiegando su un nodo esplicito
   `Opaque { source }` reso dal pretty printer canonico per le forme non
   coperte.
5. **Attributi letterali.** Gli attributi vengono preservati con i propri
   nomi e gli argomenti resi dal sorgente in modo che i backend esterni
   possano basarsi su di essi.

Involucro rappresentativo di livello superiore:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Esportazione di ontologie OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` percorre tutti i file `.vr` sotto la directory del manifest di
progetto corrente (saltando le directory nascoste, `target/` e
`node_modules/`), costruisce il `Owl2Graph` canonico condiviso con
`verum audit --owl2-classify` e scrive un documento `.ofn` in W3C OWL 2
Functional-Style Syntax ordinato per ottenere diff deterministici in CI.

```bash
# Output predefinito: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Percorso di output personalizzato più sidecar di provenienza (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Vedi [Integrazione OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
per la mappatura esatta da attributo ad assioma, le regole sugli IRI di base
e il flusso di lavoro di round-trip con `verum import --from owl2-fs`.

### Sidecar di provenienza (`--with-provenance`) {#provenance-sidecar-with-provenance}

Quando `--with-provenance` viene passato con `--to owl2-fs`, Verum scrive
`<output>.provenance.json` accanto al file `.ofn`.
Ciascuna voce registra l'attribuzione della dichiarazione individuata
durante la scansione del progetto:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Il file di accompagnamento comprende gli assiomi, i teoremi, i lemmi e i corollari dichiarati al livello più esterno dei file sorgente individuati. Con `--with-provenance`, un errore durante la scansione o l’analisi sintattica dei file, un marcatore `@framework` malformato in una di queste dichiarazioni o un intervallo ambiguo nel codice sorgente interrompe l’esportazione prima che venga scritto uno dei due file di output.

| Campo del sidecar | Significato |
|---|---|
| `schema_version` | Se almeno una dichiarazione ha più marcatori `@framework`, l’intero file usa la versione `2`. Altrimenti usa la versione `1`. |
| `target_format` | Stringa canonica del target (`"owl2-fs"`). |
| `declaration_count` | Numero di dichiarazioni `axiom`, `theorem`, `lemma` e `corollary` raccolte. |
| `declarations[].name`, `kind`, `source_file` | Identificatore dichiarato, parola chiave della dichiarazione e percorso relativo al manifest. |
| `declarations[].framework_name`, `framework_citation` | I due campi descrivono l’unico marcatore. Se i marcatori sono assenti o più di uno, entrambi valgono `null`. |
| `declarations[].frameworks` | Solo nella versione `2`. Ogni dichiarazione elenca le coppie `{name, citation}` nell’ordine del sorgente, incluse le ripetizioni e i nomi sconosciuti. Senza marcatori la lista è `[]`. |
| `declarations[].discharge_strategy` | Sempre `"statement_only"` — indica metadati di attribuzione senza un termine di prova abbassato. |
| `declarations[].obligation_hash`, `proof_term` | Campi riservati (`null`); la provenienza non certifica né riesegue prove. |

## Rifiuto dei target di prova esterni {#refusal-of-foreign-proof-targets}

L'invocazione di `verum export` o `verum export-proofs` con `lean`, `coq`,
`dedukti`, `agda` o `metamath` fallisce immediatamente prima di esaminare i
file di progetto o modificare il filesystem:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Ripetere il comando non sovrascrive mai un artefatto esistente né lo
sostituisce con uno scaffold ammesso. Eventuali scaffold storici archiviati
altrove rimangono input di migrazione non verificati anziché certificati di
prova.

## Artefatti distinti {#distinct-artifacts}

| Artefatto | Significato |
|---|---|
| Giudizio `verum-native/1` | Enunciato nativo esatto e certificato rieseguito dal controllore portabile |
| Giudizio `verum-native-funext/1` | Replay nativo sotto estensionalità funzionale dipendente selezionata esplicitamente |
| Portatore `verum-source-pi-id/1` | Sorgente effettivo più dichiarazione selezionata, elaborati sotto un profilo logico esplicito |
| Portatore `verum-source-finite/1` | Corpo della funzione finita effettiva e contratti, elaborati in un giudizio nativo su tutti gli input |
| `.vproof` | Certificato chiuso minimo accettato da `verum check-proof` secondo il proprio contratto di input |
| `SmtCertificate` | Busta non fidata del risolutore contenente byte di traccia opachi e un hash dell'obbligo; rifiutata da `replay_smt_cert` con `UnsupportedSmtCertificate` |
| IR tipizzato (`.vtir`) | Rappresentazione canonica del programma verificato (`verum-typed-ir` v`2.0.0`), non una prova di un teorema esterno |
| Output OWL 2 (`.ofn`) | Rappresentazione ontologica emessa dagli attributi `@owl2_*`, non una prova dei contratti sorgente |
| Sidecar di provenienza (`.provenance.json`) | Metadati di attribuzione del sorgente e di `@framework(...)`, non un certificato di teorema |

## Renderer esterni conservati rispetto ai percorsi di ammissione abilitati {#retained-foreign-renderers-vs-enabled-admission-paths}

I renderer esterni interni conservati nella codebase sono componenti
implementativi esercitati dai controlli di regressione sul rendering, non
percorsi abilitati di ammissione delle prove di progetto. Le applicazioni
supportate preservano ogni argomento esplicito, e i renderer rifiutano
proposizioni intermedie, binding con scope o istanziazioni generiche che non
possono tradurre fedelmente anziché omettere tali passi per dimostrare solo
una conclusione finale.

I soli controlli di formattazione non stabiliscono l'accettazione da parte
del controllore di destinazione. Un controllo mirato indipendente in Lean
verifica un'effettiva applicazione resa e rifiuta la stessa applicazione con
un argomento alterato, senza rivendicare la correttezza generale della
traduzione.

Per la verifica delle prove sorgente e native, usa il
[profilo per i sistemi di conoscenza](./knowledge-systems.md) oppure
l'esplicito
[profilo delle funzioni sorgente finite](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condizioni per abilitare un target di prova {#conditions-for-enabling-a-proof-target}

Abilitare un target di prova esterno come esportatore di certificati di
progetto richiede che siano soddisfatte tutte le condizioni seguenti:

1. **Preservazione completa dell'enunciato.** Legami, livelli di universo,
   tipi dipendenti, premesse, definizioni e assiomi ammessi devono tradursi
   fedelmente senza collassare gli enunciati in semplici segnaposto `Prop`.
2. **Termini di prova abitati.** Un termine di prova deve abitare il proprio
   enunciato tradotto; l'enunciato di una proposizione non è la prova di se
   stesso.
3. **Replay sul controllore target.** Il controllore target deve rieseguire
   il termine emesso senza alcuna assunzione non dichiarata o buco ammesso.
4. **Provenienza ed esiti conservati.** Le identità del sorgente, le
   identità del target e gli esiti del controllore devono essere registrati
   accanto al certificato.

La preservazione della prova è più debole della conservatività, della
fedeltà o dell'equivalenza tra fondamenti. Ciascuna proprietà metateorica più
forte richiede una propria dimostrazione; un'etichetta di framework non può
stabilirne alcuna.

## Implementazione e documentazione correlata {#implementation-and-related-documentation}

- Gate di ammissione dell'esportazione di progetto:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Serializzatore di IR tipizzato:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Elaboratore sorgente indipendente:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Flusso di lavoro CLI della verifica](./cli-workflow.md): codici di
  uscita (`101`, `105`, `106`) e contratti dei comandi.
- [Profilo per i sistemi di conoscenza](./knowledge-systems.md): replay
  riproducibile nativo e collegato al sorgente.
- [Integrazione OWL 2](./owl2.md): flusso di esportazione e importazione
  Functional-Style Syntax.
