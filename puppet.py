import sys, os, json
import numpy as np
from PIL import Image, ImageOps, ImageFilter
from rembg import remove, new_session

src, out, mode, neck_pct = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
OPTS = json.load(open(sys.argv[5], encoding='utf8')) if len(sys.argv) > 5 else {}
os.makedirs(out, exist_ok=True)
_im = ImageOps.exif_transpose(Image.open(src))
_has_alpha = 'A' in _im.getbands() or 'transparency' in _im.info
img = _im.convert('RGBA')
W0, H0 = img.size   # the picture's own size: headbop and background are both returned at this size and position
lim = 4096 if mode in ('headbop', 'background') else 2500   # only pictures bigger than 4K get shrunk while working
img.thumbnail((lim, lim))
_a = np.array(img.getchannel('A'))
SEG = None

def smart_cut(img):
    # Several cutout AIs vote on every pixel (the middle answer wins), so one model eating an arm or a sleeve gets outvoted.
    names = ['isnet-general-use'] + (['u2net_human_seg', 'bria-rmbg'] if OPTS.get('cut', 'best') == 'best' else [])
    rgb3 = img.convert('RGB'); masks = []
    for n_ in names:
        try:
            if len(names) > 1: print('Removing background (%s)' % n_, flush=True)
            masks.append(np.array(remove(rgb3, session=new_session(n_), only_mask=True)).astype('float32'))
        except Exception as e:
            print('Cutout model %s skipped: %s' % (n_, str(e)[:120]), flush=True)
    if not masks: sys.exit('No cutout model could run. Press the button again to reinstall the puppet AI.')
    m_ = np.median(np.stack(masks), 0) if len(masks) >= 3 else np.mean(np.stack(masks), 0)
    out_ = img.copy(); out_.putalpha(Image.fromarray(m_.clip(0, 255).astype('uint8')))
    return out_

def body_mask(rgb_):
    # Soft whole-body outline from the pose AI. Rough, but it never leaves holes in the neck or arms.
    try:
        import mediapipe as mp
        with mp.solutions.pose.Pose(static_image_mode=True, model_complexity=1, enable_segmentation=True) as ps_:
            r2_ = ps_.process(rgb_)
        return None if r2_.segmentation_mask is None else r2_.segmentation_mask.astype('float32')
    except Exception:
        return None

def fill_gaps(al, rgb_, seg):
    # Dark neck shadow, a sleeve in shade or the gap between ear and collar often gets cut out as background.
    # Close narrow notches in the outline, but only where the body outline agrees it is body.
    import cv2
    if seg is None: return al
    IH_, IW_ = al.shape; k_ = int(max(IH_, IW_) * .05) | 1
    solid = (al > 128).astype('uint8')
    pd_ = k_
    closed = cv2.morphologyEx(cv2.copyMakeBorder(solid, pd_, pd_, pd_, pd_, cv2.BORDER_REPLICATE), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_, k_)))[pd_:-pd_, pd_:-pd_]
    add = ((closed > 0) & (solid == 0) & (seg > .55)).astype('uint8')
    # never invent big areas: keep only small, narrow pieces
    n_, lb_, st_, _ = cv2.connectedComponentsWithStats(add, connectivity=8)
    for i_ in range(1, n_):
        if st_[i_, 4] > .02 * IH_ * IW_: add[lb_ == i_] = 0
    if not add.any(): return al
    soft = cv2.GaussianBlur(add.astype('float32'), (0, 0), 1.5) * 255
    print('Filled %d px of gaps in the cutout' % int(add.sum()), flush=True)
    return np.maximum(al, soft.astype('uint8'))

if _has_alpha and (_a < 250).mean() > .02 and (_a > 200).mean() > .02:
    print('Using the transparency already in your picture', flush=True)
    cut = img
else:
    _has_alpha = False   # an alpha channel with nothing cut out still needs the cutout and hand repair
    print('Removing background', flush=True)
    cut = smart_cut(img)
    SEG = None
    try:
        _rgb0 = np.array(img.convert('RGB')); SEG = body_mask(_rgb0); _al0 = fill_gaps(np.array(cut.getchannel('A')), _rgb0, SEG)
        cut.putalpha(Image.fromarray(_al0))
    except Exception as e:
        print('Skipped gap fill: %s' % e, flush=True)
