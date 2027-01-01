"""Mdformat plugin to format Nix code blocks with nixfmt."""

import subprocess

NIXFMT = "nixfmt"
WIDTH = 70
INDENT = "  "


def _nixfmt(code: str, width: int) -> str:
    return subprocess.run(
        [NIXFMT, f"--width={width}", "--strict", "-"],
        input=code,
        capture_output=True,
        check=True,
        text=True,
    ).stdout


def format_nix(code: str, _info: str) -> str:
    try:
        return _nixfmt(code, WIDTH)
    except subprocess.CalledProcessError:
        return _format_attributes(code)


def _format_attributes(code: str) -> str:
    """Formats a list of attributes ("a = 1;"), which is not valid Nix alone.

    They are formatted inside of an attribute set, which is then removed.
    """
    wrapped = _nixfmt("{\n" + code + "\n}", WIDTH + len(INDENT)).strip()
    body = wrapped.removeprefix("{").removesuffix("}")
    if "\n" not in body:
        return body.strip() + "\n"
    lines = body.strip("\n").split("\n")
    return "\n".join(line.removeprefix(INDENT) for line in lines) + "\n"
