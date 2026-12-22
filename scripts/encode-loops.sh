#!/usr/bin/env bash
# Gera os vídeos mudos de apoio do site direto das finalizações no NAS, sem passar pelos masters já
# comprimidos de public/media/films/:
#   media/loops/hero-{wide,tall}.mp4            montagem da abertura (tempos espelhados em src/data/films.ts)
#   media/loops/<slug>{,-hd}.mp4                prévia de cada card, em 1280 e 1920 px
#   media/loops/breakdown-<slug>{,-hd}.mp4      idem, para os breakdowns
#   media/loops/goblin-pair{,-hd}.mp4           clay em cima, final embaixo, no mesmo frame
#   media/films/breakdown-<slug>.mp4            breakdown inteiro em 1080p, para o player
# Uso: bash scripts/encode-loops.sh <pasta 03_Projects_Backup_2026 do NAS> [hero|clips|breakdowns ...]
# Só regrave quando a edição mudar: cada versão fica no git.
set -euo pipefail
NAS=$1
shift
cd "$(dirname "$0")/../public/media/loops"

# Teto de bitrate por largura: segura as cenas de folhagem e grão sem tirar qualidade das outras
X264="-an -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -aq-mode 3 -g 48 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart -loglevel error -y -threads 6"
SMALL="-crf 21 -maxrate 5M -bufsize 7M"
LARGE="-crf 20 -maxrate 10M -bufsize 14M"

BREAK="$NAS/Breakdowns_2022_2026"
REEL="$NAS/Kine_10_YEARS/10_Year_Reel"
MUJIRA="$NAS/Dragon/DRG_Dragon_Final_v04.mov"
HBO="$BREAK/HBO/HBO_GoblinGame_Filme.mp4"
BAUDUCCO="$NAS/Bauducco_Breakdown/BAUDUCCO_FINAL_KINELUX.mp4"
CHAPEU="$REEL/ESP_Esportes_FINAL.mp4"
CORINTHIANS="$NAS/Corinthians/Breakdowns/FINAL/Corinthians.mp4"
SHELL_V="$NAS/Shell_Breakdown/SHELL_DC.mp4"
BLACKTHORN="$BREAK/Blackthorn/BLK_Blackthorn_Filme.mp4"
JEEP_FX="$BREAK/Jeep/JP_Jeep_Breakdown_FX.mp4"
SHELL_FX="$BREAK/Shell/SHL_Shell_Breakdown_3D.mp4"
BAUDUCCO_FX="$NAS/Bauducco_Breakdown/Breakdown/Breakdown_Bauducco_2_Site.mp4"
ESPORTES_FX="$NAS/Corinthians/Breakdowns/FINAL/ES_Break_1_Site.mp4"
UBER="$BREAK/Uber/UB_Uber_Breakdown_Screens.mp4"
HELGA="$REEL/Helga_25_Vimeo.mp4"

seconds() { awk "BEGIN{print $2-$1}"; }

