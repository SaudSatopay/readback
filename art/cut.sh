#!/bin/sh
# Cuts the rendered frames into the two start-screen videos. Usage: sh art/cut.sh <work folder>
# Frames 1 to 48: the markers drop. Frames 49 to 192: the loop.
set -e
LOOK="gblur=sigma=26[g];[a][g]blend=all_mode=screen:all_opacity=.20,vignette=angle=PI/5:x0=w*.55,noise=alls=5:allf=t"
cut() { ffmpeg -v error -y -framerate 24 -start_number "$2" -i "$1/hero/%04d.jpg" -frames:v "$3" -filter_complex "[0]split[a][b];[b]colorlevels=rimin=.42:gimin=.42:bimin=.42,$LOOK,format=yuv420p" -c:v libx264 -preset veryslow -crf "$4" -tune film -movflags +faststart -an "public/film/$5.mp4"; }
cut "$1" 1 48 27 drop
cut "$1" 49 144 27 loop
ffmpeg -v error -y -i public/film/loop.mp4 -frames:v 1 -update 1 "$1/still.png"
ls -la public/film/*.mp4
