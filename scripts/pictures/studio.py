"""Photographs a posed body and its equipment. Light comes from a hundred or more directions, each with its own shadow, which
is what makes soft shadows and smooth shading, and the camera shakes by less than a pixel between them, which smooths the edges."""
import moderngl
import numpy as np
from shapes import unit, v

YAW, PITCH, FAR = np.radians(38), np.radians(13), 9.
VIEW = np.array([  # rows: right, up, towards the viewer
    [np.cos(YAW), 0, -np.sin(YAW)],
    [-np.sin(YAW) * np.sin(PITCH), np.cos(PITCH), -np.cos(YAW) * np.sin(PITCH)],
    [np.sin(YAW) * np.cos(PITCH), np.sin(PITCH), np.cos(YAW) * np.cos(PITCH)]])
SHADOW, TOGETHER = 1536, 4

COMMON = '''#version 410
#define LIGHTS 4
uniform mat4 light[LIGHTS]; uniform vec3 way[LIGHTS]; uniform vec3 power[LIGHTS];
uniform sampler2DShadow dark0, dark1, dark2, dark3;
uniform vec3 eye;
float seen(int i, vec3 p, vec3 n) {
    vec4 q = light[i] * vec4(p + n * .004 + way[i] * .003, 1.);
    if (any(greaterThan(abs(q.xyz), vec3(.999)))) return 1.;
    vec3 u = q.xyz * .5 + .5;
    return i == 0 ? texture(dark0, u) : i == 1 ? texture(dark1, u) : i == 2 ? texture(dark2, u) : texture(dark3, u);
}
'''
SOLID = '''
in vec3 at, facing, base; in vec2 kind; out vec4 color;
vec3 studio(vec3 d, float rough) {
    // What a shiny surface reflects: a pale room with two long lamps.
    float up = d.y * .5 + .5;
    vec3 c = mix(vec3(.16, .165, .18), vec3(.62, .64, .68), smoothstep(.2, .9, up));
    float wide = .12 + rough * .5;
    c += 2.2 * exp(-pow((dot(d, normalize(vec3(.35, .75, .55))) - 1.) / wide, 2.) * 1.6);
    c += 1.1 * exp(-pow((dot(d, normalize(vec3(-.75, .25, .6))) - 1.) / wide, 2.) * 2.5);
    return c;
}
void main() {
    vec3 n = normalize(facing), e = normalize(eye - at);
    if (dot(n, e) < 0.) n = -n;
    float metal = kind.x, rough = kind.y;
    vec3 f0 = mix(vec3(.045), base, metal), sum = vec3(0.);
    float open = 0.;
    for (int i = 0; i < LIGHTS; i++) {
        float c = dot(n, way[i]);
        if (c <= 0.) continue;
        float s = seen(i, at, n);
        open += s * .5 * c;
        vec3 h = normalize(way[i] + e);
        float a = rough * rough + .02, nh = max(dot(n, h), 0.), g = a / (3.1416 * pow(nh * nh * (a * a - 1.) + 1., 2.) + 1e-4) * a;
        vec3 f = f0 + (1. - f0) * pow(1. - max(dot(h, e), 0.), 5.);
        sum += power[i] * s * c * (base * (1. - metal) + f * min(g, 14.) * .25 * (1. - metal * .6));
    }
    float rim = pow(1. - max(dot(n, e), 0.), 5.);
    vec3 mirror = studio(reflect(-e, n), rough) * mix(f0, vec3(1.), rim * (1. - rough) * .7) * (metal > .5 ? 1. : .35 * (1. - rough));
    color = vec4(sum + mirror * (.35 + .65 * min(open * 2., 1.)) / float(ROUNDS), 1.);
}
'''
BODY = '''
in vec3 at, facing, home; in vec3 mark; in vec2 work; out vec4 color;
// mark: distance to the nearest line between muscles in cm, fibre number, and whether it is muscle at all.
// work: 1 for the muscles an exercise is for, and 1 for those that help.
void main() {
    vec3 n = normalize(facing), e = normalize(eye - at);
    if (dot(n, e) < 0.) n = -n;
    float worked = max(work.x, work.y);
    vec3 plain = vec3(.50, .485, .47), main_ = vec3(.70, .030, .022), helps = vec3(.78, .24, .15);
    vec3 base = plain;
    // Short, tight shorts.
    float leg = home.y - 71. + 1.6 * sin(home.x * .35);
    float waist = 101.5 - home.y - .012 * home.z * home.z;
    float cloth = abs(home.x) < 27. ? smoothstep(-.12, .12, min(leg, waist)) : 0.;
    base = mix(base, vec3(.060, .063, .070), cloth);
    float band = cloth * smoothstep(3.1, 2.9, waist) ;
    float hem = cloth * smoothstep(1.3, 1.1, leg);
    base = mix(base, vec3(.030, .031, .034), max(band, hem) * .9);
    float line = 1. - smoothstep(.02, .28, mark.x);
    float stripe = cos(mark.y * 6.28318);
    vec3 red = mix(helps, main_, step(.5, work.x));
    red *= 1. + .16 * stripe * smoothstep(.1, .5, mark.x);
    // On the shorts it shows as a tint, so they always look like shorts.
    float glow = worked * smoothstep(.0, .22, mark.x);
    base = mix(base, mix(red, red * .30 + .012, cloth), glow * (1. - max(band, hem)));
    base *= 1. - line * mark.z * mix(.34, .12, cloth);
    vec3 sum = vec3(0.);
    float rough = mix(.48, .75, cloth);
    for (int i = 0; i < LIGHTS; i++) {
        float raw = dot(n, way[i]), c = max(raw, 0.);
        // A little light carries on under the skin.
        float wrap = max((raw + .18) / 1.18, 0.) * .5 + c * .5;
        if (wrap <= 0.) continue;
        float s = seen(i, at, n);
        vec3 h = normalize(way[i] + e);
        float a = rough * rough, nh = max(dot(n, h), 0.), g = a * a / (3.1416 * pow(nh * nh * (a * a - 1.) + 1., 2.));
        float f = .04 + .96 * pow(1. - max(dot(h, e), 0.), 5.);
        sum += power[i] * s * (base * mix(c, wrap, .5) + f * min(g, 6.) * .25 * c);
    }
    color = vec4(sum, 1.);
}
'''
FLOOR = '''
in vec3 at; out vec4 color;
void main() {
    // Only shadows show: the floor is as bright as the wall behind it.
    float lit = 0., all_ = 0.;
    for (int i = 0; i < LIGHTS; i++) {
        float c = max(way[i].y, 0.) * dot(power[i], vec3(.333));
        all_ += c;
        lit += c * seen(i, at, vec3(0., 1., 0.));
    }
    color = vec4(lit, all_, 0., 1.);
}
'''


