import path from "node:path";

/** Everything the app saves lives under this folder. */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
