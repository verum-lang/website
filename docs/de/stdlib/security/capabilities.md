---
sidebar_position: 14
title: "capabilities — Berechtigungsprüfung und Grenzen"
description: "Laufzeit-Berechtigungsprüfung über core.security.permission, wertbezogene Capability-Einschränkungen, Grenzen von Compiler-Klassifizierungsannotationen und Trennung von Laufzeit-Labels."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/permission besteht im Interpreter; wertbezogene Capability-Einschränkungen und Compiler-Klassifizierungsannotationen arbeiten als getrennte Mechanismen, und die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/de/docs/stdlib/security/capabilities"
---

# Capabilities, Berechtigungsprüfung und Klassifizierungsgrenzen {#capabilities-permission-gating-and-classification-boundaries}

**Ring 5 (`domain`) — Laufzeit-Gating über `core.security.permission` und sprachseitige Capability-Grenzen**

Verum trennt vier Mechanismen, die in Sicherheitsreviews häufig vermischt
werden. Zu wissen, welcher Mechanismus was durchsetzt, verhindert falsches
Vertrauen auf nicht unterstützte Annotationen:

| Mechanismus | Modul / Syntax | Was er tatsächlich leistet |
|---|---|---|
| **Laufzeit-Berechtigungs-Router** | `core.security.permission` | Leitet explizite Laufzeit-Berechtigungsprüfungen `(PermissionScope, target_id)` über den `PermissionRouter` des Hosts/Interpreters mit zwischengespeicherten Entscheidungen und Telemetriezählern |
| **Wertbezogene Capability-Einschränkungen** | `T with [Read, Write]` | Schwächt auf Typebene die auf einem Wert zulässigen Operationen ab (verleiht niemals neue Autorität) |
| **Laufzeit-Klassifizierungs-Tags** | `core.security.labels` | Trägt Laufzeit-`Label`-Werte sowie explizite `flows_to`- / `join`-Vergleiche |
| **Compiler-Klassifizierungsannotationen** | `@classification`, `@declassify` | Statische Deklarations- und Kontextgrenzen-Prüfungen unter erhöhtem `mls_level`; getrennt von Laufzeit-Labels |

:::warning{title="Kein Modul core.security.capabilities und kein @cap(...)-Vertrag"}
`core.security.capabilities` ist **kein** Standardbibliotheksmodul, und
`@cap(...)` ist **kein** eingebautes Autorisierungsattribut. Ein nicht
erkanntes Attribut kann mit einer Warnung kompiliert werden, ohne eine
Richtlinie durchzusetzen. Konsultieren Sie das
[Attributregister](/de/docs/reference/attribute-registry) für anerkannte
Attribute und verwenden Sie `core.security.permission` für
Laufzeit-Berechtigungsprüfungen.
:::

---

## `core.security.permission` — Laufzeit-Berechtigungs-Router {#core-security-permission-runtime-permission-router}

`core.security.permission` stellt die Standardbibliotheks-Brücke zum
Laufzeit-`PermissionRouter` bereit. Geschützte Systemoperationen — rohe
Syscalls, Dateisystemzugriffe, Netzwerk-Binds/-Connects, Prozesssteuerung, rohe
Speicheroperationen, kryptographische Host-RNG-/HSM-Aufrufe sowie privilegierte
Uhren — leiten `(scope, target_id)`-Paare vor der Ausführung durch diesen
Router. Eine `Deny`-Entscheidung bricht die Operation sofort mit einem
strukturierten `PermissionDenied`-Fehler ab.

