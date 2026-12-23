// Planar projective registration. Control points are [model X, model Z, pixel X, pixel Y].
export function register(points,tolerance=4){
 if(!Array.isArray(points)||points.length<4||points.length>64||points.some(p=>p.length!==4||!p.every(Number.isFinite)))throw Error('需要至少四个同平面控制点');
 const rows=points.flatMap(([x,z,u,v])=>[[x,z,1,0,0,0,-u*x,-u*z,u],[0,0,0,x,z,1,-v*x,-v*z,v]]);
 const a=Array.from({length:8},(_,i)=>Array.from({length:9},(_,j)=>rows.reduce((sum,r)=>sum+r[i]*r[j],0)));
 for(let i=0;i<8;i++){
   let best=i;
   for(let k=i+1;k<8;k++)if(Math.abs(a[k][i])>Math.abs(a[best][i]))best=k;
   [a[i],a[best]]=[a[best],a[i]];
   const d=a[i][i];
   if(!Number.isFinite(d)||Math.abs(d)<1e-9)throw Error('控制点退化，需分散选取');
   a[i]=a[i].map(v=>v/d);
   for(let k=0;k<8;k++)if(k!==i)a[k]=a[k].map((v,j)=>v-a[k][i]*a[i][j]);
 }
 const h=a.map(r=>r[8]);
 const project=([x,z])=>{
   const w=x*h[6]+z*h[7]+1;
   if(Math.abs(w)<1e-8)throw Error('投影超界');
   return [(h[0]*x+h[1]*z+h[2])/w,(h[3]*x+h[4]*z+h[5])/w];
 };
 const residual=Math.max(...points.map(([x,z,u,v])=>{const [a,b]=project([x,z]);return Math.hypot(a-u,b-v)}));
 if(!Number.isFinite(residual)||residual>tolerance)throw Error('控制点复投影残差过大');
 return {project,residual};
}
export function intersects(p,q,box){
 let lo=0,hi=1;
 for(let i=0;i<2;i++){
   const delta=q[i]-p[i];
   if(Math.abs(delta)<1e-9){
     if(p[i]<box[i]||p[i]>box[i+2])return false;
   }else{
     const a=(box[i]-p[i])/delta,b=(box[i+2]-p[i])/delta;
     lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
   }
 }
 return hi>=lo;
}
