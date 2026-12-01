# Sweep Line Explorer

A static, offline-capable educational visualisation of the Bentley–Ottmann line segment intersection sweep, moving from top to bottom. It shows the event queue, status, neighbour comparisons and discovered intersections as full snapshots.

## Use

Open `index.html` in a modern browser, or serve this folder with `python3 -m http.server`. Enter one segment per line as `x1,y1,x2,y2`, or choose a preset or seeded random example. The diagram previews edits immediately. Press **Play / Start**, then use the playback controls or arrow keys. Auto mode has pause and speed controls; Edit / Reset returns to the input. The optional prediction aid is in Learning aids. Coordinates and input restrictions are validated by the engine; warnings are shown with the relevant step. The engine uses a numerical tolerance, so very small segments (for example, lengths around 1e-10) can be treated as zero-length; overlapping segments receive simplified handling.

## GitHub Pages

Push the files to a GitHub repository. Under **Settings → Pages**, choose **Deploy from a branch**, then select the branch and folder. `index.html` is at the root of `WebApp`, so publish `WebApp` as the site root (for example by pushing its contents to the repository root), or use a `/docs`-style setup by placing its contents in the repository's `docs` folder and selecting `/docs`. All paths are relative and no build step or external dependencies are required.
