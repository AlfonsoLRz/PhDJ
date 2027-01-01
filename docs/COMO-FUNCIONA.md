# Cómo funciona DjResearch

El iPad no ejecuta nada especial. Abre una página web que le sirve tu propio PC, y esa página está conectada en directo con un programa que sabe manejar Windows.

```mermaid
flowchart LR
    subgraph iPad
        S["Safari<br/>panel en React"]
    end
    subgraph PC["Tu PC"]
        B["Backend en C#<br/>Deck.dll"]
        W["Windows<br/>ventanas, escritorios, sonido"]
        D[("%LOCALAPPDATA%\Deck<br/>ajustes y tareas")]
    end
    G["Gmail y Calendar"]
    M["Open-Meteo"]
    S <-- "conexión cifrada<br/>puerto 5182" --> B
    B <--> W
    B <--> D
    B -- "solo lectura,<br/>una vez por minuto" --> G
    S -- "ciudad elegida" --> M
```

Son dos mitades:

- **El backend** (`backend/`) es un servidor web pequeño que corre en tu sesión de Windows. Es el único que toca el PC.
- **El panel** (`frontend/`) es lo que ves. No sabe nada de Windows: dibuja lo que el backend le cuenta y le manda órdenes.

Por eso sirve un iPad viejo: todo el trabajo lo hace el PC.

## Qué pasa al tocar un icono

Supongamos que tocas VS Code en el iPad.

1. El panel mira si VS Code tiene ventanas abiertas. Si las tiene, pide traer una al frente. Si no, pide abrir el programa.
2. Envía una orden de tres datos: qué hacer, sobre qué y un número. Por ejemplo `focus`, el identificador de la ventana y `0`.
3. El backend comprueba que el iPad está vinculado y que el PC no está bloqueado.
4. Busca el identificador en su propia lista. El iPad nunca envía rutas ni comandos, solo identificadores que el backend le dio antes. Así no puede pedir que se ejecute algo fuera del menú Inicio.
5. Le pide a Windows que active la ventana, espera un instante y comprueba que está delante. Si Windows se niega, el iPad muestra un aviso.

Windows pone trabas a que un programa robe el foco. Si el primer intento falla, el backend simula una pulsación de Alt, que es una forma conocida de que Windows lo permita, y vuelve a probar.

## Cómo se entera el iPad de los cambios

Una web normal pregunta y el servidor responde. Aquí hace falta lo contrario: si cambias de ventana en el PC, el iPad tiene que saberlo sin preguntar.

Para eso hay una conexión que se queda abierta, con una biblioteca llamada SignalR. Cuatro veces por segundo el backend hace una foto del estado: ventanas, escritorio, volumen, canción y tareas. Si es idéntica a la anterior, no envía nada. Si algo cambió, la envía entera.

Enviar la foto completa, y no solo la diferencia, es menos fino pero más fiable: si se pierde la conexión, la siguiente foto lo arregla todo.

Lo demás va a su ritmo. El correo y la agenda se consultan cada minuto, el uso del sistema cada dos segundos y el tiempo cada quince minutos.

## De dónde sale cada cosa

| Lo que ves | De dónde lo saca |
|---|---|
| Apps para anclar | Los accesos directos del menú Inicio |
| Ventanas abiertas | Windows las enumera. Se descartan las ocultas y las auxiliares |
| Punto de «abierta» | Se compara el programa del acceso directo con el de cada ventana |
| Escritorios | El registro de Windows dice cuáles hay y cuál está activo |
| Cambiar de escritorio | Simula Ctrl+Win+flecha, porque Windows no ofrece una función pública para ello |
| Música | El mismo servicio que usa Windows para sus propios controles multimedia |
| Volumen y salida de sonido | El dispositivo predeterminado de Windows, que dice su nombre y si cree que son auriculares |
| CPU y memoria | Dos funciones del núcleo de Windows |
| GPU | Los contadores de rendimiento. Se muestra el motor más ocupado |
| Correo y agenda | Las API de Google, con permisos de solo lectura |

## Las tareas

Se guardan en el PC, en un archivo de texto. Solo el PC puede añadir o borrar. El iPad solo puede marcar y desmarcar.

Al marcar una, el backend apunta la hora, no la borra. En cada foto del estado descarta las que llevan media hora marcadas. Si la desmarcas antes, la hora se olvida y la tarea sigue como si nada. Como se guarda la hora y no una cuenta atrás, funciona aunque apagues el PC entre medias.

## La distribución

