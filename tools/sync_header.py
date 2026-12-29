"""Run python tools/sync_header.py after changing the header in index.html."""
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HEADER = re.compile(r'<header\b.*?</header>', re.S)
RESOURCES = '<link rel="stylesheet" href="site-header.css">\n<script src="site-header.js" defer></script>'
SECTIONS = {
    'home': ['index'],
    'company': ['why-kookyhon-laser'],
    'products': ['prisa', 'prisa-e', 'prisa-c', 'prisa-3d', 'prisa-uv', 'bpd', 'uv-stand',
                 'laser-marking-machine', 'fiber-laser-marking-machine',
                 'uv-laser-marking-machine', 'co2-laser-marking-machine'],
    'applications': ['3d-laser-marking', 'fly-laser-marking', 'case-vision-position-inspection',
                     'qr-datamatrix-laser-marking', 'case-automotive-dpm-grade-b',
                     'sic-laser-marking', 'laser-marking-automation', 'video-vision-inspection',
                     'video-fly-character', 'video-fly-data-matrix'],
    'cases': ['case-glass-laser-marking', 'case-plastic-cap-qr-laser-marking'],
    'marking_service': ['laser-marking-service'],
}
sections = {slug: key for key, slugs in SECTIONS.items() for slug in slugs}
source = HEADER.search((ROOT / 'index.html').read_text(encoding='utf8'))[0]
source = re.sub(r' aria-current="(?:page|true)"', '', source)
for loc in ET.parse(ROOT / 'sitemap.xml').iterfind('.//{*}loc'):
    path = ROOT / (loc.text.split('/')[-1] or 'index.html')
    section = sections[path.stem]
    html = path.read_bytes().decode('utf8')
    header = source.replace(f'data-section="{section}"', f'data-section="{section}" aria-current="true"')
    header = header.replace(f'href="{path.name}"', f'href="{path.name}" aria-current="page"')
    updated, count = HEADER.subn(lambda m: header.replace('\n', '\r\n') if '\r\n' in m[0] else header, html)
    assert count == 1, path
    if 'href="site-header.css"' not in updated:
        updated = updated.replace('</head>', RESOURCES + '\n</head>', 1)
    if html != updated:
        path.write_bytes(updated.encode())
