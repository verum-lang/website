---
sidebar_position: 6
title: Sicurezza
description: "Scrivere programmi Verum sicuri — e a cosa prestare attenzione."
locale: "it"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/it/docs/guides/security"
---

# Sicurezza {#security}

Il sistema di tipi e la pipeline di verifica di Verum eliminano intere classi
di vulnerabilità. Questa guida passa in rassegna gli strumenti disponibili e i
rischi residui.

:::caution{title="Cosa raccomanda questa guida e cosa esegue questa build"}

La tabella elenca i livelli di esecuzione disponibili per ciascuna primitiva.

| Raccomandato qui | Stato in questa build |
|---|---|
| Firme ML-DSA, scambio ML-KEM-768 | Implementazioni FIPS 203 / 204 / 205 in puro Verum in `core.security.pq` (verifica il livello di esecuzione target per ciascun algoritmo). |
| Scambio di chiavi X25519 | La derivazione della chiave pubblica e il calcolo del segreto condiviso girano nell'interprete. La compilazione nativa di queste chiamate pubbliche può interrompersi durante il lowering degli array a dimensione fissa. |
| HKDF, HMAC, SHA-2 | Puro Verum; verificato sotto l'interprete; l'esecuzione AOT nativa presenta limitazioni nel lowering degli array a dimensione fissa. |
| Cifrario a blocchi AES-128 / AES-256 | Verificato rispetto ai vettori FIPS-197 sia su Livello 0 sia su AOT di Livello 1. |
| ChaCha20, Poly1305, gli AEAD | Puro Verum; verificato sotto l'interprete; l'esecuzione AOT nativa presenta limitazioni nel lowering degli array a dimensione fissa. |

Pertanto l'indicazione sugli AEAD resta valida sul piano progettuale e, oggi,
viene eseguita solo tramite `verum run`. Consulta
[`security/overview`](/it/docs/stdlib/security/overview) prima di pianificare
su una qualsiasi riga di questa tabella: riporta la misurazione per singola
primitiva e viene aggiornata man mano che i difetti vengono risolti.

:::

## Cosa previene Verum per costruzione {#what-verum-prevents-by-construction}

| Classe | Meccanismo |
|---|---|
| Use-after-free | Controlli di generazione [CBGR](/it/docs/language/cbgr) |
| Double-free | CBGR tiene traccia della generazione corrente |
| Dereferenziazione di null | Nessun `null`; `Maybe<T>` impone la gestione |
| Buffer overflow | Indicizzazione con controllo sui limiti; tipi di raffinamento che dimostrano l'appartenenza all'intervallo |
| Integer overflow | API esplicite `checked_*` / `saturating_*` / `wrapping_*` |
| Lettura di memoria non inizializzata | `MaybeUninit<T>` + controllo di escape |
| Confusione di tipo | Tipi nominali; conversioni esplicite |
| Data race | `Send` / `Sync` impongono la thread-safety a tempo di compilazione |
| Iniezione di comandi shell | `sh#"..."` esegue automaticamente l'escaping degli argomenti interpolati; `Command.new(...).arg(...)` evita il parsing della shell |
| Iniezione SQL / HTML | API per query parametrizzate (`core.database`) ed encoder HTML espliciti (solo `json#` e `sh#` eseguono controlli al momento del parsing nella pipeline CLI predefinita) |
| Disallineamento in deserializzazione | Implementazioni esplicite di `Deserialize` combinate con tipi di raffinamento |
| Input utente non validato | I tipi di raffinamento impongono la validazione ai confini |

## Cosa richiede comunque disciplina {#what-still-requires-discipline}

- **Correttezza crittografica** — usa le primitive crittografiche validate
  della stdlib sotto [`core.security`](/it/docs/stdlib/security/overview):
  [`aead`](/it/docs/stdlib/security/aead) per la cifratura autenticata,
  [`ecc`](/it/docs/stdlib/security/ecc) per X25519, [`pq`](/it/docs/stdlib/security/pq)
  per ML-KEM / ML-DSA, [`kdf`](/it/docs/stdlib/security/kdf) per HKDF.
  Non implementare primitive fatte in casa: scegliere la modalità sbagliata o
  troncare i tag indebolisce catastroficamente la sicurezza.
- **Codice a tempo costante** — il compilatore non garantisce per impostazione
  predefinita la resistenza ai side-channel. Le primitive crittografiche della
  stdlib sono a tempo costante per costruzione, e
  [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle)
  è obbligatoria per qualsiasi confronto di byte segreti. Non creare rami
  condizionali su byte segreti nel tuo codice.
