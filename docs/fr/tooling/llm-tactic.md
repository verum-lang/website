---
sidebar_position: 17
title: "Protocole de tactiques LLM"
description: "Documentation Verum : Protocole de tactiques LLM."
locale: "fr"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "baee186b09bdc21f"
slug: "/fr/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Proposeur de preuves LLM à sécurité intrinsèque (style LCF) {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum est le premier assistant de preuve où l’assistance par LLM est
garantie saine *par construction*. Un LLM peut proposer des séquences de
tactiques pour n’importe quel but, mais la proposition est **toujours
revérifiée par le noyau** avant d’être validée. Si le noyau rejette une
quelconque étape, la proposition est écartée et la piste d’audit
enregistre le rejet.

Le LLM ne court-circuite jamais le noyau. C’est le principe LCF,
généralisé : chaque terme est vérifié par le noyau, quel que soit
l’auteur ou le mécanisme qui l’a proposé.

## Modèle mental {#mental-model}

Le protocole comporte quatre éléments :

1. **Résumé du but** — une projection typée de l’état de preuve ciblé
   (nom du théorème + proposition + hypothèses + lemmes dans la portée
   + historique récent des tactiques + axiomes de framework dans la
   portée).
2. **Adaptateur LLM** — propose une séquence de tactiques pour le but.
   Renvoie l’identifiant du modèle + un hachage de l’invite + un hachage
   de la complétion + la séquence de tactiques analysée.
3. **Vérificateur du noyau** — revérifie chaque étape proposée par
   rapport au but. Sécurité par fermeture en cas d’échec (*fail-closed*) :
   toute étape dont le vérificateur ne peut *prouver* la correction est
   rejetée.
4. **Piste d’audit** — journal d’événements en ajout seul indexé par
   l’identifiant du modèle + le hachage de l’invite + le hachage de la
   complétion, afin que chaque preuve soit reproductible depuis le
   journal.

`verum llm-tactic propose` orchestre un tour complet du protocole de
bout en bout.

