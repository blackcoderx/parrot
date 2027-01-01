/** More notes than anyone keeps open; the rest of an address is ignored. */
const MAX_OPEN = 20;

/** The note ids in `?open=a,b,c`, each once. Used on the server and the client. */
export function openIds(param: string | null | undefined): string[] {
  return [...new Set((param ?? "").split(",").filter(Boolean))].slice(0, MAX_OPEN);
}
