---
sidebar_position: 4
title: Construire un service HTTP vérifié
description: Un mini raccourcisseur d’URL avec des types de raffinement, de la concurrence par nursery et du stockage injecté.
locale: "fr"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/fr/docs/tutorials/http-service"
---

# Construire un service HTTP vérifié {#build-a-verified-http-service}

**Durée : 60 minutes. Prérequis : [Hello, World](/fr/docs/getting-started/hello-world),
[Recette de serveur HTTP](/fr/docs/cookbook/http-server), [Motifs de raffinement](/fr/docs/cookbook/refinements).**

:::caution{title="Couverture du backend"}

Le drapeau atomique partagé de vidange est couvert par des vérifications
d’interpréteur et de récepteur natif. Cela n’établit pas l’ensemble du cycle de
vie du serveur. Le traitement des requêtes, les délais d’expiration,
l’annulation et le nettoyage des ressources doivent être vérifiés sur le backend
sélectionné ; le nettoyage des gardes natifs reste incomplet. Voir
[Listener](/fr/docs/stdlib/net/weft/listener) et
[couverture du backend asynchrone](/fr/docs/stdlib/async).

:::

Nous allons construire `shortl` — un raccourcisseur d’URL. Il accepte une URL
via POST, l’enregistre sous un code court et redirige les visiteurs de
`/s/<code>` vers l’URL d’origine. En chemin, nous allons :

- Modéliser le domaine avec des types de raffinement (pas de chaînes brutes).
- Injecter le stockage via le système de contextes afin que les tests puissent
  substituer une implémentation simulée.
- Servir les requêtes de manière concurrente avec une concurrence de connexions
  bornée et un arrêt progressif géré par `nursery`.
- Ajouter `@verify(formal)` au générateur de codes pour prouver que chaque code
  généré satisfait ses invariants.
- Écrire des tests sous `tests/` qui exercent le stockage et les gestionnaires HTTP.

## 1. Initialisation {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml` :

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Tous les modules utilisés ici sont fournis dans `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Types du domaine — des types qui prouvent {#2-domain-types-types-that-prove-things}

`src/domain.vr` :

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Un code court : 6 à 10 caractères parmi [a-z0-9], sans ambiguïté (pas de 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// Une URL que nous acceptons de raccourcir : http(s), moins de 2048 octets.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// La correspondance stockée.
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

Grâce à ces raffinements, les valeurs `Code` et `TargetUrl` transportent leurs
invariants. `Text.matches` est un itérateur de sous-chaînes simples ; les
vérifications par expression régulière utilisent donc `Regex.is_match` (via
`rx#"..."` ou `Regex.new`). Une fonction acceptant `&Code` ne peut pas recevoir
d’entrée non vérifiée — la validation a lieu une seule fois à la frontière.

## 3. Le stockage — un protocole, pas un type concret {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr` :

```verum
mount self.domain.{Code, Link};

/// Stockage pour le raccourcisseur d’URL — abstrait afin de pouvoir changer
/// d’implémentation (en mémoire / Postgres / Redis) sans toucher
/// à la couche de service.
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Le générateur de codes — prouver la validité {#4-the-code-generator-prove-validity}

`src/codegen.vr` :

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // exclut 0/o/1/l

/// Génération déterministe de code à partir d’une graine.
/// @verify(formal) prouve que le résultat est toujours un Code valide.
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // compilateur : out est un Code valide d’après les invariants
}
```

Les clauses `invariant` permettent au solveur SMT de prouver les
postconditions. Chacune capture un fait qui reste vrai à chaque itération de la
boucle ; combinées avec la condition de sortie, elles impliquent
`result.len() == length` et le prédicat d’expression régulière.

## 5. Un stockage en mémoire (pour les tests et le dev local) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr` :

