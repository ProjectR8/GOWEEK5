// Parametric surfaces, batched into one draw per scene. No downloaded models.
type V = [number,number,number];
const {sin,cos,PI,pow,abs,sign}=Math;
const round=(x:number,k:number)=>sign(x)*pow(abs(x),k);

function build(step:number){
  const vertices:number[]=[], indices:number[]=[];
  // Hue selects the glass, pearl, rose and ink materials. Lift separates satellites.
  function surface(hue:number,sample:(a:number,b:number)=>V, lift=0, cols=64, rows=32){
    const base=vertices.length/8;
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++){
      const a=j*2*PI/cols,b=i/rows;
      const delta=(axis:number)=>{
        const h=.001, v=axis?h:0,u=axis?0:h;
        const p=sample(a+u,b+v),q=sample(a-u,b-v);
        return p.map((c,k)=>c-q[k]);
      };
      const [x,y,z]=delta(0),[u,v,w]=delta(1);
      const n=[y*w-z*v,z*u-x*w,x*v-y*u], len=Math.hypot(...n)||1;
      vertices.push(...sample(a,b),...n.map(c=>c/len),hue,lift);
      const k=base+i*(cols+1)+j;
      if(i<rows && j<cols)indices.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1);
    }
  }
  function oval(hue:number,[x,y,z]:V,[rx,ry,rz]:V,k=1,angle=0,lift=0){
    surface(hue,(a,b)=>{
      const lat=(b-.5)*3.14;
      const u=rx*round(cos(a)*cos(lat),k),v=ry*round(sin(a)*cos(lat),k);
      return [x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+rz*round(sin(lat),k)];
    },lift,40,24);
  }
  if(step===0){
    // A soft chat bubble with a tapered, continuous tail.
    surface(0,(a,b)=>{
      const lat=(b-.5)*3.14;
      const d=Math.exp(-21*(1+cos(a-.91)))*pow(Math.max(0,cos(lat)),6);
      return [-.105+.748*round(cos(a)*cos(lat),.86)-.08*d,
        .04+.563*round(sin(a)*cos(lat),.86)-.253*d,.347*round(sin(lat),.84)];
    },0,112,44);
    for(const i of [-1,0,1]) oval(1,[-.105+.291*i,.04,.348-.021*i*i],[.091,.091,.068]);
    surface(2,(a,b)=>{
      const lat=(b-.5)*3.14,r=.0175*cos(lat);
      const u=16*r*sin(a)**3,v=r*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a)+2);
      return [.565+u*.88+v*.45,-.315+v*.88-u*.45,.45+.144*sin(lat)];
    },1,68,28);
  }else if(step===1){
    // A toroidal pin with a round eye and a pointed lower edge.
    surface(0,(a,b)=>{
      const c=cos(2*PI*b),d=.445+.215*c;
      const tip=.52*pow(Math.max(0,-sin(a)),9)*(.5+.5*c);
      return [d*cos(a),.214+d*sin(a)-tip,.224*sin(2*PI*b)];
    },0,100,44);
    oval(2,[0,.215,0],[.15,.15,.15],1,0,1);
  }else{
    // Headband and two padded cups. The thin collars catch the orbit light.
    surface(0,(a,b)=>{
      const t=3.63*b-.245,r=.672+.077*cos(a);
      return [r*cos(t),.039+r*sin(t),.164*sin(a)];
    });
    for(const s of [-1,1]){
      const cup=(x:number,hue:number,rx:number,ry:number,rz:number)=>
        oval(hue,[s*x,-.331+(x-.57)*.32,.05],[rx,ry,rz],.78,s*.30);
      cup(.61,0,.222,.385,.363);
      cup(.53,1,.109,.385,.363);
      cup(.437,3,.134,.384,.361);
      cup(.408,0,.126,.31,.295);
      cup(.808,2,.041,.19,.177);
    }
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
}