# The background remover often eats fingers. Find each hand and cut it again, guided by its skeleton.
HANDS = []
try:
    import cv2, mediapipe as mp
    rgb_ = np.array(img.convert('RGB')); IH, IW = rgb_.shape[:2]
    al_ = np.array(cut.getchannel('A'))
    with mp.solutions.hands.Hands(static_image_mode=True, max_num_hands=4, min_detection_confidence=.3) as hd:
        found = [np.array([[q.x * IW, q.y * IH] for q in h_.landmark]) for h_ in (hd.process(rgb_).multi_hand_landmarks or [])]
        # small or blurry hands are often missed, so also zoom in on each wrist
        with mp.solutions.pose.Pose(static_image_mode=True, model_complexity=1) as ps_:
            r_ = ps_.process(rgb_)
        if r_.pose_landmarks:
            q = r_.pose_landmarks.landmark
            for kk in (0, 1):
                if q[15 + kk].visibility < .3: continue
                E_ = np.array([q[13 + kk].x * IW, q[13 + kk].y * IH]); W_ = np.array([q[15 + kk].x * IW, q[15 + kk].y * IH])
                if any(np.linalg.norm(f_[0] - W_) < IH * .08 for f_ in found): continue
                R_ = int(max(np.linalg.norm(W_ - E_), IH * .11)); c_ = (W_ + (W_ - E_) * .3).astype(int)
                x0, y0 = max(0, c_[0] - R_), max(0, c_[1] - R_)
                crop = np.ascontiguousarray(rgb_[y0:max(0, c_[1] + R_), x0:max(0, c_[0] + R_)])
                if crop.size == 0: continue
                for h_ in (hd.process(crop).multi_hand_landmarks or [])[:1]:
                    found.append(np.array([[x0 + p_.x * crop.shape[1], y0 + p_.y * crop.shape[0]] for p_ in h_.landmark]))
    near = cv2.dilate((al_ > 128).astype('uint8'), np.ones((25, 25), 'uint8'))
    lab_ = cv2.cvtColor(rgb_, cv2.COLOR_RGB2LAB).astype('float32')
    for h_ in found:
        P_ = h_.astype('int32')
        wx_, wy_ = np.clip(P_[0], 0, [IW - 1, IH - 1])
        if not near[wy_, wx_]: continue   # somebody else's hand
        HANDS.append(P_.astype('float32'))
        if _has_alpha: continue
        size = float(np.linalg.norm(P_[9] - P_[0])); th_ = max(3, int(size * .14))
        core = np.zeros((IH, IW), 'uint8')
        for c_ in (0, 5, 9, 13, 17):
            ch = [0, 1, 2, 3, 4] if c_ == 0 else [0] + list(range(c_, c_ + 4))
            cv2.polylines(core, [P_[ch]], False, 1, th_)
        cv2.fillConvexPoly(core, cv2.convexHull(P_[[0, 1, 5, 9, 13, 17]]), 1)
        area = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (th_ + 1 + th_ // 2,) * 2))
        gm = np.full((IH, IW), cv2.GC_BGD, 'uint8')
        gm[cv2.dilate(area, np.ones((2 * th_ + 1,) * 2, 'uint8')) > 0] = cv2.GC_PR_BGD
        gm[al_ > 235] = cv2.GC_PR_FGD
        zone_ = cv2.dilate(area, np.ones((4 * th_ + 1,) * 2, 'uint8')) > 0
        gm[area > 0] = cv2.GC_PR_FGD; gm[core > 0] = cv2.GC_FGD
        cv2.grabCut(cv2.cvtColor(rgb_, cv2.COLOR_RGB2BGR), gm, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
        got = ((gm == cv2.GC_FGD) | (gm == cv2.GC_PR_FGD)).astype('uint8')
        # Keep only new pixels that look like this hand's skin and not like what is behind it
        # (a skin-coloured wall or bush used to get glued to the fingers and bop along with the hand).
        ys_, xs_ = np.where(zone_); y0_, y1_, x0_, x1_ = ys_.min(), ys_.max() + 1, xs_.min(), xs_.max() + 1
        Lz = lab_[y0_:y1_, x0_:x1_]; cz = core[y0_:y1_, x0_:x1_] > 0; az = al_[y0_:y1_, x0_:x1_]
        sk = Lz[cz & (az > 128)]
        if len(sk) < 40: sk = Lz[cz]
        bk = Lz[zone_[y0_:y1_, x0_:x1_] & (area[y0_:y1_, x0_:x1_] == 0) & (az < 40)]
        dist_ = lambda S_: np.sqrt((((Lz - S_.mean(0)) / np.maximum(S_.std(0), [8, 4, 4])) ** 2).mean(-1))
        ds_ = dist_(sk); db_ = dist_(bk) if len(bk) > 40 else np.full(ds_.shape, 1e9)
        skin_ = np.zeros((IH, IW), bool); skin_[y0_:y1_, x0_:x1_] = (ds_ < 3.2) & (ds_ < db_)
        got = (got.astype(bool) & (skin_ | (al_ > 128) | (core > 0))).astype('uint8')
        got = cv2.morphologyEx(got, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) | core
        nc_, lb_ = cv2.connectedComponents(got, connectivity=8)   # drop loose blobs that don't touch the hand
        got = (np.isin(lb_, np.unique(lb_[core > 0])) & (lb_ > 0)).astype('uint8')
        new_ = (cv2.GaussianBlur(got.astype('float32'), (0, 0), 1.2) * 255).astype('uint8')
        al_ = np.where(zone_ & (al_ <= 235), new_, np.maximum(al_, new_ * zone_)).astype('uint8')   # never erase solid pixels
    if not _has_alpha:
        # Second look at each hand, zoomed in: blurry fingers against a similar colour are lost at full-frame size.
        spots_ = []   # (centre, size of the hand, area that may change)
        for h_ in HANDS:
            size_ = float(np.linalg.norm(h_[9] - h_[0])); k_ = 2 * max(3, int(.45 * size_)) + 1
            z_ = np.zeros((IH, IW), 'uint8'); cv2.fillConvexPoly(z_, cv2.convexHull(h_.astype('int32')), 1)
            z_ = cv2.dilate(z_, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_, k_)))
            spots_.append(((h_.min(0) + h_.max(0)) / 2, float(max(h_.max(0) - h_.min(0))), z_ > 0))
        if r_.pose_landmarks:   # hands the hand tracker missed: go by the body tracker's wrist
            q = r_.pose_landmarks.landmark
            for kk in (0, 1):
                if q[15 + kk].visibility < .3: continue
                pts_ = np.array([[q[n_ + kk].x * IW, q[n_ + kk].y * IH] for n_ in (15, 17, 19, 21)])
                W_ = pts_[0]; mid_ = pts_.mean(0)
                if not (0 <= W_[0] < IW and 0 <= W_[1] < IH) or not near[int(W_[1]), int(W_[0])]: continue
                z_ = np.zeros((IH, IW), 'uint8'); cv2.circle(z_, (int(mid_[0]), int(mid_[1])), int(.18 * IH), 1, -1)
                z_ = z_ > 0
                # the tracked points can cover only half a hand, so the wrist-based area replaces them
                for i_ in [i_ for i_, h_ in enumerate(HANDS) if np.linalg.norm(h_[0] - W_) < IH * .12]:
                    z_ = z_ | spots_[i_][2]; spots_[i_] = None
                spots_.append((mid_, .24 * IH, z_))
        spots_ = [x_ for x_ in spots_ if x_ is not None]
        if spots_:
            print('Refining %d hand(s)' % len(spots_), flush=True)
            ses_ = new_session('isnet-general-use')
        for mid_, ext_, zone_ in spots_:
            best_ = np.zeros((IH, IW), 'uint8'); top_ = -1e18
            # the result depends a lot on the framing, so try several and keep the crispest
            for wz_, tall_, dy_ in ((.95, 1.5, -.15), (.95, 1.5, 0), (1.1, 1.4, -.15), (.95, 1.0, -.3), (1.2, 1.0, 0), (1.2, 1.5, -.15)):
                hw2, hh2 = int(ext_ * wz_ / 2) + 8, int(ext_ * wz_ * tall_ / 2) + 8; cy_ = int(mid_[1] + dy_ * ext_)
                x0, y0 = max(0, int(mid_[0]) - hw2), max(0, cy_ - hh2); x1, y1 = min(IW, int(mid_[0]) + hw2), min(IH, cy_ + hh2)
                if x1 - x0 < 16 or y1 - y0 < 16: continue
                m_ = np.array(remove(img.crop((x0, y0, x1, y1)).convert('RGB'), session=ses_, only_mask=True))
                zc_ = zone_[y0:y1, x0:x1]
                score_ = int(((m_ > 215) & zc_).sum()) - 1.5 * int(((m_ > 40) & (m_ <= 215) & zc_).sum())
                if score_ > top_:
                    top_ = score_; best_ = al_.copy(); best_[y0:y1, x0:x1] = m_
            sharp_ = np.clip((best_.astype('float32') - 70) * 255 / 130, 0, 255).astype('uint8')   # drop faint smears
            new_ = np.where(zone_, np.maximum(al_, sharp_), al_).astype('uint8')
            new_[zone_ & (best_ < 40) & (al_ < 90)] = 0
            n_, lab_n = cv2.connectedComponents((new_ > 40).astype('uint8'))
            keep_ = np.isin(lab_n, np.unique(lab_n[(al_ > 200) & (new_ > 40)]))   # nothing floating on its own
            al_ = np.where(zone_ & ~keep_ & (new_ > al_), al_, new_).astype('uint8')
    if not _has_alpha:
        arr_ = np.array(img); arr_[..., 3] = al_; cut = Image.fromarray(arr_, 'RGBA')
