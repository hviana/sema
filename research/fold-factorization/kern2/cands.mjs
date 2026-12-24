import * as L from "./lib20.mjs";const{Fold,specTau,specTree,headFold}=L;
export const mk=(D)=>({
 "HEAD":["h",false],"HEAD+Householder":["h",true],
 "byte puro K4 (sem células)":new Fold(D,{K:4,unit:"byte0"}),
 "byte puro K4 τ8 b.5":new Fold(D,{K:4,unit:"byte0",spec:specTau(8,.5)}),
 "célula K1":new Fold(D,{K:1}),"célula K4":new Fold(D,{K:4}),
 "célula K4 τ2 b.5":new Fold(D,{K:4,spec:specTau(2,.5)}),
 "célula K4 τ4 b1":new Fold(D,{K:4,spec:specTau(4,1)}),
 "célula K4 τ4 b1 cauda":new Fold(D,{K:4,spec:specTau(4,1),name:"tail"}),
 "célula por bytes K4 τ8 b1":new Fold(D,{K:4,unit:"byte",spec:specTau(8,1)}),
 "árvore 2 pontas K4":new Fold(D,{K:4,tree:true}),
 "árvore 2 pontas b.25":new Fold(D,{K:4,tree:true,spec:specTree(.25)}),
 "árvore assento K8":new Fold(D,{K:8,two:false,tree:true,te:true}),
 "árvore assento b.25":new Fold(D,{K:8,two:false,tree:true,te:true,spec:specTree(.25)}),
 "árvore assento b.5":new Fold(D,{K:8,two:false,tree:true,te:true,spec:specTree(.5)})});
