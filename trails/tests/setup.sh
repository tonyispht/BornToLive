#!/bin/bash
# setup.sh [folder]: everything a fresh machine needs to build, test and publish Miles From Home. Run it from anywhere; the repos must be allowed for this session (add_repo) first.
set -e; H=${1:-/home/claude}; mkdir -p $H && cd $H
for r in BornToLive AppalachianTrail PCT CDT FloridaTrail; do [ -d $r ] || git clone -q --depth 20 https://github.com/tonyispht/$r.git; done
mkdir -p t serve2 dev wtest; cp -n BornToLive/trails/tests/* t/ 2>/dev/null || true; [ $H = /home/claude ] || sed -i "s#/home/claude#$H#g" t/*.py t/*.sh t/*.mjs; chmod +x t/*.sh
for r in BornToLive AppalachianTrail PCT CDT FloridaTrail; do ln -sfn $H/$r serve2/$r; done
[ -d node_modules/three ] || { [ -f package.json ] || echo '{"private":true}' > package.json; npm i --silent --no-audit --no-fund three@0.180.0 esbuild@0.28.2; }
cp BornToLive/trails/tests/eslint.config.mjs wtest/; cd wtest; [ -d node_modules/eslint ] || { [ -f package.json ] || echo '{"private":true}' > package.json; npm i --silent --no-audit --no-fund eslint@9 globals@17; }; cd ..
[ -d dev/BornToLive ] || { mkdir dev/BornToLive; (cd BornToLive && tar cf - --exclude .git --exclude miles --exclude preview .) | tar xf - -C dev/BornToLive; }
python3 -c "import playwright" 2>/dev/null || pip install -q --break-system-packages playwright; [ -x /usr/bin/google-chrome ] || echo "No Chrome here: tests that open the game cannot run"
echo "ready: cd $H/t, then ./mk.sh at (dev build), ./names.sh, python3 pub.py <file.json> build, python3 final.py, python3 pub.py <file.json> push"
