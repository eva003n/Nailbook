/** The address without its "?" part, which can hold a client's phone number or name. */
export function pathOnly(url: string): string {
  return url.replace(/\?.*$/s, "");
}
