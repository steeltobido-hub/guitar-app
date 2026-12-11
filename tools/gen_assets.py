#!/usr/bin/env python3
"""Bilder für das Abenteuer „Hanumans Reise“ mit Gemini-Bildmodellen (Vertex AI) erzeugen.

Einmalig beim Bauen, nicht zur Laufzeit. Rohbilder landen in tools/raw/ (nicht im Repo),
fertige Dateien in assets/bg/*.webp und assets/spr/*.png.

  ~/pi-automation/voice/venv/bin/python3 tools/gen_assets.py [name ...] [--neu]   # Rohbilder holen
  python3 tools/gen_assets.py                                                   # zuschneiden (Pillow)
"""
import io, sys, pathlib, concurrent.futures as cf
try:
    from PIL import Image
except ImportError:      # Cloud-venv ohne Pillow: nur Rohbilder holen, Zuschneiden danach mit python3
    Image = None

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, BG, SPR = ROOT / 'tools/raw', ROOT / 'assets/bg', ROOT / 'assets/spr'
MODEL, FALLBACK, PROJECT = 'gemini-3-pro-image', 'gemini-3.1-flash-image', 'phoebe-517314'

BG_STYLE = ('16-bit pixel art side-scrolling game background panorama, SNES style, rich colors, crisp pixels, '
            'mystical ancient India, no people, no animals, no text, no characters. ')
SPR_STYLE = ('Pixel art game sprite, 16-bit SNES style, crisp large pixels, black outline, full body, '
             'isolated on a plain flat pure magenta #FF00FF background, no shadow, no text, no border. ')

