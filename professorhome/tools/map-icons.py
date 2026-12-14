#!/usr/bin/env python3
"""Makes the choosable map icons in app/map: light-<shape>-{on,off,unknown}.svg,
smoke-det-{ok,alarm,unknown}.svg and vacuum-d.svg. Run from anywhere: python3 tools/map-icons.py"""
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'map')
INK = '#2f3640'
GLOW = ('<defs><radialGradient id="g" cx=".5" cy="{cy}" r=".5"><stop offset="0" stop-color="#fff2a8" stop-opacity=".95"/>'
        '<stop offset=".5" stop-color="#ffd84a" stop-opacity=".45"/><stop offset="1" stop-color="#ffc53a" stop-opacity="0"/>'
        '</radialGradient></defs><circle cx="24" cy="{y}" r="24" fill="url(#g)"/>')
LIT, LIT2, OFF, OFF2 = '#ffd23f', '#fff4c2', '#dde3ea', '#f4f6f8'

# each shape: (glow centre y, drawing(fill, light-fill), rays path drawn when on)
SHAPES = {
    # flush ceiling light: a dome under the ceiling line
    'ceiling': (26, lambda f, l: f'<path d="M6 10h36" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>'
                f'<path d="M10 11h28c0 9-6.3 15-14 15S10 20 10 11z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
                f'<path d="M16 15c1 4 3.6 6.4 7 7" fill="none" stroke="{l}" stroke-width="2.4" stroke-linecap="round"/>',
                'M24 31v6M14 29l-3 5M34 29l3 5M7 22l-4 2M41 22l4 2'),
    # pendant: a cord and a cone shade with the bulb peeping out
    'pendant': (30, lambda f, l: f'<path d="M24 2v12" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/>'
                f'<circle cx="24" cy="30" r="5" fill="{l}" stroke="{INK}" stroke-width="2.2"/>'
                f'<path d="M20 14h8l10 14H10z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>',
                'M24 38v6M14 36l-4 5M34 36l4 5'),
    # floor lamp: a tall pole, a drum shade and a round foot
    'floorlamp': (12, lambda f, l: f'<path d="M24 20v22" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>'
                  f'<ellipse cx="24" cy="44" rx="9" ry="2.6" fill="{f}" stroke="{INK}" stroke-width="2.2"/>'
                  f'<path d="M15 4h18l5 16H10z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
                  f'<path d="M17 8h6" stroke="{l}" stroke-width="2.2" stroke-linecap="round"/>',
                  'M4 14h3M41 14h3M6 24l3-2M42 24l-3-2'),
    # table lamp: a shade on a round pot
    'tablelamp': (16, lambda f, l: f'<path d="M14 44h20" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>'
                  f'<path d="M24 30c-6 0-8 5-6 10 1 2.4 2.6 4 6 4s5-1.6 6-4c2-5 0-10-6-10z" fill="{f}" stroke="{INK}" stroke-width="2.4"/>'
                  f'<path d="M24 24v6" stroke="{INK}" stroke-width="2.4"/>'
                  f'<path d="M15 8h18l5 16H10z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
                  f'<path d="M17 12h6" stroke="{l}" stroke-width="2.2" stroke-linecap="round"/>',
                  'M4 16h3M41 16h3M6 6l3 3M42 6l-3 3'),
    # spot: a small ceiling spot tipped to one side, with its beam
    'spot': (30, lambda f, l: f'<path d="M8 8h32" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>'
             f'<path d="M24 8v5" stroke="{INK}" stroke-width="2.6"/>'
             f'<path d="M17 13h14l-2 12H19z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
             f'<ellipse cx="24" cy="25" rx="5" ry="1.8" fill="{l}" stroke="{INK}" stroke-width="1.8"/>',
             'M24 31v8M17 30l-4 7M31 30l4 7'),
    # LED strip: a long rounded bar of little lights
    'strip': (24, lambda f, l: f'<rect x="4" y="19" width="40" height="10" rx="5" fill="{f}" stroke="{INK}" stroke-width="2.6"/>'
              + ''.join(f'<circle cx="{x}" cy="24" r="2" fill="{l}" stroke="{INK}" stroke-width="1.2"/>' for x in (11, 19, 27, 35)),
              'M11 33v5M19 33v5M27 33v5M35 33v5M11 15v-5M19 15v-5M27 15v-5M35 15v-5'),
    # wall light: a plate on the wall, an arm and an up-shade
    'wall': (18, lambda f, l: f'<rect x="4" y="20" width="7" height="16" rx="2" fill="{f}" stroke="{INK}" stroke-width="2.4"/>'
             f'<path d="M11 28h10c3 0 4-2 4-5" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/>'
             f'<path d="M15 22h20l-3-12H18z" fill="{f}" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round"/>'
             f'<path d="M20 13h5" stroke="{l}" stroke-width="2.2" stroke-linecap="round"/>',
             'M25 6V2M16 7l-2-3M34 7l2-3M40 14h4'),
}


def svg(body, w=48, h=48):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>\n'


def write(name, text):
    with open(os.path.join(OUT, name), 'w') as fh: fh.write(text)


for shape, (cy, draw, rays) in SHAPES.items():
    on = (GLOW.format(cy=round(cy / 48, 2), y=cy) + f'<path d="{rays}" stroke="#f0a020" stroke-width="2.6" stroke-linecap="round"/>'
          + draw(LIT, LIT2))
    off = draw(OFF, OFF2)
    unk = (f'<g opacity=".55">{draw(OFF, OFF2)}</g><circle cx="38" cy="38" r="8" fill="#fff" stroke="{INK}" stroke-width="2"/>'
           f'<text x="38" y="42.5" font-family="sans-serif" font-weight="700" font-size="12" text-anchor="middle" fill="{INK}">?</text>')
    write(f'light-{shape}-on.svg', svg(on))
    write(f'light-{shape}-off.svg', svg(off))
    write(f'light-{shape}-unknown.svg', svg(unk))

# smoke detector: a round ceiling detector seen from below, red light on alarm
det = lambda ring, led, extra='': svg(extra + f'<circle cx="24" cy="24" r="17" fill="#fbfbf8" stroke="{INK}" stroke-width="2.6"/>'
    f'<circle cx="24" cy="24" r="10" fill="none" stroke="{ring}" stroke-width="2" stroke-dasharray="2.5 2.5"/>'
    f'<circle cx="31" cy="17" r="2.6" fill="{led}" stroke="{INK}" stroke-width="1.2"/>')
write('smoke-det-ok.svg', det('#9aa6b2', '#5ccf6a'))
write('smoke-det-alarm.svg', det('#e0453a', '#ff3b30',
    '<circle cx="24" cy="24" r="23" fill="#ff5a4a" opacity=".35"><animate attributeName="r" values="18;23;18" dur="1s" repeatCount="indefinite"/></circle>'))
write('smoke-det-unknown.svg', svg('<g opacity=".5">' + det('#9aa6b2', '#c9ced4')[det('', '').index('>') + 1:-7] + '</g>'))

# a D-shaped robot (flat front), seen from above
write('vacuum-d.svg', svg(f'<path d="M6 10h36v18a18 18 0 0 1-36 0z" fill="#f1f3f6" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
    f'<path d="M6 16h36" stroke="{INK}" stroke-width="2"/><circle cx="24" cy="30" r="6" fill="#cfd8e3" stroke="{INK}" stroke-width="2"/>'
    f'<circle cx="24" cy="30" r="2" fill="#3a8be0"/>', 48, 48))
print('ok')
