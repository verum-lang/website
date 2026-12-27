---
sidebar_position: 9
title: Límites de confianza del núcleo
description: "El verificador dual independiente verum_proof (verum-native/1), el límite fuera de proceso de verum_source_proof, la infraestructura más amplia CoreTerm de verum_kernel y las garantías exactas de la reproducción de certificados, las atestaciones de solucionadores y los registros de auditoría."
locale: "es"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/es/docs/architecture/trusted-kernel"
---

# Límites de confianza del núcleo {#kernel-trust-boundaries}

Verum separa la construcción de pruebas de la verificación de pruebas. El límite es
un contrato ejecutable: un verificador concreto acepta un término concreto
bajo un tipo concreto. Tres crates distintos conforman la pila de verificación —
`verum_proof`, `verum_source_proof` y `verum_kernel` — y nombrar únicamente un
crate no identifica qué contrato de confianza se ha ejercido.

El objetivo arquitectónico es un lenguaje de sistemas en el que las pruebas, los
programas ejecutables y las suposiciones explícitas permanezcan conectados. Una conexión
fiable exige distinguir las siguientes superficies.

| Superficie | Crate | Entrada y autoridad | Qué establece la aceptación |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | JSON estricto `Judgment` (`profile`, `statement`, `certificate`), verificado por **ambos** `proof_checker` (sustitución + WHNF) y `proof_checker_nbe` (NbE) | Ambos algoritmos aceptan el `Term` cerrado con `statement == claimed_type` bajo el fundamento seleccionado (`Intensional` o `FunctionExtensionality` opcional) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | El mismo juicio `verum-native/1` en un proceso hijo aislado con límites `setrlimit` del sistema operativo y supervisión de tiempo de reloj real | El mismo veredicto del verificador dual, más un `WorkerReceipt` verificado que aísla las entradas no confiables del proceso anfitrión |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` estricto (`verum-source-pi-id/1` o `verum-source-finite/1`), analizado sintácticamente mediante `verum_fast_parser` y elaborado a un juicio `verum-native/1` en un trabajador aislado | Los bytes UTF-8 exactos y los rangos de código fuente coinciden con los enlaces SHA-256, la decodificación acotada aplica los presupuestos de envoltura JSON y `AdmissionLimits`, y el juicio elaborado supera `verum_proof`; **no** certifica el descenso del compilador ni la ejecución nativa |
| `proof_checker::Certificate::verify` y `proof_checker_nbe::verify_certificate` | `verum_proof` (reexportado por `verum_kernel`) | `Term` cerrado y `claimed_type` | Verificación directa mediante un único algoritmo sobre funciones dependientes, pares, tipos de identidad, tipos de datos de primer orden/indexados y definiciones locales |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` con nombres más amplio, contexto y registros de axiomas/inductivos | Aceptación bajo las reglas y suposiciones registradas de esa API |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Envoltorio `SmtCertificate` y hash de obligación esperado | Comprobaciones del envoltorio y asociación de objetivos, seguidas de un rechazo explícito (`KernelError::UnsupportedSmtCertificate`) hasta que exista una reconstrucción verificada regla por regla |
| Registros de auditoría y `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifiestos de reglas, citas y requisitos declarados | Inspección estructural y registros de procedencia (`StructuralOnly`), distintos de la reproducción de teoremas `Discharged` |

Fuentes:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Inicio rápido {#quick-start}

Ejecute un teorema aritmético cerrado verificado sin axiomas externos junto con su función ejecutable `main`:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Dónde se sitúa el núcleo {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Declaración fuente de Verum"] --> SP["verum_source_proof<br/>(trabajador aislado: pi-id/1 o finite/1)"]
    SP --> C["Judgment verum-native/1 cerrado"]
    P["Productor directo de certificados"] --> C
    C --> ADM["verum_proof::admission<br/>(decodificación estricta + límites estructurales)"]
    ADM --> A["proof_checker (sustitución + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(ambos deben coincidir)"]
    B --> V
    S["Resultado del solucionador SMT + SmtCertificate"] --> R["verum_kernel: comprobaciones de envoltorio + hash"]
    R --> W["Rechazado: UnsupportedSmtCertificate"]
    F["Declaraciones y manifiestos del marco"] --> T["VerificationVerdict::StructuralOnly"]
```

En la ruta mínima de certificados, no es necesario confiar en que la búsqueda de
tácticas y la elaboración produzcan términos bien tipados: el resultado se vuelve a verificar.
Sin embargo, verificar un término no establece que su tipo reclamado sea el
enunciado que el usuario pretendía. Vincular los enunciados fuente, las definiciones
importadas y los certificados es una obligación independiente del productor y del consumidor.

