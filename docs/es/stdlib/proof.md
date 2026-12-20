---
sidebar_position: 2
title: proof
description: Paquetes de código portador de pruebas y reflexión de refinamientos — cada tipo público.
status: regression-only
locale: "es"
canonicalId: "stdlib/proof"
canonicalSha256: "dea312a186f00af0"
slug: "/es/docs/stdlib/proof"
---

# `core.proof` — Infraestructura de pruebas {#core-proof-proof-infrastructure}

Soporte en tiempo de ejecución para almacenamiento de paquetes de pruebas y reflexión. Dos archivos públicos; uno
heredado. Estos contenedores conservan artefactos; construir un paquete o adjuntar
`@verify(certified)` no constituye aceptación lógica. El verificador portable y el elaborador de
código fuente con ámbito son independientes de estos portadores en tiempo de ejecución; consulta el
[perfil de verificación](../verification/knowledge-systems.md).

El modelo más antiguo `core.verify.kernel_v0` de la biblioteca también es distinto del núcleo
nativo. Sus rutinas inacabadas de sustitución/reducción no deben interpretarse
como una implementación verificada ni como una prueba de solidez del núcleo de producción.

| Archivo | Qué contiene |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, `BundleCert`, operaciones de paquete |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, representación de reflexión en SMT-LIB |
| `contracts_old.vr` | maquinaria de contratos heredada (interna; reemplazada por lógica de Hoare en `verum_verification`) |

---

## Código portador de pruebas — `pcc.vr` {#proof-carrying-code-pcc-vr}

El paquete de pruebas al estilo de Necula: un módulo VBC (Verum Bytecode) puede transportar certificados
para los objetivos SMT que descargó su compilación, de modo que los consumidores posteriores
puedan reverificar las pruebas sin invocar al compilador completo.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 del objetivo SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // objetivo SMT-LIB renderizado
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // término de prueba nativo del solver (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type BundleCert is { hash: GoalHash, cert: ProofCertificate };

type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

// superficie v0.1 (autoritativa — ver core/proof/pcc.vr)
public fn empty_bundle(compiler_version: Text, source_path: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
```

Las estadísticas acumuladas están disponibles en el propio paquete a través de
`b.metadata.certificate_count` y `b.metadata.total_duration_ms`
— el constructor `empty_bundle` las inicializa y `bundle_add`
las incrementa en cada inserción, por lo que los llamadores no necesitan un
descriptor de acceso separado. La semántica de fusión (combinar dos paquetes) se
difiere a una versión futura — hoy los llamadores pliegan
`bundle_add` sobre la lista `certificates` del segundo paquete.

### Ejemplo {#example}

```verum
let mut bundle = empty_bundle("verum-0.32", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    duration_ms = 3,
    timestamp = "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(bundle.clone(), "g/binary_search/postcond#1") {
    Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    None    => print("no certificate found"),
}
```

### Incrustación en VBC {#embedding-into-vbc}

`verum_vbc` serializa un `ProofBundle` en la sección
`proof_certificates` del archivo VBC cuando `@verify(certified)` está activo.
Un consumidor puede:

- **confiar** en el certificado y omitir la verificación;
- **reverificar** sin conexión reinyectando `cert.goal_text` + `cert.proof_object`
  en el `solver` nombrado;
- **rechazar** si el paquete falta o no es válido.

---

## Reflexión de refinamientos — `reflection.vr` {#refinement-reflection-reflection-vr}

Permite que los predicados puros definidos por el usuario aparezcan como definiciones en el solver
SMT. La **puerta de solidez** garantiza que solo las funciones puras,
de una sola expresión y cerradas sean reflejables — el compilador deja
sin interpretar el resto.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;
```

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Una función es reflejable si y solo si se cumplen las tres condiciones. Razones típicas
de fallo: llamadas a E/S, recursión no estructural sin una
medida decreciente, variables libres capturadas del entorno.

### Representación en SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emite `(declare-fun NAME (S₁ … Sₙ) S)` — una
  declaración de función no interpretada.
- `to_smtlib_axiom` emite `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — o `(assert (= (NAME) BODY))` para
  funciones nularias. Una ecuación cuantificada universalmente en lugar de
  una definición recursiva, de modo que el solver permanezca en fragmentos
  de primer orden sin necesitar soporte para `define-fun-rec`.

### Ejemplo {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// El compilador genera el ReflectedFunction equivalente:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// La forma de axioma es lo que ve el solver:
let ax = to_smtlib_axiom(r);
```

Ahora `Sorted<Int> is List<Int> { is_sorted(self) }` es un tipo de refinamiento
utilizable, con `is_sorted` como un predicado con nombre que el solver SMT puede
desplegar bajo demanda.

---

## Referencias cruzadas {#cross-references}

- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)** — superficie de usuario.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — DSL de teoremas / lemas que produce estos certificados.
- **[Arquitectura → integración SMT](/es/docs/architecture/smt-integration)** — cómo el solver consume estos tipos.
- **[Arquitectura → bytecode VBC](/es/docs/architecture/vbc-bytecode)** — la sección `proof_certificates` de un archivo VBC.
