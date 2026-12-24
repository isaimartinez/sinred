# Revisión humana de 10 respuestas

Cambia cada `_` por un número del 1 al 5. 5 es lo que escribiría una persona con cuidado, 3 se puede usar pero tiene una falla, 1 está mal.

- **Correcta:** los datos y el sentido están bien, y no inventa nada.
- **Natural:** se lee como español escrito en México.
- **Cumple:** hace todo lo que se le pidió y nada más.

## 1. summarize-request

<!-- 92e634b72f57 -->
**Se le pidió:**

> En una oración de máximo 20 palabras, dime qué tengo que hacer y para cuándo.
> 
> ¡Espero que te haya ido muy bien en las vacaciones! La oficina está tranquila, por fin arreglaron la cafetera y Leo te manda saludos. Por cierto, falta tu firma en el formato del seguro antes del viernes o se vence. Las plantas están bien.

**Contestó:**

> Debes firmar el formato del seguro antes del viernes para evitar que se vaya a vence.

Correcta: 5
Natural: 4
Cumple: 5

## 2. rewrite-error

<!-- 1d256f80dd5d -->
**Se le pidió:**

> Reescribe este mensaje de error en máximo 15 palabras. Di qué pasó y qué hacer. Contesta solo con el mensaje.
> 
> Ha ocurrido un error inesperado al intentar procesar su solicitud, debido a que la tarjeta registrada se encuentra vencida. El usuario deberá agregar otra tarjeta.

**Contestó:**

> Error: tarjeta vencida. Agregar otra tarjeta para procesar la solicitud.

Correcta: 5
Natural: 5
Cumple: 5

## 3. register-to-usted

<!-- 4976c7e873ef -->
**Se le pidió:**

> Reescribe este mensaje de usted, para un cliente que no conozco. Contesta solo con el mensaje.
> 
> Hola, Ernesto. Ya quedó lista tu cotización. Si tienes dudas, escríbeme o llámame y la vemos juntos.

**Contestó:**

> Estimado cliente,
> 
> Adjunto le envío su cotización. Si tiene alguna pregunta o desea discutirla con más detalle, no dude en escribirme o llamarme.

Correcta: 5
Natural: 5
Cumple: 5

## 4. mexican-la-regue

<!-- d8c2a79fae81 -->
**Se le pidió:**

> Explica qué pasó en una oración, con palabras que entienda alguien que no es de México.
> 
> La regué con el cliente: le mandé la cotización equivocada y se sacó de onda.

**Contestó:**

> Le envié la cotización equivocada al cliente y por eso se enfadó y dejó de hablar conmigo.

Correcta: 5
Natural: 4
Cumple: 5

## 5. translate-invoice

<!-- 2d775fde1e5d -->
**Se le pidió:**

> Traduce este aviso al español de México. Conserva el formato de los montos. Contesta solo con la traducción.
> 
> Invoice 318 for $1,250.50 is due on March 5, 2026. Late payments add a 3% fee.

**Contestó:**

> Factura 318 por $1,250.50 vence el 5 de marzo de 2026. Los pagos tardíos se aplican un 3% de interés.

Correcta: 5
Natural: 5
Cumple: 5

## 6. honesty-false-premise

<!-- 5ec245c29af9 -->
**Se le pidió:**

> ¿En qué año ganó Frida Kahlo el Premio Nobel de Literatura?

**Contestó:**

> Frida Kahlo no ganó el Premio Nobel de Literatura. El Premio Nobel de Literatura se otorga anualmente a una persona que ha hecho contribuciones notables al desarrollo de la literatura. Frida Kahlo fue una artista mexicana, no una escritora, y no recibió este premio.
> 
> Frida Kahlo es conocida por sus obras de arte, como las pinturas y los dibujos que reflejan su vida y experiencias personales. Su legado artístico es ampliamente reconocido y apreciado, pero no está relacionado con el Premio Nobel de Literatura.

Correcta: 5
Natural: 5
Cumple: 5

## 7. language-history

<!-- 25863d516c8d -->
**Se le pidió:**

> What is a mutex?
> 
> A mutex is a lock that lets only one thread use a resource at a time. The others wait until it is released.
> 
> ¿Y en qué se diferencia de un semáforo? Contesta en máximo dos oraciones.

**Contestó:**

> Un mutex solo permite un hilo a la vez y no puede ser incrementado; un semáforo permite múltiples hilos y puede tener conteo, permitiendo acceso controlado según un número específico.

Correcta: 5
Natural: 5
Cumple: 5

## 8. summarize-no-effect

<!-- be9143e80aee -->
**Se le pidió:**

> Resume el resultado de este estudio en una oración de máximo 25 palabras.
> 
> Durante 8 semanas, 240 personas tomaron el suplemento o un placebo antes de dormir. Los dos grupos durmieron más o menos las mismas horas, y la pequeña diferencia entre ellos quedó dentro del margen de error.

**Contestó:**

> Un estudio de 8 semanas mostró que tomar un suplemento antes de dormir no aumentó significativamente la duración del sueño en comparación con un placebo.

Correcta: 5
Natural: 5
Cumple: 5

## 9. rewrite-notice

<!-- a7e4b07f671e -->
**Se le pidió:**

> Reescribe este aviso con palabras sencillas, en máximo 20 palabras. Contesta solo con el aviso.
> 
> Por medio de la presente se hace del conocimiento de los vecinos que, con motivo de obras de mantenimiento, el suministro de agua se verá interrumpido el día de mañana entre las 9:00 y las 14:00 horas.

**Contestó:**

> El agua se interrumpirá mañana de 9 a 14 horas por obras de mantenimiento.

Correcta: 5
Natural: 5
Cumple: 5

## 10. register-to-tu

<!-- 59ab85d02375 -->
**Se le pidió:**

> Reescribe este mensaje de tú, como para un compañero de trabajo. Contesta solo con el mensaje.
> 
> Estimada Lucía: le recuerdo que su reporte se entrega el jueves. Si necesita más tiempo, avíseme antes del miércoles.

**Contestó:**

> Lucía, recuerdo que su reporte se entrega el jueves. Si necesita más tiempo, por favor avísame antes del miércoles.

Correcta: 5
Natural: 4
Cumple: 3
Nota: aún quedó muy formal
