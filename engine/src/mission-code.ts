/**
 * Mission codes: a compact, URL-safe, content-independent encoding of a MissionDesign.
 * Format: "SP1-" + base64url(UTF-8 of the fields joined by '~'). Pure; no content lookup.
 * "SP2-" (v2) is a design with player operations: no player names, then the plan, then a checksum.
 */
import { DENSITY_MAX_ALT_KM, DENSITY_MIN_ALT_KM } from './constants';
import type { FormFactor, MissionDesign, OperationsPlan, OrbitType, PartSlot, RoleAssignments, RoleId, SimMode, StormPolicy, StripAction } from './contracts';

const VERSION = 'SP1';
const VERSION_OPS = 'SP2';
const SLOTS: PartSlot[] = ['camera', 'panels', 'battery', 'radio', 'computer', 'pointing', 'fuel'];
const ROLES: RoleId[] = ['systems-lead', 'science', 'power-spacecraft', 'orbit-comms'];
const FF: FormFactor[] = ['1U', '3U', '6U'];
const ORBIT: Record<OrbitType, string> = { SSO: 'S', 'ISS51.6': 'I' };
const MODE: Record<SimMode, string> = { plan: 'p', truth: 't' };
const POLICY: Record<StormPolicy, string> = { 'ride-out': 'r', 'safe-mode': 's' };
const SEP = '~';

const inv = <K extends string>(m: Record<K, string>): Record<string, K> =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<string, K>;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** UTF-8 bytes of a string via encodeURIComponent (ES only, no DOM/Node globals). */
function utf8(s: string): number[] {
  const e = encodeURIComponent(s);
  const out: number[] = [];
  for (let i = 0; i < e.length; i++) {
    if (e[i] === '%') {
      out.push(parseInt(e.slice(i + 1, i + 3), 16));
      i += 2;
    } else out.push(e.charCodeAt(i));
  }
  return out;
}

function b64urlEncode(s: string): string {
  const b = utf8(s);
  let o = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    o += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    if (i + 1 < b.length) o += B64[(n >> 6) & 63]!;
    if (i + 2 < b.length) o += B64[n & 63]!;
  }
  return o;
}

function b64urlDecode(s: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('mission code: bad characters');
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const c = s.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < c.length ? B64.indexOf(c[k]!) : 0);
    bytes.push((n >> 16) & 255);
    if (c.length > 2) bytes.push((n >> 8) & 255);
    if (c.length > 3) bytes.push(n & 255);
  }
  try {
    return decodeURIComponent(bytes.map((x) => '%' + x.toString(16).padStart(2, '0')).join(''));
  } catch {
    throw new Error('mission code: not UTF-8');
  }
}

/** Free-text fields (ids, names) are percent-encoded so they can never contain the separator. */
const enc = (s: string): string => encodeURIComponent(s).replace(/~/g, '%7E');
const dec = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    throw new Error('mission code: bad text');
  }
};
/** A real calendar date inside the contract's launch timeline (MissionDesign.launchDate, 2015-01-01..2026-12-31). */
const validLaunchDate = (d: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '2015-01-01' || d > '2026-12-31') return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
};