El puente de AST a objetivo mínimo rechaza explícitamente los parámetros de teorema y
las cláusulas `requires`, los contratos de funciones fuente y los tipos de refinamiento fuente.
Estas rutas devuelven `UnsupportedExpression` antes de construir un objetivo del
núcleo. Las entradas formales explícitas `VerificationGoal` siguen siendo una API independiente. Véase el [límite de código fuente a objetivo](../verification/knowledge-systems.md#source-to-goal-boundary)
para conocer el fragmento aceptado y los resultados de rechazo.

## `verum_proof` y el verificador dual `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) es el crate portátil independiente
de verificación de términos de prueba; `verum_kernel::proof_checker` y
`verum_kernel::proof_checker_nbe` son reexportaciones delgadas de sus módulos.

El punto de entrada de admisión `verum_proof::admission::replay` aplica una canalización
estricta de múltiples etapas para el perfil **`verum-native/1`** (intensional; el
verificador también puede optar explícitamente por `verum-native-funext/1` para la
extensionalidad funcional, y los artefactos enviados no pueden fortalecer silenciosamente el
perfil seleccionado):

1. **Decodificación estricta y límites estructurales (`AdmissionLimits`)**: aplica
   límites máximos de bytes de entrada, profundidad iterativa de anidamiento de contenedores JSON,
   conteo de nodos y profundidad de términos sin desbordamiento por deserialización recursiva;
   rechaza campos JSON desconocidos o duplicados.
2. **Enlace de ámbito y enunciado**: comprueba que todas las variables de de Bruijn estén
   cerradas dentro de sus ligadores y que `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Verificación dual e independiente de términos**: ejecuta **ambos** verificadores: el
   verificador de sustitución/WHNF (`Certificate::verify_with_foundation`) y el verificador
   de normalización por evaluación (`proof_checker_nbe::verify_certificate_with_foundation`). Ambos
   deben tener éxito para obtener `ReplayOutcome::Accepted`.
4. **Resultados operacionales tipados e identidad del verificador**: cada fallo se asigna a
   un `ReplayOutcome` explícito (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) de modo que el agotamiento de combustible de normalización
   o los límites estructurales nunca se disfracen de rechazo semántico. Cada `Report` incluye un
   resumen BLAKE3 `checker_identity()` sobre la política de admisión, el perfil y
   las fuentes del verificador.

Para entradas no confiables, `verum_proof::process` (y el binario `verum-proof`)
ejecuta la reproducción en un proceso hijo aislado con límites `setrlimit` del sistema operativo
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0` y
`RLIMIT_AS` en Unix distinto de macOS) además de supervisión de tiempo de reloj real en el padre,
verificando el `WorkerReceipt` devuelto antes de aceptar el veredicto.

## Límite de código fuente fuera de proceso de `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` proporciona elaboración opcional y exacta desde el código fuente
sobre el analizador sintáctico de producción (`verum_fast_parser`) y `verum_proof`:

- **Dos perfiles explícitos**: `verum-source-pi-id/1` elabora una declaración de nivel superior
  seleccionada de tipo `theorem`, `lemma` o `corollary` (incluidos productos dependientes escritos
  con `forall` o hipótesis de leyes dependientes de rango 2 solo con metaparámetros
  `fn<i: meta X>() -> E(...)` instanciadas mediante aplicación explícita de término `law(j)`,
  rechazando declaraciones con atributos que requieran una semántica explícita);
  `verum-source-finite/1` verifica contratos de un fragmento fuente finito total.
- **Enlace exacto con el código fuente**: cada `SourceReport` vincula el resumen SHA-256 de
  todos los bytes del código fuente, el rango UTF-8 exacto de la declaración, la identidad del
  elaborador y el `Report` y `Judgment` de `verum-native/1` integrados
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Aislamiento fuera de proceso y decodificación acotada de informes**: las solicitudes de código
  fuente no confiables se ejecutan en un proceso trabajador acotado (`WORKER_LIMITS`, binario
  `verum-source-replay`) en lugar de en proceso dentro de un servidor o IDE. Los invocadores
  decodifican y validan la salida del trabajador mediante `SourceReport::decode_for(&bytes, &request)`
  (o `SourceReport::decode_bounded` + `validate_for`), que ejecuta una comprobación iterativa de
  envoltura JSON con pila `O(1)` (`REPORT_JSON_NESTING_LIMIT`) y aplica los límites estructurales
  de `AdmissionLimits` —manejando informes de prueba válidos con más de 128 contenedores JSON en
  pilas ordinarias— antes de comprobar la coherencia del perfil, la declaración, los hashes de
  código fuente/rango, la identidad del elaborador y el verificador nativo.
