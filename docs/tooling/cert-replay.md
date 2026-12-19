---
sidebar_position: 20
title: SMT certificate inspection
description: "Verum documentation: SMT certificate inspection."
---

# SMT certificate inspection

`verum cert-replay` inspects SMT certificate formats and collects adapter results. The kernel-only adapter checks the body hash, recognized theory, syntax and registered rule names. It does **not** verify the logical validity of each inference from its premises to its conclusion. Its successful result is `StructuralOnly`, not `Accepted`.

A certificate can contain a false conclusion and a freshly computed, perfectly matching hash. Likewise, recognizing the name `refl` does not establish that the two terms in its conclusion are equal. Integrity and rule-name coverage are useful diagnostics, but neither removes an SMT solver from the trusted computing base.

For native proof terms use [native judgment replay](./native-proof-replay.md), which checks an exact statement using both Verum native checkers.

## Commands

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` and `cross-check` always retain the kernel inspection result. Both return a nonzero exit status when only structural evidence is available, including `cross-check` without `--require-consensus`. Reports remain available in plain text, JSON and Markdown on failure. Missing requested adapters or tools also prevent success; removing `--require-consensus` does not bypass these requirements.

External inference replay adapters are not implemented. Selecting Z3, CVC5, veriT, OpenSMT or MathSAT produces an `Error` naming the absent adapter. Installing a solver executable does not implement the adapter. Test doubles exist only in unit-test builds and cannot be selected by the CLI. Listing a backend or format does not imply semantic replay support.

## Result authority

| Outcome | Meaning |
| --- | --- |
| `StructuralOnly` | Integrity and syntax inspected; inference validity not established. |
| `Accepted` | The selected adapter reports successful replay. Its implementation and trust boundary must be identified. |
| `Rejected` | Inspection or replay rejected the artifact; inspect the diagnostic stage. |
| `ToolMissing` | The requested adapter could not run. |
| `Error` | Replay did not produce a usable result. |

Native theorem certification requires a well-formed statement, a proof term checked against it, explicit assumptions and a faithful elaboration from the source. Cross-format certification additionally requires a statement-preserving translation and actual checking by the destination system. Neither a certificate filename nor a successful export command establishes these obligations.
