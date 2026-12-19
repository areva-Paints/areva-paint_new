// Validate before Vite copies public assets or a source export reads folders.
import "dotenv/config";
import { assertPrivateDataDirectory } from "../src/server/private-data-directory.ts";
assertPrivateDataDirectory(process.env.CONTENT_DATA_DIR || ".local/content", process.cwd());
