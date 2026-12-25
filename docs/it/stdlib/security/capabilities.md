---
sidebar_position: 14
title: "capabilities — confini supportati"
description: "Restrizioni di capability a livello di valore, controllo dei permessi a runtime, annotazioni di autorizzazione non supportate e distinzione rispetto alle etichette di classificazione a runtime."
locale: "it"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/it/docs/stdlib/security/capabilities"
---

# Capability e confini di classificazione {#capabilities-and-classification-boundaries}

`core.security.capabilities` non è un modulo disponibile nella libreria
standard, e `@cap(...)` non è un contratto di autorizzazione predefinito. Non
utilizzarli per stabilire chi possa invocare una funzione o rilasciare dati
sensibili. Un attributo non riconosciuto può essere accettato con un avviso; una
compilazione riuscita non dimostra che l'annotazione applichi una politica.
Consulta il [registro degli attributi](/it/docs/reference/attribute-registry).

Per controlli espliciti dei permessi a runtime su syscall e ambiti di risorse,
la libreria standard fornisce il modulo separato
`core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), che opera in modo indipendente dai tipi con capability
a livello di valore e dalle annotazioni di classificazione del compilatore.

## Restrizioni di capability sui valori {#capability-restrictions-on-values}

Il linguaggio dispone di una forma di tipo separata con restrizione di capability,
`T with [Read, Write]`. Essa descrive restrizioni su un valore anziché
concedere autorità a una funzione. Consulta
[attenuazione delle capability](/it/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
per la relazione di tipo supportata e i suoi limiti.

Queste restrizioni non implementano l'autenticazione degli utenti né derivano
permessi da un'etichetta di sicurezza a runtime. Il codice applicativo deve
validare le credenziali e applicare la propria politica di autorizzazione prima
dell'operazione protetta.

## Etichette a runtime e declassificazione {#runtime-labels-and-declassification}

[`core.security.labels`](/it/docs/stdlib/security/labels) fornisce tag di
classificazione a runtime. Un `Labeled<T>` possiede un campo `Label` a runtime,
non un parametro di tipo per l'etichetta. La sua API non dispone di una funzione
`declassify(Labeled<T>)`, di un estrattore vincolato da capability o di un audit
automatico delle modifiche alle etichette.

La callback `combine` del modulo riceve i valori grezzi. Il suo tag di output
non vincola ciò che la callback può inviare ai log o ad altri output.
Esamina direttamente tali operazioni invece di fare affidamento su un'annotazione
`@cap` o su un report di declassificazione inferito.

## Annotazioni di classificazione del compilatore {#compiler-classification-annotations}

La gestione da parte del compilatore di `@classification` e `@declassify` è
separata dai tag `Labeled<T>` a runtime. Nel walker di flusso discendente della
classificazione, `@declassify` su una funzione fa sì che il corpo di tale funzione
venga saltato. Non estrae un `Labeled<T>`, non richiede una concessione `@cap` e
non dimostra che il rilascio dei dati sia sicuro.

La pipeline di compilazione ordinaria applica controlli sulle dichiarazioni e
sui confini di contesto sotto un `mls_level` elevato. Il walker di classificazione
delle chiamate non è integrato in tale pipeline e il suo sidecar di classificazione
non fornisce il tracciamento lessicale né quello delle firme importate. Superare
i controlli sulle dichiarazioni quindi non dimostra la non-interferenza né
previene ogni divulgazione interprocedurale.

Il lettore di annotazioni e il walker sono definiti in
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Le etichette a runtime non configurano automaticamente questa analisi. Tratta
la gestione delle annotazioni, l'autorizzazione applicativa e i confronti delle
etichette a runtime come aspetti distinti quando analizzi un flusso di dati.

## Guide correlate {#related-guidance}

- [Etichette](/it/docs/stdlib/security/labels) — API esportata, ordinamento dei
  tag e limitazioni delle callback.
- [Guida alla sicurezza](/it/docs/guides/security) — pratiche di sicurezza per le
  applicazioni.
- [Tipi con restrizioni di capability](/it/docs/language/types#capability-restricted-types)
  — sintassi dei tipi a livello di valore.