def spread(n, seed=.5):
    """n points spread evenly over a unit square."""
    i = np.arange(n) + .5
    return np.stack([i / n, (i * .61803398875 + seed) % 1], 1)


def lamps(rounds):
    """Directions and strengths: a big lamp up to the left, a softer one from behind, a pale sky and light bounced off the floor."""
    out = []
    total = rounds * TOGETHER

    def lamp(share, towards, wide, power):
        n = max(int(total * share), 1)
        m = np.linalg.svd(unit(v(*towards))[None])[2]
        for r, a in spread(n):
            c = 1 - r * (1 - np.cos(np.radians(wide)))
            s = np.sqrt(1 - c * c)
            d = m[0] * np.sign(m[0] @ v(*towards)) * c + (m[1] * np.cos(a * 6.28318) + m[2] * np.sin(a * 6.28318)) * s
            out.append((unit(d), np.array(power, float) / n))
    lamp(.36, (.50, .85, .62), 17, (1.75, 1.70, 1.62))
    lamp(.10, (-.75, .55, -.35), 20, (.85, .90, 1.0))
    # The sky and the floor.
    n = total - len(out)
    for r, a in spread(n, .2):
        y = 1 - 1.55 * r
        s = np.sqrt(1 - y * y)
        glow = .85 if y > 0 else .38
        out.append((v(np.cos(a * 6.28318) * s, y, np.sin(a * 6.28318) * s), np.array([.97, .99, 1.04]) * glow * 1.8 / n))
    # Mixed, so that every round has some of each.
    order = np.argsort((np.arange(total) * .61803398875) % 1)
    return [out[i] for i in order]


