#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT_DIR="$ROOT_DIR/_site"
TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/portfolio-build.XXXXXX")"
trap 'rm -rf "$TEMP_DIR"' EXIT

cd "$ROOT_DIR"

read_config() {
    python3 -c 'import json, sys; print(json.load(open("data/site.json"))[sys.argv[1]])' "$1"
}

SITE_NAME="$(read_config name)"
SITE_URL="$(read_config site_url)"
SITE_DESC="$(read_config site_description)"
SITE_OG_IMAGE="$(read_config og_image)"
YEAR="$(date +%Y)"

fill_vars() {
    local root="$1"
    local page="${2:-}"
    awk -v root="$root" \
        -v page="$page" \
        -v site_name="$SITE_NAME" \
        -v site_url="$SITE_URL" \
        -v site_desc="$SITE_DESC" \
        -v site_og_image="$SITE_OG_IMAGE" \
        -v year="$YEAR" '
        {
            gsub(/\$ROOT\$/, root)
            gsub(/\$SITE_NAME\$/, site_name)
            gsub(/\$SITE_URL\$/, site_url)
            gsub(/\$SITE_DESC\$/, site_desc)
            gsub(/\$SITE_OG_IMAGE\$/, site_og_image)
            gsub(/\$YEAR\$/, year)
            gsub(/\$CUR_index\$/, page == "index" ? " aria-current=\"page\"" : "")
            gsub(/\$CUR_research\$/, page == "research" ? " aria-current=\"page\"" : "")
            gsub(/\$CUR_blog\$/, page == "blog" ? " aria-current=\"page\"" : "")
            gsub(/\$CUR_athletics\$/, page == "athletics" ? " aria-current=\"page\"" : "")
            print
        }
    '
}

inject_partials() {
    awk '
        function include(path) {
            while ((getline line < path) > 0) print line
            close(path)
        }
        /<!-- NAV -->/ { include("_partials/nav.html"); next }
        /<!-- FOOTER -->/ { include("_partials/footer.html"); next }
        /<!-- HEAD_COMMON -->/ { include("_partials/head_common.html"); next }
        { print }
    '
}

inject_fragment() {
    local marker="$1"
    local fragment="$2"
    local page="$3"
    awk -v marker="$marker" -v fragment="$fragment" '
        $0 ~ marker {
            while ((getline line < fragment) > 0) print line
            close(fragment)
            next
        }
        { print }
    ' "$page" > "$page.tmp"
    mv "$page.tmp" "$page"
}

render_page() {
    local template="$1"
    local output="$2"
    local root="${3:-}"
    local page="${4:-}"
    inject_partials < "$template" | fill_vars "$root" "$page" > "$OUTPUT_DIR/$output"
}

if [[ "$OUTPUT_DIR" != "$ROOT_DIR/_site" ]]; then
    printf 'Refusing to clean unexpected output directory: %s\n' "$OUTPUT_DIR" >&2
    exit 1
fi

rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR/assets/css" "$OUTPUT_DIR/assets/js" "$OUTPUT_DIR/assets/fonts" "$OUTPUT_DIR/assets/icons" "$OUTPUT_DIR/assets/images" "$OUTPUT_DIR/blog"

python3 scripts/render_projects.py \
    --input data/projects.json \
    --research data/research.json \
    --out "$TEMP_DIR/projects.html"
python3 scripts/render_news.py \
    --input data/news.json \
    --out "$TEMP_DIR/news.html"
python3 scripts/render_research.py \
    --input data/research.json \
    --out "$TEMP_DIR/research.html" \
    --home-out "$TEMP_DIR/research_home.html"
BLOG_SLUGS="$(python3 scripts/render_blog.py \
    --src blog \
    --template blog_post_template.html \
    --index-out "$TEMP_DIR/blog.html" \
    --home-out "$TEMP_DIR/writing_home.html" \
    --posts-out "$TEMP_DIR/posts" \
    --site-url "$SITE_URL")"

