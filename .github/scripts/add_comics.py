#!/usr/bin/env python3
"""Add uploaded comics to the DTF comics page.

Drop files into  comics/upload/<story-folder>/  and run this script (the
GitHub Action does it automatically on every push).

  * <story-folder> matching an existing story id (crew, vw, isla, jerms, orly,
    hottie-isla, hottie-orly, mistress, cb, singles) adds pages to that story.
  * Any other folder name starts a new story. The title comes from the folder
    name (dashes become spaces) unless an optional info.txt is present:
        line 1: story title
        line 2: one-line blurb
  * Pages are added in filename order. The caption comes from the filename,
    e.g. "02-The-Red-Pill.jpg" -> "The Red Pill". Camera-style names such as
    IMG_1234 or "image" become "Page N".
  * Images (jpg, png, webp, heic if supported) and videos (mp4, mov, webm, m4v)
    are accepted. Videos get a poster frame and play in the reader.

Processed uploads are deleted (story folders stay, with a .keep file), and\ncomics/index.html is updated in place.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
COMICS = os.path.join(ROOT, "comics")
UPLOAD = os.path.join(COMICS, "upload")
IMG_DIR = os.path.join(COMICS, "img")
THUMB_DIR = os.path.join(COMICS, "thumbs")
VIDEO_DIR = os.path.join(COMICS, "video")
INDEX = os.path.join(COMICS, "index.html")

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"}
VIDEO_EXT = {".mp4", ".mov", ".webm", ".m4v"}
FULL_MAX = 1600
THUMB_MAX = 560
STORIES_RE = re.compile(r"const STORIES=(\[.*?\]);\n", re.S)

try:  # optional HEIC support for iPhone photos
    from pillow_heif import register_heif_opener

    register_heif_opener()
except Exception:
    pass


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def caption_from(name, n):
    stem = os.path.splitext(name)[0]
    stem = re.sub(r"^\d+[\s._-]*", "", stem)
    generic = re.compile(
        r"^(img|image|photo|screenshot|chatgpt|dsc|pxl|[0-9a-f]{8}-|[0-9a-f-]{20,}$)", re.I
    )
    if not stem or generic.match(stem):
        return f"Page {n}"
    return re.sub(r"[_-]+", " ", stem).strip()


def save_image(im, stem):
    im = ImageOps.exif_transpose(im).convert("RGB")
    full = im.copy()
    full.thumbnail((FULL_MAX, FULL_MAX), Image.LANCZOS)
    full.save(os.path.join(IMG_DIR, stem + ".webp"), "WEBP", quality=82, method=6)
    th = im.copy()
    th.thumbnail((THUMB_MAX, THUMB_MAX), Image.LANCZOS)
    th.save(os.path.join(THUMB_DIR, stem + ".webp"), "WEBP", quality=75, method=6)
    return full.size


def add_video(src, stem):
    os.makedirs(VIDEO_DIR, exist_ok=True)
    out = os.path.join(VIDEO_DIR, stem + ".mp4")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", src,
         "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-preset", "veryfast",
         "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
         "-movflags", "+faststart", out],
        check=True,
    )
    with tempfile.TemporaryDirectory() as tmp:
        frame = os.path.join(tmp, "poster.png")
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-ss", "1", "-i", out, "-frames:v", "1", frame],
            check=True,
        )
        with Image.open(frame) as im:
            size = save_image(im, stem)
    return stem + ".mp4", size


def next_index(story_id, existing):
    used = set()
    for p in existing:
        m = re.match(re.escape(story_id) + r"-(\d+)\.", p["f"])
        if m:
            used.add(int(m.group(1)))
    n = max(used, default=0) + 1
    while os.path.exists(os.path.join(IMG_DIR, f"{story_id}-{n:02d}.webp")):
        n += 1
    return n


def main():
    if not os.path.isdir(UPLOAD):
        print("No comics/upload folder; nothing to do.")
        return 0
    html = open(INDEX, encoding="utf-8").read()
    m = STORIES_RE.search(html)
    if not m:
        sys.exit("Could not find the STORIES list in comics/index.html")
    stories = json.loads(m.group(1))
    by_key = {}
    for s in stories:
        by_key[s["id"]] = s
        by_key[slug(s["t"])] = s

    os.makedirs(IMG_DIR, exist_ok=True)
    os.makedirs(THUMB_DIR, exist_ok=True)
    added = 0
    for folder in sorted(os.listdir(UPLOAD)):
        fdir = os.path.join(UPLOAD, folder)
        if not os.path.isdir(fdir) or folder.startswith("."):
            continue
        files = sorted(
            f for f in os.listdir(fdir)
            if os.path.splitext(f)[1].lower() in IMAGE_EXT | VIDEO_EXT
        )
        if not files:
            continue
        info = os.path.join(fdir, "info.txt")
        lines = []
        if os.path.exists(info):
            lines = [l.strip() for l in open(info, encoding="utf-8").read().splitlines() if l.strip()]
        story = by_key.get(slug(folder))
        if story is None:
            title = lines[0] if lines else re.sub(r"[_-]+", " ", folder).strip().title()
            story = {"id": slug(folder), "t": title,
                     "b": lines[1] if len(lines) > 1 else "New from the DTF crew.", "p": []}
            singles = next((i for i, s in enumerate(stories) if s["id"] == "singles"), len(stories))
            stories.insert(singles, story)
            by_key[story["id"]] = story
            print(f"New story: {story['t']}")
        for name in files:
            src = os.path.join(fdir, name)
            n = next_index(story["id"], story["p"])
            stem = f"{story['id']}-{n:02d}"
            cap = caption_from(name, len(story["p"]) + 1)
            if os.path.splitext(name)[1].lower() in VIDEO_EXT:
                video, (w, h) = add_video(src, stem)
                page = {"f": stem + ".webp", "v": video, "c": cap, "w": w, "h": h}
            else:
                with Image.open(src) as im:
                    w, h = save_image(im, stem)
                page = {"f": stem + ".webp", "c": cap, "w": w, "h": h}
            story["p"].append(page)
            added += 1
            print(f"  + {story['t']}: {cap} -> {page['f']}")
            os.remove(src)
        if os.path.exists(info):
            os.remove(info)
        # Keep a placeholder so the folder stays visible on GitHub for next time.
        open(os.path.join(fdir, ".keep"), "a").close()

    for s in stories:
        keep = os.path.join(UPLOAD, s["id"])
        os.makedirs(keep, exist_ok=True)
        open(os.path.join(keep, ".keep"), "a").close()
    if not added:
        print("No new comic files found.")
        return 0
    new_list = json.dumps(stories, ensure_ascii=False)
    html = html[: m.start(1)] + new_list + html[m.end(1):]
    open(INDEX, "w", encoding="utf-8").write(html)
    print(f"Added {added} page(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
