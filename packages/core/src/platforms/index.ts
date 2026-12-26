import type { Platform } from "../types";
import type { Publisher } from "./types";
import { youtube } from "./youtube";
import { instagram, facebook } from "./meta";
import { reddit } from "./reddit";
import { x } from "./x";

export const publishers: Record<Platform, Publisher> = { youtube, instagram, facebook, x, reddit };
export type { Publisher, PublishInput } from "./types";
export { GRAPH, metaPermalink } from "./meta";
export { x as xPublisher, X_SCOPES, xConfigured, makePkce, xToken } from "./x";