```verum
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` est synchrone ; gardez la portée du verrou
        // courte et ne conservez jamais un garde de verrou à travers un `.await`.
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. La couche HTTP {#6-the-http-layer}

`src/http.vr` :

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// Raccourcir une URL — accepte un corps JSON `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // Construire du JSON dynamique avec `JsonValue` + `stringify` (le littéral
    // étiqueté `json#` émet un modèle littéral et n’interpole pas `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Gestionnaire de redirection pour /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // au mieux (best-effort)
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// Router une requête Weft vers le gestionnaire correspondant.
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// Adaptateur `Handler` Weft qui délègue à `route`.
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. La boucle du serveur — avec concurrence bornée {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr` :

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // borne supérieure des connexions concurrentes

/// Fournisseur `Clock` de production adossé à `Instant`, `SystemTime` et `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` est synchrone ; utilisez `Time.sleep` plutôt que le futur
        // paresseux `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Fournisseur `Logger` minimal sur stdout pour `core.context.standard.Logger`.
public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // Surveille Ctrl+C et déclenche l’arrêt du serveur.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Exécute la boucle d’acceptation et de répartition HTTP/1.1 jusqu’à annulation.
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // `provide` multi-contextes : les liaisons séparées par des virgules partagent un seul bloc.
        // (`in` introduit une portée pour une seule liaison uniquement.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Trois points à noter :

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** plafonne les connexions
  concurrentes en vol via le `ConnectionLimiter` de Weft (pour les boucles
  synchrones personnalisées sur `TcpListener.bind` — qui est synchrone —
  `core.sync.Semaphore.acquire_guard()` fournit un permis RAII bloquant).
- **`nursery`** garantit que la tâche de surveillance des signaux et la boucle
  du serveur partagent une durée de vie bornée afin que l’arrêt vidange
  proprement les connexions avant le retour de `serve()`.
- **`provide A = x, B = y { ... }`** lie plusieurs contextes pour une seule
  portée lexicale ; chaque fonction en aval déclare ce dont elle a besoin via
  `using [...]`.

## 8. Tests {#8-tests}

`verum test` découvre les fonctions de premier niveau `@test` et `@property`
dans les fichiers sous `tests/`. Placez les tests dans `tests/shortl_test.vr` :

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

Exécutez les tests et la vérification formelle :

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify` envoie `codegen.generate` au solveur SMT et prouve ses
postconditions **à la compilation**. `verum test` exécute ensuite les tests
unitaires et les tests par propriétés (256 cas générés par défaut par `@property`).

## 9. L’exécuter {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# Dans un autre terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Et ensuite {#10-what-s-next}

- **Stockage persistant** : écrivez un `PostgresStore` qui implémente le
  protocole `Store`. Aucune autre modification du code n’est nécessaire.
- **TLS** : passez un `TlsConfig.server()` à `server.serve_tls(tls)` (voir
  [net → TLS](/fr/docs/stdlib/net/tls/)).
- **Limitation de débit** : ajoutez un contexte `RateLimiter` ou des limites
  par IP via `ListenerConfig.with_per_ip_max`.
- **Observabilité** : enveloppez `ShortlHandler` dans `MetricsLayer` depuis
  `core.net.weft.metrics` pour enregistrer le nombre de requêtes et les
  histogrammes de latence.

## Ce que vous avez appris {#what-you-learned}

- **Les types de raffinement comme frontières du domaine.** `Code` et
  `TargetUrl` rejettent les valeurs invalides dès la construction ; le code en
  aval ne revérifie jamais.
- **Les protocoles de contexte pour l’injection de dépendances.** Un seul
  protocole `Store`, une implémentation en mémoire pour les tests, à échanger
  pour la production — sans framework de simulation.
- **`@verify(formal)` avec invariants de boucle.** La postcondition du
  générateur de codes est prouvée par `verum verify`, et non simplement testée.
- **Concurrence structurée avec charge bornée.** `WeftApp` plafonne les
  connexions en vol et `nursery` délimite l’arrêt progressif.

## Voir aussi {#see-also}

- **[Recettes serveur HTTP](/fr/docs/cookbook/http-server)** — une version plus petite.
- **[Tutoriel structure de données vérifiée](/fr/docs/tutorials/verified-data-structure)**
  — vérification SMT plus approfondie.
- **[Recettes de nursery](/fr/docs/cookbook/nursery)** — motifs de concurrence structurée.
