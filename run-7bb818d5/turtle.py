"""Launchpad Academy's turtle: the same commands as Python's turtle module, drawn in the lab's Drawing panel.

The lab runs programs without a window, so this module doesn't open one. It remembers everything the turtles
do (lines, fills, dots, text, the background colour) and the lab replays it as an animation after the run.
The checks read the same record to see what a program drew.

Coordinates are the usual turtle ones: (0, 0) in the middle, x to the right, y up, heading 0 = east, and
left() turns anticlockwise. The canvas shows -300..300 both ways.
"""
import math
import sys

MAX_OPS = 60_000          # a drawing bigger than this stops being recorded (an endless loop, usually)

_ops = []                 # what was drawn, in order (see record())
_turtles = []
_bg = "white"
_colormode = 1.0
_truncated = False
_warned = set()
_title = None

_NAMED_OK = None          # colour names are checked by the browser; here we only reject obvious mistakes


class TurtleGraphicsError(Exception):
    pass


Terminator = TurtleGraphicsError


def _warn(key, msg):
    if key not in _warned:
        _warned.add(key)
        sys.stderr.write(f"(turtle) {msg}\n")


def _op(*a):
    global _truncated
    if len(_ops) >= MAX_OPS:
        if not _truncated:
            _truncated = True
            _warn("trunc", f"Stopped recording after {MAX_OPS} drawing steps. Is there a loop that never ends?")
        return
    _ops.append(list(a))


def _color(c, *rest):
    """Any turtle colour (a name, '#rrggbb', or r, g, b) as a string the browser understands."""
    if rest:
        c = (c, *rest)
    if isinstance(c, str):
        c = c.strip()
        if not c:
            raise TurtleGraphicsError("bad color string: ''")
        return c
    if isinstance(c, (tuple, list)) and len(c) == 3:
        try:
            r, g, b = (float(v) for v in c)
        except (TypeError, ValueError):
            raise TurtleGraphicsError(f"bad color sequence: {c!r}")
        if _colormode == 1.0:
            if not all(0 <= v <= 1 for v in (r, g, b)):
                raise TurtleGraphicsError(f"bad color sequence: {c!r} (with colormode 1.0 the numbers go from 0 to 1;"
                                          " call turtle.colormode(255) to use 0 to 255)")
            r, g, b = r * 255, g * 255, b * 255
        elif not all(0 <= v <= 255 for v in (r, g, b)):
            raise TurtleGraphicsError(f"bad color sequence: {c!r} (each number must be from 0 to 255)")
        return "#%02x%02x%02x" % (round(r), round(g), round(b))
    raise TurtleGraphicsError(f"bad color: {c!r}")


def _num(v, what="distance"):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise TypeError(f"the {what} must be a number, not {type(v).__name__} ({v!r})")
    return float(v)


class Vec2D(tuple):
    def __new__(cls, x, y):
        return tuple.__new__(cls, (x, y))

    def __add__(self, o):
        return Vec2D(self[0] + o[0], self[1] + o[1])

    def __sub__(self, o):
        return Vec2D(self[0] - o[0], self[1] - o[1])

    def __abs__(self):
        return math.hypot(*self)

    def __repr__(self):
        return "(%.2f,%.2f)" % self


