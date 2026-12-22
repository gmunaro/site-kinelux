#!/usr/bin/env bash
# Prévias mudas dos filmes sem master no repo e dos breakdowns:
#   media/loops/{jeep-blackhawk,uber-for-business,subway-sub-insano,bb-tem-tem-tem,helga}.mp4
#   media/loops/breakdown-<slug>.mp4
# Uso: bash scripts/encode-nas-loops.sh <pasta 03_Projects_Backup_2026 do NAS>
# Só regrave quando a edição mudar: cada versão fica no git.
set -euo pipefail
NAS=$1
cd "$(dirname "$0")/../public/media/loops"
X264="-an -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -g 48 -movflags +faststart -loglevel error -y"
WIDE="scale=1280:720:force_original_aspect_ratio=increase:flags=lanczos,crop=1280:720"

montage() { # saida crf filtro [arquivo inicio fim]...
  local out=$1 crf=$2 filter=$3 in=() f="" l="" i=0
  shift 3
  while (($#)); do
    in+=(-ss "$2" -t "$(awk "BEGIN{print $3-$2}")" -i "$1")
    f+="[$i:v]$filter,fps=24,setsar=1,setpts=PTS-STARTPTS[v$i];"
    l+="[v$i]"
    i=$((i + 1))
    shift 3
  done
  # shellcheck disable=SC2086
  ffmpeg -threads 4 "${in[@]}" -filter_complex "$f${l}concat=n=$i:v=1[o]" -map "[o]" $X264 -crf "$crf" "$out.mp4"
}

JEEP="$NAS/Breakdowns_2022_2026/Jeep/JP_Jeep_Breakdown_FX.mp4"
UBER="$NAS/Breakdowns_2022_2026/Uber/UB_Uber_Breakdown_Screens.mp4"
REEL="$NAS/Kine_10_YEARS/10_Year_Reel"

# Só os trechos finalizados de cada breakdown; o corte 16:9 tira as tarjas
montage jeep-blackhawk 27 "crop=1240:698:(iw-1240)/2:(ih-698)/2,$WIDE" \
  "$JEEP" 1.3 2.05 "$JEEP" 3.95 4.35 "$JEEP" 5.1 5.68 "$JEEP" 9.5 10.7 &
montage uber-for-business 27 "$WIDE" "$UBER" 5.3 6.5 "$UBER" 8.92 10.3 "$UBER" 12.2 13.55 &
montage subway-sub-insano 27 "$WIDE" "$NAS/Breakdowns_2022_2026/Subway/SUB_Subway_Breakdown_Skate.mov" 2.1 4.95 &
wait
montage bb-tem-tem-tem 27 "$WIDE" "$REEL/BB_Breakdown_Bust.mp4" 3.65 6.1 "$REEL/BB_Breakdown_Coffee.mp4" 4.2 6.0 &
montage helga 27 "scale=1280:544:flags=lanczos" \
  "$REEL/Helga_25_Vimeo.mp4" 854.5 858.2 "$REEL/Helga_25_Vimeo.mp4" 498.3 500.9 &
montage breakdown-bauducco-shippa 28 "scale=960:540" \
  ../lab/bauducco-witcher-breakdown.mp4 0 2.75 ../lab/bauducco-witcher-breakdown.mp4 3.3 6.9 &
montage breakdown-shell-v-power 28 "scale=960:540" ../lab/shell-3d-breakdown.mp4 7 12.75 &
wait
montage breakdown-jeep-blackhawk 28 "scale=960:540" ../lab/jeep-fx-breakdown.mp4 0 5.68 &
montage breakdown-esportes-da-sorte-corinthians 28 "scale=960:540" ../lab/esportes-breakdown.mp4 0.4 7.2 &
wait
