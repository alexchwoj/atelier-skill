"""Separate one subject from the background of a video with SAM 2, on this computer.

  python separate.py scan                                   device, model and expected speed
  python separate.py grid  clip.mp4 --frame 0               the frame with a labelled grid, to pick click points
  python separate.py run   clip.mp4 --start 0 --end 89 --points "480,270,1 100,60,0"
  python separate.py green clip.mp4 --start 0 --end 89      re-render the green preview from saved masks

Points are x,y in 960-wide pixels on the --start frame, then 1 (this is the subject) or 0 (this is NOT the subject).
Output goes to --out (default work/): masks/subject/00000.png ... (white = subject) and separated.mp4 (subject in green,
original audio). Frame numbers start at 0; the video must be constant frame rate.
Needs Python 3.10+, ffmpeg, and: torch transformers opencv-python-headless pillow numpy (requirements.txt).
"""
import argparse, os, platform, subprocess, sys

W = 960   # working width. SAM 2 resizes to 1024 itself, so a smaller width is NOT faster.
CHUNK = 60   # frames per chunk; each chunk starts from the last mask of the one before, so memory stays low


def pick_device():
    import torch
    info = {"system": f"{platform.system()} {platform.machine()}"}
    if torch.cuda.is_available():
        gb = torch.cuda.get_device_properties(0).total_memory / 1e9
        info.update(gpu=f"{torch.cuda.get_device_name(0)} {gb:.0f} GB", device="cuda",
                    model="facebook/sam2.1-hiera-" + ("large" if gb >= 12 else "base-plus"))
    elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        info.update(gpu="Apple Silicon (MPS)", device="mps", model="facebook/sam2.1-hiera-base-plus")
    else:
        info.update(gpu="none", device="cpu", model="facebook/sam2.1-hiera-tiny")
    return info


SIZES = {"large": "898 MB", "base-plus": "323 MB", "tiny": "156 MB"}


def scan(_):
    i = pick_device()
    size = SIZES[i["model"].split("hiera-")[1]]
    print(f"system: {i['system']}\ngpu:    {i['gpu']}\ndevice: {i['device']}\nmodel:  {i['model']} ({size} download on first run)")
    if i["device"] == "cpu":
        print("speed:  about 5 s per frame on a CPU (a 10 s clip at 30 fps takes about half an hour), under 2 GB of RAM."
              "\n        For a long clip, separate only the part that is needed.")
    else:
        print("speed:  a few frames per second on this GPU.")


def read_frames(video, a, b):
    import cv2
    cap = cv2.VideoCapture(video); cap.set(cv2.CAP_PROP_POS_FRAMES, a); out = []
    for _ in range(a, b + 1):
        ok, im = cap.read()
        if not ok: break
        out.append(cv2.cvtColor(cv2.resize(im, (W, int(im.shape[0] * W / im.shape[1]))), cv2.COLOR_BGR2RGB))
    return out


def grid(args):
    import cv2
    os.makedirs(args.out, exist_ok=True)
    frames = read_frames(args.video, args.frame, args.frame)
    if not frames: sys.exit(f"Could not read frame {args.frame} of {args.video}.")
    im = cv2.cvtColor(frames[0], cv2.COLOR_RGB2BGR)
    for x in range(0, im.shape[1], 80):
        cv2.line(im, (x, 0), (x, im.shape[0]), (0, 255, 255), 1); cv2.putText(im, str(x), (x + 2, 12), 0, 0.4, (0, 255, 255), 1)
    for y in range(0, im.shape[0], 60):
        cv2.line(im, (0, y), (im.shape[1], y), (0, 255, 255), 1); cv2.putText(im, str(y), (2, y - 2), 0, 0.4, (0, 255, 255), 1)
    path = os.path.join(args.out, f"grid-{args.frame:05d}.jpg"); cv2.imwrite(path, im); print(path)


def load_model():
    import torch
    from transformers import Sam2VideoModel, Sam2VideoProcessor
    i = pick_device()
    print("device:", i["device"], "| model:", i["model"])
    model = Sam2VideoModel.from_pretrained(i["model"]).to(i["device"]).eval()   # downloads on first run
    return model, Sam2VideoProcessor.from_pretrained(i["model"]), i["device"]


