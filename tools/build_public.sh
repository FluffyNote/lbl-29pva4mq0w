#!/usr/bin/env sh
# Builds public/: the whole app as a folder you can host anywhere (Netlify Drop, GitHub Pages, any web host).
# It is the installable version (works offline after the first visit). Run from anywhere.
set -eu
cd "$(dirname "$0")/.."
rm -rf public && mkdir -p public/data
cp index.html style.css app.js roster.js ability_models.js passive_models.js sequence_conditions.js role_quests.js inventory.js item_passives.js engine.js \
   offense_models.js tradeoff_models.js reliability_models.js response_models.js tour.js review.js item_fit.js draft.js smart_search.js search.js sw.js manifest.webmanifest \
   icon.svg icon-192.png icon-512.png public/
cp data/champion_stats.js data/items_catalog.js data/items.js data/ability_review.js data/patch_notes.js data/champion_profiles.js data/ability_cooldowns.js data/ability_cc.js data/ability_heals.js data/champion_draft.js data/meta_builds.js data/runes_catalog.js data/meta_prev.js data/champion_keys.js data/live_config.js public/data/
cp -r assets public/assets
cp robots.txt public/robots.txt
touch public/.nojekyll
# Stamp every script and style link with a version made from the files' contents, so a browser
# can never mix files from an older version with a newer page.
VER=$(cat index.html style.css *.js data/*.js | cksum | cut -d' ' -f1)
sed -i -E "s#(src=\"[^\":]+\.js)\"#\1?v=$VER\"#g; s#(href=\"style\.css)\"#\1?v=$VER\"#g" public/index.html
echo "Built public/ ($(du -sh public | cut -f1)). Upload this folder to your host."
