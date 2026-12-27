---
sidebar_position: 7
title: "Senza libc — invariante architetturale portante"
description: "Regola di assenza di interlayer C/C++ a livello di sorgente in tutti i livelli, assenza rigorosa di libc per i programmi AOT generati, requisiti di portabilità della CLI host, verifiche residue e verifica degli artefatti."
locale: "it"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/it/docs/architecture/no-libc-architecture"
---

# Architettura senza libc {#no-libc-architecture}

**Stato: si applicano due distinti confini architetturali — una regola di assenza di
interlayer C/C++ a livello di sorgente in tutti i livelli e un rigoroso contratto di assenza di dipendenze
da libc per i programmi AOT generati. La CLI host ha un requisito separato di
compatibilità e impacchettamento per il sistema operativo.**

## Avvio rapido {#quick-start}

Esegui l'elaborazione di byte in puro Verum abbassata direttamente tramite intrinsic VBC senza alcuno shim C/C++ o chiamata a libc:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Confine a livello di sorgente (tutti i livelli) {#source-level-boundary-all-tiers}

Le primitive del linguaggio e della libreria standard sono implementate come **intrinsic VBC**.
Il registro delle intrinsic ne detiene l'identità; l'interprete (Livello 0) esegue
direttamente la rispettiva operazione VBC e il backend nativo (Livello 1) esegue il lowering di tale operazione
VBC direttamente in istruzioni macchina target o LLVM IR.

