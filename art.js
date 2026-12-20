// All artwork is made on local canvases. Coordinates are in low-resolution
// game pixels. Menus and desktop use a 2x backing buffer. Touch gameplay
// uses one device-independent canvas pixel per game pixel.
'use strict';
const Art = (() => {
  const W = 256;
  const ink = '#152242', cream = '#fff9dc', gold = '#ffc13d';
  const TAU = 2 * Math.PI, sin = Math.sin, round = Math.round;
  const snap = v => Math.round(v * 2) / 2;
  const mod = (v, n) => (v % n + n) % n;
  let ctx, H, sea, pier, sky, land, wharf, logo;
  const play = document.getElementById('game');
  const bg = document.getElementById('coast');
  const touch=matchMedia('(pointer: coarse)');
  const mobile=touch.matches || (window.navigator?.maxTouchPoints>0 && matchMedia('(hover: none)').matches);
  let nativeFlight=false;
  function place(value) { return nativeFlight ? round(value) : snap(value); }

  // Change backing resolution only at a screen transition. CSS, buttons,
  // world coordinates and collision shapes keep the same geometry.
  function surface(native) {
    const scale=native ? 1 : 2;
    nativeFlight=native;
    if (play.width!==W*scale) play.width=W*scale;
    if (play.height!==H*scale) play.height=H*scale;
    ctx=play.getContext('2d',{alpha:false});
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingEnabled=false;
  }

  function layer(w, h, draw, resolution = 1) {
    const old = ctx;
    const canvas = document.createElement('canvas');
    canvas.width = w * resolution;
    canvas.height = h * resolution;
    ctx = canvas.getContext('2d');
    ctx.scale(resolution, resolution);
    ctx.imageSmoothingEnabled = false;
    draw();
    ctx = old;
    return canvas;
  }

  // Keep decorative randomness independent of the flight path.
  function random(seed) {
    return function (limit) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return Math.floor(seed * limit / 4294967296);
    };
  }
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function stepRect(x, y, w, h, r, color) {
    box(x + r, y, w - 2 * r, h, color);
    box(x, y + r, w, h - 2 * r, color);
    if (r > 1) box(x + 1, y + 1, w - 2, h - 2, color);
  }
  function disc(x, y, radius, color, step = 1) {
    for (let j = -radius; j < radius; j += step) {
      const dx = round(Math.sqrt(radius ** 2 - (j + step / 2) ** 2) / step) * step;
      box(x - dx, y + j, dx * 2, step, color);
    }
  }
  function line(x1, y1, x2, y2, c, thick = 1) {
    const n = Math.max(1, Math.abs(x2 - x1), Math.abs(y2 - y1));
    for (let i = 0; i <= n; i++) {
      box(round(x1 + (x2 - x1) * i / n), round(y1 + (y2 - y1) * i / n), thick, thick, c);
    }
  }
  function gradient(y0, y1, colors, width) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    colors.forEach(([pos, c]) => g.addColorStop(pos, c));
    box(0, y0, width, y1 - y0, g);
  }
  function shine(x, y, c, s = 1) {
    box(x - 2*s, y, s*5, s, c);
    box(x, y - 2*s, s, s*5, c);
    box(x - s/2, y - s/2, s*2, s*2, c);
  }

  // Five-by-seven pixel type. Each integer is the bit pattern of one row.
  const font = {
    A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[15,16,16,16,16,16,15],
    D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
    G:[15,16,16,23,17,17,15], H:[17,17,17,31,17,17,17], I:[31,4,4,4,4,4,31],
    J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
    M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14],
    P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
    S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
    V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
    Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
    0:[14,17,19,21,25,17,14], 1:[4,12,4,4,4,4,14], 2:[14,17,1,2,4,8,31],
    3:[30,1,1,14,1,1,30], 4:[2,6,10,18,31,2,2], 5:[31,16,16,30,1,1,30],
    6:[14,16,16,30,17,17,14], 7:[31,1,2,4,8,8,8], 8:[14,17,17,14,17,17,14],
    9:[14,17,17,15,1,1,14], '!':[4,4,4,4,4,0,4], '/':[1,1,2,4,8,16,16],
    ' ':[0,0,0,0,0,0,0]
  };
  function textWidth(str, s) {
    return [...String(str)].reduce((w, ch) => w + (ch === ' ' ? 4 : 6), -1) * s;
  }
  function text(str, x, y, s, color, outline = 0, align = 'center', heavy = false) {
    const w = textWidth(str, s);
    x = snap(x - (align === 'center' ? w/2 : align === 'right' ? w : 0));
    const paint = (c, grow, bottom) => {
      let pen = x;
      for (const ch of String(str)) {
        font[ch].forEach((row, j) => {
          for (let i = 0; i < 5; i++) if (row & (16 >> i)) {
            box(pen + s*i - grow, y + j*s - grow, s + grow*2 + (heavy ? .5 : 0), s + grow*2 + bottom, c);
          }
        });
        pen += (ch === ' ' ? 4 : 6) * s;
      }
    };
    if (outline) paint(ink, outline, outline * .5);
    paint(color, 0, 0);
  }

  // Custom two-tone sign with block extrusion and swept wings.
  const sign = {
    P:['1111110','1111111','1100011','1100011','1111111','1111110','1100000','1100000','1100000'],
    U:['1100011','1100011','1100011','1100011','1100011','1100011','1100011','1111111','0111110'],
    F:['111111','111111','110000','110000','111110','111110','110000','110000','110000'],
    I:['111','111','111','111','111','111','111','111','111'],
    N:['1100011','1110011','1110011','1111011','1111111','1101111','1100111','1100111','1100011'],
    D:['1111100','1111110','1100111','1100011','1100011','1100011','1100111','1111110','1111100'],
    A:['0011100','0111110','1110111','1100011','1100011','1111111','1111111','1100011','1100011'],
    H:['1100011','1100011','1100011','1111111','1111111','1100011','1100011','1100011','1100011'],
    S:['0111111','1111111','1100000','1111110','0111111','0000011','0000011','1111111','1111110'],
    T:['1111111','1111111','0011100','0011100','0011100','0011100','0011100','0011100','0011100']
  };
  function signLine(word, y, s, colors) {
    const width = ([...word].reduce((sum, ch) => sum + sign[ch][0].length + 1, 0) - 1) * s;
    const blocks = [];
    let start = (W - width)/2;
    for (const ch of word) {
      const rows = sign[ch];
      rows.forEach((row, j) => [...row].forEach((bit, i) => {
        if (bit === '1') blocks.push([start + i*s, y + j*s, j, rows[j-1]?.[i] !== '1', rows[j+1]?.[i] !== '1']);
      }));
      start += (rows[0].length + 1) * s;
    }
    for (const [x0, y0] of blocks) box(x0 - 3, y0 - 3, s + 6, s + 11, ink);
    for (const [x0, y0] of blocks) box(x0, y0 + 4, s, s, colors[3]);
    for (const [x0, y0,j,top,bottom] of blocks) {
      box(x0, y0, s, s, colors[j > 5 ? 2 : j > 3 ? 1 : 0]);
      if (top) box(x0, y0, s, 1.5, '#fffeda');
      if (bottom) box(x0, y0+s-1, s, 1, colors[2]);
    }
  }
  function makeLogo() {
    return layer(W, 108, () => {
      for (const flip of [1,-1]) {
        ctx.save();
        if (flip === -1) { ctx.translate(W,0); ctx.scale(-1,1); }
        for (let j = 2; j >= 0; j--) {
          const x = 13 + j * 7, y = 57 + j * 9, w = 39 - j * 7;
          for (let k = 0; k < 4; k++) {
            box(x+k*2-2, y+k*2-2, w-k*2+4, 8, ink);
          }
          box(x, y, w, 3, '#ffffe9');
          box(x+2, y+3, w-2, 2, '#ffffe9');
          box(x+4, y+5, w-4, 2, '#b3daee');
        }
        ctx.restore();
      }
      signLine('PUFFIN', 5, 5, ['#fffef0','#fff6d7','#c6e1f1','#5277a8']);
      signLine('DASH', 54, 5, ['#ffed76','#ffdb45','#ffbd30','#e46b2d']);
    },2);
  }

  // Sprites are drawn from hand-authored rows, including three wing positions.
  function sprite(rows, palette, x, y, s = 1) {
    for (let j = 0; j < rows.length; j++) {
      for (let i = 0; i < rows[j].length; i++) {
        const c = palette[rows[j][i]];
        if (c) box(x + i*s, y + j*s, s, s, c);
      }
    }
  }
  const colors = {
    k:'#111a38', n:'#263867', b:'#405c92', l:'#738eb7', c:'#b2d3e3', w:'#fff9df',
    W:'#fffef4', y:'#ffcb39', Y:'#fff497', o:'#ff8233', r:'#ed4737', d:'#a92f3c',
    t:'#dd8844', a:'#a94a33', p:'#ffb894'
  };
  const puffin = [
    '...........kkkkkkkkk..........',
    '.........kknnbbbbbbnkk........',
    '........knbblllllbbnnnk.......',
    '.......knbbbyyybbbbnnnnk......',
    '.......knnbyYYybbbbnnnkkk.....',
    '.......kkknnyynnnnkkkkbbbk....',
    '........kkkkkkkkkkknnnnnnk....',
    '........knnnnnbbbbbkkkkkk.....',
    '.......knnnnbbwwwwwwknk.......',
    '.......knnnbwWWWWWWWWwk.......',
    '......knnnbwWWWWkkWWWWkkk.....',
    '......knnnwWWWWkWWkWWkyyykk...',
    '.....knnnnwWWWWkkkkWWkyoorrk..',
    '....knnnnnwWWWWkkkkWkyyyoorrk.',
    'kk..knnnnncwWWWWkkWWkyyyooorrk',
    'kbkkbnnbnncwwpppWWWWkkkkkkkkkk',
    'knbbnnnnnnnccwwwwwwwkoooooork.',
    '.knnnnnbbrrrccccccwwkkrrrrkk..',
    '..kkbnrrroorrrrrrrrdrkkkkk....',
    '...kknddrrrddddddrdk..........',
    '..kooannnnbwwwwwwck...........',
    '.kookknnnbwwwwwwck............',
    '.kkkoaknncwwwwwck.............',
    '...kok.kkccccckk..............',
    '...kk....kkkkk................'
  ];
  const wings = [
    ['kkk.........','kbbkk.......','knbbbkk.....','.knnnbbkk...','.kbknnnbbk..','..knnnnnnbk.','..kbbnnnnnbk','...knnnnnnnk','....kbbnnnnk','.....kknnnk.','.......kkk..'],
    ['......kkkkk..','..kkkkbbbbbk.','kkbbbnnnnnnbk','knnnnnnnnnnnk','.kkbbnnnnnnnk','..knnnnnnnnk.','...kkbbnnnk..','.....kkkkk...'],
    ['.......kkk.','.....kkbbbk','....kbbnnnk','...kbnnnnnk','..kbnnnnnnk','.kbnnnnnnnk','.knnnnnnnk.','knnbnnnnk..','knknnknk...','kkknkkk....','..kk.......']
  ];
  // Headwear, plumage, and scarves change independently of the collision shape.
  const skins = [
    { name:'PILOT', palette:{...colors,h:colors.r,j:colors.d} },
    {
      name:'EMBER',
      palette:{...colors,n:'#842540',b:'#da3b39',l:'#ff7551',f:'#8bfafa',g:'#158db7',h:'#ffd144',j:'#f4812c'},
      hat:[
        '....kkkkkkkkkk.....','..kkbbllllllbbkk...','.kbbbllwwllbbbbbk..','kbbblbbbbbbbbbnnnk.',
        'kknkkkkkkkknkkkkkkk','kbkwfffgggkkwfffggk','knkfffgfgkkkfggfgkk','.kkgggggkkbkggggkkk.',
        '...kkkkkk..kkkkk...'
      ]
    },
    {
      name:'SPROUT',
      palette:{...colors,n:'#146557',b:'#28af66',l:'#96e251',f:'#e0ff80',h:'#ffd957',j:'#f38832'},
      hat:[
        '......kk....kkkkkk.','.....kflkk.klllfnk.','.....kbblkklbbnnk..','......knnbknnnkk...',
        '...kkkkkknkkkkk....','..kllllllbbbbbkk...','.kblflbbbbbbbbnnk..','kbbbbbnnnnnnnnnnkk.',
        'knnnnkkkkkkkkkkkkk.'
      ]
    },
    {
      name:'FROST',
      palette:{...colors,n:'#205d98',b:'#429cd5',l:'#8fefff',f:'#ceeaff',h:'#f368a2',j:'#9d306f'},
      hat:[
        '....kkk............','...kWWWk...........','...kfWfkkkkkkk.....','...kkkllblbllbkk...',
        '..kblblblblblblbk..','.knbnbnbnbnbnbnbnk.','kWWWWWWWWWWWWWWWWk.','kfflfflfflfflfflfk.',
        '.kkkkkkkkkkkkkkkk..'
      ]
    },
    {
      name:'ROYAL',
      palette:{...colors,n:'#562a89',b:'#9754da',l:'#ce96f9',f:'#ff3b83',h:'#ffb531',j:'#dc623e'},
      hat:[
        '........kk.........','.kk....kYYk....kk..','.kYk..kYYYYk..kYk..','.kyYkkYyyyyYkkYyk..',
        '..kyYyyykkyyyYyk...','..kyyyykffkyyyyk...','..kYYYYYkkYYYYYk...','..kooyooooooyook...',
        '...kkkkkkkkkkkk....'
      ]
    }
  ];
  const bodyRows = puffin.slice(7).map((row,i) => i>=10 && i<=12
    ? row.replaceAll('r','h').replaceAll('d','j') : row);
  const pilotHat=puffin.slice(0,7);
  function paintBird(frame,phase,blink,skin) {
    const {palette,hat}=skins[skin];
    ctx.translate(20,15);
    const wave = round(sin(phase));
    for (let i=0; i<13; i++) {
      const a = round(sin(phase+i*.48)*1.25);
      box(-6-i, 4+a, 1, 5, colors.k);
      if(i<12) {
        box(-6-i, 5+a, 1, 2, palette.h);
        box(-6-i, 7+a, 1, 1, palette.j);
      }
    }
    sprite(bodyRows,palette,-14,-6);
    if (hat) sprite(hat,palette,-7,-15);
    else sprite(pilotHat,colors,-14,-13);
    if (blink) {
      box(1,-3,5,5,colors.W);
      box(1,0,4,1,colors.k);
      if (blink===2) box(2,-1,2,1,colors.k);
    }
    sprite(wings[frame],palette,[-12,-14,-12][frame],[-10,-4,-2][frame]);
    box(-17,6+wave,1,1,palette.h);
  }

  // A single small atlas holds every pose for the current skin. Prepare
  // it during selection so a flap never has to allocate a new canvas.
  let atlas, activeSkin = -1;
  function selectSkin(skin) {
    if (activeSkin===skin) return;
    activeSkin=skin;
    atlas=layer(38*8,32*3,()=>{
      for(let row=0;row<3;row++) for(let col=0;col<8;col++) {
        ctx.save();
        ctx.translate(col*38,row*32+1);
        paintBird([0,1,2,1][col%4],col*TAU/8,row,skin);
        ctx.restore();
      }
    });
  }
  function bird(x,y,angle,t,s,hit=false) {
    const frame=Math.floor(t*11)%8;
    const blink=hit?2:mod(t,4.3)>4.16?1:0;
    ctx.save();
    ctx.translate(place(x),place(y));
    ctx.rotate(angle);
    ctx.scale(s,s);
    ctx.drawImage(atlas,frame*38,blink*32,38,32,-20,-16,38,32);
    ctx.restore();
  }

  // Coastal scenery.
  function cloud(x,y,scale,seed,palette) {
    const roll = random(seed);
    const [light, mid, base] = palette;
    ctx.save();
    ctx.translate(round(x), round(y));
    ctx.scale(scale,scale);
    const crests = [];
    let pos = -33;
    while(pos < 34) {
      const r = 4 + roll(6) + round(8 * (1 - Math.abs(pos)/34));
      crests.push([pos,r]);
      pos += r - 2;
    }
    // Quantized height field produces continuous scalloped pixel edges.
    for (let i=-42; i<=43; i+=2) {
      let top = 0;
      for (const [cx,r] of crests) {
        const v = r*r - (i-cx)**2;
        if (v>=0) top = Math.max(top, Math.sqrt(v) + r * .38);
      }
      top = round(top/2)*2;
      if (top < 1) continue;
      const foot = Math.abs(i)<29 ? 4 : 2;
      const shade = Math.max(0, round((top*.52 + sin(i*.24)*2)/2)*2);
      box(i, -top, 2, top+foot, light);
      box(i,-shade,2,shade+foot,mid);
      if (Math.abs(i)<36) box(i, -Math.max(0,shade-6),2,Math.max(0,shade-6)+foot,base);
    }
    box(-51, 1, 14, 2, mid);
    box(38,-2,10,2,light);
    box(24,7,12,1,base);
    box(-33,6,22,1,base);
    ctx.restore();
  }
  // Reuse the drifting cloud shapes so slower phones only move six
  // transparent images, without rebuilding their contours each frame.
  const clouds = [];
  const whiteCloud = ['#fffef0','#e3f7fd','#bee9f9'];
  const peachCloud = ['#fff9d8','#ffeacc','#ffd7bd'];
  function gull(x,y,t,c,size=1) {
    ctx.save();
    ctx.translate(round(x),round(y));
    ctx.scale(size,size);
    const lift=round(sin(t)*1.3);
    for (const k of [-1,1]) {
      box(k,-1,1,1,c);
      box(k*2,-2,1,1,c);
      box(k*3,-2,1,1,c);
      box(k*4,-2+lift,1,1,c);
    }
    box(0,0,1,1,c);
    ctx.restore();
  }
  function hills(width, y, h, c1, c2, seed) {
    const roll = random(seed);
    let noise=0;
    for (let i=0; i<width; i+=3) {
      noise = noise*.8 + roll(4)-1.5;
      const a=(sin(i*.034+seed) + .54*sin(i*.091+seed) + .26*sin(i*.154)) * .28 + .55;
      const ht=Math.max(0,round((h*a+noise)/2)*2);
      box(i,y-ht,3,ht,c1);
      if (ht>3) box(i,y-ht,3,2,c2);
    }
  }
  function sail(x,y,s,bright) {
    const edge = bright ? '#47567a' : '#375780';
    ctx.save();
    ctx.translate(x,y); ctx.scale(s,s);
    box(-8,0,17,2,edge); box(-6,2,12,1,edge);
    box(0,-18,1,19,edge);
    box(1,-18,4,2,bright ? '#ff6048' : '#ff9271');
    for (let i=1;i<15;i++) {
      const width=Math.ceil(i*.5);
      box(-width,i-16,width,1,bright ? '#fff9dd' : '#afdeee');
      if(i>4) box(2,i-16,Math.ceil((i-4)*.6),1,bright?'#ffdfac':'#81bfd9');
    }
    box(-9,3,20,1,bright?'#fffcd8':'#9bd4df');
    box(-13,5,9,1,'#ffffff61'); box(2,6,10,1,'#ffffff45');
    ctx.restore();
  }
  function ocean(w,h,y,outer) {
    if (outer) gradient(y,h,[[0,'#4b91b8'],[.24,'#316ba1'],[.67,'#234d82'],[1,'#132c54']],w);
    else gradient(y,h,[[0,'#56d2db'],[.55,'#2e9ed0'],[1,'#1e629f']],w);
    box(0,y,w,1,outer?'#a4d5df':'#fff3d0');
    const roll=random(406);
    for (let i=0;i<(h-y)*w/65;i++) {
      const py=roll(h-y), px=roll(w);
      const color = roll(3) === 1 ? '#ffffff4e' : '#0c416a30';
      box(px,y+py+1,2+roll(9+round(py*.16)),1+(roll(10)===0?1:0),color);
    }
  }
  function pine(x,y,s,p) {
    box(x-1,y-s,2,s,p[0]);
    for (let i=0;i<3;i++) {
      const size = round(s*(i*.1+.34)), py=y-s+round(i*s*.23);
      for (let k=0;k<size;k+=2) {
        const w=1+Math.floor(k*.5);
        box(x-w,py+k,w*2+1,2,p[0]);
        box(x-w,py+k,Math.max(1,w-1),2,p[1]);
      }
    }
  }
  const nearRock = ['#283c64','#425b7d','#728ba2','#f5b983','#16636d','#1c9183','#81c65c','#d2df66'];
  const farRock = ['#305880','#40759a','#559fb3','#88b9bd','#267484','#2a928c','#4ab692','#a2df91'];
  const duskRock = ['#12213e','#1d3659','#264976','#3e658a','#102e4c','#174962','#206478','#358998'];
  function cliff(x, y, width, height, palette, right=false, treeSize=0) {
    const [deep,shadow,face,shine,green,leaf,grass,tip]=palette;
    const roll = random(Math.floor(width*3+height));
    ctx.save(); ctx.translate(x,y);
    if (right) ctx.scale(-1,1);
    const heightAt = t => round(height*(.92 + .09*sin(t*.14) - .76*(t/width)**3));
    for(let i=0; i<width; i+=4) {
      const h = heightAt(i)+roll(3);
      box(i,-h,4,h,deep);
      box(i,-h,4,h-roll(Math.max(1,h*.5|0)),shadow);
      box(i+2,-h,2,round(h*.64),face);
      if(roll(4)===0) box(i,-h,4,round(.4*h),face);
      box(i+2,-h+2,2,roll(6),shine);
      if (i<width-5) {
        box(i,-h-1,4,4+roll(3),green);
        box(i,-h-2,4,4,leaf);
        box(i,-h-2,4,2,grass);
        if(roll(4)===0) box(i,-h-3,4,1,tip);
        if(treeSize && roll(3)===0 && i<width*.86) pine(i,-h,round(treeSize*(1-.75*i/width))+roll(8),[green,leaf]);
      }
    }
    for(let i=0;i<width+6;i+=5) {
      const s=1+roll(4);
      stepRect(i,-s,7,s+2,1,deep); box(i+1,-s,4,1,shadow);
      if(roll(2)) box(i,2+roll(3),6+roll(7),1,'#eaffff90');
    }
    ctx.restore();
  }
  function lighthouse(x,y) {
    ctx.save(); ctx.translate(x,y);
    // Keeper's cottage.
    box(6,-10,17,11,ink); box(7,-9,15,9,'#ffe3a7');
    for(let i=0;i<6;i++) box(9-i,-15+i,11+i*2,1,i<2?'#fb6944':'#ba3d35');
    box(4,-10,21,2,'#822f37'); box(17,-6,3,6,'#65394a');
    box(10,-6,3,3,'#385269'); box(19,-17,2,5,'#944936');
    // Lighthouse tower.
    for(let i=0;i<36;i++) {
      const w=5+Math.floor(i/10), red=i>=9&&i<17||i>=25&&i<33;
      box(-w-1,i-36,w*2+2,1,'#6f4b5c');
      box(-w,i-36,w*2,1,red?'#f75443':'#fff5d8');
      box(-w,i-36,3,1,red?'#b4333c':'#bea6a0');
      box(w-2,i-36,2,1,red?'#ff9460':'#fffde7');
    }
    for(const y0 of [-32,-16,-6]) box(1,y0,2,4,'#324667');
    box(-8,-37,16,2,ink);
    box(-6,-46,12,9,ink); box(-4,-45,8,7,'#ffb83d');
    box(-1,-44,4,5,'#fff9ac');
    for(let i=-8; i<=8; i+=4) box(i,-40,1,3,ink);
    box(-8,-41,17,1,ink);
    box(-7,-47,14,2,'#6f3046');
    for(let j=0; j<4; j++) {
      box(-5+j,-48-j,10-2*j,1,'#cf3a3d');
      box(-1,-48-j,6-j,1,'#ff7353');
    }
    box(-1,-55,2,5,ink); box(1,-55,6,3,'#ef5141');
    ctx.restore();
  }
  function seascape() {
    gradient(0,sea,[[0,'#358ee4'],[.33,'#69c7f6'],[.67,'#93e5f5'],[.88,'#ffe0ad'],[1,'#ffae81']],W);
    // Sunset and haze just above the headlands.
    const sx=182, sy=sea-24;
    disc(sx, sy, 42, '#fff09830',2);
    disc(sx, sy, 32, '#fff59340',2);
    disc(sx, sy, 23, '#fff3a4',1);
    disc(sx, sy, 20, '#fffada',1);
    for(let i=0; i<5; i++) box(sx-26+i,sy+8+i*3,54-i*2,1,'#ffd28d');
    for(let i=0;i<4;i++) cloud(i*82,sea-12+round(sin(i)*5),1,291+i,peachCloud);
    hills(W,sea,19,'#b0afbc','#ffc7a0',123);
    hills(W,sea,11,'#729ab4','#92b6c8',54);
    ocean(W,H,sea,false);
    for(let i=0;i<45;i++) {
      const nx = sx + round(sin(i*8)*15)-7;
      box(nx,sea+i,6+(i*19%14),1,i%2?'#fff3ac':'#ffe8a67a');
    }
  }
  function harbor() {
    cliff(256,sea+7,56,16,farRock,true,12);
    cliff(0,sea+4,84,16,farRock,false,9);
    cliff(0,sea+19,58,25,nearRock,false,13);
    lighthouse(H<440 ? 12 : 20,sea-4);
    const roll = random(8);
    for (let i=0; i<34;i++) {
      const x=roll(51), y=sea-3+round((x/50)**3*12);
      disc(x,y,2+roll(3),i%2?'#278872':'#16636d');
      box(x-1,y-2,3,1,'#a0ce5c');
    }
    sail(214,sea+22,1,true);
    sail(94,sea+5,.5,true);
  }

  function buildPier() {
    // Repeat every 64 pixels. The top surface is the ground hit line.
    const rand=random(3259);
    for(let i=0;i<6;i++) {
      const x=i*64;
      for(let k=0;k<64;k++) {
        const depth = round(13*sin(Math.PI*k/64));
        box(x+k,12+depth,1,3,'#252544');
        box(x+k,12+depth,1,1,'#c48257');
      }
      box(x+3,8,14,50,ink); box(x+5,8,10,50,'#724045');
      box(x+7,8,6,50,'#994a3d'); box(x+11,8,2,50,'#c87545');
      for(let j=0;j<3;j++) {
        box(x+2,17+j*3,16,3,ink); box(x+3,17+j*3,14,2,'#df9351');
        box(x+4,17+j*3,8,1,'#ffe09d');
      }
      box(x,0,64,15,ink);
      for(let j=0;j<4;j++) {
        const a=x+16*j;
        box(a,2,16,4,'#ffc569'); box(a,2,16,1,'#fff3ac');
        box(a,3,1,4,'#a85739');
        box(a+1,6,15,2,'#d77e3f');
        box(a+1,8,15,5,'#a44c38');
        box(a+1,8,15,1,'#f39449');
        box(a+3,10,2,2,'#602c37'); box(a+3,10,1,1,'#ffc76e');
        box(a+7,5,rand(5)+2,1,'#f4a84b');
        box(a+7,11,rand(6)+2,1,'#7d3935');
      }
    }
  }

  function background(width, height) {
    bg.width=width; bg.height=height;
    const old=ctx;
    ctx=bg.getContext('2d');
    const y=round(height*.765);
    gradient(0,y,[[0,'#2663a2'],[.44,'#50abcc'],[.72,'#87cbd5'],[.94,'#ffcd9e'],[1,'#fa9a80']],width);
    const roll=random(779);
    for(let j=0;j<Math.floor(width/43);j++) {
      const x=roll(width), py=roll(y*.75);
      if (j%4===0) shine(x,py,'#fffbdf90');
      else box(x,py,2,1,'#efffeb85');
    }
    const cool=['#cfeaf5','#a4d6ee','#85bee0'];
    for(const side of [1,-1]) {
      ctx.save();
      if (side===-1) {ctx.translate(width,0);ctx.scale(-1,1);}
      cloud(5,round(y*(side > 0 ? .29 : .18)),2,side+46,cool);
      cloud(round(width*.21),round(y*(side > 0 ? .14 : .32)),1,side+61,cool);
      cloud(round(width*.14),round(y*(side > 0 ? .61 : .57)),1,side+99,cool);
      cloud(0,round(y*(side > 0 ? .78 : .72)),2,side+92,['#f5ecdc','#c8d9e0','#a7c4d8']);
      const gx=round(width*.119), gy=round(y*(side > 0 ? .44 : .39));
      gull(gx,gy,2,'#25507a',2); gull(gx+21,gy-14,2,'#25507a'); gull(gx-18,gy+7,4,'#25507a');
      ctx.restore();
    }
    for(let i=0;i<width+100;i+=95) cloud(i,y-18,1.5,21+i,['#ffe8c7','#f5c5ac','#efa994']);
    hills(width,y,39,'#888dae','#cd9b9b',2);
    hills(width,y,26,'#586d92','#898bb3',42);
    ocean(width,height,y,true);
    cliff(0,y+12,round(width*.16),35,farRock,false,17);
    cliff(width,y+10,round(width*.213),26,farRock,true,16);
    sail(round(width*.206),y+29,1.6,false);
    sail(round(width*.852),y+49,2,false);
    sail(round(width*.775),y+14,.8,false);
    cliff(0,height+20,round(width*.143),72,duskRock,false,60);
    cliff(width,height+23,round(width*.19),63,duskRock,true,54);
    box(0,0,width,height,'#11295044');
    ctx=old;
  }

  // The fastest cloud advances about 30 pixels per second. Refresh this
  // decorative layer at 30 Hz independently of the foreground. Reuse the
  // same opaque surface, including across restarts and pauses.
  let backdrop,backdropCtx,lastSceneTick=-1;
  function scenery(state) {
    if (!nativeFlight) {
      paintScenery(state);
      return;
    }
    const tick=Math.floor(state.time*30+1e-6);
    if (lastSceneTick!==tick) {
      const target=ctx;
      ctx=backdropCtx;
      paintScenery(state);
      ctx=target;
      lastSceneTick=tick;
    }
    ctx.drawImage(backdrop,0,0);
  }
  function paintScenery(state) {
    const {time,travel} = state;
    ctx.drawImage(sky,0,0);
    for (const {start,yr,f,image} of clouds) {
      const x=mod(start+80-travel*f-time*4,416)-80;
      if (x<=-80 || x>=W+80) continue;
      ctx.drawImage(image,round(x)-80,round(yr*H)-44,160,60);
    }
    for(let i=0; i<24; i++) {
      const x=round(mod(i*47-time*5-travel*.18,272))-8;
      const y=sea+4+(i*13%83);
      const a=sin(time*2.4+i*5);
      if(a>.92) shine(x,y,'#fffbdc');
      else if(a>.1) box(x,y,round(a*7),1,'#f4fcedc0');
    }
    ctx.drawImage(land,0,sea-72);
    const gx=mod(77-time*3.3-travel*.13,320)-20;
    gull(gx,sea-34,time*4,'#536787');
    gull(gx+14,sea-40,time*3,'#536787');
    gull(gx+22,sea-29,time*4+1,'#536787');
  }

  function paintPipe(w,length) {
    const metal = [
      [3,w-6,ink],[5,w-10,'#175472'],[6,w-14,'#168584'],
      [6,w-19,'#30b6a1'],[7,w-25,'#5bdbb1'],[9,3,'#bbf5c2'],[14,1,'#97ebc2']
    ];
    for (const [a,b,c] of metal) box(a,0,b,length,c);
    for(let k=33;k<length-1;k+=45) {
      box(5,k,w-10,2,'#114764'); box(6,k+2,w-14,1,'#71dfb4');
      box(8,k-2,2,1,'#d6f3b4'); box(w-11,k-2,2,1,'#66cfad');
    }
    for(let k=22;k<length-2;k+=17) {
      box(w-12,k,2,2,'#15677b'); box(w-12,k+2,2,1,'#51cda6');
    }
    box(5,15,w-10,4,'#10294e8f');
    stepRect(0,0,w,16,2,ink);
    box(2,2,w-4,6,'#c06539'); box(2,2,w-4,4,'#ffb443');
    box(3,2,w-7,1,'#fff28d');
    for(let k=4;k<w-6;k+=9) {
      for(let j=0;j<4;j++) box(k+j,j+3,4,1,'#924037');
    }
    box(2,9,w-4,5,'#146e7c'); box(3,9,w-10,4,'#35b9a6');
    box(6,9,5,4,'#99efbe'); box(3,9,w-9,1,'#bdf7cc');
    for(const a of [4,w-6]) {
      box(a,10,2,3,ink); box(a,10,2,1,'#fffab7');
    }
  }

  // Draw the repeating metalwork just once. Opposite ends of the two
  // long sprites are cropped to match the current pair's opening.
  let lowerPipe,upperPipe;
  function preparePipes(width) {
    lowerPipe=layer(width,pier,()=>paintPipe(width,pier));
    upperPipe=layer(width,pier,()=>{
      ctx.translate(0,pier);
      ctx.scale(1,-1);
      ctx.drawImage(lowerPipe,0,0);
    });
  }
  function pipes(p,offset) {
    const x=place(p.x-offset), h=pier-p.bottom;
    ctx.drawImage(upperPipe,0,pier-p.top,p.w,p.top,x,0,p.w,p.top);
    ctx.drawImage(lowerPipe,0,0,p.w,h,x,p.bottom,p.w,h);
  }

  const trophy = [
    '..kkkkkkkkkkk..','kkkyYYYYYYYykkk','kykyYyyyyyyykok','kykyYyyyyyyykok',
    'kookyYyyyyokook','.kkkyyyyyyokkk.','....koyyyok....','.....koyok.....',
    '......kyk......','.....kkokk.....','....kyyyyyk....','...kkkkkkkkk...',
    '...ktttttttk...','...kkkkkkkkk...'
  ];
  function control(x,y,kind,pressed,hover) {
    const dy=pressed?2:0;
    stepRect(x,y,24,26,3,ink);
    stepRect(x+2,y+2+dy,20,22-dy,2,hover?'#ffc142':'#b5d6e0');
    stepRect(x+2,y+2+dy,20,19,2,hover?'#ffe975':'#fff7da');
    box(x+4,y+2+dy,16,1,'#fff');
    y+=dy;
    if(kind==='pause') {
      box(x+7,y+6,4,11,ink); box(x+14,y+6,4,11,ink);
    } else {
      box(x+5,y+9,5,6,ink);
      for(let j=0;j<4;j++) box(x+8+j,y+8-j,1,8+j*2,ink);
      if(kind==='on') {
        box(x+13,y+10,2,4,ink); box(x+16,y+8,2,8,ink);
        box(x+15,y+7,2,2,ink); box(x+15,y+15,2,2,ink);
      } else {
        line(x+14,y+9,x+18,y+13,'#d84536',2);
        line(x+14,y+13,x+18,y+9,'#d84536',2);
      }
    }
  }
  function button(bounds,label,state,s=1.5) {
    const {x,y,w,h}=bounds;
    const down=state.pressed==='action', bright=state.hover==='action';
    const ty=y+(down?2:0);
    stepRect(x,y,w,h,4,ink);
    stepRect(x+2,ty+2,w-4,h-4-(down?2:0),3,'#bc5132');
    stepRect(x+2,ty+2,w-4,h-7,3,'#f98b2c');
    stepRect(x+2,ty+2,w-4,h-10,3,bright?'#ffe174':'#ffcb46');
    box(x+5,ty+2,w-10,2,'#fff7b3');
    box(x+3,ty+5,2,h-15,'#ffe77b');
    box(x+8,ty+5,4,1,'#fff7ac');
    const tw=textWidth(label,s);
    const left=snap(x+(w-tw-16)/2);
    const cy=ty+h/2-2;
    for(let i=0;i<5;i++) box(left+2*i,cy-6+i*1.5,2,13-3*i,ink);
    text(label,left+16,snap(cy-3.5*s),s,ink,0,'left',true);
  }
  function layout(mode) {
    const ready=mode==='ready', cy=ready ? round(H*.445) : round(H/2)+34;
    const action = ready ? {x:22,y:round(H*.585),w:212,h:36} :
      {x:57,y:round(H*.5)+(mode==='paused'?33:61),w:142,h:34};
    const left=ready?23:47;
    return {
      action, sound:{x:215,y:4,w:36,h:36}, pause:{x:182,y:4,w:33,h:36},
      prev:{x:left,y:cy-18,w:36,h:36}, next:{x:W-left-36,y:cy-18,w:36,h:36}
    };
  }
  function picker(state,bounds) {
    const ready=state.mode==='ready';
    const y=bounds.prev.y+18;
    for(const key of ['prev','next']) {
      const x=bounds[key].x+5, dy=state.pressed===key?2:0;
      stepRect(x,y-13,26,27,3,ink);
      stepRect(x+2,y-11+dy,22,23-dy,2,'#62a4c6');
      stepRect(x+2,y-11+dy,22,20,2,state.hover===key?'#ffdc68':cream);
      for(let i=0;i<5;i++) {
        const px=x+(key==='prev'?13-i*1.5:10+i*1.5);
        box(px,y-8+dy+i*1.5,4,3,ink);
        box(px,y+4+dy-i*1.5,4,3,ink);
      }
    }
    const label=skins[state.skin].name;
    const x=ready?128:145, ty=ready ? round(H*.585)-21 : y-8;
    text(label,x,ty,1.5,ready?cream:ink,ready?1.5:0,'center',true);
    for(let i=0;i<skins.length;i++) {
      const px=x-18+8*i;
      box(px,ty+14,5,4,ink);
      box(px+1,ty+15,3,2,i===state.skin?gold:ready?'#71acdc':'#e7d5b5');
    }
    if(!ready) bird(100,y,-.06,.1,1.05);
  }

  // Cache the menu until a button, record, or skin changes. Only the
  // mascot and twinkles are animated in front of it.
  let menu, menuKey;
  function menuArt(state) {
    const bounds=layout('ready');
    const sy=round(H*.105-Math.max(0,432-H)*.16);
    sprite(trophy,colors,12,15,1);
    text('BEST '+state.best,34,17,1.5,cream,1.5,'left',true);
    ctx.drawImage(logo,0,sy,W,108);
    picker(state,bounds);
    button(bounds.action,'CLICK OR TAP TO START',state);
    const hint=bounds.action.y+44;
    if(touch.matches) {
      text('TAP TO FLAP',128,hint+3,1.5,cream,1.5,'center',true);
      return;
    }
    text('OR PRESS',102,hint+4,1,cream,1.5,'center',true);
    stepRect(130,hint,46,16,2,ink);
    stepRect(131,hint+1,44,12,1,'#fff9df');
    box(132,hint+13,42,1,'#8e9eb2');
    text('SPACE',153,hint+4,1,ink,0,'center',true);
  }
  function titleScreen(state) {
    const key=[H,state.best,state.skin,state.pressed,state.hover,touch.matches].join('/');
    if(menuKey!==key) {
      menu=layer(W,H,()=>menuArt(state),2);
      menuKey=key;
    }
    ctx.drawImage(menu,0,0,W,H);
    const t=state.time, y=round(H*.445)+round(2*sin(t*3.2));
    for(const [x,dx,p] of [[73,-17,1],[182,10,3],[188,-14,0],[78,15,4]]) {
      const k=sin(t*3+p)>.14?2:1;
      shine(x,y+dx,'#ff9b26',k+1);
      shine(x,y+dx,'#fff789',k);
    }
    bird(130,y,-.045,t,H<417?1.95:H<470?2.2:2.55);
  }
  function results(state) {
    const {score,best,mode}=state;
    const paused=mode==='paused',y=round(H*.5),bounds=layout(mode);
    const h=paused?117:168,top=y-(paused?60:85);
    box(0,0,W,H,'#12234b66');
    stepRect(33,top,190,h,5,ink);
    stepRect(36,top+3,184,h-6,4,'#efa96d');
    stepRect(36,top+3,184,h-10,4,cream);
    text(paused?'PAUSED':'GAME OVER',128,top+14,3,ink,0,'center',true);
    box(49,top+43,158,1,'#efbf89');
    box(127,top+49,1,34,'#efbf89');
    text('SCORE',88,top+49,1.5,'#445273',0,'center',true);
    text('BEST',168,top+49,1.5,'#445273',0,'center',true);
    for(const [n,x] of [[score,88],[best,168]]) {
      const scale=String(n).length>4?1.5:2.5;
      text(n,x,top+64,scale,ink,0,'center',true);
    }
    if(!paused) {
      box(49,top+92,158,1,'#efbf89');
      picker(state,bounds);
      if(score>state.previousBest) {
        const d=Math.max(19,Math.min(32,textWidth(best,2.5)/2+6));
        shine(round(168-d),top+71,'#ffa21e'); shine(round(168+d),top+69,'#ffa21e');
      }
    }
    button(bounds.action,paused?'RESUME':'PLAY AGAIN',state,1.5);
  }

  // Cache both sizes of the current score and each control state.
  const widgets=new Map();
  let digits=-1,numberArt=[];
  // Separate small native glyphs keep a new score from allocating two
  // canvases or rasterizing a whole number during a flight.
  let scoreStrip;
  function makeScoreStrip() {
    scoreStrip=layer(300,80,()=>{
      for(let n=0;n<10;n++) {
        text(n,15+30*n,7,3,'#fffdf1',2,'center',false);
        text(n,15+30*n,44,4,'#fffdf1',2,'center',false);
      }
    });
  }
  function mobileScore(n,pop) {
    const stride=pop?24:18;
    let factor=1,count=1;
    while(factor*10<=n) { factor*=10; count++; }
    let x=113-(count-1)*stride/2;
    while(factor>=1) {
      const digit=Math.floor(n/factor)%10;
      ctx.drawImage(scoreStrip,digit*30,pop?40:0,30,40,x,4,30,40);
      x+=stride;
      factor/=10;
    }
  }
  function hud(state) {
    if(nativeFlight) { mobileScore(state.score,state.pop>0); return; }
    const n=state.score, i=state.pop>0?1:0;
    if(n!==digits) {
      digits=n;
      numberArt=[3,3.5].map(s=>layer(136,40,()=>{
        text(n,68,round(18-3.5*s),s,'#fffdf1',2.5,'center',true);
      },2));
    }
    ctx.drawImage(numberArt[i],60,4,136,40);
  }
  function widget(state,id,x,kind) {
    const pressed=state.pressed===id, hover=state.hover===id;
    const k=kind+(pressed?'d':hover?'h':'n')+(nativeFlight?'1':'2');
    if(!widgets.has(k)) widgets.set(k,layer(24,26,()=>control(0,0,kind,pressed,hover),nativeFlight?1:2));
    ctx.drawImage(widgets.get(k),x,10,24,26);
  }
  function flying(state,offset,dy) {
    for(const p of state.pipes) pipes(p,offset);
    ctx.drawImage(wharf,-place(mod(state.travel+offset,64)),pier);
    for(const p of state.sparks) {
      ctx.globalAlpha=Math.min(1,p.life*5);
      if(p.star) shine(round(p.x),round(p.y),p.color,p.size);
      else box(round(p.x),round(p.y),p.size,p.size,p.color);
    }
    ctx.globalAlpha=1;
    bird(state.x,Math.max(12,state.y+dy),state.tilt,state.wingTime,1,state.mode==='hit'||state.mode==='over');
    if(state.mode==='playing'||state.mode==='hit') hud(state);
  }
  function draw(state,offset=0,dy=0) {
    const native=mobile && (state.mode==='playing'||state.mode==='hit');
    if(native!==nativeFlight) surface(native);
    selectSkin(state.skin);
    const shake=state.shake;
    ctx.save();
    if(shake>0) {
      box(0,0,W,H,ink);
      ctx.translate(round(2.5*shake*sin(shake*28)),round(2*shake*sin(shake*31)));
    }
    scenery(state);
    if(state.mode==='ready') {
      ctx.drawImage(wharf,-round(mod(state.travel,64)),pier);
      titleScreen(state);
    } else {
      flying(state,offset,dy);
      if(state.mode==='over'||state.mode==='paused') results(state);
    }
    if(shake>.7) box(0,0,W,H,'#ffefdb47');
    ctx.restore();
    if(state.mode==='playing') widget(state,'pause',187,'pause');
    widget(state,'sound',222,state.muted?'off':'on');
  }

  function configure(height,outerWidth,outerHeight,pipeWidth) {
    // Mobile toolbar animation can emit a stream of slightly different
    // viewport heights. Let CSS stretch the static margins in that case.
    const marginsChanged=bg.height!==outerHeight ||
      Math.abs(bg.width-outerWidth)>(mobile ? outerWidth*.18 : 0);
    if(outerWidth && marginsChanged) background(outerWidth,outerHeight);
    if (height===H) return;
    H=height; pier=H-38; sea=H-93;
    surface(false);
    if(mobile) {
      if(!backdrop) backdrop=document.createElement('canvas');
      backdrop.width=W;
      backdrop.height=H;
      backdropCtx=backdrop.getContext('2d',{alpha:false});
      backdropCtx.imageSmoothingEnabled=false;
      lastSceneTick=-1;
      if(!scoreStrip) makeScoreStrip();
    }
    preparePipes(pipeWidth);
    sky=layer(W,H,seascape);
    land=layer(W,110,()=>{ ctx.translate(0,72-sea); harbor(); });
    wharf=layer(384,38,buildPier);
    if(!logo) {
      logo=makeLogo();
      for (const [start,yr,s,f,seed] of [
        [32,.13,1,.12,91], [222,.24,1,.095,11],
        [10,.38,1.5,.18,79], [256,.475,1.5,.23,62],
        [62,.59,.75,.21,73], [169,.55,.5,.15,113]
      ]) {
        const image=layer(160,60,()=>cloud(80,44,s,seed,whiteCloud),mobile?1:2);
        clouds.push({start,yr,f,image});
      }
    }
  }
  return {draw,configure,layout,mobile,skinNames:skins.map(s=>s.name)};
})();
