# GAL dialogue and story branches

Use this skill to inspect an existing GAL story, patch narrative rows, or add an initial choice set to existing dialogue. Confirm the current GAL project and identify the intended entry, source, and target dialogue IDs.

1. Discover `official-gal.story.read`, `official-gal.story.branch`, and `official-gal.story.validate` with `capability.search`. Use `capability.describe` and `capability.invoke` with the available version and current handle. To patch supported fields on existing rows, look for `official-gal.narrative.read`, `.edit`, and `.validate`.
2. Read the story before adding choices. A branch requires at least two choices, unique choice IDs, and existing dialogue targets. Pass the revision from the story read and the actual entry dialogue ID. Read `references/story-validation.md` for branch and asset rules.
3. Validate from the intended entry and report reachability and asset diagnostics. Story and narrative edits are in memory until the normal project save. Report save and runtime status separately.

The narrative row editor does not create or delete characters, scenes, or lines. The branch action cannot edit, reorder, remove, or replace existing choices. The story validator does not preview, launch, or verify a runtime.
