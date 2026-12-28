# Practice English

[English](README.md) | Español

Una página web simple, para instalar por tu cuenta, que sirve para practicar inglés: escribís o hablás, y un tutor con IA te responde y te corrige.

![Una conversación con las correcciones marcadas sobre el mensaje propio](docs/screenshots/conversation.png)

Es un servidor chico en Node y una página en HTML, CSS y JavaScript sin framework. Vos elegís la IA: la suscripción de Claude, ChatGPT, Google o Grok que ya pagás, un modelo gratis en tu computadora o una clave de API.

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

Necesitás [Node.js](https://nodejs.org) 20 o posterior. Un solo comando descarga la app y la inicia:

```bash
npx github:giorgionalba/practice-english
```

Abrí <http://localhost:3000> y escribí la contraseña que muestra la terminal. Es siempre la misma. Después elegí quién responde en **Ajustes**.

Si querés cambiar el código, cloná el repositorio: `git clone https://github.com/giorgionalba/practice-english.git`, y después `npm install` y `npm start` en la carpeta. No hace falta un `.env`.

## Elegir la IA

Cada persona elige en **Ajustes → Quién responde**.

### Con la suscripción que ya pagás

Sin clave de API. La app usa el programa oficial del proveedor en tu computadora, donde ya iniciaste sesión. Instalalo, iniciá sesión una vez y abrí Ajustes.

| Suscripción | Programa | Iniciar sesión |
| --- | --- | --- |
| Claude | [Claude Code](https://code.claude.com/docs/en/setup) | `claude auth login` |
| ChatGPT | [Codex CLI](https://developers.openai.com/codex/cli) | `codex login` |
| Google AI | [Antigravity CLI](https://antigravity.google/download) | `agy login` |
| Grok | [Grok CLI](https://docs.grok.com/build/overview) | `grok login` |
| Otra | Cualquier comando | Ver abajo |

- Cuenta para los límites de tu plan y valen las condiciones de tu proveedor. Usala solo para vos.
- Solo funciona con la app en tu propia computadora: no en Vercel, ni en Docker, ni en un servidor al que lleguen otros.
- Acepta archivos de texto, no imágenes ni PDF. La respuesta de ChatGPT aparece toda junta.
- Los programas corren con sus herramientas desactivadas o denegadas, en una carpeta vacía.
- **Otro comando**: en `.env`, definí `LLM_COMMAND=["mi-cli", "-p"]`. Recibe todo el texto por la entrada estándar y tiene que escribir solo la respuesta. Corre tal cual, así que desactivale vos las herramientas.

Gemini CLI no está en la lista porque Google pasó sus planes personales a Antigravity CLI en junio de 2026.

### Con un modelo local o una API

| Proveedor | Costo | Clave | PDF |
| --- | --- | --- | --- |
| [Ollama](https://ollama.com), [LM Studio](https://lmstudio.ai) | Gratis, en la computadora del servidor | No | No |
| [Groq](https://console.groq.com/keys), [Google Gemini](https://aistudio.google.com/apikey) | Nivel gratuito con límites | La tuya | No |
| [OpenRouter](https://openrouter.ai/keys) | Modelos gratis con límites, o pagos | La tuya | Sí, puede tener costo |
| [OpenAI](https://platform.openai.com/api-keys) | Pago | La tuya | Sí |
| [Anthropic](https://platform.claude.com/settings/keys) | Pago | La tuya | No |
| Otro | Depende | Opcional | Depende |

- **Por defecto**: la clave de OpenRouter del servidor, si tiene una. Si no, la app te pide que elijas, o prueba con Ollama si no hay una suscripción lista.
- **Los modelos locales** corren junto al servidor, así que funcionan si usás la app en tu computadora y no en Vercel. Para las imágenes hace falta un modelo que las acepte. LM Studio no tiene un modelo sugerido: escribí el ID que te muestra.
- **Los documentos largos** pueden no entrar en el contexto de un modelo local. En Ollama podés [agrandarlo](https://docs.ollama.com/context-length).
- **Otras URL**: por seguridad, el servidor solo llama a las direcciones de arriba. Agregá la tuya en `LLM_ALLOWED_URLS`.
- Los niveles gratuitos y los nombres de los modelos cambian. Si el sugerido deja de andar, escribí otro ID en Ajustes.

## Docker

En `.env`, definí `APP_PASSWORD` y `SESSION_SECRET` (un texto largo y aleatorio, como el que da `openssl rand -hex 32`). Después:

```bash
docker build -t practice-english .
docker run --rm -p 3000:3000 --env-file .env practice-english
```

Docker toma las comillas de `--env-file` como parte del valor, así que escribí los valores sin comillas.

Dentro del contenedor, `localhost` es el contenedor. Para usar el Ollama de tu computadora, definí `LLM_ALLOWED_URLS=http://host.docker.internal:11434/v1` y escribí esa URL en Ajustes, en "Otro". En Linux, agregá `--add-host=host.docker.internal:host-gateway` y hacé que Ollama no escuche solo en `127.0.0.1` (`OLLAMA_HOST`).

## Desplegar en Vercel

[![Desplegar en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english&env=APP_PASSWORD,SESSION_SECRET&envDescription=La%20contrase%C3%B1a%20para%20entrar%20y%20un%20texto%20largo%20y%20aleatorio&envLink=https%3A%2F%2Fgithub.com%2Fgiorgionalba%2Fpractice-english%2Fblob%2Fmain%2FREADME.es.md%23configuraci%C3%B3n&project-name=practice-english&repository-name=practice-english)

El botón copia el repositorio a tu cuenta y te pide `APP_PASSWORD` y `SESSION_SECRET`, un texto largo y aleatorio. Después cada persona usa la clave de su proveedor. Si preferís pagar vos por todos, agregá `OPENROUTER_API_KEY`. Si después cambiás una variable, volvé a desplegar para que tenga efecto.

## Configuración

Definí estas variables en `.env` o en el servicio donde alojes la app.

| Variable | Obligatoria | Por defecto | Qué es |
| --- | --- | --- | --- |
| `APP_PASSWORD` | En servidores | Se crea en tu computadora | Contraseña para entrar a la app. |
| `OPENROUTER_API_KEY` | No | | Una clave de OpenRouter compartida por todos los que tengan la contraseña. |
| `MODEL` | No | `qwen/qwen3.7-flash` | ID del modelo en OpenRouter que se usa con esa clave. |
| `LLM_ALLOWED_URLS` | No | | Otras URL base que el servidor puede llamar, separadas por comas. `*` permite cualquiera: usalo solo si nadie más tiene la contraseña, porque deja que quien entre llegue a tu red. |
| `SESSION_SECRET` | En servidores sin `OPENROUTER_API_KEY` | Se crea en tu computadora | Texto largo y aleatorio con el que se firma la cookie de sesión. |
| `HOST` | No | `127.0.0.1` | Dirección en la que escucha. Con `0.0.0.0` se conectan otros dispositivos y se desactivan las suscripciones. |
| `LLM_COMMAND` | No | | Tu propio comando, como lista JSON. `LLM_COMMAND_NAME` es el nombre que se muestra. |
| `LOCAL_MODELS` | No | Solo si nadie más puede conectarse | `true` o `false`: si se ofrecen Ollama y LM Studio. |
| `PORT` | No | `3000` | Puerto del servidor. |
| `TRUST_PROXY` | No | | Solo si la app está detrás de tu propio proxy inverso: la cantidad de proxies (normalmente `1`) o sus IP. Vercel se detecta solo. |
| `OPENROUTER_BASE_URL` | No | `https://openrouter.ai/api/v1` | URL base de la API. Sirve para probar con un servidor falso. |

## Privacidad

- **Los mensajes y archivos** van de tu navegador a tu servidor y de ahí al proveedor que elijas, directo o por medio de su programa. Con Ollama o LM Studio quedan en la computadora del servidor. Cada proveedor tiene sus condiciones, y los niveles gratuitos pueden usar tus mensajes para mejorar sus modelos. OpenRouter se los pasa a quien ejecuta el modelo, y dice que no guarda los mensajes ni las respuestas salvo que lo actives o que el contenido se marque como posible material de abuso sexual infantil. Mirá [su política de datos](https://openrouter.ai/docs/guides/privacy/data-collection) y [las de los proveedores](https://openrouter.ai/docs/guides/privacy/logging).
- **Tu voz**: el reconocimiento lo hace el navegador, no esta app. Algunos navegadores [mandan el audio a un servicio web](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), por lo general del fabricante del navegador. El texto resultante se envía como cualquier otro mensaje.
- **El historial y el cuaderno** quedan en el `localStorage` de tu navegador. No se sincronizan entre dispositivos y se borran si borrás los datos del sitio. Cualquiera que use el mismo perfil del navegador puede leerlos.
- **La clave de tu proveedor** queda en el `localStorage` de tu navegador, sin cifrar. Va al servidor con cada mensaje, solo para pasársela al proveedor. La app no la guarda ni la registra. Al salir se borra, salvo que desmarques esa opción.
- **El servidor** no guarda conversaciones.

No subas documentos que no compartirías con esos servicios.

## Seguridad

- Hay una sola contraseña, compartida por todas las personas que usen la app. No hay cuentas de usuario. Elegí una larga.
- Usá HTTPS si se puede acceder a la app desde fuera de tu computadora. Sin HTTPS, la contraseña, los mensajes y la clave de tu proveedor viajan sin cifrar.
- Poné la clave de tu proveedor solo en un servidor de confianza: pasa por él.
- Los límites de intentos y de pedidos se guardan en memoria. Se reinician con el servidor y, en servicios serverless como Vercel, cada instancia cuenta por separado. Ayudan, pero no son una garantía.
- [Ponele un límite de crédito](https://openrouter.ai/docs/api/reference/authentication) a la clave de OpenRouter, si definís una. Es lo que frena el gasto si alguien logra entrar.

Para informar una vulnerabilidad, leé [SECURITY.md](SECURITY.md) (en inglés).

## Voz y navegadores

La voz usa la Web Speech API del navegador. El reconocimiento de voz [no funciona en algunos navegadores muy usados](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Probá primero con Chrome o Edge en una computadora. La lectura en voz alta es una función aparte, con mayor compatibilidad; las voces dependen del navegador y del sistema.

El micrófono necesita tu permiso y una página segura: HTTPS o `localhost`. Todo lo demás funciona escribiendo.

## Cambiar el modelo

Esto es para la clave del servidor. Con tu propio proveedor, el modelo se escribe en Ajustes.

Poné en `MODEL` cualquier ID de la [lista de modelos de OpenRouter](https://openrouter.ai/models) y reiniciá. Para usar imágenes, elegí un modelo que las acepte. Los prompts piden un formato de respuesta específico, y los modelos más chicos pueden respetarlo menos.

**PDF**: cuando un modelo no lee PDF de forma nativa, como pasa con el modelo por defecto, OpenRouter extrae el contenido y se lo pasa. Eso puede tener un costo propio, aparte del modelo: en diciembre de 2026, el motor que usa por defecto en ese caso, Mistral OCR, figuraba a USD 2 cada 1.000 páginas. La app vuelve a enviar los archivos adjuntos con cada mensaje, así que el cargo puede repetirse. Los precios actuales están en la [documentación de OpenRouter sobre PDF](https://openrouter.ai/docs/features/multimodal/pdfs).

## Cambiar los prompts

Las instrucciones del tutor están en `lib/`, un prompt por modo. Editalas y reiniciá el servidor.

Mantené el formato de salida: la página busca la línea con `---` que separa la respuesta de las correcciones, y marcas como `✏️ Better:` y `💡 Why:`. Si las cambiás, cambiá también el código de `public/`.

## Estructura del proyecto

```text
bin/           Lo que corre npx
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
| La app dice que falta configurarla | En un servidor, `APP_PASSWORD` y `SESSION_SECRET` tienen que estar definidas. Reiniciá, o volvé a desplegar en Vercel. |
| No se puede conectar con el proveedor | Ollama o LM Studio tienen que estar abiertos en la misma computadora que el servidor, con su servidor iniciado. |
| El proveedor rechaza el pedido | El ID del modelo puede estar mal o sin descargar, o el modelo puede no aceptar imágenes. |
| Falla mi suscripción | Probá el programa en una terminal, por ejemplo `claude -p hola`. Si es viejo, actualizalo. |
| Me olvidé la contraseña | La terminal la muestra al iniciar la app. |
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
