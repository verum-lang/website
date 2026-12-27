---
sidebar_position: 20
title: Ispezione dei certificati SMT
description: "Documentazione di Verum: ispezione dei certificati SMT — formati, pipeline di replay strutturale, backend, schema JSON e confini di autorità."
locale: "it"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/it/docs/tooling/cert-replay"
---

# `verum cert-replay` — Ispezione dei certificati SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` ispeziona gli involucri dei certificati SMT (`SmtCertificate`),
esegue il verificatore strutturale intrinseco di Verum (`kernel_only`) e raccoglie
i verdetti di replay per ciascun backend attraverso gli slot dei verificatori riconosciuti.

L'adattatore `kernel_only` controlla l'integrità del contenuto (`body_hash` BLAKE3),
l'appartenenza alla teoria SMT-LIB, la scomposizione dei passi specifica del formato e
l'appartenenza dei nomi delle regole nel registro canonico delle regole. Esso **non**
verifica la validità logica di ciascun passo di inferenza dalle sue premesse alla sua
conclusione. Il suo esito positivo è pertanto `StructuralOnly`, mai `Accepted`.

Un certificato può contenere una conclusione falsa abbinata a un hash BLAKE3
calcolato ex novo che corrisponde perfettamente. Allo stesso modo, riconoscere il
nome di una regola come `refl` non stabilisce che i due termini nella conclusione
di quel passo siano uguali. I controlli di integrità e di copertura dei nomi delle regole
sono strumenti diagnostici utili per intercettare output di risolutori corrotti o
malformati, ma nessuno dei due rimuove un risolutore SMT dalla trusted computing base.

Per termini di prova nativi verificati rispetto a enunciati esatti dai checker nativi
fidati di Verum, utilizza [il replay delle prove native](./native-proof-replay.md).

## Avvio rapido {#quick-start}

Modella il verdetto dell'involucro `StructuralOnly` rispetto a `Rejected` restituito da `verum cert-replay` prima di invocare backend di replay esterni:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Modalità di input (`--cert` vs. flag inline) {#input-modes-cert-vs-inline-flags}

Sia `replay` sia `cross-check` accettano un certificato in uno di due modi
mutuamente esclusivi:

- **Input da file (`--cert <FILE>`)**: legge un `SmtCertificate` serializzato in JSON
  da disco e controlla il `body_hash` memorizzato rispetto al digest BLAKE3 di
  `body`. Preferibile per certificati persistenti e rilevamento di manomissioni.
- **Input inline (`--format`, `--theory`, `--conclusion`, `--body`)**:
  costruisce un `SmtCertificate` in memoria e calcola `body_hash`
  automaticamente da `--body`. Tutti i flag `--format`, `--theory`,
  `--conclusion` e `--body` devono essere forniti e non vuoti.

Quando viene passato `--cert`, i flag inline vengono ignorati.

### Opzioni comuni {#common-options}

| Flag | Predefinito | Significato |
| --- | --- | --- |
| `--backend <BACKEND>` | *(obbligatorio su `replay`; opzionale e ripetibile su `cross-check`)* | Slot di backend da invocare. Su `cross-check`, omettere `--backend` esegue tutti gli slot di backend esterni insieme alla baseline sempre attiva `kernel_only`. |
| `--cert <FILE>` | — | Percorso a un file JSON `SmtCertificate` (ad esempio `proof.cert.json`). |
| `--format <FMT>` | `""` | Tag del formato del certificato inline (obbligatorio quando `--cert` è omesso). |
| `--theory <TH>` | `""` | Nome della teoria SMT-LIB inline (obbligatorio quando `--cert` è omesso). |
| `--conclusion <C>` | `""` | Stringa della conclusione in forma di teorema inline (obbligatoria quando `--cert` è omesso). |
| `--body <BODY>` | `""` | Testo grezzo del corpo del certificato inline (obbligatorio quando `--cert` è omesso). |
| `--require-consensus` | `false` | Su `cross-check`, asserisce inoltre che ogni backend diverso da `ToolMissing` abbia restituito `Accepted`. |
| `--output <FMT>` | `plain` | Formato del report: `plain`, `json` o `markdown`. |

## Schema JSON del certificato (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

I file passati a `--cert` vengono deserializzati direttamente in
`verum_verification::cert_replay::SmtCertificate`:

