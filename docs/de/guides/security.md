---
sidebar_position: 6
title: Sicherheit
description: Sichere Verum-Programme entwickeln – und worauf Sie achten müssen.
locale: "de"
canonicalId: "guides/security"
canonicalSha256: "432391b2a3dc8a4f"
slug: "/de/docs/guides/security"
---

# Sicherheit {#security}

Verums Typsystem und Verifikationspipeline eliminieren ganze Klassen
von Schwachstellen. Dieser Leitfaden gibt einen Überblick über die Werkzeuge und die verbleibenden
Restrisiken.

:::caution{title="Was dieser Leitfaden empfiehlt und was dieser Build ausführt"}

Die Tabelle listet die Ausführungsstufen auf, die für jedes Primitiv verfügbar sind.

| Hier empfohlen | Status in diesem Build |
|---|---|
| ML-DSA-Signaturen, ML-KEM-768-Schlüsselaustausch | Reines-Verum-Implementierungen nach FIPS 203 / 204 / 205 in `core.security.pq` (Ziel-Ausführungsstufe pro Algorithmus prüfen). |
| X25519-Schlüsselaustausch | Ableitung öffentlicher Schlüssel und Berechnung geteilter Geheimnisse laufen im Interpreter. Native Kompilierung dieser öffentlichen Aufrufe kann beim Lowering fester Arrays anhalten. |
| HKDF, HMAC, SHA-2 | Reines Verum; unter dem Interpreter verifiziert; native AOT-Ausführung unterliegt Einschränkungen beim Lowering fester Arrays. |
| Blockchiffre AES-128 / AES-256 | Gegen die FIPS-197-Vektoren auf Tier 0 und im Tier-1-AOT verifiziert. |
| ChaCha20, Poly1305, die AEADs | Reines Verum; unter dem Interpreter verifiziert; native AOT-Ausführung unterliegt Einschränkungen beim Lowering fester Arrays. |

Die AEAD-Empfehlung gilt somit im Design und läuft heute nur unter
`verum run`. Prüfen Sie [`security/overview`](/de/docs/stdlib/security/overview),
bevor Sie anhand einer Zeile hier planen — dort steht die Messung je Primitiv
und wird aktualisiert, sobald die Defekte geschlossen sind.

:::

## Was Verum konstruktionsbedingt verhindert {#what-verum-prevents-by-construction}

| Klasse | Mechanismus |
|---|---|
| Use-after-free | [CBGR](/de/docs/language/cbgr)-Generationenprüfungen |
| Double-free | CBGR verfolgt die aktuelle Generation |
| Null-Dereferenzierung | Kein `null`; `Maybe<T>` erzwingt Behandlung |
| Pufferüberlauf | Grenzwertgeprüfte Indizierung; Verfeinerungstypen beweisen Bereichszugehörigkeit |
| Ganzzahlüberlauf | Explizite `checked_*` / `saturating_*` / `wrapping_*`-APIs |
| Lesen uninitialisierten Speichers | `MaybeUninit<T>` + Escape-Prüfung |
| Typverwechslung | Nominale Typen; explizite Konvertierungen |
| Data Races | `Send` / `Sync` erzwingen Thread-Sicherheit zur Kompilierzeit |
| SQL-/HTML-/Shell-Injection | Getaggte Literale (`sql#`, `html#`, `sh#`) escapen automatisch |
| Deserialisierungs-Abweichung | Typisiertes `@derive(Deserialize)` mit Verfeinerungen |
| Unvalidierte Benutzereingabe | Verfeinerungstypen erzwingen Validierung an Grenzen |

## Was weiterhin Disziplin erfordert {#what-still-requires-discipline}

- **Kryptografische Korrektheit** — verwenden Sie die geprüften Krypto-Primitiven der
  Standardbibliothek unter [`core.security`](/de/docs/stdlib/security/overview):
  [`aead`](/de/docs/stdlib/security/aead) für authentifizierte Verschlüsselung,
  [`ecc`](/de/docs/stdlib/security/ecc) für X25519, [`pq`](/de/docs/stdlib/security/pq)
  für ML-KEM / ML-DSA, [`kdf`](/de/docs/stdlib/security/kdf) für HKDF.
  Bauen Sie keine eigenen Primitiven — die Wahl des falschen Modus oder das
  Kürzen von Tags schwächt die Sicherheit katastrophal.
- **Konstantzeit-Code** — der Compiler garantiert standardmäßig keine
  Seitenkanal-Resistenz. Die Krypto-Primitiven der Standardbibliothek sind
  konstruktionsbedingt konstantzeitig, und
  [`core.subtle.constant_time_eq`](/de/docs/stdlib/subtle)
  ist für jeden Vergleich geheimer Bytes zwingend erforderlich. Verzweigen Sie in Ihrem eigenen Code
  nicht anhand geheimer Bytes.
