#!/bin/sh
# Finishes the trailer from out/master.mov (picture) and out/mix.wav (sound).   sh trailer/export.sh
#   deliver/stormproof-trailer-master-4k60.mov   ProRes 422 HQ, 10 bit, 24 bit sound: keep this one
#   deliver/stormproof-trailer-upload-4k60.mp4   H.264 High at about 100 Mbit/s: YouTube, Steam, itch.io
#   deliver/stormproof-trailer-share-1080p60.mp4 for messages and posts
set -e
cd "$(dirname "$0")"; mkdir -p deliver; D=deliver/stormproof-trailer
C="-color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv"
F="ffmpeg -hide_banner -loglevel error -y"
$F -i out/master.mov -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a pcm_s24le -metadata title=STORMPROOF -movflags +write_colr $D-master-4k60.mov
X="-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -g 30 -bf 2 -flags +cgop $C -c:a aac -ar 48000 -movflags +faststart -metadata title=STORMPROOF"
$F -i $D-master-4k60.mov -vf "scale=1920:1080:flags=lanczos+accurate_rnd,format=yuv420p" $X -b:v 18M -maxrate 26M -bufsize 36M -level 4.2 -b:a 320k $D-share-1080p60.mp4 && echo "share version done"
$F -i $D-master-4k60.mov -vf "scale=in_range=tv:out_range=tv:sws_dither=ed,format=yuv420p" $X -b:v 100M -maxrate 130M -bufsize 200M -level 5.2 -b:a 384k $D-upload-4k60.mp4
cp stormproof-trailer.en.srt $D.en.srt
for f in $D-*.m*; do ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,color_space,sample_rate,channels -of compact=p=0 "$f"; done
