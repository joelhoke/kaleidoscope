uniform sampler2D uCell;
uniform float uN,uThree,uTriangle,uRipple,uTime,uGuide,uDepth,uShell,uLayer,uTwin,uDuet,uScale;
const float PI=3.14159265359;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec2 wedge(vec2 pt,float w) {
  float a=atan(pt.y,pt.x);
  float folded=.5*w-abs(mod(a+.5*w,2.*w)-w);
  return length(pt)*vec2(cos(folded),sin(folded));
}
// The two side mirrors meet at the origin. With the end mirror in place,
// fold back across its line until the ray lands in the source triangle.
vec3 traceRay(vec2 pt,float n){
  float w=PI/n;
  vec2 q=wedge(rot(.5*w)*pt,w);
  float dist=10.;
  if(uThree>.5) {
    vec2 normal=uTriangle>1.5?vec2(cos(-w*.5),sin(-w*.5)):vec2(1.,0.);
    float offset=uTriangle==1.?.41:.61;
    for(int i=0;i<36;i++){
      dist=offset-dot(q,normal);
      if(dist>=-.000001)break;
      q=wedge(q+2.*dist*normal,w);
    }
  }
  float rib=dot(vec2(q.x,-abs(q.y)),vec2(sin(w*.5),cos(w*.5)));
  return vec3(q,min(dist,rib));
}
vec4 readGlass(vec2 pt,float n) {
  vec3 ray=traceRay(pt,n);
  vec2 q=ray.xy;
  float r=length(q);
  float a=atan(q.y,q.x)*n;
  float theta=cos(a*2.+.4*sin(a*2.));
  float arc=.018*sin(a*1.85+1.3*sin(39.*r-uTime))+.008*cos(a*4.+r*60.);
  float bend=(.021*sin(27.*r+uTime*2.)*theta+.014*cos(a*3.1+r*26.-uTime));
  q+=uRipple*vec2(arc,bend)*smoothstep(.035,.19,r);
  // Mirrored extension of the glass wheel keeps the view illuminated, even
  // in the corners of a wide frame or when the camera pulls back.
  q.x=1.-abs(mod(q.x,2.)-1.);
  if(uThree<.5)q.y=.32-abs(mod(q.y+.32,1.28)-.64);
  vec2 uv=(q-vec2(.5,0.))/1.32+.5;
  vec3 c=texture2D(uCell,uv).rgb;
  return vec4(c,ray.z);
}
vec4 reflectLight(vec2 pt){
  if(uThree>.5)return readGlass(pt,uN);
  float n=floor(uN);
  vec4 first=readGlass(pt,n);
  if(fract(uN)>.0001)first=mix(first,readGlass(pt,n+1.),smoothstep(0.,1.,fract(uN)));
  return first;
}