class Studio:
    shared = None

    def __init__(self, size, rounds=40):
        self.size, self.rounds = size, rounds
        # One for all sizes: with several, drawing for one would end up in another.
        Studio.shared = Studio.shared or moderngl.create_standalone_context(require=410)
        c = self.gl = Studio.shared
        c.enable(moderngl.DEPTH_TEST)
        head = COMMON.replace('#define LIGHTS 4', f'#define LIGHTS {TOGETHER}\n#define ROUNDS {rounds}')
        through = '#version 410\nuniform mat4 camera; in vec3 p, n; '
        self.body = c.program(vertex_shader=through + '''in vec3 h, m; in vec2 w; out vec3 at, facing, home, mark; out vec2 work;
            void main() { at = p; facing = n; home = h; mark = m; work = w; gl_Position = camera * vec4(p, 1.); }''', fragment_shader=head + BODY)
        self.solid = c.program(vertex_shader=through + '''in vec3 b; in vec2 k; out vec3 at, facing, base; out vec2 kind;
            void main() { at = p; facing = n; base = b; kind = k; gl_Position = camera * vec4(p, 1.); }''', fragment_shader=head + SOLID)
        self.floor = c.program(vertex_shader='#version 410\nuniform mat4 camera; in vec3 p; out vec3 at; void main() { at = p; gl_Position = camera * vec4(p, 1.); }', fragment_shader=head + FLOOR)
        self.cast = c.program(vertex_shader='#version 410\nuniform mat4 camera; in vec3 p; void main() { gl_Position = camera * vec4(p, 1.); }', fragment_shader='#version 410\nvoid main() {}')
        flat = '#version 410\nin vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }'
        self.copy = c.program(vertex_shader=flat, fragment_shader='#version 410\nuniform sampler2D from; in vec2 uv; out vec4 color; void main() { color = texture(from, uv); }')
        self.square = c.buffer(np.array([-1, -1, 3, -1, -1, 3], 'f4').tobytes())
        self.blit = c.vertex_array(self.copy, [(self.square, '2f', 'p')])
        self.maps = [c.depth_texture((SHADOW, SHADOW)) for _ in range(TOGETHER)]
        for m in self.maps:
            m.compare_func = '<='
            m.repeat_x = m.repeat_y = False
        self.dark = [c.framebuffer(depth_attachment=m) for m in self.maps]
        depth = c.depth_renderbuffer((size, size))
        self.shots = [c.framebuffer([c.texture((size, size), 4, dtype='f2')], depth) for _ in range(2)]
        self.sums = [c.framebuffer([c.texture((size, size), 4, dtype='f4')]) for _ in range(2)]
        self.lamps = lamps(rounds)
        self.floor_buffer = c.buffer(np.array([[-9, 0, -9], [9, 0, -9], [-9, 0, 9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]], 'f4').tobytes())

    def draw(self, body, gear, frame, floor=True):
        """body: (points, normals, home, marks, work, triangles). gear: (points, normals, colours, kinds, triangles) or None. frame: middle and half-width at that distance."""
        c = self.gl
        made = []

        def buffer(a, kind='f4'):
            made.append(c.buffer(np.ascontiguousarray(a, kind).tobytes()))
            return made[-1]
        p, n, home, marks, work, tri = body
        points, index = buffer(p), buffer(tri, 'i4')
        whole = [c.vertex_array(self.body, [(points, '3f', 'p'), (buffer(n), '3f', 'n'), (buffer(home), '3f', 'h'), (buffer(marks), '3f', 'm'), (buffer(work), '2f', 'w')], index)]
        casts = [c.vertex_array(self.cast, [(points, '3f', 'p')], index)]
        everything = p
        if gear is not None:
            q, m, colours, kinds, tri2 = gear
            points2, index2 = buffer(q), buffer(tri2, 'i4')
            whole.append(c.vertex_array(self.solid, [(points2, '3f', 'p'), (buffer(m), '3f', 'n'), (buffer(colours), '3f', 'b'), (buffer(kinds), '2f', 'k')], index2))
            casts.append(c.vertex_array(self.cast, [(points2, '3f', 'p')], index2))
            everything = np.concatenate([p, q])
        ground = c.vertex_array(self.floor, [(self.floor_buffer, '3f', 'p')])
        middle, half = frame
        eye = middle + VIEW[2] * FAR
        lo, hi = everything.min(0), everything.max(0)
        centre, radius = (lo + hi) / 2, np.linalg.norm(hi - lo) / 2 + .05
        for s in self.sums:
            s.clear()
        for r in range(self.rounds):
            batch, maps = self.lamps[r * TOGETHER:(r + 1) * TOGETHER], []
            for k, (d, _) in enumerate(batch):
                side = unit(np.cross(v(0, 1, 0) if abs(d[1]) < .95 else v(1, 0, 0), d))
                m = np.stack([side, np.cross(d, side), -d]) / radius
                m = np.block([[m, -(m @ centre)[:, None]], [np.zeros((1, 3)), np.ones((1, 1))]])
                maps.append(m)
                self.dark[k].use()
                self.dark[k].clear(depth=1.)
                self.cast['camera'].write(m.T.astype('f4').tobytes())
                for a in casts:
                    a.render()
                self.maps[k].use(k)
            # The camera, nudged by part of a pixel.
            jx, jy = (spread(self.rounds)[r] - .5) * 2 / self.size * 1.15
            tight = half / FAR
            see = np.eye(4)
            see[:3, :3], see[:3, 3] = VIEW, -VIEW @ eye
            near, far = FAR - 5, FAR + 9
            lens = np.array([[1 / tight, 0, -jx, 0], [0, 1 / tight, -jy, 0], [0, 0, -(far + near) / (far - near), -2 * far * near / (far - near)], [0, 0, -1, 0]])
            camera = (lens @ see).T.astype('f4').tobytes()
            for prog in (self.body, self.solid, self.floor):
                prog['camera'].write(camera)
                prog['light'].write(b''.join(m.T.astype('f4').tobytes() for m in maps))
                prog['way'].write(np.array([d for d, _ in batch], 'f4').tobytes())
                prog['power'].write(np.array([w for _, w in batch], 'f4').tobytes())
                for k in range(TOGETHER):
                    prog[f'dark{k}'].value = k
                if 'eye' in prog:
                    prog['eye'].write(eye.astype('f4').tobytes())
            for shot, sum_, things in ((self.shots[0], self.sums[0], whole), (self.shots[1], self.sums[1], [ground] if floor else [])):
                shot.use()
                shot.clear()
                for a in things:
                    a.render()
                sum_.use()
                c.disable(moderngl.DEPTH_TEST)
                c.enable(moderngl.BLEND)
                c.blend_func = moderngl.ONE, moderngl.ONE
                shot.color_attachments[0].use(9)
                self.copy['from'].value = 9
                self.blit.render()
                c.disable(moderngl.BLEND)
                c.enable(moderngl.DEPTH_TEST)
        things, under = (np.frombuffer(s.read(components=4, dtype='f4'), 'f4').reshape(self.size, self.size, 4)[::-1] for s in self.sums)
        for a in (*whole, *casts, ground, *made):
            a.release()
        return self.develop(things, under)

    def develop(self, things, under):
        """From light to a picture."""
        assert np.isfinite(things).all() and np.isfinite(under).all(), 'The graphics card returned nonsense'
        size = self.size
        y, x = np.mgrid[0:size, 0:size] / (size - 1) - .5
        far = np.sqrt((x * 1.05) ** 2 + ((y - .02) * .95) ** 2)
        wall = np.array([.665, .685, .725])[None, None] * (1.16 - .55 * np.clip(far, 0, 1)[..., None] ** 1.6)
        lit = np.where(under[..., 1:2] > 1e-6, under[..., :1] / np.maximum(under[..., 1:2], 1e-6), 1)
        # Shadows fade away towards the edges of the picture, so nothing looks cut off.
        fade = np.clip((.5 - np.maximum(np.abs(x), np.abs(y))) / .07, 0, 1)[..., None]
        back = wall * (1 - (1 - lit) * .82 * fade)
        cover = things[..., 3:] / self.rounds
        c = things[..., :3] * 1.02
        c = c * (1 + c * .12) / (1 + c * .52)
        c = c + back * (1 - cover)
        c = np.clip(c, 0, 1)
        c = np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
        return (c * 255 + .5).astype(np.uint8)
