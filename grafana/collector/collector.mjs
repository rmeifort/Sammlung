// Haus-Collector: fragt sonnenBatterie und Homebridge ab und stellt alles
// als Prometheus-Metriken unter /metrics bereit (VictoriaMetrics holt sie ab).
// Keine Abhängigkeiten, Node >= 20.
import http from 'node:http';
import fs from 'node:fs';

const cfg = {
  port: Number(process.env.PORT || 9105),
  host: process.env.HOST || '0.0.0.0',
  sonnenUrl: (process.env.SONNEN_URL || 'http://192.168.178.118').replace(/\/$/, ''),
  sonnenToken: process.env.SONNEN_TOKEN || '',
  hbUrl: (process.env.HOMEBRIDGE_URL || 'http://192.168.178.156:8581').replace(/\/$/, ''),
  hbUser: process.env.HOMEBRIDGE_USER || '',
  hbPass: process.env.HOMEBRIDGE_PASSWORD || '',
  hbPollSec: Number(process.env.HOMEBRIDGE_POLL_SECONDS || 30),
  roomsFile: process.env.ROOMS_FILE || '/config/rooms.json',
  // sonnen-Zähler (deviceid), an denen die Wallbox hängt
  wallboxMeters: (process.env.SONNEN_WALLBOX_DEVICE_IDS || '2,3').split(',').map((x) => x.trim()).filter(Boolean),
};

const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- Hilfen fürs Prometheus-Textformat ----------
const esc = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/\n/g, ' ').replace(/"/g, '\\"');
const fmtLabels = (l) => {
  const parts = Object.entries(l || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}="${esc(v)}"`);
  return parts.length ? `{${parts.join(',')}}` : '';
};
const num = (v) => {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

class Out {
  constructor() { this.help = new Map(); this.lines = []; }
  add(name, help, value, labels) {
    const n = num(value);
    if (n === null) return;
    if (!this.help.has(name)) { this.help.set(name, true); this.lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`); }
    this.lines.push(`${name}${fmtLabels(labels)} ${n}`);
  }
  toString() { return this.lines.join('\n') + '\n'; }
}

async function getJson(url, opts = {}, timeoutMs = 8000) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) { const e = new Error(`HTTP ${res.status} ${url}`); e.status = res.status; throw e; }
  return res.json();
}

