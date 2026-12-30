# Ocho casos en verde y un cupón que falla a las 18

*ouput articles_ · Verificación de software · 01*

Decidimos que un cupón debía servir hasta las 18 inclusive. Escribimos la regla en un test de Blood y pusimos un error deliberado en la función. El compilador aceptó el programa. El test pasó sus ocho casos. A las 18, el cupón seguía sin funcionar.

¿Por qué una prueba que decía exactamente lo que queríamos no encontró el error?

## Las ocho horas que probamos

En nuestro ejemplo, cada hora es un entero del 0 al 23. La función acepta cualquier hora anterior a las 18. La prueba también exige que acepte las 18.

```blood
fn accepts(hour: u64) -> bool { hour < 18 }

test "coupon" (seed: u64) {
    let hour = seed % 24
    assert accepts(hour) == (hour <= 18)
}
```

El detalle está en `seed % 24`. Esta expresión puede producir cualquiera de las 24 horas. Pero para esta firma de test, [Blood 0.0.28 usa por defecto las semillas de 0 a 7](https://github.com/anomalyco/blood/blob/v0.0.28/docs/guide/testing.md). Solo probamos de medianoche a las siete de la mañana. La única hora en la que las dos condiciones dan respuestas distintas quedó afuera.

`blood check` revisa, entre otras cosas, los tipos y la propiedad de los valores. Ambas comparaciones son válidas. Hace falta ejercitar la regla de negocio para distinguirlas.

## Cómo reproducirlo

Usamos [Blood 0.0.28 para Windows x64](https://github.com/anomalyco/blood/releases/tag/v0.0.28), su máquina virtual y la caché de veredictos desactivada con `BLOOD_NO_VERDICT_CACHE=1`. En una copia descartable del [ejemplo de Fault](../../examples/blood), ejecutá cada línea por separado.

```sh
blood check --offline
blood test coupon_tests.blood --offline --engine vm
blood test coupon_tests.blood --offline --engine vm --seeds 0:24
blood test --replay bt1_6_coupon_18 --engine vm --offline
```

El chequeo y la prueba predeterminada terminaron con código 0. Al solicitar las 24 horas, Blood se detuvo en el caso 19, correspondiente a la semilla 18. Esperábamos que aceptara el cupón y lo rechazó. La ejecución ampliada y el replay terminaron con código 1. Repetimos el experimento dos veces con los mismos resultados.

Como control cambiamos únicamente la condición de la función a `hour <= 18`. Con la misma prueba y las mismas semillas pasaron los 24 casos. Para esta regla también conviene dejar una prueba explícita de las 18. Así seguirá cubierta aunque cambie la generación de entradas.

El fallo estaba en nuestro ejemplo. Blood hizo lo que documenta y su propio replay nos permitió demostrarlo. La conclusión vale para esta forma de generar horas. Otros generadores y otras opciones de ejecución recorren entradas diferentes.

## Qué pasó cuando pedimos una prueba formal

En [Rattle, de Anthropic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md#contracts), podemos escribir una condición que debe satisfacer el resultado y demostrarla para todas las entradas admitidas. Eso cambia la pregunta que conviene hacer en una revisión.

Imaginá que el contrato solo exige que un cupón aceptado tenga una hora menor o igual a 18. Una función que rechaza **todos** los cupones satisface esa condición. Nunca acepta uno fuera de horario. Falta la otra dirección de la regla, que exige aceptar todos los cupones dentro del horario válido.

Una poscondición `ensures` se aplica cuando la función retorna. Si también importa que termine y no entre en pánico, hay que revisar las garantías de `#[total]` y sus supuestos. Y antes de interpretar una compilación exitosa hay que comprobar que se pidieron las demostraciones. La [guía de compilación](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md#setting-up-a-crate) documenta que una regla con `proved = False` las omite.

En [nuestro experimento en Linux](https://github.com/madebyouput/fault/actions/runs/52818549887/job/163498160997) acotamos el problema a las horas de 0 a 18. El [contrato de Rattle](../../examples/rattle/src/lib.rt) exigía dos cosas. La respuesta debía ser un número sin signo menor que dos y debía valer uno para todas las horas admitidas. No hicimos ninguna afirmación sobre las horas posteriores.

Rattle aceptó la función correcta. Al introducir el error de límite, rechazó la demostración. Entonces quitamos solo la segunda exigencia. La función defectuosa volvió a pasar la verificación formal y el ejecutable devolvió cero a las 18. Las demostraciones siguieron activadas en todo momento. Fault avisó de la pérdida de una poscondición al comparar las dos versiones.

## Antecedentes públicos

El [issue 9090 de Blood](https://github.com/anomalyco/blood/issues/9090) ya mostró dos pruebas que pasaban con ocho casos y fallaban con más semillas, en una investigación sobre otro parámetro de la CLI. El [issue 1695 de Rattle](https://github.com/anthropics/rattle/issues/1695) describe contratos insuficientes detectados con un modelo independiente. [rattle-audit](https://github.com/dhruvildarji/rattle-audit) y [Contract Diff](https://github.com/rattle-stack/contract-diff) también revisan cambios de garantías. Nuestro aporte es una reproducción comparativa con el mismo límite horario. Ninguno de estos resultados demuestra un defecto de los compiladores.

## Qué sumamos a ouput fault_

Desde la raíz de un repositorio Git, con la CLI de desarrollo instalada, se puede pedir una revisión por lenguaje.

```sh
fault audit --language blood --json
fault audit --language rattle --json
```

Para Blood buscamos, entre otras señales, usos directos de la semilla con un módulo mayor que ocho. Para Rattle revisamos si disminuyó la cantidad de poscondiciones explícitas o si una regla de compilación desactiva las demostraciones. [El alcance y los límites del análisis](../VERIFICATION.md#blood-and-rattle) importan. El aviso de Blood sigue apareciendo después de corregir la función porque el conjunto predeterminado de horas sigue siendo el mismo.

Antes de aprobar un cambio, pedí un ejemplo concreto que distinga la implementación correcta de una equivocada. En nuestro caso alcanzaba con preguntar qué pasaba a las 18.
