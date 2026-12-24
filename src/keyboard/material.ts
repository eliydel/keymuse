import * as T from 'three'
import { colorParts } from './design.ts'

export function pigment(c: string) {
  const [r, g, b] = colorParts(c)
  return new T.Vector3(r / 255, g / 255, b / 255)
}
const vertexShader = /* glsl */ `
  attribute float ambient;
  varying vec3 wNormal;
  varying vec3 v;
  varying vec2 uv0;
  varying float occ;
  varying float unitHeight;
  void main(){
    vec4 local=vec4(position,1.);
    #ifdef USE_INSTANCING
      local=instanceMatrix*local;
    #endif
    vec4 world=modelMatrix*local;
    v = cameraPosition - world.xyz;
    wNormal = mat3(modelMatrix) * normal;
    uv0 = uv;
    occ = ambient;
    gl_Position=projectionMatrix * viewMatrix * world;
    unitHeight=.5*projectionMatrix[1][1]/gl_Position.w;
  }
`
const fragmentShader = /* glsl */ `
  uniform vec3 base;
  uniform vec3 tint;
  uniform float lit;
  uniform float emphasis;
  uniform float kind;
  uniform float finish;
  uniform sampler2D label;
  #ifdef TRANSMIT
    uniform sampler2D plate;
    uniform vec2 viewport;
    vec3 transmitted(vec2 normal, vec2 tangential, float radius, float clear, float outer) {
      vec2 px=vec2(viewport.y/viewport.x,1.)*radius;
      vec2 uv=gl_FragCoord.xy/viewport;
      uv-=px*(normal*.125*outer+tangential*(-.108+.19*outer));
      vec2 blur=px*mix(.066,.021,clear)*(1.+.4*outer);
      vec4 sampleColor=texture2D(plate,uv)*.28;
      sampleColor+=.12*texture2D(plate,uv+vec2(1.,0.)*blur);
      sampleColor+=.12*texture2D(plate,uv+vec2(-1.,0.)*blur);
      sampleColor+=.12*texture2D(plate,uv+vec2(.5,.866)*blur);
      sampleColor+=.12*texture2D(plate,uv-vec2(.5,.866)*blur);
      sampleColor+=.12*texture2D(plate,uv+vec2(-.5,.866)*blur);
      sampleColor+=.12*texture2D(plate,uv-vec2(-.5,.866)*blur);
      return sampleColor.rgb+vec3(.86,.88,.92)*(1.-sampleColor.a);
    }
  #endif
  varying vec3 wNormal;
  varying vec3 v;
  varying vec2 uv0;
  varying float occ;
  varying float unitHeight;

  float noise(vec2 st){
    return fract(52.982 * fract(dot(st, vec2(.06711056, .00583715))));
  }
  void main(){
    vec3 n=normalize(wNormal);
    vec3 eye=normalize(v);
    vec3 L=normalize(vec3(-.37, .86, -.4));
    vec3 H=normalize(eye+L);
    vec3 reflected=reflect(-eye,n);
    vec2 pos=uv0-.5;
    float l=dot(n,L);
    float rim=pow(1.-clamp(dot(n,eye),0.,1.), 3.);
    float gloss=pow(max(0.,dot(n,H)),38.);
    float up=smoothstep(.3, .995, n.y);
    float key=1.-step(.5,kind);
    float metal=step(1.5,kind);
    vec3 col=base;
    float alpha=1.;
    if(kind<.5){
      float edge=max(abs(pos.x),abs(pos.y));
      float center=1.-smoothstep(.2,.52,length(pos*vec2(.75,1.)));
      float warm=smoothstep(.43,.5,edge);
      col=col+up*(.013-.021*center+.029*warm+.037*pos.y);
      float outline=smoothstep(.405,.475,edge);
      col=mix(col,tint,emphasis*(.10+.68*outline));
    }
    if(n.y<-.01){
      l=mix(l,.8,-n.y);
    }
    vec3 shade=mix(vec3(.60,.67,.76),vec3(.963,.971,.988),clamp(.31+.56*l+.235*abs(n.y),0.,1.));
    col*=shade;
    col=mix(vec3(.06,.09,.12),col,mix(occ,1.,max(0.,-n.y)));
    col+=.014*max(0.,l)+gloss*mix(.032,.053,metal)+rim*.038;
    col+=smoothstep(.95,1.,n.y)*(.014+.012*pos.y)*(1.-key);
    if(kind>3.5) {
      // A restrained lengthwise sheen across brushed aluminium.
      float broad=.042*cos(pos.x*7.+pos.y*.7)*sin(pos.x*9.+.75);
      float grain=(noise(floor(gl_FragCoord.xy*vec2(.33,1.)))-.5)*.034;
      col+=broad+grain+.021*reflected.x;
    }else if(kind>2.5){
      // Studio softboxes reflected across the polished, round-over edges.
      float horizon=reflected.y-.16*reflected.x+.08*reflected.z;
      float diffuse=.34+.47*smoothstep(-.43,.54,horizon);
      float window=.42*smoothstep(.055,.24,horizon)*(1.-smoothstep(.28,.56,horizon));
      float longbox=.60*smoothstep(-.85,-.64,horizon)*(1.-smoothstep(-.57,-.29,horizon));
      float cut=.26*smoothstep(-.23,-.10,horizon)*(1.-smoothstep(-.1,.03,horizon));
      float gleam=pow(max(dot(reflected,normalize(vec3(-.94,.18,.08))),0.),8.);
      float shine=diffuse+window+longbox-cut+.28*gleam+.14*gloss;
      vec3 reflection=mix(vec3(.91,.93,1.),vec3(1.,.97,.973),smoothstep(-.2,.6,horizon));
      col=base*reflection*shine+.07*rim+.06*base;
      col+=vec3(.14)*smoothstep(.935,1.12,shine);
    }else if(kind>1.5){
      float a=atan(pos.x,pos.y);
      float radial=sin(a*2.+1.1)*.052+pow(abs(cos(a+.36)),15.)*.155;
      float brush=(noise(gl_FragCoord.xy)-.5)*.032;
      col+=mix(.035*sin(reflected.x*9.)+.08*reflected.y,radial+brush,up);
    }
    col+=vec3(.8,.92,1.)*.13*smoothstep(.86,1.,abs(reflected.x))*smoothstep(.0,.5,n.y);
    if(kind<.5 && finish>.5){
      float edge=max(abs(pos.x),abs(pos.y));
      float band=smoothstep(.94,.984,abs(reflected.x*.79+reflected.z*.60));
      float pane=smoothstep(.89,.925,-reflected.z)*.18+smoothstep(.8,.97,-reflected.x)*.27;
      float corner=pow(max(0.,dot(reflected,normalize(vec3(-.25,.87,-.415)))),15.);
      float cut=1.-smoothstep(.15,.56,length(pos-vec2(-.3,.46)));
      float outer=smoothstep(.38,.485,edge);
      if(finish>1.5){
        #ifdef TRANSMIT
          float clear=step(2.5,finish);
          vec3 nCam=(viewMatrix*vec4(n,0.)).xyz;
          vec3 faceCam=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
          vec3 interior=transmitted(nCam.xy,faceCam.xy,unitHeight,clear,outer);
          float thickness=1.-smoothstep(.41,.55,edge);
          float f=mix(.53,.69,clear)*mix(.69,1.,thickness)*(.79+.21*up);
          col=mix(col,interior*mix(vec3(.995),base,.39)+vec3(.035,.043,.049),f);
          col+=.17*rim+.055*outer+.025*cut;
          float outline=smoothstep(.432,.476,edge)*(1.-smoothstep(.476,.515,edge));
          col+=outline*(.085+.12*clear);
          col-=.048*smoothstep(.51,.58,edge);
          col+=vec3(.081,.09,.1)*smoothstep(.79,.93,n.y)*(1.-smoothstep(.93,.995,n.y));
        #else
          col+=.015*outer+.008*cut+.054*rim;
          col+=.037*smoothstep(.495,.52,edge)+.025*corner;
        #endif
      }
      float strip=smoothstep(.5,.535,reflected.z)*(1.-smoothstep(.57,.65,reflected.z));
      col+=vec3(.11*band+.09*strip+.7*pane+.10*rim+.026*corner)*(.24+.76*(1.-up));
      col+=.085*cut*smoothstep(.30,.41,edge);
    }
    if(kind<.5){
      #ifdef TRANSMIT
        col*=mix(.983,1.,up);
      #else
        col*=mix(.87,1.,up);
      #endif
      col=mix(col,vec3(.14,.088,.117),.062*(1.-smoothstep(.58,1.,occ)));
      col+=vec3(.024,.006,.012)*(1.-up);
    }
    col+=noise(gl_FragCoord.xy)*.015-.0075;
    col=mix(col,tint,lit*(1.-up*.50));
    #ifdef PRINTED
      vec4 art=texture2D(label,uv0);
      float mask=smoothstep(.25,.85,n.y)*step(max(abs(pos.x),abs(pos.y)),.5);
      col=mix(col,art.rgb*(.96+.04*up),art.a*mask);
      alpha=mix(alpha,1.,art.a*mask);
    #endif
    gl_FragColor=vec4(col,alpha);
  }
`

export function surface(
  c: string,
  kind: 'key' | 'case' | 'metal' | 'chrome' = 'case',
  print?: HTMLCanvasElement,
  finish = 0,
  transmit = false,
) {
  let tex: T.CanvasTexture | undefined
  if (print) {
    tex = new T.CanvasTexture(print)
    tex.anisotropy = 4
  }
  const m = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: { ...(tex ? { PRINTED: 1 } : {}), ...(transmit ? { TRANSMIT: 1 } : {}) },
    uniforms: {
      base: { value: pigment(c) },
      tint: { value: pigment('#fff38e') },
      lit: { value: 0 },
      emphasis: { value: 0 },
      kind: { value: kind === 'key' ? 0 : kind === 'case' ? 1 : kind === 'chrome' ? 3 : 2 },
      finish: { value: finish },
      plate: { value: null },
      viewport: { value: new T.Vector2() },
      label: { value: tex ?? null },
    },
  })
  if (tex) m.addEventListener('dispose', () => tex.dispose())
  return m
}