def separate_chunk(model, proc, dev, frames, points=None, labels=None, mask=None):
    import numpy as np, torch
    H = frames[0].shape[0]
    s = proc.init_video_session(video=frames, inference_device=dev, video_storage_device="cpu",
                                inference_state_device="cpu", dtype=torch.float32)
    if mask is None:
        proc.add_inputs_to_inference_session(inference_session=s, frame_idx=0, obj_ids=1,
                                             input_points=[[points]], input_labels=[[labels]])
    else:
        proc.add_inputs_to_inference_session(inference_session=s, frame_idx=0, obj_ids=1,
                                             input_masks=mask.astype(np.uint8))
    res = {}
    with torch.inference_mode():
        model(inference_session=s, frame_idx=0)
        for o in model.propagate_in_video_iterator(s, start_frame_idx=0):
            m = proc.post_process_masks([o.pred_masks], original_sizes=[[H, W]], binarize=True)[0]
            res[o.frame_idx] = m.squeeze().cpu().numpy().astype(bool)
    return res


def parse_points(text):
    pts, lbl = [], []
    for p in text.split():
        x, y, l = p.split(",")
        if l not in ("0", "1"): sys.exit(f"Bad point {p}: the label is 1 (subject) or 0 (not the subject).")
        pts.append([int(float(x)), int(float(y))]); lbl.append(int(l))
    if 1 not in lbl: sys.exit("Give at least one point with label 1 on the subject.")
    return pts, lbl


def run(args):
    import cv2, numpy as np
    pts, lbl = parse_points(args.points)
    model, proc, dev = load_model()
    folder = os.path.join(args.out, "masks", "subject"); os.makedirs(folder, exist_ok=True)
    a, seed, done = args.start, None, 0
    while a < args.end:
        b = min(args.end, a + CHUNK)
        fr = read_frames(args.video, a, b)
        if not fr: break
        r = separate_chunk(model, proc, dev, fr, points=pts, labels=lbl) if seed is None else separate_chunk(model, proc, dev, fr, mask=seed)
        for k, m in r.items():
            cv2.imwrite(os.path.join(folder, f"{a + k:05d}.png"), m.astype(np.uint8) * 255)
        done = a + len(fr) - 1
        print(f"frames {a}-{done} separated")
        seed, a = r[len(fr) - 1], b
    print(f"masks -> {folder}")
    args.end = min(args.end, done)
    green(args)


def green(args):
    import cv2, numpy as np
    folder = os.path.join(args.out, "masks", "subject")
    col = np.array([20, 255, 57], np.float32)   # BGR green

    def tint(f, img, fill=0.35):   # green tint, glow and a bright edge on the subject
        mp = os.path.join(folder, f"{f:05d}.png")
        if not os.path.exists(mp): return img
        mk = cv2.imread(mp, cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255
        m = cv2.GaussianBlur(cv2.resize(mk, (img.shape[1], img.shape[0])), (5, 5), 0)
        edge = cv2.morphologyEx((m > 0.5).astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((7, 7), np.uint8)).astype(np.float32)
        glow = np.clip(cv2.GaussianBlur(edge, (37, 37), 0) * 2.5, 0, 1)[..., None]
        img = img * (1 - m[..., None] * fill) + col * m[..., None] * fill + col * glow * 0.9
        return img * (1 - edge[..., None]) + np.array([220, 255, 200], np.float32) * edge[..., None]

    out = os.path.join(args.out, "separated.mp4")
    cap = cv2.VideoCapture(args.video); cap.set(cv2.CAP_PROP_POS_FRAMES, args.start)
    fps = cap.get(cv2.CAP_PROP_FPS); a, b = args.start, args.end
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
                           "-s", f"{int(cap.get(3))}x{int(cap.get(4))}", "-r", str(fps), "-i", "-",
                           "-ss", f"{a / fps:.4f}", "-t", f"{(b - a + 1) / fps:.4f}", "-i", args.video,
                           "-map", "0:v", "-map", "1:a?", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-shortest", out], stdin=subprocess.PIPE)
    for f in range(a, b + 1):
        ok, img = cap.read()
        if not ok: break
        ff.stdin.write(np.clip(tint(f, img.astype(np.float32)), 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait()
    if ff.returncode: sys.exit("ffmpeg failed writing the green preview.")
    print(f"green preview -> {out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("scan").set_defaults(fn=scan)
    g = sub.add_parser("grid"); g.add_argument("video"); g.add_argument("--frame", type=int, default=0); g.add_argument("--out", default="work"); g.set_defaults(fn=grid)
    for name, fn in (("run", run), ("green", green)):
        p = sub.add_parser(name); p.add_argument("video"); p.add_argument("--start", type=int, default=0); p.add_argument("--end", type=int, required=True)
        p.add_argument("--out", default="work")
        if name == "run": p.add_argument("--points", required=True, help='"x,y,label ..." in 960-wide pixels on the --start frame')
        p.set_defaults(fn=fn)
    args = ap.parse_args()
    if getattr(args, "video", None) and not os.path.exists(args.video): sys.exit(f"No such video: {args.video}")
    args.fn(args)


if __name__ == "__main__":
    main()
