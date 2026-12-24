#!/usr/bin/env python3
"""Validate Football 99 expansion datasets without changing project data."""
import json, pathlib, re, sys
ROOT=pathlib.Path(__file__).resolve().parent
errors=[]
def load(p):
 try:return json.loads(p.read_text(encoding='utf-8'))
 except Exception as e:errors.append(f'{p.relative_to(ROOT)}: invalid JSON: {e}');return None
for fn in ['transfers.json','history.json','videos.json','insights.json']:
 d=load(ROOT/'data'/fn)
 if not isinstance(d,dict):errors.append(f'data/{fn}: root must be object');continue
 if fn=='transfers.json':
  for i,x in enumerate(d.get('transfers',[])):
   if x.get('status') not in ('official','rumor'):errors.append(f'transfers[{i}]: status invalid')
   if not x.get('player') and not x.get('playerFa'):errors.append(f'transfers[{i}]: player missing')
   if not str(x.get('sourceUrl','')).startswith(('http://','https://')):errors.append(f'transfers[{i}]: sourceUrl missing')
 if fn=='history.json':
  for k in ('seasons','records'):
   if not isinstance(d.get(k,[]),list):errors.append(f'history.{k}: must be array')
   else:
    for i,x in enumerate(d[k]):
     if not x.get('title') and not x.get('name'):errors.append(f'history.{k}[{i}]: title missing')
     if not str(x.get('sourceUrl','')).startswith(('http://','https://')):errors.append(f'history.{k}[{i}]: sourceUrl missing')
 if fn=='videos.json':
  for i,x in enumerate(d.get('videos',[])):
   if not x.get('title') or not str(x.get('url','')).startswith(('http://','https://')) or not x.get('source'):errors.append(f'videos[{i}]: title/url/source required')
 if fn=='insights.json':
  for i,x in enumerate(d.get('editorialNotes',[])):
   if not x.get('title') or not x.get('body') or not str(x.get('sourceUrl','')).startswith(('http://','https://')):errors.append(f'insights.editorialNotes[{i}]: title/body/sourceUrl required')
# Verify that referenced script and stylesheet exist.
html=(ROOT/'index.html').read_text(encoding='utf-8')
for asset in ('football99-expansion.js','football99-expansion.css'):
 if asset not in html:errors.append(f'index.html does not reference {asset}')
 if not (ROOT/asset).is_file():errors.append(f'{asset} missing')
if errors:
 print('\n'.join('ERROR: '+x for x in errors));sys.exit(1)
print('Football 99 expansion validation: PASS')
print('Transfer/history/video/editorial datasets: valid JSON and schema checks passed')