const vertex=`
attribute vec3 pos, normal;
attribute vec2 detail;
uniform vec3 angle, placement;
uniform float time;
varying vec3 N,P;
varying float hue;
void main(){
  vec3 c=cos(angle),s=sin(angle);
  mat3 R=mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.)
        *mat3(c.y,0.,-s.y, 0.,1.,0., s.y,0.,c.y)
        *mat3(1.,0.,0., 0.,c.x,s.x, 0.,-s.x,c.x);
  P=R*(pos+vec3(0.,.068*sin(2.4*time)*detail.y,0.));
  N=R*normal;
  hue=detail.x;
  gl_Position=vec4(P.xy*placement.z+placement.xy,-P.z*.35,1.-P.z*.136);
}`;
const fragment=`
precision highp float;
varying vec3 N,P;
varying float hue;
uniform float time;
float line(float d,float w){return exp(-abs(d)/w);}
void main(){
  vec3 n=normalize(N),v=normalize(vec3(0.,0.,7.35)-P);
  if(dot(n,v)<0.)n=-n;
  vec3 r=reflect(-v,n);
  float edge=pow(1.-clamp(dot(n,v),0.,1.),2.);
  float phase=sin(time*1.35);
  float h=r.y+.28*r.x+.12*phase+.20*P.x;
  vec3 tint=mix(vec3(.29,.83,1.),vec3(1.,.51,.79),smoothstep(-.85,.66,P.x-P.y*.75));
  float l=.51+.29*n.y-.19*n.x+.20*sin(3.*P.y+P.x-.48*phase);
  vec3 col=mix(vec3(.085,.028,.30),vec3(.58,.36,1.1),l);
  col+=tint*(.024+.23*max(0.,r.y));
  col+=vec3(.18,.055,.41)*line(h+.56,.38);
  if(hue>2.5)col=vec3(.08,.035,.16)+vec3(.28,.2,.44)*l;
  else if(hue>1.5){
    col=mix(vec3(.49,.026,.18),vec3(1.18,.51,.58),l);
    tint=vec3(1.,.65,.42);
  }else if(hue>.5)col=mix(vec3(.4,.30,.71),vec3(1.19,1.19,1.29),l+.12);
  float band=r.x+.43*r.y+.31*P.x+.28*phase;
  vec3 light=vec3(.87,.86,1.)*(line(h-.71,.15)+.56*line(h-.69,.023));
  light+=tint*(line(h+.64,.18)+.8*line(h+.57,.035));
  light+=vec3(1.,.87,.74)*line(h+.76,.04)*smoothstep(-.6,.6,P.x);
  light+=vec3(.86,.95,1.)*(.65*line(band+.76,.23)+.92*line(band+.77,.024));
  light+=vec3(.68,.53,1.)*(.66*line(band-.95,.10)+.9*line(band-.91,.026));
  col+=light*(hue>2.5?.15:.52)+tint*edge*1.32+vec3(1.,.89,1.)*edge*edge;
  col+=vec3(.8,.86,1.)*line(P.x+.47*P.y-1.6*sin(time*.95-1.6),.085)*(.19+.18*r.y);
  // Shoulder keeps the moving reflections from clipping to white.
  vec3 shoulder=max(col-.62,vec3(0.));
  col=min(col,vec3(.62))+.40*(1.-exp(-2.2*shoulder));
  gl_FragColor=vec4(col,1.);
}`;

export function createArt(canvas:HTMLCanvasElement){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)return;
  const program=gl.createProgram(),vbo=gl.createBuffer(),ibo=gl.createBuffer();
  const dispose=()=>{gl.deleteBuffer(vbo);gl.deleteBuffer(ibo);gl.deleteProgram(program);};
  if(!program||!vbo||!ibo){dispose();return;}
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(kind);
    if(!shader){dispose();return;}
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return;}
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
  for(const [key,offset] of [['pos',0],['normal',12],['detail',24]] as const){
    const idx=gl.getAttribLocation(program,key);
    gl.enableVertexAttribArray(idx);
    gl.vertexAttribPointer(idx,key==='detail'?2:3,gl.FLOAT,false,32,offset);
  }
  gl.enable(gl.DEPTH_TEST);
  const angle=gl.getUniformLocation(program,'angle'), time=gl.getUniformLocation(program,'time');
  const placement=gl.getUniformLocation(program,'placement');
  const scenes=new Map<number,ReturnType<typeof build>>();
  let current=-1,count=0;
  return {dispose,draw(step:number,t:number,x:number,y:number,turn:number){
    if(gl.isContextLost())return false;
    if(current!==step){
      const shape=scenes.get(step)??build(step);
      scenes.set(step,shape);
      gl.bufferData(gl.ARRAY_BUFFER,shape.vertices,gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,shape.indices,gl.STATIC_DRAW);
      count=shape.indices.length;
      current=step;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const yaw=[-.12,.23,-.51][step]+.235*sin(1.38*t)+x+turn*1.6;
    const roll=[.16,-.16,.19][step]+.066*sin(1.8*t)+turn*.34;
    gl.uniform3f(angle,.14*sin(t*1.69)+y-.08,yaw,roll);
    gl.uniform1f(time,t);
    gl.uniform3f(placement,turn*.35,.04*sin(t*2.15),.98-.48*abs(turn));
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    return true;
  }};
}
