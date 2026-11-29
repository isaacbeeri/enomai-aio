import dns from 'node:dns/promises';
import net from 'node:net';

function expandIpv6ToGroups(ip) {
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

  // Handle trailing dotted IPv4 in IPv6 (e.g. ::ffff:127.0.0.1)
  const convertTrailingIpv4 = (parts) => {
    if (parts.length === 0) return parts;
    const last = parts[parts.length - 1];
    if (net.isIPv4(last)) {
      const octets = last.split('.').map(Number);
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      return [...parts.slice(0, -1), hi, lo];
    }
    return parts;
  };

  const lParts = convertTrailingIpv4(left);
  const rParts = convertTrailingIpv4(right);
  const missing = 8 - (lParts.length + rParts.length);
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;

  const groups = [
    ...lParts,
    ...Array(Math.max(0, missing)).fill('0'),
    ...rParts,
  ];
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;
  return nums;
}

export function isPrivateOrReservedIp(rawIp) {
  const ip = String(rawIp || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];

  if (!ip) return true;

  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIp(v4);
    }
  }

  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8 ("this network")
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
    if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark testing
    if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
    if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved/broadcast
    return false;
  }

  if (ipVersion === 6) {
    const groups = expandIpv6ToGroups(ip);
    if (!groups) return true;

    const allZeroExceptLast = groups.slice(0, 7).every((g) => g === 0);
    if (allZeroExceptLast && (groups[7] === 0 || groups[7] === 1)) {
      return true; // :: and ::1
    }

    // IPv4-mapped IPv6 ::ffff:0:0/96 (expanded)
    if (
      groups[0] === 0 && groups[1] === 0 && groups[2] === 0 &&
      groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff
    ) {
      const hi = groups[6];
      const lo = groups[7];
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIp(v4);
    }

    // IPv4-compatible IPv6 ::/96
    if (
      groups[0] === 0 && groups[1] === 0 && groups[2] === 0 &&
      groups[3] === 0 && groups[4] === 0 && groups[5] === 0
    ) {
      return true;
    }

    // fc00::/7 Unique Local Addresses
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-Local
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // ff00::/8 Multicast
    if ((groups[0] & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 Documentation
    if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;
    // 64:ff9b::/96 NAT64
    if (
      groups[0] === 0x0064 && groups[1] === 0xff9b &&
      groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0
    ) {
      return true;
    }
    // 100::/64 Discard-Only
    if (groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0) {
      return true;
    }

    return false;
  }

  return true;
}

export async function assertPublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw Object.assign(new Error('Invalid URL'), { statusCode: 400 });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Only http/https URLs are allowed'), { statusCode: 400 });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('URLs with embedded credentials are not allowed'), { statusCode: 400 });
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === 'metadata.goog'
  ) {
    throw Object.assign(new Error('Non-public target host blocked'), { statusCode: 403 });
  }

  const ipVer = net.isIP(host);
  if (ipVer) {
    if (isPrivateOrReservedIp(host)) {
      throw Object.assign(new Error('Private or reserved IP blocked'), { statusCode: 403 });
    }
    return {
      url: parsed,
      address: host,
      family: ipVer,
      addresses: [{ address: host, family: ipVer }],
    };
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw Object.assign(new Error('Could not resolve target host'), { statusCode: 400 });
  }

  for (const rec of resolved) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw Object.assign(new Error('Target resolved to a private or reserved IP'), { statusCode: 403 });
    }
  }

  const primary = resolved.find((r) => r.family === 4) || resolved[0];
  return {
    url: parsed,
    address: primary.address,
    family: primary.family,
    addresses: resolved,
  };
}

export function createPinnedLookup(address, family) {
  return function pinnedLookup(_hostname, options, callback) {
    let cb = callback;
    let opts = options;
    if (typeof options === 'function') {
      cb = options;
      opts = {};
    }
    if (opts && opts.all) {
      return process.nextTick(() => cb(null, [{ address, family }]));
    }
    return process.nextTick(() => cb(null, address, family));
  };
}