render_page index_template.html index.html "./" index
render_page research_template.html research.html "./" research
render_page lost-in-injection_template.html lost-in-injection.html "./" research
render_page athletics_template.html athletics.html "./" athletics
render_page blog_template.html writing.html "./" blog
for slug in $BLOG_SLUGS; do
    render_page "$TEMP_DIR/posts/$slug.html" "blog/$slug.html" "../" blog
done
render_page 404_template.html 404.html "/"

inject_fragment "<!-- PROJECTS_FEATURED -->" "$TEMP_DIR/projects.html" "$OUTPUT_DIR/index.html"
inject_fragment "<!-- NEWS_LIST -->" "$TEMP_DIR/news.html" "$OUTPUT_DIR/index.html"
inject_fragment "<!-- RESEARCH_HOME -->" "$TEMP_DIR/research_home.html" "$OUTPUT_DIR/index.html"
inject_fragment "<!-- WRITING_HOME -->" "$TEMP_DIR/writing_home.html" "$OUTPUT_DIR/index.html"
inject_fragment "<!-- RESEARCH_ALL -->" "$TEMP_DIR/research.html" "$OUTPUT_DIR/research.html"
inject_fragment "<!-- PROJECTS_FEATURED -->" "$TEMP_DIR/projects.html" "$OUTPUT_DIR/research.html"
inject_fragment "<!-- BLOG_LIST -->" "$TEMP_DIR/blog.html" "$OUTPUT_DIR/writing.html"

cp assets/css/style.css "$OUTPUT_DIR/assets/css/style.css"
cp -R assets/js/. "$OUTPUT_DIR/assets/js/"
cp -R assets/media "$OUTPUT_DIR/assets/media"
cp -R viz "$OUTPUT_DIR/viz"
cp -R assets/fonts/. "$OUTPUT_DIR/assets/fonts/"
cp -R assets/resume "$OUTPUT_DIR/assets/resume"
cp -R assets/icons/. "$OUTPUT_DIR/assets/icons/"
cp -R assets/images/. "$OUTPUT_DIR/assets/images/"
cp assets/og-home-v3.png "$OUTPUT_DIR/assets/og-home-v3.png"
cp favicon.svg "$OUTPUT_DIR/favicon.svg"
cp robots.txt "$OUTPUT_DIR/robots.txt"

cat > "$OUTPUT_DIR/sitemap.xml" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>$SITE_URL/</loc></url>
  <url><loc>$SITE_URL/research</loc></url>
  <url><loc>$SITE_URL/lost-in-injection</loc></url>
  <url><loc>$SITE_URL/writing</loc></url>
  <url><loc>$SITE_URL/athletics</loc></url>
$(for slug in $BLOG_SLUGS; do printf '  <url><loc>%s/blog/%s</loc></url>\n' "$SITE_URL" "$slug"; done)
</urlset>
EOF

# The Writing list moved from /blog.html to /writing; keep old links working.
cat > "$OUTPUT_DIR/blog.html" <<HTML
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Writing | $SITE_NAME</title><meta http-equiv="refresh" content="0; url=writing"><link rel="canonical" href="$SITE_URL/writing"></head>
<body><p>Writing has moved to <a href="writing">$SITE_URL/writing</a>.</p></body></html>
HTML

touch "$OUTPUT_DIR/.nojekyll"

for page in index.html research.html lost-in-injection.html athletics.html writing.html blog.html 404.html sitemap.xml; do
    cp "$OUTPUT_DIR/$page" "$ROOT_DIR/$page"
done
# Pages also serves the repo root, so keep post pages there too.
for slug in $BLOG_SLUGS; do
    cp "$OUTPUT_DIR/blog/$slug.html" "$ROOT_DIR/blog/$slug.html"
done

printf 'Built portfolio in %s\n' "$OUTPUT_DIR"
