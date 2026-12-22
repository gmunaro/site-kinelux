#!/usr/bin/env bash
# Prévias mudas dos filmes sem master no repo e dos breakdowns:
#   media/loops/{jeep-blackhawk,uber-for-business,subway-sub-insano,bb-tem-tem-tem,helga}{,-hd}.mp4
#   media/loops/breakdown-<slug>.mp4
# Uso: bash scripts/encode-nas-loops.sh <pasta 03_Projects_Backup_2026 do NAS>
# Só regrave quando a edição mudar: cada versão fica no git.
set -euo pipefail
NAS=$1
cd "$(dirname "$0")/../public/media/loops"
X264="-an -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -g 48 -movflags +faststart -loglevel error -y"

montage() { # saida largura altura crf [arquivo inicio fim recorte|-]...
  local out=$1 w=$2 h=$3 crf=$4 in=() f="" l="" i=0 crop
  shift 4
  while (($#)); do
    in+=(-ss "$2" -t "$(awk "BEGIN{print $3-$2}")" -i "$1")
    crop=$([ "$4" = - ] && echo null || echo "crop=$4")
    f+="[$i:v]$crop,scale=$w:$h:force_original_aspect_ratio=increase:flags=lanczos,crop=$w:$h,fps=24,setsar=1,setpts=PTS-STARTPTS[v$i];"
    l+="[v$i]"
    i=$((i + 1))
    shift 4
  done
  # shellcheck disable=SC2086
  ffmpeg -threads 4 "${in[@]}" -filter_complex "$f${l}concat=n=$i:v=1[o]" -map "[o]" $X264 -crf "$crf" "$out.mp4"
}
film() { # slug altura-em-1920 clipes...: versão normal (1280) e grande (1920)
  local slug=$1 h=$2
  shift 2
  montage "$slug" 1280 $((h * 2 / 3 / 2 * 2)) 27 "$@"
  montage "$slug-hd" 1920 "$h" 26 "$@"
}

JEEP="$NAS/Breakdowns_2022_2026/Jeep/JP_Jeep_Breakdown_FX.mp4"
UBER="$NAS/Breakdowns_2022_2026/Uber/UB_Uber_Breakdown_Screens.mp4"
REEL="$NAS/Kine_10_YEARS/10_Year_Reel"

# Só os trechos finalizados de cada breakdown; os recortes do Jeep tiram as tarjas
film jeep-blackhawk 1080 "$JEEP" 1.3 2.05 - "$JEEP" 3.95 4.35 1408:792 "$JEEP" 5.1 5.68 1240:698 "$JEEP" 9.5 10.7 - &
film uber-for-business 1080 "$UBER" 5.3 6.5 - "$UBER" 8.92 10.3 - "$UBER" 12.2 13.55 - &
film subway-sub-insano 1080 "$NAS/Breakdowns_2022_2026/Subway/SUB_Subway_Breakdown_Skate.mov" 2.1 4.95 - &
wait
film bb-tem-tem-tem 1080 "$REEL/BB_Breakdown_Bust.mp4" 3.65 6.1 - "$REEL/BB_Breakdown_Coffee.mp4" 4.2 6.0 - &
film helga 816 "$REEL/Helga_25_Vimeo.mp4" 854.5 858.2 - "$REEL/Helga_25_Vimeo.mp4" 498.3 500.9 - &
montage breakdown-bauducco-shippa 960 540 28 \
  ../lab/bauducco-witcher-breakdown.mp4 0 2.75 - ../lab/bauducco-witcher-breakdown.mp4 3.3 6.9 - &
wait
montage breakdown-shell-v-power 960 540 28 ../lab/shell-3d-breakdown.mp4 7 12.75 - &
montage breakdown-jeep-blackhawk 960 540 28 ../lab/jeep-fx-breakdown.mp4 0 5.68 - &
montage breakdown-esportes-da-sorte-corinthians 960 540 28 ../lab/esportes-breakdown.mp4 0.4 7.2 - &
wait
