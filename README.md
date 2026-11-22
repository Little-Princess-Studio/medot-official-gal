# Medot Official GAL Template

Independent source package contributing **GAL Project** with template ID `gal`
and plugin ID `official-gal`. It uses the editor's existing schema-driven
database editor to author characters, scenes, and ordered dialogue.

New projects contain `Config/schema/gal.schema.json`, three database tables,
an empty opening scene, plugin/event directories, and image/audio directories
for backgrounds, portraits, music, and voices. Project files explicitly store
`templateId: "gal"`. Creating a project requires an empty directory.

This package provides an authoring scaffold. It does not include a game player,
a dialogue runtime, or a runtime serializer.

Package `0.1.2` gives the updated GAL template its own installable version.
Install it alongside `0.1.0`, then explicitly select it in the composition of
any existing project you want to upgrade.

## Godot engine integration

The `godot-gal` engine installs a Godot 4 **data adapter**, not a game runtime.
The callback writes `godot/medot_project_data.gd` and its README; the adapter
loads `editor_project.json` and every `data/database/*.json` table through
`FileAccess`, exposing `database`, `characters`, `scenes`, `dialogue`, and
`settings`.

It deliberately does **not** write `project.godot`, a main scene, or dialogue
playback code. Integrate the generated folder into your own Godot 4 project and
call:

```gdscript
var data = preload("res://godot/medot_project_data.gd").new()
var err := data.load_project("res://")
```

From the editor checkout:

```bash
npm run template:pack -- vendor/medot-official-gal
npx vitest run vendor/medot-official-gal/frontend
```

The host provides the shared `@core/*` SDK at build/runtime. No RPG or RMVA
package is required. The editor mounts this repository as a submodule at
`vendor/medot-official-gal`; run tests and packaging commands from that editor
checkout to use the matching host SDK and configuration.

Commit and push template changes here first, then update the editor repository's
submodule pointer. Keep generated packages and dependency directories out of Git.