El tablero es una rejilla de 12 × 8 celdas, o de 8 × 12 en vertical. Cada widget guarda cuatro números: columna, fila, ancho y alto.

Al arrastrar, unas pocas funciones en `board/grid.ts` calculan qué distribución resultaría. Si caes sobre otro widget, se intercambian. Si uno crece contra un vecino, el vecino se aparta y luego encoge hasta su mínimo. Ninguna operación puede producir solapes, y una prueba lo comprueba con 4000 gestos al azar.

La distribución se guarda en cada navegador. Por eso el iPad y el PC pueden tenerla distinta.

## La seguridad, por capas

El iPad puede abrir programas y ver tu correo, así que el acceso se comprueba varias veces.

**1. Dos puertas.** El backend escucha en dos puertos. El 5180 solo existe dentro del propio PC: quien llega por ahí ya está sentado delante, así que puede administrar. El 5182 es para los demás dispositivos, exige estar vinculado y nunca permite administrar.

**2. Vincular necesita dos pasos.** El PC muestra un código de seis cifras y tú lo escribes en el iPad. Después el iPad muestra otro número y tú confirmas en el PC que coincide. El primero demuestra que quien pide acceso ve tu pantalla. El segundo, que apruebas ese dispositivo y no otro que se haya colado a la vez.

**3. Una llave en una cookie.** Al aprobarlo, el iPad recibe una clave aleatoria larga que Safari guarda durante 90 días. El PC no guarda la clave, solo su huella (un *hash*), de la que no se puede recuperar la original. En una pestaña privada Safari tira la cookie al cerrar, y por eso vuelve a pedir la vinculación.

**4. Conexión cifrada.** Por Wi-Fi, el PC fabrica su propio certificado. Cifra igual de bien que cualquier otro, pero Safari no conoce a quien lo firma y avisa. Por eso se compara la huella. Con Tailscale el certificado es de una entidad reconocida y no hay aviso.

**5. Se bloquea con Windows.** Antes de cada envío y de cada orden, el backend pregunta a Windows si la sesión está desbloqueada. Si no lo está, el iPad solo recibe `{"locked": true}`. No es una cortina sobre los datos: los datos no salen del PC y la página borra los que tenía. Si Windows da una respuesta dudosa, se trata como bloqueado.

**6. Otras webs no pueden colarse.** Una página maliciosa abierta en tu PC podría intentar llamar al puerto 5180. El backend mira de qué web viene cada petición y rechaza las ajenas.

Lo que no cubre: quien tenga el iPad en la mano, con el PC desbloqueado, puede usar el panel.

## Google

Tu PC habla directamente con Google, sin servidores intermedios. Al conectar, Google te pregunta en el navegador y entrega al PC un permiso que puedes retirar cuando quieras. Se guarda cifrado con tu usuario de Windows, así que copiar el archivo a otro PC no sirve de nada.

Del correo se piden remitente, asunto, hora y si está leído. El permiso elegido no da acceso al cuerpo de los mensajes. Nada de eso se escribe en el disco.

## El arranque

Un acceso directo en la carpeta Inicio de Windows lanza `autostart.ps1`, que se queda vigilando sin ventana. Cada ocho segundos comprueba dos cosas:

- **¿Sigue vivo el backend?** Si no, lo arranca otra vez, y espera cada vez más si falla seguido.
- **¿Es una Wi-Fi de confianza?** Si lo es, abre la puerta 5182 en esa red. Si no, la deja accesible solo desde el propio PC. Así el portátil no expone nada en una cafetería.

## Un fallo que enseñó algo

Un apagón dejó una vez el archivo de ajustes lleno de ceros. El programa había terminado de «escribir», pero Windows aún tenía los datos en memoria y no en el disco.

Desde entonces se escribe en un archivo aparte, se obliga a que llegue al disco y solo entonces se cambia el nombre. El cambio de nombre es instantáneo: tras un corte queda la versión vieja o la nueva, nunca una a medias. Está en `backend/SafeFile.cs`.

## Por dónde empezar a leer

1. `backend/Program.cs`: las puertas, la vinculación y las órdenes. Es el corazón.
2. `frontend/src/Deck.tsx`: junta todas las piezas de la pantalla.
3. `frontend/src/board/grid.ts`: la lógica de mover y redimensionar, sin nada de interfaz.
4. `backend/Tasks.cs` y `frontend/src/widgets/Tasks.tsx`: un widget completo de principio a fin, y el mejor ejemplo para hacer el tuyo.
