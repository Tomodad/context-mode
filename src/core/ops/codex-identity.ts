import { relative, resolve, sep } from "node:path";
import { PLUGIN_CACHE_DIR_NAME, SERVER_KEY } from "../contracts/constants.ts";

/** Bind diagnostics to this bundle's exact marketplace and version. */
export function cachedCodexIdentity(home: string, bundle: string) {
  const root = resolve(home, "plugins", PLUGIN_CACHE_DIR_NAME);
  const parts = relative(root, resolve(bundle)).split(sep);
  const [market, name, version] = parts;
  if (parts.length !== 3 || name !== SERVER_KEY || !market || !version ||
      market === ".." || /[@/\\:]/.test(market)) return null;
  return { id: SERVER_KEY + "@" + market, root: resolve(bundle) };
}
