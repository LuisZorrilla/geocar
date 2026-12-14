/**
 * Prints the traccar.xml block that connects Traccar to this panel and to the `geocar`
 * PostgreSQL database (schema `traccar`, see `npm run traccar:db`), with the real
 * INGEST_TOKEN and TRACCAR_DB_PASSWORD from .env, so no secret is copied by hand.
 *
 *   npm run traccar:config                     # panel and PostgreSQL on the same machine (pilot on a PC)
 *   npm run traccar:config -- --panel-url http://api:3000 --db-host postgres   # Docker network on the VPS
 */
import 'dotenv/config';

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const panelUrl = (arg('--panel-url') ?? `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const token = process.env.INGEST_TOKEN;
const dbPassword = process.env.TRACCAR_DB_PASSWORD;

const missing: string[] = [];
if (!token) missing.push('INGEST_TOKEN (sin él, la ingesta del panel está deshabilitada)');
if (!dbPassword) missing.push('TRACCAR_DB_PASSWORD (clave del usuario "traccar" de PostgreSQL; luego corre npm run traccar:db)');
if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
if (missing.length) {
  console.error('Faltan variables en .env:');
  for (const m of missing) console.error(`  - ${m}`);
  console.error('Para generar un secreto:');
  console.error('  node -e "console.log(require(\'crypto\').randomBytes(24).toString(\'hex\'))"');
  process.exit(1);
}

// Same server and database as the panel; only the host may differ (Docker service name on the VPS).
const db = new URL(process.env.DATABASE_URL!);
const dbHost = arg('--db-host') ?? db.hostname;
const dbPort = db.port || '5432';
const dbName = decodeURIComponent(db.pathname.replace(/^\//, ''));
const xmlEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;').replace(/"/g, '&quot;');

const xml = `
    <!-- ===== GeoCar: base de datos (misma base que el panel, esquema "traccar") ===== -->
    <entry key='database.driver'>org.postgresql.Driver</entry>
    <entry key='database.url'>jdbc:postgresql://${dbHost}:${dbPort}/${dbName}</entry>
    <entry key='database.user'>traccar</entry>
    <entry key='database.password'>${xmlEscape(dbPassword!)}</entry>

    <!-- ===== GeoCar: reenvío de Traccar al panel ===== -->
    <entry key='forward.url'>${panelUrl}/ingest/traccar/position</entry>
    <entry key='forward.type'>json</entry>
    <entry key='forward.header'>Authorization: Bearer ${token}</entry>
    <entry key='forward.retry.enable'>true</entry>

    <entry key='event.forward.url'>${panelUrl}/ingest/traccar/event</entry>
    <entry key='event.forward.header'>Authorization: Bearer ${token}</entry>

    <!-- Puertos de las cámaras: no hace falta definirlos. Verificado en Traccar 6.17:
         jt808 escucha en 5015 (posiciones) y jt1078 en 5263 (video) por defecto.
         Solo si necesitas cambiarlos: <entry key='jt808.port'>5015</entry> y <entry key='jt1078.port'>5263</entry>
         (en versiones anteriores de Traccar el protocolo JT808 se llamaba 'huabao').
         OBD-II Teltonika (FMC003): el protocolo teltonika escucha en 5027 por defecto;
         solo si necesitas cambiarlo: <entry key='teltonika.port'>5027</entry> -->
    <!-- ===== fin GeoCar ===== -->
`;

console.log('Antes, una sola vez: npm run traccar:db (crea el usuario y el esquema "traccar" en la base).');
console.log('En traccar.xml (Windows: C:\\Program Files\\Traccar\\conf\\traccar.xml):');
console.log('  1. BORRA las 4 líneas database.* que trae de fábrica (las de H2).');
console.log('  2. Pega este bloque dentro de <properties> ... </properties>.');
console.log('  3. Reinicia el servicio "Traccar".');
console.log(xml);
console.log('Contiene el token de ingesta y la clave de la base: no lo compartas ni lo subas a git.');
