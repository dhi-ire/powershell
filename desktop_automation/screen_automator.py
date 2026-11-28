#!/usr/bin/env python3
"""
Screen-sensing desktop automation.

The program repeatedly takes a screenshot of the desktop, looks for one or more
target images (templates) on it, and performs an action when a target is found.
Rules are defined in a JSON file, so the process can be changed without
editing code.

Example rules file (rules.json):

{
  "interval": 1.0,
  "confidence": 0.85,
  "steps": [
    {"name": "Open Start", "template": "templates/start.png", "action": "click"},
    {"name": "Type cmd",   "template": "templates/search.png", "action": "type", "text": "cmd"},
    {"name": "Press Enter","template": "templates/search.png", "action": "key", "key": "enter"},
    {"name": "Done",       "template": "templates/ok.png",     "action": "stop"}
  ]
}

Steps run in order. After a step succeeds, the next one is looked for.
Actions: click, double_click, right_click, type, key, hotkey, wait, stop.

Requirements:
    pip install pyautogui pillow opencv-python-headless
    (opencv is needed for confidence-based matching; without it, exact matching is used)

Usage:
    python screen_automator.py rules.json
    python screen_automator.py rules.json --dry-run      # only report matches
    python screen_automator.py --screenshot shot.png     # save a screenshot and exit

Safety: move the mouse to a screen corner to abort (pyautogui fail-safe).
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

try:
    import pyautogui
except ImportError:  # pragma: no cover
    sys.exit("Missing dependency: pip install pyautogui pillow opencv-python-headless")

pyautogui.FAILSAFE = True  # move the mouse to a corner to abort
pyautogui.PAUSE = 0.1

log = logging.getLogger("screen_automator")

VALID_ACTIONS = {"click", "double_click", "right_click", "type", "key", "hotkey", "wait", "stop"}


@dataclass
class Step:
    name: str
    action: str
    template: str | None = None
    text: str | None = None
    key: str | None = None
    keys: list[str] = field(default_factory=list)
    seconds: float = 0.0
    timeout: float = 30.0
    confidence: float | None = None
    offset: tuple[int, int] = (0, 0)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Step":
        action = data.get("action", "click")
        if action not in VALID_ACTIONS:
            raise ValueError(f"Unknown action '{action}' in step '{data.get('name', '?')}'")
        return cls(
            name=data.get("name", action),
            action=action,
            template=data.get("template"),
            text=data.get("text"),
            key=data.get("key"),
            keys=list(data.get("keys", [])),
            seconds=float(data.get("seconds", 0)),
            timeout=float(data.get("timeout", 30)),
            confidence=data.get("confidence"),
            offset=tuple(data.get("offset", (0, 0))),  # type: ignore[arg-type]
        )


def load_rules(path: Path) -> tuple[list[Step], dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    steps = [Step.from_dict(s) for s in data.get("steps", [])]
    if not steps:
        raise ValueError("Rules file has no steps")
    settings = {
        "interval": float(data.get("interval", 1.0)),
        "confidence": float(data.get("confidence", 0.85)),
        "base_dir": path.parent,
    }
    return steps, settings


def find_on_screen(template: Path, confidence: float):
    """Return the center (x, y) of the template on the current screen, or None."""
    try:
        return pyautogui.locateCenterOnScreen(str(template), confidence=confidence)
    except pyautogui.ImageNotFoundException:
        return None
    except NotImplementedError:
        # confidence needs OpenCV; fall back to exact matching
        return pyautogui.locateCenterOnScreen(str(template))


def perform(step: Step, position, dry_run: bool) -> None:
    if dry_run:
        log.info("[dry-run] would perform %s", step.action)
        return

    x, y = None, None
    if position is not None:
        x, y = position[0] + step.offset[0], position[1] + step.offset[1]

    if step.action == "click":
        pyautogui.click(x, y)
    elif step.action == "double_click":
        pyautogui.doubleClick(x, y)
    elif step.action == "right_click":
        pyautogui.rightClick(x, y)
    elif step.action == "type":
        pyautogui.write(step.text or "", interval=0.03)
    elif step.action == "key":
        pyautogui.press(step.key or "enter")
    elif step.action == "hotkey":
        pyautogui.hotkey(*step.keys)
    elif step.action == "wait":
        time.sleep(step.seconds)
    elif step.action == "stop":
        pass


def run(steps: list[Step], settings: dict[str, Any], dry_run: bool) -> bool:
    base: Path = settings["base_dir"]
    for index, step in enumerate(steps, start=1):
        log.info("Step %d/%d: %s", index, len(steps), step.name)
        position = None

        if step.template:
            template = (base / step.template).resolve()
            if not template.exists():
                raise FileNotFoundError(f"Template not found: {template}")
            confidence = step.confidence or settings["confidence"]
            deadline = time.monotonic() + step.timeout
            while True:
                position = find_on_screen(template, confidence)
                if position is not None:
                    break
                if time.monotonic() > deadline:
                    log.error("Timed out waiting for '%s'", step.name)
                    return False
                time.sleep(settings["interval"])
            log.info("Found '%s' at %s", step.name, position)

        perform(step, position, dry_run)

        if step.action == "stop":
            log.info("Stop step reached. Finished.")
            return True

    return True


def take_screenshot(path: Path) -> None:
    pyautogui.screenshot(str(path))
    log.info("Saved screenshot to %s", path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Sense the screen and automate steps.")
    parser.add_argument("rules", nargs="?", type=Path, help="Path to the JSON rules file")
    parser.add_argument("--dry-run", action="store_true", help="Find targets but do not act")
    parser.add_argument("--screenshot", type=Path, help="Save a screenshot to this path and exit")
    parser.add_argument("-v", "--verbose", action="store_true")
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
    )

    if args.screenshot:
        take_screenshot(args.screenshot)
        return 0

    if not args.rules:
        parser.error("a rules file is required unless --screenshot is used")

    steps, settings = load_rules(args.rules)
    log.info("Loaded %d steps. Move mouse to a screen corner to abort.", len(steps))
    try:
        ok = run(steps, settings, args.dry_run)
    except pyautogui.FailSafeException:
        log.warning("Aborted by fail-safe (mouse in corner).")
        return 130
    except KeyboardInterrupt:
        log.warning("Interrupted.")
        return 130
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