class Turtle:
    def __init__(self, shape="classic", visible=True):
        self._id = len(_turtles)
        _turtles.append(self)
        self._x = self._y = 0.0
        self._h = 0.0
        self._down = True
        self._pen = "black"
        self._fill = "black"
        self._width = 1.0
        self._visible = visible
        self._shape = shape
        self._filling = None          # [index of the first op, points] while between begin_fill and end_fill
        self._speed = 3
        self._step = 0

    # ---------------------------------------------------------------- moving
    def _moveto(self, x, y):
        x0, y0 = self._x, self._y
        self._x, self._y = x, y
        if self._down:
            _op("L", round(x0, 3), round(y0, 3), round(x, 3), round(y, 3), self._pen, self._width, self._id,
                round(self._h, 3))
        else:
            _op("M", round(x, 3), round(y, 3), self._id, round(self._h, 3))
        if self._filling is not None:
            self._filling[1].append((round(x, 3), round(y, 3)))

    def forward(self, distance):
        d = _num(distance)
        a = math.radians(self._h)
        self._moveto(self._x + d * math.cos(a), self._y + d * math.sin(a))

    fd = forward

    def backward(self, distance):
        self.forward(-_num(distance))

    back = bk = backward

    def left(self, angle):
        self._h = (self._h + _num(angle, "angle")) % 360
        _op("H", round(self._h, 3), self._id)

    lt = left

    def right(self, angle):
        self.left(-_num(angle, "angle"))

    rt = right

    def setheading(self, to_angle):
        self._h = _num(to_angle, "angle") % 360
        _op("H", round(self._h, 3), self._id)

    seth = setheading

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._moveto(_num(x, "x"), _num(y, "y"))

    setpos = setposition = goto

    def setx(self, x):
        self._moveto(_num(x, "x"), self._y)

    def sety(self, y):
        self._moveto(self._x, _num(y, "y"))

    def home(self):
        self._moveto(0.0, 0.0)
        self.setheading(0)

    def teleport(self, x=None, y=None, fill_gap=False):
        down = self._down
        self._down = False
        self._moveto(self._x if x is None else _num(x, "x"), self._y if y is None else _num(y, "y"))
        self._down = down

    def circle(self, radius, extent=None, steps=None):
        """The same polygon real turtle draws: the centre is `radius` to the turtle's left."""
        radius = _num(radius, "radius")
        extent = 360.0 if extent is None else _num(extent, "extent")
        if steps is None:
            frac = abs(extent) / 360
            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)
        steps = max(1, int(steps))
        w = extent / steps
        w2 = 0.5 * w
        length = 2.0 * radius * math.sin(math.radians(w2))
        if radius < 0:
            length, w, w2 = -length, -w, -w2
        self._h = (self._h + w2) % 360
        for _ in range(steps):
            self.forward(length)
            self._h = (self._h + w) % 360
        self._h = (self._h - w2) % 360
        _op("H", round(self._h, 3), self._id)

    def dot(self, size=None, *color):
        size = max(self._width + 4, self._width * 2) if size is None else _num(size, "size")
        col = _color(*color) if color else self._pen
        _op("D", round(self._x, 3), round(self._y, 3), size, col, self._id)

    def stamp(self):
        _op("S", round(self._x, 3), round(self._y, 3), round(self._h, 3), self._pen, self._fill, self._id)
        return len(_ops)

    def write(self, arg, move=False, align="left", font=("Arial", 8, "normal")):
        f = tuple(font) + ("Arial", 8, "normal")[len(font):]
        _op("W", round(self._x, 3), round(self._y, 3), str(arg), self._pen, str(align), f[1], str(f[0]),
            str(f[2]), self._id)

    # ---------------------------------------------------------------- pen
    def penup(self):
        self._down = False

    pu = up = penup

    def pendown(self):
        self._down = True

    pd = down = pendown

    def isdown(self):
        return self._down

    def pensize(self, width=None):
        if width is None:
            return self._width
        self._width = max(0.0, _num(width, "pen size"))

    width = pensize

    def pencolor(self, *args):
        if not args:
            return self._pen
        self._pen = _color(*args)

    def fillcolor(self, *args):
        if not args:
            return self._fill
        self._fill = _color(*args)

    def color(self, *args):
        if not args:
            return self._pen, self._fill
        if len(args) == 1:
            self._pen = self._fill = _color(args[0])
        elif len(args) == 2:
            self._pen, self._fill = _color(args[0]), _color(args[1])
        elif len(args) == 3:
            self._pen = self._fill = _color(*args)
        else:
            raise TurtleGraphicsError("color() takes one colour, or a pen colour and a fill colour")

    def begin_fill(self):
        self._filling = [len(_ops), [(round(self._x, 3), round(self._y, 3))]]

    def end_fill(self):
        if self._filling is None:
            return
        at, pts = self._filling
        self._filling = None
        if len(pts) > 2:
            _op("F", at, pts, self._fill, self._id)

    def filling(self):
        return self._filling is not None

    def speed(self, s=None):
        if s is None:
            return self._speed
        names = {"fastest": 0, "fast": 10, "normal": 6, "slow": 3, "slowest": 1}
        s = names.get(s, s) if isinstance(s, str) else s
        s = int(round(_num(s, "speed")))
        self._speed = s if 0 <= s <= 10 else 0
        _op("P", self._speed, self._id)

    # ---------------------------------------------------------------- state
    def hideturtle(self):
        self._visible = False
        _op("V", 0, self._id)

    ht = hideturtle

    def showturtle(self):
        self._visible = True
        _op("V", 1, self._id)

    st = showturtle

    def isvisible(self):
        return self._visible

    def shape(self, name=None):
        if name is None:
            return self._shape
        self._shape = str(name)
        _op("K", self._shape, self._id)

    def shapesize(self, *a, **k):
        pass

    turtlesize = shapesize

    def position(self):
        return Vec2D(self._x, self._y)

    pos = position

    def xcor(self):
        return self._x

    def ycor(self):
        return self._y

    def heading(self):
        return self._h

    def distance(self, x, y=None):
        if y is None:
            x, y = x.pos() if isinstance(x, Turtle) else x
        return math.hypot(x - self._x, y - self._y)

    def towards(self, x, y=None):
        if y is None:
            x, y = x.pos() if isinstance(x, Turtle) else x
        return math.degrees(math.atan2(y - self._y, x - self._x)) % 360

    def clear(self):
        _op("C", self._id)

    def reset(self):
        _op("C", self._id)
        self._x = self._y = self._h = 0.0
        self._down, self._pen, self._fill, self._width = True, "black", "black", 1.0
        _op("M", 0, 0, self._id, 0)

    def getscreen(self):
        return _screen

    def onclick(self, *a, **k):
        _events()

    onrelease = ondrag = onclick

    def _state(self):
        return {"x": round(self._x, 3), "y": round(self._y, 3), "h": round(self._h, 3), "visible": self._visible,
                "pen": self._pen, "fill": self._fill, "shape": self._shape}


