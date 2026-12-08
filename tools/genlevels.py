import json
W,H=32,18
def room():
    g=[['.']*W for _ in range(H)]
    for c in range(W): g[0][c]='#'; g[16][c]='#'; g[17][c]='#'
    for r in range(H): g[r][0]='#'; g[r][W-1]='#'
    return g
def fill(g,x1,y1,x2,y2,ch):
    for r in range(y1,y2+1):
        for c in range(x1,x2+1): g[r][c]=ch
def s(g,x,y,ch): g[y][x]=ch
L=[]
def add(name,hint,charges,gold,silver,g,**kw):
    d=dict(name=name,hint=hint,charges=charges,gold=gold,silver=silver,map=[''.join(r) for r in g]); d.update(kw); L.append(d)

# 1 First Steps: move, jump, Builder blocks, door
g=room(); fill(g,8,14,10,15,'#'); fill(g,18,12,30,15,'#'); s(g,2,15,'1'); s(g,3,15,'2'); s(g,28,11,'D')
add("First Steps",["P1 Builder: A/D move · W jump · press S IN THE AIR to drop a platform under your feet","P2 Breaker: ←/→ move · ↑ jump. Too high? Builder, make a step. BOTH must reach the door"],2,9,20,g)
# 2 Tools of the Trade: smash, push, pad/gate, color fields
g=room(); fill(g,1,1,30,10,'#'); fill(g,7,11,7,15,'X'); s(g,10,15,'C'); s(g,15,16,'p'); fill(g,19,11,19,15,'g'); fill(g,23,11,23,13,'b'); fill(g,23,14,23,15,'k'); s(g,2,15,'1'); s(g,3,15,'2'); s(g,28,15,'D')
add("Tools of the Trade",["P2 Breaker: ↓ SMASHES cracked blocks · walk into a crate to PUSH it (only P2 is strong enough)","A crate on the yellow pad holds the yellow gate open. Cyan field: only P1 passes. Orange field: only P2"],0,10,22,g)
# 3 Stepping Stone: 1 block + crate needed to climb 6 tiles
g=room(); fill(g,22,10,30,15,'#'); s(g,8,15,'C'); s(g,2,15,'1'); s(g,3,15,'2'); s(g,28,9,'D')
add("Stepping Stone",["One block. Six tiles up. Two of you."],1,13,35,g)
# 4 Split Up: separate lanes by color fields, each opens the other's gate
g=room(); fill(g,5,1,30,5,'#'); fill(g,5,11,26,11,'#'); fill(g,5,6,5,10,'b'); fill(g,5,12,5,15,'k')
fill(g,9,12,9,15,'X'); s(g,12,15,'C'); s(g,17,16,'q'); fill(g,22,12,22,15,'g')
fill(g,9,6,9,10,'h'); s(g,15,10,'p'); s(g,1,15,'1'); s(g,3,15,'2'); s(g,29,15,'D')
add("Split Up",["Different roads. Same door."],2,13,35,g)
# 5 Crate Bridge: carry the crate over spikes on a 3-block bridge
g=room(); fill(g,11,16,16,16,'.'); fill(g,11,17,16,17,'^'); s(g,7,15,'C'); s(g,22,16,'p'); fill(g,24,1,30,10,'#'); fill(g,26,11,26,15,'g'); s(g,2,15,'1'); s(g,3,15,'2'); s(g,29,15,'D')
add("Crate Bridge",["The gate needs the crate. The crate needs a bridge."],2,11,35,g)
# 6 Double Delivery: two crates, one on a high shelf
g=room(); fill(g,21,1,30,10,'#'); fill(g,23,11,23,15,'g'); fill(g,26,11,26,15,'h'); s(g,8,16,'p'); s(g,16,16,'q')
s(g,4,15,'C'); fill(g,17,9,20,9,'#'); s(g,19,8,'C'); fill(g,17,7,17,8,'X'); s(g,2,15,'1'); s(g,1,15,'2'); s(g,29,15,'D')
add("Double Delivery",["Two gates, two pads, two crates. One of them is up there."],3,20,50,g,starsNeeded=7)
# 7 Rescue: Builder is trapped; Breaker builds a crate stair, then a 2-block bridge
g=room(); fill(g,1,1,6,3,'#'); fill(g,1,11,6,11,'#'); fill(g,7,1,7,8,'#'); fill(g,7,9,7,10,'X'); fill(g,7,11,7,15,'#')
fill(g,1,12,6,15,'#'); fill(g,8,11,10,15,'#'); fill(g,11,13,12,15,'#'); s(g,16,15,'C')
fill(g,20,16,27,16,'.'); fill(g,20,17,27,17,'^'); s(g,3,10,'1'); s(g,18,15,'2'); s(g,29,15,'D')
add("Rescue",["P1 is stuck. P2, get up there."],2,18,50,g)
# 8 Weight Watchers: one crate, two gates, take turns holding pads
g=room(); fill(g,1,1,30,9,'#'); s(g,3,15,'C'); s(g,6,15,'p'); fill(g,9,10,9,15,'g'); s(g,11,15,'p'); s(g,15,16,'q'); fill(g,18,10,18,15,'h'); fill(g,24,12,30,15,'#')
s(g,1,15,'2'); s(g,5,15,'1'); s(g,28,11,'D')
add("Weight Watchers",["One crate. Two gates. Nobody gets left behind."],1,15,50,g,starsNeeded=13)
# 9 Short Fuse: platforms only last 4 s, long spike run, smash on the island
g=room(); fill(g,6,16,25,16,'.'); fill(g,6,17,25,17,'^'); fill(g,15,16,16,17,'#'); fill(g,17,1,17,10,'#'); fill(g,17,11,17,15,'X'); fill(g,26,13,30,15,'#')
s(g,2,15,'1'); s(g,3,15,'2'); s(g,28,12,'D')
add("Short Fuse",["Platforms only last 4 seconds in here. Move together."],5,14,40,g,lifetime=4)
# 10 The Gauntlet: everything, exact resources
g=room(); fill(g,8,1,8,10,'#'); fill(g,8,11,8,15,'X'); s(g,5,15,'C'); fill(g,10,16,15,16,'.'); fill(g,10,17,15,17,'^')
s(g,19,15,'p'); fill(g,22,1,22,15,'g'); s(g,23,15,'p'); fill(g,26,10,30,15,'#'); s(g,2,15,'1'); s(g,3,15,'2'); s(g,28,9,'D')
add("The Gauntlet",["Three blocks. One crate. Zero room for mistakes."],3,25,75,g,starsNeeded=18)

for l in L:
    assert all(len(r)==32 for r in l['map']) and len(l['map'])==18
out="// Generated room data. Legend: # wall, X cracked (Breaker smashes), C crate, p/q pad, g/h gate (opened by p/q),\n// ^ spikes, D door (both players), 1 Builder spawn, 2 Breaker spawn, . empty. Grid 32x18, 40px tiles.\nconst LEVELS = "+json.dumps(L,indent=1,ensure_ascii=False)+";\n"
open(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','js','levels.js'),'w').write(out) if None is None else None
for i,l in enumerate(L):
    print(i+1,l['name']); print('\n'.join(l['map']))
