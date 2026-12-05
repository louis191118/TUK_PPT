"""녹화 프레임(record.mjs) → PPTX 조각(media/<NN-slug>/: PNG·MP4 + manifest.json).

구간(enter, s1, s2 …)마다
  - 바뀐 픽셀이 없으면: 아무것도 안 만든다
  - 한 번의 교차 페이드로 설명되면(모든 프레임 = 처음 + a·(끝-처음)): 바뀐 픽셀만 담은 투명 PNG + 페이드(지연·길이)
  - 그 밖(막대가 자라고 숫자가 세고 3D가 움직임): 바뀐 영역 사각형 MP4(H.264) + 끝 상태 투명 PNG(영상이 끝나면 덮음)
반복 장(--loop): 3D 칸은 따로 녹화한 반복 영상(loop.mp4)이 맨 아래에서 돌고, 나머지(글자 등)는 투명 배경으로 녹화된 층을 쓴다.

python3 analyze.py <rec_dir> <out_dir> [--only slug,…]
"""
import json, os, re, subprocess, sys, glob, shutil
import numpy as np
import scipy.ndimage as ndi
from PIL import Image

REC, OUT = sys.argv[1], sys.argv[2]
ONLY = None
if '--only' in sys.argv:
    ONLY = sys.argv[sys.argv.index('--only') + 1].split(',')
FFMPEG = shutil.which('ffmpeg')


def load(p, mode):
    return np.asarray(Image.open(p).convert(mode))


