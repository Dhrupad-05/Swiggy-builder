"""Decode in memory and send a normalized PNG through a local Tesseract process."""

import csv
import io
import os
import re
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageOps

import json
import sys

class Problem(Exception):
    pass

def require(ok,message,status):
    if not ok:
        raise Problem(status,message)



def weekly(text):
    day = None
    headers = []
    rows = []
    for line in text.splitlines():
        d = re.search(r"\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b", line, re.IGNORECASE)
        labels = list(re.finditer(r"\b(breakfast|lunch|dinner)\b", line, re.IGNORECASE))
        if d:
            day = d[1].title()
        if len(labels) >= 2 and not d:
            headers = [m[1].title() for m in labels]
            continue
        if not day:
            continue
        cells = []
        if labels:
            cells = [
                (
                    m[1].title(),
                    line[
                        m.end() : labels[i + 1].start() if i + 1 < len(labels) else None
                    ],
                )
                for i, m in enumerate(labels)
            ]
        elif d and headers:
            values = re.split(r"\s*\|\s*|\s{2,}", line[d.end() :].strip(" |"))
            if len(values) == len(headers):
                cells = zip(headers, values)
        for meal, dishes in cells:
            menu = dishes.strip(" |:–-")[:600]
            if len(menu) >= 3:
                rows.append(dict(day=day, meal=meal, menu=menu))
    return rows


def scan(raw):
    try:
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as img:
            require(
                img.width * img.height <= 16000000
                and not getattr(img, "is_animated", False),
                "Use a smaller still photo.",
                422,
            )
            img = ImageOps.exif_transpose(img).convert("RGBA")
            img.thumbnail((1800, 2200))
            white = Image.new("RGB", img.size, "white")
            white.paste(img, mask=img.getchannel("A"))
            buf = io.BytesIO()
            ImageOps.autocontrast(white.convert("L")).save(buf, "PNG")
        exe = (
            os.getenv("TESSERACT_CMD")
            or shutil.which("tesseract")
            or str(
                Path(os.getenv("ProgramFiles", "C:/Program Files"))
                / "Tesseract-OCR"
                / "tesseract.exe"
            )
        )
        out = subprocess.run(
            [exe, "stdin", "stdout", "-l", "eng", "--psm", "6", "tsv"],
            input=buf.getvalue(),
            capture_output=True,
            timeout=18,
            check=True,
        )
        lines = {}
        scores = []
        for word in csv.DictReader(
            io.StringIO(out.stdout.decode()), delimiter="\t", quoting=csv.QUOTE_NONE
        ):
            if not word["text"] or int(word["level"]) != 5:
                continue
            scores.append(float(word["conf"]))
            key = (word["block_num"], word["par_num"], word["line_num"])
            left = int(word["left"])
            text, end = lines.get(key, ("", 0))
            gap = "   " if left - end > int(word["height"]) * 1.3 else " "
            lines[key] = (text + gap + word["text"], left + int(word["width"]))
        text = "\n".join(line.strip() for line, _ in lines.values())[:4000]
        return dict(
            text=text,
            confidence=round(sum(scores) / len(scores)) if scores else 0,
            segments=weekly(text),
        )
    except FileNotFoundError as e:
        raise Problem(
            503, "Install Tesseract with English data or type dishes manually."
        ) from e
    except (
        OSError,
        ValueError,
        subprocess.SubprocessError,
        Image.DecompressionBombError,
    ) as e:
        raise Problem(422, "Try a clear JPEG, PNG or WebP.") from e

if __name__ == "__main__":
    print(json.dumps(scan(sys.stdin.buffer.read(4_000_001))))