- **Límite de alcance**: ninguno de los dos perfiles de código fuente certifica el descenso del compilador,
  la ejecución en bytecode ni la generación de código nativo.

Para un grafo de pruebas Pi/Id, `verum-source-replay --modules-review` propone un objetivo para su revisión. Guarda el objetivo aprobado por separado de la entrada. `verum-source-replay --modules-replay approved.json` contrasta todo el grafo de importaciones con ese objetivo y envía cada juicio cerrado a `verum-proof` en el mismo directorio. La propuesta por sí sola no certifica el teorema.

## El cálculo CoreTerm {#the-coreterm-calculus}

Dos lenguajes de términos desempeñan funciones distintas:

- **`proof_checker::Term`** utiliza índices de de Bruijn, expresiones de niveles
  de universo, funciones y pares dependientes, tipos de identidad, reflexividad
  y un eliminador de transporte indexado por extremos. También incorpora declaraciones
  completas de tipos de datos de primer orden con campos e índices dependientes,
  constructores propios, inducción indexada y definiciones locales verificadas. No tiene ningún
  constructor arbitrario de `Axiom`, SMT, refinamiento ni cúbico.
- **`term::CoreTerm`** es la representación más amplia con ligadores nombrados utilizada por
  la infraestructura de elaboración y verificación. También representa
  refinamientos, operaciones cúbicas, cocientes, inductivos, modalidades y
  axiomas registrados. La presencia de un constructor no prueba que todo
  uso del lenguaje superficial descienda al lenguaje mínimo de certificados.

Véase la [referencia de reglas de términos de prueba](../verification/trusted-kernel.md)
para el fragmento aceptado. Los consumidores deben nombrar qué cálculo utiliza un artefacto
almacenado; ambos no pueden intercambiarse cambiando una etiqueta de formato.

## Reglas de tipado {#typing-rules}

El verificador mínimo de certificados parte de un contexto vacío. Valida
el tipo reclamado, infiere el tipo del término de prueba y luego comprueba la conversión.
Los niveles de universo y las sustituciones dependientes forman parte de esta verificación.
Un juicio aceptado en contexto abierto es condicional a ese contexto; no es
un teorema cerrado hasta que sus suposiciones se descargan o se abstraen.

La función nombrada `verify_full` recibe un registro de axiomas; `verify_with_inductives`
recibe además un registro inductivo. Sus límites de confianza incluyen las
declaraciones verificadas y las suposiciones explícitas utilizadas por esas rutas. Una auditoría exitosa del registro no sustituye a la
verificación de una prueba concreta frente a su enunciado completo.

Para `CoreTerm::Refine` con nombres, la formación requiere un tipo base en un universo
y un predicado abierto de tipo `Prop` en el contexto extendido por el ligador de
refinamiento. El verificador normaliza el tipo del predicado inferido y aplica de forma
independiente la restricción de profundidad. Un booleano ordinario, valor de datos, tipo o prueba
de otra proposición no puede sustituir a la proposición misma. Un predicado fuente
booleano necesita una reflexión verificada hacia una proposición antes de este límite.
La formación establece que el refinamiento es un tipo; no aporta ningún habitante
ni demuestra ninguna instancia de su predicado. Esta regla no amplía el cálculo
portátil independiente de certificados con un constructor de refinamiento.

## La función substitute {#the-substitute-function}

El verificador mínimo implementa la evitación de captura mediante desplazamiento y
sustitución de de Bruijn. La implementación más amplia de `CoreTerm` utiliza
ligadores nombrados y generación de nombres frescos. Los algoritmos operan sobre
portadores distintos y se prueban por separado.

Una prueba de sustitución puede detectar un defecto concreto de implementación. Un teorema
metateórico completo de preservación relacionaría además todas las entradas,
contextos y reducciones admisibles. Estas son formas distintas de evidencia.

## Igualdad definicional {#definitional-equality}

La conversión depende del verificador elegido y del entorno disponible para
él. El normalizador más amplio puede desplegar definiciones transparentes del registro
cuando se le proporciona su registro; un axioma opaco permanece opaco. Por tanto,
añadir un registro puede habilitar igualdades que una llamada sin registro no puede
establecer. Compartir código de normalización no hace que los puntos de entrada sean
intercambiables.

