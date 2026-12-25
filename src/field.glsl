varying vec2 lens;
varying vec3 vPos;
uniform vec2 uRange;
uniform float uRelief;
void main(){
  vec2 xy=position.xy*uRange;
  lens=xy;
  float z=0.;
  if(uRelief>.5||uShell>.5){
    float seam;
    vec3 c=reflectLight(xy,seam).rgb;
    float light=max(c.r,max(c.g,c.b));
    float r=length(xy);
    z=(.027*(1.-light)+.012*cos(31.*r-2.*uTime)+.047*cos(r*9.-uTime))*uDepth;
    if(uShell>.5){
      z=(.4-.24*uLayer)*uDepth/(1.+r*r*3.)+z*.25;
      lens*=1.+.1*uLayer;
    }
  }
  vec3 pos=vec3(xy,z);
  vPos=(modelViewMatrix*vec4(pos,1.)).xyz;
  gl_Position=projectionMatrix*vec4(vPos,1.);
}
