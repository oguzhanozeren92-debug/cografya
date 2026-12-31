#!/usr/bin/env python3
"""Import the photos listed in panoramas/owner-review-2026-12-31.json from Wikimedia Commons.

Single connection, slow pace, honours Retry-After. Re-running skips finished items.
An item only becomes playable once all of its files are stored in the repository.
"""
import hashlib, io, json, re, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[2]
JOB = json.loads((ROOT/'panoramas/owner-review-2026-12-31.json').read_text(encoding='utf8'))
CATALOG = ROOT/'public/drone-gallery/catalog-v2.json'
READY = ROOT/'server/street/photo-ready.mjs'
AGENT = 'GlobrivaPhotoArchive/1.0 (https://github.com/oguzhanozeren92-debug/cografya) python-urllib'

def download(name, width=None):
    name = name.replace(' ', '_')
    digest = hashlib.md5(name.encode()).hexdigest()
    quoted = urllib.parse.quote(name)
    base = 'https://upload.wikimedia.org/wikipedia/commons/'
    path = f'{digest[0]}/{digest[:2]}/{quoted}'
    url = f'{base}thumb/{path}/{width}px-{quoted}' if width else base + path
    for _ in range(4):
        time.sleep(5)
        try:
            request = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept-Encoding': 'gzip,deflate'})
            with urllib.request.urlopen(request, timeout=120) as response:
                return Image.open(io.BytesIO(response.read()))
        except urllib.error.HTTPError as error:
            if error.code == 400 and width:
                return download(name)  # original is smaller than the requested width
            if error.code != 429:
                raise
            time.sleep(min(600, int(error.headers.get('Retry-After') or 30)) + 5)
    raise RuntimeError('Rate limited: ' + name)

def face(pixels, yaw, size=900):
    height, width = pixels.shape[:2]
    t = (np.arange(size) + .5) / size * 2 - 1
    x, y = np.meshgrid(t, t)
    lon = np.arctan(x) + yaw
    lat = np.arctan2(-y, np.sqrt(1 + x * x))
    u = (lon / (2 * np.pi) + .5) % 1 * width - .5
    v = np.clip((.5 - lat / np.pi) * height - .5, 0, height - 1.001)
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = (u - u0)[..., None], (v - v0)[..., None]
    at = lambda i, j: pixels[np.clip(j, 0, height - 1), i % width].astype(np.float32)
    top = at(u0, v0) * (1 - a) + at(u0 + 1, v0) * a
    bottom = at(u0, v0 + 1) * (1 - a) + at(u0 + 1, v0 + 1) * a
    return Image.fromarray((top * (1 - b) + bottom * b).clip(0, 255).astype('uint8'))

def store_album_photo(album, index, name):
    folder = ROOT/'public/drone-gallery/photos'/album
    folder.mkdir(parents=True, exist_ok=True)
    image = ImageOps.exif_transpose(download(name, 1280)).convert('RGB')
    image.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
    for old in folder.glob(f'{index}.*'):
        old.unlink()
    image.save(folder/f'{index}.webp', 'WEBP', quality=78, method=6)

errors = []
text = READY.read_text(encoding='utf8')
match = re.search(r'(\[[\s\S]*?\]);', text)
ready = set(json.loads(match.group(1)))
for item in JOB['panoramas']:
    folder = ROOT/'public/street-photos'/item['id']
    try:
        if not all((folder/f'{f}.jpg').is_file() for f in 'frbl'):
            image = download(item['file']).convert('RGB')
            if abs(image.width / image.height - 2) > .03:
                raise ValueError('not a full 2:1 panorama')
            if image.width > 6000:
                image = image.resize((6000, 3000), Image.Resampling.LANCZOS)
            pixels = np.asarray(image)
            folder.mkdir(parents=True, exist_ok=True)
            for turn, name in enumerate('frbl'):
                yaw = ((item['front'] + .25 * turn) % 1 - .5) * 2 * np.pi
                face(pixels, yaw).save(folder/f'{name}.jpg', 'JPEG', quality=80, optimize=True, progressive=True)
        ready.add(item['id'])
        print('PANORAMA OK', item['file'], flush=True)
    except Exception as error:
        errors.append(f"{item['file']}: {error}")
READY.write_text(text[:match.start(1)] + json.dumps(sorted(ready), indent=2) + text[match.end(1):], encoding='utf8')

raw = CATALOG.read_text(encoding='utf8')
catalog = json.loads(raw)
albums = {row['id']: row for row in catalog['collections']}
note = 'Original Commons photo resized and converted to WebP for the game.'
for item in JOB['album_photos']:
    images = albums[item['album']]['images']
    try:
        if images[item['index'] - 1]['source'] != item['entry']['source']:
            store_album_photo(item['album'], item['index'], item['file'])
            images[item['index'] - 1] = {**item['entry'], 'derivativeNote': note}
        print('PHOTO OK', item['album'], item['index'], flush=True)
    except Exception as error:
        errors.append(f"{item['album']}/{item['index']}: {error}")
for album in JOB['complete_albums']:
    row = albums[album]
    try:
        for index, photo in enumerate(row['images'], 1):
            if not (ROOT/'public/drone-gallery/photos'/album/f'{index}.webp').is_file():
                store_album_photo(album, index, urllib.parse.unquote(photo['source'].split('File:')[1]))
            photo['format'] = 'webp'
            photo['derivativeNote'] = note
        print('ALBUM FILES OK', album, flush=True)
    except Exception as error:
        errors.append(f'{album}: {error}')
CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print('ERRORS', json.dumps(errors, ensure_ascii=False, indent=1))
