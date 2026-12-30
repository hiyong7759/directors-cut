run(){ timeout 90 node film.mjs /home/claude/film $1 r2b/$1 --ai --noimg --mute $PLAN > log-$1.txt 2>&1; echo "$1 $(grep 'ai asked' log-$1.txt | cut -c1-60)"; }; export -f run; export PLAN=$1; shift
printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'run {}'
