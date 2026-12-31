# REA for DeepSeek Harness

`rea-dsh-plugin` connects REA to DeepSeek Harness (DSH). It adds the
`reverse-engineer-anything` skill and a local `rea` MCP server, so an agent can
inspect binaries, applications, bundles, and firmware with evidence.

## Requirements

- DeepSeek Harness 0.4.x, starting at 0.4.0-rc.1.
- A Node.js runtime supported by REA, available as `node` on the `PATH` that
  starts Harness.
- Network access during installation, to install the pinned `rea-agents`
  package.

Analysis engines such as Hopper, Ghidra, IDA, or Kuna are separate
prerequisites. REA reuses installed engines and never installs them.

## Install

This repository is the plugin's public source. It is not published to npm;
install it from GitHub into one Harness profile:

```sh
dsh plugin --profile <profile> add "git+https://github.com/codeplai/rea-dsh-plugin.git#v7.1.0" --no-optional
```

`--no-optional` skips REA's optional `frida` dependency and its blocked native
build; static analysis and the other providers still work. Omit it and approve
the `frida` build script when DSH or pnpm reports it if you need that provider.

You can also add the Git address in **Plugins** → **Add plugin**. For a
reproducible install, pin a full commit instead of the tag:

```sh
dsh plugin --profile <profile> add "git+https://github.com/codeplai/rea-dsh-plugin.git#<40-character-commit>" --no-optional
```

From a checkout:

```sh
npm pack .
dsh plugin --profile <profile> add ./rea-dsh-plugin-<version>.tgz --no-optional
```

Installing the checkout folder directly links it into the profile and does not
install its `rea-agents` dependency; pack it, or install that dependency in the
folder first.

Plugin installation is per profile. Each profile chooses either this plugin or
a `rea setup --client dsh` registration, not both.

## Verify

Open **Plugins** and confirm the REA bundle is installed and enabled. Start a
new chat and check that `reverse-engineer-anything` appears in the skill
catalog and that `mcp__rea__*` tools become available. By default REA tools are
available immediately. If you opted into on-demand loading with
`REA_DSH_TOOL_LOADING=on-demand`, call `mcp__rea__load_tools` for the tools you
need, then ask the agent to inspect the target.

## Update and remove

Update by installing the new release tag or commit, or from **Plugins**. Remove
the plugin with **Plugins** or
`dsh plugin --profile <profile> remove rea-dsh-plugin`. Start a new chat after
an update so it loads the new skill and server.

## Setup-owned registrations

`rea setup --client dsh` remains the setup-owned path in REA. It writes an
`rea-mcp` entry in `$DSH_HOME/cordis.patch.yml` and installs the skill in
`~/.agents/skills/reverse-engineer-anything`. `rea doctor --client dsh` checks
only that setup-owned state, so it reports `missing` for a plugin-only install;
do not run setup to repair a plugin install.

Do not use both paths for one profile. A bundle patch row cannot share the
`rea` server name with the setup entry. To switch from setup to the plugin,
remove the `rea-mcp` entry from `$DSH_HOME/cordis.patch.yml` and delete
`~/.agents/skills/reverse-engineer-anything`, then install the plugin.

## Behavior and limits

- The plugin launches REA with the `node` command from `PATH`, so it does not
  need a separate `rea` command on `PATH`.
- REA tools load up front by default so DSH allow and deny masks apply, with a
  450-second tool-call timeout. Set `REA_DSH_TOOL_LOADING=on-demand` in the
  environment that starts DSH to opt into on-demand loading; loaded tools are
  then outside DSH allow or deny masks, so denying one by name needs a DSH
  execution guard.
- REA runs locally as your user. Its MCP tools run outside the Harness sandbox
  and are not individually approved by Harness; REA's own access rules apply.
- The plugin provides no hosted service and sends no telemetry.
- pnpm 12 may list the bundle's skills as awaiting approval. DSH reads the
  skill from the installed bundle, so that approval does not affect the plugin.
- DSH Desktop, single-executable Harness distributions, and Windows are not
  verified for this plugin.

## Upstream and license

The bundled `reverse-engineer-anything` skill and the `rea` MCP server are from
[REA](https://github.com/morluto/rea), by morluto, under the MIT license in
[LICENSE](LICENSE). This repository packages REA for DeepSeek Harness and adds
the bundle manifest, launcher, display metadata, and verification.
