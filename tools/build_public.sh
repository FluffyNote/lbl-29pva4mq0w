#!/usr/bin/env sh
# Builds public/: the whole app as a folder you can host anywhere (Netlify Drop, GitHub Pages, any web host).
# It is the installable version (works offline after the first visit). Run from anywhere.
set -eu
cd "$(dirname "$0")/.."
rm -rf public && mkdir -p public/data
cp index.html style.css app.js roster.js ability_models.js passive_models.js sequence_conditions.js role_quests.js inventory.js item_passives.js engine.js \
   offense_models.js tradeoff_models.js reliability_models.js response_models.js sw.js manifest.webmanifest \
   icon.svg icon-192.png icon-512.png public/
cp data/champion_stats.js data/items_catalog.js data/items.js data/ability_review.js data/patch_notes.js public/data/
cp -r assets public/assets
cp robots.txt public/robots.txt
touch public/.nojekyll
echo "Built public/ ($(du -sh public | cut -f1)). Upload this folder to your host."
