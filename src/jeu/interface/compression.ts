/** Texte d'une partie, serré pour tenir dans un message. Sans compression dans ce navigateur, le texte reste en clair. */

/** Marque de tête d'un texte serré ; un texte en clair commence par une accolade. */
export const MARQUE = 'ROYAUME1:';

async function passer(octets: Uint8Array, par: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const flux = new Blob([octets as BlobPart]).stream().pipeThrough(par as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(flux as ReadableStream).arrayBuffer());
}

export async function serrer(texte: string): Promise<string> {
  try {
    const octets = await passer(new TextEncoder().encode(texte), new CompressionStream('deflate-raw'));
    let binaire = '';
    for (let i = 0; i < octets.length; i += 8192) binaire += String.fromCharCode(...octets.subarray(i, i + 8192));
    return MARQUE + btoa(binaire);
  } catch {
    return texte;
  }
}

/** Rend le texte en clair ; un texte jamais serré revient tel quel, null si le texte serré est coupé ou abîmé. */
export async function desserrer(colle: string): Promise<string | null> {
  const net = colle.trim();
  if (!net.startsWith(MARQUE)) return net;
  try {
    // Certaines messageries coupent les longs textes en lignes.
    const binaire = atob(net.slice(MARQUE.length).replace(/\s+/g, ''));
    return new TextDecoder('utf-8', { fatal: true }).decode(await passer(Uint8Array.from(binaire, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')));
  } catch {
    return null;
  }
}
