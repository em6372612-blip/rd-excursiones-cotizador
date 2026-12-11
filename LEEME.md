# RD Excursiones · Cotizador

Una sola app para **Android (APK)**, **iPhone** y **computadora**:

- Cotizaciones con transporte, entradas y actividades, guía, seguro, comida y extras, cobrados **por persona** o **por grupo**.
- Varias monedas: RD$, US$, € u otra.
- Genera un **PDF con el logo** y lo comparte por **WhatsApp**.
- **Historial con nombre**, en la nube y compartido por el equipo. Cada cotización se puede **abrir y editar**, **usar como base** para una nueva, **renombrar** o **eliminar**.
- **Continuar con Google**: siempre muestra las cuentas del dispositivo para elegir con cuál entrar.
- **Administrador**: el dueño agrega o quita personas por correo de Google y puede nombrar a otros administradores.

---

## 1. Crear el proyecto en Firebase (una sola vez)

1. En <https://console.firebase.google.com>, crea un proyecto, por ejemplo `rd-excursiones`.
2. En **Authentication → Método de acceso**, activa **Google**.
3. En **Firestore Database**, crea la base de datos en modo producción.
4. En **Configuración del proyecto → Tus apps**, agrega una **app web**. Copia los valores en `src/firebase-config.js`:
   - En `authDomain` pon **`TU-PROYECTO.web.app`**, no `firebaseapp.com`. Así el inicio de sesión funciona en iPhone.
   - En `ADMIN_PRINCIPAL` pon el **Gmail del dueño**.
5. Abre `firestore.rules` y cambia `DUENO@gmail.com` por ese mismo Gmail. Después copia todo el archivo en **Firestore → Reglas → Publicar**.

## 2. App Android (APK)

1. En **Configuración del proyecto → Tus apps**, agrega una **app Android**:
   - Nombre del paquete: `com.rdexcursiones.cotizador`
   - SHA-1: el que viene en el archivo `FIRMA-ANDROID-PRIVADO.txt`
2. Descarga `google-services.json` y colócalo en `android/app/google-services.json`.

## 3. Subir a GitHub y configurar los secretos

Sube esta carpeta a un repositorio (puede ser **privado**). Luego entra en **Settings → Secrets and variables → Actions** y crea estos secretos:

| Secreto | Valor |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | El bloque largo de `FIRMA-ANDROID-PRIVADO.txt` |
| `ANDROID_KEYSTORE_PASSWORD` | La contraseña de `FIRMA-ANDROID-PRIVADO.txt` |
| `FIREBASE_SERVICE_ACCOUNT` | El JSON completo de Firebase → Configuración del proyecto → **Cuentas de servicio → Generar nueva clave privada** |
| `FIREBASE_PROJECT_ID` | El ID del proyecto, por ejemplo `rd-excursiones` |

Cada vez que hagas *push* a `main`, la acción **Publicar app** hace dos cosas:

- **APK**: queda en la pestaña **Releases** del repositorio, con el nombre `RD-Excursiones-Cotizador.apk`. Se puede descargar directo desde el teléfono.
- **Web**: se publica en `https://TU-PROYECTO.web.app`.

## 4. Instalar

- **Android**: descarga la APK desde Releases e instálala. Hay que permitir la instalación de apps de origen desconocido.
- **iPhone**: abre `https://TU-PROYECTO.web.app` en **Safari** y toca **Compartir → Añadir a pantalla de inicio**. La app tiene un botón **Instalar** que muestra estos pasos.
- **Computadora**: abre el enlace en **Chrome** o **Edge** y toca el botón **Instalar**, arriba en la app o en la barra de direcciones. Queda como un programa con el icono de RD Excursiones.

## 5. Primer uso (dueño)

1. Entra con **Continuar con Google** usando el Gmail del dueño.
2. Toca tu inicial (arriba a la derecha) y luego **Equipo y permisos**.
3. Escribe el correo de Google de cada persona y elige su permiso:
   - **Usuario**: hace y edita cotizaciones.
   - **Administrador**: además agrega y quita personas.

Si alguien entra sin estar en la lista, verá el mensaje «no tiene acceso».

---

## Para el desarrollador

```bash
npm install
npm run build          # genera www/
npx cap sync android   # copia www/ al proyecto Android
```

**Modo de prueba sin Firebase**: mientras `firebase-config.js` esté vacío, sirve la carpeta `www/` (por ejemplo con `npx serve www`) y abre `http://localhost:3000/#prueba`. Así se prueba toda la app con datos guardados en el propio navegador.

**Archivos principales**

| Archivo | Contenido |
|---|---|
| `src/index.html` | Pantallas y estilos |
| `src/main.js` | Formulario, cálculos, PDF, historial, equipo e instalación |
| `src/datos.js` | Firebase: Google, Firestore y roles |
| `firestore.rules` | Quién puede leer y escribir |
| `.github/workflows/build-apk.yml` | Compilación de la APK y publicación de la web |