### Schnellstart — Dateisystem- und Netzwerkoperationen absichern {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Eine konkrete Operation hinter einer Hilfsfunktion kapseln, die `Result` zurückgibt:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Scopes trennen Namensräume für Zielbezeichner, sodass eine Entscheidung in
einem Namensraum keinen anderen verdecken oder vergiften kann (beispielsweise
belegen `(PermissionScope.Syscall, 99)` und `(PermissionScope.FileSystem, 99)`
getrennte Cache-Schlüssel).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variante | Wire-Tag | Typische `target_id`-Konvention |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Plattform-Syscall-Nummer |
| `PermissionScope.FileSystem` | `1_u32` | Stabiler Hash des aufgelösten Pfads (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Stabiler Hash von `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Art der Prozess- / Signaloperation |
| `PermissionScope.Memory` | `4_u32` | Art der Rohspeicherregion oder Größenklasse |
| `PermissionScope.Cryptography` | `5_u32` | Kryptographischer Algorithmus oder Host-RNG-/HSM-Tag |
| `PermissionScope.Time` | `6_u32` | Bezeichner einer privilegierten Uhr (z. B. `clock_settime`) |

Methoden auf `PermissionScope`:

- `name(self) -> Text` — liefert den stabilen Variantennamen (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — bildet den Scope auf sein `0..=6`-Wire-Tag ab.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — Umkehrabbildung; liefert `Maybe.None` für nicht erkannte Tags.

### `PermissionDecision` und `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` hält seine Felder `scope`, `target_id` und `policy` privat; Aufrufer formatieren Ablehnungen über `.message(self) -> Text`.

| Typ | Methode | Signatur | Verhalten |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` für `Allow`, `false` für `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` für `Deny`, `false` für `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Konstruiert eine Ablehnung mit `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Konstruiert eine Ablehnung unter Zuordnung einer benannten Richtlinienregel |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formatiert `"permission denied: <Scope>(<target_id>)"` sowie die Regelzuordnung, sofern vorhanden |

### Prüfungen routen und Ziel-ID-Helfer {#routing-checks-and-target-id-helpers}

| Funktion | Signatur | Zweck |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Idiomatisches `?`-kompatibles Berechtigungs-Gate |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Typisiertes `Allow`- / `Deny`-Ergebnis ohne Konstruktion von `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Schnelle boolesche Prüfung, wenn kein Fehlerkontext benötigt wird |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Low-Level-`@intrinsic("permission_check_wire")`, liefert `0_u32` (Allow) oder `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Deterministischer nicht-kryptographischer 64-Bit-FNV-1a-Hash einer Pfadzeichenkette |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Allokationsfreier 64-Bit-FNV-1a-Hash von `"host:port"` |

### Router-Beobachtbarkeit — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` liest allokationsfrei fünf Laufzeitzähler aus dem Router,
sodass Tests und Produktionsaudits das Cache-Verhalten verifizieren und prüfen
können, ob eine Host-Richtlinie ausgeführt wurde.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 Basispunkte
    stats.observed_active_policy()
}
```

`PermissionStats` hält seine fünf Zählerfelder privat; externe Aufrufer prüfen sie über `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` oder direkt über `permission_stats_read_wire(0..=4)`:

| Element | Signatur | Hinweise |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Erstellt eine Momentaufnahme der fünf Router-Zähler (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) in einem opaken `PermissionStats` |
| `permission_clear_stats` | `fn()` | Setzt alle fünf Zähler auf null zurück, während der `(scope, target_id)`-Entscheidungscache erhalten bleibt |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Liefert `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Cache-Trefferquote in Basispunkten (`0..=10000`; liefert `0`, wenn `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true`, wenn `policy_invocations > 0` oder `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Low-Level-`@intrinsic`-Zählerauswahl (`0..=4`; außerhalb des Bereichs liefert `0`) und Zurücksetzen |

### Semantik und Fallstricke {#semantics-and-pitfalls}

- **Standard-Router erlaubt alles.** Sofern der Einbetter oder die
  Host-Laufzeitumgebung keine explizite Richtlinie installiert, liefert
  `check_permission` `Result.Ok(())`. Gehen Sie nicht davon aus, dass
  `check_permission` Operationen ablehnt, ohne eine Host-Richtlinie
  konfiguriert zu haben.
- **Warm-Path-Caching.** Wiederholte Prüfungen für dasselbe `(scope, target_id)`
  treffen den Ein-Eintrags-Schnellcache oder die zugrundeliegende Map. Der
  Aufruf von `permission_clear_stats()` setzt nur die Zähler zurück;
  zwischengespeicherte Entscheidungen bleiben aktiv.
- **Nicht-kryptographische Ziel-Hashes.** `stable_path_id` und
  `stable_address_id` nutzen 64-Bit-FNV-1a für schnelle deterministische
  Cache-Schlüssel. Normalisieren Sie Pfade (Auflösen von `.`, `..` und
  Symlinks) vor dem Hashing, damit äquivalente Pfade auf dieselbe `target_id`
  abgebildet werden.

---

## Capability-Einschränkungen auf Werten {#capability-restrictions-on-values}

Die Sprache bietet eine eigene Capability-eingeschränkte Typform,
`T with [Read, Write]`, die Einschränkungen auf einem bestehenden Wert
beschreibt, statt einer Funktion Autorität zu verleihen. Siehe
[Capability-Abschwächung](/de/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
und [Capability-eingeschränkte Typen](/de/docs/language/types#capability-restricted-types).

Wertbezogene Capability-Einschränkungen authentifizieren keine Benutzer und
leiten keine Berechtigungen aus Laufzeit-Sicherheitslabels ab. Anwendungscode
muss Zugangsdaten explizit validieren und Autorisierungsrichtlinien durchsetzen,
bevor privilegierte Operationen ausgeführt werden.

## Laufzeit-Labels und Deklassifizierung {#runtime-labels-and-declassification}

[`core.security.labels`](/de/docs/stdlib/security/labels) stellt
Laufzeit-Klassifizierungs-Tags bereit. Ein `Labeled<T>` hält ein
Laufzeit-`Label`-Feld statt eines Typ-Level-Label-Parameters und exportiert
weder einen `declassify`-Extraktor noch einen automatischen Audit-Hook. Sein
`combine`-Callback erhält Rohwerte und wird nicht daran gehindert, diese zu
protokollieren oder zu exportieren; prüfen Sie Callback-Seiteneffekte direkt.

## Compiler-Klassifizierungsannotationen {#compiler-classification-annotations}

Die Compiler-Behandlung von `@classification` und `@declassify` ist sowohl von
`core.security.permission` als auch von Laufzeit-`Labeled<T>`-Tags getrennt. Im
Klassifizierungs-Down-Flow-Walker führt `@declassify` auf einer Funktion dazu,
dass deren Rumpf übersprungen wird; es entpackt kein `Labeled<T>`, erfordert
keine Laufzeit-Berechtigungsprüfung und beweist nicht, dass die Freigabe von
Daten sicher ist.

Die reguläre Kompilierungspipeline erzwingt Deklarations- und
Kontextgrenzen-Prüfungen unter einem erhöhten `mls_level`. Der
Aufruf-Klassifizierungs-Walker ist nicht in diese Pipeline integriert, und sein
Klassifizierungs-Sidecar bietet keine lexikalische oder importierte
Signaturverfolgung. Bestandene Deklarationsprüfungen belegen daher weder
Noninterferenz noch verhindern sie jede interprozedurale Offenlegung.

Der Annotationsleser und der Walker befinden sich in
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
und
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Behandeln Sie Laufzeit-Berechtigungsrouting (`core.security.permission`),
wertbezogene Capability-Typen, Laufzeit-`Label`-Vergleiche und
Compiler-Klassifizierungsannotationen bei Sicherheitsreviews als getrennte
Mechanismen.

## Siehe auch {#see-also}

- [`core.security.labels`](/de/docs/stdlib/security/labels) — Laufzeit-Klassifizierungs-Tags, `flows_to` und `join`
- [`core.security.regions`](/de/docs/stdlib/security/regions) — Tofte-Talpin-Regionenkalkül-Modell
- [Sicherheitsleitfaden](/de/docs/guides/security) — Sicherheitspraktiken für Anwendungen
- [Capability-eingeschränkte Typen](/de/docs/language/types#capability-restricted-types) — wertbezogene Typsyntax `T with [...]`
- [Attributregister](/de/docs/reference/attribute-registry) — anerkannte Compiler-Attribute
