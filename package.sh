#!/bin/zsh
# Builds dist/stenna (load this folder in Chrome) and dist/stenna-<version>.zip (to send). Only the default model ships.
set -e; cd "${0:A:h}"; node build.mjs; V=$(node -p "require('./ext/manifest.json').version")
mkdir -p dist/stenna; rsync -a --delete --exclude 'models/whisper-*' ext/ dist/stenna/
(cd dist && zip -qr -FS stenna-$V.zip stenna); du -sh dist/stenna dist/stenna-$V.zip
