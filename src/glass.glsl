uniform vec3 uWarm,uGold,uLight,uBlue,uAqua,uIce;
uniform float uTime,uSpacing,uMotion,uTwin,uCustom;
varying vec2 local,point;
varying vec3 info,tint;
float sq(float x){return x*x;}
float wave(float x){return .5+.5*cos(x);}
void main(){
  // A single glass object, before any reflection. Its boundary is a local
  // distance field so bevels and refraction move with the individual piece.
  float form=info.x,tone=info.y;
  vec2 b=abs(local);
  float d=length(b);
  if(form==1.) d=sqrt(b.y*b.y+b.x*b.x*(1.+1.12*b.y));
  if(form==2.) d=mix(b.x+b.y,d,.14);
  if(form==3.) d=max(-local.x*.95-.23,abs(local.y)*.91+local.x*.48+.19);
  if(form==4.) d=length(max(b-vec2(.78,.48),0.)*vec2(4.54,1.92));
  if(d>1.035)discard;
  float rad=length(point)*1.87;
  float t=uTime+3.14159265*uTwin;
  float r=rad/uSpacing;
  float wav=t-(min(r,.93)+.23*max(r-.93,0.))*2.17+.06*sin(13.*r)+.32*(tone-.5);
  float crest=exp(-sq((1.-cos(wav-.97))/.122));
  float cool=max(smoothstep(-.08,.41,cos(wav-2.12)),crest*.91);
  float pulse=1.;
  if(uMotion==1.){
    float dir=t+5.65*r;
    pulse=(.10+.95*pow(wave(dir-4.52),4.))*smoothstep(.03,.24,rad);
    cool=.29+.7*wave(dir-3.1+tone*2.);
  }
  if(uMotion==2.){
    pulse=.22+.83*wave(uTime*2.-8.*r+5.6+3.14159265*uTwin);
    cool=.02+.96*wave(t-2.4*r+tone*6.28);
    pulse=max(pulse,1.05*(1.-smoothstep(.07,.23,rad)));
    cool*=smoothstep(.04,.18,rad);
  }
  vec3 body=mix(uGold,uAqua,cool);
  vec3 fire=mix(uLight,uIce,cool);
  vec3 shadow=mix(uWarm,uBlue,cool);
  if(uMotion==0.){
    float trail=smoothstep(.10,.94,cos(wav-2.5))*(1.-crest);
    body=mix(body,uAqua*mix(vec3(.42,.38,1.),vec3(.57),uCustom),cool*trail*.95);
    fire=mix(fire,uIce*mix(vec3(.59,.73,1.),vec3(.77),uCustom),cool*trail);
  }
  float flash=wave(tone*37.+r*37.-t*2.);
  // Presets have a spectral tint. Keep the same variation in brightness
  // for hand-picked colors without introducing additional hues.
  body*=mix(mix(vec3(1.,.39,.88),vec3(1.,1.28,1.37),tone),vec3(.70+.50*tone),uCustom);
  fire*=mix(mix(vec3(1.,.60,.37),vec3(1.,1.03,1.60),tone),vec3(.72+.51*tone),uCustom);
  if(info.z>.5){
    body=tint;shadow=.35*tint;fire=mix(tint,vec3(1.),.46);
  }
  float bevel=smoothstep(.60,.96,d);
  float facet=wave(5.*atan(local.y,local.x)+tone*10.);
  float light=clamp(1.-d*d,0.,1.);
  float core=light*(.65+.45*flash+.25*tone);
  if(form>=2.)core*=.72+.2*facet+.17*step(local.y,local.x);
  vec3 glass=mix(shadow,body,smoothstep(.04,.64,core));
  glass=mix(glass,fire,smoothstep(.52,1.21,core));
  glass*=.22+.88*smoothstep(.06,.77,light);
  glass+=fire*(.07+flash*.08)*exp(-sq((d-.85)*21.))*(.23+.77*facet);
  glass+=.17*fire*exp(-sq(length(local-vec2(-.22,.38))/.245));
  glass*=pulse*(.73+.36*tone+.19*crest);
  float alpha=(1.-smoothstep(.84,1.03,d))*.95;
  gl_FragColor=vec4(glass,alpha);
}
