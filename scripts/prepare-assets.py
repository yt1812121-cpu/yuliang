"""Fetch pinned public dependencies for deployment; no user data is accessed."""
from pathlib import Path
import concurrent.futures, hashlib, json, urllib.request
root=Path(__file__).resolve().parents[1]
def prepare(item):
    destination=root/'dist'/item['path']
    if destination.exists() and hashlib.sha256(destination.read_bytes()).hexdigest()==item['sha256']:return
    request=urllib.request.Request(item['url'],headers={'User-Agent':'Yuliang-Pages-Build'})
    with urllib.request.urlopen(request,timeout=90) as response: content=response.read()
    if hashlib.sha256(content).hexdigest()!=item['sha256']:raise ValueError('Dependency checksum mismatch: '+item['path'])
    destination.parent.mkdir(parents=True,exist_ok=True)
    destination.write_bytes(content)
items=json.loads((root/'scripts/dependencies.json').read_text())
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(prepare,items))
print('Verified deployment dependencies')