// ---------- sonnenBatterie (lokale API v2) ----------
async function sonnenMetrics(out) {
  const t0 = Date.now();
  let s;
  try {
    const headers = cfg.sonnenToken ? { 'Auth-Token': cfg.sonnenToken } : {};
    s = await getJson(`${cfg.sonnenUrl}/api/v2/status`, { headers }, 5000);
  } catch (e) {
    out.add('sonnen_up', 'sonnenBatterie API erreichbar (1/0)', 0);
    log('sonnen:', e.message);
    return;
  }
  out.add('sonnen_up', 'sonnenBatterie API erreichbar (1/0)', 1);
  out.add('sonnen_scrape_seconds', 'Dauer der sonnen-Abfrage', (Date.now() - t0) / 1000);

  const prod = num(s.Production_W) ?? 0;
  const cons = num(s.Consumption_W) ?? 0;
  const grid = num(s.GridFeedIn_W) ?? 0;   // + = Einspeisung, - = Netzbezug
  const bat = num(s.Pac_total_W) ?? 0;     // + = Entladen, - = Laden

  out.add('sonnen_production_watts', 'PV-Erzeugung in W', prod);
  out.add('sonnen_consumption_watts', 'Hausverbrauch in W', cons);
  out.add('sonnen_consumption_avg_watts', 'Hausverbrauch Mittelwert in W', s.Consumption_Avg);
  out.add('sonnen_grid_feedin_watts', 'Netz: + Einspeisung / - Bezug in W', grid);
  out.add('sonnen_grid_import_watts', 'Netzbezug in W', Math.max(0, -grid));
  out.add('sonnen_grid_export_watts', 'Netzeinspeisung in W', Math.max(0, grid));
  out.add('sonnen_battery_power_watts', 'Batterie: + Entladen / - Laden in W', bat);
  out.add('sonnen_battery_charge_watts', 'Batterie-Ladeleistung in W', Math.max(0, -bat));
  out.add('sonnen_battery_discharge_watts', 'Batterie-Entladeleistung in W', Math.max(0, bat));
  out.add('sonnen_soc_percent', 'Ladestand für Nutzer (USOC) in %', s.USOC);
  out.add('sonnen_rsoc_percent', 'Relativer Ladestand (RSOC) in %', s.RSOC);
  out.add('sonnen_remaining_capacity_wh', 'Restkapazität in Wh', s.RemainingCapacity_Wh);
  out.add('sonnen_backup_buffer_percent', 'Notstrom-Reserve in %', s.BackupBuffer);
  out.add('sonnen_grid_frequency_hz', 'Netzfrequenz in Hz', s.Fac);
  out.add('sonnen_ac_voltage_volts', 'Netzspannung in V', s.Uac);
  out.add('sonnen_battery_voltage_volts', 'Batteriespannung in V', s.Ubat);
  out.add('sonnen_operating_mode', 'Betriebsmodus (Code)', s.OperatingMode);
  out.add('sonnen_on_grid', 'Netzbetrieb (1) / Inselbetrieb (0)', s.SystemStatus === 'OnGrid');
  out.add('sonnen_battery_charging', 'Batterie lädt (1/0)', s.BatteryCharging);
  out.add('sonnen_battery_discharging', 'Batterie entlädt (1/0)', s.BatteryDischarging);
  for (const [k, v] of Object.entries(s)) {
    if (k.startsWith('Flow')) out.add('sonnen_flow', 'Energiefluss aktiv (1/0)', v, { path: k.replace(/^Flow/, '') });
  }

  // Nur mit Token (sonnen-Dashboard > Software-Integration > JSON API, Lesezugriff):
  // Zählerstände der Messgeräte und Akku-Details. Alle Zahlenfelder werden generisch übernommen.
  if (!cfg.sonnenToken) return;
  const headers = { 'Auth-Token': cfg.sonnenToken };
  try {
    const meters = await getJson(`${cfg.sonnenUrl}/api/v2/powermeter`, { headers }, 5000);
    for (const m of Array.isArray(meters) ? meters : Object.values(meters)) {
      const labels = { direction: m.direction, deviceid: m.deviceid, channel: m.channel };
      for (const [k, v] of Object.entries(m)) {
        if (['deviceid', 'channel', 'direction'].includes(k)) continue;
        out.add('sonnen_meter', 'Messwert der sonnen-Zähler (direction = production/consumption)', v, { ...labels, field: k });
      }
      const wb = cfg.wallboxMeters.indexOf(String(m.deviceid));
      if (wb >= 0) {
        const wl = { wallbox: `Wallbox ${wb + 1}` };
        out.add('sonnen_wallbox_watts', 'Ladeleistung der Wallbox in W', m.w_total, wl);
        out.add('sonnen_wallbox_energy_kwh_total', 'Zählerstand der Wallbox in kWh', m.kwh_imported, wl);
        out.add('sonnen_wallbox_charging', 'Wallbox lädt (Leistung > 50 W)', (m.w_total || 0) > 50, wl);
        for (const ph of ['l1', 'l2', 'l3']) out.add('sonnen_wallbox_phase_amperes', 'Ladestrom je Phase in A', m[`a_${ph}`], { ...wl, phase: ph.toUpperCase() });
      }
    }
  } catch (e) { log('sonnen powermeter:', e.message); }
  try {
    const b = await getJson(`${cfg.sonnenUrl}/api/v2/battery`, { headers }, 5000);
    for (const [k, v] of Object.entries(b)) {
      if (typeof v === 'number' && v <= -273) continue; // Sensor nicht vorhanden
      out.add('sonnen_battery_info', 'Akku-Details aus /api/v2/battery', v, { field: k });
    }
  } catch (e) { log('sonnen battery:', e.message); }
  try {
    const d = await getJson(`${cfg.sonnenUrl}/api/v2/latestdata`, { headers }, 5000);
    const ic = d.ic_status || {};
    out.add('sonnen_full_charge_capacity_wh', 'Volle Ladekapazität in Wh', d.FullChargeCapacity);
    out.add('sonnen_setpoint_watts', 'Aktueller Sollwert (SetPoint) in W', d.SetPoint_W);
    out.add('sonnen_battery_modules', 'Anzahl Batteriemodule', ic.nrbatterymodules);
    out.add('sonnen_seconds_since_full_charge', 'Sekunden seit letzter Vollladung', ic.secondssincefullcharge);
    for (const [comp, key] of [['bms', 'statebms'], ['inverter', 'stateinverter'], ['core', 'statecorecontrolmodule']]) {
      if (ic[key] !== undefined) out.add('sonnen_component_state', 'Zustand einer Komponente (Info, Wert 1)', 1, { component: comp, state: ic[key] });
    }
    const eclipse = ic['Eclipse Led']?.['Eclipse Status'];
    if (eclipse) out.add('sonnen_eclipse_status', 'Status des Leuchtrings (Info, Wert 1)', 1, { status: eclipse });
    for (const group of ['DC Shutdown Reason', 'System Validation', 'MISC Status Bits', 'Microgrid Status']) {
      const flags = ic[group];
      if (!flags || typeof flags !== 'object') continue;
      const active = Object.entries(flags).filter(([, v]) => v === true);
      out.add('sonnen_status_flags_active', 'Anzahl gesetzter Status-/Fehlerbits je Gruppe', active.length, { group });
      for (const [reason] of active) out.add('sonnen_status_flag', 'Gesetztes Status-/Fehlerbit (Wert 1)', 1, { group, reason });
    }
  } catch (e) { log('sonnen latestdata:', e.message); }
}

