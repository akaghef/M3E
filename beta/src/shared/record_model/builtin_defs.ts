// Extension definitions the code carries. They are not records: every device checks the same
// shape without a migration. A record may repeat one only when the content matches.

import { REIFIED_EXTENSION_DEF } from "../edge_details";
import { AGENT_ICON_EXTENSION_DEF } from "./agent_icon";
import { IMAGE_EXTENSION_DEF } from "../image_node";
import type { ExtensionDefRecord } from "./types";

/** The built-in list. Money and task stay out: the browser still writes their values as strings. */
export const BUILTIN_EXTENSION_DEFS: readonly ExtensionDefRecord[] = [IMAGE_EXTENSION_DEF, AGENT_ICON_EXTENSION_DEF, REIFIED_EXTENSION_DEF];

export function builtinExtensionDef(key: string): ExtensionDefRecord | undefined {
  return BUILTIN_EXTENSION_DEFS.find((def) => `${def.name}@${def.version}` === key);
}
