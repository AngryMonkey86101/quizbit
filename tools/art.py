"""Draw the original low-resolution artwork. Run from the project directory."""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public" / "art"
OUT.mkdir(exist_ok=True, parents=True)
rng = random.Random(64)


def blend(a, b, t):
    a, b = bytes.fromhex(a), bytes.fromhex(b)
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def field(size, base, glow, center):
    im = Image.new("RGB", size)
    px = im.load()
    w, h = size
    for y in range(h):
        for x in range(w):
            dist = math.hypot((x / w - center[0]) * 1.65, (y / h - center[1]) * .72)
            px[x, y] = blend(base, glow, max(0, 1 - dist) ** 1.3)
    return im


def stars(d, w, h, count, palette):
    for i in range(count):
        x, y = rng.randrange(w), rng.randrange(h)
        c = rng.choice(palette)
        d.point((x, y), c)
        if i % 11 == 0:
            d.line((x - 2, y, x + 2, y), c)
            d.line((x, y - 2, x, y + 2), c)


def ridge(d, w, h, mid, step, spread, color):
    pts = [(0, h), (0, mid)]
    for x in range(0, w + step, step):
        y = mid + rng.randint(-spread, spread)
        pts.extend([(x, pts[-1][1]), (x, y)])
    d.polygon(pts + [(w, h)], fill=color)