- **Fiducia nella supply chain** — vedi il
  [modello di fiducia](/it/docs/tooling/cog-packages#trust-model)
  per firme dei cog e avvisi di sicurezza.
- **Esaurimento delle risorse** — DoS tramite memoria, descrittori di file
  aperti, code di task. Usa canali limitati, semafori, limiti su `nursery`.
- **Bug di logica applicativa** — la verifica dimostra *ciò che hai scritto*;
  se la specifica è errata, la prova non ti aiuta. Affianca al codice
  verificato dei buoni test.

## Checklist pratica {#practical-checklist}

### Input {#inputs}

- Tutti gli input esterni analizzati tramite implementazioni tipizzate di
  `Deserialize` con tipi di raffinamento oppure, per forme JSON arbitrarie,
  `Data` + validazione esplicita.
- Valida le regex esplicitamente tramite `core.text.regex` (la pipeline CLI
  predefinita non esegue automaticamente la validazione di `rx#`).
- Usa query parametrizzate attraverso `core.database` anziché interpolare testo
  non fidato nelle stringhe SQL.
- Esegui i comandi shell tramite `Command.new(...).arg(...)` oppure i letterali
  con tag `sh#"..."` (che eseguono automaticamente l'escaping dei valori
  interpolati) — mai concatenando stringhe.
- Esegui esplicitamente l'escaping del testo non fidato prima del rendering HTML.

### Esempio di controlli a tempo costante e azzeramento dei segreti {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Autenticazione / autorizzazione {#authentication-authorisation}

- Le operazioni sensibili richiedono `using [Auth]` — nessuna autenticazione
  globale.
- Usa tipi con restrizioni di capability: `Database with [Read]` per viste che
  non devono scrivere.
- [`security.labels`](/it/docs/stdlib/security/labels) fornisce tag di
  classificazione a runtime e confronti espliciti. Applica il risultato del
  confronto tra etichette nella policy della tua applicazione; racchiudere un
  valore in `Labeled<T>` non limita automaticamente dove possa fluire.

- Identità dei workload (K8s / multi-cluster / multi-cloud) —
  [`security.spiffe`](/it/docs/stdlib/security/spiffe) offre mTLS basato su
  SPIFFE-ID con rotazione automatica.

### Segreti {#secrets}

- Tieni i segreti fuori dai log e dalle risposte pubbliche. I tag `Labeled<T>`
  a runtime non impediscono al logger di registrare dati sensibili.
- Per i tipi che contengono materiale crittografico, implementa `Drop` per
  azzerare il buffer prima del rilascio usando
  [`core.subtle.zeroize`](/it/docs/stdlib/subtle)
  (`secure_zero` per slice di byte, `secure_zero_text` per `Text`).
- Recupera i segreti da uno store dedicato, non dalle variabili d'ambiente:
  HashiCorp Vault, AWS Secrets Manager o GCP Secret Manager tramite
  [`security.secrets`](/it/docs/stdlib/security/secrets).
- Variabili d'ambiente piuttosto che testo in chiaro su disco; container secret
  piuttosto che variabili d'ambiente quando uno store non è disponibile.

### Crittografia {#crypto}

- **Cifratura autenticata** — usa il livello AEAD:
  [AES-128/256-GCM o ChaCha20-Poly1305](/it/docs/stdlib/security/aead).
  Mai AES grezzo o ChaCha20 grezzo — sono privi di autenticazione.
- **Firme** — [ML-DSA (post-quantum)](/it/docs/stdlib/security/pq)
  per firma post-quantistica; [Ed25519 ed ECDSA-P256](/it/docs/stdlib/security/ecc)
  in puro Verum per interoperabilità classica e legacy.
- **Scambio di chiavi** — [X25519](/it/docs/stdlib/security/ecc) abbinato
  a [ML-KEM-768](/it/docs/stdlib/security/pq) per PQ-ibrido è il profilo
  predefinito TLS 1.3 / QUIC.
- **KDF** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/it/docs/stdlib/security/kdf)
  per la derivazione di chiavi da IKM ad alta entropia. L'[interfaccia Argon2id](/it/docs/stdlib/security/auth-primitives#argon2id-support)
  valida i profili, ma la funzione di derivazione restituisce
  `PasswordHashError.UnsupportedBackend`.
- **MAC** — [HMAC-SHA-256](/it/docs/stdlib/mac) è la scelta predefinita
  adatta per firma di cookie e MAC di token. Verifica sempre i tag con
  `constant_time_eq`, mai con `==`.