BGS = {   # Name: Motiv  (Höhe 270 px im Spiel, Parallaxe)
    'kishkindha': 'Kishkindha: lush rocky forest kingdom of the vanaras, huge boulders, caves, mango and banyan trees, waterfalls, warm afternoon light',
    'meer': 'open ocean seen from high above the waves at dusk, dramatic clouds, distant island on the horizon, sea mist',
    'lanka': 'the golden city of Lanka at night on Trikuta mountain, golden palaces, towers and walls, moonlight, lanterns',
    'ashoka': 'the Ashoka grove garden in Lanka at night, flowering ashoka trees with red blossoms, marble pavilion, moonlight, fireflies',
    'brand': 'the golden city of Lanka burning at night, flames and smoke over golden rooftops, red-orange sky',
    'setu': 'southern Indian sea coast at sunrise, calm turquoise sea, palm trees, rocks and floating stones in the water',
    'halle': 'enormous dark stone hall inside a demon palace, huge pillars, torches, shadows, ominous purple light',
    'himalaya': 'Himalaya mountains at night under a starry sky, snowy peaks, one mountain covered in glowing magical healing herbs',
    'schlacht': 'battlefield plain before the walls of Lanka, stormy dramatic sky with lightning, banners, dust',
    'ayodhya': 'the city of Ayodhya at night celebrating, palaces and houses decorated with thousands of small oil lamps (diyas), festive warm glow',
}
SPRS = {  # Name: (Höhe im Spiel in px, Blickrichtung r/l, Motiv)
    'hanuman': (64, 'r', 'Lord Hanuman, the devoted vanara hero of the Ramayana, respectful traditional depiction: strong, orange-red fur body, golden crown (mukut), golden ornaments, red dhoti, holding a golden gada mace over his shoulder, long tail curling up, side view facing right, standing pose'),
    'hanuman_flug': (56, 'r', 'Lord Hanuman flying through the air, respectful traditional depiction: orange-red fur body, golden crown, red dhoti, golden gada mace in one hand, other arm stretched forward, body horizontal, tail streaming behind, side view facing right'),
    'jambavan': (60, 'l', 'Jambavan, the wise old king of the bears from the Ramayana: large dark brown bear, long white beard, golden crown, royal shawl, leaning on a wooden staff, kind expression, side view facing left'),
    'sugriva': (60, 'l', 'Sugriva, king of the vanaras from the Ramayana: noble monkey king with golden-brown fur, golden crown, jewelry, red cloth, side view facing left, standing'),
    'angada': (56, 'l', 'Angada, young vanara prince from the Ramayana: athletic monkey warrior with light brown fur, small golden crown, arm bracelets, holding a wooden practice shield, side view facing left'),
    'vanara': (52, 'l', 'a friendly vanara monkey warrior builder from the Ramayana carrying a large stone, brown fur, simple loincloth, side view facing left'),
    'rama': (64, 'l', 'Lord Rama from the Ramayana, respectful traditional depiction: blue skin, calm noble face, golden crown, yellow dhoti, holding a great bow, quiver of arrows on his back, side view facing left, standing'),
    'lakshmana': (62, 'l', 'Lakshmana from the Ramayana, brother of Rama, respectful traditional depiction: fair skin, golden crown, orange dhoti, holding a bow, side view facing left, standing'),
    'sita': (52, 'l', 'Sita from the Ramayana sitting sadly but dignified under a tree in the Ashoka grove, respectful traditional depiction: simple yellow sari, long dark hair, gentle face, side view facing left'),
    'vibhishana': (62, 'l', 'Vibhishana from the Ramayana, the righteous brother of Ravana: dignified rakshasa noble with greenish skin, white garments, golden crown, folded hands in greeting, side view facing left'),
    'sushena': (58, 'l', 'Sushena, the old vanara physician from the Ramayana: elderly grey monkey with white beard, holding a bowl of herbs, side view facing left'),
    'eichhorn': (18, 'l', 'a small cute indian palm squirrel with three stripes on its back, carrying a pebble, side view facing left'),
    'rakshasa': (64, 'l', 'a rakshasa warrior from the Ramayana: dark blue-grey skin, small horns, fangs, armor, holding a round shield and a sword, side view facing left, menacing but not gory'),
    'rakshasa2': (64, 'l', 'a rakshasa spear warrior from the Ramayana: dark red skin, horns, tusks, leather armor, holding a spear and a square shield, side view facing left, menacing but not gory'),
    'surasa': (96, 'l', 'Surasa, the giant mother of serpents (nagas) from the Ramayana rising from the sea: huge green serpent with a crowned woman-like face, wide open mouth, side view facing left, mystical not gory'),
    'simhika': (90, 'l', 'Simhika, a sea demoness from the Ramayana rising from the waves: dark purple shadowy rakshasi with long claws and glowing eyes, wild hair, side view facing left, mystical not gory'),
    'lankini': (90, 'l', 'Lankini, the fierce female guardian of the city of Lanka from the Ramayana: tall rakshasi warrior with dark skin, golden armor, crown, holding a trident, side view facing left'),
    'akshaya': (68, 'l', 'Akshayakumara, the young prince son of Ravana from the Ramayana: rakshasa youth in shining golden armor, holding a sword and bow, side view facing left'),
    'kumbhakarna': (130, 'l', 'Kumbhakarna, the gigantic brother of Ravana from the Ramayana: enormous giant rakshasa, dark skin, huge belly, golden armor and crown, holding a giant club, sleepy angry face, side view facing left'),
    'kalanemi': (60, 'l', 'Kalanemi from the Ramayana: a rakshasa disguised as a holy sage, orange robes, long beard, prayer beads, but a slightly sinister smile and a hint of fangs, side view facing left'),
    'indrajit': (80, 'l', 'Indrajit (Meghanada), son of Ravana from the Ramayana: rakshasa prince warrior with a dark cloud aura, golden armor, crown, holding a glowing bow, side view facing left'),
    'ravana': (140, 'l', 'Ravana, the ten-headed king of Lanka from the Ramayana: ten crowned heads in a row, many arms holding weapons, golden royal armor, dark skin, imposing, side view facing left'),
    'mainaka': (120, 'r', 'Mainaka, a golden sacred mountain rising out of the ocean waves, glowing softly, small trees on its slopes, side view'),
    'hanuman_rama': (84, 'r', 'Lord Hanuman carrying Lord Rama on his shoulders into battle, respectful traditional depiction: Hanuman with orange-red fur, golden crown and red dhoti striding forward; Rama with blue skin, golden crown and yellow dhoti sitting on his shoulders drawing a great bow; side view facing right'),
    'diya': (14, 'r', 'a small traditional Indian clay oil lamp (diya) with a flame, front view'),
    'diya_aus': (14, 'r', 'a small traditional Indian clay oil lamp (diya), unlit, no flame, front view'),
    'stein': (20, 'r', 'a flat grey stone block for building a bridge, seen from the side'),
    'kraut': (22, 'r', 'a magical glowing healing herb plant (sanjeevani) with golden light, side view'),
    'tor': (110, 'r', 'a huge closed golden city gate of Lanka with ornate carvings and glowing magic runes, front view'),
    'dach': (40, 'r', 'a small golden palace roof pavilion of Lanka, side view'),
    'ring': (16, 'r', 'Rama\'s golden signet ring with a blue gemstone'),
}


