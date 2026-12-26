---
sidebar_position: 1
title: Contribuire
description: Come proporre modifiche, aprire issue e inviare pull request.
locale: "it"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/it/docs/community/contributing"
---

# Contribuire a Verum {#contributing-to-verum}

Grazie per voler dare una mano. Il progetto Verum cresce grazie a
contributi di ogni dimensione: correzioni alla documentazione, segnalazioni
di bug, test di conformità, implementazioni del compilatore e della
libreria standard e prototipi di ricerca.

## Da dove iniziare {#where-to-start}

### Stai usando Verum e hai trovato un bug {#using-verum-and-found-a-bug}

Apri una issue sul repository del progetto includendo:

- L'output di `verum --version`.
- Un esempio minimo riproducibile (possibilmente sotto le 20 righe).
- Il comportamento atteso rispetto a quello osservato.
- Comando di compilazione, sistema operativo e architettura CPU.

**Se il compilatore stesso è andato in crash (panic o `segmentation fault`),**
la toolchain ha già salvato un report strutturato in
`~/.verum/crashes/`. Allegalo usando:

```bash
verum diagnose bundle --scrub-paths     # tar.gz sicuro da condividere
# oppure, se la CLI `gh` è configurata:
verum diagnose submit --dry-run         # anteprima, poi rimuovi --dry-run
```

Il report contiene la fase in cui si trovava il compilatore, un backtrace,
il comando esatto e un ambiente filtrato (le variabili d'ambiente che
sembrano segreti vengono oscurate automaticamente; `--scrub-paths`
sostituisce inoltre `$HOME` con `~` e il nome utente con `<user>`). Consulta
**[Strumenti → Diagnostica dei crash](/it/docs/tooling/diagnostics)** per
il flusso completo.

### Vuoi proporre una funzionalità {#want-to-suggest-a-feature}

Piccole aggiunte: apri una issue descrivendo il caso d'uso.

Per qualsiasi modifica che riguardi la superficie del linguaggio, il
sistema dei tipi, il modello di verifica o l'ABI della libreria standard:
**proponi prima una RFC** come issue di progettazione o pull request che
descriva motivazione, impatto sulla grammatica, regole del sistema dei tipi
e alternative.

Le RFC seguono un **periodo di commento di due settimane** prima del merge.
Proposte più ampie (modifiche al sistema dei tipi o al modello di verifica)
possono richiedere più tempo.

### Vuoi implementare qualcosa {#want-to-implement-something}

1. **Controlla l'[issue tracker](https://github.com/verum-lang/verum/issues)** per verificare le attività in corso e discutere le priorità con i maintainer.
2. **Assegnati la issue** prima di iniziare, per evitare lavoro duplicato.
3. **Apri presto una PR in bozza** — aggiungi «WIP» nel titolo, effettua
   il push del lavoro iniziale e raccogli feedback prima di rifinirlo.
4. **Test e documentazione** sono obbligatori per qualsiasi modifica non banale.

## Configurazione dell'ambiente di sviluppo {#development-setup}

Prerequisiti:

- **Toolchain Rust**: fissata da `rust-toolchain.toml` (Rust edition 2024; `rustup` installa automaticamente il canale nightly fissato quando esegui `cargo`).
- **LLVM 23.1.8**: compilato localmente in `llvm/install/` tramite `./llvm/build.sh` (`verum_llvm_sys` e `verum_codegen` si collegano a questa installazione).
- La build predefinita compila Z3 5.5.0 da `vendor/z3`. Il backend opzionale cvc5 utilizza cvc5 1.5.0.
- **Sistema operativo host**: macOS o Linux nativamente; Windows è supportato tramite MSVC o WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Opzionale: se lavori sul backend cvc5, inizializza anche il suo sottomodulo:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # compila LLVM 23.1.8 locale in llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Per mantenere i sorgenti LLVM, i file di build e l'installazione al di
fuori del repository, imposta `VERUM_LLVM_BUILD_ROOT` su una directory
assoluta prima di avviare la compilazione. Usa una directory nuova quando
cambi la versione dell'SDK.

### Lavorare sul compilatore {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

I crate principali includono `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`
e `verum_workbench`.

Consulta [Architettura → Mappa dei crate](/it/docs/architecture/crate-map)
per la mappa completa del workspace e le responsabilità di ciascun crate.

### Lavorare sulla libreria standard e sulla suite di conformità {#working-on-the-stdlib-and-conformance-suite}

I sorgenti della libreria standard si trovano in `core/` e le relative
suite di conformità in `core-tests/` e `vcs/specs/`:

```bash
# Valida i contratti della libreria standard core/ dalla suite di test del compilatore
cargo test -p verum_compiler --test core_stdlib_validation_test

# Esegui la Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Lavorare sul sito della documentazione {#working-on-the-docs-site}

La documentazione pubblica risiede nel repository separato `website`,
compilato con **Omnitron Lumen** e **Prism** usando Node 24 e `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # server di sviluppo Lumen con ricaricamento live
pnpm check           # controlli Lumen su corpus, traduzioni e conformità
pnpm build           # build di produzione completa e verificata
```

Consulta il file `README.md` del repository `website` per la configurazione
del registry e i gate di verifica per il rilascio.

## Standard del codice {#code-standards}

### Rust (codice del compilatore) {#rust-compiler-code}

- **Formattazione**: `cargo fmt --all` prima del commit.
- **Warning e lint**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  e `cargo clippy --workspace --all-targets` devono risultare puliti.
- **Test**: inserisci i test in `tests/` (non in blocchi `#[cfg(test)]` inline).
  Ogni nuova `pub fn` richiede un commento rustdoc.