RawTurtle = Pen = Turtle


def _events():
    _warn("events", "Keyboard and mouse events don't work in the lab: the drawing is shown after the program ends.")


class _Screen:
    def bgcolor(self, *args):
        global _bg
        if not args:
            return _bg
        _bg = _color(*args)
        _op("B", _bg)

    def title(self, t):
        global _title
        _title = str(t)

    def setup(self, *a, **k):
        pass

    def screensize(self, *a, **k):
        return (600, 600)

    def setworldcoordinates(self, *a):
        _warn("world", "setworldcoordinates isn't supported in the lab; the canvas is always -300..300.")

    def tracer(self, *a, **k):
        pass

    def update(self):
        pass

    def delay(self, *a):
        pass

    def colormode(self, mode=None):
        return colormode(mode)

    def window_width(self):
        return 600

    def window_height(self):
        return 600

    def textinput(self, title, prompt):
        return input(f"{prompt} ")

    def numinput(self, title, prompt, default=None, minval=None, maxval=None):
        return float(input(f"{prompt} "))

    def listen(self, *a):
        pass

    def onkey(self, *a, **k):
        _events()

    onkeypress = onkeyrelease = onclick = onscreenclick = ontimer = onkey

    def mainloop(self):
        pass

    done = exitonclick = bye = mainloop

    def clear(self):
        _op("C", -1)

    clearscreen = resetscreen = clear

    def turtles(self):
        return list(_turtles)

    def register_shape(self, *a, **k):
        pass

    addshape = register_shape