def hero():
    w, h = 620, 160
    im = field((w, h), "191627", "61398a", (.78, .56))
    d = ImageDraw.Draw(im)
    stars(d, w, 125, 290, ["#937cba", "#614580", "#cdb4e3", "#754f99"])
    # Banded magenta moon behind the cabinet.
    for y in range(-39, 40):
        if y > 4 and y % 8 < 2:
            continue
        span = int(math.sqrt(39**2 - y*y))
        d.line((486-span, 63+y, 486+span, 63+y), fill=blend("ba82d6", "8851a8", (y+39)/78))
    for x,y,length in [(360,24,18),(550,38,10),(425,14,9),(574,65,21),(315,77,8)]:
        d.line((x,y,x+length,y-length//2), "#9974bc")
        d.rectangle((x,y,x+1,y+1),fill="#dac5ee")
    ridge(d,w,h,107,9,10,"#453058")
    # Distant skyline, antennas and illuminated windows.
    for i in range(92):
        x = rng.randrange(w); y = rng.randrange(82,119); bw = rng.randrange(3,10)
        d.rectangle((x,y,x+bw,123),fill="#31223f")
        if i%4==0:
            d.line((x+1,y-6,x+1,y),fill="#372541")
        for wy in range(y+3,119,4):
            for wx in range(x+2,x+bw-1,3):
                if rng.random()<.42: d.point((wx,wy),fill="#966898")
    ridge(d,w,h,120,7,5,"#201a33")
    d.rectangle((0,129,w,h),fill="#241a36")
    for x in range(-600,1100,40):
        d.line((475+(x-475)*.12,126,x,h+16),fill="#463052")
    for y in [128,131,136,144,157]: d.line((0,y,w,y),fill="#4e315d")
    d.ellipse((391,139,513,153),fill="#181324")
    # Arcade machine, visible right side with stepped trim.
    def p(pts,c): d.polygon(pts, fill=c)
    p([(420,21),(470,17),(492,23),(491,37),(485,40),(488,69),(498,82),(498,90),(491,92),(489,141),(442,150),(412,142),(413,94),(405,92),(405,82),(413,73),(411,47),(416,40)], "#100d20")
    p([(423,23),(469,20),(487,25),(481,38),(430,44),(414,38)], "#b786fa")
    p([(418,25),(464,20),(470,23),(465,35),(415,40)], "#7655aa")
    p([(421,26),(463,22),(461,32),(417,36)], "#211932")
    for j in range(5):
        x=423+j*7; y=27-j//2
        d.rectangle((x,y,x+3,y+3),fill=["#9be9d2","#bdf77d","#dcf69e"][j%3])
        d.line((x-1,y+5,x+4,y+5), fill="#589e90")
    p([(468,21),(489,25),(486,38),(481,40),(485,67),(495,82),(494,88),(487,91),(485,139),(461,145),(462,91),(471,86),(467,76),(462,66),(459,43),(466,36)], "#563b85")
    p([(472,24),(486,27),(483,36),(478,38),(481,66),(491,82),(487,84),(477,71),(471,65),(467,42)], "#835cb7")
    p([(473,46),(478,47),(482,68),(489,80),(483,77),(476,64)], "#ac81e0")
    p([(417,42),(461,37),(465,66),(413,74)], "#8270ac")
    p([(419,44),(458,39),(460,64),(416,70)], "#151625")
    p([(422,47),(454,43),(456,61),(420,66)], "#2b6b82")
    p([(424,48),(452,45),(453,59),(422,63)], "#49a4ad")
    p([(425,49),(451,46),(451,58),(423,61)], "#173144")
    for x,y in [(426,53),(432,50),(445,52),(449,48),(427,58),(445,56)]: d.point((x,y),fill="#62ddcb")
    p([(437,50),(439,54),(442,56),(440,57),(438,56),(435,58),(433,58),(435,54)], "#d4ffbc")
    d.line((436,58,435,60),fill="#50e5da")
    p([(413,76),(465,68),(475,83),(408,90),(408,83)], "#a27bd0")
    p([(411,81),(464,73),(471,81),(410,87)], "#58456f")
    d.rectangle((423,77,425,82), fill="#171326")
    d.rectangle((422,74,426,77), fill="#e1708a"); d.point((423,74),fill="#ffb5a4")
    for x,y,c in [(444,78,"#b6f995"),(450,77,"#63ddd5"),(457,76,"#f298ba")]:
        d.rectangle((x,y,x+3,y+1), fill=c)
    p([(407,89),(472,82),(472,87),(409,95)], "#785799")
    p([(417,96),(463,90),(460,143),(417,137)], "#422d60")
    p([(419,98),(458,93),(456,139),(420,135)], "#332444")
    p([(420,98),(423,98),(423,133),(420,134)], "#765591")
    p([(460,91),(488,87),(483,138),(460,143)], "#50346f")
    p([(476,95),(483,93),(479,128),(472,135)], "#70518c")
    d.rectangle((434,103,443,116),fill="#1b1729")
    d.rectangle((436,106,441,107),fill="#eeb178")
    d.rectangle((437,110,440,113),fill="#685975")
    # Dark gradient behind copy, preserving the illustrated skyline at right.
    veil = Image.new("RGBA",im.size)
    vd=ImageDraw.Draw(veil)
    for x in range(w):
        alpha=int(232*max(0,min(1,(363-x)/260)))
        vd.line((x,0,x,h),fill=(24,21,35,alpha))
    Image.alpha_composite(im.convert("RGBA"),veil).convert("RGB").save(OUT/"arcade.png")


def card(kind, base, glow, accent):
    w,h=210,90
    im=field((w,h),base,glow,(.56,.64)); d=ImageDraw.Draw(im)
    stars(d,w,h,96,[accent,"#ad9bb1", "#88778e"])
    # Small atmospheric objects add depth at the edges of each scene.
    for x,y in [(26,57),(173,21),(183,56),(50,22)]:
        d.line((x-3,y,x+3,y),fill=accent); d.line((x,y-3,x,y+3),fill=accent)
    def p(pts,c): d.polygon(pts,fill=c)
    def box(x,y,X,Y,c): d.rectangle((x,y,X,Y),fill=c)
    if kind=="robot":
        for x,y in [(19,43),(163,43),(51,63),(143,16)]:
            d.line([(x,y),(x+11,y),(x+15,y-4),(x+22,y-4)],fill="#70548b"); box(x-1,y-1,x+1,y+1,"#9673ac")
        p([(65,86),(66,77),(79,68),(92,65),(120,65),(139,74),(144,86),(144,89),(64,89)],"#342642")
        p([(71,89),(73,78),(82,72),(90,72),(83,80),(80,89)],"#a397bd")
        p([(84,89),(87,75),(94,71),(117,70),(128,76),(133,89)],"#b8accd")
        box(95,75,117,78,"#625371"); box(100,81,114,86,"#43394f"); box(102,82,107,83,"#bfff83")
        box(101,13,104,28,"#c7ade0"); box(100,12,105,14,"#574466")
        box(98,8,106,13,"#b2f48b"); box(100,7,104,10,"#e7ffb8")
        p([(79,31),(85,25),(121,23),(129,27),(135,33),(134,57),(127,65),(89,69),(77,62),(74,55),(74,36)],"#33283f")
        p([(78,34),(86,27),(120,25),(128,29),(131,34),(131,55),(124,62),(88,66),(79,60)],"#b0a1c9")
        p([(80,33),(87,28),(118,26),(125,29),(120,32),(86,36)],"#e5d7ee")
        p([(123,32),(131,34),(131,55),(124,62),(120,60)],"#76658d")
        box(73,40,78,54,"#6e577f"); box(71,42,74,51,"#c6aedc")
        box(131,37,136,50,"#5d4974"); box(134,39,137,47,"#c8afdf")
        p([(82,39),(86,36),(119,33),(124,36),(124,51),(119,56),(87,59),(82,55)],"#5b4b6a")
        p([(84,40),(87,38),(118,35),(122,38),(121,50),(117,54),(88,57),(84,53)],"#1f242d")
        for x,y in [(89,43),(108,41)]:
            box(x,y,x+7,y+6,"#506d52"); box(x+1,y,x+6,y+4,"#beff99");box(x+2,y,x+4,y+1,"#ecffca")
        box(99,51,104,52,"#80b388");box(88,61,97,62,"#e8d9ef")
    elif kind=="film":
        for x,y in [(14,48),(165,46),(38,73)]: 
            d.arc((x,y,x+22,y+22),0,360,fill="#855c42"); d.arc((x+3,y+3,x+19,y+19),0,360,fill="#855c42")
        # Filmstrip curls behind a tilted slate.
        for i in range(94):
            x=59+i; y=int(67+12*math.sin(i/15))
            d.line((x,y,x,y+7),fill="#ba8759")
            if i%5<2: d.point((x,y+1),fill="#573b32");d.point((x,y+6),fill="#573b32")
        p([(75,42),(130,36),(134,74),(79,82)],"#452d28")
        p([(77,43),(127,37),(131,71),(81,77)],"#c18d65")
        p([(79,46),(126,40),(129,69),(83,74)],"#3d3535")
        p([(77,43),(129,37),(130,44),(78,50)],"#d9ac77")
        for x in range(80,124,13):
            y=43-(x-77)//9;p([(x,y),(x+7,y-1),(x+3,y+5),(x-3,y+6)],"#39343b")
        p([(72,34),(119,13),(125,20),(78,42)],"#503932")
        p([(73,32),(120,12),(123,18),(76,39)],"#ffdb99")
        for x in range(78,119,12):
            y=30-(x-78)*.42;p([(x,y),(x+6,y-3),(x+4,y+4),(x-2,y+7)],"#4e4240")
        for x,y,X,Y in [(85,57,120,53),(85,64,123,59),(86,68,101,66)]:
            d.line((x,y,X,Y),fill="#d1b294",width=1)
        d.line((103,57,104,63),fill="#d1b294");d.point((78,36),fill="#fff2c0")
    elif kind=="space":
        for x,y,rad in [(36,54,4),(160,20,5),(181,69,2)]:
            d.ellipse((x-rad,y-rad,x+rad,y+rad),fill="#467d7b");d.line((x-rad,y,x,y-2),fill="#91bca5")
        # Ringed planet with layered bands and shadow, drawn on a tilted axis.
        sat=Image.new("RGBA",(111,78)); s=ImageDraw.Draw(sat)
        s.ellipse((7,27,105,52),outline="#75a899",width=3)
        s.ellipse((11,30,100,49),outline="#a1cab0",width=2)
        for y in range(-23,24):
            half=int(math.sqrt(23**2-y*y)); tone=["#bde3bf","#97cbb3","#76b3a5","#acd8b8","#73aaa0","#5a9c92","#458884","#357572"][(y+23)//6]
            s.line((56-half,37+y,56+half,37+y),fill=tone)
            if half>5:s.line((56+half-5,37+y,56+half,37+y),fill="#558d82")
        s.arc((7,25,105,52),0,180,fill="#e0e9ba",width=3)
        s.arc((10,26,102,49),0,180,fill="#91bca2",width=2)
        sat=sat.rotate(18,resample=Image.Resampling.NEAREST,expand=True)
        im.paste(sat,(104-sat.width//2,49-sat.height//2),sat)
    elif kind=="music":
        d.arc((75,14,134,75),180,360,fill="#382e49",width=8)
        d.arc((77,16,132,72),180,360,fill="#ffd0db",width=4)
        for x,y in [(75,45),(123,42)]:
            box(x,y,x+12,y+23,"#4c3b57");box(x+2,y+2,x+9,y+19,"#e8a3c6");box(x+4,y+3,x+6,y+16,"#ffd4dc")
        for i in range(8):
            x=91+i*3; ht=round(4+7*abs(math.sin(i)));box(x,58-ht,x+1,58+ht,"#f9b9cf")
    elif kind=="games":
        p([(81,32),(126,32),(136,45),(142,65),(137,71),(128,69),(118,57),(89,57),(80,69),(70,68),(68,61),(73,42)],"#473048")
        p([(81,30),(125,30),(133,41),(138,59),(136,65),(130,64),(118,53),(88,54),(78,65),(71,63),(76,42)],"#ecd2cf")
        box(82,36,86,49,"#705568");box(77,41,91,44,"#705568")
        for x,y,c in [(119,42,"#c95f7e"),(126,37,"#7772ac")]:box(x,y,x+4,y+4,c)
        box(99,45,103,47,"#856679");box(106,45,110,47,"#856679")
    else:
        for i in range(3):
            x=81+7*i;y=32-6*i
            p([(x,y),(x+39,y),(x+45,y+6),(x+45,y+32),(x+5,y+32),(x,y+26)],["#375573","#678ea7","#a6dae1"][i])
        box(100,28,131,45,"#253d54");box(104,32,110,38,"#abd7d9");box(121,32,127,38,"#abd7d9")
        p([(107,42),(116,46),(126,40),(122,48),(115,51)],"#e6b29a")
    im.save(OUT/(kind+".png"))


hero()
for args in [
    ("robot","2c223c","65477e","#9774b0"),("film","3b2b26","896044","#ad8057"),
    ("space","192e33","426b65","#7dad9a"),("games","372338","835667","#ac7c8f"),
    ("music","352637","70425a","#b58099"),("web","1b2b3a","44617c","#759bb6")
]: card(*args)
