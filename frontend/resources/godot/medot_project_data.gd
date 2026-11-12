class_name MedotProjectData
extends RefCounted

## Godot 4 data adapter for a Medot GAL project.
##
## Loads the editor-owned JSON files into typed dictionaries. This is not a
## visual-novel runtime: it does not create scenes, user interface, or dialogue
## playback.

const PROJECT_FILE := "editor_project.json"
const DATABASE_DIRECTORY := "data/database"

var project: Dictionary = {}
var project_root: String = ""
var project_file: String = ""
var template_id: String = ""
var settings: Dictionary = {}
var database: Dictionary = {}
var characters: Dictionary = {}
var scenes: Dictionary = {}
var dialogue: Dictionary = {}


func load_project(root: String = "res://") -> Error:
    _clear()
    var normalized_root := _normalize_root(root)
    var resolved_project_file := _resolve_file(normalized_root, PROJECT_FILE)
    var project_error := _read_dictionary(resolved_project_file, project)
    if project_error != OK:
        return project_error

    project_root = normalized_root
    project_file = resolved_project_file
    template_id = String(project.get("templateId", ""))

    var raw_settings: Variant = project.get("settings", {})
    settings = (raw_settings as Dictionary).duplicate(true) if raw_settings is Dictionary else {}

    var database_directory := _resolve_directory(normalized_root, DATABASE_DIRECTORY)
    var directory := DirAccess.open(database_directory)
    if directory == null:
        return ERR_FILE_NOT_FOUND

    var file_names := directory.get_files()
    file_names.sort()
    for file_name in file_names:
        if not file_name.to_lower().ends_with(".json"):
            continue
        var table_id := file_name.get_basename()
        var table: Dictionary = {}
        var table_error := _read_dictionary(database_directory.path_join(file_name), table)
        if table_error != OK:
            return table_error
        database[table_id] = table

    characters = _dictionary_or_empty(database.get("characters"))
    scenes = _dictionary_or_empty(database.get("scenes"))
    dialogue = _dictionary_or_empty(database.get("dialogue"))

    return OK


func _clear() -> void:
    project = {}
    project_root = ""
    project_file = ""
    template_id = ""
    settings = {}
    database = {}
    characters = {}
    scenes = {}
    dialogue = {}


func _normalize_root(root: String) -> String:
    var normalized := root.strip_edges()
    if normalized.is_empty():
        return "res://"
    return normalized.trim_suffix("/")


## Resolve an editor file from the supplied root. The generated adapter lives
## under `root/godot/`, so a caller that passes that folder instead of the
## project root is supported by also checking the parent directory.
func _resolve_file(root: String, relative_path: String) -> String:
    var direct := root.path_join(relative_path)
    if FileAccess.file_exists(direct):
        return direct
    var parent_relative := root.path_join("..").path_join(relative_path)
    if FileAccess.file_exists(parent_relative):
        return parent_relative
    return direct


func _resolve_directory(root: String, relative_path: String) -> String:
    var direct := root.path_join(relative_path)
    if DirAccess.dir_exists_absolute(direct):
        return direct
    var parent_relative := root.path_join("..").path_join(relative_path)
    if DirAccess.dir_exists_absolute(parent_relative):
        return parent_relative
    return direct


func _read_dictionary(path: String, target: Dictionary) -> Error:
    target.clear()
    var file := FileAccess.open(path, FileAccess.READ)
    if file == null:
        return FileAccess.get_open_error()
    var text := file.get_as_text()
    file.close()
    var parsed: Variant = JSON.parse_string(text)
    if parsed == null:
        return ERR_PARSE_ERROR
    if not parsed is Dictionary:
        return ERR_INVALID_DATA
    target.merge((parsed as Dictionary).duplicate(true), true)
    return OK


func _dictionary_or_empty(value: Variant) -> Dictionary:
    if value is Dictionary:
        return (value as Dictionary).duplicate(true)
    return {}