- **Tipi semantici**: usa `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  ai confini esposti a Verum anziché le collezioni standard di Rust.
- **Attraversamento limitato**: non usare librerie che estendono lo stack né
  aumentare la dimensione dello stack dei thread per aggirare la ricorsione
  profonda; utilizza code di lavoro esplicite limitate e operazioni
  strutturalmente limitate.
- **Intrinseci VBC**: implementa le primitive del linguaggio e della
  libreria standard come intrinseci VBC abbassati direttamente nell'interprete
  e nel backend nativo, mai tramite shim C/C++ scritti nel progetto.
- **Politica sui panic**: i crate di libreria **non devono** andare in panic
  su input utente (propaga `Result`). I crate binari (`verum_cli`) possono
  segnalare errori di sistema irrecuperabili con un messaggio chiaro.
- **Codice unsafe**: ogni blocco `unsafe` deve avere un commento `// SAFETY:`
  che giustifichi l'invariante.

### Verum (libreria standard + test) {#verum-stdlib-tests}

- **Grammatica**: attieniti rigorosamente a `grammar/verum.ebnf` (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  senza alcuna sintassi di macro con `!` in stile Rust).
- **`verum fmt`** prima del commit.
- **`verum lint --deny-warnings`** deve avere successo.
- **Tipi di raffinamento** ovunque l'invariante sia strutturale.
- **Annotazioni di verifica**: i profili di progetto usano per impostazione
  predefinita `runtime` (`application` e `systems`) oppure `formal` /
  `certified` (`research`), e `[verify].default_strategy` ha valore
  predefinito `"formal"`; annota esplicitamente le funzioni critiche per
  la sicurezza della libreria standard con `@verify(formal)` (o superiore).

### Messaggi di commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Tipi: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Esempio:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Flusso delle pull request {#pull-request-flow}

1. Esegui il fork del repository.
2. Crea un branch: `feat/short-description` oppure `fix/short-description`.
3. Effettua presto il push, contrassegnandolo come draft.
4. Affronta il feedback della revisione con commit aggiuntivi; permetti ai
   revisori di seguire la progressione.
5. Mantieni i messaggi di commit chiari e autonomi per la cronologia a
   lungo termine del repository.

**Non** eseguire force-push sui branch delle PR durante la revisione: fa
perdere il contesto della discussione.

### Lista di controllo per la revisione {#review-checklist}

Prima di richiedere la revisione:

- [ ] `cargo fmt --all -- --check` pulito.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` pulito.
- [ ] `cargo clippy --workspace --all-targets` pulito.
- [ ] `cargo test --workspace --lib --bins` superato.
- [ ] `cd vcs && make test-l0 test-l1` superato per modifiche al linguaggio o alla libreria standard.
- [ ] I messaggi di commit rispettano il formato.
- [ ] I nuovi comportamenti sono coperti da test.
- [ ] Le modifiche alle API pubbliche sono documentate (rustdoc e documentazione del sito).

## Licenza {#licensing}

Verum è open source (consulta il file `LICENSE` del repository e il
`Cargo.toml` del workspace per i termini delle licenze MIT / Apache-2.0).
Inviando una PR certifichi la conformità al Developer Certificate of Origin
e accetti di concedere in licenza il tuo contributo secondo la licenza del
progetto.

## Comunicazione {#communication}

- **GitHub**: issue, pull request e Discussions per domande aperte.
- **Zulip**: `verum-lang.zulipchat.com` per discussioni tecniche quotidiane e ricevimenti aperti.
- **Sicurezza**: segnala le vulnerabilità in privato a `security@verum-lang.org` invece di aprire una issue pubblica.

## Retrocompatibilità {#backwards-compatibility}

### Prima della versione 1.0 {#before-1-0}

Verum è in fase pre-1.0. **Possono verificarsi modifiche incompatibili.**
Cerchiamo di ridurle al minimo e di annunciarle nelle note di rilascio; non
è possibile fare affidamento sul semver durante il periodo pre-1.0.

### Dopo la versione 1.0 {#after-1-0}

Semver stabile. `1.x` non romperà i contratti API di `1.x-1` senza un
percorso di deprecazione di almeno una release minore.

## Processo decisionale del team centrale {#core-team-decision-process}

- **Consenso tacito** per le modifiche non controverse. Lascia aperta la PR
  per 48 ore; in assenza di obiezioni → merge.
- **Voto a maggioranza** tra i maintainer centrali per le modifiche all'ABI
  del linguaggio o della libreria standard.
- **Approvazione RFC** obbligatoria per tutto ciò che modifica la grammatica,
  il sistema dei tipi, il modello di verifica o l'insieme di opcode VBC.

## Aspettative {#expectations}

- **Rispondi alle revisioni**: entro una settimana se la modifica è in fase
  di revisione attiva.
- **Segui le issue che apri**: chiudi tempestivamente le issue una volta
  risolte; aggiorna lo stato se sei passato ad altro.
- **Accogli i nuovi arrivati**: ogni ingegnere Verum ha iniziato come
  contributore alla prima esperienza.

## Riconoscimenti {#recognition}

I contributi sono registrati nella cronologia dei commit e nelle note di
rilascio. I contributi più rilevanti — in particolare l'impegno
continuativo sui moduli della libreria standard o sull'infrastruttura di
verifica — vengono riconosciuti nei post di rilascio sul blog.

## Correlati {#related}

- **[Codice di condotta](/it/docs/community/code-of-conduct)** — gli standard
  a cui ci atteniamo reciprocamente.
- **[Architettura → Mappa dei crate](/it/docs/architecture/crate-map)** —
  il ruolo di ciascun crate.
