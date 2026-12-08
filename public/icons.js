const paths = {
  lobby:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  trophy:'<path d="M7 3h10v5c0 4-2 6-5 6S7 12 7 8zM7 5H3v2c0 3 2 4 5 4m9-6h4v2c0 3-2 4-5 4m-4 3v5m-5 2h10"/>',
  spark:'<path d="m10 3 2.2 6.8L19 12l-6.8 2.2L10 21l-2.2-6.8L1 12l6.8-2.2zM19 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  play:'<path d="m6 3 14 9-14 9z" fill="currentColor" stroke="none"/>',
  bolt:'<path d="M14 1 4 14h7l-1 9L21 9h-8z" fill="currentColor" stroke="none"/>',
  layers:'<path d="m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  timer:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',chev:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',
  pad:'<path d="M6 7h12c2 0 3 3 4 9 0 3-2 4-4 2l-3-3H9l-3 3c-2 2-4 1-4-2 1-6 2-9 4-9Z"/><path d="M6 11h5m-2.5-2.5v5m6.5-2.5h.1m3 2h.1"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/><rect x="9" y="9" width="6" height="6"/>',
  film:'<path d="M3 9h18v11H3zM3 9 2 5l17-4 1 4zM7 4l3 3m4-5 3 3"/>',
  orbit:'<circle cx="12" cy="12" r="7"/><path d="M6 9c-9 6-4 12 7 7S25 4 17 7"/>',
  note:'<path d="M8 17V5l12-3v12M8 9l12-3"/><ellipse cx="5" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',check:'<path d="m4 12 5 5L20 6"/>',
  flag:'<path d="M5 22V3m1 1c5-4 8 4 15 0v10c-6 4-9-4-15 0"/>',bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  bars:'<path d="M4 18v-4h3v4zm6 0V9h3v9zm6 0V4h3v14z" fill="currentColor" stroke="none"/>',
};
export const icon=(name,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
function pixel(rows,color){
  return rows.flatMap((row,y)=>[...row].map((c,x)=>c==='1'?'<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+color+'"/>':'')).join('');
}
export const alien='<svg aria-hidden="true" viewBox="0 0 13 10" shape-rendering="crispEdges">'+pixel(['0010000000100','0001000001000','0011111111100','0110111110110','1111111111111','1011111111101','1010000000101','0001100011000'],'currentColor')+'</svg>';
const glyphs={Q:['01110','11011','11011','11011','11111','01110','00011'],U:['11011','11011','11011','11011','11011','11011','01110'],I:['111','010','010','010','010','010','111'],Z:['11111','00011','00110','01100','11000','11000','11111'],B:['11110','11011','11011','11110','11011','11011','11110'],T:['11111','11111','00100','00100','00100','00100','00100']};
let offset=0;
const letters=[...'QUIZBIT'].map(c=>{const x=offset;offset+=glyphs[c][0].length+1;return '<g transform="translate('+x+' 0)">'+pixel(glyphs[c],'currentColor')+'</g>';}).join('');
export const wordmark='<svg class="wordmark" aria-hidden="true" viewBox="0 0 '+(offset-1)+' 7" shape-rendering="crispEdges">'+letters+'</svg>';
