import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  "package.json",
  "cordis.patch.yml",
  "README.md",
  "LICENSE",
  "scripts/launch.mjs",
  "assets/icon.svg",
  "locale/en.json",
  "locale/es.json",
  "skills/reverse-engineer-anything/SKILL.md",
];
const requiredFilesEntries = [
  "cordis.patch.yml",
  "scripts",
  "skills",
  "locale/*.json",
  "assets",
  "README.md",
  "LICENSE",
];
const iconMaxBytes = 256 * 1024;

const fail = (message) => {
  throw new Error(message);
};
const read = (path) => readFile(join(root, path), "utf8");
const readJson = async (path) => JSON.parse(await read(path));

const packageJson = await readJson("package.json");
if (packageJson.name !== "rea-dsh-plugin") fail("package name drifted");
if (packageJson.dsh?.bundle?.patch !== "./cordis.patch.yml")
  fail("dsh bundle patch is missing");
if (packageJson.dependencies?.["rea-agents"] !== packageJson.version)
  fail("the rea-agents dependency must match the plugin version");
if (packageJson.exports?.["./package.json"] !== "./package.json")
  fail("exports must expose ./package.json");
if (packageJson.exports?.["./icon"] !== "./assets/icon.svg")
  fail("exports must expose ./icon");
for (const entry of requiredFilesEntries)
  if (!packageJson.files?.includes(entry))
    fail(`files is missing ${entry}`);
for (const path of requiredFiles) {
  const metadata = await stat(join(root, path)).catch(() => undefined);
  if (metadata?.isFile() !== true) fail(`missing file: ${path}`);
}
if ((await stat(join(root, "assets/icon.svg"))).size > iconMaxBytes)
  fail("icon exceeds 256 KiB");

const skill = await read("skills/reverse-engineer-anything/SKILL.md");
if (!/^---\r?\nname: reverse-engineer-anything\r?\n/u.test(skill))
  fail("bundled skill has no reverse-engineer-anything frontmatter");
if (!/^---\r?\n(?:[\s\S]*?\r?\n)?description: .+/u.test(skill))
  fail("bundled skill has no description");

const patch = await read("cordis.patch.yml");
for (const fragment of [
  "id: rea-dsh-mcp",
  "serverName: rea",
  "command: node",
  "toolCallTimeoutMs: 450000",
  "REA_DSH_TOOL_LOADING",
  "id: rea-dsh-skills",
  "providerName: rea",
])
  if (!patch.includes(fragment)) fail(`patch is missing ${fragment}`);

const syntax = spawnSync(process.execPath, ["--check", "scripts/launch.mjs"], {
  cwd: root,
  encoding: "utf8",
});
if (syntax.status !== 0) fail(`launch.mjs syntax: ${syntax.stderr}`);

const scratch = await mkdtemp(join(tmpdir(), "rea-dsh-plugin-verify-"));
let packed;
try {
  const environment = {
    ...process.env,
    npm_config_cache: join(scratch, "cache"),
  };
  const npm = process.env.npm_execpath;
  const invocation =
    npm === undefined
      ? {
          command: process.platform === "win32" ? "npm.cmd" : "npm",
          args: [],
        }
      : { command: process.execPath, args: [npm] };
  packed = spawnSync(
    invocation.command,
    [...invocation.args, "pack", "--dry-run", "--json"],
    {
      cwd: root,
      encoding: "utf8",
      env: environment,
      maxBuffer: 16 * 1024 * 1024,
    },
  );
} finally {
  await rm(scratch, { recursive: true, force: true });
}
if (packed.status !== 0)
  fail(`npm pack --dry-run failed: ${packed.error?.message ?? packed.stderr}`);
const [manifest] = JSON.parse(packed.stdout);
const packedFiles = new Map(
  manifest.files.map(({ path, size }) => [path, size]),
);
for (const path of requiredFiles)
  if (!packedFiles.has(path)) fail(`packed plugin is missing ${path}`);
for (const path of packedFiles.keys())
  if (
    path === "src" ||
    path.startsWith("src/") ||
    path.startsWith(".agents/") ||
    path.startsWith("test/") ||
    path.startsWith(".github/")
  )
    fail(`packed plugin must not contain ${path}`);
if ((packedFiles.get("assets/icon.svg") ?? iconMaxBytes + 1) > iconMaxBytes)
  fail("packed icon exceeds 256 KiB");

process.stdout.write(
  `${JSON.stringify({
    ok: true,
    plugin: packageJson.name,
    version: packageJson.version,
    files: packedFiles.size,
    iconBytes: packedFiles.get("assets/icon.svg"),
  })}\n`,
);
