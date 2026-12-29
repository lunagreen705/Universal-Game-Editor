const assert=require('node:assert/strict'),A=require('../src/sprite-audit.js');
function img(width,height,points){const data=new Uint8Array(width*height*4);for(const [x,y,a] of points)data[(y*width+x)*4+3]=a;return A.analyze(width,height,data);}
const r=img(10,10,[[1,1,255],[7,7,128],[9,9,1]]);assert.deepEqual(r.bounds,{left:1,top:1,right:7,bottom:7,width:7,height:7});assert.equal(r.transparent,97);assert.equal(r.partial,2);assert.equal(r.footline,.8);
const b=img(10,10,[[2,2,255],[8,9,255]]);assert.equal(A.compare(r,b,2).withinBaseline,true);assert.equal(A.compare(r,b,1).withinBaseline,false);assert.equal(A.compare(r,img(5,5,[[0,4,255]])).sameCanvas,false);assert.equal(A.compare(r,img(2,2,[])).comparable,false);
assert.throws(()=>A.analyze(1,1,new Uint8Array()));console.log('OK sprite technical alpha bounds, baseline and canvas comparisons; no aesthetic claims.');
