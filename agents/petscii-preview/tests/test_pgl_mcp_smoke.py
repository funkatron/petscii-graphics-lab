"""Smoke tests for PGL MCP project/export/drawing bridges."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import drawing  # noqa: E402
import pgl_export  # noqa: E402
import project_io  # noqa: E402
from project_store import ProjectError  # noqa: E402

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
SAMPLE = EXAMPLES / "pgl-wordmark.json"


class PglMcpSmokeTests(unittest.TestCase):
    def test_list_effects_includes_motion_and_color(self):
        effects = project_io.list_effects()
        self.assertIn("scroll-x", effects["motionEffects"])
        self.assertIn("color-wave", effects["colorEffects"])
        self.assertIn("plus4-cycle", effects["colorEffects"])
        self.assertIn("field", effects["backgroundEffects"])
        self.assertIn("plus4-field", effects["backgroundEffects"])
        self.assertIn("glow", effects["fieldRamps"])

    def test_plan_plus4_backdrop_field(self):
        plan = pgl_export.plan_animation(
            str(SAMPLE),
            {
                "backgroundEffect": "plus4-field",
                "fieldRamp": "color-wave",
                "seconds": 2,
            },
        )
        self.assertGreaterEqual(plan["frameCount"], 8)
        self.assertEqual(plan.get("backgroundEffect"), "plus4-field")
        self.assertEqual(plan.get("warning", ""), "")

    def test_plan_stacked_backdrop(self):
        plan = pgl_export.plan_animation(
            str(SAMPLE),
            {
                "effect": "scroll-x",
                "colorEffect": "color-wave",
                "backgroundEffect": "field",
                "fieldRamp": "glow",
                "seconds": 2,
            },
        )
        self.assertGreaterEqual(plan["frameCount"], 8)
        self.assertEqual(plan.get("warning", ""), "")

    def test_validate_wordmark(self):
        result = project_io.validate_project(str(SAMPLE))
        self.assertTrue(result["ok"])

    def test_plan_scroll_color_wave(self):
        plan = pgl_export.plan_animation(
            str(SAMPLE),
            {"effect": "scroll-x", "colorEffect": "color-wave", "seconds": 2},
        )
        self.assertGreaterEqual(plan["frameCount"], 8)
        self.assertEqual(plan.get("warning", ""), "")

    def test_create_update_draw_and_still(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "piece.json"
            created = project_io.create_project(10, 8, name="Smoke", save_path=str(project))
            self.assertTrue(created["ok"])
            updated = project_io.update_project(
                str(project),
                {"animation": {"effect": "wave", "colorEffect": "plasma", "seconds": 2}},
            )
            self.assertTrue(updated["ok"])
            drawing.set_tool_state(str(project), {"glyph": 160, "ink": 7})
            painted = drawing.paint_cells(str(project), [{"x": 1, "y": 1}, {"x": 2, "y": 1}])
            self.assertGreater(painted["changed"], 0)
            still = pgl_export.render_still(
                str(project),
                scale=2,
                save_path=str(Path(tmp) / "still.png"),
            )
            self.assertTrue(still["ok"])
            self.assertTrue(Path(still["saved_to"]).is_file())
            gif = pgl_export.render_animation_gif(
                str(project),
                {"effect": "wave", "colorEffect": "plasma", "seconds": 2},
                scale=1,
                save_path=str(Path(tmp) / "anim.gif"),
            )
            self.assertTrue(gif["ok"])
            self.assertTrue(Path(gif["saved_to"]).is_file())

    def test_c64_still_small_canvas(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "c64.json"
            project_io.create_project(16, 10, save_path=str(project))
            drawing.set_tool_state(str(project), {"glyph": 1, "ink": 1})
            drawing.place_text(str(project), "OK", 1, 1)
            result = pgl_export.export_native(
                str(project),
                mode="still",
                format="prg",
                save_path=str(Path(tmp) / "out.prg"),
            )
            self.assertTrue(result.get("ok"), result)
            self.assertTrue(Path(result["saved_to"]).is_file())

    def test_c64_reu_disk(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "c64.json"
            project_io.create_project(16, 10, save_path=str(project))
            drawing.set_tool_state(str(project), {"glyph": 1, "ink": 1})
            drawing.place_text(str(project), "OK", 1, 1)
            result = pgl_export.export_native(
                str(project),
                mode="animation",
                format="prg",
                settings={"effect": "scroll-x", "seconds": 1},
                expanded_memory="reu",
                save_path=str(Path(tmp) / "out-reu.d64"),
            )
            self.assertTrue(result.get("ok"), result)
            self.assertEqual(result["format"], "d64")
            self.assertEqual(Path(result["saved_to"]).stat().st_size, 174848)
            self.assertEqual(result["reuSize"], 131072)
            self.assertGreaterEqual(result["dataFiles"], 1)
            with self.assertRaises(ProjectError):
                pgl_export.export_native(str(project), expanded_memory="georam")

    def test_c128_bank1_disk(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "c128.json"
            project_io.create_project(16, 10, save_path=str(project), machine="c128")
            drawing.set_tool_state(str(project), {"glyph": 1, "ink": 1})
            drawing.place_text(str(project), "OK", 1, 1)
            result = pgl_export.export_native(
                str(project),
                mode="animation",
                settings={"effect": "scroll-x", "seconds": 1},
                expanded_memory="c128-bank1",
                save_path=str(Path(tmp) / "out-bank1.d64"),
            )
            self.assertTrue(result.get("ok"), result)
            self.assertEqual(result["format"], "d64")
            # Banks 1 and 0 above $4000: up to 97,790 bytes, in whole 16 x 10 pictures (320 bytes).
            self.assertEqual(result["bank1Limit"], 97280)
            self.assertLessEqual(result["bank1Bytes"], result["bank1Limit"])
            c64 = Path(tmp) / "c64.json"
            project_io.create_project(8, 4, save_path=str(c64))
            refused = pgl_export.export_native(str(c64), expanded_memory="c128-bank1", save_path=str(Path(tmp) / "x.d64"))
            self.assertFalse(refused.get("ok"), refused)
            self.assertIn("C128", refused["error"])

    def test_plus4_expansion_disk(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "plus4.json"
            project_io.create_project(16, 10, save_path=str(project), machine="plus4")
            drawing.set_tool_state(str(project), {"glyph": 1, "ink": 1})
            drawing.place_text(str(project), "OK", 1, 1)
            result = pgl_export.export_native(
                str(project),
                mode="animation",
                settings={"effect": "scroll-x", "seconds": 1},
                expanded_memory="plus4-hannes",
                save_path=str(Path(tmp) / "out-256k.d64"),
            )
            self.assertTrue(result.get("ok"), result)
            self.assertEqual(result["format"], "d64")
            self.assertEqual(result["player"], "plus4-hannes")
            self.assertEqual(result["banksUsed"], [0])
            self.assertLessEqual(result["frameBytes"], result["frameLimit"])
            self.assertEqual(Path(result["saved_to"]).stat().st_size, 174848)
            c64 = Path(tmp) / "c64.json"
            project_io.create_project(8, 4, save_path=str(c64))
            refused = pgl_export.export_native(str(c64), expanded_memory="plus4-hannes", save_path=str(Path(tmp) / "x.d64"))
            self.assertFalse(refused.get("ok"), refused)
            self.assertIn("Plus/4", refused["error"])

    def test_c128_80_extra_ram_disk(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "c128-80.json"
            project_io.create_project(64, 10, save_path=str(project), machine="c128-80")
            drawing.set_tool_state(str(project), {"glyph": 1, "ink": 1})
            drawing.place_text(str(project), "OK", 1, 1)
            result = pgl_export.export_native(
                str(project),
                mode="animation",
                settings={"effect": "scroll-x", "seconds": 4},
                expanded_memory="c128-bank1",
                save_path=str(Path(tmp) / "out-80-ram.d64"),
            )
            self.assertTrue(result.get("ok"), result)
            self.assertEqual(result["format"], "d64")
            # A scrolling word changes few cells, so row changes need less disk than whole pictures.
            self.assertEqual(result["player"], "c128-vdc-shared")
            self.assertEqual(result["bank1Limit"], 97790)
            self.assertLessEqual(result["bank1Bytes"], result["bank1Limit"])
            self.assertFalse(result["copyTooSlow"])

    def test_reu_needs_c64(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "plus4.json"
            project_io.create_project(8, 4, save_path=str(project), machine="plus4")
            result = pgl_export.export_native(str(project), expanded_memory="reu", save_path=str(Path(tmp) / "x.d64"))
            self.assertFalse(result.get("ok"), result)
            self.assertIn("C64", result["error"])


if __name__ == "__main__":
    unittest.main()