except Exception as e:
    print('Skipped hand repair: %s' % e, flush=True)
if mode == 'background':
    if _has_alpha: sys.exit('That picture is already cut out. Choose the original with its background.')
    import cv2
    rgb = np.array(img.convert('RGB')); IH, IW = rgb.shape[:2]
    k_ = int(max(IH, IW) * .02) | 1
    hole = cv2.dilate((np.array(cut.getchannel('A')) > 12).astype('uint8'), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_, k_)))
    hole = cv2.morphologyEx(hole, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_ * 2 + 1,) * 2))  # no slivers between arms and body

    def lama_fill(rgb, hole):
        import torch
        mpath = os.path.join(os.path.expanduser('~'), '.u2net', 'big-lama.pt')
        if not os.path.exists(mpath):
            print('Downloading the fill model (one time, about 200 MB)', flush=True)
            os.makedirs(os.path.dirname(mpath), exist_ok=True)
            torch.hub.download_url_to_file('https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt', mpath + '.part', progress=False)
            os.replace(mpath + '.part', mpath)
        print('Painting the background (local AI)', flush=True)
        net = torch.jit.load(mpath, map_location='cpu').eval()
        # Work on the area around the person at full detail instead of shrinking the whole frame.
        ys_, xs_ = np.where(hole > 0); m_ = int(.45 * max(np.ptp(ys_), np.ptp(xs_)) + 32)
        y0, y1 = max(0, ys_.min() - m_), min(IH, ys_.max() + m_ + 1); x0, x1 = max(0, xs_.min() - m_), min(IW, xs_.max() + m_ + 1)
        crop, hc = rgb[y0:y1, x0:x1], hole[y0:y1, x0:x1]
        ch, cw = crop.shape[:2]; sc = min(1.0, 1600 / max(ch, cw))
        sw_, sh_ = max(8, int(cw * sc)), max(8, int(ch * sc))
        sm = cv2.resize(crop, (sw_, sh_), interpolation=cv2.INTER_AREA)
        hm_ = (cv2.resize(hc * 255, (sw_, sh_)) > 0).astype('float32')
        pw, ph = (8 - sw_ % 8) % 8, (8 - sh_ % 8) % 8
        sm = np.pad(sm, ((0, ph), (0, pw), (0, 0)), 'reflect'); hm_ = np.pad(hm_, ((0, ph), (0, pw)), 'reflect')
        with torch.no_grad():
            r_ = net(torch.from_numpy(sm.transpose(2, 0, 1)[None] / 255.0).float(), torch.from_numpy(hm_[None, None]).float())[0]
        r_ = np.clip(r_.permute(1, 2, 0).numpy() * 255, 0, 255).astype('uint8')[:sh_, :sw_]
        r_ = cv2.resize(r_, (cw, ch), interpolation=cv2.INTER_CUBIC) if sc < 1 else r_
        res = rgb.copy(); res[y0:y1, x0:x1] = r_
        return res

    def detail_fill(rgb, hole, base):
        # Second pass with a local Stable Diffusion inpainting model (runs on this computer, no account or key).
        # The first fill gives the layout (walls, lines, plants), this one redraws the hole with real texture and detail.
        import torch
        from diffusers import StableDiffusionInpaintPipeline
        os.environ.setdefault('HF_HUB_DISABLE_SYMLINKS_WARNING', '1')
        dev = 'cuda' if torch.cuda.is_available() else 'mps' if getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available() else 'cpu'
        dt = torch.float16 if dev == 'cuda' else torch.float32
        print('Loading the detail model (first time downloads about 2 GB)', flush=True)
        kw_ = dict(torch_dtype=dt, safety_checker=None, requires_safety_checker=False)
        try:
            pipe = StableDiffusionInpaintPipeline.from_pretrained('stable-diffusion-v1-5/stable-diffusion-inpainting', variant='fp16', **kw_)
        except Exception:   # no half-size files: take the full ones
            pipe = StableDiffusionInpaintPipeline.from_pretrained('stable-diffusion-v1-5/stable-diffusion-inpainting', **kw_)
        pipe = pipe.to(dev); pipe.set_progress_bar_config(disable=True); pipe.enable_attention_slicing()
        ys_, xs_ = np.where(hole > 0); m_ = int(.3 * max(np.ptp(ys_), np.ptp(xs_)) + 24)
        y0, y1 = max(0, ys_.min() - m_), min(IH, ys_.max() + m_ + 1); x0, x1 = max(0, xs_.min() - m_), min(IW, xs_.max() + m_ + 1)
        ch, cw = y1 - y0, x1 - x0
        sc = (768 if dev != 'cpu' else 640) / max(ch, cw); sw_, sh_ = max(64, int(cw * sc) // 8 * 8), max(64, int(ch * sc) // 8 * 8)
        init = Image.fromarray(cv2.resize(base[y0:y1, x0:x1], (sw_, sh_), interpolation=cv2.INTER_AREA))
        mk = cv2.dilate(hole[y0:y1, x0:x1], np.ones((5, 5), 'uint8')) * 255
        mask_im = Image.fromarray(cv2.resize(mk, (sw_, sh_), interpolation=cv2.INTER_NEAREST))
        steps = 30 if dev != 'cpu' else 22
        def tick(p_, i_, t_, kw):
            print('Painting detail, step %d of %d' % (i_ + 1, int(steps * .7)), flush=True); return kw
        g = torch.Generator('cpu').manual_seed(7)
        with torch.no_grad():
            r_ = pipe(prompt='empty background, nothing in front, clean natural photo, film still, same lighting, sharp detail',
                      negative_prompt='person, people, man, woman, child, face, body, hands, arms, clothes, figure, silhouette, shadow of a person, text, watermark, blur, smudge, painting',
                      image=init, mask_image=mask_im, height=sh_, width=sw_, strength=.7, num_inference_steps=steps,
                      guidance_scale=6.5, generator=g, callback_on_step_end=tick).images[0]
        r_ = cv2.resize(np.array(r_.convert('RGB')), (cw, ch), interpolation=cv2.INTER_LANCZOS4)
        res = base.copy(); res[y0:y1, x0:x1] = r_
        return res

    def blend_in(res, rgb, hole):
        # Match colour and film grain to the frame around the hole, so the fill doesn't look smooth or pasted on.
        ring = (cv2.dilate(hole, np.ones((k_ * 3,) * 2, 'uint8')) > 0) & (hole == 0)
        inn = hole > 0
        lo, lr = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype('float32'), cv2.cvtColor(res, cv2.COLOR_RGB2LAB).astype('float32')
        if ring.sum() > 50:
            for c_ in range(3):
                mo, so = lo[..., c_][ring].mean(), lo[..., c_][ring].std() + 1e-3
                mr, sr = lr[..., c_][ring].mean(), lr[..., c_][ring].std() + 1e-3
                gn = float(np.clip(so / sr, .85, 1.18))
                lr[..., c_][inn] = (lr[..., c_][inn] - mr) * gn + mo
        hp = lambda a: a - cv2.GaussianBlur(a, (0, 0), 1.2)
        no, nr = hp(lo[..., 0])[ring].std() if ring.any() else 0, hp(lr[..., 0])[inn].std()
        if no > nr:
            rng = np.random.default_rng(7); n_ = rng.normal(0, np.sqrt(no * no - nr * nr), (IH, IW)).astype('float32')
            lr[..., 0][inn] += n_[inn]
        return cv2.cvtColor(np.clip(lr, 0, 255).astype('uint8'), cv2.COLOR_LAB2RGB)

    res = lama_fill(rgb, hole)
    if OPTS.get('engine', 'best') == 'best':
        try:
            res = detail_fill(rgb, hole, res)
        except Exception as e:
            print('Detail pass skipped (%s), using the first fill' % str(e)[:160], flush=True)
    res = blend_in(res, rgb, hole)
    mix = cv2.GaussianBlur(hole.astype('float32'), (0, 0), 2)[..., None]
    f_ = os.path.join(out, 'Background.png')
    fin = Image.fromarray((res * mix + rgb * (1 - mix)).astype('uint8'))
    if fin.size != (W0, H0): fin = fin.resize((W0, H0), Image.LANCZOS)
    fin.save(f_)
    json.dump(dict(kind='bg', file=f_, parts=[]), open(os.path.join(out, 'puppet.json'), 'w'))
    print('Done', flush=True); sys.exit(0)
box = cut.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
if not box: sys.exit('No character found in that image.')
cut = cut.crop(box)
SEGc = SEG[box[1]:box[3], box[0]:box[2]] if SEG is not None else None
HANDS = [h_ - np.array(box[:2], 'float32') for h_ in HANDS]
try:   # small see-through holes inside the body (dark clothes, neck shadow) would look like the figure splitting apart
    import cv2
    _al = np.array(cut.getchannel('A')); _inv = (_al < 128).astype('uint8')
    _n, _lab, _st, _ = cv2.connectedComponentsWithStats(_inv, connectivity=4)
    _H, _W = _al.shape; _fix = np.zeros_like(_al, bool)
    for _i in range(1, _n):
        x_, y_, w_, h_, ar_ = _st[_i]
        if x_ > 0 and y_ > 0 and x_ + w_ < _W and y_ + h_ < _H and ar_ < .004 * _H * _W: _fix |= (_lab == _i)
    if _fix.any():
        _al[_fix] = 255; cut.putalpha(Image.fromarray(_al))
except Exception:
    pass
W, H = cut.size
A = np.array(cut.getchannel('A'))
parts = []

def save(name, mask, joint, parent=None):
    if mask.sum() < 80: return
    m = Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(7))
    layer = cut.copy()
    layer.putalpha(Image.fromarray(np.minimum(A, np.array(m))))
    f = os.path.join(out, name.replace(' ', '_') + '.png')
    layer.save(f)
    parts.append(dict(name=name, file=f, joint=[float(joint[0]), float(joint[1])], parent=parent))

