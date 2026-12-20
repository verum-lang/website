---
sidebar_position: 4
title: Construire un service HTTP vérifié
description: Un mini raccourcisseur d’URL avec des types de raffinement, de la concurrence par nursery et du stockage injecté.
locale: "fr"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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

- Modéliser le domaine avec des types de raffinement (pas de simples chaînes).
- Injecter le stockage via le système de contextes afin que les tests puissent
  substituer une implémentation simulée.
- Servir les requêtes de manière concurrente avec un pool de travailleurs borné
  par `nursery`.
- Ajouter `@verify(formal)` au générateur de codes pour prouver qu’il respecte
  ses invariants.
- Écrire des tests d’intégration qui utilisent la véritable couche HTTP.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Types du domaine — des types qui prouvent {#2-domain-types-types-that-prove-things}

`src/domain.vr` :

```verum
mount core.text.Text;

/// Un code court : 6 à 10 caractères parmi [a-z0-9], sans ambiguïté (pas de 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// Une URL que nous acceptons de raccourcir : http(s), moins de 2048 caractères.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// La correspondance stockée.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Grâce à eux, les valeurs `Code` et `TargetUrl` transportent leurs invariants.
Une fonction acceptant `&Code` ne peut pas recevoir d’entrée « invalide » — le
compilateur impose la conversion à la frontière.

## 3. Le stockage — un protocole, pas un type concret {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr` :

```verum
mount core.context.*;
mount .self.domain.*;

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
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. Le générateur de codes — prouver l’absence de collisions {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr` :

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // exclut 0/o/1/l

/// Génération déterministe de code à partir d’une graine.
/// @verify(formal) prouve que le résultat est toujours un Code valide.
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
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
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. La couche HTTP {#6-the-http-layer}

`src/http.vr` :

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Raccourcir une URL — accepte un corps JSON `{"target": "..."}`.
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// Gestionnaire de redirection pour /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // au mieux (best-effort)
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// Router une requête vers le bon gestionnaire.
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. La boucle du serveur — avec concurrence bornée {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr` :

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // borne supérieure des tâches concurrentes

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` n’a ni `acquire_owned` ni d’acquisition asynchrone :
            // `acquire(&self)` est bloquant, et `acquire_guard(&self)` renvoie
            // un `SemaphoreGuard` qui se libère à sa destruction. Ce garde est
            // ce que vous conservez pendant toute la durée de la connexion.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // conservé pour la connexion
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // Plusieurs contextes à la fois : liaisons séparées par des virgules et UN
        // seul bloc. `in` introduit une portée pour UNE SEULE liaison
        // (`provide X = v in { … }`) ; il ne s’enchaîne pas, donc
        // `provide A = x in provide B = y in { … }` ne s’analyse pas.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Trois points à noter :

- **`Semaphore.new(MAX_INFLIGHT)`** borne les connexions concurrentes.
  Au-delà de 1024 disponibles, l’acquisition attend — contre-pression.
- **`nursery`** garantit qu’à l’arrêt chaque connexion acceptée se termine ou
  est annulée avant le retour de `serve()`.
- **`provide X = v in ...`** superpose les contextes au point d’entrée. Chaque
  fonction en aval les voit via `using [...]`.

## 8. Tests {#8-tests}

`src/tests.vr` :

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

Exécution :

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Remarquez la ligne `[verify]` : le routeur de capacités a délégué à la couche
SMT et prouvé que `codegen.generate` satisfait ses postconditions **à la
compilation**. Le test par propriétés effectue ensuite une vérification de
cohérence avec des entrées aléatoires.

## 9. L’exécuter {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# Dans un autre terminal
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Et ensuite {#10-what-s-next}

- **Stockage persistant** : écrivez un `PostgresStore` qui implémente le
  protocole `Store`. Aucune autre modification du code n’est nécessaire.
- **TLS** : enveloppez le `TcpListener` dans un `TlsAcceptor` (voir
  [net → TLS](/fr/docs/stdlib/net/tls/)).
- **Limitation de débit** : ajoutez un contexte `RateLimiter` ; le motif de
  permis détenu par sémaphore s’étend naturellement.
- **Observabilité** : ajoutez un contexte `Metrics` ; enregistrez la latence
  des requêtes avec `Instant.elapsed()`.

## Ce que vous avez appris {#what-you-learned}

- **Les types de raffinement comme frontières du domaine.** `Code` et
  `TargetUrl` rejettent les valeurs invalides dès la construction ; le code en
  aval ne revérifie jamais.
- **Les protocoles de contexte pour l’injection de dépendances.** Un seul
  protocole `Store`, une implémentation en mémoire pour les tests, à échanger
  pour la production — sans framework de simulation.
- **`@verify(formal)` avec invariants de boucle.** La postcondition du
  générateur de codes est prouvée par la couche SMT, et non simplement testée.
- **Concurrence structurée avec contre-pression.** `nursery` borne les durées
  de vie des tâches ; `Semaphore` borne la concurrence totale.

## Voir aussi {#see-also}

- **[Recettes serveur HTTP](/fr/docs/cookbook/http-server)** — une version plus petite.
- **[Tutoriel structure de données vérifiée](/fr/docs/tutorials/verified-data-structure)**
  — vérification SMT plus approfondie.
- **[Recettes de nursery](/fr/docs/cookbook/nursery)** — motifs de concurrence structurée.
