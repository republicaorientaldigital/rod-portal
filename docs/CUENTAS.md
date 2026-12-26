# Activar cuentas, fotos y ciudades

## 1. Base de datos (obligatorio)
Supabase → **SQL Editor** → pegar todo `supabase-cuentas.sql` → **Run**. Tiene que terminar en
`LISTO: cuentas, foto y ciudades activadas`. No borra ni cambia datos y se puede repetir.
Con esto ya funcionan: apodo + contraseña, foto de la cédula (con aprobación) y ciudades guardadas con ranking.

Si más adelante se vuelve a ejecutar `supabase-pod.sql` o `supabase-partidos.sql`, hay que ejecutar de nuevo este archivo.

## 2. Dirección de regreso (obligatorio para Google y otros)
Supabase → **Authentication → URL Configuration**
- Site URL: `https://republicaorientaldigital.github.io/rod-portal/`
- Redirect URLs: `https://republicaorientaldigital.github.io/rod-portal/**`

## 3. Google
1. console.cloud.google.com → crear proyecto → **Google Auth Platform**: tipo *Externo*, nombre «República Oriental Digital».
2. **Clients → Create client → Web application**. En *Authorized redirect URIs*:
   `https://rfwrhoktawwtrjioaqiu.supabase.co/auth/v1/callback`
3. Copiar *Client ID* y *Client secret* en Supabase → **Authentication → Sign In / Providers → Google** → activar → Save.
4. En **Audience**, tocar **Publish app** (si queda en prueba, solo entran los usuarios de prueba).

## 4. Discord (opcional)
discord.com/developers → New Application → OAuth2 → Redirects: la misma dirección `/auth/v1/callback`.
Copiar Client ID y Secret en Supabase → Providers → Discord.

La página muestra sola un botón por cada proveedor activado; no hay que tocar el código.
El *Client secret* va únicamente en Supabase: nunca en el repositorio ni en la página.

## Cómo funciona
- `rod_sessions`: al entrar se crea una sesión (solo se guarda su hash). La clave de billetera de siempre sigue sirviendo.
- `rod_accounts`: une la cuenta externa con el ciudadano. El correo queda solo en Supabase Auth.
- `rod_passwords`: contraseña con bcrypt; 8 intentos fallidos bloquean 15 minutos.
- Si la administración genera una clave nueva para un ciudadano, se cierran sus sesiones y se anulan contraseña y cuentas vinculadas.
- Fotos: Admin → **Fotos y ciudades**. Nadie más las ve hasta que se aprueban; al rechazarlas se borran.
- Ciudades: el puntaje lo calcula el navegador, así que el ranking es solo por diversión y no entrega POD.
