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
  const rawPath = url.searchParams.get('path')?.trim();
  if (!rawPath) {
    return Response.json({ error: 'missing_path' }, { status: 400 });
  }
  const pathOnly = rawPath.split('?')[0];
  if (!pathOnly.startsWith('/subtitle/')) {
    return Response.json({ error: 'invalid path' }, { status: 400 });
  }
  const target = `${SUBDL_DL}${pathOnly}?api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(target);
  const text = await res.text();
  if (!res.ok) {
    let payload: Record<string, unknown> = { error: 'download_failed', status: res.status };
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed.error) payload.upstream = parsed.error;
      if (parsed.message) payload.message = parsed.message;
    } catch {
      /* corpo não-JSON */
    }
    return Response.json(payload, { status: res.status });
  }
  return new Response(text, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}