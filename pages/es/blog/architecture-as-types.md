---
id: "page:/es/blog/architecture-as-types"
slug: "/es/blog/architecture-as-types"
title: "La caché indica la versión 42. ¿Qué queda tras reiniciar?"
description: "Mueve una línea en una prueba de Verum para confirmar la escritura antes de tiempo. Si solo se pierde la clave de la petición, ¿por qué un reintento crearía la versión 43?"
publishedAt: "2026-04-25"
authors: ["Equipo de Verum"]
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "es"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# La caché indica la versión 42. ¿Qué queda tras reiniciar? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog de ingeniería de Verum](/es/blog) · 2 / 3 · *Publicado el 2026-04-25 · Equipo de Verum*

```text
queued cache=42 recovered=41 ack=true
```

Esta línea procede de una prueba de Verum que falla. El cliente recibió la confirmación de la versión 42. Una lectura a través de la caché devolvería 42. Un lector que solo tuviera acceso a la fila guardada en el último *commit* obtendría 41.

Basta con mover una línea de código para producir esta discrepancia. Adelantaremos la confirmación al cliente para que llegue antes del *commit*. Después probaremos otro cambio que conserva el documento, pero pierde la información necesaria para atender un reintento. El experimento se ejecuta íntegramente en memoria. Nosotros elegimos exactamente qué datos se conservan tras cada interrupción.

## ¿Qué le hemos prometido al cliente? {#start-with-questions-the-system-must-answer}

Partimos de un documento y un único proceso de escritura. La versión 41 contiene `"red"`. Una petición con la clave 7 solicita cambiar el contenido por `"blue"`. No hay más modificaciones. Tenemos tres requisitos.

- En cuanto el cliente reciba la confirmación de que la escritura se ha completado, debemos poder recuperar la versión 42 con el contenido `"blue"`.
- Si ya se hizo el *commit* y el cliente no recibió la respuesta, repetir la petición con la misma clave y el mismo contenido debe reutilizar la versión 42. Usar la misma clave con un contenido distinto debe provocar un conflicto.
- Si no hay interrupciones, el cliente debe recibir una respuesta. Bastaría con guardar silencio para cumplir el primer requisito.

En nuestro modelo, un solo *commit* guarda de forma atómica la versión, la clave y el contenido. La caché contiene la fila que se va a guardar. En el proceso de escritura, solo `saved` sobrevive a la interrupción simulada. El cliente lleva su propio registro de la confirmación en `ack`. Así, un fallo del proceso de escritura no puede borrar una promesa que el cliente ya recibió.

## Interrumpir la escritura en tres puntos {#architectural-analysis-has-a-model-boundary}

Crea `tests/recovery.vr` en un directorio vacío. Cada llamada a `probe` comprueba qué verían dos lectores si la escritura se interrumpiera en ese punto. El programa sigue adelante para cubrir el siguiente punto de interrupción en la misma ejecución. La función que procesa el reintento solo recibe la fila que se ha conservado y la petición entrante. Su resultado indica qué hacer a continuación.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

El intérprete imprime tres líneas y termina sin errores.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Fíjate en las dos primeras líneas. El cliente que espera una respuesta ve lo mismo en ambos casos. Al lector que consulta la caché le ocurre igual. Sin embargo, el reintento exige operaciones distintas. Antes del *commit* hay que añadir la versión 42. Después del *commit* hay que reutilizarla. Si la prueba solo comprobara el número que devuelve el reintento, podría pasar por alto la diferencia. Por eso las aserciones comprueban tanto la variante como el valor que contiene, `Append(42)` o `Reuse(42)`.

## Cuando la lectura de la caché da una falsa sensación de seguridad {#three-axes-three-different-obligations}

Mueve `ack = true;` del final de `main` a la línea justo anterior a `probe("queued", cache, saved, ack);`. Conserva las dos llamadas de comprobación que vienen después y repite los comandos.

El código sigue pasando `check`. El intérprete imprime la línea que abre este artículo y termina con código 1. Se cumple la aserción sobre `warm`. La primera aserción dentro de `if ack` falla porque `cold` aún vale 41. Es justo en ese intervalo cuando el cliente podría conservar la confirmación de una escritura cuyos datos se han perdido.

