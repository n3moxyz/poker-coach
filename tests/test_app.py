"""Compatibility entry point for the isolated Chrome journey."""

from pathlib import Path
import subprocess


def test_app():
    subprocess.run(
        ["node", "tests/demo.mjs", "--test"],
        cwd=Path(__file__).resolve().parents[1],
        check=True,
    )


if __name__ == "__main__":
    test_app()
