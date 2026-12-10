# R.O.D. · Portal Oficial Ficticio (GitHub Pages)

Web **estática, gratuita y sin dominio propio**, inspirada en el portal adjunto. Se publica con GitHub Pages en:

```
https://<tu-usuario>.github.io/rod-portal/
```

> **Aviso:** La República Oriental Digital es un proyecto ficticio de entretenimiento y simulación política. No es un Estado ni una institución pública. No solicita datos personales reales. El padrón ficticio (apodo, departamento y afiliación) es público y se guarda en Supabase.

## Funciones

- **6 secciones SPA:** Inicio, Ciudadanía y Cédula, Gobierno y Deptos., Parlamento y Elecciones, Economía (POD) y Constitución.
- **Aviso legal permanente** arriba y abajo, con política de privacidad.
- **Registro ficticio** con apodo, los 19 departamentos y afiliación política simulada.
- **Número correlativo** `ROD-000001`, `ROD-000002`, … en orden de registro.
- **Contador** que aumenta con cada registro (meta simbólica de 100 para la primera elección).
- **Cédula digital** en pantalla y **descarga PNG** con número, apodo, departamento, afiliación y sello de documento ficticio.
- **Mini Departamento Digital con mapa geográfico de Uruguay:** los 19 departamentos son un SVG interactivo. Cada persona registrada aparece como un punto dorado en el departamento que eligió, y ese departamento se ilumina con su nivel de ocupación. Al tocar un departamento del mapa se selecciona automáticamente en el formulario.
- **Padrón de ciudadanos** buscable; al hacer clic en un ciudadano se muestra su cédula.
- Diseño responsive, menú móvil y avisos tipo toast.

## Publicar gratis (sin dominio)

1. Crea un repositorio **público** en GitHub, por ejemplo `rod-portal`.
2. Sube `index.html`, `map-data.js` y `README.md` a la rama `main`.
3. En **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`
   - **Folder:** `/ (root)`
   - Guarda.
4. En 1–2 minutos estará en `https://<tu-usuario>.github.io/rod-portal/`.

Si el repositorio se llama `<tu-usuario>.github.io`, la URL será `https://<tu-usuario>.github.io/`.

## Probar en local

```bash
python -m http.server 8000
```

Abre `http://localhost:8000`.

## Crédito del mapa

La geometría de los 19 departamentos se adaptó de **“Uruguay departments.svg”** (NielsF, Wikimedia Commons), bajo licencia **CC BY-SA 3.0 / GFDL**. El archivo `map-data.js` contiene los trazados SVG; el resto del diseño y la lógica son propios del proyecto ROD.

## Padrón público compartido (Supabase)

Los registros se guardan en una base de datos gratuita de **Supabase**, así que el contador, el padrón, el mapa y los departamentos son **los mismos para todos los visitantes** y se actualizan en vivo.

- La tabla y sus reglas están en [`supabase-setup.sql`](supabase-setup.sql) (se ejecuta una vez en Supabase → SQL Editor).
- Los visitantes solo pueden **leer** el padrón y **registrarse**; no pueden editar ni borrar registros.
- La página usa solo la clave pública (`sb_publishable_…`). **Nunca** pongas la clave `sb_secret_…` en el código.
- El número `ROD-000001`, `ROD-000002`, … sigue el orden de registro.
- Para borrar registros (por ejemplo, apodos ofensivos), usa Supabase → Table Editor → `citizens`.
- Supabase pausa los proyectos gratuitos tras 7 días sin actividad; se reactivan desde el panel.

Las leyes del Parlamento siguen guardándose solo en el navegador de cada visitante (`localStorage`).

## Sistema POD: videos, billetera, movimientos y tienda

Implementa la propuesta «Videos, participación y economía virtual» y su anexo «Tienda de premios ROD».

**Secciones nuevas:** `#videos` (YouTube y TikTok, comentarios y desafíos), `#billetera` (saldo, movimientos, premios y ranking), `#tienda` (catálogo canjeable con POD) y `#admin` (panel administrativo, enlazado en el pie de página).

### Instalación (una sola vez)

1. Supabase → **SQL Editor** → pegar y ejecutar [`supabase-pod.sql`](supabase-pod.sql).
2. En el mismo editor, definir la clave del panel (mínimo 12 caracteres, no la publiques):
   ```sql
   update public.pod_config set admin_key_hash = public._pod_hash('TU-CLAVE-LARGA') where id = 1;
   ```
3. Entrar a `…/rod-portal/#admin` con esa clave y publicar los primeros videos y actividades.

Mientras el paso 1 no esté hecho, la web funciona igual que antes y las secciones nuevas muestran «En instalación».

### Cómo funciona

- **Identidad sin datos personales:** al registrarse, cada ciudadano recibe una *clave de billetera* (se guarda en su navegador y puede copiarla para usarla en otro dispositivo). Los ciudadanos registrados antes del sistema activan su billetera con su apodo. Si alguien pierde la clave o un apodo fue activado por otra persona, el panel genera una clave nueva conservando el saldo.
- **Saldo solo en el servidor:** las tablas `pod_*` están cerradas al público; todo cambio pasa por funciones `security definer` que registran cada movimiento (saldo = suma de movimientos). No se puede modificar el saldo desde el navegador.
- **Videos de YouTube (10 POD sugeridos):** se integran con el reproductor oficial. Al empezar se registra la reproducción en el servidor y el cobro solo se acepta si pasó el tiempo real del video (85 % de la duración cargada por el admin), una vez por video y con límite diario configurable. No prueba atención, pero un clic no alcanza.
- **TikTok:** se muestra integrado o como enlace; no paga por reproducción (no se puede verificar).
- **Comentarios (5 POD) y desafíos (20 POD):** el ciudadano envía su usuario externo y el código publicado junto al video; la administración aprueba o rechaza.
- **Tienda:** catálogo inicial del anexo (insignia 100, marco 150, diploma 200, bandera 250, VIP 30 días 400, trofeo 500) y premios físicos de evento cargados como ocultos y sin stock. Cada canje descuenta en el servidor; cancelar un canje desde el panel reembolsa los POD.
- **Panel:** publicar/editar actividades, revisar participaciones, editar catálogo y stock, gestionar canjes, ajustar saldos, generar claves nuevas y cambiar saldo inicial y límite diario.

Los POD son puntos ficticios de juego: no se venden, no se retiran, no se cambian por dinero y no son inversión ni medio de pago.