## Référence des sous-commandes {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Exécute un tour : demande à l’adaptateur configuré une séquence de
tactiques ; revérifie chaque étape avec le noyau ; émet le verdict.

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Une proposition invalide :

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' …
```

(Le rejet par le noyau produit un code de sortie non nul ; la CI
intercepte cela automatiquement.)

### `audit-trail` {#audit-trail}

Lit chaque événement enregistré sur disque :

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Chaque événement transporte **model_id + prompt_hash + completion_hash**
afin que la preuve soit reproductible : réexécuter l’adaptateur avec la
même invite devrait produire la même complétion, que le noyau revérifie
à l’identique.

### `models` {#models}

Liste les adaptateurs disponibles :

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Les quatre types d’événements {#the-four-event-kinds}

Chaque tour du protocole produit 1 à 2 événements d’audit :

| Événement | Quand |
|---|---|
| `LlmInvoked` | L’adaptateur a été interrogé et a renvoyé une proposition (quel que soit le résultat du noyau). |
| `KernelAccepted` | Le noyau a revérifié chaque étape avec succès. |
| `KernelRejected` | Le noyau a rejeté au moins une étape (contient `failed_step_index` + `reason`). |
| `ProtocolError` | L’adaptateur lui-même a renvoyé une erreur (transport / configuration / refus). |

Les tours réussis émettent `LlmInvoked` + `KernelAccepted`. Les tours
rejetés émettent `LlmInvoked` + `KernelRejected`. Les échecs
d’adaptateur émettent uniquement `ProtocolError`.

## Contrat de validation — `verum llm-tactic propose` {#validation-contract}

| Règle | Erreur |
|---|---|
| `--theorem` vide | `--theorem must be non-empty` |
| `--goal` vide | `--goal must be non-empty` |
| `--format` différent de `plain`/`json` | `--format must be 'plain' or 'json'` |
| `--lemma` malformé (sans `:::`) | `--lemma must be 'name:::signature'` |
| `--hyp` malformé (sans `:`) | `--hyp must be 'name:type'` |
| Le noyau a rejeté la proposition | code de sortie non nul, `kernel rejected the LLM proposal` |

## Persistance {#persistence}

Par défaut, la piste d’audit reste en mémoire pendant la durée d’un appel
à `propose`. Passez `--persist` pour écrire les événements sur disque :

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Sans `--audit`, le chemin par défaut est
`target/.verum_cache/llm-proofs.jsonl` (relatif au répertoire du
manifeste du projet).

## Le contrat fail-closed {#the-fail-closed-contract}

L’invariant fondamental du protocole : **le verdict du noyau fait foi**.
Peu importe ce que le LLM propose, peu importe ce que dit la piste
d’audit, le seul moyen d’intégrer une séquence de tactiques dans le corps
de votre preuve est que le noyau accepte chaque étape.

Cela signifie que :

- Un LLM défaillant (hallucinant des tactiques inexistantes) produit
  toujours des événements `KernelRejected`. Le corps de la preuve reste
  inchangé.
- Un adaptateur malveillant (tentant d’injecter `apply axiom_of_choice`
  pour prouver `False`) ne peut réussir que si `axiom_of_choice` est
  déjà une citation de framework légitime dans la portée — auquel cas
  l’utilisateur assume la responsabilité de cette confiance.
- Une panne réseau (LLM cloud inaccessible) produit un événement
  `ProtocolError`. Le corps de la preuve reste inchangé ; l’utilisateur
  peut réessayer ou changer d’adaptateur.

Dans tous les modes de défaillance, **le noyau est la source de vérité**.

## Local vs cloud {#local-vs-cloud}

La V0 embarque deux adaptateurs de référence (`mock` pour les tests,
`echo` pour les séquences fournies à la main). Les adaptateurs de
production s’intègrent via la même interface de trait :

- **Local sur appareil** — intégration de style `llama.cpp`, entièrement
  hors ligne. Adapté aux preuves sensibles qui ne peuvent pas quitter la
  machine de l’utilisateur.
- **Cloud** — adaptateur HTTP optionnel avec configuration de clé API
  via `verum.toml [llm]`. La piste d’audit capture l’identifiant du
  modèle + le hachage de l’invite + le hachage de la complétion afin
  que la preuve reste reproductible sans partager l’invite elle-même.

Chaque adaptateur passe par la **même** revérification par le noyau ; vous
obtenez donc la même garantie de sûreté, que la preuve ait été proposée
par GPT-4o, un Llama local à 7 milliards de paramètres ou une indication
fournie manuellement.

## Utilisation en CI {#ci-usage}

Figez le nombre d’événements de la piste d’audit pour un corpus de
tests de non-régression afin qu’une future régression de LLM apparaisse
immédiatement :

```bash
# Après avoir exécuté `verum verify` sur le corpus avec LLM-tactic activé :
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

La piste d’audit sert également de base pour l’**audit de l’historique
des preuves** : un relecteur peut exécuter `verum llm-tactic audit-trail`
pour voir exactement quelles étapes ont été proposées par quel modèle,
permettant des décisions de confiance éclairées sur les preuves assistées
par LLM dans le corpus.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — la
  surface de combinateurs que toute tactique proposée doit respecter.
- **[Assistance à la rédaction de preuves](/fr/docs/tooling/proof-drafting)** —
  parcours de suggestions classées sans LLM ; utile pour les panneaux de
  survol d’IDE lorsque vous ne souhaitez pas de modèle dans la boucle.
- **[Réparation de preuves](/fr/docs/tooling/proof-repair)** — lorsque le
  noyau rejette, demandez au moteur de réparation des correctifs
  structurés et classés.
- **[Vérification → contre-exemples](/fr/docs/verification/counterexamples)**
  — lorsque SMT renvoie SAT sur une étape rejetée par le noyau, le
  modèle constitue le détail de l’échec.
