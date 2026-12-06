const SLOPES={white:0,pink:-3,brown:-6,gray:-4,blue:3,violet:6};
const volumeGain=value=>Math.pow(Math.max(0,Math.min(1,value)),2.2);
class RumoreNoise extends AudioWorkletProcessor{
  constructor(){super();this.target={layers:[],settings:{master:.18,spectralSlope:0}};this.current=[];this.master=volumeGain(.18);this.states=[];this.port.onmessage=e=>{if(e.data.layers)this.target=e.data;};}
  process(_,outputs){const out=outputs[0], left=out[0], right=out[1]||out[0], targetLayers=this.target.layers||[], settings=this.target.settings||{}; if(this.current.length!==targetLayers.length){this.current=targetLayers.map(l=>({...l,slope:SLOPES[l.color]||0}));this.states=targetLayers.map(()=>[0,0]);}
    for(let i=0;i<left.length;i++){let l=0,r=0;this.master+=(volumeGain(settings.master??.18)-this.master)*.002; targetLayers.forEach((tl,j)=>{if(tl.muted)return;const cl=this.current[j],s=this.states[j];const slope=(SLOPES[tl.color]||0)+(settings.spectralSlope||0);cl.level+=(tl.level-cl.level)*.002;cl.pan+=(tl.pan-cl.pan)*.002;cl.slope+=(slope-cl.slope)*.002;const corr=Math.max(.04,Math.min(.97,.22+Math.max(0,-cl.slope)*.065));const w1=Math.random()*2-1,w2=Math.random()*2-1;s[0]=s[0]*corr+w1*(1-corr);s[1]=s[1]*corr+w2*(1-corr);const x1=cl.slope>0?w1-s[0]*.35:s[0],x2=cl.slope>0?w2-s[1]*.35:s[1];const pan=Math.max(-1,Math.min(1,cl.pan/100));l+=x1*cl.level*(1-pan*.5);r+=x2*cl.level*(1+pan*.5);});left[i]=Math.tanh(l*this.master*.42);right[i]=Math.tanh(r*this.master*.42);} return true;}
}
registerProcessor('rumore-noise',RumoreNoise);