Para conservar este ejemplo como [prueba del proyecto](/es/docs/tooling/testing), añade un archivo llamado `Verum.toml` junto al directorio `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

El ejecutor detecta una única prueba que abarca todo el archivo. Con la respuesta prematura, indica un fallo en `probe`. Devuelve la línea a su posición original y repite la prueba. El informe debería indicar una prueba superada. Si falta el manifiesto, la búsqueda de pruebas se interrumpe antes de ejecutar el programa.

## ¿Qué pasa si solo se pierde la clave? {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Parte de la versión que supera la prueba y sustituye `saved = cache;` por `saved = Row { version: 42, key: 6, body: "blue" };`. Vuelve a ejecutar el intérprete. Las dos primeras líneas de la salida son idénticas a las de la ejecución anterior. Ahora falla la aserción que espera `Reuse(42)`.

La fila guardada contiene la clave de la petición anterior. Cuando vuelve a llegar la clave 7, `retry` toma la primera rama y propone `Append(43)`. Hasta un lector nuevo que comprobara la versión y el contenido habría pasado por alto la pérdida de la clave. Es un buen motivo para guardar el registro de la petición y su resultado en la misma transacción.

Restablece la asignación original y prueba a eliminar por completo `ack = true;`. Las tres llamadas a `probe` terminan sin errores. Falla la comprobación final, `assert(ack)`. Esa última aserción comprueba el caso concreto en que el programa debe completar la operación sin interrupciones. Para comprobar el tiempo máximo de espera de un cliente real haría falta otra prueba.

## ¿Qué acredita una declaración de arquitectura? {#what-the-compiler-actually-checks}

Los dos cambios anteriores afectan al orden de las operaciones y al contenido de una fila. Puedes hacer ambos con el mismo permiso de escritura que tenías al principio. Para ver qué abarca un [tipo arquitectónico](/es/docs/architecture-types/primitives), guarda esta declaración por separado en `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Busca `example.publisher` en el array `modules`. Su campo `annotated` vale true y `shape.requires` indica que necesita acceso de escritura a la base de datos `versions`. El archivo supera la comprobación aunque no incluya código que implemente la escritura.

Cambia `Lifecycle.Definition` por `Lifecycle.Theorem("1.0")` y repite el comando. El verificador indica `CveIncomplete`. Esa fase del ciclo de vida exige un testigo constructivo, una estrategia de verificación y un artefacto ejecutable. Cambiar la etiqueta por sí solo no aporta ninguno de los tres. Aún tienes que especificar qué propiedad del proceso de escritura deben acreditar.

## Dónde interrumpir un proceso de escritura real {#the-direction-less-annotation-stronger-correspondence}

En el modelo, una sola asignación basta para que se pueda recuperar la fila entera. Para probar un sistema de almacenamiento real, localiza la operación cuyo contrato ofrece esa garantía para el fallo que te interesa. Pausa el proceso de escritura justo antes de esa operación en una ejecución y justo después en otra. Registra cualquier respuesta fuera del proceso, interrúmpelo, abre un lector nuevo y comprueba la versión, el contenido y la decisión ante un reintento. Incluye un caso en que se pierda la respuesta después del *commit*.

El ejemplo nunca llama a `fsync` ni escribe en un archivo. Reiniciar un proceso puede dejar intactas las escrituras pendientes en la caché del sistema operativo. Para comprobar qué pasa si se corta la corriente, necesitas un entorno de prueba capaz de descartar las escrituras que aún no han llegado al dispositivo de almacenamiento. Y en cuanto se admitan modificaciones posteriores, conservar solo la clave de la última petición ya no bastará para reconocer los reintentos de peticiones anteriores.

[El ejemplo de los puertos](/es/blog/verum-examined) muestra cómo una función inútil puede cumplir un contrato aparentemente razonable. [El artículo siguiente](/es/blog/ai-agents-tests-and-proofs) plantea qué puede pasar por alto quien revisa el código incluso después de comprobar todos los valores de retorno.
