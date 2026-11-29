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