def cmp(a):
    """비교용: RGB는 그대로, RGBA는 미리 곱한 색 + 알파 (투명 위 페이드가 선형이 되게)"""
    a = a.astype(np.int16)
    if a.shape[2] == 3:
        return a
    al = a[..., 3:4]
    return np.concatenate([(a[..., :3] * al + 127) // 255, al], 2)


def bbox(mask, pad=0, even=False, W=1920, H=1080):
    ys, xs = np.nonzero(mask)
    x0, y0, x1, y1 = xs.min() - pad, ys.min() - pad, xs.max() + 1 + pad, ys.max() + 1 + pad
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    if even:
        if (x1 - x0) % 2: x1 = x1 + 1 if x1 < W else x1; x0 = x0 - 1 if (x1 - x0) % 2 else x0
        if (y1 - y0) % 2: y1 = y1 + 1 if y1 < H else y1; y0 = y0 - 1 if (y1 - y0) % 2 else y0
    return int(x0), int(y0), int(x1), int(y1)


def save_overlay(last, mask, path, mode):
    """mask 자리만 last 색(불투명), 나머지 투명. 사각형으로 잘라 저장하고 위치를 돌려준다"""
    x0, y0, x1, y1 = bbox(mask)
    if mode == 'RGB':
        rgba = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
        rgba[..., :3] = last[y0:y1, x0:x1]
        rgba[..., 3] = np.where(mask[y0:y1, x0:x1], 255, 0)
    else:  # RGBA 층: 바뀐 자리의 끝 상태를 그대로(알파 포함)
        rgba = last[y0:y1, x0:x1].copy()
        rgba[..., 3] = np.where(mask[y0:y1, x0:x1], rgba[..., 3], 0)
    Image.fromarray(rgba).save(path, optimize=True)
    return dict(x=x0, y=y0, w=x1 - x0, h=y1 - y0)


def encode(frames, box, path, fps):
    """프레임 목록 → 그 사각형만 잘라 H.264. 프레임 수 = 영상 프레임 수(늘리거나 빼지 않음)"""
    x0, y0, x1, y1 = box
    tmp = path + '.d'
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    for i, p in enumerate(frames):
        os.symlink(os.path.abspath(p), os.path.join(tmp, f'{i:05d}.png'))
    subprocess.run([FFMPEG, '-loglevel', 'error', '-y', '-framerate', str(fps), '-i', os.path.join(tmp, '%05d.png'),
                    '-vf', f'crop={x1 - x0}:{y1 - y0}:{x0}:{y0},format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14',
                    '-profile:v', 'high', '-level', '4.1', '-movflags', '+faststart', '-an', path], check=True)
    shutil.rmtree(tmp)


def analyze_seg(seg_dir, name, out, mode, first_override=None):
    """구간 하나 → 덩어리(바뀐 픽셀의 연결 영역)마다 페이드 또는 영상. (items, 끝 프레임) 또는 None"""
    meta = json.load(open(os.path.join(seg_dir, 'meta.json')))
    fps = meta['fps']
    frames = sorted(glob.glob(os.path.join(seg_dir, 'f*.png')))
    first_raw = load(frames[0], mode) if first_override is None else first_override
    last_raw = load(frames[-1], mode)
    first, last = cmp(first_raw), cmp(last_raw)
    D = (last - first).astype(np.float32)
    dmask = np.abs(D).max(2) > 0
    # 1차: 한 번이라도 바뀐 픽셀
    union = dmask.copy()
    for p in frames[1:-1]:
        union |= np.abs(cmp(load(p, mode)) - first).max(2) > 0
    if not union.any():
        return None
    # 덩어리: 가까운(16px) 변화끼리 묶는다
    lab, n = ndi.label(ndi.binary_dilation(union, iterations=16))
    lab = np.where(union, lab, 0)
    idx = np.nonzero(union)
    L = lab[idx]
    Du = D[idx]
    den = np.bincount(L, weights=(Du * Du).sum(1), minlength=n + 1)
    size = np.bincount(L, minlength=n + 1)
    fade = np.ones(n + 1, bool)       # 엄격: 한 번의 교차 페이드
    ntrans = np.zeros(n + 1)
    mn = first[idx].copy(); mx_ = first[idx].copy()
    t_first = np.full(n + 1, -1)
    t_last = np.full(n + 1, -1)
    prev = None
    # 2차: 덩어리마다 "한 번의 교차 페이드"인지, 언제 시작·끝나는지
    for i, p in enumerate(frames):
        F = cmp(load(p, mode))
        du = (F - first).astype(np.float32)[idx]
        ch = np.abs(du).max(1) > 0
        c = np.bincount(L, weights=ch, minlength=n + 1)
        t_first[(c > 0) & (t_first < 0)] = i
        if prev is not None:
            mv = np.abs(F[idx] - prev).max(1) > 0
            t_last[np.bincount(L, weights=mv, minlength=n + 1) > 0] = i
        prev = F[idx]
        mn = np.minimum(mn, prev); mx_ = np.maximum(mx_, prev)
        trans = ch & ~dmask[idx]                       # 끝에서는 원래대로인데 중간에 바뀜 = 움직임
        tc = np.bincount(L, weights=trans, minlength=n + 1)
        ntrans = np.maximum(ntrans, tc)
        fade[tc > 0] = False
        a = np.bincount(L, weights=(du * Du).sum(1), minlength=n + 1) / np.maximum(den, 1e-6)
        res = np.abs(du - a[L][:, None] * Du).max(1)
        bad = np.bincount(L, weights=res > 6, minlength=n + 1)
        mx = np.zeros(n + 1); np.maximum.at(mx, L, res)
        fade[(bad > np.maximum(2, size * 0.002)) | (mx > 40)] = False
    fade[den == 0] = False
    # 느슨: 색·투명도 전환(CSS)만 걸친 덩어리이고, 값이 처음~끝 사이에서만 움직이면(숫자 세기·이동 없음) 페이드로 본다
    COLORISH = {'opacity', 'color', 'fill', 'stroke', 'background-color', 'border-color', 'fill-opacity', 'stroke-opacity',
                'visibility', 'outline-color', 'font-weight', 'all'}
    H, W = first.shape[:2]
    cov = np.zeros((H, W), bool); mot = np.zeros((H, W), bool)
    for a in meta.get('anims', []):
        if not a.get('r'):
            continue
        x0, y0, x1, y1 = [int(round(v)) for v in a['r']]
        x0, y0, x1, y1 = max(0, x0 - 3), max(0, y0 - 3), min(W, x1 + 3), min(H, y1 + 3)
        if x1 <= x0 or y1 <= y0:
            continue
        props = set(a['props'])
        if props and props <= COLORISH and not a.get('inf'):
            cov[y0:y1, x0:x1] = True
        else:
            mot[y0:y1, x0:x1] = True
    lo = np.minimum(first[idx], last[idx]) - 10; hi = np.maximum(first[idx], last[idx]) + 10
    over = ((mn < lo) | (mx_ > hi)).any(1)
    novr = np.bincount(L, weights=over, minlength=n + 1)
    ncov = np.bincount(L, weights=cov[idx], minlength=n + 1)
    nmot = np.bincount(L, weights=mot[idx], minlength=n + 1)
    tol = np.maximum(2, size * 0.002)
    loose = (ncov >= size * 0.99) & (nmot == 0) & (novr <= tol) & (ntrans <= tol) & (den > 0)
    regions = {r: dict(fade=bool(fade[r] or loose[r]), mask=(lab == r)) for r in range(1, n + 1) if size[r]}
    # 아주 작은 덩어리(점·눈금, 끝 상태가 있는 것)는 페이드로 충분하다
    for r, R in regions.items():
        if not R['fade'] and (R['mask'] & dmask).any():
            x0, y0, x1, y1 = bbox(R['mask'])
            if (x1 - x0) * (y1 - y0) < 4000:
                R['fade'] = True
    # 영상이 셋 이상이면 하나로 합친다(PowerPoint에서 영상 개체가 많으면 시작이 끊긴다)
    vids = [r for r, R in regions.items() if not R['fade']]
    if len(vids) > 2:
        keep = vids[0]
        for q in vids[1:]:
            regions[keep]['mask'] |= regions[q]['mask']
            t_first[keep] = min(t_first[keep], t_first[q]); t_last[keep] = max(t_last[keep], t_last[q])
            del regions[q]
    # 영상 사각형이 다른 덩어리에 걸치면 합친다(영상 마지막 프레임이 남아 다른 페이드를 가리지 않게)
    changed = True
    while changed:
        changed = False
        for r, R in list(regions.items()):
            if R['fade'] or r not in regions:
                continue
            x0, y0, x1, y1 = bbox(R['mask'], pad=2, even=True)
            for q, Q in list(regions.items()):
                if q == r or q not in regions:
                    continue
                if Q['mask'][y0:y1, x0:x1].any():
                    R['mask'] |= Q['mask']
                    t_first[r] = min(t_first[r], t_first[q]); t_last[r] = max(t_last[r], t_last[q])
                    del regions[q]
                    changed = True
    items = []
    k = 0
    for r, R in sorted(regions.items(), key=lambda kv: (t_first[kv[0]], kv[0])):
        k += 1
        tag = f'{name}-{k}'
        dm = R['mask'] & dmask
        t0, t1 = max(0, int(t_first[r]) - 1), max(int(t_last[r]), int(t_first[r]))
        if R['fade']:
            it = dict(kind='fade', file=f'{tag}.png', delay=round(t0 / fps, 3), dur=round(max(1, t1 - t0) / fps, 3),
                      **save_overlay(last_raw, dm, os.path.join(out, f'{tag}.png'), mode))
        else:
            if mode == 'RGBA':
                raise SystemExit(f'{seg_dir}: 반복 장 위의 움직임은 영상으로 덮을 수 없다 — 따로 처리 필요')
            box = bbox(R['mask'], pad=2, even=True)
            fr = frames[t0:t1 + 1]
            encode(fr, box, os.path.join(out, f'{tag}.mp4'), fps)
            Image.fromarray(load(fr[0], mode)[box[1]:box[3], box[0]:box[2]]).save(os.path.join(out, f'{tag}-poster.png'))
            it = dict(kind='video', file=f'{tag}.mp4', poster=f'{tag}-poster.png', delay=round(t0 / fps, 3), dur=round(len(fr) / fps, 3),
                      x=box[0], y=box[1], w=box[2] - box[0], h=box[3] - box[1])
            if dm.any():
                it['end'] = dict(file=f'{tag}-end.png', **save_overlay(last_raw, dm, os.path.join(out, f'{tag}-end.png'), mode))
        items.append(it)
    return items, last_raw


def main():
    os.makedirs(OUT, exist_ok=True)
    # NN-slug = 장, x-<이름>-<k> = 장 안에서 여는 팝업 쪽(record.mjs의 pages)
    for sd in sorted(glob.glob(os.path.join(REC, '[0-9][0-9]-*')) + glob.glob(os.path.join(REC, 'x-*'))):
        if not os.path.isdir(sd):
            continue
        bn = os.path.basename(sd)
        slug = bn[3:] if bn[:2].isdigit() else bn[2:].rsplit('-', 1)[0]
        if ONLY and slug not in ONLY:
            continue
        out = os.path.join(OUT, os.path.basename(sd))
        shutil.rmtree(out, ignore_errors=True)
        os.makedirs(out)
        loop = os.path.exists(os.path.join(sd, 'loop', 'meta.json'))
        mode = 'RGBA' if loop else 'RGB'
        man = dict(slug=slug, segs=[])
        f0 = sorted(glob.glob(os.path.join(sd, 'enter', 'f*.png')))[0]
        base = load(f0, mode)
        Image.fromarray(base).save(os.path.join(out, 'base.png'), optimize=True)
        man['base'] = 'base.png'
        if loop:
            lm = json.load(open(os.path.join(sd, 'loop', 'meta.json')))
            man['loop'] = make_loop(os.path.join(sd, 'loop'), out, lm)
        cur = base
        segs = ['enter'] + sorted([os.path.basename(p) for p in glob.glob(os.path.join(sd, 's[0-9]*'))], key=lambda s: int(s[1:]))
        for name in segs:
            r = analyze_seg(os.path.join(sd, name), name, out, mode, first_override=cur if name != 'enter' else None)
            if r is None:
                man['segs'].append(dict(seg=name, kind='none'))
                continue
            items, last = r
            cur = last
            man['segs'].append(dict(seg=name, items=items))
            for it in items:
                print(slug, name, it['kind'], {k: it[k] for k in ('x', 'y', 'w', 'h', 'dur', 'delay') if k in it})
            if name == 'enter' and os.path.exists(os.path.join(sd, 'pulse', 'meta.json')):
                man['segs'].append(make_pulse(os.path.join(sd, 'pulse'), out))
        # 정적 보기(편집 화면·PDF·인쇄)용 완성 화면: 영상 포스터가 쌓여 생기는 잔상을 덮는다. 슬라이드쇼에서는 마지막 단계가 끝날 때 나타난다(같은 화면이라 티 없음)
        if not loop and any(it['kind'] == 'video' for g in man['segs'] for it in g.get('items', [])):
            Image.fromarray(cur).save(os.path.join(out, 'final.png'), optimize=True)
            man['final'] = 'final.png'
        json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)


def make_pulse(pd, out):
    """0단계에서 끝없이 반복하는 작은 움직임: 지연 뒤 한 주기만 잘라 반복 영상으로"""
    lm = json.load(open(os.path.join(pd, 'meta.json')))
    fps = lm['fps']
    frames = sorted(glob.glob(os.path.join(pd, 'f*.png')))
    a, b = int(round(lm['delay'] * fps)), int(round((lm['delay'] + lm['period']) * fps))
    first = load(frames[0], 'RGB').astype(np.int16)
    union = np.zeros(first.shape[:2], bool)
    for p in frames[a:b]:
        union |= np.abs(load(p, 'RGB').astype(np.int16) - first).max(2) > 0
    box = bbox(union, pad=2, even=True)
    encode(frames[a:b], box, os.path.join(out, 'pulse.mp4'), fps)
    Image.fromarray(load(frames[a], 'RGB')[box[1]:box[3], box[0]:box[2]]).save(os.path.join(out, 'pulse-poster.png'))
    print('pulse', box)
    return dict(seg='pulse', kind='loopclip', file='pulse.mp4', poster='pulse-poster.png', dur=round((b - a) / fps, 3),
                x=box[0], y=box[1], w=box[2] - box[0], h=box[3] - box[1])


def make_loop(ld, out, lm):
    """반복 영상: 앞 fade 초를 끝과 교차해 이음매 없이. 칸(box)만 잘라 MP4"""
    fps = lm['fps']
    frames = sorted(glob.glob(os.path.join(ld, 'f*.png')))
    period = int(round(lm['period'] * fps))
    xf = int(round(lm.get('xfade', 1.5) * fps))
    f0 = load(frames[0], 'RGB').astype(np.int16)
    union = np.zeros(f0.shape[:2], bool)
    for p in frames[::3]:
        union |= np.abs(load(p, 'RGB').astype(np.int16) - f0).max(2) > 2
    box = bbox(union, pad=6, even=True)
    print('loop box', box)
    tmp = os.path.join(out, '_loop')
    os.makedirs(tmp, exist_ok=True)
    seq = []
    x0, y0, x1, y1 = box
    for i in range(period):
        A = load(frames[i], 'RGB').astype(np.float32)
        if i < xf:
            B = load(frames[i + period], 'RGB').astype(np.float32)  # 한 주기 뒤의 같은 위상
            k = i / xf
            A = B * (1 - k) + A * k
        p = os.path.join(tmp, f'l{i:04d}.png')
        Image.fromarray(np.clip(A + 0.5, 0, 255).astype(np.uint8)[y0:y1, x0:x1]).save(p)
        seq.append(p)
    # 잘라 둔 프레임을 그대로 인코딩
    encode(seq, (0, 0, x1 - x0, y1 - y0), os.path.join(out, 'loop.mp4'), fps)
    shutil.copy(seq[0], os.path.join(out, 'loop-poster.png'))
    shutil.rmtree(tmp)
    return dict(file='loop.mp4', poster='loop-poster.png', x=x0, y=y0, w=x1 - x0, h=y1 - y0, dur=round(period / fps, 3))


if __name__ == '__main__':
    main()
