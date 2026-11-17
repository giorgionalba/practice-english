# English Practice

App simple para practicar inglés: chat por texto o voz, correcciones, y subida de archivos (PDF, TXT, MD, CSV, JSON, imágenes) para charlar sobre su contenido.

## Uso
```bash
npm install
cp .env.example .env   # y completá OPENROUTER_API_KEY
npm start              # http://localhost:3000
```

- `APP_PASSWORD`: clave para entrar a la app (protege tus créditos). Sin ella, la API queda bloqueada.
- Voz: usa Web Speech API del navegador (Chrome/Edge). Sin costo extra ni otra key.
- `MODEL` (opcional) cambia el modelo; por defecto `qwen/qwen3.7-flash`.