lm = None
if mode != 'cutout':
    print('Finding the body', flush=True)
    try:
        import mediapipe as mp
        mp.solutions.pose.Pose
    except Exception:
        sys.exit('No module named mediapipe (pose AI is missing or the wrong version). Press the button again to reinstall it.')
    with mp.solutions.pose.Pose(static_image_mode=True, model_complexity=1) as pose:
        bg = Image.new('RGB', cut.size, (127, 127, 127)); bg.paste(cut, mask=cut)
        res = pose.process(np.array(bg))
    if res.pose_landmarks:
        lm = [(np.array([p.x * W, p.y * H]), p.visibility) for p in res.pose_landmarks.landmark]
ys, xs = np.mgrid[0:H, 0:W]

if mode == 'cutout':
    save('Cutout', A > 0, (W / 2, H))
elif mode == 'headbop':
    # Smooth headbop: the head is moved by a soft warp (no cut line), the neck stretches/squashes, the body squashes a little.
    import cv2, math, bisect
    fps = float(OPTS.get('fps', 30)); dur = float(OPTS.get('dur', 10)); bpm = float(OPTS.get('bpm', 120)) or 120.0
    st = float(OPTS.get('strength', 100)) / 100; sv = float(OPTS.get('sway', 50)) / 100; side = -1 if float(OPTS.get('side', 1)) < 0 else 1; bn = float(OPTS.get('bounce', 60)) / 100
    beats = sorted(float(x) for x in OPTS.get('markers', []))
    if len(beats) < 2: beats = [j * 60.0 / bpm for j in range(int(dur * bpm / 60) + 3)]
    mask = A > 40
    top = int(np.where(mask.any(1))[0][0])
    ok = bool(lm) and min(lm[11][1], lm[12][1]) > .5 and lm[9][1] > .3 and lm[10][1] > .3
    if ok:
        my = (lm[9][0][1] + lm[10][0][1]) / 2; sy = (lm[11][0][1] + lm[12][0][1]) / 2
        if sy - my < H * .02: ok = False
    hw = None
    if ok:
        chin = my + (sy - my) * .48; ny = my + (sy - my) * .62; y1 = sy + (sy - my) * .15; cx = float(lm[0][0][0])
        if min(lm[7][1], lm[8][1]) > .3: hw = abs(lm[7][0][0] - lm[8][0][0]) / 2 * 1.15
    else:
        w_ = np.convolve((A > 40).sum(1), np.ones(9) / 9, 'same'); a_, b_ = int(H * .2), int(H * .6)
        ny = a_ + int(np.argmin(w_[a_:b_])); chin = ny + .02 * (ny - top); y1 = ny + .14 * (ny - top)
        cx = float(xs[mask & (ys < ny)].mean())
    if neck_pct > 0:
        ny = H * neck_pct / 100; chin = ny + .02 * (ny - top); y1 = ny + .14 * (ny - top)
    if not hw:
        row = np.where(mask[min(H - 1, int(top + .45 * (ny - top)))])[0]
        hw = (row.max() - row.min()) / 2 if len(row) else .08 * H
    hw = max(hw, .03 * W); hh = max(ny - top, .08 * H)
    # Trace the real jawline with face tracking; the pose estimate can put the chin at the mouth.
    face = None
    if neck_pct <= 0:
        # Try the face tracker on the plain photo first (it sees faces better without a grey backdrop), then on the cutout,
        # at a few zoom levels. The first answer whose chin is clearly below the mouth wins.
        srcs_ = []
        try:
            srcs_.append(np.ascontiguousarray(np.array(img.convert('RGB'))[box[1]:box[3], box[0]:box[2]]))
        except Exception:
            pass
        _bgc = Image.new('RGB', cut.size, (127, 127, 127)); _bgc.paste(cut, mask=cut); srcs_.append(np.array(_bgc))
        mouth_y = float(my) if ok else None
        for zoom_ in (1.3, 1.8, 2.4):
            if face is not None: break
            for src_img in srcs_:
                try:
                    r_ = int(zoom_ * max(hw, .5 * (ny - top)))
                    x0, y0 = max(0, int(cx) - r_), max(0, top - r_ // 4)
                    crop = np.ascontiguousarray(src_img[y0:min(H, y0 + int(2.4 * r_)), x0:min(W, x0 + 2 * r_)])
                    if crop.size == 0: continue
                    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1, min_detection_confidence=.25) as fm:
                        fr_ = fm.process(crop).multi_face_landmarks
                    if not fr_: continue
                    q = np.array([[x0 + p_.x * crop.shape[1], y0 + p_.y * crop.shape[0]] for p_ in fr_[0].landmark])
                    # sanity: the chin must be well below the mouth, or the tracker locked onto something else
                    if q[152, 1] < q[14, 1] + .5 * abs(q[14, 1] - q[1, 1]): continue
                    if mouth_y is not None and q[152, 1] < mouth_y: continue
                    face = q
                    chin = float(q[152, 1]); ny = chin + .06 * (chin - top); y1 = ny + .14 * (ny - top)
                    cx = float((q[234, 0] + q[454, 0]) / 2); hw = max(hw or 0, abs(float(q[454, 0] - q[234, 0])) / 2 * 1.1)
                    break
                except Exception as e:
                    print('Skipped face tracking: %s' % e, flush=True)
        if face is None and ok:
            # No face found: go by the nose and mouth instead of guessing a spot between mouth and shoulders
            nose_y = float(lm[0][0][1]); chin = max(float(my) + 1.05 * max(float(my) - nose_y, .03 * H), chin)
            ny = chin + .06 * (chin - top); y1 = ny + .14 * (ny - top)
            print('Face tracking found nothing, using the nose and mouth to place the jaw', flush=True)
    pt, ps = int(.12 * H), int(.10 * W); CH, CW = H + pt, W + 2 * ps
    canvas = np.zeros((CH, CW, 4), 'uint8'); canvas[pt:pt + H, ps:ps + W] = np.array(cut)
    gy, gx = np.mgrid[0:CH, 0:CW].astype('float32')
    cxp, nyp, chp = cx + ps, ny + pt, chin + pt
    smooth = lambda x: x * x * (3 - 2 * x)
    if SEGc is not None:
        # The neck beside the jaw is usually dark and gets cut out as background. Close that notch (only between head and collar,
        # only where the body outline says it is body) so the neck never shows a hole when the head moves.
        segp = np.zeros((CH, CW), 'float32'); segp[pt:pt + H, ps:ps + W] = SEGc
        zone_n = (np.abs(gx - cxp) < hw * 1.7) & (gy > chp - .45 * hh) & (gy < nyp + .8 * hh)
        solid_ = (canvas[..., 3] > 128)
        nz = np.zeros((CH, CW), bool)
        try:
            # Candidate notch = what the outline would cover if it were closed around head and shoulder (per side).
            cand = np.zeros((CH, CW), bool)
            for sgn_ in (-1, 1):
                side_ = zone_n & solid_ & ((gx - cxp) * sgn_ > -hw * .2)
                ys2_, xs2_ = np.where(side_)
                if len(ys2_) < 50: continue
                hl_ = np.zeros((CH, CW), 'uint8')
                cv2.fillConvexPoly(hl_, cv2.convexHull(np.stack([xs2_, ys2_], 1).astype('int32')), 1)
                cand |= (hl_ > 0) & ~solid_ & zone_n & (segp > .2)
            if cand.sum() > 200:
                # Let colour decide: dark neck and shadow look like the body next to them, bright background does not.
                gm2 = np.full((CH, CW), cv2.GC_BGD, 'uint8')
                gm2[cand] = cv2.GC_PR_BGD
                gm2[solid_ & zone_n] = cv2.GC_PR_FGD
                gm2[cv2.erode(solid_.astype('uint8'), np.ones((9, 9), 'uint8')) > 0] = cv2.GC_FGD
                gm2[~(zone_n | cv2.dilate(cand.astype('uint8'), np.ones((9, 9), 'uint8')) > 0)] = cv2.GC_BGD
                cv2.grabCut(np.ascontiguousarray(canvas[..., 2::-1]), gm2, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
                nz = cand & ((gm2 == cv2.GC_FGD) | (gm2 == cv2.GC_PR_FGD))
                nz = cv2.morphologyEx(nz.astype('uint8'), cv2.MORPH_OPEN, np.ones((5, 5), 'uint8')) > 0
        except Exception as e:
            print('Skipped neck repair: %s' % e, flush=True)
        n2_, lb2_, st2_, _ = cv2.connectedComponentsWithStats(nz.astype('uint8'), connectivity=8)
        for i2_ in range(1, n2_):
            if st2_[i2_, 4] > .06 * hh * hh: nz[lb2_ == i2_] = False   # small notches only, never a big patch of background
        if nz.any():
            fillnz = (cv2.GaussianBlur(nz.astype('float32'), (0, 0), 2) * 255).astype('uint8')
            canvas[..., 3] = np.maximum(canvas[..., 3], fillnz)
    # Cut the head out along a U-shaped jaw line, like an editor would with the pen tool.
    jaw = chp - .22 * hh * np.clip(((gx - cxp) / max(hw, 1)) ** 2, 0, 1)
    jaw0_ = jaw.copy()
    hm = ((gy < jaw) & (np.abs(gx - cxp) < hw * 2.1) & (canvas[..., 3] > 10)).astype('uint8')
    n_, lab, stt, _ = cv2.connectedComponentsWithStats(hm, connectivity=8)
    if n_ < 2: sys.exit('Could not find the head. Set the Neck line slider and try again.')
    hm = (lab == 1 + int(np.argmax(stt[1:, 4]))).astype('float32')   # largest piece only
    # Tell shirt from skin and hair, so the collar stays on the body and the head moves over it.
    oval = np.zeros((CH, CW), 'uint8')
    if face is not None:
        J = face[[361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132]] + [ps, pt]
        J = J[np.argsort(J[:, 0])]
        jaw = np.interp(gx, J[:, 0], J[:, 1]).astype('float32') + .015 * hh
        ids = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
        cv2.fillPoly(oval, [(face[ids] + [ps, pt]).astype('int32')], 1)
    cloth = np.zeros((CH, CW), bool)
    try:
        op = canvas[..., 3] > 128
        core = ((gx - cxp) / (hw * .6)) ** 2 + ((gy - (chp - .5 * hh)) / (hh * .33)) ** 2 < 1
        zone = (np.abs(gx - cxp) < hw * 2.1) & (gy < chp + .7 * hh) & (gy > chp - .8 * hh)
        gm = np.full((CH, CW), cv2.GC_BGD, 'uint8')
        gm[zone & op] = cv2.GC_PR_BGD
        gm[(hm > 0) & (gy < chp)] = cv2.GC_PR_FGD
        gm[(np.abs(gx - cxp) < hw * .35) & (gy >= chp - .1 * hh) & (gy < chp + .12 * hh) & op] = cv2.GC_PR_FGD
        gm[(core | (oval > 0)) & op] = cv2.GC_FGD
        gm[op & zone & (gy > chp + .3 * hh) & (np.abs(gx - cxp) > hw * .8)] = cv2.GC_BGD
        cv2.grabCut(canvas[..., 2::-1].copy(), gm, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
        skinhair = (gm == cv2.GC_FGD) | (gm == cv2.GC_PR_FGD)
        cloth = op & zone & ~skinhair & (oval == 0) & (gy > chp - .3 * hh) & (np.abs(gx - cxp) < hw * 1.6)
        cloth = cv2.morphologyEx(cloth.astype('uint8'), cv2.MORPH_OPEN, np.ones((5, 5), 'uint8')) > 0
        hm = hm * (~cloth)
    except Exception as e:
        print('Skipped collar detection: %s' % e, flush=True)
    if face is not None:
        # Below the ear lobes the head is only what lies inside the traced face outline: collar, jacket and neck stay on the body.
        earY = float(max(face[132, 1], face[361, 1])) + pt - .06 * (chin - top)
        k_ = 2 * max(1, int(.012 * hh)) + 1
        face_in = cv2.dilate(oval, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_, k_))) > 0
        side_w = smooth(np.clip((np.abs(gx - cxp) - hw * .8) / (hw * .5), 0, 1))
        limY = earY + (chp + .06 * hh - earY) * side_w   # beside the face the head reaches down past the ear to the hair at the nape; the collar stays on the body (cloth mask)
        # cheek just outside the traced outline, against the background, goes with the head so no sliver stays behind
        r_ = 2 * max(2, int(.07 * hh)) + 1; ell_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r_, r_))
        rim = (cv2.dilate(oval, ell_) > 0) & (cv2.dilate((canvas[..., 3] < 60).astype('uint8'), ell_) > 0) & (gy < chp - .08 * hh)
        face_in = (face_in | rim) & (canvas[..., 3] > 10)
        hm0_ = ((gy < np.where(np.abs(gx - cxp) > hw * .9, chp + .06 * hh, jaw0_)) & (np.abs(gx - cxp) < hw * 2.1) & (canvas[..., 3] > 10) & ~cloth).astype('uint8')
        hm = np.where(gy > limY, face_in, hm0_ > 0).astype('uint8')
        hm = ((cv2.GaussianBlur(hm.astype('float32'), (0, 0), max(1.0, .008 * hh)) > .5) | (face_in & (gy > limY))).astype('uint8')   # no stair steps
        n_, lab, stt, _ = cv2.connectedComponentsWithStats(hm, connectivity=8)
        hm = (lab == 1 + int(np.argmax(stt[1:, 4]))).astype('float32')
    # Take the soft outline with the head, and let the body keep a few pixels under the cut so no seam shows.
    grown = (cv2.dilate(hm.astype('uint8'), np.ones((9, 9), 'uint8')) > 0) & (gy < (np.where(np.abs(gx - cxp) > hw * .9, chp + .07 * hh, jaw) if face is not None else jaw)) & ~cloth
    if face is not None: grown = np.where(gy > limY, hm > 0, grown)
    rest = ((canvas[..., 3] > 128) & ~grown).astype('uint8')
    gone = grown & (cv2.dilate(rest, np.ones((7, 7), 'uint8')) == 0)
    hm = grown.astype('float32')
    if face is not None:   # soft lower edge: the head fades into the neck instead of ending in a hard line
        sg_ = max(1.5, .014 * hh); soft_ = cv2.GaussianBlur(hm, (0, 0), sg_)
        hm = np.where(gy > earY - .05 * hh, np.minimum(1.0, soft_ * 1.25), hm).astype('float32')
    src_ = canvas.astype('float32'); src_[..., :3] *= src_[..., 3:] / 255   # premultiplied, so edges stay clean
    head_l = src_ * hm[..., None]
    body_l = src_ * (~gone)[..., None]
    # Neck behind the head: a rounded, shaded skin column that stays inside the head outline, so it is hidden at rest.
    yc = int(round(chp)); xi = int(round(cxp))
    nmask = np.zeros((CH, CW), 'uint8')
    cv2.ellipse(nmask, (xi, int(yc - .2 * hh)), (max(1, int(hw * .55)), max(1, int(.22 * hh))), 0, 0, 360, 1, -1)
    nmask = cv2.GaussianBlur((nmask & (hm > 0)).astype('float32'), (0, 0), 1.5) * (hm > 0)
    ref = (hm > 0) & (canvas[..., 3] > 200) & (gy > chp - .18 * hh) & (np.abs(gx - cxp) < hw * .45)
    if ref.sum() > 30:
        tone = np.median(canvas[..., :3][ref], 0).astype('float32') * .72
        neck = np.dstack([np.broadcast_to(tone, (CH, CW, 3)), np.full((CH, CW), 255, 'float32')]) * nmask[..., None]
        body_l = (body_l + neck * (1 - body_l[..., 3:] / 255)).astype('float32')
    # Hair cut off by the top of the picture would show a flat edge when the head drops: round it off upwards.
    if box[1] == 0:
        cols = np.where(head_l[pt + 1, :, 3] > 128)[0]
        if len(cols) > 10:
            half_ = (cols[-1] - cols[0]) / 2.0; mid = cols[0] + half_
            rise = np.minimum(pt - 2, .11 * half_ * 2 * np.sqrt(np.clip(1 - ((gx - mid) / half_) ** 2, 0, 1)))
            add = (gy < pt + 1) & (gy >= pt + 1 - rise)
            mirrored = cv2.remap(head_l, gx, np.where(gy < pt + 1, 2 * (pt + 1) - gy, gy).astype('float32'), cv2.INTER_LINEAR)
            fade = np.clip((gy - (pt + 1 - rise)) / np.maximum(.6 * rise, 1), 0, 1) * add   # feathered, like hair
            head_l = np.where(add[..., None], mirrored * fade[..., None], head_l).astype('float32')
    # Shoulders and chest sink with the head. Full weight down to the shoulder line, then a long soft fade to the hips,
    # the same across the whole width so there are no creases between shoulders and arms.
    follow = float(np.clip(float(OPTS.get('shoulders', 50)) / 100, 0, 1))
    shl = sy if ok and neck_pct <= 0 else ny + .25 * hh
    end = shl + 1.8 * hh
    if lm and min(lm[23][1], lm[24][1]) > .5: end = max((lm[23][0][1] + lm[24][0][1]) / 2, shl + 1.2 * hh)
    end = max(min(end, H - 1), shl + 1)   # the bottom edge of the picture stays put
    wsh = (1 - smooth(np.clip((gy - (shl + pt)) / (end - shl), 0, 1))).astype('float32')
    rx, ry = gx - cxp, gy - nyp
    bx, by = gx - CW / 2, gy - CH
    nf = max(1, int(math.ceil(dur * fps))); nf = min(nf, 9000)
    Lm = float(np.clip(np.median(np.diff(beats)), .25, 1.0))
    # Motion curves measured frame by frame from a hand-made headbop (30 fps, 15 frames per beat).
    hard = OPTS.get('style') == 'hard'
    if hard:   # snaps down on the beat, eases back up
        cx_ = np.arange(15); head_c = [1, .89, .78, .66, .57, .49, .40, .33, .25, .18, .12, .08, .04, .01, 0]; sh_c = head_c
    else:      # accelerates into the beat, decelerates out
        cx_ = np.arange(-8, 8)
        head_c = [0, 0, .03, .09, .19, .34, .54, .78, 1, .87, .63, .43, .27, .15, .06, 0]
        sh_c = [0, .01, .05, .12, .23, .38, .54, .74, 1, .97, .72, .52, .35, .22, .11, 0]
    pace = min(1.0, Lm / .5)   # faster songs get a shorter bop
    def track(curve, delay=0.0):
        t = np.arange(nf) / fps - delay; res = np.zeros(nf)
        for b_ in beats:
            x = (t - b_) * 30 / pace
            res = np.maximum(res, np.interp(x, cx_, curve, left=0, right=0))
        return res
    trk_head = track(head_c); trk_sh = track(sh_c); trk_hand = track(sh_c, .04)
    beat_no = np.interp(np.arange(nf) / fps, beats, np.arange(len(beats)))
    # Hands move with a soft bend of the picture. Nothing is cut out or painted in, so shirt and arm cannot tear.
    # The whole hand sits in the solid middle of the bend, so fingers keep their shape.
    arms = []
    rest_l = body_l
    if int(OPTS.get('hands', 0)) and lm:
        for kk in (0, 1):
            if lm[13 + kk][1] < .3 or lm[15 + kk][1] < .3: continue
            pts_ = np.array([lm[n_ + kk][0] for n_ in (15, 17, 19, 21)], 'float32')
            near_ = [h_ for h_ in HANDS if np.linalg.norm(h_[0] - pts_[0]) < .12 * H]
            if near_: pts_ = np.vstack([pts_] + near_)
            lo_, hi_ = pts_.min(0), pts_.max(0); c_ = (lo_ + hi_) / 2 + [ps, pt]
            rh = float(max(.7 * np.linalg.norm(hi_ - lo_), .12 * H))
            wgt = 1 - smooth(np.clip((np.hypot(gx - c_[0], gy - c_[1]) - rh) / (1.2 * rh), 0, 1))
            arms.append(dict(w=wgt.astype('float32'), C=c_.astype('float32'), dr=1 if c_[0] >= cxp else -1))
        print('Bopping %d hand(s)' % len(arms), flush=True)
    for f in range(nf):
        k = trk_head[f] * st; kh_ = trk_hand[f] * st; d = side
        sway = d * math.sin(beat_no[f] * math.pi / 2) * hh * .07 * sv   # slow drift, 4 beats per cycle
        drop = trk_sh[f] * st * hh * .28 * follow
        Dx = wsh * sway
        Dy = wsh * drop
        for a_ in arms:
            an = math.radians(a_['dr'] * kh_ * 4); ax, ay = gx - a_['C'][0], gy - a_['C'][1]; w_ = a_['w']
            Dx = Dx + w_ * ((math.cos(an) - 1) * ax - math.sin(an) * ay)
            Dy = Dy + w_ * (math.sin(an) * ax + (math.cos(an) - 1) * ay + kh_ * hh * .06)
        body = cv2.remap(rest_l, (gx - Dx).astype('float32'), (gy - Dy).astype('float32'), cv2.INTER_LINEAR)
        # Head: move and tilt only, never stretched
        piv = (float(cxp), float(chp - .1 * hh))
        M = cv2.getRotationMatrix2D(piv, -d * k * (2 + 5 * sv), 1.0)
        M[0, 2] += sway + d * k * hw * .22 * sv
        M[1, 2] += k * hh * .28
        head = cv2.warpAffine(head_l, M, (CW, CH), flags=cv2.INTER_LINEAR)
        out_ = head + body * (1 - head[..., 3:] / 255)
        al = out_[..., 3:]
        fr = np.dstack([out_[..., :3] * 255 / np.maximum(al, 1), al]).clip(0, 255).astype('uint8')
        Image.fromarray(fr, 'RGBA').save(os.path.join(out, 'Headbop_%05d.png' % f), compress_level=3)
        if f % 10 == 0: print('Frame %d of %d' % (f + 1, nf), flush=True)
    k0 = W0 / float(img.size[0])   # frame pixels -> pixels of the original picture
    json.dump(dict(kind='seq', seq=os.path.join(out, 'Headbop_00000.png'), w=CW, h=CH, W0=W0, H0=H0, k=k0, ox=(box[0] - ps) * k0, oy=(box[1] - pt) * k0, fps=fps, frames=nf, start=float(OPTS.get('start', 0)), parts=[]), open(os.path.join(out, 'puppet.json'), 'w'))
    print('Done', flush=True); sys.exit(0)