_screen = _Screen()


def Screen():
    return _screen


def colormode(mode=None):
    global _colormode
    if mode is None:
        return 255 if _colormode == 255 else 1.0
    if mode not in (1, 1.0, 255):
        raise TurtleGraphicsError("colormode must be 1.0 or 255")
    _colormode = 255 if mode == 255 else 1.0


def mode(m=None):
    return "standard"


def degrees(fullcircle=360.0):
    if fullcircle != 360:
        _warn("deg", "Only degrees (a full turn = 360) are supported in the lab.")


# ---------------------------------------------------------------- the module-level turtle
_default = None


def getturtle():
    global _default
    if _default is None:
        _default = Turtle()
    return _default


getpen = getturtle


def _forward_to_default(name):
    def f(*a, **k):
        return getattr(getturtle(), name)(*a, **k)
    f.__name__ = name
    return f


for _n in ("forward fd backward back bk left lt right rt setheading seth goto setpos setposition setx sety home "
           "teleport circle dot stamp write penup pu up pendown pd down isdown pensize width pencolor fillcolor color "
           "begin_fill end_fill filling speed hideturtle ht showturtle st isvisible shape shapesize turtlesize "
           "position pos xcor ycor heading distance towards clear reset onclick onrelease ondrag").split():
    globals()[_n] = _forward_to_default(_n)

for _n in ("bgcolor title setup screensize setworldcoordinates tracer update delay window_width window_height "
           "textinput numinput listen onkey onkeypress onkeyrelease onscreenclick ontimer mainloop done "
           "exitonclick bye clearscreen resetscreen turtles register_shape addshape").split():
    globals()[_n] = getattr(_screen, _n)


# ---------------------------------------------------------------- for the lab and the checks
def record():
    """Everything drawn so far, for the lab's Drawing panel.

    ops: ["L", x1, y1, x2, y2, colour, width, turtle, heading]  a line
         ["M", x, y, turtle, heading]                           a move with the pen up
         ["H", heading, turtle]                                 a turn
         ["F", first op index, points, colour, turtle]           a filled shape
         ["D", x, y, size, colour, turtle]                      a dot
         ["W", x, y, text, colour, align, size, font, style, turtle]
         ["S", x, y, heading, pen, fill, turtle]                a stamp
         ["B", colour] background; ["C", turtle or -1] clear; ["P", speed, turtle]; ["V", 0/1, turtle];
         ["K", shape, turtle]
    """
    return {"ops": _ops, "turtles": [t._state() for t in _turtles], "bg": _bg, "truncated": _truncated,
            "title": _title}


def used():
    return bool(_ops) or bool(_turtles) or _bg != "white"


def _reset_all():
    """Forget every turtle and drawing (the checks run a program several times in one process)."""
    global _bg, _colormode, _truncated, _default, _title
    _ops.clear()
    _turtles.clear()
    _warned.clear()
    _bg, _colormode, _truncated, _default, _title = "white", 1.0, False, None, None


__all__ = ["Turtle", "RawTurtle", "Pen", "Screen", "Vec2D", "Terminator", "TurtleGraphicsError", "colormode", "mode",
           "degrees", "getturtle", "getpen",
           *("forward fd backward back bk left lt right rt setheading seth goto setpos setposition setx sety home "
             "teleport circle dot stamp write penup pu up pendown pd down isdown pensize width pencolor fillcolor "
             "color begin_fill end_fill filling speed hideturtle ht showturtle st isvisible shape shapesize "
             "turtlesize position pos xcor ycor heading distance towards clear reset onclick onrelease ondrag "
             "bgcolor title setup screensize setworldcoordinates tracer update delay window_width window_height "
             "textinput numinput listen onkey onkeypress onkeyrelease onscreenclick ontimer mainloop done "
             "exitonclick bye clearscreen resetscreen turtles register_shape addshape").split()]