- **Non eseguire mai** cast `unsafe` tra `[Byte; N]` e altri tipi senza prima
  aver azzerato la memoria.

### Rete {#network}

- **Solo TLS 1.3.** Lo stack TLS in puro Verum in
  [`core.net.tls13`](/it/docs/stdlib/net/tls/) è esclusivamente 1.3 per
  progetto; non esiste alcun flag `tls12_fallback`. I client rilevano le
  sentinelle di downgrade RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`)
  in `ServerHello.random` e interrompono con `ProtocolVersion`.
- Carica esplicitamente il trust store di sistema:
  `ClientOptions.with_system_trust()` (H3) o
  `QuicClientOptions.with_system_trust()` — entrambi avvolgono
  `TrustStore.system()` con un fallback deterministico verso uno store vuoto
  sui backend macOS / Windows che falliscono.
- Certificate pinning: costruisci un `TrustStore` dalle tue catene DER
  fissate tramite `TrustStore.from_der(&[...])` e configuralo nel tuo
  `ClientConfig` di handshake TLS 1.3 (nota che `ClientOptions` e
  `QuicClientOptions` mantengono privati oggi i propri campi `trust` e
  `verify_hostname` ed espongono `with_system_trust()` come builder
  pubblico per il trust).
- Verifica dell'hostname — abilitata per impostazione predefinita
  all'interno di `ClientOptions` / `QuicClientOptions`
  (`verify_hostname: true`) tramite matching SAN RFC 6125 §6.4. Il fallback
  su CN **non è supportato** (deprecato).
- [QUIC](/it/docs/stdlib/net/quic/) è limitato contro l'amplificazione a
  3× i byte ricevuti (§21.1) prima che la validazione del percorso si completi;
  nessuna configurazione necessaria — il limite è imposto direttamente in
  `path.vr`.
- Limita il traffico in ingresso: `Semaphore` per le connessioni concorrenti,
  leaky bucket per il throughput per singolo IP.

### Concorrenza {#concurrency}

- Usa `nursery` con `on_error: cancel_all` per delimitare gli alberi di task.
- Canali limitati (`bounded(N)`) per limitare la profondità delle code.
- Evita lo stato mutabile condiviso; preferisci lo scambio di messaggi.
- `@verify(static)` intercetta le violazioni di `Send` / `Sync` a tempo di
  compilazione.

### FFI {#ffi}

- Ogni blocco `extern "C"` è accompagnato da un contratto di confine
  (`requires`, `ensures`, `memory_effects`, `thread_safe`, `errors_via`,
  `@ownership`).
- Puntatori in ingresso: verifica che non siano nulli e controlla la lunghezza
  rispetto ai limiti.
- Puntatori in uscita: azzera prima del ritorno se si esce con errore.
- Stringhe che attraversano il confine: `Text.from_utf8` — restituisce
  `Result<Text, Utf8Error>`, così l'input non valido diventa un valore che
  gestisci esplicitamente.

### Verifica {#verification}

- Codice critico per la sicurezza: `@verify(thorough)`.
- Lemmi critici per la sicurezza: `@verify(certified)` con un termine di prova.
- `@verify(certified)` in CI per qualsiasi modulo che tocchi crittografia,
  autenticazione o memoria grezza.

## Audit {#auditing}

```bash
verum audit                      # analizza le dipendenze rispetto al DB degli avvisi
verum analyze --context          # superficie dei contesti di capability per funzione
verum analyze --escape           # distribuzione dei livelli di riferimento
verum analyze --refinement       # copertura di raffinamento / verifica
verum analyze --all              # tutto in un unico passaggio
verum smt-stats                  # statistiche di instradamento del risolutore dall'ultima build
```

## Segnalazione di vulnerabilità {#reporting-vulnerabilities}

Problemi di sicurezza in Verum stesso: scrivi a `security@verum-lang.org`
allegando un PoC. Il team segue una politica di divulgazione coordinata a 90
giorni.

## Vedi anche {#see-also}

- **[stdlib di sicurezza](/it/docs/stdlib/security)** — etichette, regioni.
- **[Strumenti → pacchetti cog → fiducia](/it/docs/tooling/cog-packages#trust-model)** — fiducia nella supply chain.
- **[Verifica → strategia thorough](/it/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — validazione incrociata tra risolutori.
- **[FFI](/it/docs/language/ffi)** — contratti di confine.
