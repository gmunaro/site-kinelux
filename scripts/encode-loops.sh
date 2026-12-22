#!/usr/bin/env bash
# Gera os vídeos mudos de apoio do site a partir dos masters em public/media/films/:
#   media/loops/hero-{wide,tall}.mp4   montagem da abertura (tempos espelhados em src/data/films.ts)
#   media/loops/<slug>{,-hd}.mp4       prévia curta de cada card, em 960 e 1920 px
#   media/loops/goblin-pair.mp4        clay em cima, final embaixo, no mesmo frame
# Uso: bash scripts/encode-loops.sh   (só regrave quando a edição mudar: cada versão fica no git)
set -euo pipefail
cd "$(dirname "$0")/../public/media"
mkdir -p loops
X264="-an -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -g 48 -movflags +faststart -loglevel error -y"

# arquivo inicio fim deslocamento-horizontal-do-recorte-vertical(0..1)
SHOTS=(
  "mujira 20.67 23.58 0.51"
  "hbo-champions 4.67 7.92 0.5"
  "bauducco-shippa 16.85 19.35 0.75"
  "esportes-da-sorte-casa-do-chapeu 6.79 9.25 0.55"
  "esportes-da-sorte-corinthians 32.82 34.2 0.62"
  "esportes-da-sorte-corinthians 35.44 36.9 0.55"
  "shell-v-power 46.95 48.33 0.68"
  "shell-v-power 49.34 51.2 0.5"
)
hero() { # saida largura altura crf
  local in="" f="" l="" i=0 out=$1 w=$2 h=$3 crf=$4
  for s in "${SHOTS[@]}"; do
    read -r name a b fx <<<"$s"
    in="$in -ss $a -t $(awk "BEGIN{print $b-$a}") -i films/$name.mp4"
    f="$f[$i:v]fps=24,scale=$w:$h:force_original_aspect_ratio=increase:flags=lanczos,crop=$w:$h:(iw-$w)*$fx:(ih-$h)/2,setsar=1[v$i];"
    l="$l[v$i]"; i=$((i + 1))
  done
  # shellcheck disable=SC2086
  ffmpeg $in -filter_complex "$f${l}concat=n=$i:v=1[o]" -map "[o]" $X264 -crf "$crf" "loops/$out.mp4"
  ffmpeg -loglevel error -y -ss 1 -i "loops/$out.mp4" -frames:v 1 -q:v 4 "loops/$out.jpg"
}
clip() { # slug inicio fim largura filtro-extra master-maior
  local t
  t=$(awk "BEGIN{print $3-$2}")
  ffmpeg -ss "$2" -t "$t" -i "films/$1.mp4" -vf "${5:-null},scale=$4:-2:flags=lanczos,fps=24" $X264 -crf 29 "loops/$1.mp4"
  ffmpeg -ss "$2" -t "$t" -i "films/${6:-$1}.mp4" -vf "${5:-null},scale=1920:-2:flags=lanczos,fps=24" $X264 -crf 27 "loops/$1-hd.mp4"
}
hero hero-wide 1920 1080 30 &
hero hero-tall 720 1080 30 &
clip mujira 20.67 26.4 1280 null mujira-2350 &
clip shell-v-power 46.95 51.2 960 &
clip bauducco-shippa 13.45 19.35 960 &
clip hbo-champions 3.66 8.5 960 &
clip esportes-da-sorte-corinthians 32.82 38.7 960 null esportes-da-sorte-corinthians-4k &
clip esportes-da-sorte-casa-do-chapeu 5.36 10.6 960 &
clip alongue-se-blackthorn 50.3 56.8 960 crop=1920:816:0:132 &
# o clay entregue começa 4 frames (0,167 s) depois do final
ffmpeg -ss 0.1667 -t 5 -i lab/hbo-goblin-clay.mp4 -t 5 -i lab/hbo-goblin-final.mp4 -filter_complex "[0:v][1:v]vstack" $X264 -crf 30 loops/goblin-pair.mp4 &
# letreiro em neon que fecha o showreel
ffmpeg -loglevel error -y -ss 57.5 -i films/kinelux-10-years.mp4 -frames:v 1 -q:v 4 loops/kinelux-neon.jpg &
wait
