#!/usr/bin/env node

import { readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [profileUrl] = process.argv.slice(2);
const pluginPackage = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);

const resolveReaPackage = () => {
  const resolvers = [createRequire(import.meta.url)];
  if (profileUrl !== undefined)
    resolvers.push(
      createRequire(join(fileURLToPath(profileUrl), "package.json")),
    );
  for (const resolver of resolvers) {
    try {
      return resolver.resolve("rea-agents/package.json");
    } catch (cause) {
      if (cause?.code !== "MODULE_NOT_FOUND") throw cause;
    }
  }
  throw new Error(
    `rea-dsh-plugin ${pluginPackage.version} could not resolve its rea-agents dependency; reinstall the plugin`,
  );
};

let reaEntry;
try {
  const reaPackagePath = resolveReaPackage();
  const reaPackage = JSON.parse(await readFile(reaPackagePath, "utf8"));
  if (
    reaPackage.name !== "rea-agents" ||
    reaPackage.version !== pluginPackage.version
  )
    throw new Error(
      `rea-dsh-plugin ${pluginPackage.version} requires rea-agents ${pluginPackage.version}, found ${String(reaPackage.name)} ${String(reaPackage.version)}; reinstall the plugin`,
    );
  const packageRoot = dirname(reaPackagePath);
  for (const path of ["scripts/rea.mjs", "dist/mcp/main.js"]) {
    const file = await stat(join(packageRoot, path)).catch((cause) => {
      if (cause?.code !== "ENOENT" && cause?.code !== "ENOTDIR") throw cause;
      return undefined;
    });
    if (!file?.isFile())
      throw new Error(
        "the rea-agents runtime is incomplete; reinstall the plugin",
      );
  }
  reaEntry = join(packageRoot, "scripts", "rea.mjs");
} catch (cause) {
  process.stderr.write(
    `REA plugin ${cause instanceof Error ? cause.message : String(cause)}.\n`,
  );
  process.exitCode = 1;
}
if (reaEntry !== undefined) {
  process.argv = [process.execPath, reaEntry, "mcp"];
  await import(pathToFileURL(reaEntry).href);
}
