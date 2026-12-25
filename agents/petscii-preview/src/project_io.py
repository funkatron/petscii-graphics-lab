"""Project document CRUD for the petscii-preview MCP."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

from node_bridge import (
    PGL_CLI,
    ensure_workspace,
    parse_json_stdout,
    resolve_project,
    run_node,
)
from project_store import ProjectError, atomic_save, load, validate_file, write_target

MACHINES = ("c64", "c128", "c128-80", "plus4")

DEFAULT_ANIMATION = {
    "effect": "none",
    "colorEffect": "none",
    "backgroundEffect": "none",
    "seconds": 2,
    "scale": 2,
    "background": "dark",
    "motionCycles": 1,
    "colorCycles": 1,
    "backgroundCycles": 1,
    "cameraDistance": 4,
    "cameraOrbit": 0,
    "cameraElevation": 0,
    "cameraMotion": 0,
    "scrollDirection": "left",
    "waveDirection": "up",
    "waveShape": "sine",
    "waveAmplitude": 100,
    "waveLength": 50,
    "colorWaveDirection": "up-left",
    "colorWaveShape": "sawtooth",
    "colorWaveAmplitude": 100,
    "colorWaveLength": 50,
    "fieldWaveDirection": "up-left",
    "fieldWaveShape": "sawtooth",
    "fieldWaveAmplitude": 100,
    "fieldWaveLength": 50,
    "fieldBrightness": 100,
    "wipePattern": "diagonal",
    "meltPattern": "drips",
    "reassembleStyle": "scatter",
    "lifeRule": "conway",
    "flipAxis": "rows",
    "flipBack": "inverse",
    "kaleidoLayout": "four",
    "depthTravel": "toward",
    "depthWaveShape": "sawtooth",
    "floorHorizon": 0,
}


def list_effects() -> dict:
    result = run_node(PGL_CLI, ["list-effects"], check=False)
    return parse_json_stdout(result)


def validate_project(project_path: str | None = None) -> dict:
    path = resolve_project(project_path)
    if not path.is_file():
        return {"ok": False, "project": str(path), "error": f"project not found: {path}"}
    return validate_file(path)


def load_project(project_path: str | None = None) -> dict:
    path = resolve_project(project_path)
    return {"ok": True, "project": str(path), "data": load(path)}


def save_project(data: dict, save_path: str | None = None) -> dict:
    """Validate and atomically save a project (workspace/project.json by default)."""
    if not isinstance(data, dict):
        raise ProjectError("project data must be a JSON object")
    return atomic_save(data, write_target(save_path, "project.json"))


def check_machine(machine: str) -> str:
    if machine not in MACHINES:
        raise ProjectError(f"unknown machine {machine!r}; expected one of: {', '.join(MACHINES)}")
    return machine


def create_project(
    columns: int = 16,
    rows: int = 16,
    ink: int = 14,
    background: int = 0,
    name: str = "Untitled",
    save_path: str | None = None,
    machine: str = "c64",
) -> dict:
    """Blank project. Column limit follows the machine (80 for c128-80, else 40); rows 1–40."""
    check_machine(machine)
    cell_count = columns * rows
    data = {
        "format": "petscii-stencil-lab",
        "version": 3,
        "machine": machine,
        "name": name,
        "columns": columns,
        "rows": rows,
        "grid": [""] * cell_count,
        "cellColors": [ink] * cell_count,
        "colors": {"ink": ink, "background": background},
        "animation": dict(DEFAULT_ANIMATION),
    }
    return save_project(data, save_path)


def _resize_grid(
    grid: list,
    inks: list,
    old_w: int,
    old_h: int,
    new_w: int,
    new_h: int,
    fill_ink: int,
) -> tuple[list, list]:
    next_grid = [""] * (new_w * new_h)
    next_inks = [fill_ink] * (new_w * new_h)
    for y in range(min(old_h, new_h)):
        for x in range(min(old_w, new_w)):
            index_old = y * old_w + x
            index_new = y * new_w + x
            next_grid[index_new] = grid[index_old]
            next_inks[index_new] = inks[index_old]
    return next_grid, next_inks


ANIMATION_AREA_KEYS = ("motionArea", "colorArea")


def _resize_area(area: dict, new_w: int, new_h: int) -> dict:
    """Keep the marks that still fit; new cells are unmarked (animation-areas.js resizeArea)."""
    rows = [row[:new_w].ljust(new_w, ".") for row in area["rows"][:new_h]]
    return {**area, "rows": rows + ["." * new_w] * (new_h - len(rows))}


def update_project(
    project_path: str,
    patch: dict[str, Any] | None = None,
    save_path: str | None = None,
) -> dict:
    path = resolve_project(project_path)
    data = load(path)
    patch = patch or {}
    if not isinstance(patch, dict):
        raise ProjectError("patch must be a JSON object")
    for key in ("columns", "rows"):
        if key in patch and (isinstance(patch[key], bool) or not isinstance(patch[key], int)):
            raise ProjectError(f"{key} must be an integer")

    if "name" in patch:
        data["name"] = patch["name"]
    if "palette" in patch:
        data["palette"] = patch["palette"]
    if "colors" in patch and isinstance(patch["colors"], dict):
        data.setdefault("colors", {})
        data["colors"].update(patch["colors"])
    if "animation" in patch and isinstance(patch["animation"], dict):
        animation = dict(patch["animation"])
        if "motionEffect" in animation:  # tool alias; projects store it as effect
            animation["effect"] = animation.pop("motionEffect")
        data.setdefault("animation", dict(DEFAULT_ANIMATION))
        data["animation"].update(animation)

    old_w = data["columns"]
    old_h = data["rows"]
    new_w = int(patch["columns"]) if "columns" in patch else old_w
    new_h = int(patch["rows"]) if "rows" in patch else old_h
    ink = data.get("colors", {}).get("ink", 14)
    grid = data["grid"]
    inks = data.get("cellColors") or [ink] * (old_w * old_h)

    if "grid" in patch:
        grid = patch["grid"]
    if "cellColors" in patch:
        inks = patch["cellColors"]

    if new_w != old_w or new_h != old_h:
        grid, inks = _resize_grid(grid, inks, old_w, old_h, new_w, new_h, ink)
        data["columns"] = new_w
        data["rows"] = new_h
        animation = data.get("animation", {})
        for key in ANIMATION_AREA_KEYS:
            if animation.get(key):
                animation[key] = _resize_area(animation[key], new_w, new_h)
        for key in ("motionExtras", "colorExtras"):
            if not animation.get(key):
                continue
            # A further effect always has an area; the editor drops one whose marks are all cropped away.
            resized = [{**extra, "area": _resize_area(extra["area"], new_w, new_h)} for extra in animation[key]]
            kept = [extra for extra in resized if any("#" in row for row in extra["area"]["rows"])]
            if kept:
                animation[key] = kept
            else:
                del animation[key]

    if "grid" in patch or "cellColors" in patch or new_w != old_w or new_h != old_h:
        # The editor resets the drawing replay after resize or import; without the field,
        # animations replay each painted cell from an empty base (index.html resetReplay()).
        data.pop("drawingReplay", None)
    data["grid"] = grid
    data["cellColors"] = inks
    dest = save_path or str(path)
    return save_project(data, dest)


def copy_project_to_workspace(project_path: str | None = None, name: str = "session.json") -> dict:
    source = resolve_project(project_path)
    if not source.is_file():
        raise ProjectError(f"project not found: {source}")
    if Path(name).name != name or not name.endswith(".json"):
        raise ProjectError("name must be a plain file name ending in .json, e.g. portrait.json")
    dest = ensure_workspace() / name
    shutil.copy2(source, dest)
    return {"ok": True, "project": str(dest.resolve()), "source": str(source)}


def export_text_grid(project_path: str | None = None, include_colors: bool = True, out_path: str | None = None) -> dict:
    path = resolve_project(project_path)
    out = write_target(out_path, f"{path.stem}.txt")
    result = run_node(
        PGL_CLI,
        [
            "export-text-grid",
            f"--project={path}",
            f"--out={out}",
            f"--include-colors={'1' if include_colors else '0'}",
        ],
        check=False,
    )
    payload = parse_json_stdout(result)
    payload["out"] = str(out)
    return payload


def import_text_grid(
    text_path: str,
    project_path: str | None = None,
    out_path: str | None = None,
) -> dict:
    out = write_target(out_path, "imported.json")
    args = [
        "import-text-grid",
        f"--text={Path(text_path).expanduser().resolve()}",
        f"--out={out}",
    ]
    if project_path:
        args.append(f"--project={resolve_project(project_path)}")
    result = run_node(PGL_CLI, args, check=False)
    return parse_json_stdout(result)
