// One way to name a file the loaders fetch, and one error where it is missing.

/** A file the loaders take: a URL to fetch, a response fetched already, or its bytes. */
export type FileSource = string | URL | ArrayBuffer | Response;

/** The bytes of `source`; throws, naming `what`, where the server has no such file, a static server's fallback page
 *  included. */
export async function bytesOf(source: FileSource, what: string): Promise<ArrayBuffer> {
    if (source instanceof ArrayBuffer) return source;
    const response = source instanceof Response ? source : await fetch(source);
    if (!response.ok || response.headers.get("content-type")?.startsWith("text/html"))
        throw new Error(`sternenheer: ${response.status} fetching ${response.url || String(source)}; ${what}`);
    return response.arrayBuffer();
}

/** The bytes, gunzipped where they are gzip's, a server's content encoding having undone it or not. */
export async function unzipped(bytes: ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (view[0] !== 0x1f || view[1] !== 0x8b) return view.slice().buffer;
    const stream = new Blob([view.slice()]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer();
}
