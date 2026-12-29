const assert=require('node:assert/strict');const {performance}=require('node:perf_hooks');const C=require('../src/core.js');
const add={variable:'counter',op:'add',value:1};
function fixture(n=600,pages=30){
 const p={format:'universal-game-project',schemaVersion:1,id:'large_synthetic',title:'Performance fixture',entry:'scene_0',characters:[],variables:[{id:'counter',name:'Counter',type:'int',min:0,max:10,initial:0}],assets:[],tables:[],events:[],scenes:[]};
 for(let i=0;i<n;i++){const id='scene_'+i,ps=Array.from({length:pages},(_,j)=>({id:'p_'+i+'_'+j,speaker:null,text:'Synthetic page',effects:i===0&&j===0?[add]:[],cues:[]}));p.scenes.push({id,title:id,pages:ps,choices:[],next:i+1<n?'scene_'+(i+1):null});}
 const last=p.scenes[n-1];last.choices=[{id:'again',label:'Again',target:p.entry,when:[{variable:'counter',op:'lt',value:10}],effects:[]},{id:'finish',label:'Finish',target:'ending',when:[{variable:'counter',op:'eq',value:10}],effects:[]}];
 p.scenes.push({id:'ending',title:'Ending',pages:[{id:'end_page',speaker:null,text:'End',effects:[],cues:[]}],choices:[],next:null});
 p.events.push({id:'event_once',name:'Once',trigger:{kind:'page_enter',target:'p_1_5'},once:true,when:[],effects:[]});
 return p;
}
if(process.argv.includes('--bench')){const p=fixture();const i=process.argv.indexOf('--bench');if(!process.argv[i+1])throw Error('請指定可執行的前版 core.js 路徑');const slow=require(require('node:path').resolve(process.argv[i+1]));let t=performance.now(),a=slow.scan(p),before=performance.now()-t;t=performance.now();const b=C.scan(p),after=performance.now()-t;assert.deepEqual(b,a);console.log(JSON.stringify({beforeMs:before,afterMs:after,visited:b.visited,pages:18001}));}
else{const p=fixture(40,10),result=C.scan(p);assert.equal(result.visited,401);assert.deepEqual(result.endings,['ending']);assert.equal(result.dead.length,0);assert.equal(result.truncated,false);assert.deepEqual(result.unreachable,[]);const capped=C.scan(p,20);assert.equal(capped.truncated,true);assert.equal(capped.visited,20);console.log('OK indexed long-script route state, event page, loops and truncation.');}
