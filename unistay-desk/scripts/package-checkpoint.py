#!/usr/bin/env python3
"""Create an exclusive, source-only cumulative archive without credentials."""
from pathlib import Path
import hashlib
import re
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
phase = sys.argv[1]
if phase not in {'3', '4', '5', '6', 'Final', 'Demo-Ready', 'Demo-Ready-20261128', 'Verified'}:
    raise SystemExit('Use a phase number 3–6, Final, Demo-Ready or Verified')
name = f'UniStay-Desk-{phase}.zip' if phase in {'Final', 'Demo-Ready', 'Demo-Ready-20261128', 'Verified'} else f'UniStay-Desk-Phase-{phase}.zip'
output = root.parent / name
root_files = {'AGENTS.md', 'package.json', 'package-lock.json', 'README.md', 'SECURITY.md', 'DEPLOYMENT.md',
              'next.config.ts', 'next-env.d.ts', 'postcss.config.mjs', 'tsconfig.json', '.env.example', '.gitignore'}
files = [p for p in root.iterdir() if p.name in root_files]
for folder in ['src', 'docs', 'scripts', 'tests', 'supabase', 'public']:
    for path in (root / folder).rglob('*'):
        if not path.is_file() or path.is_symlink():
            continue
        if any(part in {'.temp', '.branches', '__pycache__', 'node_modules', '.git'} for part in path.relative_to(root).parts):
            continue
        if path.name.startswith('.env') or path.suffix in {'.pyc', '.dump', '.zip'}:
            continue
        files.append(path)
for path in files:
    if path.suffix in {'.png', '.jpg', '.webp', '.woff2', '.ttf'}:
        continue
    text = path.read_text()
    if re.search(r'\b(?:sb_secret_|sk_live_)[A-Za-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----', text):
        raise SystemExit('Potential credential in ' + str(path.relative_to(root)))
with zipfile.ZipFile(output, 'x', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for path in sorted(files):
        archive.write(path, 'unistay-desk/' + str(path.relative_to(root)))
with zipfile.ZipFile(output) as archive:
    assert archive.testzip() is None
print(f'{output}: {len(files)} files, {output.stat().st_size} bytes')
print('SHA256: ' + hashlib.sha256(output.read_bytes()).hexdigest())
