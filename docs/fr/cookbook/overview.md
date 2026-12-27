---
sidebar_position: 1
title: Livre de recettes
description: "Recettes orientées tâches — du code réel pour les tâches Verum courantes."
slug: "/fr/docs/cookbook"
locale: "fr"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Livre de recettes {#cookbook}

Des recettes courtes et ciblées pour ce que vous faites réellement. Chaque
recette est autonome — copiez-la dans votre projet comme point de départ.

Vous cherchez des projets guidés plus longs ? Consultez **[Tutoriels](/fr/docs/tutorials)**.

## Démarrage rapide {#quick-start}

Chaque recette du livre de recettes est autonome et exécutable avec `verum run` :

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Importer des données {#getting-data-in}

- **[Lire un fichier ligne par ligne](/fr/docs/cookbook/file-io)** — `BufReader`,
  variantes asynchrones, écriture sûre.
- **[Analyser et valider du JSON](/fr/docs/cookbook/json)** — analyse
  stricte à l’exécution en `JsonValue`, décodage explicite d’enregistrements
  typés, gestion d’erreurs et JSON Lines.
- **[Valider aux frontières](/fr/docs/cookbook/validation)** — types de
  raffinement aux limites du système ; réponses d’erreur typées.
- **[Expressions régulières](/fr/docs/cookbook/regex)** — compilation de motifs
  avec `Regex.new`, extraction de correspondances et de captures, remplacement
  et découpage.

## Communiquer avec l’extérieur {#talking-to-the-world}

- **[Client HTTP](/fr/docs/cookbook/http-client)** — réponses typées,
  nouvelles tentatives, configuration TLS.
- **[Serveur HTTP](/fr/docs/cookbook/http-server)** — serveur typé minimal
  avec routage, injection de dépendances par contextes et bouchons de test.
- **[Sockets TCP](/fr/docs/cookbook/tcp)** — serveur d’écho, cadrage des messages,
  gestion de la demi-fermeture.
- **[Résolutions DNS](/fr/docs/cookbook/dns)** — enregistrements A/AAAA, SRV, MX,
  délais d’expiration.
- **[Client QUIC](/fr/docs/cookbook/quic-client)** — annonce client QUIC et
  paramètres de transport.
- **[Serveur QUIC](/fr/docs/cookbook/quic-server)** — paramètres de transport
  serveur QUIC et API d’écoute.
- **[Client HTTP/3](/fr/docs/cookbook/h3-client)** — réglages `H3Client`,
  requêtes et réponses sur QUIC.
- **[Serveur HTTP/3](/fr/docs/cookbook/h3-server)** — point d’accès UDP avec
  rappel ou gestionnaire HTTP/3 asynchrone.

## Exécuter du code {#running-code}

- **[Bases asynchrones](/fr/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, annulation.
- **[Canaux](/fr/docs/cookbook/channels)** — MPSC, diffusion, envoi unique
  avec contre-pression.
- **[Générateurs](/fr/docs/cookbook/generators)** — itérateurs synchrones `fn*`
  et asynchrones `async fn*`.
- **[Concurrence structurée avec `nursery`](/fr/docs/cookbook/nursery)** —
  récupération parallèle, parallélisme borné, sémantique d’annulation.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives,
  disjoncteurs, politiques de supervision.
- **[Ordonnanceur](/fr/docs/cookbook/scheduler)** — boucles `TimerInterval` et
  `Interval`, temporisateurs avec gigue, planifications `CronExpr` et tas
  d’échéances.

## Collections et état {#collections-state}

- **[Idiomes sur les collections](/fr/docs/cookbook/collections)** — regroupement,
  comptage, tri, motifs `Map.entry`.
- **[Mutabilité interne](/fr/docs/cookbook/interior-mutability)** — arbre de
  décision `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Partager un état entre tâches](/fr/docs/cookbook/shared-state)** —
  `Shared<T>`, atomiques, `Mutex<T>`, `RwLock<T>` et acteurs à base de canaux.
- **[Propriété partagée](/fr/docs/cookbook/shared-ownership)** — sémantique de
  `Shared<T>`, rupture des cycles avec `Weak<T>`.

## Des types qui prouvent des propriétés {#types-that-prove-things}

- **[Motifs de raffinement](/fr/docs/cookbook/refinements)** — positif / non nul /
  dans un intervalle, collections indexées par la longueur, texte validé par motif,
  raffinements inter-paramètres.
- **[Tableaux sûrs par la forme](/fr/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` avec vérifications de dimensions à la
  compilation et `DynTensor<T>` à forme dynamique.
- **[Preuves `calc`](/fr/docs/cookbook/calc-proofs)** — raisonnement équationnel
  à l’intérieur d’un corps de fonction.
- **[Ajouter `@verify(formal)`](/fr/docs/cookbook/adding-verification)** —
  promouvoir des vérifications à l’exécution en invariants prouvés par SMT.
- **[Prédicats adaptés à la réflexion](/fr/docs/cookbook/logic-functions)** —
  écrire des fonctions pures que le vérificateur déplie automatiquement.
- **[Déboguer les échecs SMT](/fr/docs/cookbook/smt-debug)** — diagnostics de
  contre-exemples, délais d’expiration, escalade de stratégie.
- **[Raisonnement OWL 2](/fr/docs/cookbook/owl2-reasoning)** — classification
  d’ontologie, vérification de cohérence, `count_o` et aller-retour en
  Functional-Style Syntax.

## Mémoire {#memory}

- **[Les références en pratique](/fr/docs/cookbook/references)** — quand utiliser
  `&T` vs `&checked T` vs `&unsafe T`.
- **[Arènes](/fr/docs/cookbook/arenas)** — `GenerationalArena`, instantanés et
  réinitialisation en masse, `MemStackAllocator` et contextes d’allocation de
  portée.

## Métaprogrammation {#metaprogramming}

- **[Écrire un `@derive(...)`](/fr/docs/cookbook/write-a-derive)** — présentation
  complète de `@derive(DisplayAll)` et `@derive(Getters)`.

## Systèmes {#systems}

- **[Outil CLI](/fr/docs/cookbook/cli-tool)** — applications et sous-commandes
  `core.cli`, fichiers de configuration TOML, chaînes d’erreurs, codes de sortie
  et indicateurs rotatifs.
- **[TUI avec la boucle Elm](/fr/docs/cookbook/tui)** — cadre terminal en 7 couches,
  scènes, gestion des événements.
- **[FFI](/fr/docs/cookbook/ffi)** — appeler des bibliothèques C, contrats de
  frontière, transfert de propriété.
- **[Scripts shell](/fr/docs/cookbook/shell-scripting)** — échappement sûr par
  les types, concurrence structurée et DSL de commandes typés.

## Tests et linting {#testing-linting}

- **[Recettes de tests](/fr/docs/cookbook/testing-recipes)** — tests `@property`,
  `@test_case`, contextes simulés, `catch_unwind` et références de benchmarks.
- **[Recettes pour le linter](/fr/docs/cookbook/linter-recipes)** — baselines,
  hooks pré-commit, contrôles réservés aux PR et règles AST personnalisées.

## Voir aussi {#see-also}

- **[Tutoriels](/fr/docs/tutorials)** — projets guidés complets pour un
  raccourcisseur d’URL, un combinateur d’analyseurs, une structure de données
  vérifiée, un pipeline ETL et un classifieur MNIST.
- **[Guides](/fr/docs/guides/best-practices)** — FAQ, performance, sécurité,
  dépannage.