| Campo | Tipo | Obbligatorio | Descrizione |
| --- | --- | --- | --- |
| `format` | string | sì | Identificatore canonico del formato in `snake_case` (vedi `verum cert-replay formats`). |
| `theory` | string | sì | Tag della teoria SMT-LIB dichiarata (validato rispetto alla allowlist `KNOWN_THEORIES` di 20 voci). |
| `conclusion` | string | sì | Conclusione in forma di teorema rivendicata dal certificato (deve essere non vuota). |
| `body` | string | sì | Payload grezzo della traccia di prova specifico del formato (deve essere non vuoto). |
| `body_hash` | string | sì | Digest BLAKE3 esadecimale in minuscolo a 64 caratteri di `body`. Verificato da `kernel_only` per rilevare modifiche successive all'emissione. |
| `source_solver` | string \| `null` | no | Stringa opzionale di provenienza in formato libero che identifica la build del verificatore di origine. |

Esempio di `proof.cert.json` che utilizza il formato indipendente dal backend
`verum_canonical`:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Formati di certificato supportati (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` enumera i **6** formati di certificato
riconosciuti dal scompositore strutturale: quattro formati di traccia
indipendenti dal backend o cross-risolutore più due formati di prova nativi per i
backend SMT primario e secondario.

| Formato / alias | Sintassi della traccia analizzata da `decompose_cert` | Sintassi dei commenti |
| --- | --- | --- |
| `verum_canonical` (alias: `canonical`, `verum`) | Orientato alle righe: `step <id> <rule> [<premise>...] : <conclusion>` | `;` fino a fine riga |
| `alethe` | Forme tra parentesi: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` fino a fine riga |
| `lfsc_pattern` (alias: `lfsc`) | S-espressioni annidate i cui atomi di testa delle liste si risolvono nel registro canonico delle regole | `;` fino a fine riga |
| `open_smt` (alias: `opensmt`, `opensmt2`) | Orientato alle righe: `<id> := <rule> [<premise>...] : <conclusion>` | `;` fino a fine riga |
| `mathsat` (alias: `mathsat5`) | Orientato alle righe: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` fino a fine riga |
| Formato di prova nativo del risolutore primario | Albero S-expression annidato `(rule_name <subproof>* <conclusion>)` attraversato in profondità | `;` fino a fine riga |

Esegui `verum cert-replay formats --output json` per ispezionare gli esatti 6
identificatori di formato registrati nella tua build della toolchain:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

L'inclusione di un formato nell'elenco significa che il scompositore strutturale
può analizzarne la sintassi dei passi e verificarne i nomi delle regole — **non**
implica il replay semantico delle inferenze.

## Backend di replay riconosciuti (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` enumera i **6** slot di backend riconosciuti:

- **`kernel_only`** (alias: `kernel`, `is_intrinsic: true`): la baseline
  intrinseca di ispezione strutturale integrata in Verum. Viene sempre eseguita per
  prima sia su `replay` sia su `cross-check`. Restituisce `StructuralOnly` oppure
  `Rejected` (mai `Accepted`).
- **Slot di adattatori esterni** (`is_intrinsic: false`): `verit`, `open_smt`
  (alias: `opensmt`, `opensmt2`), `mathsat` (alias: `mathsat5`), oltre agli slot
  dei risolutori SMT primario e secondario stampati da
  `verum cert-replay backends`.

:::warning{title="Gli adattatori esterni per il replay delle inferenze non sono implementati"}
La selezione di qualsiasi backend esterno produce `ReplayVerdict::Error` con il
messaggio `certificate inference replay adapter for <backend> is not implemented`.
L'installazione di un eseguibile del risolutore su `PATH` **non** implementa
l'adattatore. I test double (`MockReplayEngine`) esistono soltanto nei test unitari
del crate e non possono essere selezionati tramite CLI.
:::

Esempio di struttura di `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Fasi di ispezione strutturale e diagnostica `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Ogni esecuzione di `replay` e `cross-check` esegue per primo
`KernelOnlyReplayEngine` attraverso sei controlli sequenziali. Il fallimento di
qualsiasi controllo restituisce `ReplayVerdict::Rejected` con un campo `reason`
specifico della fase:

| Fase | Controllo eseguito | `reason` del rifiuto |
| --- | --- | --- |
| 1. Presenza del corpo | `body` è non vuoto | `empty body` |
| 2. Presenza della conclusione | `conclusion` è non vuoto | `empty conclusion` |
| 3. Allowlist della teoria | `theory` è in `KNOWN_THEORIES` (20 logiche SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Integrità BLAKE3 | Il digest esadecimale BLAKE3 ricalcolato di `body` è uguale a `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Scomposizione dei passi | `decompose_cert` analizza `body` per `format` in uno o più record `InferenceStep` | `cert body malformed (line N): <detail>` oppure `cert body decomposed to zero steps` |
| 6. Registro dei nomi delle regole | Il campo `rule` di ogni passo corrisponde a una voce in `KERNEL_RULE_REGISTRY` (proposizionale/risoluzione, De Morgan/ITE/XOR, uguaglianza, modus ponens/assunzioni, quantificatori/binder, aritmetica lineare/non lineare, array, riscritture, definizioni e marcatori di chiusura) | `rules not in canonical kernel-rule registry: <sorted list>` |

Quando tutti e sei i controlli hanno successo, `kernel_only` emette
`StructuralOnly` con `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Esempi pratici {#worked-examples}

### Ispezione strutturale inline (testo semplice) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Il comando stampa il report completo ed esce con stato diverso da zero perché
l'ispezione strutturale da sola non stabilisce l'autorità della prova.

### Report JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Report Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Certificato respinto (regola non registrata) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Report di verifica incrociata (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Autorità del risultato e stato di uscita {#result-authority-and-exit-status}

| Esito | Significato | Stabilisce autorità della prova? |
| --- | --- | --- |
| `StructuralOnly` | Integrità, teoria, sintassi e nomi delle regole ispezionati; validità logica dell'inferenza non controllata. | No |
| `Accepted` | L'adattatore selezionato ha ricontrollato i passi di prova e accettato il certificato (richiede un adattatore inference-replay implementato con un confine di fiducia esplicito). | Dipende dall'adattatore |
| `Rejected` | L'ispezione o il replay ha respinto l'artefatto; esamina `reason` per la fase che ha fallito. | No |
| `ToolMissing` | L'eseguibile di replay esterno richiesto non era disponibile su `PATH`. | No |
| `Error` | L'adattatore di replay non è implementato oppure ha fallito con un errore interno o di trasporto. | No |

### Contratto dei codici di uscita {#exit-code-contract}

- `verum cert-replay formats` e `verum cert-replay backends` escono con `0`
  quando `--output` è valido.
- `verum cert-replay replay` e `verum cert-replay cross-check` stampano sempre
  il proprio report (`plain`, `json` o `markdown`) prima di restituire lo stato.
  Entrambi escono con stato **diverso da zero** ogni volta che manca l'autorità
  della prova — incluso quando `kernel_only` restituisce `StructuralOnly`, quando
  un backend esterno restituisce `Error` o `ToolMissing`, oppure quando
  `cross-check` viene eseguito senza `--require-consensus`. Rimuovere
  `--require-consensus` non trasforma mai l'ispezione strutturale o gli
  adattatori mancanti in un codice di uscita positivo.

La certificazione nativa dei teoremi richiede un enunciato ben formato, un
termine di prova verificato rispetto a esso, assunzioni esplicite e una
elaborazione fedele dal sorgente. La certificazione cross-formato richiede
inoltre una traduzione che preservi l'enunciato e la verifica da parte del
sistema di destinazione. Né il nome di un file di certificato né il superamento
di un'ispezione strutturale assolvono questi obblighi.

## Contratto di validazione {#validation-contract}

| Regola | Errore |
| --- | --- |
| `--output` diverso da `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` sconosciuto | Errore di argomento non valido che elenca i nomi e gli alias di formato riconosciuti |
| `--backend` sconosciuto | Errore di argomento non valido che elenca i nomi di backend riconosciuti |
| `--theory`, `--conclusion` o `--body` inline vuoti | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| File `--cert` illeggibile o JSON non valido | Fallimento I/O oppure `cert file <path> must be valid SmtCertificate JSON: ...` |

## Vedi anche {#see-also}

- **[Replay delle prove native](./native-proof-replay.md)** — giudizi nativi
  verificati dal kernel (`verum-native/1`) e portatori source-proof.
- **[Verifica → esportazione delle prove](../verification/proof-export.md)** —
  tabella di distinzione degli artefatti e confini attuali di esportazione.
- **[Verifica → kernel fidato](../verification/trusted-kernel.md)** —
  il `proof_checker` nativo portabile e la trusted computing base.
- **[Riferimento CLI](./cli.md#smt-certificate-replay)** — riepilogo CLI
  di primo livello.
