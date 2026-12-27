---
sidebar_position: 21
title: Registro locale dei manifesti cog
description: "Documentazione di Verum: Registro locale dei manifesti cog."
locale: "it"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/it/docs/tooling/cog-registry"
---

# Registro locale dei manifesti cog {#local-cog-manifest-registry}

`verum cog-registry` archivia e ricerca manifesti JSON per contenuti di matematica
verificata in directory locali. Ciascun manifesto descrive un cog, le sue
dipendenze dichiarate, un involucro di riproducibilità, le attestazioni e i tag
di scoperta.

Per pubblicare pacchetti sorgente su un registro di rete e gestire le
dipendenze del progetto, utilizza i [comandi per i pacchetti cog](/it/docs/tooling/cog-packages).
Il catalogo locale dei manifesti dispone di un proprio formato JSON e di una
propria archiviazione. Non carica archivi di sorgenti, non installa dipendenze e
non verifica una chiusura delle dipendenze.

## Avvio rapido {#quick-start}

Confronta le versioni cog pubblicate usando l'ordinamento di
`core.base.semver.SemVer` per verificare la compatibilità negli aggiornamenti
minori:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Cosa verificano i comandi {#what-the-commands-verify}

`publish` e `verify` controllano che l'hash di catena registrato nell'involucro
possa essere ricalcolato a partire dalle tre stringhe hash dei suoi componenti.
Non ricalcolano tali hash dei componenti dai file sorgente, dagli ambienti di
build o dagli artefatti compilati. Un involucro coerente stabilisce quindi una
relazione interna tra valori memorizzati, senza dimostrare la riproducibilità o
la correttezza matematica.

Le attestazioni vengono memorizzate come metadati forniti. La CLI può segnalare
o filtrare per tipo di attestazione, ma non autentica i firmatari, non verifica
le firme Ed25519, non esegue la verifica delle prove né effettua il replay dei
certificati. Un manifesto privo di attestazioni può superare sia `publish` sia
`verify`.

## Comandi e archiviazione {#commands-and-storage}

Tutti i sottocomandi accettano `--output plain|json|markdown`; il valore
predefinito è `plain`. Quella che segue è la sintassi dei comandi, con gli
argomenti opzionali tra parentesi quadre:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` seleziona una directory del filesystem. Senza questa opzione, la CLI
cerca nella directory corrente e nei suoi antenati `Verum.toml`, accettando il
file legacy `verum.toml`, e utilizza `<project>/target/.verum_cache/cog-registry`.
Al di fuori di un progetto, occorre fornire una root esplicita. L'apertura di una
root crea la directory se non esiste, anche per i comandi `lookup` e `mirror`.

`--registry-id` ha valore predefinito `local`. Etichetta il registro locale; non
seleziona un servizio di rete, non autentica un editore né modifica il percorso
di archiviazione. I manifesti sono memorizzati in
`<root>/<sanitized-name>/<version>.json`, dove i caratteri diversi da alfanumerici
ASCII, `.`, `-` e `_` vengono sostituiti con `_`.

`--version` accetta `major.minor.patch` con un suffisso opzionale `-prerelease`
non vuoto. I tre componenti numerici devono rientrare in interi senza segno a
32 bit. Questi comandi accettano una versione esatta, non un intervallo di
versioni di dipendenza.

### `publish` {#publish}

Legge un file JSON `CogManifest` e lo memorizza sotto la root selezionata:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Il comando rifiuta un involucro incoerente. Se viene trovato un manifesto
esistente allo stesso percorso di archiviazione, un hash di catena diverso
produce `VersionConflict` e un'uscita diversa da zero. Lo stesso hash di catena
viene accettato come no-op: lascia invariato il manifesto memorizzato, inclusi
descrizione, tag e attestazioni.

Questo confronto riguarda l'hash dell'involucro registrato. Non confronta
archivi di sorgenti né calcola l'hash dell'intero manifesto, e i file JSON
rimangono normali file modificabili su disco. `publish` non risolve né valida le
dipendenze dichiarate.

### `lookup` {#lookup}

Legge il manifesto corrispondente a un nome e a una versione esatti:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Una voce mancante, un file illeggibile o un JSON non valido produce un'uscita
diversa da zero. Un output JSON riuscito è un risultato di ricerca con
`"kind": "Found"` e un `"manifest"` annidato, anziché un manifesto nudo adatto a
`publish --manifest`. `lookup` non richiede un involucro valido né controlla che
il nome e la versione memorizzati corrispondano al percorso richiesto.

### `search` {#search}

Combina qualsiasi filtro opzionale. Ogni filtro fornito deve corrispondere:

| Opzione | Corrispondenza |
|---|---|
| `--name` | Sottostringa sensibile alle maiuscole/minuscole del nome del manifesto |
| `--paper-doi` | Voce esatta in `tags.paper_doi` |
| `--framework` | Voce esatta in `tags.framework_lineage` |
| `--theorem` | Voce esatta in `tags.theorem_catalogue` |
| `--require-attestation` | Presenza del tipo di attestazione specificato |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Senza filtri, `search` elenca i manifesti che riesce a leggere. Le voci
illeggibili o malformate vengono saltate. `search` è un'operazione di scoperta:
una corrispondenza non stabilisce la validità dell'involucro né la veridicità di
un'attestazione.

### `verify` {#verify}

Ricalcola l'hash di catena e segnala quali tipi di attestazione sono presenti:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Il comando fallisce se `lookup` fallisce o se l'involucro è incoerente. La
mancanza di attestazioni non lo fa fallire. I valori JSON `attestations` sono
booleani di presenza, non risultati di verifica della firma o di controllo delle
prove.

### `consensus` {#consensus}

Confronta gli hash di catena registrati tra root di directory locali. Fornisci
almeno un `--mirror`; ciascuno è un percorso del filesystem, non un URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

La CLI utilizza la policy predefinita della libreria, che confronta soltanto i
manifesti restituiti come `Found`. Il risultato presenta questi confini:

| Risultati di lookup sui mirror | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Tutti i manifesti trovati portano lo stesso hash di catena | `true` | Quell'hash |
| I manifesti trovati portano hash di catena diversi | `false` | `null` |
| Nessun manifesto trovato | `true` | `null` |

`NotFound` e gli errori di lookup sui singoli mirror non interrompono l'accordo
tra i manifesti trovati. Una root che non può essere aperta fa fallire il comando
prima del confronto. Il comando restituisce un'uscita diversa da zero quando
`consensus` è `false`, ma anche un lookup in cui mancano tutti gli elementi può
terminare con successo. Ispeziona `per_mirror` e richiedi i risultati `Found`
attesi prima di considerare l'output come prova di disponibilità.

Il confronto non verifica la validità dell'involucro, l'identità di nome/versione
memorizzata, le firme o un numero minimo di mirror riusciti. Hash corrispondenti
da soli non dimostrano che ogni mirror disponga del pacchetto o che il suo
contenuto sia fidato. Non esistono flag CLI per un quorum o per chiavi di
editori fidati.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Crea un esempio in memoria e stampa il risultato del suo lookup. Nulla viene
scritto in una root locale del registro. L'esempio usa contenuti sintetici e
dati di attestazione segnaposto; è una dimostrazione dei metadati. Come per
`lookup`, il JSON racchiude il manifesto all'interno di un risultato `Found`.

## Involucro di riproducibilità {#reproducibility-envelope}

Il produttore fornisce i byte rappresentati da `input_hash`, `build_env_hash` e
`output_hash`. Questi campi sono pensati per descrivere rispettivamente gli
input, l'ambiente di build e gli output. L'helper della libreria
`CogReproEnvelope::compute` calcola l'hash di ciascuna sequenza di byte fornita
con BLAKE3 e codifica il risultato in esadecimale minuscolo. Non individua file
né assembla un record della toolchain.

L'hash di catena viene calcolato sulle stringhe dei componenti UTF-8 con
separatori di nuova riga e senza nuova riga finale:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

Il controllo dell'involucro della CLI applica questa formula alle stringhe
presenti nel manifesto. Non valida separatamente il loro formato esadecimale né
ricalcola i rispettivi byte sottostanti. Gli altri campi del manifesto, comprese
le dipendenze e le attestazioni, non sono direttamente inclusi in questa formula.

## JSON del manifesto {#manifest-json}

Questa è la struttura del manifesto, con segnaposto illustrativi per hash e
firme. Sostituiscili con valori prodotti per i tuoi contenuti prima di usare il
file con `publish`.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

I timestamp sono secondi Unix forniti nel manifesto. I vincoli delle dipendenze
sono stringhe memorizzate; nessun comando di questa famiglia li risolve,
attraversa le dipendenze o controlla una chiusura delle dipendenze.

### Tipi di attestazione {#attestation-kinds}

I nomi di tipo accettati descrivono l'evidenza dichiarata dall'editore:

| Tipo | Categoria di evidenza dichiarata |
|---|---|
| `verified_ci` | Verifica in CI |
| `honesty` | Audit sull'onestà delle prove |
| `coord` | Coerenza delle annotazioni di verifica/framework |
| `cross_format` | Verifiche di validazione o esportazione cross-format |
| `framework_soundness` | Audit di solidità del framework |

Il tipo, l'etichetta del firmatario, la firma e il timestamp sono valori
memorizzati. La pubblicazione di uno di questi record non esegue l'audit
nominato. Il filtro di ricerca `--require-attestation` controlla soltanto il
tipo.

Per i chiamanti che integrano la libreria Rust, `sign_attestation` e
`verify_attestation` forniscono operazioni Ed25519 con chiavi fornite
esplicitamente. `MultiMirrorClient::lookup_with_consensus_policy` accetta inoltre
requisiti espliciti di quorum, identità e chiave di attestazione. Queste sono
API di libreria separate; i comandi CLI precedenti non abilitano tali controlli.

## Strumenti correlati e implementazione {#related-tools-and-implementation}

- [Pacchetti cog](/it/docs/tooling/cog-packages) descrive i comandi per i
  pacchetti sorgente e le dipendenze del progetto.
- [Ispezione dei certificati SMT](/it/docs/tooling/cert-replay) documenta
  strumenti separati di ispezione dei certificati; il catalogo locale dei
  manifesti non li invoca.
- Gli [handler della CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  definiscono la validazione dei comandi, l'output e il comportamento in uscita.
- La [libreria del registro](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  definisce `CogManifest`, il calcolo dell'involucro, l'archiviazione locale e
  le policy dei mirror.