_CLIENT = None
import threading
_LOCK = threading.Lock()


def client():
    global _CLIENT
    with _LOCK:
      if _CLIENT is None:
        from google import genai
        _CLIENT = genai.Client(vertexai=True, project=PROJECT, location='global')
      return _CLIENT


def gen(prompt, aspect):
    import time
    for k in range(6):                                  # 429 = Kontingent kurz erschöpft: warten und nochmal
        try:
            return _gen(prompt, aspect)
        except Exception as e:
            if '429' not in str(e):
                raise
            if k >= 2:                                  # Pro-Modell überlastet: auf das Flash-Bildmodell ausweichen
                return _gen(prompt, aspect, FALLBACK)
            time.sleep(20 * (k + 1))
    raise RuntimeError('Kontingent erschöpft')


def _gen(prompt, aspect, model=None):
    from google.genai import types
    r = client().models.generate_content(model=model or MODEL, contents=prompt, config=types.GenerateContentConfig(
        response_modalities=['IMAGE'], image_config=types.ImageConfig(aspect_ratio=aspect)))
    for p in r.candidates[0].content.parts:
        if p.inline_data:
            return p.inline_data.data
    raise RuntimeError('kein Bild')


def key_magenta(im):
    """Magenta-Hintergrund entfernen (auch angeglättete Ränder)."""
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r > 150 and b > 150 and g < 120 and abs(r - b) < 90:
                px[x, y] = (0, 0, 0, 0)
            elif r > 120 and b > 120 and g < r * 0.55 and g < b * 0.55:      # Saum
                px[x, y] = (0, 0, 0, 0)
    return im


def make_bg(name):
    raw = RAW / f'bg_{name}.png'
    im = Image.open(raw).convert('RGB')
    h = 270; w = round(im.width * h / im.height)
    out = im.resize((w, h), Image.LANCZOS).quantize(colors=64, dither=Image.NONE).convert('RGB')
    out.save(BG / f'{name}.webp', quality=88, method=6)


def make_spr(name):
    hgt, face, _ = SPRS[name]
    im = key_magenta(Image.open(RAW / f'spr_{name}.png'))
    bb = im.getchannel('A').point(lambda a: 255 if a > 0 else 0).getbbox()
    im = im.crop(bb)
    w = max(1, round(im.width * hgt / im.height))
    sm = im.resize((w, hgt), Image.BOX)
    a = sm.getchannel('A').point(lambda v: 255 if v > 110 else 0)
    sm.putalpha(a)
    if face == 'l' and name in ():          # alle Figuren werden im Spiel passend gespiegelt
        sm = sm.transpose(Image.FLIP_LEFT_RIGHT)
    sm.save(SPR / f'{name}.png', optimize=True)


def job(kind, name, neu):
    raw = RAW / f'{kind}_{name}.png'
    if neu or not raw.exists():
        if kind == 'bg':
            data = gen(BG_STYLE + BGS[name] + '. Wide panorama; the bottom 20% is a simple flat ground strip.', '21:9')
        else:
            data = gen(SPR_STYLE + SPRS[name][2], '1:1')
        raw.write_bytes(data)
    if Image is None:
        return f'{kind} {name} (roh)'
    (make_bg if kind == 'bg' else make_spr)(name)
    return f'{kind} {name}'


def main():
    neu = '--neu' in sys.argv
    want = [a for a in sys.argv[1:] if not a.startswith('--')]
    for d in (RAW, BG, SPR):
        d.mkdir(parents=True, exist_ok=True)
    jobs = [('bg', n) for n in BGS if not want or n in want] + [('spr', n) for n in SPRS if not want or n in want]
    with cf.ThreadPoolExecutor(2) as ex:
        futs = {ex.submit(job, k, n, neu): (k, n) for k, n in jobs}
        for f in cf.as_completed(futs):
            try:
                print('ok', f.result(), flush=True)
            except Exception as e:
                print('FEHLER', futs[f], str(e)[:200], flush=True)


if __name__ == '__main__':
    main()