elif mode == 'bop':
    if neck_pct > 0:
        ny = H * neck_pct / 100
    elif lm and min(lm[11][1], lm[12][1]) > .5:
        mouth, sh = (lm[9][0] + lm[10][0]) / 2, (lm[11][0] + lm[12][0]) / 2
        ny = mouth[1] + (sh[1] - mouth[1]) * .55
    else:  # drawings: narrowest row of the silhouette is usually the neck
        w = np.convolve((A > 40).sum(1), np.ones(9) / 9, 'same')
        a, b = int(H * .2), int(H * .6)
        ny = a + int(np.argmin(w[a:b]))
    o = max(4, H * .02)
    row = np.where(A[min(H - 1, int(ny))] > 40)[0]
    nx = row.mean() if len(row) else W / 2
    save('Body', (A > 0) & (ys > ny - o), (W / 2, H))
    save('Head', (A > 0) & (ys < ny + o), (nx, ny), 'Body')
else:
    if not lm: sys.exit('No human pose found. Full-body, front-facing pictures work best. Try Headbop instead.')
    P = lambda i: lm[i][0]
    seen = lambda *i: all(lm[k][1] > .5 for k in i)
    neck, hip = (P(11) + P(12)) / 2, (P(23) + P(24)) / 2
    sw = max(np.linalg.norm(P(11) - P(12)), H * .08)
    bones = [('Torso', neck, hip, .5, hip, None),
             ('Head', P(0), P(0) + (P(0) - neck) * .6, .55, neck + (P(0) - neck) * .3, 'Torso')]
    for s, k in (('Left', 0), ('Right', 1)):
        sh, el, wr, ix, hp, kn, an = (i + k for i in (11, 13, 15, 19, 23, 25, 27))
        if seen(sh, el): bones.append((s + ' upper arm', P(sh), P(el), .18, P(sh), 'Torso'))
        if seen(el, wr):
            bones.append((s + ' forearm', P(el), P(wr), .16, P(el), s + ' upper arm'))
            bones.append((s + ' hand', P(wr) + (P(ix) - P(wr)) * .4, P(ix) + (P(ix) - P(wr)) * .6, .18, P(wr), s + ' forearm'))
        if seen(hp, kn): bones.append((s + ' thigh', P(hp), P(kn), .24, P(hp), 'Torso'))
        if seen(kn, an): bones.append((s + ' shin', P(kn), P(an) + (P(an) - P(kn)) * .15, .19, P(kn), s + ' thigh'))
    pts = np.stack([xs, ys], -1).astype('float32')
    dist = []
    for _, a, b, r, _, _ in bones:
        v = b - a
        t = np.clip(((pts - a) @ v) / max(v @ v, 1), 0, 1)
        dist.append(np.linalg.norm(pts - a - t[..., None] * v, axis=-1) / (r * sw))
    owner = np.argmin(np.stack(dist), 0)
    # Where an arm crosses the chest the torso would be a hole when the arm moves, so paint the torso in underneath.
    under = None
    try:
        import cv2
        hull = np.zeros((H, W), 'uint8')
        pad = np.array([sw * .12, 0])
        quad = np.array([P(11) + (P(11) - P(12)) * .12, P(12) + (P(12) - P(11)) * .12, P(24), P(23)], 'int32')
        cv2.fillConvexPoly(hull, quad, 255)
        armown = np.isin(owner, [i for i, bn in enumerate(bones) if 'arm' in bn[0] or 'hand' in bn[0]])
        hole = ((A > 0) & (hull > 0) & armown).astype('uint8') * 255
        if hole.sum() > 0:
            hole0 = hole > 0
            hole = cv2.dilate(hole, np.ones((5, 5), 'uint8'))
            rgb = cv2.cvtColor(np.array(cut.convert('RGB')), cv2.COLOR_RGB2BGR)
            known = (A > 0) & ~armown
            rgb[~known & (hole == 0)] = rgb[known].mean(0) if known.any() else 0
            filled = cv2.inpaint(rgb, hole, 6, cv2.INPAINT_TELEA)
            under = (cv2.cvtColor(filled, cv2.COLOR_BGR2RGB), hole0 & (A > 0))
    except Exception as e:
        print('Skipped torso fill: %s' % e, flush=True)
    neckfill = None
    if seen(0, 11, 12) and lm[9][1] > .3:
        my_ = (P(9)[1] + P(10)[1]) / 2; chin_ = my_ + (neck[1] - my_) * .35
        neckfill = (ys > chin_) & (owner == 1) & (A > 0)      # owner 1 = Head bone: copy the neck/collar into the torso too
    for i, (name, a, b, r, joint, parent) in enumerate(bones):
        if name == 'Torso' and under is not None:
            rgb, hm = under
            full = cut.copy()
            arr = np.array(full); arr[hm, :3] = rgb[hm]; arr[hm, 3] = A[hm]
            full = Image.fromarray(arr, 'RGBA')
            m = (A > 0) & ((owner == i) | hm | (neckfill if neckfill is not None else False))
            mi = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(7))
            full.putalpha(Image.fromarray(np.minimum(A, np.array(mi))))
            f = os.path.join(out, 'Torso.png'); full.save(f)
            parts.append(dict(name=name, file=f, joint=[float(joint[0]), float(joint[1])], parent=parent))
        elif name == 'Torso' and neckfill is not None:
            save(name, (A > 0) & ((owner == i) | neckfill), joint, parent)
        else:
            save(name, (A > 0) & (owner == i), joint, parent)

with open(os.path.join(out, 'READ ME parts.txt'), 'w', encoding='utf8') as f:
    f.write('Every part is the same size (%d x %d px) and transparent, so if you drop them into a comp at the same position they line up as the original picture.\n' % (W, H))
    f.write('Set each part\'s Anchor Point to its joint (x, y in pixels) so it swings from the right place:\n\n')
    for p_ in parts:
        f.write('%-18s joint %d, %d%s\n' % (p_['name'], p_['joint'][0], p_['joint'][1], ('   (parent: %s)' % p_['parent']) if p_['parent'] else ''))
json.dump(dict(w=W, h=H, parts=parts), open(os.path.join(out, 'puppet.json'), 'w'))
print('Done', flush=True)