- **Supply-Chain-Vertrauen** — siehe das [Vertrauensmodell](/de/docs/tooling/cog-packages#trust-model)
  für Cog-Signaturen und Sicherheitshinweise.
- **Ressourcenerschöpfung** — DoS über Speicher, offene Dateideskriptoren, Task-Warteschlangen.
  Nutzen Sie begrenzte Channels, Semaphore und `nursery`-Limits.
- **Geschäftslogik-Fehler** — Verifikation beweist, *was Sie geschrieben haben*; wenn
  die Spezifikation falsch ist, hilft der Beweis nicht. Kombinieren Sie verifizierten Code mit
  guten Tests.

## Praktische Checkliste {#practical-checklist}

### Eingaben {#inputs}

- Alle externen Eingaben über typisiertes `Deserialize` mit Verfeinerungstypen
  oder für beliebige Strukturen über `Data` + explizite Validierung parsen.
- Regex in getaggter Form (`rx#"..."`) — zur Kompilierzeit geprüft.
- SQL in getaggter Form (`sql#"..."`) — Injection-sicher.
- Shell-Befehle über `Command.new(...).arg(...)` — niemals Strings
  konkatenieren.
- HTML-Ausgabe über `html#"""..."""` — standardmäßig escaped.

### Authentifizierung / Autorisierung {#authentication-authorisation}

- Sensible Operationen erfordern `using [Auth]` — keine globale Authentifizierung.
- Verwenden Sie fähigkeitsbeschränkte Typen: `Database with [Read]` für Ansichten,
  die nicht schreiben dürfen.
- [`security.labels`](/de/docs/stdlib/security/labels) liefert Laufzeit-Klassifizierungstags
  und explizite Vergleiche. Wenden Sie das Ergebnis eines
  Label-Vergleichs in Ihrer Anwendungsrichtlinie an; das Einwickeln eines Werts in
  `Labeled<T>` schränkt nicht automatisch ein, wohin er fließen darf.

- Workload-Identität (K8s / Multi-Cluster / Multi-Cloud) —
  [`security.spiffe`](/de/docs/stdlib/security/spiffe) bietet Ihnen
  SPIFFE-ID-basiertes mTLS mit automatischer Rotation.

### Geheimnisse {#secrets}

- Halten Sie Geheimnisse aus Logs und öffentlichen Antworten heraus. Laufzeit-`Labeled<T>`-Tags
  veranlassen den Logger nicht dazu, sensible Daten abzulehnen.
- Implementieren Sie für Typen, die Schlüsselmaterial halten, `Drop`, um den
  Puffer vor der Freigabe mit [`core.subtle.zeroize`](/de/docs/stdlib/subtle)
  zu nullen (`secure_zero` für Byte-Slices, `secure_zero_text` für `Text`).
- Beziehen Sie Geheimnisse aus einem dedizierten Store, nicht aus Umgebungsvariablen: HashiCorp
  Vault, AWS Secrets Manager oder GCP Secret Manager über
  [`security.secrets`](/de/docs/stdlib/security/secrets).
- Umgebungsvariablen sind Klartextdateien auf der Platte vorzuziehen; Container-Secrets
  Umgebungsvariablen, wenn kein Store verfügbar ist.

### Kryptografie {#crypto}

- **Authentifizierte Verschlüsselung** — verwenden Sie die AEAD-Schicht:
  [AES-128/256-GCM oder ChaCha20-Poly1305](/de/docs/stdlib/security/aead).
  Niemals rohes AES / rohes ChaCha20 — diesen fehlt die Authentifizierung.
- **Signaturen** — [ML-DSA (Post-Quantum)](/de/docs/stdlib/security/pq)
  für Post-Quantum-Signaturen; [Ed25519 und ECDSA-P256](/de/docs/stdlib/security/ecc)
  in reinem Verum für klassische und Legacy-Interoperabilität.
- **Schlüsselaustausch** — [X25519](/de/docs/stdlib/security/ecc) gepaart
  mit [ML-KEM-768](/de/docs/stdlib/security/pq) für PQ-Hybrid ist der
  Standard für TLS 1.3 / QUIC.
- **KDFs** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/de/docs/stdlib/security/kdf)
  zur Schlüsselableitung aus hoch-entropischem IKM. Die
  [Argon2id-Schnittstelle](/de/docs/stdlib/security/auth-primitives#argon2id-support)
  validiert Profile, aber die Ableitungsfunktion liefert
  `PasswordHashError.UnsupportedBackend`.
- **MACs** — [HMAC-SHA-256](/de/docs/stdlib/mac) ist die richtige
  Voreinstellung für Cookie-Signierung / Token-MACs. Prüfen Sie Tags immer mit
  `constant_time_eq`, niemals mit `==`.
- **Niemals** `unsafe` zwischen `[Byte; N]` und anderen Typen casten,
  ohne zuvor zu nullen.

### Netzwerk {#network}

- **Nur TLS 1.3.** Verums reiner Verum-TLS-Stack unter
  [`core.net.tls13`](/de/docs/stdlib/net/tls/) ist konstruktionsbedingt auf 1.3 beschränkt;
  es gibt kein Flag `tls12_fallback`. Clients erkennen RFC-8446-§4.1.3-Downgrade-Sentinels
  (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) in
  `ServerHello.random` und brechen mit `ProtocolVersion` ab.
- Laden Sie den System-Trust-Store explizit:
  `ClientOptions.with_system_trust()` (H3) oder
  `QuicClientOptions.with_system_trust()` — beide umschließen
  `TrustStore.system()` mit einem deterministischen Fallback auf einen leeren
  Store auf macOS-/Windows-Backends, die fehlschlagen.
- Zertifikat-Pinning: Konstruieren Sie einen `TrustStore` aus Ihren gepinnten
  DER-Ketten über `TrustStore.from_der(&[...])` und übergeben Sie ihn als
  `opts.trust`.
- Hostname-Verifikation — standardmäßig aktiviert
  (`opts.verify_hostname = true`) über SAN-Abgleich nach RFC 6125 §6.4.
  CN-Fallback wird **nicht unterstützt** (veraltet).
- [QUIC](/de/docs/stdlib/net/quic/) ist zur Vermeidung von Verstärkungsangriffen (Anti-Amplification)
  auf das 3-Fache der empfangenen Bytes (§21.1) begrenzt, bevor die Pfadvalidierung abgeschlossen ist; keine
  Konfiguration erforderlich — das Limit wird direkt in `path.vr` erzwungen.
- Ratenbegrenzung eingehender Verbindungen: `Semaphore` für gleichzeitige Verbindungen,
  Leaky Bucket für den Durchsatz pro IP.

### Nebenläufigkeit {#concurrency}

- Nutzen Sie `nursery` mit `on_error: cancel_all`, um Task-Bäume zu begrenzen.
- Begrenzte Channels (`bounded(N)`), um die Warteschlangentiefe zu deckeln.
- Vermeiden Sie veränderlichen geteilten Zustand; bevorzugen Sie Message-Passing.
- `@verify(static)` fängt `Send`- / `Sync`-Verletzungen zur Kompilierzeit ab.

### FFI {#ffi}

- Jeder `extern "C"`-Block wird mit einem Grenzvertrag versehen
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Eingabezeiger: auf Nicht-Null prüfen, Länge gegen Grenzen prüfen.
- Ausgabezeiger: vor der Rückkehr nullen, falls im Fehlerfall zurückgekehrt wird.
- Strings über die Grenze hinweg: `Text.from_utf8` — liefert
  `Result<Text, Utf8Error>`, sodass ungültige Eingaben ein Wert sind, den Sie behandeln.

### Verifikation {#verification}

- Sicherheitskritischer Code: `@verify(thorough)`.
- Sicherheitskritische Lemmata: `@verify(certified)` mit einem Beweisterm.
- `@verify(certified)` in der CI für jedes Modul, das Kryptografie,
  Authentifizierung oder Rohspeicher berührt.

## Auditierung {#auditing}

```bash
verum audit                      # Abhängigkeiten gegen die Advisory-DB scannen
verum analyze --context          # Fähigkeits-Kontextoberfläche pro Funktion
verum analyze --escape           # Verteilung der Referenzstufen
verum analyze --refinement       # Verfeinerungs- / Verifikationsabdeckung
verum analyze --all              # alles in einem Durchlauf
verum smt-stats                  # Solver-Routing-Statistiken vom letzten Build
```

## Schwachstellen melden {#reporting-vulnerabilities}

Sicherheitsprobleme in Verum selbst: Senden Sie eine E-Mail an `security@verum-lang.org`
mit einem PoC. Das Team folgt einer 90-tägigen Richtlinie für koordinierte Offenlegung.

## Siehe auch {#see-also}

- **[Sicherheits-Stdlib](/de/docs/stdlib/security)** — Labels, Regionen.
- **[Werkzeuge → Cog-Pakete → Vertrauen](/de/docs/tooling/cog-packages#trust-model)** — Supply-Chain-Vertrauen.
- **[Verifikation → Thorough-Strategie](/de/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — Solver-Kreuzvalidierung.
- **[FFI](/de/docs/language/ffi)** — Grenzverträge.
