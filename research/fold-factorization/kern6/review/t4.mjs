const H=256,th=Array.from({length:H},(_,h)=>1/(4*Math.pow(256,h/(H-1))));
// U(window) orthogonal, sends v(b) of a period-p window into ONE plane; sup over n of energy per unit
let W=0,wp=0;for(let p=1;p<=187;p++){let best=1e9;for(const t of th){let c=0,s=0,m=0;for(let q=0;q<4000;q++){c+=Math.cos(p*q*t);s+=Math.sin(p*q*t);m=Math.max(m,(c*c+s*s)/(q+1))}best=Math.min(best,m)}if(best>W){W=best;wp=p}if(p<9)console.log(p,"sup energy/unit",best.toFixed(2),"isotropic 184/p",(184/p).toFixed(1))}console.log("max over p<=187",W.toFixed(2),"at",wp);
// T2: phi(0)=-1, phi(n>=1)=1
console.log("Hankel rank of phi=(-1,1,1,...) = 2 : rows",[0,1,2].map(a=>[0,1,2].map(b=>a+b?1:-1).join(",")).join(" | "));
