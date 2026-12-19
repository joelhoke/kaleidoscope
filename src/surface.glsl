varying vec2 lens;
varying vec3 vPos;
uniform float uRelief,uCustom;
void main(){
  if(uDuet>.5&&((uTwin>.5&&vPos.x<0.)||(uTwin<.5&&vPos.x>=0.)))discard;
  vec4 tex=reflectLight(lens);
  vec3 c=tex.rgb;
  if(uRelief>.5) {
    vec3 normal=normalize(cross(dFdx(vPos),dFdy(vPos)));
    float light=max(0.,dot(normal,normalize(vec3(-.38,.61,.68))));
    c*=.75+.42*light;
    c+=mix(vec3(1.,.82,.71),vec3(.85),uCustom)*pow(light,18.)*.13*uDepth;
  }
  if(uShell>.5)c*=.81/(1.+uLayer*2.2);
  if(uGuide>.5&&uLayer==0.){
    float w=max(fwidth(tex.a),.0003);
    c=mix(c,vec3(1.,.85,.53),.72*(1.-smoothstep(.0,w*1.1,tex.a)));
  }
  gl_FragColor=vec4(c,1.);
}
