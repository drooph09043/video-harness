#!/usr/bin/env python3
"""
Reel benchmark scorer: objective "does this look like slides?" metrics for any MP4.

Usage:
  python score.py baseline/apis.mp4 baseline/rag.mp4 new/apis.mp4 new/rag.mp4 --out results
  python score.py --label old videos_old/*.mp4 --label new videos_new/*.mp4 --out results

Needs: ffmpeg + ffprobe on PATH, Python 3.9+, numpy.
Outputs per video: <name>.json and <name>_contact.png; plus results/summary.md comparing all.
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

W, H, FPS = 144, 256, 6          # analysis proxy: small grayscale frames at 6 fps
STATIC_THR = 0.6                 # mean abs pixel diff (0-255) below which a step counts as static
NOVELTY_THR = 6.0                # coarse-thumbnail change per second that counts as "something new on screen"
STATIC_RUN_S = 1.5               # a "dead" hold = static for longer than this

def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)

def probe(path):
    r = run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)])
    d = json.loads(r.stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    num, den = v.get("avg_frame_rate", "0/1").split("/")
    return {
        "duration_s": round(float(d["format"]["duration"]), 2),
        "width": v["width"], "height": v["height"],
        "fps": round(float(num) / float(den), 2) if float(den) else None,
        "has_audio": any(s["codec_type"] == "audio" for s in d["streams"]),
    }

def frames(path):
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-vf",
           f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,format=gray",
           "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.int16)

def motion_metrics(f):
    if len(f) < 2:
        return {}
    diff = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))           # global motion per step
    static = diff < STATIC_THR
    # longest/total "dead holds"
    runs, cur = [], 0
    for s in static:
        if s: cur += 1
        else:
            if cur: runs.append(cur)
            cur = 0
    if cur: runs.append(cur)
    dead = [r / FPS for r in runs if r / FPS > STATIC_RUN_S]
    # spatial spread of motion: fraction of a 4x4 grid that moves (camera moves/parallax light up the whole grid)
    g = np.abs(np.diff(f, axis=0)).reshape(len(f) - 1, 4, H // 4, 4, W // 4).mean(axis=(2, 4))
    spread = (g > STATIC_THR).mean(axis=(1, 2))
    # visual novelty: does the *content* change second to second? Coarse 18x32 thumbnails ignore
    # slow Ken Burns drift on a still plate, which otherwise looks like "motion" to the metrics above.
    thumbs = f.reshape(len(f), H // 8, 8, W // 8, 8).mean(axis=(2, 4))
    step = FPS
    novelty = None
    if len(thumbs) > step:
        d1 = np.abs(thumbs[step:] - thumbs[:-step]).mean(axis=(1, 2))[::step]
        novelty = round(100 * float((d1 > NOVELTY_THR).mean()), 1)
    return {
        "visual_novelty_pct": novelty,
        "static_pct": round(100 * static.mean(), 1),
        "dead_hold_count": len(dead),
        "dead_hold_total_s": round(sum(dead), 1),
        "longest_static_s": round(max(runs) / FPS, 1) if runs else 0.0,
        "motion_energy_mean": round(float(diff.mean()), 2),
        "motion_energy_cv": round(float(diff.std() / (diff.mean() + 1e-6)), 2),  # higher = more dynamic rhythm
        "full_frame_motion_pct": round(100 * float((spread > 0.75).mean()), 1),   # proxy for camera moves / parallax
    }

def scene_cuts(path, dur):
    r = run(["ffmpeg", "-i", str(path), "-vf", "select='gt(scene,0.20)',showinfo", "-an", "-f", "null", "-"])
    n = len(re.findall(r"pts_time:", r.stderr))
    return {"cuts": n, "cuts_per_min": round(n / dur * 60, 1) if dur else 0}

def black(path):
    r = run(["ffmpeg", "-i", str(path), "-vf", "blackdetect=d=0.2:pix_th=0.03", "-an", "-f", "null", "-"])
    return {"black_s": round(sum(float(x) for x in re.findall(r"black_duration:([\d.]+)", r.stderr)), 2)}

def audio(path, dur):
    r = run(["ffmpeg", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = r.stderr[r.stderr.rfind("Summary:"):]
    def grab(label):
        m = re.search(label + r":\s+(-?[\d.]+|-inf)", tail)
        return None if not m or m.group(1) == "-inf" else float(m.group(1))
    s = run(["ffmpeg", "-i", str(path), "-af", "silencedetect=n=-45dB:d=0.6", "-f", "null", "-"])
    sil = sum(float(x) for x in re.findall(r"silence_duration: ([\d.]+)", s.stderr))
    return {
        "integrated_lufs": grab("I"), "true_peak_dbtp": grab("Peak"), "loudness_range_lu": grab("LRA"),
        "silence_pct": round(100 * sil / dur, 1) if dur else None,
    }

def contact_sheet(path, dur, out_png, cols=6, rows=4):
    step = max(dur / (cols * rows), 0.1)
    run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-vf",
         f"fps=1/{step:.3f},scale=240:-2,tile={cols}x{rows}:padding=4:color=gray", "-frames:v", "1", str(out_png)])

def verdict(m):
    """Simple pass/warn flags against the anti-slide targets in 05_ARCHITECTURE_ANALYSIS.md."""
    flags = []
    if m.get("static_pct", 0) > 15: flags.append("static>15% (slide-like)")
    if m.get("dead_hold_count", 0) > 0: flags.append(f"{m['dead_hold_count']} dead holds >{STATIC_RUN_S}s")
    if (m.get("visual_novelty_pct") or 0) < 40: flags.append("low visual novelty (same picture second to second)")
    if m.get("full_frame_motion_pct", 100) < 20: flags.append("little camera/parallax motion")
    if m.get("cuts_per_min", 0) < 8: flags.append("few visual changes (<8 cuts/min)")
    lufs = m.get("integrated_lufs")
    if lufs is None: flags.append("no measurable audio")
    elif abs(lufs + 14) > 2: flags.append(f"loudness {lufs} LUFS (target -14)")
    if (m.get("true_peak_dbtp") or -99) > -1: flags.append("true peak > -1 dBTP")
    if m.get("black_s", 0) > 0.3: flags.append("black frames")
    return flags

def score(path, outdir, label):
    p = probe(path)
    m = {"file": str(path), "label": label, **p}
    m.update(motion_metrics(frames(path)))
    m.update(scene_cuts(path, p["duration_s"]))
    m.update(black(path))
    if p["has_audio"]:
        m.update(audio(path, p["duration_s"]))
    else:
        m["integrated_lufs"] = None
    m["flags"] = verdict(m)
    stem = f"{label}_{Path(path).stem}" if label else Path(path).stem
    contact_sheet(path, p["duration_s"], outdir / f"{stem}_contact.png")
    (outdir / f"{stem}.json").write_text(json.dumps(m, indent=2))
    return m

COLS = ["label", "file", "duration_s", "visual_novelty_pct", "static_pct", "dead_hold_count", "longest_static_s",
        "full_frame_motion_pct", "motion_energy_cv", "cuts_per_min", "integrated_lufs", "true_peak_dbtp", "silence_pct"]

def main():
    argv = sys.argv[1:]
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__); return
    out = argv[argv.index("--out") + 1] if "--out" in argv else "results"
    outdir = Path(out); outdir.mkdir(parents=True, exist_ok=True)
    # parse "--label X a.mp4 b.mp4 --label Y c.mp4"
    tokens, label, jobs = sys.argv[1:], "", []
    i = 0
    while i < len(tokens):
        t = tokens[i]
        if t == "--out": i += 2; continue
        if t == "--label": label = tokens[i + 1]; i += 2; continue
        jobs.append((label, t)); i += 1
    results = []
    for label, f in jobs:
        print(f"scoring {label or '-'}: {f}", file=sys.stderr)
        results.append(score(Path(f), outdir, label))
    lines = ["# Reel benchmark summary", "", "| " + " | ".join(COLS) + " | flags |",
             "|" + "---|" * (len(COLS) + 1)]
    for r in results:
        lines.append("| " + " | ".join(str(r.get(c, "")) for c in COLS) + " | " + "; ".join(r["flags"]) + " |")
    lines += ["", "Lower is better: static_pct, dead_hold_count, longest_static_s, silence_pct.",
              "Higher is better: visual_novelty_pct (share of seconds where the picture actually changes; Ken Burns on a still does not count), full_frame_motion_pct (camera/parallax), motion_energy_cv (rhythm), cuts_per_min (8-30 typical for reels).",
              "Loudness target: about -14 LUFS integrated, true peak at or below -1 dBTP."]
    (outdir / "summary.md").write_text("\n".join(lines))
    print("\n".join(lines))

if __name__ == "__main__":
    main()
