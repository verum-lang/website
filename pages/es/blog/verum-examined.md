---
id: "page:/es/blog/verum-examined"
slug: "/es/blog/verum-examined"
title: "Por qué Verum acepta el puerto cero en un sitio y lo rechaza en otro"
description: "Compara dos llamadas a la biblioteca estándar, detecta un error en el límite 65535 y descubre por qué el verificador puede aceptar una función que rechaza todos los puertos."
publishedAt: "2026-04-17"
authors: ["Equipo de Verum"]
tags: ["scripting", "testing", "contracts", "verification"]
locale: "es"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Por qué Verum acepta el puerto cero en un sitio y lo rechaza en otro {#verum-examined-making-program-intent-checkable}

[Blog de ingeniería de Verum](/es/blog) · 1 / 3 · *Publicado el 2026-04-17 · Equipo de Verum*

Con la biblioteca estándar de Verum puedes crear una dirección de socket IPv4 con el puerto cero y volver a leer ese cero. Si pasas el mismo entero al analizador de la configuración del shell, recibes un error. ¿Cuál de los dos comportamientos conviene seguir al validar un puerto?

Queremos que un campo de configuración indique un **puerto fijo**. La regla es precisa. Hay que aceptar todos los enteros del 1 al 65535, ambos inclusive, y rechazar los demás. Vamos a comparar una función sencilla con la de la biblioteca, a introducir un error de una cifra y, por último, a darle al verificador una versión mucho peor cuya corrección podrá demostrar.

## ¿Qué llamada admite el cero? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) construye una dirección. Su intervalo de valores incluye el cero. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) recibe un entero y devuelve un `Result`. Su límite inferior es 1. Podemos llamar a ambas funciones sin abrir ningún socket.

Guarda este código en `ports.vr`. La primera línea activa el [modo script](/es/docs/getting-started/script-mode), que permite escribir las llamadas junto a las declaraciones de las funciones.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Se cumple la aserción sobre la dirección. El intérprete imprime las líneas siguientes y termina sin errores.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

¿Para qué indicamos `expected` si ya tenemos dos implementaciones que comparar? Si ambas aceptaran el cero, coincidirían entre sí e incumplirían la regla de configuración. Cada aserción compara su resultado con la decisión que hemos fijado en el caso de prueba.

## La última línea antes de que falle la aserción {#verification-results-have-different-meanings}

Solo en `valid_port`, cambia `n < 65536` por `n < 65535`. Vuelve a ejecutar los mismos comandos. Las dos expresiones son de tipo `Bool`, así que `check` sigue sin detectar errores. Estas son las dos últimas líneas que llega a imprimir el intérprete.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

Falla la segunda aserción de `sample` y el proceso termina con código 1. Al leer el informe de pruebas, fíjate en que falta la línea de 65536. El caso figura en el archivo, pero esta ejecución nunca llegó a él. Restablece la comparación original.

## ¿Con qué entrada se incumple la regla? {#types-and-contracts-make-requirements-inspectable}

Guarda el predicado en un archivo aparte, `policy.vr`. Escribe la [poscondición](/es/docs/verification/contracts) con los dos límites incluidos, tal como pide el requisito. En el cuerpo de la función conserva la desigualdad estricta para el límite superior.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

El informe de verificación indica `1 proved`. Para detectar un incumplimiento, el verificador necesita encontrar un entero para el que el cuerpo devuelva un valor distinto del que exige la poscondición. El mayor entero estrictamente menor que 65536 es 65535. En el otro extremo, el menor entero mayor que cero es 1. Las expresiones coinciden en todo el intervalo y fuera de él.

Repite el cambio de la última cifra en el cuerpo de la función de `policy.vr` y deja intacta la cláusula `ensures`. Esta vez `verify` falla y muestra el siguiente contraejemplo.

```text
n = 65535
result = false
```

El verificador no recibió una lista de puertos de muestra. Le dimos una función y una afirmación sobre el valor que devuelve. Si se agotara el tiempo o el informe no incluyera ninguna obligación de prueba, la cuestión quedaría abierta.

## Una función verificada que rechaza todos los puertos {#packages-and-foundations-need-an-auditable-trust-boundary}

Al revisar el código, alguien podría pedirte que te asegures de que «todo puerto aceptado esté dentro del intervalo permitido». Prueba ese requisito tal cual en `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

El informe vuelve a indicar `1 proved`. Lee `!result || …` de izquierda a derecha. Cada vez que la función rechaza un puerto, el primer término ya es verdadero. Con esta implementación, ninguna entrada exige evaluar el segundo término.

Sustituye solo `!result ||` por `result ==` y vuelve a verificar el archivo. Al recuperar la regla original, que se aplica en ambos sentidos, obtuvimos `n = 1` y `result = false`. Cualquier entero del intervalo permitido revelaría el mismo defecto.

## ¿Qué casos conviene conservar en las pruebas? {#dependencies-computation-and-architecture-answer-different-questions}

Mantén el caso del puerto cero junto a las dos llamadas a la biblioteca. Así queda claro qué API se ajusta al campo de configuración. Conserva también el 65535, que permite distinguir los dos límites superiores. Cuando revises un contrato nuevo, prueba a sustituir el cuerpo de la función por una constante. Si la demostración sigue siendo válida, comprueba en qué sentido has formulado el requisito.

La demostración de `policy.vr` cubre el predicado sobre los enteros. El script prueba el analizador con siete entradas. En ninguno de los dos ejercicios analizamos una cadena de configuración ni intentamos vincular un socket a una dirección. Una prueba de despliegue aún debe intentar esa vinculación y gestionar el caso de un puerto ocupado.

[El siguiente artículo](/es/blog/architecture-as-types) examina en qué momento se puede confirmar una escritura. [El tercero](/es/blog/ai-agents-tests-and-proofs) analiza un cambio que conserva todos los valores de retorno e incumple la precondición de una llamada.