**Non sono ammessi interlayer C/C++ scritti dal progetto per implementare operazioni di Verum
in alcun livello.** Compilare uno shim C/C++ in un file oggetto o in bitcode LLVM,
incorporarlo in Rust o collegarlo staticamente è ugualmente vietato.
Un eseguibile statico privo di importazioni dinamiche di libc non prova che questo
confine a livello di sorgente sia stato rispettato. I binding lato host del compilatore verso LLVM, LLD e
TableGen, così come le baseline di benchmark indipendenti, costituiscono toolchain host e
infrastruttura di misurazione — non implementazioni di operazioni Verum. Consultare
**[Contratti delle intrinsic, della copia dei valori e dell'ABI](/it/docs/architecture/intrinsic-and-abi-contracts)**
per i contratti di dispatch delle intrinsic VBC, dei riferimenti restituiti e dei buffer di byte FFI.

## Confini binari e di runtime {#binary-and-runtime-boundaries}

I **programmi AOT** generati da Verum (Livello 1), inclusi il runtime emesso,
le librerie e i file oggetto, devono rispettare il confine senza libc indicato di seguito. Su macOS,
l'ABI supportata `libSystem.B.dylib` di Apple costituisce l'eccezione di piattaforma documentata.

La **CLI `verum` e l'interprete VBC** (Livello 0) possono utilizzare libc e altre
librerie di sistema di base. Devono poter essere eseguiti su un'installazione pulita di ciascun
sistema operativo target supportato e documentato, senza richiedere librerie di terze parti
installate separatamente. Ciò significa definire e testare una baseline del sistema operativo,
non dare per scontato che ogni libreria presente sulla macchina di build esista sui sistemi degli
utenti. I percorsi OpenSSL di Homebrew rappresentano un difetto di impacchettamento; l'uso di libc da parte dello
strumento host non costituisce una violazione senza libc per l'AOT.

La compilazione del compilatore stesso richiede inoltre la toolchain host documentata Rust/C++/LLVM.
I prerequisiti di build, le dipendenze di distribuzione della CLI e le dipendenze
dei programmi generati sono tre verifiche separate. Il download di un singolo file
o un `--version` riuscito sull'host di build non dimostra nessuna di esse
per una macchina target pulita.

I gestori dell'interprete e i lowering AOT devono implementare gli stessi contratti del linguaggio
e delle operazioni di piattaforma. Il permesso di usare librerie di sistema di base
nel Livello 0 non autorizza la propagazione di chiamate a libc dell'host nel codice AOT generato.

## 1. Strategia di sostituzione per piattaforma {#1-per-platform-replacement-strategy}

| Target AOT | Confine richiesto per il runtime generato |
|--------|---------------------------|
| Linux | Syscall dirette al kernel: `syscall` su x86_64, `svc #0` su aarch64; nessuna glibc o musl. |
| macOS | ABI supportata `libSystem.B.dylib` di Apple, inclusi i relativi punti di ingresso del sistema operativo e del threading. |
| Windows | `kernel32.dll` + `ntdll.dll`; nessuna MSVC CRT né UCRT. |
| FreeBSD | Syscall dirette al kernel. |
| Embedded | Funzionalità bare-metal; nessun runtime del sistema operativo. |

macOS utilizza l'ABI delle librerie di sistema supportate anziché affidarsi a un'interfaccia
di syscall dirette instabile. Windows utilizza il confine DLL dichiarato.
I framework GPU e le librerie esterne richieste dall'applicazione introducono
dipendenze aggiuntive che devono essere dichiarate e sottoposte ad audit separatamente.
I programmi WASM-WASI utilizzano le importazioni WASI del proprio host; quello è un confine di runtime
separato, non la garanzia di un eseguibile nativo autonomo.

## 2. Perché è importante {#2-why-this-matters}

Il contratto AOT rende espliciti l'accesso al sistema operativo e le dipendenze di runtime. Su Linux,
rispettarlo elimina la dipendenza dalla versione di libc della distribuzione; le funzionalità del kernel
e l'architettura target vincolano comunque la compatibilità. Inoltre rende
ispezionabile l'implementazione del runtime. Né questa
architettura né l'assenza di una libreria collegata dimostrano la sicurezza o le prestazioni
di un programma specifico.

## 3. Cosa esclude questo modello {#3-what-this-rules-out}

Questi sono requisiti per un runtime AOT generato conforme, non una
descrizione di ogni percorso di implementazione attuale né un divieto su libc per la CLI host:

- Le operazioni su file, rete, tempo e processi devono usare il confine del target indicato
  sopra. I wrapper libc di Linux come `open`, `socket`, `clock_gettime` e
  `__errno_location` non devono sostituire le syscall dirette.
- L'allocazione deve usare l'allocatore di Verum e le primitive di mappatura del sistema operativo, anziché
  `malloc`, `calloc`, `realloc` o `free` provenienti da un runtime C.
- Le operazioni su byte e stringhe devono usare implementazioni interne o opportune
  intrinsic LLVM. LLVM può eseguire il lowering di una intrinsic verso una chiamata a libreria, quindi
  l'oggetto finale e il collegamento richiedono comunque un'ispezione.
- La formattazione e il parsing numerico devono usare implementazioni interne anziché
  `printf`, `snprintf`, `strtol` o `strtod` da libc.
- Il threading deve rispettare il confine della piattaforma. Linux non deve dipendere da
  `pthread`; i punti di ingresso pthread di macOS fanno parte del confine libSystem
  ammesso. Windows utilizza le proprie API di sistema.
- La gestione degli errori deve seguire l'ABI del target: per esempio, i risultati delle syscall Linux
  portano valori errno negativi; macOS può usare `__error` di libSystem.

## 4. La disciplina della tripla target {#4-the-target-triple-discipline}

Le decisioni specifiche per piattaforma nel codice generato — numeri di syscall, layout
delle strutture, punti di ingresso per errno e convenzioni di chiamata — devono leggere la
tripla **target**. Le decisioni basate sull'host tramite `#[cfg(target_os = "...")]` non possono sostituire
il target richiesto.

`crates/verum_codegen/src/llvm/target_triple.rs` fornisce i predicati canonici per
Linux / Darwin / Windows e per le architetture. Configurazione di link,
punti di ingresso e librerie target devono concordare con quello stesso target.

## 5. Procedura di verifica {#5-verification-procedure}

Eseguire l'audit dell'esatto file scaricato della CLI e dell'esatto programma generato secondo
**criteri differenti**. Registrarne il target, la configurazione di build e il
checksum. Per esempio:

```bash
# Linux: inspect without executing the binary.
readelf -l ./verum          # program interpreter, if present
readelf -d ./verum          # NEEDED shared libraries, if present
readelf --version-info ./verum
nm -u ./verum               # undefined symbols; also inspect emitted objects

# Repeat for the program produced by verum build.
readelf -l ./program
readelf -d ./program

# macOS: imported libraries and frameworks.
otool -L ./verum
otool -L ./program

# Windows: imported DLLs.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Per un **programma Linux AOT generato**, rifiutare glibc/musl e librerie
di runtime non previste. Una dichiarazione di **ELF completamente statico** richiede inoltre di
verificare che non vi siano interprete di programma né dipendenze da librerie
dinamiche; il collegamento statico da solo non esclude una libc collegata
staticamente. Ispezionare anche i simboli e gli input di link. Per i programmi macOS e
Windows generati, confrontare le importazioni con il confine di piattaforma AOT e con eventuali
librerie di funzionalità richieste esplicitamente.

Per la **CLI host**, confrontare le importazioni e le versioni dei simboli con un'installazione
pulita di un sistema operativo supportato, quindi eseguire i test di compatibilità su quella baseline.
I requisiti sui simboli glibc di Linux sono vincoli di compatibilità, non una violazione
senza libc della CLI. OpenSSL, le librerie runtime C++ e i componenti CRT di Windows
non devono essere presunti presenti su ogni installazione; verificarne la disponibilità sulla
baseline dichiarata e impacchettare o rimuovere le dipendenze assenti.
Lo smoke test AOT senza libc non sostituisce questo test su host pulito.

`scripts/ci/check_no_libc_link.sh` compila un
**programma smoke AOT generato** in un workspace temporaneo univoco, oppure ispeziona
un eseguibile esistente con `--artifact PATH`. L'ispettore seleziona ELF,
Mach-O o PE dall'artefatto, indipendentemente dall'host. Importazioni sconosciute,
strumenti mancanti, fallimenti d'ispezione, output malformato e formati non supportati
producono un esito di non successo. I controlli Linux non consentono alcun runtime dinamico né
loader in spazio utente; i controlli macOS consentono esattamente libSystem; i controlli Windows
consentono kernel32/ntdll e ispezionano anche le importazioni ritardate. FFI applicativi espliciti
o librerie di capability necessitano di un audit separato.

I test di regressione coprono le decisioni sulle dipendenze e l'isolamento dello smoke test. I controlli su
artefatti reali della CLI host ELF, PE e Mach-O ne hanno rifiutato le dipendenze secondo
la politica AOT; i controlli Darwin generati sono stati superati. L'ispezione delle dipendenze non
esegue l'artefatto. Questi
controlli non dimostrano l'assenza di libc statica, la copertura completa del runtime né
l'esecuzione su Linux/Windows. La compatibilità della CLI host resta un requisito separato
di rilascio.

## 6. Implementazione e verifiche residue {#6-implementation-and-remaining-checks}

La generazione di codice AOT per Linux elimina diverse perdite storiche verso libc effettuando il lowering direttamente
tramite LLVM IR consapevole del target e syscall Linux:

- **Errno e identità di processo/thread**: Linux AOT evita `__errno_location`,
  `getpid` e `gettid` di glibc, derivando errno direttamente dai valori negativi
  restituiti dalle syscall Linux ed emettendo direttamente `SYS_getpid` / `SYS_gettid`.
- **Primitive matematiche e di memoria**: il resto in virgola mobile (`fmod`) e le routine massive
  su memoria/stringhe (`memcpy`, `strlen`) utilizzano lowering inline proprietari o
  intrinsic LLVM sicure per il target anziché importare simboli di libc.
- **Disciplina della tripla target**: le decisioni di lowering per piattaforma in tutta
  `verum_codegen` leggono `module.get_triple()` tramite
  `crates/verum_codegen/src/llvm/target_triple.rs`, eliminando le infiltrazioni di `#[cfg(target_os = "...")]`
  dell'host durante la cross-compilazione.
- **Formattazione numerica**: la stampa ordinaria di interi e `Float` utilizza
  una formattazione proprietaria e un writer comune consapevole del target. Controlli mirati sul codice generato
  coprono l'ordine di output misto, valori `f64` finiti minuscoli e grandi, zero con segno,
  scritture parziali e importazioni del target.

Questi controlli coprono il lowering dei sorgenti, l'esecuzione LLVM/JIT e gli oggetti emessi;
l'esecuzione completa della CLI e l'accettazione sul sistema target restano separate.

I seguenti aspetti richiedono ancora l'accettazione sui programmi AOT generati:

| Superficie | Limitazione attuale |
|---------|--------------------|
| Formattazione numerica | La stampa predefinita di `f64` e la conversione da float a testo usano il formattatore proprietario condiviso. La precisione esplicita, la conversione solo-sorgente e le rimanenti modalità di presentazione necessitano di controlli semantici separati. Un controllo di formattazione riuscito non certifica tutti i percorsi di output o di linker. |
| Fallback del linker | `NoLibcConfig::nostdlib_cc_driver_enabled` in `crates/verum_codegen/src/link.rs` è disabilitato per impostazione predefinita (attivabile tramite `VERUM_NOSTDLIB_CC_DRIVER`). Il fallback del driver del compilatore può quindi aggiungere librerie di runtime predefinite ai programmi generati. L'esistenza di una configurazione senza libc nei sorgenti non dimostra che ogni collegamento finale la utilizzi. |

I percorsi del terminale nella libreria standard (`core/term/raw/termios.vr` e
`core/term/event/source.vr`) non contengono dichiarazioni `@ffi("libc")`: il controllo
del terminale su Linux usa syscall `ioctl` dirette (`core.sys.linux.syscall`),
macOS usa il confine documentato `libSystem` (`core.sys.darwin.libsystem`)
e il polling di prontezza passa tramite `core.sys.common` e `kernel32.dll` su
Windows.

Le superfici host seguenti hanno un **requisito separato di portabilità**, non
un divieto generalizzato di libc:

| Superficie host | Cosa deve essere verificato |
|--------------|----------------------|
| CLI distribuita | Il workflow di build esegue uno smoke test su `--version` e controlla l'eseguibile impacchettato per individuare dipendenze esterne da Git/OpenSSL. Tale controllo non certifica le versioni dei simboli Linux, la disponibilità del runtime Windows né l'esecuzione su un sistema operativo pulito. [Installazione](../getting-started/installation.md#what-the-verum-binary-itself-links-against) collega le prove di ispezione dell'artefatto e spiega i controlli di compatibilità richiesti. |
| Rete dell'interprete | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` usa `std::net` e operazioni socket di libc. Queste sono scelte implementative consentite per l'host, soggette alla baseline del sistema operativo supportato e alla parità di API con l'AOT. |
| FFI dell'interprete | `crates/verum_vbc/src/ffi/platform/linux.rs` usa funzioni libc di caricamento dinamico e mappatura. Le sue dipendenze host e le librerie esterne richieste esplicitamente necessitano di propri controlli di distribuzione; non devono diventare dipendenze implicite del runtime AOT. |

Il lowering delle eccezioni su Linux ora utilizza le intrinsic LLVM SJLJ; Darwin utilizza
`_setjmp` / `longjmp` di libSystem. Ciò rimuove la vecchia affermazione secondo cui il corpo Linux
chiami necessariamente libc, ma l'artefatto risultante necessita comunque di propri
controlli di collegamento ed esecuzione.

Un programma smoke AOT superato dimostra soltanto il confine ispezionato di quel
programma. Altri percorsi emessi richiedono comunque controlli di ispezione ed esecuzione.
La conformità completa AOT senza libc resta incompiuta; la portabilità della CLI viene
convalidata separatamente.

## 7. Responsabile e meccanismo {#7-owner-and-mechanism}

I manutentori di codegen e runtime detengono la responsabilità del confine rigoroso dell'AOT generato e
dell'invariante di assenza di interlayer C/C++ a livello di sorgente.
I manutentori dell'interprete devono preservare la semantica del linguaggio e delle operazioni di piattaforma
tra i vari livelli. I manutentori dei rilasci detengono la compatibilità della CLI con una
baseline pulita del sistema operativo supportato. Le revisioni devono indicare quale artefatto è interessato
e applicare i relativi controlli; le violazioni AOT e i difetti di impacchettamento host
devono rimanere visibili senza confondere i due requisiti.

## 8. Riferimenti incrociati {#8-cross-references}

- [Contratti delle intrinsic, della copia dei valori e dell'ABI](/it/docs/architecture/intrinsic-and-abi-contracts) — autorità di dispatch delle intrinsic VBC, riferimenti restituiti, copia dei valori, buffer di byte FFI e lowering cross-target
- [Stdlib → Intrinsic](/it/docs/stdlib/intrinsics) — superficie delle intrinsic VBC fornite dal compilatore
- [Installazione e dipendenze dei binari distribuiti](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architettura → Pipeline di compilazione](./compilation-pipeline.md)
- [Architettura → Generazione di codice](./codegen.md)
- [Architettura → Livelli di runtime](./runtime-tiers.md)
- [Verifica → Attestazione della generazione di codice](../verification/codegen-attestation.md)