hero() { # saida largura altura qualidade
  local out=$1 w=$2 h=$3 quality=$4 in=() f="" l="" i=0
  # arquivo inicio fim deslocamento-horizontal-do-recorte-vertical(0..1)
  local shots=(
    "$MUJIRA" 20.67 23.58 0.51
    "$HBO" 4.67 7.92 0.5
    "$BAUDUCCO" 16.85 19.35 0.75
    "$CHAPEU" 6.79 9.25 0.55
    "$CORINTHIANS" 32.82 34.2 0.62
    "$CORINTHIANS" 35.44 36.9 0.55
    "$SHELL_V" 46.95 48.33 0.68
    "$SHELL_V" 49.34 51.2 0.5
  )
  set -- "${shots[@]}"
  while (($#)); do
    in+=(-ss "$2" -t "$(seconds "$2" "$3")" -i "$1")
    f+="[$i:v]fps=24,scale=$w:$h:force_original_aspect_ratio=increase:flags=lanczos,crop=$w:$h:(iw-$w)*$4:(ih-$h)/2,setsar=1[v$i];"
    l+="[v$i]"
    i=$((i + 1))
    shift 4
  done
  # shellcheck disable=SC2086
  ffmpeg "${in[@]}" -filter_complex "$f${l}concat=n=$i:v=1[o]" -map "[o]" $X264 $quality "$out.mp4"
  ffmpeg -loglevel error -y -ss 1 -i "$out.mp4" -frames:v 1 -q:v 3 "$out.jpg"
}
montage() { # saida altura-em-1920 [arquivo inicio fim recorte|-]...: versões de 1280 e 1920 px
  local out=$1 h=$2 in=() f="" l="" i=0 crop
  shift 2
  while (($#)); do
    in+=(-ss "$2" -t "$(seconds "$2" "$3")" -i "$1")
    crop=$([ "$4" = - ] && echo null || echo "crop=$4")
    f+="[$i:v]$crop,scale=1920:$h:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:$h,fps=24,setsar=1,setpts=PTS-STARTPTS[v$i];"
    l+="[v$i]"
    i=$((i + 1))
    shift 4
  done
  f+="${l}concat=n=$i:v=1,split[a][b];[b]scale=1280:$((h / 3 * 2)):flags=lanczos[s]"
  # shellcheck disable=SC2086
  ffmpeg "${in[@]}" -filter_complex "$f" -map "[a]" $X264 $LARGE "$out-hd.mp4" -map "[s]" $X264 $SMALL "$out.mp4"
}
reel() { # slug arquivo: breakdown inteiro
  # shellcheck disable=SC2086
  ffmpeg -i "$2" -map 0:v:0 -vf scale=1920:-2:flags=lanczos $X264 $LARGE "../films/breakdown-$1.mp4"
}

run_hero() {
  hero hero-wide 1920 1080 "-crf 22 -maxrate 8M -bufsize 12M" &
  hero hero-tall 1080 1620 "-crf 23 -maxrate 5M -bufsize 8M" &
  wait
}
run_clips() {
  montage mujira 816 "$MUJIRA" 20.67 26.4 - &
  montage shell-v-power 1080 "$SHELL_V" 46.95 51.2 - &
  montage bauducco-shippa 1080 "$BAUDUCCO" 13.45 19.35 - &
  wait
  montage hbo-champions 1080 "$HBO" 3.66 8.5 - &
  montage esportes-da-sorte-corinthians 1080 "$CORINTHIANS" 32.82 38.7 - &
  montage esportes-da-sorte-casa-do-chapeu 1080 "$CHAPEU" 5.36 10.6 - &
  wait
  montage alongue-se-blackthorn 816 "$BLACKTHORN" 50.3 56.8 1920:816:0:132 &
  # Só os trechos finalizados de cada breakdown; os recortes do Jeep tiram as tarjas
  montage jeep-blackhawk 1080 "$JEEP_FX" 1.3 2.05 - "$JEEP_FX" 3.95 4.35 1408:792 "$JEEP_FX" 5.1 5.68 1240:698 "$JEEP_FX" 9.5 10.7 - &
  montage uber-for-business 1080 "$UBER" 5.3 6.5 - "$UBER" 8.92 10.3 - "$UBER" 12.2 13.55 - &
  wait
  montage subway-sub-insano 1080 "$BREAK/Subway/SUB_Subway_Breakdown_Skate.mov" 2.1 4.95 - &
  montage bb-tem-tem-tem 1080 "$REEL/BB_Breakdown_Bust.mp4" 3.65 6.1 - "$REEL/BB_Breakdown_Coffee.mp4" 4.2 6.0 - &
  montage helga 816 "$HELGA" 854.5 858.2 - "$HELGA" 498.3 500.9 - &
  wait
}
run_breakdowns() {
  montage breakdown-bauducco-shippa 1080 "$BAUDUCCO_FX" 0 2.75 - "$BAUDUCCO_FX" 3.3 6.9 - &
  montage breakdown-shell-v-power 1080 "$SHELL_FX" 7 12.75 - &
  montage breakdown-jeep-blackhawk 1080 "$JEEP_FX" 0 5.68 - &
  wait
  montage breakdown-esportes-da-sorte-corinthians 1080 "$ESPORTES_FX" 0.4 7.2 - &
  reel bauducco-shippa "$BAUDUCCO_FX" &
  reel shell-v-power "$SHELL_FX" &
  wait
  reel jeep-blackhawk "$JEEP_FX" &
  reel esportes-da-sorte-corinthians "$ESPORTES_FX" &
  # O clay entregue começa 4 frames (0,167 s) depois do final
  # shellcheck disable=SC2086
  ffmpeg -ss 2.1667 -t 5 -i "$BREAK/HBO/HBO_GoblinGame_Breakdown_Storyboard.mov" \
    -ss 2 -t 5 -i "$BREAK/HBO/HBO_GoblinGame_Breakdown_Game_Completo.mov" \
    -filter_complex "[0:v][1:v]vstack,split[a][b];[b]scale=1280:1440:flags=lanczos[s]" \
    -map "[a]" $X264 -crf 21 -maxrate 16M -bufsize 22M goblin-pair-hd.mp4 \
    -map "[s]" $X264 -crf 22 -maxrate 8M -bufsize 11M goblin-pair.mp4 &
  wait
}

for part in "${@:-hero clips breakdowns}"; do
  for p in $part; do "run_$p"; done
done
# letreiro em neon que fecha o showreel
[ -f kinelux-neon.jpg ] || ffmpeg -loglevel error -y -ss 57.5 -i ../films/kinelux-10-years.mp4 -frames:v 1 -q:v 4 kinelux-neon.jpg