Un verificador acotado puede no completar una conversión. Los consumidores deben conservar
ese resultado de recursos en lugar de inferir que la proposición es falsa.
El [perfil del sistema de conocimiento](../verification/knowledge-systems.md)
especifica cómo mantener esta distinción en la evidencia de verificación almacenada.

## `AxiomRegistry` {#axiomregistry}

El registro almacena declaraciones con nombre, tipos declarados y atribución de
marco. Las definiciones transparentes y las suposiciones opacas tienen funciones
distintas: una definición tiene un cuerpo que verificar; un postulado amplía lo que puede
asumirse. Una referencia bibliográfica describe la procedencia de una suposición,
no un término de prueba que establezca dicha suposición.

La clasificación de perfiles fundacionales puede revelar incompatibilidades declaradas
y citas sin resolver. No demuestra consistencia relativa ni
construye una interpretación fiel entre fundamentos arbitrarios.

## El certificado SMT {#the-smt-certificate}

`SmtCertificate` transporta una versión de envoltorio, identidad del backend, bytes de traza,
hash de obligación y metadatos de diagnóstico. El núcleo ejecutable valida el
envoltorio antes de informar `UnsupportedSmtCertificate`: la salida opaca de un solucionador
carece de reconstrucción verificada y no puede producir un testigo de axioma ni una prueba.
Los envoltorios malformados conservan sus errores de validación específicos.

`replay_smt_cert_with_obligation` compara adicionalmente el hash esperado
suministrado antes de rechazar la evidencia no soportada. Esto detecta un envoltorio correspondiente a una
obligación distinta; un hash coincidente no es una prueba ni permiso para
admitir el resultado del solucionador. El hash esperado debe provenir del objetivo consumidor,
no del propio certificado.

La admisión requiere una reconstrucción verificada regla por regla o un procedimiento de
decisión verificado aplicado a la obligación exacta. Los diagnósticos y las trazas del solucionador siguen siendo
evidencia útil para la investigación, pero no son derivaciones mínimas `.vproof`.
El inventario abstracto de reglas registra `K_Smt` como `Unsupported` y lo excluye
de las reglas de inferencia exportadas y de los agregados de teoremas. En `verum_kernel::verdict`,
las inspecciones estructurales, auditorías de manifiestos y comprobaciones de citas informan
`VerificationVerdict::StructuralOnly` — separado explícitamente de
`VerificationVerdict::Discharged` — de modo que las observaciones diagnósticas nunca confieran
autoridad de descarga de teoremas.

## Enumeración de la TCB {#tcb-enumeration}

Para un certificado mínimo cerrado, el límite de ejecución incluye el
verificador elegido, el decodificador de certificados, la cadena de herramientas/entorno de ejecución anfitrión y la máquina.
El límite de significado incluye además la correspondencia entre
`claimed_type` y el enunciado pretendido por el usuario.

Rutas más amplias añaden sus propias suposiciones: registros, atestaciones de solucionadores,
suposiciones de pruebas externas o semántica de compilación. Mantenga estas dependencias
vinculadas al resultado. El autoalojamiento cambia el lenguaje de implementación;
por sí solo no elimina la confianza en el compilador ni establece la consistencia.

`KernelV0Kernel` invoca al verificador directo de certificados antes de inspeccionar
su manifiesto de arranque y los requisitos metateóricos declarados. Por lo tanto,
añade comprobaciones de política, en lugar de un tercer algoritmo independiente de verificación de términos.
Véase [verificación diferencial](../verification/two-kernel-architecture.md).

## Cobertura de pruebas {#test-coverage}

Ejecútese desde una copia de trabajo del lenguaje Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Los comandos de auditoría utilizan el binario `verum` en la ruta seleccionada. Registre su
identidad y conserve los controles positivos y de rechazo junto con el informe. Una suite que
pasa aporta evidencia para los casos ejercitados; un manifiesto limpio o la concordancia
entre verificadores no constituye una prueba de la solidez completa de la implementación.

## Véase también {#see-also}

- [Perfil de verificación del sistema de conocimiento](../verification/knowledge-systems.md)
  — comprobaciones reproducibles y un contrato de integración con Noesis.
- [Verificador confiable de términos de prueba](../verification/trusted-kernel.md)
  — reglas, lenguaje de certificados y límites.
- [Verificación con demostradores externos](./external-prover-verification.md)
  — qué establece la aceptación de herramientas externas.
- [Canalización de verificación](./verification-pipeline.md)
  — integración orientada al compilador.