// ---------- Homebridge (homebridge-config-ui-x API) ----------
let hbToken = null;
let hbCache = { lines: '', ok: 0, at: 0, error: 'noch nicht abgefragt' };

function loadRooms() {
  try { return JSON.parse(fs.readFileSync(cfg.roomsFile, 'utf8')); } catch { return {}; }
}

// Raum aus dem Gerätenamen ableiten (längere Begriffe zuerst). Überschreibbar per config/rooms.json.
const ROOM_WORDS = [
  ['Aussenmodul', 'Außen'], ['Außenmodul', 'Außen'], ['Zimmer Nick', 'Zimmer Nick'], ['Zimmer Tim', 'Zimmer Tim'],
  ['Flur DG', 'Flur DG'], ['Flur EG', 'Flur'], ['Gäste WC', 'Toilette'], ['Badezimmer', 'Bad'], ['Heizungskeller', 'Heizungskeller'],
  ['Arbeitszimmer', 'Arbeitszimmer'], ['Schlafzimmer', 'Schlafzimmer'], ['Wohnzimmer', 'Wohnzimmer'], ['Hobbyraum', 'Hobbyraum'],
  ['Abstellkammer', 'Abstellkammer'], ['Dachboden', 'Dachboden'], ['Toilette', 'Toilette'], ['Küche', 'Küche'], ['Sauna', 'Sauna'],
  ['Garage', 'Garage'], ['Garten', 'Garten'], ['Terrasse', 'Terrasse'], ['Haustür', 'Haustür'], ['Pool', 'Pool'], ['Wohnung', 'Wohnung'],
  ['Flur', 'Flur'], ['Bad', 'Bad'], ['Nick', 'Zimmer Nick'], ['Tim', 'Zimmer Tim'],
];
function roomFor(names, rooms) {
  for (const n of names) if (n && rooms[n]) return rooms[n];
  for (const n of names) {
    if (!n) continue;
    for (const [w, r] of ROOM_WORDS) if (new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u').test(n)) return r;
  }
  return '';
}

// Lesbarer Anzeigename: Netatmo-Präfix kürzen, Typ-Endungen weg, generische Kanäle mit Gerätenamen ergänzen.
function labelFor(serviceName, accessory) {
  let l = serviceName.replace(/^Mein Haus \(Weather Station\) /, 'Netatmo ')
    .replace(/ (Temperature|Humidity|Battery|Room Main|Weather Main)$/, '')
    .replace(/Wandthermostat mit Schaltausgang - für Markenschalter/, 'Wandthermostat').trim();
  if (/^(switch|Switch) \d+$/.test(l) && accessory && accessory !== serviceName) l = `${accessory} · ${l}`;
  return l;
}

async function hbLogin() {
  const r = await getJson(`${cfg.hbUrl}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: cfg.hbUser, password: cfg.hbPass }),
  });
  hbToken = r.access_token;
}

async function hbGet(path, timeoutMs = 20000) {
  if (!hbToken) await hbLogin();
  try {
    return await getJson(`${cfg.hbUrl}${path}`, { headers: { authorization: `Bearer ${hbToken}` } }, timeoutMs);
  } catch (e) {
    if (e.status === 401) { await hbLogin(); return getJson(`${cfg.hbUrl}${path}`, { headers: { authorization: `Bearer ${hbToken}` } }, timeoutMs); }
    throw e;
  }
}

// Diese Merkmale sind Konfiguration/Bezeichner und keine Messwerte.
const SKIP_CHAR = new Set(['Identify', 'Name', 'ConfiguredName', 'Version', 'FirmwareRevision', 'HardwareRevision', 'SerialNumber', 'Manufacturer', 'Model', 'ServiceLabelIndex', 'ServiceLabelNamespace', 'IsConfigured', 'Identifier']);

async function pollHomebridge() {
  if (!cfg.hbUser || !cfg.hbPass) { hbCache = { lines: '', ok: 0, at: Date.now(), error: 'HOMEBRIDGE_USER/PASSWORD fehlen' }; return; }
  const out = new Out();
  try {
    const rooms = loadRooms();
    // Child-Bridges: MAC-Kennung -> Name/Plugin, damit jedes Gerät seiner Bridge zugeordnet wird
    const bridges = {};
    try {
      for (const k of await hbGet('/api/status/homebridge/child-bridges')) bridges[k.username] = { name: k.name, plugin: k.plugin, ok: k.status === 'ok' };
    } catch (e) { log('homebridge child-bridges:', e.message); }
    const accessories = await hbGet('/api/accessories', 45000);
    const roomTemps = [];
    const roomHums = [];
    let count = 0;
    const byType = {};
    for (const svc of accessories) {
      const info = svc.accessoryInformation || {};
      const name = svc.serviceName || info.Name || 'unbekannt';
      const accessory = info.Name || name;
      let label = labelFor(name, accessory);
      const room = roomFor([name, accessory, label], rooms);
      // Netatmo-Hauptmodul heißt nur "Weather Station": nach dem zugeordneten Raum benennen
      if (label === 'Netatmo Weather Station' && room) label = `Netatmo ${room}`;
      const br = bridges[svc.instance?.username] || { name: 'Homebridge (Haupt-Bridge)', plugin: 'homebridge' };
      const base = {
        name, label, accessory, room,
        service_type: svc.type,
        bridge: br.name,
        plugin: br.plugin,
        manufacturer: info.Manufacturer,
        model: info.Model,
        id: svc.uniqueId,
      };
      // Kandidaten für "eine Temperatur je Raum": Netatmo/Sensor (3) > Wandthermostat (2) > Heizkörperthermostat (1)
      const v = svc.values || {};
      const isForecast = br.plugin === 'homebridge-ws' || svc.type === 'Weather';
      if (room && !isForecast) {
        const prio = svc.type === 'TemperatureSensor' || svc.type === 'HumiditySensor' ? 3 : /Wandthermostat/.test(name) ? 2 : 1;
        if (typeof v.CurrentTemperature === 'number') roomTemps.push({ room, prio, value: v.CurrentTemperature, label });
        if (typeof v.CurrentRelativeHumidity === 'number') roomHums.push({ room, prio, value: v.CurrentRelativeHumidity, label });
      }
      count++;
      byType[svc.type] = (byType[svc.type] || 0) + 1;
      // Manche Tuya-Steckdosen melden Spannung und Leistung in Zehntel (2354 statt 235,4 V),
      // Netatmo den Luftdruck in Zehntel-hPa. Hier auf echte Einheiten umrechnen.
      const tenth = typeof v.Voltage === 'number' && v.Voltage > 1000;
      const scale = (type, value) => {
        if (typeof value !== 'number') return value;
        if (tenth && (type === 'Voltage' || type === 'Consumption')) return value / 10;
        if (type === 'AirPressure' && value > 2000) return value / 10;
        return value;
      };
      for (const c of svc.serviceCharacteristics || []) {
        if (SKIP_CHAR.has(c.type) || c.canRead === false) continue;
        if (!['bool', 'int', 'float', 'uint8', 'uint16', 'uint32', 'uint64'].includes(c.format)) continue;
        out.add('homebridge_characteristic', 'Wert eines HomeKit-Merkmals (Bool als 1/0)', scale(c.type, c.value), { ...base, characteristic: c.type, unit: c.unit });
      }
    }
    const perRoom = (list, metric, help) => {
      const best = {};
      for (const c of list) if (!best[c.room] || c.prio > best[c.room][0].prio) best[c.room] = [c]; else if (c.prio === best[c.room][0].prio) best[c.room].push(c);
      for (const [room, cs] of Object.entries(best)) {
        out.add(metric, help, cs.reduce((a, c) => a + c.value, 0) / cs.length, { room, source: cs.map((c) => c.label).join(', ') });
      }
    };
    perRoom(roomTemps, 'homebridge_room_temperature_celsius', 'Temperatur je Raum (bester verfügbarer Sensor, gemittelt)');
    perRoom(roomHums, 'homebridge_room_humidity_percent', 'Luftfeuchte je Raum (bester verfügbarer Sensor, gemittelt)');
    out.add('homebridge_services_total', 'Anzahl HomeKit-Dienste über alle Bridges', count);
    for (const [t, n] of Object.entries(byType)) out.add('homebridge_services_by_type', 'Anzahl Dienste je Typ', n, { service_type: t });

    // Gesundheit der Bridges und des Servers (Fehler hier sind nicht kritisch)
    const optional = async (fn) => { try { await fn(); } catch (e) { log('homebridge optional:', e.message); } };
    await optional(async () => {
      const kids = await hbGet('/api/status/homebridge/child-bridges');
      for (const k of kids) out.add('homebridge_child_bridge_up', 'Child-Bridge läuft (1/0)', k.status === 'ok', { bridge: k.name, plugin: k.plugin });
    });
    await optional(async () => {
      const st = await hbGet('/api/status/homebridge');
      out.add('homebridge_running', 'Homebridge-Hauptprozess läuft (1/0)', ['up', 'ok'].includes(st.status));
    });
    await optional(async () => {
      const cpu = await hbGet('/api/status/cpu');
      out.add('homebridge_host_cpu_load_percent', 'CPU-Last des Homebridge-Hosts in %', cpu.currentLoad);
      out.add('homebridge_host_cpu_temperature_celsius', 'CPU-Temperatur des Homebridge-Hosts', cpu.cpuTemperature?.main);
    });
    await optional(async () => {
      const ram = await hbGet('/api/status/ram');
      out.add('homebridge_host_memory_total_bytes', 'RAM gesamt', ram.mem?.total);
      out.add('homebridge_host_memory_available_bytes', 'RAM verfügbar', ram.mem?.available);
    });
    await optional(async () => {
      const up = await hbGet('/api/status/uptime');
      out.add('homebridge_host_uptime_seconds', 'Laufzeit des Hosts', up.time?.uptime);
      out.add('homebridge_process_uptime_seconds', 'Laufzeit des Homebridge-UI-Prozesses', up.processUptime);
    });

    hbCache = { lines: out.toString(), ok: 1, at: Date.now(), error: '' };
  } catch (e) {
    hbCache = { ...hbCache, ok: 0, error: e.message };
    log('homebridge:', e.message);
  }
}

async function loopHomebridge() {
  await pollHomebridge();
  setTimeout(loopHomebridge, cfg.hbPollSec * 1000);
}

// ---------- HTTP-Server ----------
// /metrics/sonnen (häufig abfragen), /metrics/homebridge (seltener), /metrics (beides)
http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/metrics' || path === '/metrics/sonnen' || path === '/metrics/homebridge') {
    const out = new Out();
    if (path !== '/metrics/homebridge') await sonnenMetrics(out);
    if (path !== '/metrics/sonnen') {
      out.add('homebridge_up', 'Homebridge-API zuletzt erfolgreich abgefragt (1/0)', hbCache.ok);
      out.add('homebridge_last_poll_age_seconds', 'Alter der letzten Homebridge-Abfrage', (Date.now() - hbCache.at) / 1000);
    }
    res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4' });
    res.end(out.toString() + (path !== '/metrics/sonnen' && hbCache.ok ? hbCache.lines : ''));
  } else if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ homebridge: { ok: !!hbCache.ok, error: hbCache.error, at: new Date(hbCache.at).toISOString() } }));
  } else { res.writeHead(404); res.end(); }
}).listen(cfg.port, cfg.host, () => log(`Collector läuft auf :${cfg.port} (sonnen ${cfg.sonnenUrl}, Homebridge ${cfg.hbUrl})`));

loopHomebridge();
