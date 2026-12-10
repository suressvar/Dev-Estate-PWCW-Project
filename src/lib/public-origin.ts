export function publicOrigin(requestOrigin: string) {
  const configured = process.env.ESTATE_PUBLIC_ORIGIN;
  if (!configured) return requestOrigin;
  const url = new URL(configured);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('ESTATE_PUBLIC_ORIGIN must be an HTTP(S) origin.');
  }
  return url.origin;
}
