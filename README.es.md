# Practice English

[English](README.md) | Español

Una página web simple, para instalar por tu cuenta, que sirve para practicar inglés: escribís o hablás, y un tutor con IA te responde y te corrige.

![Una conversación con las correcciones marcadas sobre el mensaje propio](docs/screenshots/conversation.png)

Es un servidor chico en Node y una página en HTML, CSS y JavaScript sin framework. Usás tu propia clave de [OpenRouter](https://openrouter.ai) y le pagás a OpenRouter lo que consumas.

## Qué hace

- **Modo conversación**: el tutor te responde y sigue la charla. Si te equivocaste, agrega una versión mejor y te explica por qué.
- **Modo corrección**: no conversa. Revisa tu frase, la corrige y enumera qué cambiar.
- **Correcciones sobre tu mensaje**: los cambios se marcan en el texto que escribiste.
- **Cuaderno**: tus errores quedan en una lista que podés exportar como CSV e importar en Anki.
- **Voz**: dictá tus mensajes y escuchá las respuestas, si tu navegador lo permite.
- **Archivos**: subí PDF, archivos de texto o imágenes y charlá sobre ellos. Hasta 5 archivos, 3 MB en total.
- **Idiomas**: la interfaz está en español o inglés. Las explicaciones pueden ser en español, inglés, portugués, francés, italiano o alemán.
- **Respuestas en vivo**: el texto aparece a medida que se escribe.

![El cuaderno de errores](docs/screenshots/notebook.png)

El tutor es un modelo de lenguaje. Puede pasar por alto un error o corregir algo que estaba bien.

## Primeros pasos

Necesitás [Node.js](https://nodejs.org) 20 o posterior y una cuenta de OpenRouter.

```bash
git clone https://github.com/giorgionalba/practice-english.git
cd practice-english
npm install
cp .env.example .env
```

1. Creá una clave en [openrouter.ai/keys](https://openrouter.ai/keys). Ponele un límite de crédito.
2. Abrí `.env` y completá `OPENROUTER_API_KEY`.
3. En el mismo archivo, elegí una contraseña para `APP_PASSWORD`. Es la que vas a escribir para entrar a la app.
4. Iniciá el servidor:

```bash
npm start
```

Abrí <http://localhost:3000>.

## Docker

Con el mismo archivo `.env`:

```bash
docker build -t practice-english .
docker run --rm -p 3000:3000 --env-file .env practice-english
```

Docker toma las comillas de `--env-file` como parte del valor, así que escribí los valores sin comillas.

## Desplegar en Vercel

[![Desplegar en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english&env=OPENROUTER_API_KEY,APP_PASSWORD&envDescription=Tu%20clave%20de%20OpenRouter%20y%20la%20contrase%C3%B1a%20para%20entrar%20a%20la%20app&envLink=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english%2Fblob%2Fmain%2FREADME.es.md%23configuraci%C3%B3n&project-name=practice-english&repository-name=practice-english)

El botón copia el repositorio a tu cuenta y te pide `OPENROUTER_API_KEY` y `APP_PASSWORD`. Si después cambiás una variable, volvé a desplegar para que tenga efecto.

## Configuración

Definí estas variables en `.env` o en el servicio donde alojes la app.

| Variable | Obligatoria | Por defecto | Qué es |
| --- | --- | --- | --- |
| `OPENROUTER_API_KEY` | Sí | | Tu clave de OpenRouter. |
| `APP_PASSWORD` | Sí | | Contraseña para entrar a la app. Sin ella, nadie puede usar la API. |
| `MODEL` | No | `qwen/qwen3.7-flash` | ID del modelo en OpenRouter. |
| `SESSION_SECRET` | No | | Texto largo y aleatorio con el que se firma la cookie de sesión. |
| `PORT` | No | `3000` | Puerto del servidor. |
| `TRUST_PROXY` | No | | Solo si la app está detrás de tu propio proxy inverso: la cantidad de proxies (normalmente `1`) o sus IP. Vercel se detecta solo. |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | URL base de la API. Sirve para probar con un servidor falso. |

## Privacidad

- **Los mensajes y archivos** van de tu navegador a tu servidor, de ahí a OpenRouter y después al proveedor que ejecuta el modelo. Cada uno tiene sus condiciones. OpenRouter dice que no guarda los mensajes ni las respuestas salvo que lo actives o que el contenido se marque como posible material de abuso sexual infantil. Mirá [su política de datos](https://openrouter.ai/docs/guides/privacy/data-collection) y [las de los proveedores](https://openrouter.ai/docs/guides/privacy/logging).
- **Tu voz**: el reconocimiento lo hace el navegador, no esta app. Algunos navegadores [mandan el audio a un servicio web](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), por lo general del fabricante del navegador. El texto resultante se envía como cualquier otro mensaje.
- **El historial y el cuaderno** quedan en el `localStorage` de tu navegador. No se sincronizan entre dispositivos y se borran si borrás los datos del sitio. Cualquiera que use el mismo perfil del navegador puede leerlos.
- **El servidor** no guarda conversaciones.

No subas documentos que no compartirías con esos servicios.

## Seguridad

- Hay una sola contraseña, compartida por todas las personas que usen la app. No hay cuentas de usuario. Elegí una larga.
- Usá HTTPS si se puede acceder a la app desde fuera de tu computadora. Sin HTTPS, la contraseña y los mensajes viajan sin cifrar.
- Los límites de intentos y de pedidos se guardan en memoria. Se reinician con el servidor y, en servicios serverless como Vercel, cada instancia cuenta por separado. Ayudan, pero no son una garantía.
- [Ponele un límite de crédito](https://openrouter.ai/docs/api/reference/authentication) a la clave de OpenRouter. Es lo que frena el gasto si alguien logra entrar.

Para informar una vulnerabilidad, leé [SECURITY.md](SECURITY.md) (en inglés).

## Voz y navegadores

La voz usa la Web Speech API del navegador. El reconocimiento de voz [no funciona en algunos navegadores muy usados](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Probá primero con Chrome o Edge en una computadora. La lectura en voz alta es una función aparte, con mayor compatibilidad; las voces dependen del navegador y del sistema.

El micrófono necesita tu permiso y una página segura: HTTPS o `localhost`. Todo lo demás funciona escribiendo.

## Cambiar el modelo

Poné en `MODEL` cualquier ID de la [lista de modelos de OpenRouter](https://openrouter.ai/models) y reiniciá. Para usar imágenes, elegí un modelo que las acepte. Los prompts piden un formato de respuesta específico, y los modelos más chicos pueden respetarlo menos.

**PDF**: cuando un modelo no lee PDF de forma nativa, como pasa con el modelo por defecto, OpenRouter extrae el contenido y se lo pasa. Eso puede tener un costo propio, aparte del modelo: en diciembre de 2026, el motor que usa por defecto en ese caso, Mistral OCR, figuraba a USD 2 cada 1.000 páginas. La app vuelve a enviar los archivos adjuntos con cada mensaje, así que el cargo puede repetirse. Los precios actuales están en la [documentación de OpenRouter sobre PDF](https://openrouter.ai/docs/features/multimodal/pdfs).

## Cambiar los prompts

Las instrucciones del tutor están en `lib/`, un prompt por modo. Editalas y reiniciá el servidor.

Mantené el formato de salida: la página busca la línea con `---` que separa la respuesta de las correcciones, y marcas como `✏️ Better:` y `💡 Why:`. Si las cambiás, cambiá también el código de `public/`.

## Estructura del proyecto

```text
server.js      Servidor Express, también punto de entrada en Vercel
lib/           Módulos del servidor, incluidos los prompts
public/        La página: HTML, CSS, JavaScript y tipografías (sin compilación)
test/          Pruebas, se corren con npm test
docs/          Capturas de pantalla
Dockerfile     Imagen del contenedor
vercel.json    Configuración de Vercel
```

## Problemas comunes

| Problema | Qué revisar |
| --- | --- |
| La app dice que falta configurarla | `OPENROUTER_API_KEY` y `APP_PASSWORD` tienen que estar definidas. Reiniciá, o volvé a desplegar en Vercel. |
| Demasiados intentos | Esperá un rato antes de volver a probar la contraseña. |
| La contraseña es correcta, pero la vuelve a pedir | El navegador tiene que aceptar cookies del sitio. |
| El modelo no responde | Mirá el registro del servidor. Causas habituales: clave inválida, falta de crédito o límite alcanzado, o un `MODEL` mal escrito. |
| El archivo es muy grande | El límite es de 3 MB entre todos los archivos. Dividí el PDF o achicá la imagen. |
| No funciona el micrófono | Revisá el permiso del navegador, que la página use HTTPS o `localhost`, y [la compatibilidad](#voz-y-navegadores). |
| El puerto 3000 está ocupado | Poné otro `PORT` en `.env`. |

## Contribuir

Podés informar errores y mandar pull requests, en español o en inglés. Antes leé [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés). Los cambios están en [CHANGELOG.md](CHANGELOG.md).

## Licencia

[MIT](LICENSE). No cubre las tipografías incluidas: tienen la SIL Open Font License, que está en `public/fonts`.
