---
name: object-separation
description: Separate a person, product or hand from the background in a video, on the user's own computer with SAM 2. Scans the machine first to pick the right model size, then outputs the same video with the separated subject highlighted in green, plus frame-by-frame masks. Use when someone wants to separate, isolate, cut out or rotoscope something in a video.
---

# Object separation

Separate one subject from the background in a video. Everything runs on the user's computer and nothing is uploaded. The result is the same video with the subject highlighted in green, so the user can see exactly what was separated, plus a mask for every frame saved to disk.

Everything runs through `separate.py` in this guide's folder (`$SKILL` below). It is plain, commented Python: when a video needs something it does not do, adapt a copy of it in the user's project rather than starting from scratch.

## 1. Set up in a folder that can be deleted

Needs Python 3.10+ and ffmpeg; `node $SKILL/../kit/doctor.mjs separate` checks both and prints the Python command for this machine (`py -3` on Windows, where `python3` only opens the Store). Install everything into a virtual environment in the user's project folder, so removing that one folder removes it all:

```
python3 -m venv .object-separation                         # Windows: py -3 -m venv .object-separation
.object-separation/bin/pip install -r $SKILL/requirements.txt   # Windows: .object-separation\Scripts\pip
```

With an NVIDIA card on Windows, install the CUDA build of torch from pytorch.org first, because plain pip gives the slower CPU build. Run everything below with the venv's python (`.object-separation/bin/python`, on Windows `.object-separation\Scripts\python`); it is written `python` here.

## 2. Scan the computer and pick the model

```
python $SKILL/separate.py scan
```

Tell the user what it found: the device, the model it picked, the download size, and what speed to expect.

| Machine | Model | Download |
|---|---|---|
| NVIDIA GPU with 12 GB+ | `facebook/sam2.1-hiera-large` | 898 MB |
| NVIDIA GPU under 12 GB, or Apple Silicon | `facebook/sam2.1-hiera-base-plus` | 323 MB |
| No GPU (CPU only) | `facebook/sam2.1-hiera-tiny` | 156 MB |

On a CPU it works but it is slow: about 5 seconds per frame, so a 10 second clip at 30 fps takes around half an hour. It uses under 2 GB of RAM. A GPU is much faster. If the clip is long and there is no GPU, suggest separating only the part the user needs.

## 3. Pick the click points

Frame numbers start at 0 and the video must be constant frame rate. Choose the range from the user's request (`--start`, `--end`); click points are picked on the start frame.

```
python $SKILL/separate.py grid clip.mp4 --frame 0      # -> work/grid-00000.jpg: the frame with a labelled grid
```

Look at it. Choose two or three points on the subject (label 1) and add points with label 0 on anything that must be left out (fingers holding it, packaging, the table). Coordinates are in 960-wide pixels, as on the grid. Show the user what you picked if it is not obvious.

## 4. Separate the subject

```
python $SKILL/separate.py run clip.mp4 --start 0 --end 19 --points "480,270,1 520,330,1 100,60,0"
```

Try a short range first (about 20 frames), check it, then run the full range. The video is processed in chunks of 60 frames so memory stays low; each chunk starts from the last mask of the one before. It writes a mask for every frame to `work/masks/subject/` (white = subject) and then the video of step 5.

## 5. Output the video with the subject in green

`run` finishes by writing `work/separated.mp4`: the same frames with the subject tinted green, a soft glow and a bright edge, and the original audio. To rebuild it from the saved masks without separating again: `python $SKILL/separate.py green clip.mp4 --start 0 --end 89`.

Look at a few frames of the result before handing it over: the start, the middle, and any moment where a hand or object passes in front. If green spills onto something that is not the subject, add a label-0 point on it and run step 4 again. If part of the subject is missing, add a label-1 point there.

Tell the user where the files are: `work/separated.mp4` (the video with the subject in green) and `work/masks/subject/` (one mask per frame, white = subject). The masks stay on disk, so anything the user wants to do with the separated subject next can start from them without running the separation again.

## 6. Clean up (optional)

Once the user is done, everything can be removed:
- the virtual environment: delete the `.object-separation` folder
- the model: delete `~/.cache/huggingface/hub/models--facebook--sam2.1-hiera-*` (on Windows: `C:\Users\<name>\.cache\huggingface\hub`)

## Notes

- Masks are hard-edged: very clean on objects and hands, less so on soft hair.
- Anything attached to the subject counts as part of it (packaging, peel-off film). Add a label-0 point on it.
- If the video is variable frame rate, convert it first: `ffmpeg -i in.mp4 -fps_mode cfr -r 30 out.mp4`.
- Only the first run needs the internet, to download the model.
