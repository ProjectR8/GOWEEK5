// Opposite edges of the GO mark in a 310-unit square. Each cross-section
// forms an ellipse, so the slim arch and wide ends catch light differently.
const rails=[
  [214,284,214,284],[219,283,209,281],[229,274,206,270],
  [247,246,205,252],[264,209,207,230],[276,171,214,213],
  [278,146,233,193],[276,127,250,176],[271,108,257,159],
  [254,76,258,140],[231,53,251,111],[200,35,233,82],
  [165,26,202,56],[126,29,165,45],[93,41,131,47],
  [65,62,99,60],[44,91,74,81],[33,124,57,109],
  [33,159,51,140],[41,194,55,167],[56,225,68,196],
  [78,255,86,220],[103,275,104,234],[125,283,119,236],
  [145,278,132,229],[162,261,138,216],[176,235,134,195],
  [185,205,125,172],[183,176,123,159],[175,158,127,151],
  [162,150,136,147],[148,147,148,147]
];
function mesh(){
  const points:number[]=[], indices:number[]=[], normals:number[]=[];
  const sides=32, steps=(rails.length-1)*6;
  function sample(i:number,k:number){
    const j=Math.floor(i), f=i-j;
    const at=(d:number)=>rails[Math.min(rails.length-1,Math.max(0,j+d))][k];
    const a=at(-1),b=at(0),c=at(1),d=at(2);
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  }
  for(let i=0;i<=steps;i++){
    const [x,y,u,v]=[0,1,2,3].map(k=>sample(i/6,k));
    const r=Math.hypot(u-x,v-y)/2;
    for(let j=0;j<sides;j++){
      const a=j*2*Math.PI/sides, t=.5+.5*Math.cos(a);
      points.push((x+(u-x)*t-155)/130,(155-y-(v-y)*t)/130,
        Math.sin(a)*Math.min(24,r*.78+3,r*1.35)/130);
      const p=i*sides+j,q=i*sides+(j+1)%sides;
      if(i<steps)indices.push(p,q,p+sides,q,q+sides,p+sides);
    }
  }
  for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
    const point=(di:number,dj:number)=>3*((Math.max(1,Math.min(steps-1,i))+di)*sides+(j+dj+sides)%sides);
    const diff=(di:number,dj:number)=>[0,1,2].map(k=>points[point(di,dj)+k]-points[point(-di,-dj)+k]);
    const [x,y,z]=diff(1,0),[a,b,c]=diff(0,1);
    normals.push(y*c-z*b,z*a-x*c,x*b-y*a);
  }
  return {points,normals,indices};
}

const vertex=`
attribute vec3 pos, normal;
uniform vec3 angle;
varying vec3 N,P;
void main(){
  vec3 c=cos(angle),s=sin(angle);
  mat3 R=mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.)
        *mat3(c.y,0.,-s.y, 0.,1.,0., s.y,0.,c.y)
        *mat3(1.,0.,0., 0.,c.x,s.x, 0.,-s.x,c.x);
  P=R*pos;
  N=normalize(R*normal);
  gl_Position=vec4(P.xy*.849,-P.z*.4,1.-P.z*.19);
}`;

const fragment=`
precision highp float;
varying vec3 N,P;
uniform float time;
float line(float x,float w){return exp(-abs(x)/w);}
void main(){
  vec3 v=normalize(vec3(0.,0.,5.26)-P), n=normalize(N);
  if(dot(n,v)<0.)n=-n;
  vec3 r=reflect(-v,n);
  float edge=pow(1.-clamp(dot(n,v),0.,1.),2.);
  float phase=sin(time*1.55);
  float h=r.y+.25*r.x+.15*phase+.20*P.x;
  vec3 ice=vec3(.39,.75,1.), pink=vec3(1.,.43,.67);
  vec3 ink=vec3(.065,.018,.20), lilac=vec3(.51,.32,.96);
  vec3 tint=mix(ice,pink,smoothstep(-.86,.8,P.x-P.y*.7));
  vec3 col=mix(ink,lilac,.31+.24*sin(4.*P.y+2.*P.x+time)+.18*r.z);
  col+=tint*(.11+.42*max(0.,r.y));
  // Studio softboxes, a narrow rim and a moving band of dispersed light.
  col+=vec3(.78,.74,1.)*(line(h-.65,.24)+.62*line(h-.63,.025));
  col+=tint*(line(h+.56,.19)+.65*line(h+.52,.035));
  col+=vec3(1.,.91,.73)*line(h+.68,.035)*smoothstep(-.7,.6,P.x);
  float strip=r.x+.48*r.y+.38*P.x+.35*phase;
  col+=vec3(.94,.88,1.)*(.75*line(strip+.68,.18)+.9*line(strip+.69,.022));
  col+=vec3(.78,.66,1.)*(.64*line(strip-.93,.12)+.85*line(strip-.88,.03));
  col+=tint*edge*1.9+vec3(.96,.88,1.)*pow(edge,3.);
  float shine=P.x+.46*P.y-1.6*sin(time*1.52-1.66);
  col+=vec3(1.,.98,.97)*line(shine,.13)*(.53+.54*r.y);
  col+=tint*pow(max(0.,1.-abs(n.z)),4.)*.36;
  gl_FragColor=vec4(col*vec3(.90,.86,.98),1.);
}`;

// One small draw per frame; the caller retains a static image on unsupported devices.
export function glassMark(canvas:HTMLCanvasElement){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)return;
  const program=gl.createProgram();
  if(!program)return;
  const buffers:WebGLBuffer[]=[];
  const dispose=()=>{
    buffers.forEach(buffer=>gl.deleteBuffer(buffer));
    gl.deleteProgram(program);
  };
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(kind);
    if(!shader){dispose();return;}
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return;}
  gl.useProgram(program);
  const {points,normals,indices}=mesh();
  function upload(target:number,data:Float32Array|Uint16Array){
    const buf=gl!.createBuffer();
    if(buf)buffers.push(buf);
    gl!.bindBuffer(target,buf);
    gl!.bufferData(target,data,gl!.STATIC_DRAW);
  }
  for(const [key,values] of [['pos',points],['normal',normals]] as const){
    upload(gl.ARRAY_BUFFER,new Float32Array(values));
    const slot=gl.getAttribLocation(program,key);
    gl.vertexAttribPointer(slot,3,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(slot);
  }
  upload(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  const angle=gl.getUniformLocation(program,'angle'), time=gl.getUniformLocation(program,'time');
  gl.enable(gl.DEPTH_TEST);
  return {dispose,draw(t:number,x:number,y:number,settle:number){
    if(gl.isContextLost())return false;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const k=1-settle;
    const pitch=k*(.245*Math.sin(t*1.8)+y);
    const yaw=k*(-1.11*Math.exp(-t*3.05)+.57*Math.sin(2.38*t-1.02)+x);
    const roll=k*(-.35*Math.exp(-t*3)+.05*Math.cos(1.7*t));
    gl.uniform3f(angle,pitch,yaw,roll);
    gl.uniform1f(time,t);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    return {pitch,yaw,roll};
  }};
}
