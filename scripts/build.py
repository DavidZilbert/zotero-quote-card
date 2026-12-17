from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import argparse
import json

root = Path(__file__).resolve().parents[1]
plugin = root / 'plugin'
files = ('bootstrap.js', 'content/card.js', 'content/preview.xhtml',
         'content/preview.css', 'content/editor.js', 'content/preview.js', 'content/icons/Z-Card.svg',
         'content/stash-preview.xhtml', 'content/stash-preview.css', 'content/stash-preview.js',
         'locale/en-US/zcard.ftl', 'locale/zh-CN/zcard.ftl') + tuple(
    f'content/fonts/{family}{suffix}'
    for family in ('Fraunces', 'Newsreader', 'Manrope')
    for suffix in ('.woff2', '-OFL.txt')
)
parser = argparse.ArgumentParser()
parser.add_argument('--icons', type=Path, default=root / 'artwork' / 'icon')
parser.add_argument('--version')
parser.add_argument('--output', type=Path, default=root / 'dist' / 'zotero-quote-card.xpi')
args = parser.parse_args()
manifest = json.loads((plugin / 'manifest.json').read_text(encoding='utf-8'))
assert manifest['applications']['zotero']['id']
if args.version:
    manifest['version'] = args.version
icons = {}
if args.icons:
    for size in (16, 32, 48, 64, 96, 128):
        name = f'icon-{size}.png'
        source = args.icons / name
        if not source.is_file():
            parser.error(f'Missing icon: {source}')
        icons[f'icons/{name}'] = source
    manifest['icons'] = {str(size): f'icons/icon-{size}.png' for size in (16, 32, 48, 64, 96, 128)}

output = args.output.resolve()
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, 'w', compression=ZIP_DEFLATED) as archive:
    archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    archive.write(root / 'LICENSE', 'LICENSE')
    for filename in files:
        archive.write(plugin / filename, filename)
    for filename, source in icons.items():
        archive.write(source, filename)
with ZipFile(output) as archive:
    assert archive.testzip() is None and set(archive.namelist()) == {'manifest.json', 'LICENSE', *files, *icons}
print(output.relative_to(root) if output.is_relative_to(root) else output)
