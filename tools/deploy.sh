#!/bin/bash
# GitHub Pages 배포: 빌드(.env.local의 VITE_ 값이 들어감) → gh-pages 가지에 덮어쓰기
# 실행: bash tools/deploy.sh   → https://skyang9838-hue.github.io/afterschool-cafe/
set -e
cd "$(dirname "$0")/.."
npx vite build
T=$(mktemp -d); cp -r dist/. "$T"; touch "$T/.nojekyll"
cd "$T" && git init -q -b gh-pages && git add -A && git commit -q -m "배포 $(date '+%m/%d %H:%M')"
git push -q -f https://github.com/skyang9838-hue/afterschool-cafe.git gh-pages
echo "올림. 1~2분 뒤 반영"
