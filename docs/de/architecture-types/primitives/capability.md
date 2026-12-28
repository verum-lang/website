---
sidebar_position: 2
title: "Capability — erstklassige Möglichkeit"
description: "Das Capability-Primitiv: Jede architektonische Berechtigung ist ein Wert, bleibt bei der Komposition erhalten und ist orthogonal zum Kontextsystem."
slug: "/de/docs/architecture-types/primitives/capability"
locale: "de"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — erstklassige Möglichkeit {#capability-first-class-possibility}

Eine **Capability** ist eine erstklassige architektonische Berechtigung: ein Wert
vom Typ `Capability`, der explizit deklariert wird, über die Cog-Komposition
hinweg erhalten bleibt und zur Kompilierzeit geprüft wird. Capabilities beantworten
die Frage *„Was darf dieses Cog tun?“* — nicht *„Welche Provider müssen zur
Laufzeit verdrahtet werden?“* (das ist das
[Kontextsystem](../../language/context-system.md)) und nicht *„Welche
Berechnungseigenschaften trägt der Rumpf?“* (das sind die
[Berechnungseigenschaften](../../language/functions.md#purity-and-computational-properties)).

Die Orthogonalität dieser drei Achsen ist in
[Drei orthogonale Achsen](../orthogonality.md) dokumentiert. Diese Seite
konzentriert sich auf das Capability-Primitiv selbst.

## 1. Der Capability-Typ {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Neun Varianten decken die gesamte architektonische Berechtigungsoberfläche ab.
Jede Variante trägt genügend Nutzdaten, damit Auditoren zwei Capabilities
derselben Art unterscheiden können — `Read(File("./config"))` unterscheidet sich
von `Read(File("./users"))`.

Die unterstützenden Variantentypen beschreiben die *Ziele* jeder
Capability:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (Bibliotheksname, Symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // Fristdauer in Millisekunden

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix-Epochensekunden
    | AfterDuration(Int)     // Dauer in Millisekunden
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Die 12 `NetProtocol`-Varianten decken die kanonische Menge an
Wire-Protokollen ab, die ATS-V auf der Architekturebene verfolgt. Die
HTTP-Familie unterscheidet `Http` (HTTP/1.x) von `Http2` und `Http3`,
weil sich die Auditprüfungen gegenüber der deployten Konfiguration
unterscheiden — `Http2` trägt die Rapid-Reset-Fläche (CVE-2023-44487),
`Http3` führt QUIC-Transportaspekte ein, und `Http` (1.x) besitzt sein
eigenes Betriebsprofil. Die Varianten `WebSocket`, `Mqtt` und `Amqp`
decken bidirektionale Message-Queue-Protokolle ab, bei denen die
Richtungssemantik typischerweise `Bidirectional` ist.

## 2. Die beiden Slots — `exposes` vs. `requires` {#2-the-two-slots-exposes-vs-requires}

Das `Shape` eines Cogs trägt zwei unabhängig verfasste Einschränkungen:

- **`requires`** begrenzt die Capabilities, die die Komponente benötigt. Der Compiler
  vergleicht die inferierte Rumpf-Nutzung mit dieser Einschränkung. Eine erkannte
  Nutzung außerhalb einer expliziten Anforderung ist eine `AP-001 CapabilityEscalation`.
- **`exposes`** beschreibt Capabilities, die anderen Komponenten für die
  Komposition angeboten werden. Es gewährt dem Rumpf keine zusätzlichen Berechtigungen,
  und die Inferenz der Rumpf-Nutzung allein verifiziert diese angebotene Oberfläche nicht.

Ein ausgelassenes Feld erlegt dieser Oberfläche keine Einschränkung auf. Eine
explizite leere Liste schränkt sie darauf ein, leer zu sein. Metadaten wie
`foundation` oder `lifecycle` implizieren kein `requires: []`. Capability-Deklarationen
installieren keine Laufzeit-Kontext-Provider; das ist die Aufgabe von `provide` und
`using` im [Kontextsystem](../../language/context-system.md).

## 3. Capability-Erhaltung über die Komposition hinweg {#3-capability-conservation-across-composition}

Die strukturelle Kompositionsprüfung vergleicht die Anforderungen eines Konsumenten
mit den exponierten Capabilities eines Providers. Dies prüft die übergebenen
architektonischen Werte; es beweist für sich genommen nicht, dass die Implementierung
diese Capabilities liefert, dass ein Laufzeit-Provider installiert ist oder dass das
Ersetzen einer Komponente Verhalten und Ressourcenbesitz bewahrt.

Die Capability-Inferenz des Compilers propagiert Fakten separat durch aufgelöste
Aufrufe. Eine Hilfsfunktion privat zu machen entfernt ihre benötigten Capabilities
nicht. Nicht aufgelöste Aufrufe und offene Zeilen (open rows) bleiben in der Abfrage
sichtbar, und ihr Fehlen kann nicht aus einem unvollständigen Graphen geschlossen werden.
Eine fundierte Behauptung zur Implementierungskorrespondenz benötigt zudem Evidenz
für den ausgewählten Code, die Konfiguration und den Boundary-Vertrag.

## 4. Ergonomische Konstruktoren {#4-ergonomic-constructors}

In Verum-Code, der `Capability`-, `Boundary`- oder `ModuleShape`-Werte
programmatisch konstruiert (beispielsweise Verum-seitige Audit-Helfer,
Test-Fixtures oder Shape-Builder), ist wiederholtes Schreiben von
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` ausführlich.
Die Standardbibliothek liefert dreizehn **ergonomische Capability-Builder**
und zwei **`ExpirationPolicy`-Builder** in
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
welche die kanonischen `Capability`-Varianten direkt zurückgeben.

:::note{title="Attributsyntax vs. Bibliotheks-Builder"}
In `@arch_module(requires: [...], exposes: [...])`-Attributen parst der
Kernel-Parser (`verum_kernel::arch_parse::parse_capability`) **kanonische
`Capability.<Variant>(...)`-Konstruktorformen** direkt aus dem AST.
Verwenden Sie die kanonischen Konstruktoren innerhalb von
`@arch_module(...)`-Annotationen und die `capability_*`-Funktionen in
Verum-Code, der `Capability`-Werte auf Bibliotheksebene konstruiert.
:::

### 4.1 Netzwerk-Capability-Builder {#4-1-network-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Eingehendes HTTP/1.1 (Legacy-Clients) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Eingehendes HTTP/2 (Browser + moderne CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Eingehendes HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Ausgehendes HTTP (beliebige Version, abstrakt) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC-Server |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket-Server |

### 4.2 Persistenz-Capability-Builder {#4-2-persistence-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL-Verbindung (z. B. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Dateisystem- / Object-Store-URI (z. B. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka- / NATS- / Redis-Streams-Topic |

### 4.3 Spawn-Capability-Builder {#4-3-spawn-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Strukturiertes Nebenläufigkeits-Spawn (der kanonische Standard) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Langlebiger Daemon mit betreiberkontrolliertem Herunterfahren |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Worker mit expliziter Frist |

### 4.4 Zeitgebundene Capability-Builder {#4-4-time-bound-capability-builders}

| Builder | Äquivalente kanonische Form | Verwendung |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capability, die nach einer typisierten Dauer abläuft (Sitzungen, signierte URL-Leases) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Die zugrundeliegende `ExpirationPolicy`-Form zur direkten Verwendung mit `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Die zugrundeliegende `ExpirationPolicy`-Form für absolute Fristen |

### 4.5 Attributdeklaration vs. Bibliothekskonstruktion {#4-5-attribute-declaration-vs-library-construction}

Eine Moduldeklaration mit **kanonischen** Varianten-Konstruktoren in
`@arch_module(...)` (direkt von `arch_parse` geparst):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Konstruktion exakt derselben Capability-Liste in **Verum-Bibliothekscode**
unter Verwendung der ergonomischen Builder aus `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Beide erzeugen exakt dieselben kanonischen `Capability`-Variantenwerte.
Die seitenübergreifende Pin-Suite ([Seitenübergreifender Pin](../cross-side-pin.md),
über `pin_capability_variants_aligned`) fixiert die neun `Capability`-Varianten,
`capability_tag` und `CapabilitySchema` zwischen
`core/architecture/types.vr` und `verum_kernel`; die dreizehn
`capability_*`- und zwei `expiration_*`-Hilfs-Builder sind reine
Verum-Komfortkonstruktoren, die direkt auf diesen Varianten aufbauen.

### 4.6 Wann kanonische Varianten direkt zu verwenden sind {#4-6-when-to-use-canonical-variants-directly}

Drei Situationen erfordern oder bevorzugen die kanonischen Konstruktoren:

1. **`@arch_module(...)`-Attribute**: Der Kernel-Attributparser matcht
   kanonische `Capability.<Variant>(...)`-Konstruktorformen direkt.
2. **Pattern-Matching**: Ein Audit-Konsument, der `exposes` oder
   `requires` durchläuft, prüft gegen `Capability.Read(...)`,
   `Capability.Network(...)` usw.
3. **Ungewöhnliche Shapes**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` besitzt keinen Builder — kanonische
   Konstruktoren decken den gesamten `NetProtocol × NetDirection`-Raum ab.

## 5. Zeilenbasierte Capability-Inferenz {#5-row-based-capability-inference}

Der Compiler inferiert erforderliche Capabilities aus Funktionsrümpfen
durch zeilenbasierte transitive Analyse
(`verum_kernel::arch_capability_inference` und `phase_ats_v`):

- Direkte Aufrufe an Pfade, die in `canonical_ontology()` registriert sind
  (beispielsweise `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`),
  erzeugen `computed`-Capability-Atome.
- Aufrufkanten propagieren Zusammenfassungen transitiv über lokale
  Hilfsfunktionen (einschließlich wechselseitig rekursiver SCCs) und
  zuvor in derselben Sitzung kompilierte Module hinweg.
- Aufrufe über Protokollparameter tragen die `@max_shape(...)`-Schranke
  des Protokolls als `cited`-Fakt bei; nicht aufgelöste Aufrufziele und
  offene Callback-Zeilen werden explizit ausgewiesen statt geraten.

Wenn ein Modul `@arch_module(requires: [...])` verfasst, löst jede
inferierte Capability außerhalb dieses Pins
`ATS-V-AP-001 CapabilityEscalation` aus. Inspizieren Sie die inferierte
Oberfläche, verfasste Pins, Eskalationen, tote Rechte (`dead_rights`) und
nicht aufgelöste Aufrufe direkt über:

```bash
verum arch query --at src/avatar_store.vr --json
```

Siehe [ATS-V-2 Inference-First-Architektur](../ats-v2-direction.md#what-ships-today)
für den vollständigen Abfragevertrag.

## 6. Das Feld `consumes` {#6-the-consumes-field}

Unmittelbar neben `exposes` und `requires` auf `ModuleShape` steht
`consumes: List<Text>`, das begrenzte Ressourcen deklariert, die das Cog
verbraucht (wie Entropie- oder Rechenbudgets):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Während `requires` Capabilities aufführt, die für den Rumpf des Cogs
erlaubt sind, verfolgt `consumes` explizite Verbrauchseinträge. Um eine
freie String-Injektion in die nachgelagerte Abrechnung zu verhindern
(`AT-5`-Abschluss `kernel_arch_consumes_format_check`), MUSS jeder
Eintrag der kanonischen Grammatik genügen:

```text
<resource_kind>/<positive_int> <unit>
```

wobei `<unit>` eines von `{bytes, ops, ms, ns}` ist. Fehlerhaft
formatierte Einträge lösen
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025) mit
Schweregrad `Error` aus.

| Beispieleintrag | Bedeutung |
|-----------------|-----------|
| `"randomness/16384 bytes"` | 16 384 Bytes kryptografischer Zufälligkeit |
| `"compute/1000000 ops"` | 1 000 000 begrenzte Rechenoperationen |
| `"deadline/50 ms"` | 50 Millisekunden Fristbudget |
| `"timer/500 ns"` | 500 Nanosekunden Timer-Budget |

## 7. Capability — Eigenschaft — Kontext: die Orthogonalität {#7-capability-property-context-the-orthogonality}

Ein verbreitetes Missverständnis: „Capability ist dasselbe wie ein
Seiteneffekt, nur architektonisch aufgeschrieben.“ Das stimmt nicht. Die
drei Konzepte sind *orthogonal* und erfüllen unterschiedliche Rollen.

| Achse | Wo sie lebt | Wann sie geprüft wird | Kosten |
|-------|-------------|-----------------------|--------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | Kompilierzeit (Architektur) | 0 ns |
| **Eigenschaft (Property)** | `fn f(...) -> T {...}` trägt `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | Kompilierzeit (Funktionstyp) | 0 ns |
| **Kontext (Context)** | `using [Database, Logger]`-Klausel an `fn` | Kompilierzeit (DI-Signatur), Laufzeit (Lookup) | ~5–30 ns Lookup |

Eine Funktion kann gleichzeitig:

- Zu einem Cog gehören, dessen `requires`
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` erlaubt.
- Die Berechnungseigenschaften `{Async, Fallible, IO}` tragen (ihr Rumpf
  führt tatsächlich asynchrone I/O aus, die fehlschlagen kann).
- Den Kontext `using [Logger, MetricsSink]` erfordern (die Laufzeit muss
  diese Provider bereitstellen).

Jede der drei Achsen deckt einen anderen Aspekt ab:

- Eine Funktion, deren Rumpf Netzwerk-I/O außerhalb des verfassten
  `requires`-Pins ihres Cogs ausübt, ist eine
  `ATS-V-AP-001 CapabilityEscalation`.
- Eine `pure fn`, deren Rumpf I/O ausführt, ist ein
  Berechnungseigenschafts-Fehler (`E503`, abgefangen von der Typprüfung,
  nicht von ATS-V).
- Eine Funktion `using [Logger]`, deren Aufrufort keinen `Logger` mittels
  `provide` bereitstellt, ist ein Kontextauflösungsfehler (`E600`,
  abgefangen vom Kontextsystem, nicht von ATS-V).

Für die vollständige Diskussion siehe [Drei orthogonale Achsen](../orthogonality.md).

## 8. Substrukturelle Quantität {#8-substructural-quantity}

Die Multiplizität einer Capability — ob eine Bindung gelöscht, genau
einmal verwendet oder frei verwendet wird — wird *nicht* innerhalb der
`Capability`-Variante ausgedrückt. Verum trägt eine Quantitative
Type Theory (QTT)-Disziplin auf Bindungen über `@quantity(0 | 1 | omega)`:

| Quantität | Bedeutung |
|-----------|-----------|
| `0` | gelöscht (erased) — Bindung nur zur Kompilier-/Beweiszeit, null Laufzeitverwendungen |
| `1` | linear — Bindung muss genau einmal verwendet werden |
| `omega` | uneingeschränkt — Bindung darf frei verwendet werden (Standard) |

Eine Capability-*Bindung* erbt die Quantitätsdisziplin ihrer
Bindungsstelle. Eine lineare Capability — eine, die genau einmal ausgeübt
werden darf — wird unter `@quantity(1)` gebunden (Verstöße entsprechen
`AP-002 CapabilityLeak` und `AP-016 CapabilityDuplication` in
`verum_kernel::arch_anti_pattern`, die über Kernel-Tests/-Probes ausgeübt
werden und noch nicht in `PhaseInputs` oder `verum audit --arch-corpus`
verdrahtet sind). Der `Capability`-*Typ* selbst bleibt klein (neun
Varianten) und delegiert die Multiplizität an die bestehende
substrukturelle Oberfläche.

## 9. Capability und das Kontextsystem — die Brücke zwischen beiden {#9-capability-and-the-context-system-bridging-the-two}

Das Kontextsystem (`using [Database, Logger]`) ist Verums
Laufzeit-DI-Mechanismus; das Capability-Primitiv ist Verums
Architekturmechanismus zur Kompilierzeit. Sie kooperieren asymmetrisch:

```text
context    →  capability  : using [Database, Logger] motivates pinning those resources in requires
capability ↛  context     : declaring a capability does NOT install or imply a runtime provider
```

Ein Cog, dessen Funktionen auf `Database` und `Logger` aufbauen, hält
passende architektonische Pins in `@arch_module(requires: [...])` fest —
etwa `Capability.Read(ResourceTag.Database("main"))` und
`Capability.Read(ResourceTag.Logger)` — während Aufruforte
Laufzeitimplementierungen über `provide` bereitstellen.
Capability-Deklarationen synthetisieren niemals Laufzeit-Provider, und
`provide`-Blöcke zur Laufzeit weiten niemals den verfassten
`@arch_module(requires: [...])`-Pin eines Cogs aus.

## 10. Benutzerdefinierte Capabilities {#10-custom-capabilities}

Codebasen, die Capability-Tags über die acht eingebauten Varianten hinaus
benötigen, verwenden `Capability.CustomCapability(Text)` auf der
Verum-Seite (und `Capability.Custom("tag")` innerhalb von
`@arch_module(...)`).

Um den Angriffsvektor `AT-1` (`kernel_arch_capability_ontology_check` in
`core.architecture.anti_patterns`) zu schließen, sind benutzerdefinierte
Capability-Tags **keine** beliebigen ungeprüften Strings: Jedes in einer
`@arch_module(...)`-Deklaration verwendete benutzerdefinierte Tag muss in
der kanonischen Capability-Ontologie
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
oder einer korpuserweiterten Registry registriert sein. Die sieben
standardmäßig registrierten benutzerdefinierten Tags sind:

- `"logger"`, `"metrics"`, `"tracing"` (Beobachtbarkeit)
- `"config_read"`, `"config_admin"` (Konfiguration; `config_admin` setzt
  `transfers_privilege: true`)
- `"supervisor_spawn"` (strukturierte Nebenläufigkeits-Supervision)
- `"kernel_intrinsic"` (Aufruf von Kernel-Entladungen;
  `transfers_privilege: true`)

Nicht registrierte benutzerdefinierte Tags werden in der ATS-V-Phase
zurückgewiesen, statt stillschweigend als ungeprüfte Privilegien
durchzugehen.

## 11. Ausgearbeitetes Beispiel — Capability-Fluss {#11-worked-example-capability-flow}

Betrachten wir einen Drei-Cog-Stack:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

Die architektonischen Shapes:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // HINWEIS: exponiert KEIN Network — kapselt s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Was die Architekturprüfungen bestätigen:

1. `storage.s3_client` fixiert ausgehendes TCP in `requires` und bietet
   es in `exposes` an.
2. `app.avatar_store` komponiert mit `storage.s3_client` (dessen
   `exposes` die Anforderung für ausgehendes TCP erfüllt) und exponiert
   gegenüber vorgelagerten Aufrufern ausschließlich Lese-/Schreibzugriff
   auf die Datenbank, ohne `Network` erneut zu exponieren.
3. `app.web_handler` komponiert mit `app.avatar_store` (dessen `exposes`
   die Datenbankanforderungen von `web_handler` erfüllt) und exponiert
   eingehendes HTTP.

Ein Auditor liest die drei Shapes und erkennt die beabsichtigte
Capability-Kapselung über den gesamten Stack hinweg; `verum arch query`
verifiziert den Rumpf jedes Cogs gegen seinen verfassten `requires`-Pin.

## 12. Capability und Sicherheitsgrenzen {#12-capability-and-security-boundaries}

ATS-V-Capabilities sind eine *architektonische* Disziplin, keine Sandbox.
Sie sagen Auditoren, *was das Programm tun darf*; sie hindern für sich
allein kein bösartiges Cog daran, die Syscall-Schicht zu erreichen. Für
Laufzeit-Sandboxing siehe [security/regions](../../stdlib/security/regions.md)
und [security/labels](../../stdlib/security/labels.md), die eine
Laufzeit-Label-Flusskontrolle unter demselben Capability-Vokabular
implementieren.

Architektonische Capabilities und Laufzeit-Regionen arbeiten zusammen: Ein
Cog, das `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
deklariert und innerhalb einer Region läuft, die Netzwerkzugriff zur
Laufzeit entzieht, ist architektonisch wohltypisiert, *wird* aber bei der
Laufzeitprüfung anschlagen. Die beiden Schichten sind unabhängige
Qualitäts-Gates.

## 13. Querverweise {#13-cross-references}

- [Drei orthogonale Achsen](../orthogonality.md) — Capability /
  Eigenschaft / Kontext.
- [Boundary](./boundary.md) — was die Cog-Grenze überquert.
- [Shape](./shape.md) — der aggregierende Träger.
- [ATS-V-2 Inference-First-Architektur](../ats-v2-direction.md) —
  zeilenbasierte Capability-Inferenz und `verum arch query`.
- [Anti-Pattern AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-Pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Kontextsystem](../../language/context-system.md) — der Laufzeit-DI-Mechanismus,
  der Abhängigkeiten als Provider bereitstellt.
- [Funktionen — Reinheit und Berechnungseigenschaften](../../language/functions.md#purity-and-computational-properties) —
  das System der Berechnungseigenschaften auf Funktionsebene.
- [Sicherheits-Capabilities](../../stdlib/security/capabilities.md) — die
  Durchsetzung des Label-Flusses zur Laufzeit.