const ACTION: Record<StripAction, string> = { hold: 'h', send: 's' };
/** DONKI storm ids and strip ids in short form; anything else travels as text after a dot. */
const longText = (s: string): string => {
  if (!s.startsWith('.')) throw new Error('mission code: bad plan');
  return dec(s.slice(1));
};
const shortStorm = (id: string): string => {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):00-GST-(\d{3})$/.exec(id);
  return m ? m.slice(1).join('') : '.' + enc(id);
};
const longStorm = (s: string): string => {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d{3})$/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00-GST-${m[6]}` : longText(s);
};
const shortStrip = (id: string): string => (/^o[1-9]-s[1-9]$/.test(id) ? id[1]! + id[4]! : '.' + enc(id));
const longStrip = (s: string): string => (/^[1-9][1-9]$/.test(s) ? `o${s[0]}-s${s[1]}` : longText(s));

/** Entries as "<id>:<letter>" joined by commas; enc() leaves neither character in an id. */
const packPlan = <V extends string>(m: Record<string, V> | undefined, short: (id: string) => string, letters: Record<V, string>): string =>
  m ? '=' + Object.entries(m).filter(([, v]) => Object.hasOwn(letters, v as string)).map(([k, v]) => `${short(k)}:${letters[v as V]}`).join(',') : '';
function openPlan<V extends string>(s: string, long: (s: string) => string, letters: Record<V, string>): Record<string, V> | undefined {
  if (s === '') return undefined;
  if (!s.startsWith('=')) throw new Error('mission code: bad plan');
  const back = inv(letters);
  const out: [string, V][] = [];
  for (const e of s.length > 1 ? s.slice(1).split(',') : []) {
    const [id, v, ...more] = e.split(':');
    if (id === undefined || v === undefined || more.length || !Object.hasOwn(back, v)) throw new Error('mission code: bad plan');
    out.push([long(id), back[v]!]);
  }
  return Object.fromEntries(out) as Record<string, V>;
}
const checksum = (s: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};

/** SP1 for a design without player operations (unchanged, names included); SP2 with them, names left out. */
export function encodeMission(d: MissionDesign): string {
  const { ops } = d;
  if (!ops) return `${VERSION}-${b64urlEncode(fieldsOf(d).join(SEP))}`;
  const { roles: _names, ...rest } = d;
  const body = [...fieldsOf(rest), POLICY[ops.standingOrder] ?? POLICY['ride-out'], packPlan(ops.storms, shortStorm, POLICY), packPlan(ops.strips, shortStrip, ACTION)].join(SEP);
  return `${VERSION_OPS}-${b64urlEncode(body + SEP + checksum(body))}`;
}

function fieldsOf(d: MissionDesign): string[] {
  const roles = d.roles ? ROLES.map((r) => (d.roles![r] === undefined ? '' : '=' + enc(d.roles![r]!))).join(',') : '';
  return [
    enc(d.scenarioId),
    ...SLOTS.map((s) => enc(d.parts[s])),
    d.formFactor,
    ORBIT[d.orbit.type],
    String(d.orbit.altitudeKm),
    enc(d.rocketId),
    d.launchDate,
    MODE[d.mode],
    String(d.seed >>> 0),
    d.stormPolicy ? POLICY[d.stormPolicy] : '',
    d.roles ? 'R' + roles : '',
  ];
}

export function decodeMission(code: string): MissionDesign {
  const c = code.trim();
  const dash = c.indexOf('-');
  const version = c.slice(0, Math.max(0, dash));
  if (version !== VERSION && version !== VERSION_OPS) throw new Error('mission code: unknown version');
  const f = b64urlDecode(c.slice(dash + 1)).split(SEP);
  if (version === VERSION) return designOf(f);
  const sum = f.pop();
  if (f.length !== 20 || sum !== checksum(f.join(SEP))) throw new Error('mission code: damaged');
  const [standing, storms, strips] = f.splice(17) as [string, string, string];
  const standingOrder = inv(POLICY)[standing];
  if (!standingOrder || f[16] !== '') throw new Error('mission code: bad plan');
  const st = openPlan(storms, longStorm, POLICY);
  const sp = openPlan(strips, longStrip, ACTION);
  const ops: OperationsPlan = { standingOrder, ...(st ? { storms: st } : {}), ...(sp ? { strips: sp } : {}) };
  return { ...designOf(f), ops };
}

function designOf(f: string[]): MissionDesign {
  if (f.length !== 17) throw new Error('mission code: wrong field count');
  const [scenario, ...tail] = f as [string, ...string[]];
  const partIds = tail.slice(0, 7);
  const [ff, orbit, alt, rocket, date, mode, seed, policy, roles] = tail.slice(7) as string[];
  if (!FF.includes(ff as FormFactor)) throw new Error('mission code: bad form factor');
  const orbitType = inv(ORBIT)[orbit!];
  const simMode = inv(MODE)[mode!];
  if (!orbitType || !simMode) throw new Error('mission code: bad orbit or mode');
  const altitudeKm = Number(alt);
  const seedN = Number(seed);
  if (!/^\d+(\.\d+)?$/.test(alt!) || !Number.isFinite(altitudeKm) || altitudeKm < DENSITY_MIN_ALT_KM || altitudeKm > DENSITY_MAX_ALT_KM || !/^\d+$/.test(seed!) || seedN > 0xffffffff) throw new Error('mission code: bad number');
  if (!validLaunchDate(date!)) throw new Error('mission code: bad date');

  const parts = Object.fromEntries(SLOTS.map((s, i) => [s, dec(partIds[i]!)])) as MissionDesign['parts'];
  const design: MissionDesign = {
    scenarioId: dec(scenario),
    parts,
    formFactor: ff as FormFactor,
    orbit: { type: orbitType, altitudeKm },
    rocketId: dec(rocket!),
    launchDate: date!,
    mode: simMode,
    seed: seedN,
  };
  if (roles) {
    if (!roles.startsWith('R')) throw new Error('mission code: bad roles');
    const vals = roles.slice(1).split(',');
    if (vals.length !== ROLES.length) throw new Error('mission code: bad roles');
    const ra: RoleAssignments = {};
    ROLES.forEach((r, i) => {
      const v = vals[i]!;
      if (v.startsWith('=')) ra[r] = dec(v.slice(1));
    });
    design.roles = ra;
  }
  if (policy) {
    const p = inv(POLICY)[policy];
    if (!p) throw new Error('mission code: bad storm policy');
    design.stormPolicy = p;
  }
  return design;
}
