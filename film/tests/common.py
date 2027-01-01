# Shared by the film studio tests. Serve a folder with BornToLive and the trail repos under their real names at port 8132 (trails/tests/srv2.py).
from playwright.sync_api import sync_playwright
import json, sys, time, os
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required']
R = 'http://127.0.0.1:8132/'; MI = 1609.344
T = '/home/claude/BornToLive/trails/tests/'      # looks.json and bases.json: a fresh save of each earlier game (change the path)
LOOKS = dict(json.load(open(T + 'looks.json'))); BASE = json.load(open(T + 'bases.json'))
T0 = time.time()
def say(*a): print(round(time.time() - T0), *a, flush=True)
# nothing leaves this machine: no visit, stat, room or donor call reaches the real servers
def ok(r):
    u = r.request.url
    return r.continue_() if ('127.0.0.1' in u or u.startswith(('data:', 'blob:'))) else r.abort()
def hike(i='at', **k):
    v = json.loads(BASE[i]); v['S'].update({'name': 'Hypno', 'mode': 'peaceful', 'cid': 'cid-film', **k}); return v
DONOR = json.dumps({'k': 'f' * 48, 'b': 1, 't': 4102444800000})   # a made-up key, good only on this machine
