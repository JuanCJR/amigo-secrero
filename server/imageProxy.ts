/**
 * Proxy de imágenes para las miniaturas de la lista de deseos.
 * Algunas tiendas no dejan mostrar sus fotos en otros sitios (revisan el
 * Referer o bloquean el hotlink); este endpoint las pide por nosotros.
 * Solo entrega imágenes (máx. 4 MB) de hosts públicos por https.
 */

export function isPrivateHost(host: string) {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return h.startsWith('[');
}

const MAX_BYTES = 4 * 1024 * 1024;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

const fail = (status: number) => new Response(null, { status, headers: { 'cache-control': 'public, max-age=300' } });

function parseTarget(raw: string | null) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'https:' || isPrivateHost(u.hostname) || (u.port && u.port !== '443')) return null;
    return u;
  } catch {
    return null;
  }
}

export async function proxyImage(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405);
  let target = parseTarget(new URL(req.url).searchParams.get('u'));
  if (!target) return fail(400);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    // seguimos las redirecciones a mano para revisar cada destino
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(target.toString(), {
        signal: ctrl.signal,
        redirect: 'manual',
        headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8', referer: `${target.origin}/` },
      });
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (!loc) break;
      const next = parseTarget(new URL(loc, target).toString());
      if (!next) return fail(400);
      target = next;
      res = null;
    }
    if (!res || !res.ok || !res.body) return fail(502);
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    // SVG queda fuera: puede traer scripts
    if (!type.startsWith('image/') || type.includes('svg')) return fail(415);
    if (Number(res.headers.get('content-length') || 0) > MAX_BYTES) return fail(413);

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return fail(413);
      }
      chunks.push(value);
    }
    const out = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.byteLength;
    }
    return new Response(req.method === 'HEAD' ? null : out, {
      headers: {
        'content-type': type,
        'cache-control': 'public, max-age=604800, stale-while-revalidate=86400',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      },
    });
  } catch {
    return fail(504);
  } finally {
    clearTimeout(timer);
  }
}
