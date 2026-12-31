#!/bin/sh
# Cuts the rendered frames into the two start-screen clips. Usage: sh art/cut.sh <work folder>
# Frames 1 to 48: the markers drop. Frames 49 to 192: the loop.
set -e
W=$1
LOOK="[0]format=gbrp,split[a][b];[b]colorlevels=rimin=.42:gimin=.42:bimin=.42,gblur=sigma=26[g];[a][g]blend=all_mode=screen:all_opacity=.20,format=yuv444p,noise=alls=3:allf=t,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"
cut() { ffmpeg -v error -y -framerate 24 -start_number "$1" -i "$W/hero/%04d.jpg" -frames:v "$2" -filter_complex "$LOOK" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset slower -crf "$3" -tune film -pix_fmt yuv420p -movflags +faststart -an "public/film/$4.mp4"; }
cut 1 48 25 drop &
cut 49 144 25 loop &
wait
ffmpeg -v error -y -i public/film/drop.mp4 -frames:v 1 -update 1 "$W/first.png"
ffmpeg -v error -y -i public/film/loop.mp4 -frames:v 1 -update 1 "$W/still.png"
# The empty road shows before the film starts. The full scene shows to visitors who prefer no motion.
python - "$W" <<'P'
import sys
from PIL import Image
for source, name in (("first", "road"), ("still", "start")):
    Image.open(f"{sys.argv[1]}/{source}.png").convert("RGB").save(f"public/film/{name}.jpg", quality=84, optimize=True, progressive=True)
P
ls -la public/film/*.mp4 public/film/*.jpg
