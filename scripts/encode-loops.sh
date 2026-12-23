#!/usr/bin/env bash
# Gera os vídeos mudos de apoio do site direto das finalizações no NAS, sem passar pelos masters já
# comprimidos de videos/films/:
#   media/loops/hero-{wide,tall}.mp4            montagem da abertura (tempos espelhados em src/data/films.ts)
#   media/loops/<slug>{,-hd}.mp4                prévia de cada card, em 1280 e 1920 px
#   media/loops/breakdown-<slug>{,-hd}.mp4      idem, para os breakdowns
#   media/loops/goblin-pair{,-hd}.mp4           clay em cima, final embaixo, no mesmo frame
#   media/films/breakdown-<slug>.mp4            breakdown inteiro em 1080p, para o player
#   media/loops/packshot-<id>{,-hd}.mp4         packshots em 3D, com a capa em media/packshots/<id>.jpg
#   media/films/<slug>{,-4k}.mp4                os 9 filmes que não estão no NAS (studio), das cópias do Vimeo e do site antigo do estúdio em $STUDIO
# Uso: bash scripts/encode-loops.sh <pasta 03_Projects_Backup_2026 do NAS> [hero|clips|breakdowns|series|packshots|clients|goblin|pietro|helga|studio ...]
# Os vídeos ficam em videos/, que workers/media/build-prebuilt.mjs publica (aqui, media/ é essa pasta); as capas, em public/media/.
# pietro e helga gravam os filmes inteiros em videos/long/, fora do git.
# Só regrave quando a edição mudar: cada versão fica no git.
set -euo pipefail
NAS=$1
shift
cd "$(dirname "$0")/../videos/loops"
COVERS=../../public/media
MEDIA_OUT=${MEDIA_OUT:-../long}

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
PIETRO_DIR="$NAS/../../1_Gabriel/DePietro/Renders/Final_Renders"
PIETRO="$PIETRO_DIR/Depietro_kinelux.mp4"
PIETRO_JUMP="$PIETRO_DIR/Instagram/KIN_Kinelux2023_VFX_JumpBreakdown_v02.mov"
PIETRO_SET="$PIETRO_DIR/Instagram/DePietro_MakingOf_1.mov"
REEL_2022="$BREAK/Reels/Reel_2022_July.mp4"
BB_BUST="$REEL/BB_Breakdown_Bust.mp4"
BB_COFFEE="$REEL/BB_Breakdown_Coffee.mp4"
BB_SAUSAGE="$REEL/BB_Breakdown_Linguica.mp4"
SUBWAY_BASKET="$BREAK/Subway/SUB_Subway_Breakdown_Basket.mov"
SUBWAY_FOOTBALL="$BREAK/Subway/SUB_Subway_Breakdown_Footbakk.mov"
SUBWAY_SKATE="$BREAK/Subway/SUB_Subway_Breakdown_Skate.mov"
GOBLIN_CLAY="$NAS/HBO_Breakdown/HBO_SIte2.mp4"
GOBLIN_3D="$NAS/HBO_Breakdown/HBO_SIte1.mp4"
GOBLIN_GAME="$BREAK/HBO/HBO_GoblinGame_Breakdown_Game_Completo.mov"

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
  ffmpeg -loglevel error -y -ss 1 -i "$out.mp4" -frames:v 1 -q:v 3 "$COVERS/loops/$out.jpg"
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
series() { # slug [arquivo inicio fim]...: um breakdown só, juntando os que vieram separados
  local out=$1 in=() f="" l="" i=0
  shift
  while (($#)); do
    in+=(-ss "$2" -t "$(seconds "$2" "$3")" -i "$1")
    f+="[$i:v:0]scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,fps=24,setsar=1,setpts=PTS-STARTPTS[v$i];"
    l+="[v$i]"
    i=$((i + 1))
    shift 3
  done
  # shellcheck disable=SC2086
  ffmpeg "${in[@]}" -filter_complex "$f${l}concat=n=$i:v=1[o]" -map "[o]" $X264 $LARGE "../films/breakdown-$out.mp4"
}
packshot() { # id altura inicio fim recorte|- segundo-da-capa
  montage "packshot-$1" "$2" "$REEL_2022" "$3" "$4" "$5"
  ffmpeg -loglevel error -y -ss "$6" -i "packshot-$1-hd.mp4" -frames:v 1 -q:v 3 "$COVERS/packshots/$1.jpg"
}
film() { # entrada largura altura saida qualidade(crf) teto(Mb/s): filme inteiro com som, para o player
  # shellcheck disable=SC2086
  ffmpeg -i "$1" -map 0:v:0 -map 0:a:0 -vf "scale=$2:$3:flags=lanczos,setsar=1" ${X264/-an /} -c:a aac -b:a 256k \
    -crf "$5" -maxrate "$6M" -bufsize "$(($6 * 3 / 2))M" "$4"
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
  montage subway-sub-insano 1080 "$SUBWAY_SKATE" 2.1 4.95 - &
  montage bb-tem-tem-tem 1080 "$BB_BUST" 3.65 6.1 - "$BB_COFFEE" 4.2 6.0 - &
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
run_series() { # Subway, Banco do Brasil e Uber; o logo no fim de cada peça do banco fica de fora
  series subway-sub-insano "$SUBWAY_BASKET" 0 8.4 "$SUBWAY_FOOTBALL" 0 3.8 "$SUBWAY_SKATE" 0 5 &
  series bb-tem-tem-tem "$BB_BUST" 0 6 "$BB_COFFEE" 0 6.2 "$BB_SAUSAGE" 0 6.2 &
  reel uber-for-business "$UBER" &
  wait
  montage breakdown-subway-sub-insano 1080 "$SUBWAY_BASKET" 2.1 8.3 - &
  montage breakdown-bb-tem-tem-tem 1080 "$BB_SAUSAGE" 1.5 6.2 - &
  montage breakdown-uber-for-business 1080 "$UBER" 3 10 - &
  wait
  for slug in subway-sub-insano bb-tem-tem-tem uber-for-business; do
    ffmpeg -loglevel error -y -sseof -0.6 -i "breakdown-$slug-hd.mp4" -frames:v 1 -q:v 3 "$COVERS/loops/breakdown-$slug.jpg"
  done
}
run_packshots() {
  packshot suv-t-rex 816 12.75 18.85 1920:816:0:132 3.2 &
  packshot marble-hand 1080 19 24.9 - 4.5 &
  packshot e-reader 1080 7.5 12.62 - 1 &
  wait
  packshot tangerine-tea 1080 3.5 6.29 - 2.2 &
  packshot smartphone-water 1080 26.25 27.58 - 0.9 &
  packshot little-monster 1080 31.46 34.5 - 1.8 &
  wait
}
run_clients() { # prévia dos logos cujo filme não tem página no site
  montage client-sicredi 1080 "$BREAK/Outros/SIC_Sicred_Breakdown.mp4" 11.6 19.9 - &
  montage client-aegea 1080 "$BREAK/Outros/AEG_Aegea_Breakdown.mov" 10 15.4 - &
  wait
  ffmpeg -loglevel error -y -ss 5.4 -i client-sicredi-hd.mp4 -frames:v 1 -q:v 3 "$COVERS/loops/client-sicredi.jpg"
  ffmpeg -loglevel error -y -ss 2 -i client-aegea-hd.mp4 -frames:v 1 -q:v 3 "$COVERS/loops/client-aegea.jpg"
  reel sicredi "$BREAK/Outros/SIC_Sicred_Breakdown.mp4" &
  reel aegea "$BREAK/Outros/AEG_Aegea_Breakdown.mov" &
  wait
}
run_pietro() {
  film "$PIETRO" 1920 804 "$MEDIA_OUT/pietro.mp4" 20 6 &
  film "$PIETRO" 2390 1000 "$MEDIA_OUT/pietro-2390.mp4" 19 9 &
  montage expocine-23 804 "$PIETRO" 14.34 16.2 - "$PIETRO" 24.88 26.8 - "$PIETRO" 26.88 28.9 - "$PIETRO" 29 31.05 - &
  wait
  montage breakdown-expocine-23 1080 "$PIETRO_JUMP" 2.05 3 - "$PIETRO_JUMP" 4.3 6 - "$PIETRO_JUMP" 6.2 9.2 - &
  # Do storyboard ao salto final e, em seguida, a gravação em fundo verde
  # shellcheck disable=SC2086
  ffmpeg -t 9.3 -i "$PIETRO_JUMP" -i "$PIETRO_SET" -filter_complex \
    "[0:v]scale=1920:1080,setsar=1,fps=24[a];[1:v]scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,setsar=1,fps=24[b];[0:a]afade=t=out:st=8.9:d=0.4[c];[a][c][b][1:a]concat=n=2:v=1:a=1[v][s]" \
    -map "[v]" -map "[s]" ${X264/-an /} -c:a aac -b:a 192k $LARGE "$MEDIA_OUT/breakdown-expocine-23.mp4" &
  wait
}
run_goblin() {
  montage breakdown-hbo-champions 1080 "$GOBLIN_3D" 1.4 7 - &
  # shellcheck disable=SC2086
  ffmpeg -i "$GOBLIN_CLAY" -i "$GOBLIN_3D" -t 7.1 -i "$GOBLIN_GAME" -filter_complex \
    "[0:v]fps=24,setsar=1[a];[1:v]fps=24,setsar=1[b];[2:v]fps=24,setsar=1[c];[a][b][c]concat=n=3:v=1[v]" \
    -map "[v]" $X264 $LARGE ../films/breakdown-hbo-champions.mp4 &
  wait
}
run_studio() { # STUDIO=<pasta> com jeep-blackhawk.mp4, valda.mp4 etc.; o som vai sem recomprimir
  local slug cap
  for slug in uber-for-business sicredi aegea karcher-bot; do cp "$STUDIO/$slug.mp4" "../films/$slug.mp4"; done # já são 1080p
  for slug in jeep-blackhawk subway-sub-insano bb-tem-tem-tem dicas-bradesco valda; do
    cap=12
    [ "$slug" != jeep-blackhawk ] || cap=10 # fica abaixo dos 100 MB do GitHub
    # shellcheck disable=SC2086
    ffmpeg -i "$STUDIO/$slug.mp4" -map 0:v:0 -map 0:a:0 -vf scale=1920:1080:flags=lanczos,setsar=1 ${X264/-an /} -c:a copy \
      -crf 19 -maxrate 8M -bufsize 12M "../films/$slug.mp4" &
    # shellcheck disable=SC2086
    ffmpeg -i "$STUDIO/$slug.mp4" -map 0:v:0 -map 0:a:0 ${X264/-an /} -c:a copy \
      -crf 20 -maxrate "${cap}M" -bufsize "$((cap * 3 / 2))M" "../films/$slug-4k.mp4" &
    wait
  done
  montage dicas-bradesco 1080 "$STUDIO/dicas-bradesco.mp4" 1.1 3.68 3125:1758:500:202 \
    "$STUDIO/dicas-bradesco.mp4" 13.5 15.36 3840:1758:0:202 "$STUDIO/dicas-bradesco.mp4" 16.47 18.4 3840:1758:0:202 &
  montage karcher-bot 816 "$STUDIO/karcher-bot.mp4" 7.3 8.75 - "$STUDIO/karcher-bot.mp4" 10.3 15.12 - &
  montage client-valda 1080 "$STUDIO/valda.mp4" 2.63 4.58 - "$STUDIO/valda.mp4" 6.84 8.91 - "$STUDIO/valda.mp4" 18.42 20.5 - &
  wait
}
run_helga() {
  film "$HELGA" 1920 816 "$MEDIA_OUT/helga.mp4" 20 6 &
  film "$HELGA" 2350 1000 "$MEDIA_OUT/helga-2350.mp4" 19 8 & # até 1,3 GB: limite de workers/media
  wait
}

for part in "${@:-hero clips breakdowns}"; do
  for p in $part; do "run_$p"; done
done
# letreiro em neon que fecha o showreel
[ -f "$COVERS/loops/kinelux-neon.jpg" ] || ffmpeg -loglevel error -y -ss 57.5 -i ../films/kinelux-10-years.mp4 -frames:v 1 -q:v 4 "$COVERS/loops/kinelux-neon.jpg"
