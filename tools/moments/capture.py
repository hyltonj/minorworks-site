#!/usr/bin/env python3
"""Record the short looping clips shown in the homepage "Moments" grid.

Usage (from the repo root):
  python3 tools/moments/capture.py              # every moment in moments.json
  python3 tools/moments/capture.py ripple smear # only these ids
  python3 tools/moments/capture.py --headed ripple   # watch it run

One-time setup:  pip install playwright && playwright install chromium
ffmpeg is needed to trim/crop and to make the mp4, webm and poster files.
Output goes to public/moments/<id>.mp4, <id>.webm and <id>-poster.jpg.
Edit moments.json to change what is recorded; each moment is a list of steps
(see run_step below). The homepage reads the same file for labels and links.
"""
import json, subprocess, sys, tempfile, time, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "moments"
CFG = json.loads((Path(__file__).parent / "moments.json").read_text())
FPS = 30

def path_points(pts, ms, steps_per_s=60):
    """Linear interpolation along a polyline, spread over ms."""
    n = max(2, int(ms / 1000 * steps_per_s))
    segs = list(zip(pts, pts[1:]))
    out = []
    for i in range(n):
        t = i / (n - 1) * len(segs)
        k = min(int(t), len(segs) - 1)
        f = t - k
        (x0, y0), (x1, y1) = segs[k]
        out.append((x0 + (x1 - x0) * f, y0 + (y1 - y0) * f))
    return out

class Rec:
    def __init__(self):
        self.t0 = time.time(); self.start = None; self.end = None; self.poster = None
    def now(self): return time.time() - self.t0

def _ok(g, i, v):
    r, c = divmod(i, 9)
    if any(g[r*9+k] == v or g[k*9+c] == v for k in range(9)): return False
    br, bc = r//3*3, c//3*3
    return all(g[(br+a)*9+bc+d] != v for a in range(3) for d in range(3))


def _solve(g):
    if 0 not in g: return True
    i = g.index(0)
    for v in range(1, 10):
        if _ok(g, i, v):
            g[i] = v
            if _solve(g): return True
            g[i] = 0
    return False


def sudoku_play(page, n):
    """YouMeKu only: the puzzle is random per load, so read the board, solve it
    and place n correct digits (top rows first, spread out)."""
    page.wait_for_selector("button.cell", timeout=15000)
    g = page.evaluate("[...document.querySelectorAll('button.cell')].map(e=>/^[1-9]$/.test(e.textContent.trim())?+e.textContent.trim():0)")
    assert len(g) == 81, f"expected 81 cells, got {len(g)}"
    s = g[:]
    assert _solve(s), "unsolvable board"
    empt = [i for i in range(45) if g[i] == 0]
    for i in empt[::max(1, len(empt)//n)][:n]:
        page.locator("button.cell").nth(i).click(); page.wait_for_timeout(450)
        page.mouse.click(round(38+50.5*(s[i]-1)), 866); page.wait_for_timeout(900)


def run_step(page, step, rec):
    k = next(iter(step))
    v = step[k]
    if k == "goto": page.goto(v, wait_until="domcontentloaded"); page.wait_for_timeout(step.get("settle", 1500))
    elif k == "wait": page.wait_for_timeout(v)
    elif k == "click":
        loc = page.locator(v).first
        loc.click(timeout=step.get("timeout", 8000))
    elif k == "clickxy": page.mouse.click(*v)
    elif k == "move": page.mouse.move(*v)
    elif k == "hide": page.add_style_tag(content=f"{v}{{display:none!important}}")
    elif k == "css": page.add_style_tag(content=v)
    elif k == "eval": page.evaluate(v)
    elif k == "type": page.keyboard.type(v, delay=step.get("delay", 80))
    elif k == "press": page.keyboard.press(v)
    elif k == "drag" or k == "path":
        pts = v
        ms = step.get("ms", 1000)
        pp = path_points(pts, ms)
        page.mouse.move(*pp[0])
        if k == "drag": page.mouse.down()
        for x, y in pp:
            page.mouse.move(x, y); page.wait_for_timeout(1000 // 60)
        if k == "drag": page.mouse.up()
    elif k == "start": rec.start = rec.now()
    elif k == "end": rec.end = rec.now()
    elif k == "poster": rec.poster = rec.now()
    elif k == "shot": page.screenshot(path=v)
    elif k == "sudoku_play": sudoku_play(page, v)
    else: raise SystemExit(f"unknown step {k}")

def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)

def capture(m, headed=False, keep=False):
    OUT.mkdir(parents=True, exist_ok=True)
    vw, vh = m.get("viewport", [480, 480])
    tmp = Path(tempfile.mkdtemp())
    rec = Rec()
    with sync_playwright() as p:
        b = p.chromium.launch(headless=not headed)
        ctx = b.new_context(viewport={"width": vw, "height": vh}, record_video_dir=str(tmp),
                            record_video_size={"width": vw, "height": vh}, is_mobile=m.get("mobile", False),
                            has_touch=m.get("mobile", False), device_scale_factor=1,
                            reduced_motion="no-preference", locale="en-US")
        rec.t0 = time.time()
        page = ctx.new_page()
        for s in m["steps"]:
            try: run_step(page, s, rec)
            except Exception as e:
                print(f"  ! {m['id']}: step {s} failed: {str(e)[:100]}")
                if not s.get("optional"): ctx.close(); b.close(); return False
        if rec.end is None: rec.end = rec.now()
        ctx.close(); b.close()
    src = next(tmp.glob("*.webm"))
    start = rec.start or 0.5
    dur = max(1.0, rec.end - start)
    size = m.get("out", 480)
    crop = m.get("crop")
    vf = []
    if crop: vf.append(f"crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}")
    vf.append(f"scale={size}:{size}:flags=lanczos,fps={FPS}")
    vfs = ",".join(vf)
    base = OUT / m["id"]
    ff("-ss", f"{start:.2f}", "-t", f"{dur:.2f}", "-i", src, "-vf", vfs, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p",
       "-crf", str(m.get("crf", 26)), "-preset", "slow", "-movflags", "+faststart", f"{base}.mp4")
    ff("-ss", f"{start:.2f}", "-t", f"{dur:.2f}", "-i", src, "-vf", vfs, "-an", "-c:v", "libvpx-vp9", "-b:v", "0",
       "-crf", str(m.get("crf", 34)), "-row-mt", "1", f"{base}.webm")
    pt = (rec.poster if rec.poster is not None else start + dur * 0.5) - 0 
    ff("-ss", f"{pt:.2f}", "-i", src, "-vf", vfs, "-frames:v", "1", "-q:v", "3", f"{base}-poster.jpg")
    kb = sum(f.stat().st_size for f in OUT.glob(m['id'] + "*")) // 1024
    print(f"  ok {m['id']}: {dur:.1f}s, {kb} KB total")
    if keep: shutil.copy(src, f"/tmp/{m['id']}-raw.webm")
    shutil.rmtree(tmp, ignore_errors=True)
    return True

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    headed = "--headed" in sys.argv; keep = "--keep" in sys.argv
    todo = [m for m in CFG["moments"] if not args or m["id"] in args]
    ok = [capture(m, headed, keep) for m in todo]
    sys.exit(0 if all(ok) else 1)
