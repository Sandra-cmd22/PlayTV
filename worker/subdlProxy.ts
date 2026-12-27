const SUBDL_ORIGIN = 'https://api.subdl.com';
const SUBDL_DL = 'https://dl.subdl.com';

export async function handleSubdlSearch(
  url: URL,
  apiKey: string,
): Promise<Response> {
  const forward = new URL(`${SUBDL_ORIGIN}/api/v2/subtitles/search`);
  url.searchParams.forEach((v, k) => {
    if (k !== 'path') forward.searchParams.set(k, v);
  });
  const res = await fetch(forward.toString(), {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const text = await res.text();
  return new Response(text, {
    status: res.status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleSubdlDownload(
  url: URL,
  apiKey: string,
): Promise<Response> {
  const path = url.searchParams.get('path')?.trim();
  if (!path?.startsWith('/subtitle/')) {
    return Response.json({ error: 'invalid path' }, { status: 400 });
  }
  const target = `${SUBDL_DL}${path.split('?')[0]}`;
  const res = await fetch(target, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    return Response.json({ error: 'download_failed' }, { status: res.status });
  }
  const text = await res.text();
  return new Response(text, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}