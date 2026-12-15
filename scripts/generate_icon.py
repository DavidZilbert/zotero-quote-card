import argparse
import getpass
import io
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from PIL import Image

API_URL = 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image/v35-generation'
MODEL = 'hy-image-v3.5-preview'
SIZES = (16, 32, 48, 64, 96, 128)
ROOT = Path(__file__).resolve().parents[1]
PROMPT = (
    'Square desktop application icon for a reading quote-card plugin. '
    'A single bold, warm ivory open book with a large pair of quotation marks at its center, '
    'on a solid deep forest-green background. Flat, high-contrast editorial design with simple '
    'geometric shapes, generous margins and strong silhouette. Centered composition, crisp edges. '
    'The book and quotation marks stay recognizable at 16 pixels. No words, no letters, '
    'no fine details, no border, no mockup, no shadows.'
)


def generate(api_key):
    request = Request(
        API_URL,
        data=json.dumps({
            'model': MODEL,
            'messages': [{'role': 'user', 'content': [{'type': 'text', 'text': PROMPT}]}],
            'size': '1024x1024',
        }).encode(),
        headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urlopen(request, timeout=180) as response:
            result = json.load(response)
    except HTTPError as error:
        raise ValueError(f'TokenHub 生图失败：HTTP {error.code}') from None
    except URLError:
        raise ValueError('无法连接 TokenHub 生图接口。') from None

    choices = result.get('choices') or []
    delta = (choices[0].get('delta') or {}) if choices else {}
    url = (delta.get('image') or {}).get('url')
    if not isinstance(url, str) or not url:
        request_id = result.get('request_id') or (result.get('error') or {}).get('request_id') or '未知'
        raise ValueError(f'TokenHub 未返回图片。请求 ID：{request_id}')
    if urlsplit(url).scheme != 'https':
        raise ValueError('TokenHub 返回的图片地址不是 HTTPS。')
    try:
        with urlopen(url, timeout=45) as response:
            if urlsplit(response.geturl()).scheme != 'https':
                raise ValueError('图片下载未使用 HTTPS。')
            content = response.read(20 * 1024 * 1024 + 1)
    except (HTTPError, URLError):
        raise ValueError('生成完成，但下载图片失败。') from None
    if len(content) > 20 * 1024 * 1024:
        raise ValueError('生成的图片超过 20 MB。')
    return io.BytesIO(content)


def export_icons(source, output):
    with Image.open(source) as original:
        if original.size != (1024, 1024):
            raise ValueError(f'母图须为 1024×1024；实际是 {original.width}×{original.height}。')
        image = original.convert('RGBA')
    output.mkdir(parents=True, exist_ok=True)
    image.save(output / 'master.png')
    for size in SIZES:
        image.resize((size, size), Image.Resampling.LANCZOS).save(output / f'icon-{size}.png')


def main():
    parser = argparse.ArgumentParser(description='用 Hy-Image-3.5-Preview 生成 Zotero 书摘插件图标。')
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--image', type=Path, help='使用已下载的 1024×1024 母图。')
    source.add_argument('--prompt-key', action='store_true', help='在终端隐藏输入 TokenHub API Key。')
    parser.add_argument('--output', type=Path, default=ROOT / 'artwork' / 'icon', help='母图和各尺寸图标的输出目录。')
    args = parser.parse_args()
    try:
        if args.image:
            image = args.image
        else:
            key = (getpass.getpass('TokenHub API Key: ') if args.prompt_key else os.environ.get('TOKENHUB_API_KEY', '')).strip()
            if not key:
                parser.error('请设置 TOKENHUB_API_KEY，或在本机终端使用 --prompt-key。')
            image = generate(key)
        export_icons(image, args.output)
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')
    print(f'图标已保存到：{args.output.resolve()}')


if __name__ == '__main__':
    import sys

    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    main()
